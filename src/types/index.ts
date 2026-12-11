export type UserRole = 'user' | 'admin';

export type EducationLevel =
  | 'High School'
  | 'Associate Degree'
  | "Bachelor's Degree"
  | "Master's Degree"
  | 'PhD / Doctorate'
  | 'Bootcamp / Self-Taught';

export type ExperienceLevel =
  | 'Student / Intern'
  | 'Fresher (0-1 yrs)'
  | 'Entry-level (1-2 yrs)'
  | 'Mid-level (3-5 yrs)'
  | 'Senior (6+ yrs)';

export type EmploymentType =
  | 'Full-time'
  | 'Part-time'
  | 'Internship'
  | 'Contract'
  | 'Any';

export type WorkMode = 'Remote' | 'Onsite' | 'Hybrid';

export type ApplicationStatus =
  | 'Interested'
  | 'Applied'
  | 'Assessment'
  | 'Interview'
  | 'Offer'
  | 'Rejected';

export interface NotificationPreferences {
  jobAlerts: boolean;
  applicationReminders: boolean;
  interviewPrepTips: boolean;
  consentGiven: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  educationLevel: EducationLevel;
  degree: string;
  specialization: string;
  skills: string[];
  experienceLevel: ExperienceLevel;
  preferredRole: string;
  preferredLocation: string;
  employmentType: EmploymentType;
  consentAIProfile: boolean;
  notificationPrefs: NotificationPreferences;
  recentlyViewedJobIds: string[];
  completedSkills: string[];
  createdAt: string;
  updatedAt: string;
}

export interface JobListing {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode: WorkMode;
  jobType: 'Full-time' | 'Part-time' | 'Internship';
  experienceLevel: 'Fresher' | 'Entry-level' | 'Mid-level' | 'Senior';
  salary: string;
  salaryMin?: number;
  salaryMax?: number;
  requiredSkills: string[];
  descriptionSummary: string;
  fullDescription: string;
  postedAt: string;
  source: string;
  isSample: boolean;
  externalUrl: string;
  category: string;
  reportedCount: number;
  status: 'active' | 'archived';
}

export interface ResumeEducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string;
  startYear: string;
  endYear: string;
  gpa: string;
}

export interface ResumeExperienceItem {
  id: string;
  role: string;
  company: string;
  duration: string;
  location: string;
  description: string;
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  technologies: string;
  link: string;
  description: string;
}

export interface ResumeDocument {
  id: string;
  userId: string;
  title: string;
  template: 'executive' | 'minimal' | 'modern';
  personalDetails: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    portfolio: string;
    headline: string;
  };
  summary: string;
  education: ResumeEducationItem[];
  skills: string[];
  projects: ResumeProjectItem[];
  internships: ResumeExperienceItem[];
  experience: ResumeExperienceItem[];
  certifications: string[];
  achievements: string[];
  analysisScore: number | null;
  lastAnalyzedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeAnalysisResult {
  estimatedScore: number;
  structureFeedback: string;
  strengths: string[];
  improvements: string[];
  missingKeywords: string[];
  skillRecommendations: string[];
  atsGuidance: string[];
  missingSections: string[];
  jobMatchScore?: number;
  jobMatchExplanation?: string;
  disclaimer: string;
}

export interface ApplicationRecord {
  id: string;
  userId: string;
  jobId: string;
  jobTitle: string;
  company: string;
  location: string;
  salary: string;
  jobType: string;
  status: ApplicationStatus;
  interviewDate: string;
  notes: string;
  appliedAt: string;
  updatedAt: string;
}

export interface SavedJobRecord {
  id: string;
  userId: string;
  jobId: string;
  savedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'job_alert' | 'reminder' | 'system';
  read: boolean;
  createdAt: string;
}

export interface AIJobMatchRecommendation {
  jobId: string;
  matchScore: number;
  whyItMatches: string;
  missingQualifications: string[];
}

export interface AIJobSearchResponse {
  interpretedIntent: string;
  suggestedJobTitles: string[];
  recommendations: AIJobMatchRecommendation[];
}

export interface InterviewQuestionItem {
  id: string;
  question: string;
  category: 'Technical' | 'HR' | 'Behavioral' | 'Fresher';
  sampleAnswer: string;
  evaluationTip: string;
}

export interface InterviewEvaluation {
  clarityScore: number;
  relevanceScore: number;
  structureScore: number;
  strengths: string[];
  improvements: string[];
  refinedAnswer: string;
  disclaimer: string;
}

export interface SkillGapReport {
  targetRole: string;
  matchPercentage: number;
  existingSkills: string[];
  missingSkills: string[];
  recommendedSkills: string[];
  priorityAreas: Array<{
    skill: string;
    priority: 'High' | 'Medium' | 'Foundational';
    reason: string;
  }>;
  roadmap: Array<{
    phase: string;
    duration: string;
    focus: string;
    actionItems: string[];
  }>;
  resources: Array<{
    title: string;
    provider: string;
    type: string;
    skillCovered: string;
  }>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AdminOverviewData {
  stats: {
    totalUsers: number;
    totalJobs: number;
    liveJobs: number;
    sampleJobs: number;
    totalApplications: number;
    reportedListingsCount: number;
  };
  categories: string[];
  providers: Array<{
    id: string;
    name: string;
    type: 'Live Public Feed' | 'Sample Fallback' | 'Adapter Ready';
    enabled: boolean;
    lastSyncedAt: string | null;
    statusMessage: string;
  }>;
  reportedJobs: JobListing[];
  recentActivity: Array<{
    id: string;
    actor: string;
    action: string;
    detail: string;
    timestamp: string;
  }>;
  recentErrors: Array<{
    id: string;
    route: string;
    message: string;
    timestamp: string;
  }>;
}
