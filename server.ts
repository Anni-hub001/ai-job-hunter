import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import mammoth from 'mammoth';
import multer from 'multer';
import path from 'path';
import { extractText, getDocumentProxy } from 'unpdf';
import { createServer as createViteServer } from 'vite';
import type {
  ApplicationRecord,
  ApplicationStatus,
  ChatMessage,
  JobListing,
  ResumeDocument,
  UserProfile,
} from './src/types/index.ts';
import {
  createSessionToken,
  getDb,
  hashSecret,
  isValidSafeHttpUrl,
  logActivity,
  logServerError,
  persistDb,
  sanitizeUser,
  syncLiveJobs,
  verifySecret,
  verifySessionToken,
  type StoredUser,
} from './server/db.ts';
import {
  aiAnalyzeResume,
  aiAnalyzeSkillGap,
  aiCareerAssistantChat,
  aiEvaluateInterviewAnswer,
  aiGenerateInterviewPrep,
  aiJobSearchAndMatch,
  aiResumeAssist,
  GeminiServiceError,
} from './server/gemini.ts';

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  authViaCookie?: boolean;
}

const PORT = 3000;
const COOKIE_NAME = 'ajh_session';

// Simple sliding-window rate limiter
function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const history = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    history.push(now);
    buckets.set(key, history);
    next();
  };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isHttps) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function attachAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let viaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[COOKIE_NAME]) {
      token = cookies[COOKIE_NAME];
      viaCookie = true;
    }
  }

  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      const db = getDb();
      const user = db.users.find((u) => u.id === payload.uid);
      if (user) {
        req.authUser = user;
        req.authViaCookie = viaCookie;
      }
    }
  }
  next();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  // CSRF check for cookie-authenticated mutations
  if (req.authViaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const hasCustomHeader = req.headers['x-requested-with'] === 'AIJobHunter';
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] || req.headers.host) as string | undefined;
    let originMatches = false;
    if (origin && host) {
      try {
        originMatches = new URL(origin).host === host;
      } catch {
        originMatches = false;
      }
    }
    if (!hasCustomHeader && !originMatches) {
      res.status(403).json({ error: 'Cross-origin mutation rejected.' });
      return;
    }
  }
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permissions required for this action.' });
    return;
  }
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function sanitizeStringList(input: unknown, maxItems = 30, maxLen = 60): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input
        .map((item) => (typeof item === 'string' ? item.trim().slice(0, maxLen) : ''))
        .filter(Boolean)
    )
  ).slice(0, maxItems);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function hasValidDocumentSignature(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 4) return false;
  if (ext === '.pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (ext === '.docx') {
    return buffer[0] === 0x50 && buffer[1] === 0x4b;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(attachAuth);

  const authLimiter = createRateLimiter(25, 60_000);
  const aiLimiter = createRateLimiter(25, 60_000);

  // Initial non-blocking live job sync on boot
  void syncLiveJobs(false);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  // ==================== AUTH ROUTES ====================
  app.post('/api/auth/register', authLimiter, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      name,
      email,
      passwordHash: hashSecret(password),
      role: 'user',
      educationLevel:
        typeof body.educationLevel === 'string'
          ? (body.educationLevel as UserProfile['educationLevel'])
          : "Bachelor's Degree",
      degree: typeof body.degree === 'string' ? body.degree.trim().slice(0, 80) : '',
      specialization:
        typeof body.specialization === 'string' ? body.specialization.trim().slice(0, 80) : '',
      skills: sanitizeStringList(body.skills, 25, 40),
      experienceLevel:
        typeof body.experienceLevel === 'string'
          ? (body.experienceLevel as UserProfile['experienceLevel'])
          : 'Fresher (0-1 yrs)',
      preferredRole:
        typeof body.preferredRole === 'string' ? body.preferredRole.trim().slice(0, 80) : '',
      preferredLocation:
        typeof body.preferredLocation === 'string' ? body.preferredLocation.trim().slice(0, 80) : 'Remote',
      employmentType:
        typeof body.employmentType === 'string'
          ? (body.employmentType as UserProfile['employmentType'])
          : 'Full-time',
      consentAIProfile: body.consentAIProfile !== false,
      notificationPrefs: {
        jobAlerts: Boolean((body.notificationPrefs as Record<string, unknown> | undefined)?.jobAlerts ?? true),
        applicationReminders: Boolean(
          (body.notificationPrefs as Record<string, unknown> | undefined)?.applicationReminders ?? true
        ),
        interviewPrepTips: Boolean(
          (body.notificationPrefs as Record<string, unknown> | undefined)?.interviewPrepTips ?? true
        ),
        consentGiven: Boolean(
          (body.notificationPrefs as Record<string, unknown> | undefined)?.consentGiven ?? true
        ),
      },
      recentlyViewedJobIds: [],
      completedSkills: [],
      createdAt: now,
      updatedAt: now,
    };

    db.users.push(newUser);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID()}`,
      userId: newUser.id,
      title: 'Welcome to AI JOB HUNTER',
      message:
        'Complete your profile skills and upload or build a resume to unlock tailored role matching.',
      type: 'system',
      read: false,
      createdAt: now,
    });
    logActivity(email, 'USER_REGISTERED', `Created profile for ${name}`);
    persistDb();

    const token = createSessionToken(newUser.id, newUser.email);
    setSessionCookie(req, res, token);
    res.status(201).json({ user: sanitizeUser(newUser), token });
  });

  app.post('/api/auth/login', authLimiter, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.email === email);
    if (!user || !verifySecret(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSessionToken(user.id, user.email);
    setSessionCookie(req, res, token);
    logActivity(user.email, 'USER_LOGIN', 'Signed in successfully');
    res.json({ user: sanitizeUser(user), token });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser) {
      res.json({ user: null });
      return;
    }
    res.json({ user: sanitizeUser(req.authUser) });
  });

  app.put('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as Record<string, unknown>;

    if (typeof body.name === 'string' && body.name.trim().length >= 2) {
      user.name = body.name.trim().slice(0, 80);
    }
    if (typeof body.educationLevel === 'string') {
      user.educationLevel = body.educationLevel as UserProfile['educationLevel'];
    }
    if (typeof body.degree === 'string') {
      user.degree = body.degree.trim().slice(0, 80);
    }
    if (typeof body.specialization === 'string') {
      user.specialization = body.specialization.trim().slice(0, 80);
    }
    if (Array.isArray(body.skills)) {
      user.skills = sanitizeStringList(body.skills, 30, 40);
    }
    if (typeof body.experienceLevel === 'string') {
      user.experienceLevel = body.experienceLevel as UserProfile['experienceLevel'];
    }
    if (typeof body.preferredRole === 'string') {
      user.preferredRole = body.preferredRole.trim().slice(0, 80);
    }
    if (typeof body.preferredLocation === 'string') {
      user.preferredLocation = body.preferredLocation.trim().slice(0, 80);
    }
    if (typeof body.employmentType === 'string') {
      user.employmentType = body.employmentType as UserProfile['employmentType'];
    }
    if (typeof body.consentAIProfile === 'boolean') {
      user.consentAIProfile = body.consentAIProfile;
    }
    user.updatedAt = new Date().toISOString();
    persistDb();
    logActivity(user.email, 'PROFILE_UPDATED', 'Updated career profile details');
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/forgot-password', authLimiter, (req: Request, res: Response) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.email === email);
    if (!user) {
      // Avoid account enumeration while keeping local preview flow clear
      res.json({
        message: 'If an account matches this email, a reset verification code has been generated.',
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    db.passwordResets = db.passwordResets.filter((r) => r.email !== email);
    db.passwordResets.push({
      email,
      codeHash: hashSecret(code),
      expiresAt: Date.now() + 15 * 60 * 1000,
    });
    persistDb();
    logActivity(email, 'PASSWORD_RESET_REQUESTED', 'Generated temporary reset verification code');

    // Note: Since no SMTP provider is configured in this preview environment,
    // we surface the code directly in development preview so the user can test reset end-to-end.
    res.json({
      message:
        'Verification code generated (valid 15 minutes). Connect an SMTP adapter in production to email this code.',
      previewResetCode: code,
    });
  });

  app.post('/api/auth/reset-password', authLimiter, (req: Request, res: Response) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!isValidEmail(email) || !code || newPassword.length < 8) {
      res.status(400).json({
        error: 'Valid email, 6-digit verification code, and new password (8+ chars) are required.',
      });
      return;
    }

    const db = getDb();
    const resetEntry = db.passwordResets.find(
      (r) => r.email === email && r.expiresAt > Date.now()
    );
    if (!resetEntry || !verifySecret(code, resetEntry.codeHash)) {
      res.status(400).json({ error: 'Invalid or expired reset verification code.' });
      return;
    }

    const user = db.users.find((u) => u.email === email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    user.passwordHash = hashSecret(newPassword);
    user.updatedAt = new Date().toISOString();
    db.passwordResets = db.passwordResets.filter((r) => r.email !== email);
    persistDb();
    logActivity(email, 'PASSWORD_RESET_COMPLETED', 'Password updated via reset verification code');
    res.json({ ok: true, message: 'Password updated. You can now sign in with your new password.' });
  });

  // ==================== JOBS ROUTES ====================
  app.get('/api/jobs', async (req: Request, res: Response) => {
    const db = getDb();
    if (req.query.refresh === 'true') {
      await syncLiveJobs(true);
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const company = typeof req.query.company === 'string' ? req.query.company.trim().toLowerCase() : '';
    const location = typeof req.query.location === 'string' ? req.query.location.trim().toLowerCase() : '';
    const workMode = typeof req.query.workMode === 'string' ? req.query.workMode : 'all';
    const jobType = typeof req.query.jobType === 'string' ? req.query.jobType : 'all';
    const experienceLevel =
      typeof req.query.experienceLevel === 'string' ? req.query.experienceLevel : 'all';
    const skill = typeof req.query.skill === 'string' ? req.query.skill.trim().toLowerCase() : '';
    const sourceFilter = typeof req.query.source === 'string' ? req.query.source : 'all';
    const sortBy = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

    let filtered = db.jobs.filter((job) => job.status === 'active');

    if (q) {
      filtered = filtered.filter(
        (j) =>
          j.title.toLowerCase().includes(q) ||
          j.company.toLowerCase().includes(q) ||
          j.descriptionSummary.toLowerCase().includes(q) ||
          j.requiredSkills.some((s) => s.toLowerCase().includes(q)) ||
          j.category.toLowerCase().includes(q)
      );
    }
    if (company) {
      filtered = filtered.filter((j) => j.company.toLowerCase().includes(company));
    }
    if (location) {
      filtered = filtered.filter((j) => j.location.toLowerCase().includes(location));
    }
    if (workMode !== 'all') {
      filtered = filtered.filter((j) => j.workMode === workMode);
    }
    if (jobType !== 'all') {
      filtered = filtered.filter((j) => j.jobType === jobType);
    }
    if (experienceLevel !== 'all') {
      filtered = filtered.filter((j) => j.experienceLevel === experienceLevel);
    }
    if (skill) {
      filtered = filtered.filter((j) =>
        j.requiredSkills.some((s) => s.toLowerCase().includes(skill))
      );
    }
    if (sourceFilter === 'live') {
      filtered = filtered.filter((j) => !j.isSample);
    } else if (sourceFilter === 'sample') {
      filtered = filtered.filter((j) => j.isSample);
    }

    if (sortBy === 'newest') {
      filtered.sort((a, b) => b.postedAt.localeCompare(a.postedAt));
    } else if (sortBy === 'company') {
      filtered.sort((a, b) => a.company.localeCompare(b.company));
    } else if (sortBy === 'salary') {
      filtered.sort((a, b) => (b.salaryMax || 0) - (a.salaryMax || 0));
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const items = filtered.slice(offset, offset + limit);

    res.json({
      jobs: items,
      total,
      page,
      totalPages,
      liveCount: db.jobs.filter((j) => !j.isSample && j.status === 'active').length,
      sampleCount: db.jobs.filter((j) => j.isSample && j.status === 'active').length,
    });
  });

  app.post('/api/jobs/:id/view', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const jobId = String(req.params.id || '');
    const user = req.authUser!;
    user.recentlyViewedJobIds = [
      jobId,
      ...user.recentlyViewedJobIds.filter((id) => id !== jobId),
    ].slice(0, 10);
    persistDb();
    res.json({ recentlyViewedJobIds: user.recentlyViewedJobIds });
  });

  app.post('/api/jobs/:id/report', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const jobId = String(req.params.id || '');
    const db = getDb();
    const job = db.jobs.find((j) => j.id === jobId);
    if (!job) {
      res.status(404).json({ error: 'Job listing not found.' });
      return;
    }
    job.reportedCount += 1;
    logActivity(
      req.authUser!.email,
      'JOB_REPORTED',
      `Reported "${job.title}" at ${job.company}`
    );
    persistDb();
    res.json({ ok: true, message: 'Listing flagged for administrator review.' });
  });

  // ==================== SAVED JOBS ====================
  app.get('/api/saved-jobs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const saved = db.savedJobs.filter((s) => s.userId === req.authUser!.id);
    res.json({ savedJobs: saved });
  });

  app.post('/api/saved-jobs/:jobId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const jobId = String(req.params.jobId || '');
    const db = getDb();
    const exists = db.jobs.some((j) => j.id === jobId);
    if (!exists) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    const already = db.savedJobs.find(
      (s) => s.userId === req.authUser!.id && s.jobId === jobId
    );
    if (already) {
      res.json({ savedJob: already });
      return;
    }
    const record = {
      id: `sav-${crypto.randomUUID()}`,
      userId: req.authUser!.id,
      jobId,
      savedAt: new Date().toISOString(),
    };
    db.savedJobs.unshift(record);
    persistDb();
    res.status(201).json({ savedJob: record });
  });

  app.delete('/api/saved-jobs/:jobId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const jobId = String(req.params.jobId || '');
    const db = getDb();
    db.savedJobs = db.savedJobs.filter(
      (s) => !(s.userId === req.authUser!.id && s.jobId === jobId)
    );
    persistDb();
    res.json({ ok: true });
  });

  // ==================== APPLICATIONS TRACKER ====================
  app.get('/api/applications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const apps = db.applications.filter((a) => a.userId === req.authUser!.id);
    res.json({ applications: apps });
  });

  app.post('/api/applications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim().slice(0, 120) : '';
    const company = typeof body.company === 'string' ? body.company.trim().slice(0, 80) : '';
    if (!jobTitle || !company) {
      res.status(400).json({ error: 'Job title and company name are required.' });
      return;
    }
    const allowedStatuses: ApplicationStatus[] = [
      'Interested',
      'Applied',
      'Assessment',
      'Interview',
      'Offer',
      'Rejected',
    ];
    const status = allowedStatuses.includes(body.status as ApplicationStatus)
      ? (body.status as ApplicationStatus)
      : 'Applied';

    const now = new Date().toISOString();
    const record: ApplicationRecord = {
      id: `app-${crypto.randomUUID()}`,
      userId: req.authUser!.id,
      jobId: typeof body.jobId === 'string' ? body.jobId.slice(0, 80) : `custom-${Date.now()}`,
      jobTitle,
      company,
      location: typeof body.location === 'string' ? body.location.trim().slice(0, 80) : 'Remote',
      salary: typeof body.salary === 'string' ? body.salary.trim().slice(0, 60) : 'Not specified',
      jobType: typeof body.jobType === 'string' ? body.jobType.trim().slice(0, 40) : 'Full-time',
      status,
      interviewDate:
        typeof body.interviewDate === 'string' ? body.interviewDate.trim().slice(0, 32) : '',
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 1500) : '',
      appliedAt: now,
      updatedAt: now,
    };

    const db = getDb();
    db.applications.unshift(record);
    if (req.authUser!.notificationPrefs.consentGiven && req.authUser!.notificationPrefs.applicationReminders) {
      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID()}`,
        userId: req.authUser!.id,
        title: `Application tracked: ${jobTitle}`,
        message: `${company} added under "${status}" stage.`,
        type: 'reminder',
        read: false,
        createdAt: now,
      });
    }
    persistDb();
    res.status(201).json({ application: record });
  });

  app.patch('/api/applications/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const appRecord = db.applications.find(
      (a) => a.id === req.params.id && a.userId === req.authUser!.id
    );
    if (!appRecord) {
      res.status(404).json({ error: 'Application record not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const allowedStatuses: ApplicationStatus[] = [
      'Interested',
      'Applied',
      'Assessment',
      'Interview',
      'Offer',
      'Rejected',
    ];
    if (typeof body.status === 'string' && allowedStatuses.includes(body.status as ApplicationStatus)) {
      appRecord.status = body.status as ApplicationStatus;
    }
    if (typeof body.interviewDate === 'string') {
      appRecord.interviewDate = body.interviewDate.trim().slice(0, 32);
    }
    if (typeof body.notes === 'string') {
      appRecord.notes = body.notes.trim().slice(0, 1500);
    }
    if (typeof body.jobTitle === 'string' && body.jobTitle.trim()) {
      appRecord.jobTitle = body.jobTitle.trim().slice(0, 120);
    }
    if (typeof body.company === 'string' && body.company.trim()) {
      appRecord.company = body.company.trim().slice(0, 80);
    }
    appRecord.updatedAt = new Date().toISOString();
    persistDb();
    res.json({ application: appRecord });
  });

  app.delete('/api/applications/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const before = db.applications.length;
    db.applications = db.applications.filter(
      (a) => !(a.id === req.params.id && a.userId === req.authUser!.id)
    );
    if (db.applications.length === before) {
      res.status(404).json({ error: 'Application record not found.' });
      return;
    }
    persistDb();
    res.json({ ok: true });
  });

  // ==================== RESUMES & FILE UPLOAD ANALYZER ====================
  app.get('/api/resumes', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const resumes = db.resumes.filter((r) => r.userId === req.authUser!.id);
    res.json({ resumes });
  });

  app.post('/api/resumes', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Partial<ResumeDocument>;
    const now = new Date().toISOString();
    const resume: ResumeDocument = {
      id: `res-${crypto.randomUUID()}`,
      userId: req.authUser!.id,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 80) : 'My Resume',
      template: body.template === 'minimal' || body.template === 'modern' ? body.template : 'executive',
      personalDetails: {
        fullName: body.personalDetails?.fullName || req.authUser!.name,
        email: body.personalDetails?.email || req.authUser!.email,
        phone: body.personalDetails?.phone || '',
        location: body.personalDetails?.location || req.authUser!.preferredLocation || '',
        linkedin: body.personalDetails?.linkedin || '',
        portfolio: body.personalDetails?.portfolio || '',
        headline: body.personalDetails?.headline || req.authUser!.preferredRole || '',
      },
      summary: typeof body.summary === 'string' ? body.summary.slice(0, 1500) : '',
      education: Array.isArray(body.education) ? body.education.slice(0, 10) : [],
      skills: sanitizeStringList(body.skills || req.authUser!.skills, 40, 40),
      projects: Array.isArray(body.projects) ? body.projects.slice(0, 15) : [],
      internships: Array.isArray(body.internships) ? body.internships.slice(0, 10) : [],
      experience: Array.isArray(body.experience) ? body.experience.slice(0, 15) : [],
      certifications: sanitizeStringList(body.certifications, 20, 100),
      achievements: sanitizeStringList(body.achievements, 20, 160),
      analysisScore: typeof body.analysisScore === 'number' ? body.analysisScore : null,
      lastAnalyzedAt: body.lastAnalyzedAt || null,
      createdAt: now,
      updatedAt: now,
    };

    const db = getDb();
    db.resumes.unshift(resume);
    persistDb();
    res.status(201).json({ resume });
  });

  app.put('/api/resumes/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const existing = db.resumes.find(
      (r) => r.id === req.params.id && r.userId === req.authUser!.id
    );
    if (!existing) {
      res.status(404).json({ error: 'Resume not found.' });
      return;
    }
    const body = req.body as Partial<ResumeDocument>;
    if (typeof body.title === 'string' && body.title.trim()) existing.title = body.title.trim().slice(0, 80);
    if (body.template === 'executive' || body.template === 'minimal' || body.template === 'modern') {
      existing.template = body.template;
    }
    if (body.personalDetails) existing.personalDetails = body.personalDetails;
    if (typeof body.summary === 'string') existing.summary = body.summary.slice(0, 1500);
    if (Array.isArray(body.education)) existing.education = body.education.slice(0, 10);
    if (Array.isArray(body.skills)) existing.skills = sanitizeStringList(body.skills, 40, 40);
    if (Array.isArray(body.projects)) existing.projects = body.projects.slice(0, 15);
    if (Array.isArray(body.internships)) existing.internships = body.internships.slice(0, 10);
    if (Array.isArray(body.experience)) existing.experience = body.experience.slice(0, 15);
    if (Array.isArray(body.certifications)) {
      existing.certifications = sanitizeStringList(body.certifications, 20, 100);
    }
    if (Array.isArray(body.achievements)) {
      existing.achievements = sanitizeStringList(body.achievements, 20, 160);
    }
    if (typeof body.analysisScore === 'number') existing.analysisScore = body.analysisScore;
    if (typeof body.lastAnalyzedAt === 'string') existing.lastAnalyzedAt = body.lastAnalyzedAt;
    existing.updatedAt = new Date().toISOString();
    persistDb();
    res.json({ resume: existing });
  });

  app.delete('/api/resumes/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    db.resumes = db.resumes.filter(
      (r) => !(r.id === req.params.id && r.userId === req.authUser!.id)
    );
    persistDb();
    res.json({ ok: true });
  });

  app.post(
    '/api/resumes/upload-analyze',
    requireAuth,
    aiLimiter,
    upload.single('resume'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const targetJobDescription =
          typeof req.body?.targetJobDescription === 'string'
            ? req.body.targetJobDescription
            : undefined;
        let extractedText =
          typeof req.body?.resumeText === 'string' ? req.body.resumeText.trim() : '';

        if (req.file) {
          const ext = path.extname(req.file.originalname).toLowerCase();
          if (ext !== '.pdf' && ext !== '.docx') {
            res.status(400).json({ error: 'Only PDF and DOCX files are supported.' });
            return;
          }
          if (!hasValidDocumentSignature(req.file.buffer, ext)) {
            res.status(400).json({
              error: 'Invalid file contents. Please upload a genuine PDF or DOCX document.',
            });
            return;
          }

          if (ext === '.pdf') {
            const pdf = await getDocumentProxy(new Uint8Array(req.file.buffer));
            const result = await extractText(pdf, { mergePages: true });
            extractedText = (Array.isArray(result.text) ? result.text.join('\n') : result.text || '').trim();
          } else {
            const result = await mammoth.extractRawText({ buffer: req.file.buffer });
            extractedText = (result.value || '').trim();
          }
        }

        if (!extractedText || extractedText.length < 40) {
          res.status(400).json({
            error:
              'Could not extract sufficient readable text from the document. Ensure the PDF/DOCX contains selectable text (not a flat scanned image) or paste your resume text.',
          });
          return;
        }

        const analysis = await aiAnalyzeResume(extractedText, targetJobDescription);

        // Save score onto user's latest resume if one exists
        const db = getDb();
        const latestResume = db.resumes.find((r) => r.userId === req.authUser!.id);
        if (latestResume) {
          latestResume.analysisScore = analysis.estimatedScore;
          latestResume.lastAnalyzedAt = new Date().toISOString();
          persistDb();
        }
        logActivity(
          req.authUser!.email,
          'RESUME_ANALYZED',
          `Analyzed resume (Estimated score: ${analysis.estimatedScore}/100)`
        );

        res.json({ analysis, extractedPreview: extractedText.slice(0, 600) });
      } catch (err) {
        const status = err instanceof GeminiServiceError ? err.statusCode : 500;
        const msg = err instanceof Error ? err.message : 'Resume analysis failed.';
        logServerError('/api/resumes/upload-analyze', msg);
        res.status(status).json({ error: msg });
      }
    }
  );

  // ==================== NOTIFICATIONS & SKILLS PROGRESS ====================
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const items = db.notifications.filter((n) => n.userId === req.authUser!.id).slice(0, 40);
    res.json({
      notifications: items,
      unreadCount: items.filter((n) => !n.read).length,
    });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    for (const n of db.notifications) {
      if (n.userId === req.authUser!.id) n.read = true;
    }
    persistDb();
    res.json({ ok: true });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const item = db.notifications.find(
      (n) => n.id === req.params.id && n.userId === req.authUser!.id
    );
    if (item) {
      item.read = true;
      persistDb();
    }
    res.json({ ok: true });
  });

  app.post('/api/notifications/preferences', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as Partial<UserProfile['notificationPrefs']>;
    user.notificationPrefs = {
      jobAlerts: Boolean(body.jobAlerts),
      applicationReminders: Boolean(body.applicationReminders),
      interviewPrepTips: Boolean(body.interviewPrepTips),
      consentGiven: Boolean(body.consentGiven),
    };
    user.updatedAt = new Date().toISOString();
    persistDb();
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/skill-progress/toggle', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const skill = typeof req.body?.skill === 'string' ? req.body.skill.trim().slice(0, 60) : '';
    if (!skill) {
      res.status(400).json({ error: 'Skill name is required.' });
      return;
    }
    const user = req.authUser!;
    if (user.completedSkills.includes(skill)) {
      user.completedSkills = user.completedSkills.filter((s) => s !== skill);
    } else {
      user.completedSkills.push(skill);
    }
    user.updatedAt = new Date().toISOString();
    persistDb();
    res.json({ user: sanitizeUser(user) });
  });

  // ==================== AI ROUTES (SERVER-SIDE GEMINI) ====================
  app.post('/api/ai/job-match', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 400) : '';
      if (!query) {
        res.status(400).json({ error: 'Please enter a natural-language search query or career goal.' });
        return;
      }
      const db = getDb();
      const activeJobs = db.jobs.filter((j) => j.status === 'active');
      const profile = req.authUser!.consentAIProfile ? sanitizeUser(req.authUser!) : null;
      const result = await aiJobSearchAndMatch(query, activeJobs, profile);
      res.json(result);
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      const msg = err instanceof Error ? err.message : 'AI job matching failed.';
      logServerError('/api/ai/job-match', msg);
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/ai/resume-assist', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const action = req.body?.action;
      if (
        action !== 'summary' &&
        action !== 'improve_experience' &&
        action !== 'improve_project' &&
        action !== 'suggest_skills'
      ) {
        res.status(400).json({ error: 'Unsupported resume assistance action.' });
        return;
      }
      const payload = (req.body?.payload || {}) as Record<string, unknown>;
      const result = await aiResumeAssist(action, payload);
      res.json(result);
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      const msg = err instanceof Error ? err.message : 'Resume assistant failed.';
      logServerError('/api/ai/resume-assist', msg);
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/ai/chat', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
      if (!message) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }
      const history = Array.isArray(req.body?.history) ? (req.body.history as ChatMessage[]) : [];
      const useProfileContext =
        Boolean(req.body?.useProfileContext) && req.authUser!.consentAIProfile;
      const reply = await aiCareerAssistantChat(
        history,
        message,
        sanitizeUser(req.authUser!),
        useProfileContext
      );
      res.json({ reply });
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      const msg = err instanceof Error ? err.message : 'Career AI Assistant failed.';
      logServerError('/api/ai/chat', msg);
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/ai/interview', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const mode = req.body?.mode;
      if (mode === 'evaluate') {
        const jobRole = typeof req.body?.jobRole === 'string' ? req.body.jobRole.trim() : '';
        const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
        const userAnswer = typeof req.body?.userAnswer === 'string' ? req.body.userAnswer.trim() : '';
        if (!jobRole || !question || userAnswer.length < 15) {
          res.status(400).json({
            error: 'Please enter a response of at least 15 characters to receive feedback.',
          });
          return;
        }
        const evaluation = await aiEvaluateInterviewAnswer({ jobRole, question, userAnswer });
        res.json({ evaluation });
        return;
      }

      const jobRole =
        typeof req.body?.jobRole === 'string' && req.body.jobRole.trim()
          ? req.body.jobRole.trim().slice(0, 80)
          : 'Software Engineer';
      const experienceLevel =
        typeof req.body?.experienceLevel === 'string'
          ? req.body.experienceLevel.slice(0, 50)
          : 'Fresher (0-1 yrs)';
      const category =
        typeof req.body?.category === 'string'
          ? (req.body.category as 'Technical' | 'HR' | 'Behavioral' | 'Fresher' | 'Mixed')
          : 'Mixed';

      const prep = await aiGenerateInterviewPrep({ jobRole, experienceLevel, category });
      res.json(prep);
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      const msg = err instanceof Error ? err.message : 'Interview prep generation failed.';
      logServerError('/api/ai/interview', msg);
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/ai/skill-gap', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userSkills = sanitizeStringList(req.body?.userSkills, 40, 40);
      const targetRole =
        typeof req.body?.targetRole === 'string' && req.body.targetRole.trim()
          ? req.body.targetRole.trim().slice(0, 100)
          : '';
      const targetSkills = sanitizeStringList(req.body?.targetSkills, 25, 40);
      const targetDescription =
        typeof req.body?.targetDescription === 'string'
          ? req.body.targetDescription.slice(0, 2000)
          : undefined;

      if (!targetRole) {
        res.status(400).json({ error: 'Please choose or enter a target job role.' });
        return;
      }
      const report = await aiAnalyzeSkillGap({
        userSkills,
        targetRole,
        targetSkills,
        targetDescription,
      });
      res.json({ report });
    } catch (err) {
      const status = err instanceof GeminiServiceError ? err.statusCode : 500;
      const msg = err instanceof Error ? err.message : 'Skill gap analysis failed.';
      logServerError('/api/ai/skill-gap', msg);
      res.status(status).json({ error: msg });
    }
  });

  // ==================== ADMIN ROUTES (RBAC PROTECTED) ====================
  app.get('/api/admin/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const envPasscodeSet = Boolean((process.env.ADMIN_PASSCODE || '').trim());
    const claimed = Boolean(db.adminConfig.claimedHash);
    res.json({
      isAdmin: req.authUser!.role === 'admin',
      envPasscodeSet,
      claimed,
    });
  });

  app.post('/api/admin/claim', requireAuth, authLimiter, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();

    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Admin passcode must be at least 6 characters.' });
      return;
    }

    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid server ADMIN_PASSCODE.' });
        return;
      }
      req.authUser!.role = 'admin';
      logActivity(req.authUser!.email, 'ADMIN_VERIFIED', 'Verified via configured ADMIN_PASSCODE');
      persistDb();
      res.json({ user: sanitizeUser(req.authUser!) });
      return;
    }

    if (!db.adminConfig.claimedHash) {
      db.adminConfig.claimedHash = hashSecret(passcode);
      db.adminConfig.claimedByEmail = req.authUser!.email;
      req.authUser!.role = 'admin';
      logActivity(req.authUser!.email, 'ADMIN_CLAIMED', 'Claimed initial workspace admin access');
      persistDb();
      res.json({ user: sanitizeUser(req.authUser!) });
      return;
    }

    if (!verifySecret(passcode, db.adminConfig.claimedHash)) {
      res.status(403).json({ error: 'Invalid admin passcode.' });
      return;
    }

    req.authUser!.role = 'admin';
    logActivity(req.authUser!.email, 'ADMIN_VERIFIED', 'Verified admin access');
    persistDb();
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  app.get('/api/admin/overview', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const reportedJobs = db.jobs.filter((j) => j.reportedCount > 0);
    res.json({
      stats: {
        totalUsers: db.users.length,
        totalJobs: db.jobs.length,
        liveJobs: db.jobs.filter((j) => !j.isSample).length,
        sampleJobs: db.jobs.filter((j) => j.isSample).length,
        totalApplications: db.applications.length,
        reportedListingsCount: reportedJobs.length,
      },
      categories: db.adminConfig.categories,
      providers: db.adminConfig.providers,
      reportedJobs,
      recentActivity: db.activityLogs.slice(0, 25),
      recentErrors: db.errorLogs.slice(0, 25),
    });
  });

  app.post('/api/admin/jobs', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const company = typeof body.company === 'string' ? body.company.trim().slice(0, 80) : '';
    const externalUrl =
      typeof body.externalUrl === 'string' ? body.externalUrl.trim() : 'https://example.org';

    if (!title || !company) {
      res.status(400).json({ error: 'Job title and company are required.' });
      return;
    }
    if (!isValidSafeHttpUrl(externalUrl)) {
      res.status(400).json({ error: 'External URL must use http:// or https://.' });
      return;
    }

    const job: JobListing = {
      id: `adm-${crypto.randomUUID()}`,
      title,
      company,
      location: typeof body.location === 'string' ? body.location.trim().slice(0, 80) : 'Remote',
      workMode:
        body.workMode === 'Onsite' || body.workMode === 'Hybrid' ? body.workMode : 'Remote',
      jobType:
        body.jobType === 'Part-time' || body.jobType === 'Internship'
          ? body.jobType
          : 'Full-time',
      experienceLevel:
        body.experienceLevel === 'Fresher' ||
        body.experienceLevel === 'Mid-level' ||
        body.experienceLevel === 'Senior'
          ? body.experienceLevel
          : 'Entry-level',
      salary: typeof body.salary === 'string' && body.salary.trim() ? body.salary.trim().slice(0, 60) : 'Competitive',
      requiredSkills: sanitizeStringList(body.requiredSkills, 12, 40),
      descriptionSummary:
        typeof body.descriptionSummary === 'string'
          ? body.descriptionSummary.trim().slice(0, 240)
          : '',
      fullDescription:
        typeof body.fullDescription === 'string'
          ? body.fullDescription.trim().slice(0, 3000)
          : '',
      postedAt: new Date().toISOString().slice(0, 10),
      source: body.isSample ? 'Sample / Demo Listing' : 'Admin Curated',
      isSample: Boolean(body.isSample),
      externalUrl,
      category:
        typeof body.category === 'string' && body.category.trim()
          ? body.category.trim().slice(0, 60)
          : 'Software Development',
      reportedCount: 0,
      status: 'active',
    };

    const db = getDb();
    db.jobs.unshift(job);
    logActivity(req.authUser!.email, 'ADMIN_JOB_CREATED', `Added "${job.title}" at ${job.company}`);
    persistDb();
    res.status(201).json({ job });
  });

  app.delete('/api/admin/jobs/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    db.jobs = db.jobs.filter((j) => j.id !== req.params.id);
    logActivity(req.authUser!.email, 'ADMIN_JOB_DELETED', `Deleted listing ${req.params.id}`);
    persistDb();
    res.json({ ok: true });
  });

  app.post('/api/admin/reports/:jobId/resolve', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const job = db.jobs.find((j) => j.id === req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    const action = req.body?.action;
    if (action === 'archive') {
      job.status = 'archived';
    }
    job.reportedCount = 0;
    logActivity(
      req.authUser!.email,
      'ADMIN_REPORT_RESOLVED',
      `${action === 'archive' ? 'Archived' : 'Dismissed report on'} "${job.title}"`
    );
    persistDb();
    res.json({ ok: true });
  });

  app.post('/api/admin/providers/sync', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const result = await syncLiveJobs(true);
    logActivity(req.authUser!.email, 'ADMIN_PROVIDER_SYNC', result.message);
    res.json(result);
  });

  app.post('/api/admin/providers/:id/toggle', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const provider = db.adminConfig.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    provider.enabled = !provider.enabled;
    logActivity(
      req.authUser!.email,
      'ADMIN_PROVIDER_TOGGLED',
      `${provider.name} -> ${provider.enabled ? 'Enabled' : 'Disabled'}`
    );
    persistDb();
    res.json({ provider });
  });

  app.post('/api/admin/categories', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const db = getDb();
    if (!db.adminConfig.categories.includes(name)) {
      db.adminConfig.categories.push(name);
      logActivity(req.authUser!.email, 'ADMIN_CATEGORY_ADDED', `Added category "${name}"`);
      persistDb();
    }
    res.json({ categories: db.adminConfig.categories });
  });

  // ==================== VITE / STATIC SERVING ====================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI JOB HUNTER server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
