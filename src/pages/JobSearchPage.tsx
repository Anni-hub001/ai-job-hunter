import React, { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Flag,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { AIJobSearchResponse, JobListing, SavedJobRecord } from '../types';

interface JobSearchPageProps {
  savedJobs: SavedJobRecord[];
  onToggleSave: (jobId: string) => Promise<void>;
  onTrackApplication: (job: JobListing) => Promise<void>;
  onOpenSkillGap: (job: JobListing) => void;
  onJobViewed: (job: JobListing) => void;
  selectedJobExternal?: JobListing | null;
  onClearExternalSelection?: () => void;
}

export function JobSearchPage({
  savedJobs,
  onToggleSave,
  onTrackApplication,
  onOpenSkillGap,
  onJobViewed,
  selectedJobExternal,
  onClearExternalSelection,
}: JobSearchPageProps) {
  const { notify } = useToast();

  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [liveCount, setLiveCount] = useState(0);
  const [sampleCount, setSampleCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Filters
  const [q, setQ] = useState('');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('');
  const [workMode, setWorkMode] = useState('all');
  const [jobType, setJobType] = useState('all');
  const [experienceLevel, setExperienceLevel] = useState('all');
  const [skill, setSkill] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  // Natural-language AI match
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AIJobSearchResponse | null>(null);

  // Selected job detail modal
  const [activeJob, setActiveJob] = useState<JobListing | null>(null);

  useEffect(() => {
    if (selectedJobExternal) {
      setActiveJob(selectedJobExternal);
      onJobViewed(selectedJobExternal);
      onClearExternalSelection?.();
    }
  }, [selectedJobExternal, onJobViewed, onClearExternalSelection]);

  const fetchJobs = useCallback(
    async (refresh = false) => {
      if (refresh) setSyncing(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams({
          q,
          company,
          location,
          workMode,
          jobType,
          experienceLevel,
          skill,
          source: sourceFilter,
          sort: sortBy,
          page: String(page),
          limit: '9',
          ...(refresh ? { refresh: 'true' } : {}),
        });
        const data = await apiRequest<{
          jobs: JobListing[];
          total: number;
          page: number;
          totalPages: number;
          liveCount: number;
          sampleCount: number;
        }>(`/api/jobs?${params.toString()}`);
        setJobs(data.jobs);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        setLiveCount(data.liveCount);
        setSampleCount(data.sampleCount);
        if (refresh) {
          notify(`Job catalog refreshed (${data.liveCount} live, ${data.sampleCount} sample).`, 'success');
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load job listings.', 'error');
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [q, company, location, workMode, jobType, experienceLevel, skill, sourceFilter, sortBy, page, notify]
  );

  useEffect(() => {
    void fetchJobs(false);
  }, [fetchJobs]);

  const handleNaturalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    try {
      const data = await apiRequest<AIJobSearchResponse>('/api/ai/job-match', {
        method: 'POST',
        body: JSON.stringify({ query: aiQuery.trim() }),
      });
      setAiResult(data);
      notify('AI matching completed based on your query and profile.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI search failed.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleOpenJob = (job: JobListing) => {
    setActiveJob(job);
    onJobViewed(job);
  };

  const handleReportJob = async (jobId: string) => {
    try {
      await apiRequest(`/api/jobs/${jobId}/report`, { method: 'POST' });
      notify('Listing reported for admin review.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not report listing.', 'error');
    }
  };

  const savedSet = new Set(savedJobs.map((s) => s.jobId));
  const aiMatchMap = new Map(aiResult?.recommendations.map((r) => [r.jobId, r]) || []);

  return (
    <div className="space-y-6">
      {/* Header & Provider Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Job Search Engine
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Showing <span className="font-mono-tabular font-semibold">{liveCount}</span> live feed roles
            and <span className="font-mono-tabular font-semibold">{sampleCount}</span> clearly labeled
            sample/demo listings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchJobs(true)}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing live feed...' : 'Sync Live Feed'}
        </button>
      </div>

      {/* Natural-Language AI Search Bar */}
      <form
        onSubmit={handleNaturalSearch}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
      >
        <label className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 mb-2">
          <Sparkles className="w-4 h-4" />
          Natural-Language AI Job Matching
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            placeholder="e.g., Find remote entry-level React or Python roles suited for a recent graduate..."
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={aiLoading || !aiQuery.trim()}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap"
          >
            {aiLoading ? 'Analyzing Matches...' : 'Match with AI'}
          </button>
        </div>

        {aiResult && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Interpreted Goal: <span className="font-normal text-slate-600 dark:text-slate-300">{aiResult.interpretedIntent}</span>
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Suggested job titles: {aiResult.suggestedJobTitles.join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAiResult(null)}
                className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              >
                Clear AI match
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Structured Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Job title or keyword"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <input
            type="text"
            value={company}
            onChange={(e) => {
              setCompany(e.target.value);
              setPage(1);
            }}
            placeholder="Company name"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              setPage(1);
            }}
            placeholder="Location (e.g., Austin, Remote)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={skill}
            onChange={(e) => {
              setSkill(e.target.value);
              setPage(1);
            }}
            placeholder="Required skill (e.g., SQL, React)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <select
            value={workMode}
            onChange={(e) => {
              setWorkMode(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Work Modes</option>
            <option value="Remote">Remote</option>
            <option value="Hybrid">Hybrid</option>
            <option value="Onsite">Work from Office (Onsite)</option>
          </select>

          <select
            value={jobType}
            onChange={(e) => {
              setJobType(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Job Types</option>
            <option value="Full-time">Full-time</option>
            <option value="Part-time">Part-time</option>
            <option value="Internship">Internship</option>
          </select>

          <select
            value={experienceLevel}
            onChange={(e) => {
              setExperienceLevel(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Experience Levels</option>
            <option value="Fresher">Fresher</option>
            <option value="Entry-level">Entry-level</option>
            <option value="Mid-level">Mid-level</option>
            <option value="Senior">Senior</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Data Sources</option>
            <option value="live">Live Feed Only</option>
            <option value="sample">Sample / Demo Only</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="newest">Sort: Newest</option>
            <option value="salary">Sort: Salary (High-Low)</option>
            <option value="company">Sort: Company A-Z</option>
          </select>
        </div>
      </div>

      {/* Job Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-60 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No matching opportunities found
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Try clearing a filter or broadening your location/skill keyword.
          </p>
          <button
            type="button"
            onClick={() => {
              setQ('');
              setCompany('');
              setLocation('');
              setWorkMode('all');
              setJobType('all');
              setExperienceLevel('all');
              setSkill('');
              setSourceFilter('all');
              setPage(1);
            }}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {jobs.map((job) => {
            const isSaved = savedSet.has(job.id);
            const aiMatch = aiMatchMap.get(job.id);

            return (
              <article
                key={job.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      {job.company}
                    </span>
                    <span className="font-mono-tabular shrink-0">
                      {job.isSample ? 'Sample / Demo' : 'Live Feed'}
                    </span>
                  </div>

                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {job.title}
                  </h2>

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {job.location}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{job.workMode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{job.jobType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{job.experienceLevel}</span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                    {job.descriptionSummary}
                  </p>

                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Skills: {job.requiredSkills.join(' · ') || 'General'}
                  </p>

                  {aiMatch && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1">
                      <p className="font-semibold text-blue-700 dark:text-blue-400 font-mono-tabular">
                        AI Match Estimate: {aiMatch.matchScore}%
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">{aiMatch.whyItMatches}</p>
                      {aiMatch.missingQualifications.length > 0 && (
                        <p className="text-amber-700 dark:text-amber-400">
                          Gaps: {aiMatch.missingQualifications.join(', ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200 truncate">
                      {job.salary}
                    </span>
                    <span className="font-mono-tabular shrink-0">{job.postedAt}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenJob(job)}
                      className="flex-1 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 px-3 py-2 text-xs font-semibold text-white"
                    >
                      Details &amp; Apply
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleSave(job.id)}
                      aria-label={isSaved ? 'Unsave job' : 'Save job'}
                      className={`p-2 rounded-lg border transition-colors ${
                        isSaved
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSkillGap(job)}
                      aria-label="Compare skills for this job"
                      title="Run Skill Gap Analysis"
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Target className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="font-mono-tabular">
          Page {page} of {totalPages} ({total} total)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Job Detail Modal */}
      {activeJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {activeJob.company} · {activeJob.source}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                  {activeJob.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveJob(null)}
                aria-label="Close job details"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5 text-sm">
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-4">
                <span>Location: {activeJob.location}</span>
                <span aria-hidden="true">·</span>
                <span>Mode: {activeJob.workMode}</span>
                <span aria-hidden="true">·</span>
                <span>Type: {activeJob.jobType}</span>
                <span aria-hidden="true">·</span>
                <span>Level: {activeJob.experienceLevel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">Salary: {activeJob.salary}</span>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Required Skills
                </h3>
                <p className="text-sm text-slate-800 dark:text-slate-200">
                  {activeJob.requiredSkills.join(' · ') || 'Not specified'}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Role Description
                </h3>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                  {activeJob.fullDescription}
                </p>
              </div>

              {activeJob.isSample && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                  This is a Sample / Demo Listing provided for career matching, skill gap planning,
                  and application tracking practice.
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => void handleReportJob(activeJob.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-600"
              >
                <Flag className="w-3.5 h-3.5" />
                Report Listing
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onOpenSkillGap(activeJob);
                    setActiveJob(null);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                >
                  Check Skill Gap
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onTrackApplication(activeJob);
                    setActiveJob(null);
                  }}
                  className="rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Track Application
                </button>
                {!activeJob.isSample && activeJob.externalUrl && (
                  <a
                    href={activeJob.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Apply Externally
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
