import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Circle, Target } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { JobListing, SkillGapReport, UserProfile } from '../types';

interface SkillGapPageProps {
  user: UserProfile;
  jobs: JobListing[];
  initialJob?: JobListing | null;
  onToggleSkillComplete: (skill: string) => Promise<void>;
}

export function SkillGapPage({
  user,
  jobs,
  initialJob,
  onToggleSkillComplete,
}: SkillGapPageProps) {
  const { notify } = useToast();
  const [selectedJobId, setSelectedJobId] = useState(initialJob?.id || jobs[0]?.id || '');
  const [targetRole, setTargetRole] = useState(
    initialJob?.title || user.preferredRole || 'Junior Full-Stack Software Engineer'
  );
  const [targetSkillsText, setTargetSkillsText] = useState(
    initialJob?.requiredSkills.join(', ') || 'TypeScript, React, Node.js, SQL, REST APIs, Git'
  );
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<SkillGapReport | null>(null);

  useEffect(() => {
    if (initialJob) {
      setSelectedJobId(initialJob.id);
      setTargetRole(initialJob.title);
      setTargetSkillsText(initialJob.requiredSkills.join(', '));
    }
  }, [initialJob]);

  const handleSelectJob = (jobId: string) => {
    setSelectedJobId(jobId);
    const job = jobs.find((j) => j.id === jobId);
    if (job) {
      setTargetRole(job.title);
      setTargetSkillsText(job.requiredSkills.join(', '));
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const targetSkills = targetSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const selectedJob = jobs.find((j) => j.id === selectedJobId);
      const data = await apiRequest<{ report: SkillGapReport }>('/api/ai/skill-gap', {
        method: 'POST',
        body: JSON.stringify({
          userSkills: Array.from(new Set([...user.skills, ...user.completedSkills])),
          targetRole,
          targetSkills,
          targetDescription: selectedJob?.fullDescription,
        }),
      });
      setReport(data.report);
      notify('Skill gap roadmap generated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Skill gap analysis failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const completedSet = new Set(user.completedSkills.map((s) => s.toLowerCase()));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Skill Gap Analyzer &amp; Learning Roadmap
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Compare your current skills ({user.skills.length} in profile) against a target role and
          mark skills completed as you learn.
        </p>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Pick a Saved/Active Listing
            </label>
            <select
              value={selectedJobId}
              onChange={(e) => handleSelectJob(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">Custom Target Role</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} — {j.company}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Target Role Title
            </label>
            <input
              type="text"
              required
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Target Required Skills (comma-separated)
            </label>
            <input
              type="text"
              value={targetSkillsText}
              onChange={(e) => setTargetSkillsText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2 text-xs font-semibold text-white"
          >
            {loading ? 'Analyzing Skill Gaps...' : 'Analyze Skill Gap'}
          </button>
        </div>
      </form>

      {!report ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <Target className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Run an analysis to visualize your skill alignment
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Select any listing above or enter a custom role to generate a prioritized learning roadmap.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Visual Skill Match Chart */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Target Role Readiness</p>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {report.targetRole}
                </h2>
              </div>
              <span className="font-mono-tabular text-3xl font-bold text-blue-600 dark:text-blue-400">
                {report.matchPercentage}%
              </span>
            </div>

            {/* Segmented Bar Chart */}
            <div className="h-4 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                className="bg-emerald-600 h-full transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, report.matchPercentage))}%` }}
                title={`Existing Skill Match: ${report.matchPercentage}%`}
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-6 text-xs text-slate-600 dark:text-slate-400">
              <span>
                Existing Skills Matched:{' '}
                <strong className="font-mono-tabular text-slate-900 dark:text-white">
                  {report.existingSkills.length}
                </strong>
              </span>
              <span>
                Missing Skills:{' '}
                <strong className="font-mono-tabular text-slate-900 dark:text-white">
                  {report.missingSkills.length}
                </strong>
              </span>
              <span>
                Completed in Tracker:{' '}
                <strong className="font-mono-tabular text-slate-900 dark:text-white">
                  {user.completedSkills.length}
                </strong>
              </span>
            </div>
          </div>

          {/* Existing vs Missing + Priority Areas */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Skills Comparison (Mark Completed)
              </h3>

              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
                  Existing Skills
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {report.existingSkills.join(' · ') || 'None matched yet'}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-2">
                  Missing &amp; Recommended Skills (Click to mark completed)
                </p>
                <div className="space-y-2">
                  {Array.from(new Set([...report.missingSkills, ...report.recommendedSkills])).map(
                    (skill) => {
                      const done = completedSet.has(skill.toLowerCase());
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => void onToggleSkillComplete(skill)}
                          className="flex w-full items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs hover:border-blue-400 transition-colors"
                        >
                          <span className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                            {done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-400" />
                            )}
                            <span className={done ? 'line-through text-slate-400' : ''}>{skill}</span>
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {done ? 'Completed' : 'Mark done'}
                          </span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Priority Learning Areas
              </h3>
              <div className="space-y-3">
                {report.priorityAreas.map((area, i) => (
                  <div
                    key={i}
                    className="border-b border-slate-100 dark:border-slate-800 pb-3 last:border-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-900 dark:text-white">{area.skill}</span>
                      <span
                        className={
                          area.priority === 'High'
                            ? 'text-red-600 dark:text-red-400'
                            : area.priority === 'Medium'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-blue-600 dark:text-blue-400'
                        }
                      >
                        {area.priority} Priority
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{area.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Learning Roadmap & Resources */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Beginner-Friendly Learning Roadmap
              </h3>
              <div className="space-y-4">
                {report.roadmap.map((step, idx) => (
                  <div
                    key={idx}
                    className="border-t border-slate-100 dark:border-slate-800 pt-3 first:border-0 first:pt-0"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                      <span>{step.phase}</span>
                      <span className="font-mono-tabular text-blue-600 dark:text-blue-400">
                        {step.duration}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {step.focus}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                      {step.actionItems.map((act, aIdx) => (
                        <li key={aIdx}>• {act}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Suggested Learning Resources
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.resources.map((res, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {res.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {res.provider} · {res.type} · Covers {res.skillCovered}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
