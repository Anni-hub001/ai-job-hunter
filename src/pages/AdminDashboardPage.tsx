import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { AdminOverviewData, JobListing, UserProfile } from '../types';

export function AdminDashboardPage() {
  const { user, setUserDirect } = useAuth();
  const { notify } = useToast();

  const [status, setStatus] = useState<{
    isAdmin: boolean;
    envPasscodeSet: boolean;
    claimed: boolean;
  } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [claiming, setClaiming] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [allJobs, setAllJobs] = useState<JobListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCategory, setNewCategory] = useState('');

  // Add Job Form
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('Remote');
  const [salary, setSalary] = useState('');
  const [workMode, setWorkMode] = useState<JobListing['workMode']>('Remote');
  const [jobType, setJobType] = useState<JobListing['jobType']>('Full-time');
  const [experienceLevel, setExperienceLevel] =
    useState<JobListing['experienceLevel']>('Entry-level');
  const [category, setCategory] = useState('Software Development');
  const [skillsText, setSkillsText] = useState('');
  const [summary, setSummary] = useState('');
  const [externalUrl, setExternalUrl] = useState('https://example.org/apply');
  const [isSample, setIsSample] = useState(false);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const st = await apiRequest<{
        isAdmin: boolean;
        envPasscodeSet: boolean;
        claimed: boolean;
      }>('/api/admin/status');
      setStatus(st);
      if (st.isAdmin) {
        const [ov, jobsRes] = await Promise.all([
          apiRequest<AdminOverviewData>('/api/admin/overview'),
          apiRequest<{ jobs: JobListing[] }>('/api/jobs?limit=50'),
        ]);
        setOverview(ov);
        setAllJobs(jobsRes.jobs);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load admin console.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleClaimOrVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaiming(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setUserDirect(res.user);
      setPasscode('');
      notify('Administrator access verified.', 'success');
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Verification failed.', 'error');
    } finally {
      setClaiming(false);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/jobs', {
        method: 'POST',
        body: JSON.stringify({
          title,
          company,
          location,
          salary,
          workMode,
          jobType,
          experienceLevel,
          category,
          requiredSkills: skillsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          descriptionSummary: summary,
          fullDescription: summary,
          externalUrl,
          isSample,
        }),
      });
      setTitle('');
      setCompany('');
      setSalary('');
      setSkillsText('');
      setSummary('');
      notify('Job listing created.', 'success');
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create listing.', 'error');
    }
  };

  const handleDeleteJob = async (id: string) => {
    try {
      await apiRequest(`/api/admin/jobs/${id}`, { method: 'DELETE' });
      notify('Listing deleted.', 'info');
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleResolveReport = async (jobId: string, action: 'dismiss' | 'archive') => {
    try {
      await apiRequest(`/api/admin/reports/${jobId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      notify(action === 'archive' ? 'Listing archived.' : 'Report dismissed.', 'success');
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to resolve report.', 'error');
    }
  };

  const handleSyncProviders = async () => {
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/providers/sync', {
        method: 'POST',
      });
      notify(res.message, 'success');
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Provider sync failed.', 'error');
    }
  };

  const handleToggleProvider = async (id: string) => {
    try {
      await apiRequest(`/api/admin/providers/${id}/toggle`, { method: 'POST' });
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Toggle failed.', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategory.trim() }),
      });
      setNewCategory('');
      notify('Category added.', 'success');
      await loadAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add category.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
        <div className="h-64 rounded-xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  if (!user || user.role !== 'admin' || !overview) {
    return (
      <div className="max-w-md mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 space-y-4">
        <div className="flex items-center gap-2.5 text-slate-900 dark:text-white">
          <Shield className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h1 className="font-display text-lg font-bold">
            {status && !status.claimed && !status.envPasscodeSet
              ? 'First-Run Admin Setup'
              : 'Administrator Verification'}
          </h1>
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {status?.envPasscodeSet
            ? 'Enter the server ADMIN_PASSCODE configured in environment secrets to unlock the Admin Dashboard.'
            : status?.claimed
              ? 'Enter the administrator passcode created during initial setup to verify your role.'
              : 'No administrator passcode has been claimed yet. Choose a strong passcode (6+ characters) to claim initial Admin Dashboard access for this workspace.'}
        </p>

        <form onSubmit={handleClaimOrVerify} className="space-y-3">
          <input
            type="password"
            required
            minLength={6}
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder={
              status && !status.claimed && !status.envPasscodeSet
                ? 'Choose an admin passcode'
                : 'Enter admin passcode'
            }
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={claiming}
            className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 py-2.5 text-sm font-semibold text-white"
          >
            {claiming
              ? 'Verifying...'
              : status && !status.claimed && !status.envPasscodeSet
                ? 'Claim Admin Access'
                : 'Unlock Admin Dashboard'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Admin Console
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Manage platform statistics, job listings, providers, categories, reported listings, and
            server logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSyncProviders()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Sync Job Providers
        </button>
      </div>

      {/* Real Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Registered Users</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {overview.stats.totalUsers}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Active Job Catalog</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {overview.stats.totalJobs}
          </p>
          <p className="text-[11px] text-slate-500">
            {overview.stats.liveJobs} live · {overview.stats.sampleJobs} sample
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Tracked Applications</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {overview.stats.totalApplications}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500">Reported Listings</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-amber-600 dark:text-amber-400">
            {overview.stats.reportedListingsCount}
          </p>
        </div>
      </div>

      {/* Providers & Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Job Data Providers
          </h2>
          <div className="space-y-3">
            {overview.providers.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{p.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {p.type} · {p.statusMessage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleProvider(p.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold shrink-0 ${
                    p.enabled
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {p.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Job Categories
          </h2>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Add new category..."
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white"
            >
              Add
            </button>
          </form>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {overview.categories.join(' · ')}
          </p>
        </section>
      </div>

      {/* Reported Listings */}
      {overview.reportedJobs.length > 0 && (
        <section className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Reported Listings Queue
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {overview.reportedJobs.map((job) => (
              <div key={job.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {job.title} — {job.company}
                  </p>
                  <p className="text-slate-500">Reports: {job.reportedCount}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleResolveReport(job.id, 'dismiss')}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolveReport(job.id, 'archive')}
                    className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white"
                  >
                    Archive Listing
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add Curated Job + Catalog Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateJob}
          className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Publish Job Listing
            </h2>
          </div>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Job Title *"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Company Name *"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              placeholder="Salary Range"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value as JobListing['workMode'])}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
            >
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Onsite">Onsite</option>
            </select>
            <select
              value={jobType}
              onChange={(e) => setJobType(e.target.value as JobListing['jobType'])}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
            >
              <option value="Full-time">Full-time</option>
              <option value="Part-time">Part-time</option>
              <option value="Internship">Internship</option>
            </select>
            <select
              value={experienceLevel}
              onChange={(e) =>
                setExperienceLevel(e.target.value as JobListing['experienceLevel'])
              }
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
            >
              <option value="Fresher">Fresher</option>
              <option value="Entry-level">Entry-level</option>
              <option value="Mid-level">Mid-level</option>
              <option value="Senior">Senior</option>
            </select>
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          >
            {overview.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="Required Skills (comma-separated)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <input
            type="url"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            placeholder="Application URL (https://...)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Role summary & responsibilities"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isSample}
              onChange={(e) => setIsSample(e.target.checked)}
            />
            <span>Mark as Sample / Demo Listing</span>
          </label>
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2 text-xs font-semibold text-white"
          >
            Publish Listing
          </button>
        </form>

        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Manage Job Listings ({allJobs.length})
          </h2>
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {allJobs.map((job) => (
              <div key={job.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {job.title}
                  </p>
                  <p className="text-slate-500 truncate">
                    {job.company} · {job.source} · {job.category}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteJob(job.id)}
                  aria-label={`Delete ${job.title}`}
                  className="text-slate-400 hover:text-red-600 shrink-0 p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Activity & Error Monitoring */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Platform Activity Log
          </h2>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {overview.recentActivity.length === 0 ? (
              <p className="text-slate-500">No activity recorded yet.</p>
            ) : (
              overview.recentActivity.map((act) => (
                <div key={act.id} className="py-2.5">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    {act.action} — {act.actor}
                  </p>
                  <p className="text-slate-500">{act.detail}</p>
                  <p className="font-mono-tabular text-[11px] text-slate-400">
                    {act.timestamp.slice(0, 19).replace('T', ' ')}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Server Error Monitor
          </h2>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {overview.recentErrors.length === 0 ? (
              <p className="text-slate-500">No server errors logged.</p>
            ) : (
              overview.recentErrors.map((err) => (
                <div key={err.id} className="py-2.5">
                  <p className="font-semibold text-red-600 dark:text-red-400">{err.route}</p>
                  <p className="text-slate-600 dark:text-slate-300">{err.message}</p>
                  <p className="font-mono-tabular text-[11px] text-slate-400">
                    {err.timestamp.slice(0, 19).replace('T', ' ')}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
