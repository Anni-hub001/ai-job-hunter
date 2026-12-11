import React, { useMemo } from 'react';
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  FileText,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  ApplicationRecord,
  JobListing,
  ResumeDocument,
  SavedJobRecord,
  UserProfile,
} from '../types';

interface DashboardOverviewProps {
  user: UserProfile;
  jobs: JobListing[];
  savedJobs: SavedJobRecord[];
  applications: ApplicationRecord[];
  resumes: ResumeDocument[];
  onNavigate: (tab: string) => void;
  onInspectJob: (job: JobListing) => void;
}

export function computeProfileCompletion(user: UserProfile): {
  percent: number;
  missingFields: string[];
} {
  const checks: Array<{ label: string; filled: boolean }> = [
    { label: 'Full name', filled: Boolean(user.name?.trim()) },
    { label: 'Education level', filled: Boolean(user.educationLevel) },
    { label: 'Degree', filled: Boolean(user.degree?.trim()) },
    { label: 'Specialization', filled: Boolean(user.specialization?.trim()) },
    { label: 'Skills (at least 2)', filled: user.skills.length >= 2 },
    { label: 'Experience level', filled: Boolean(user.experienceLevel) },
    { label: 'Preferred role', filled: Boolean(user.preferredRole?.trim()) },
    { label: 'Preferred location', filled: Boolean(user.preferredLocation?.trim()) },
  ];
  const completed = checks.filter((c) => c.filled).length;
  return {
    percent: Math.round((completed / checks.length) * 100),
    missingFields: checks.filter((c) => !c.filled).map((c) => c.label),
  };
}

export function DashboardOverview({
  user,
  jobs,
  savedJobs,
  applications,
  resumes,
  onNavigate,
  onInspectJob,
}: DashboardOverviewProps) {
  const completion = useMemo(() => computeProfileCompletion(user), [user]);

  const activeApplications = useMemo(
    () => applications.filter((a) => !['Offer', 'Rejected'].includes(a.status)),
    [applications]
  );

  const upcomingInterviews = useMemo(
    () =>
      applications.filter(
        (a) => a.status === 'Interview' || a.status === 'Assessment' || Boolean(a.interviewDate)
      ),
    [applications]
  );

  const latestResumeScore = useMemo(() => {
    const scored = resumes.find((r) => typeof r.analysisScore === 'number');
    return scored?.analysisScore ?? null;
  }, [resumes]);

  const recommendedJobs = useMemo(() => {
    const userSkillsLower = user.skills.map((s) => s.toLowerCase());
    const roleLower = (user.preferredRole || '').toLowerCase();
    const locLower = (user.preferredLocation || '').toLowerCase();

    return [...jobs]
      .map((job) => {
        let score = 0;
        for (const reqSkill of job.requiredSkills) {
          if (userSkillsLower.some((us) => us.includes(reqSkill.toLowerCase()) || reqSkill.toLowerCase().includes(us))) {
            score += 3;
          }
        }
        if (roleLower && job.title.toLowerCase().includes(roleLower)) score += 4;
        if (locLower && (job.location.toLowerCase().includes(locLower) || (locLower.includes('remote') && job.workMode === 'Remote'))) {
          score += 2;
        }
        if (user.employmentType !== 'Any' && job.jobType === user.employmentType) score += 1;
        return { job, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((item) => item.job);
  }, [jobs, user]);

  const recentlyViewedJobs = useMemo(() => {
    const map = new Map(jobs.map((j) => [j.id, j]));
    return user.recentlyViewedJobIds
      .map((id) => map.get(id))
      .filter((j): j is JobListing => Boolean(j))
      .slice(0, 4);
  }, [jobs, user.recentlyViewedJobIds]);

  const savedJobObjects = useMemo(() => {
    const map = new Map(jobs.map((j) => [j.id, j]));
    return savedJobs
      .map((s) => map.get(s.jobId))
      .filter((j): j is JobListing => Boolean(j))
      .slice(0, 4);
  }, [jobs, savedJobs]);

  const recommendedSkillsToLearn = useMemo(() => {
    const userSet = new Set(user.skills.map((s) => s.toLowerCase()));
    const completedSet = new Set(user.completedSkills.map((s) => s.toLowerCase()));
    const counts = new Map<string, number>();

    for (const job of recommendedJobs) {
      for (const skill of job.requiredSkills) {
        const lower = skill.toLowerCase();
        if (!userSet.has(lower) && !completedSet.has(lower)) {
          counts.set(skill, (counts.get(skill) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([skill]) => skill);
  }, [recommendedJobs, user.skills, user.completedSkills]);

  return (
    <div className="space-y-8">
      {/* Welcome & Profile Completion */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {user.experienceLevel} · {user.preferredRole || 'Career Explorer'}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome back, {user.name}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {completion.percent === 100
                ? 'Your career profile is complete. Use AI job matching and resume analysis to target your next role.'
                : `Complete ${completion.missingFields.slice(0, 3).join(', ')} to sharpen your role recommendations.`}
            </p>
          </div>

          <div className="w-full lg:w-72 shrink-0">
            <div className="flex items-center justify-between text-xs font-medium mb-2">
              <span className="text-slate-600 dark:text-slate-400">Profile Completion</span>
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                {completion.percent}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${completion.percent}%` }}
              />
            </div>
            {completion.percent < 100 && (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="mt-2.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Finish profile details
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Real Application & Resume KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('applications')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Applications Tracked</span>
            <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="mt-3 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {applications.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activeApplications.length} currently active
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('saved')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Saved Jobs</span>
            <Bookmark className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          </div>
          <p className="mt-3 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {savedJobs.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Bookmarked for review
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('analyzer')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Latest Resume Score</span>
            <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-3 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {latestResumeScore !== null ? `${latestResumeScore}/100` : 'Not analyzed'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {resumes.length} resume draft{resumes.length === 1 ? '' : 's'} saved
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('interview')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Interview &amp; Assessment Queue</span>
            <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-3 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {upcomingInterviews.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Roles awaiting preparation
          </p>
        </button>
      </div>

      {/* Main Two-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recommended Jobs */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Recommended for Your Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Matched by your skills ({user.skills.slice(0, 3).join(', ') || 'add skills'}) and role
                preferences.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
            >
              Browse all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recommendedJobs.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No active listings loaded yet. Visit Job Search to sync opportunities.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recommendedJobs.map((job) => (
                <div
                  key={job.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                        {job.company}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{job.workMode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{job.isSample ? 'Sample / Demo' : 'Live Feed'}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {job.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {job.requiredSkills.slice(0, 4).join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectJob(job)}
                    className="self-start sm:self-center shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    View Role
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Interview Prep Tasks & Skill Recommendations */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Interview Tasks */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Upcoming Interview Prep Tasks
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('interview')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Practice Now
              </button>
            </div>
            {upcomingInterviews.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                No interviews scheduled yet. Add applications in the Tracker or run a mock interview
                for your target role ({user.preferredRole || 'Software Engineer'}).
              </p>
            ) : (
              <ul className="space-y-3">
                {upcomingInterviews.slice(0, 4).map((app) => (
                  <li
                    key={app.id}
                    className="flex items-start justify-between gap-3 text-sm border-b border-slate-100 dark:border-slate-800 pb-2.5 last:border-0 last:pb-0"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{app.jobTitle}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {app.company} · {app.status}
                      </p>
                    </div>
                    <span className="text-xs font-mono-tabular text-blue-600 dark:text-blue-400 shrink-0">
                      {app.interviewDate || 'Set date'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Skill Improvement Recommendations */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Skill Improvement Recommendations
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('skill-gap')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open Analyzer
              </button>
            </div>
            {recommendedSkillsToLearn.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Your listed skills align closely with current recommended listings.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Skills frequently requested in roles matching your profile that are not yet listed:
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {recommendedSkillsToLearn.map((skill) => (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => onNavigate('skill-gap')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-400 transition-colors"
                    >
                      <Target className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                      {skill}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recently Viewed & Saved Jobs Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recently Viewed Jobs
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('saved')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              View history
            </button>
          </div>
          {recentlyViewedJobs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Roles you open in Job Search will appear here for quick return.
            </p>
          ) : (
            <ul className="space-y-3">
              {recentlyViewedJobs.map((job) => (
                <li key={job.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {job.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {job.company} · {job.location}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectJob(job)}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                  >
                    Open
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Saved Opportunities
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('saved')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Manage saved
            </button>
          </div>
          {savedJobObjects.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bookmark jobs while searching to compare requirements and apply later.
            </p>
          ) : (
            <ul className="space-y-3">
              {savedJobObjects.map((job) => (
                <li key={job.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {job.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {job.company} · {job.salary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectJob(job)}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                  >
                    Inspect
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Quick Action Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-900/90 text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold">Need tailored career guidance?</p>
            <p className="text-xs text-slate-300 mt-0.5">
              Ask Career AI Assistant for resume feedback, recruiter outreach emails, or a 30-day job
              search plan.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap self-start sm:self-center"
        >
          Open Career AI Assistant
        </button>
      </div>
    </div>
  );
}
