import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ApplicationRecord,
  JobListing,
  NotificationRecord,
  ResumeDocument,
  SavedJobRecord,
  UserProfile,
} from '../src/types/index.ts';
import { RemotivePublicAdapter, SAMPLE_DEMO_JOBS } from './adapters/jobProviderAdapter.ts';

/**
 * Server-side Database Store (JSON-backed persistence in .data/ai_job_hunter.json)
 * Designed with a clean repository interface so it can be swapped with Firebase Firestore
 * or PostgreSQL in production deployments.
 */

export interface StoredUser extends UserProfile {
  passwordHash: string;
}

interface PasswordResetTokenRecord {
  email: string;
  codeHash: string;
  expiresAt: number;
}

interface ActivityLogItem {
  id: string;
  actor: string;
  action: string;
  detail: string;
  timestamp: string;
}

interface ErrorLogItem {
  id: string;
  route: string;
  message: string;
  timestamp: string;
}

interface ProviderState {
  id: string;
  name: string;
  type: 'Live Public Feed' | 'Sample Fallback' | 'Adapter Ready';
  enabled: boolean;
  lastSyncedAt: string | null;
  statusMessage: string;
}

export interface DatabaseState {
  users: StoredUser[];
  jobs: JobListing[];
  resumes: ResumeDocument[];
  applications: ApplicationRecord[];
  savedJobs: SavedJobRecord[];
  notifications: NotificationRecord[];
  passwordResets: PasswordResetTokenRecord[];
  adminConfig: {
    claimedHash: string | null;
    claimedByEmail: string | null;
    categories: string[];
    providers: ProviderState[];
  };
  activityLogs: ActivityLogItem[];
  errorLogs: ErrorLogItem[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'ai_job_hunter.json');

// Runtime HMAC signing secret (falls back to secure random secret per boot)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const DEFAULT_CATEGORIES = [
  'Software Development',
  'Data & Analytics',
  'Design',
  'AI & Machine Learning',
  'Cloud & DevOps',
  'Cybersecurity',
  'Product Management',
];

function createInitialState(): DatabaseState {
  return {
    users: [],
    jobs: [...SAMPLE_DEMO_JOBS],
    resumes: [],
    applications: [],
    savedJobs: [],
    notifications: [],
    passwordResets: [],
    adminConfig: {
      claimedHash: null,
      claimedByEmail: null,
      categories: [...DEFAULT_CATEGORIES],
      providers: [
        {
          id: 'remotive-public',
          name: 'Remotive Public Remote Jobs Feed',
          type: 'Live Public Feed',
          enabled: true,
          lastSyncedAt: null,
          statusMessage: 'Ready to sync live remote roles',
        },
        {
          id: 'sample-demo',
          name: 'Curated Sample / Demo Listings',
          type: 'Sample Fallback',
          enabled: true,
          lastSyncedAt: new Date().toISOString(),
          statusMessage: 'Explicitly tagged as Sample / Demo Listing',
        },
        {
          id: 'external-adapter',
          name: 'External Job Provider Adapter (Adzuna / Greenhouse / Lever)',
          type: 'Adapter Ready',
          enabled: false,
          lastSyncedAt: null,
          statusMessage: 'Configure JOB_PROVIDER_URL or custom adapter credentials to activate',
        },
      ],
    },
    activityLogs: [],
    errorLogs: [],
  };
}

let state: DatabaseState = loadState();

function loadState(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        adminConfig: {
          ...base.adminConfig,
          ...(parsed.adminConfig || {}),
        },
      };
    }
  } catch (err) {
    console.error('Failed to read database file, initializing fresh store:', err);
  }
  const fresh = createInitialState();
  saveStateSync(fresh);
  return fresh;
}

function saveStateSync(nextState: DatabaseState = state): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_FILE);
  } catch (err) {
    console.error('Failed to persist database state:', err);
  }
}

export function getDb(): DatabaseState {
  return state;
}

export function persistDb(): void {
  saveStateSync(state);
}

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(plain, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export interface SessionPayload {
  uid: string;
  email: string;
  exp: number;
}

export function createSessionToken(uid: string, email: string): string {
  const payload: SessionPayload = {
    uid,
    email,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.uid || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _removed, ...profile } = user;
  return profile;
}

export function logActivity(actor: string, action: string, detail: string): void {
  state.activityLogs.unshift({
    id: `act-${crypto.randomUUID()}`,
    actor,
    action,
    detail: detail.slice(0, 240),
    timestamp: new Date().toISOString(),
  });
  state.activityLogs = state.activityLogs.slice(0, 100);
  persistDb();
}

export function logServerError(route: string, message: string): void {
  state.errorLogs.unshift({
    id: `err-${crypto.randomUUID()}`,
    route,
    message: message.slice(0, 300),
    timestamp: new Date().toISOString(),
  });
  state.errorLogs = state.errorLogs.slice(0, 100);
  persistDb();
}

let lastLiveSyncTime = 0;

export async function syncLiveJobs(force = false): Promise<{ syncedCount: number; liveAvailable: boolean; message: string }> {
  const now = Date.now();
  const remotiveProvider = state.adminConfig.providers.find((p) => p.id === 'remotive-public');
  if (remotiveProvider && !remotiveProvider.enabled) {
    return { syncedCount: 0, liveAvailable: false, message: 'Live provider disabled by admin.' };
  }
  if (!force && now - lastLiveSyncTime < 15 * 60 * 1000 && state.jobs.some((j) => !j.isSample)) {
    return {
      syncedCount: state.jobs.filter((j) => !j.isSample).length,
      liveAvailable: true,
      message: 'Using cached live jobs.',
    };
  }

  const adapter = new RemotivePublicAdapter();
  try {
    const liveJobs = await adapter.fetchJobs();
    if (liveJobs.length > 0) {
      lastLiveSyncTime = now;
      // Preserve admin-curated or sample jobs and merge/replace live remotive jobs while preserving reported counts
      const reportMap = new Map(state.jobs.map((j) => [j.id, j.reportedCount]));
      const nonRemotiveJobs = state.jobs.filter((j) => !j.id.startsWith('remotive-'));
      const mergedLive = liveJobs.map((j) => ({
        ...j,
        reportedCount: reportMap.get(j.id) || 0,
      }));
      state.jobs = [...mergedLive, ...nonRemotiveJobs];
      if (remotiveProvider) {
        remotiveProvider.lastSyncedAt = new Date().toISOString();
        remotiveProvider.statusMessage = `Synced ${mergedLive.length} live remote jobs`;
      }
      persistDb();
      return {
        syncedCount: mergedLive.length,
        liveAvailable: true,
        message: `Synced ${mergedLive.length} live remote roles from Remotive.`,
      };
    }
    return { syncedCount: 0, liveAvailable: false, message: 'Live feed returned 0 roles; showing sample listings.' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    if (remotiveProvider) {
      remotiveProvider.statusMessage = `Fallback active (${msg})`;
    }
    logServerError('/api/jobs/sync', `Remotive sync unavailable: ${msg}`);
    return {
      syncedCount: 0,
      liveAvailable: false,
      message: `Live job feed unavailable (${msg}). Showing clearly marked sample listings.`,
    };
  }
}

export function isValidSafeHttpUrl(urlStr: string): boolean {
  if (!urlStr) return true;
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
