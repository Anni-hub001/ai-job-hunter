import React, { useMemo, useState } from 'react';
import { Bell, Bookmark, CheckCheck, Clock } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { JobListing, NotificationRecord, SavedJobRecord, UserProfile } from '../types';

interface SavedAlertsPageProps {
  user: UserProfile;
  jobs: JobListing[];
  savedJobs: SavedJobRecord[];
  notifications: NotificationRecord[];
  onToggleSave: (jobId: string) => Promise<void>;
  onInspectJob: (job: JobListing) => void;
  onRefreshNotifications: () => Promise<void>;
  onUserUpdated: (user: UserProfile) => void;
}

export function SavedAlertsPage({
  user,
  jobs,
  savedJobs,
  notifications,
  onToggleSave,
  onInspectJob,
  onRefreshNotifications,
  onUserUpdated,
}: SavedAlertsPageProps) {
  const { notify } = useToast();
  const [prefs, setPrefs] = useState(user.notificationPrefs);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const jobMap = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const savedList = useMemo(
    () => savedJobs.map((s) => jobMap.get(s.jobId)).filter((j): j is JobListing => Boolean(j)),
    [savedJobs, jobMap]
  );

  const recentlyViewed = useMemo(
    () =>
      user.recentlyViewedJobIds
        .map((id) => jobMap.get(id))
        .filter((j): j is JobListing => Boolean(j)),
    [user.recentlyViewedJobIds, jobMap]
  );

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/notifications/preferences', {
        method: 'POST',
        body: JSON.stringify(prefs),
      });
      onUserUpdated(res.user);
      notify('Notification preferences saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save preferences.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      await onRefreshNotifications();
      notify('All notifications marked read.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update notifications.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Saved Jobs, History &amp; Alerts
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Manage your bookmarked roles, recently viewed history, and consent-based notification
          preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Saved Jobs & Recently Viewed */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Saved Jobs ({savedList.length})
              </h2>
            </div>

            {savedList.length === 0 ? (
              <p className="text-xs text-slate-500">
                You have not saved any jobs yet. Bookmark opportunities in Job Search to review them
                here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {savedList.map((job) => (
                  <div
                    key={job.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {job.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {job.company} · {job.location} · {job.salary}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onInspectJob(job)}
                        className="rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => void onToggleSave(job.id)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Recently Viewed ({recentlyViewed.length})
              </h2>
            </div>
            {recentlyViewed.length === 0 ? (
              <p className="text-xs text-slate-500">No jobs viewed yet in this account.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentlyViewed.map((job) => (
                  <div
                    key={job.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {job.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {job.company} · {job.workMode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectJob(job)}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                    >
                      View
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Notifications & Consent Preferences */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Notifications
                </h2>
              </div>
              {notifications.some((n) => !n.read) && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500">No notifications right now.</p>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border p-3 text-xs ${
                      n.read
                        ? 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-slate-500'
                        : 'border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-0.5">{n.message}</p>
                    <p className="mt-1 font-mono-tabular text-[11px] text-slate-400">
                      {n.createdAt.slice(0, 10)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <form
            onSubmit={handleSavePrefs}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Alert Preferences &amp; Consent
            </h2>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={prefs.consentGiven}
                onChange={(e) => setPrefs({ ...prefs, consentGiven: e.target.checked })}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I consent to receiving in-app alerts and reminders tailored to my saved jobs and
                application stages.
              </span>
            </label>

            <div className="space-y-2.5 pl-1 border-t border-slate-100 dark:border-slate-800 pt-3">
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  disabled={!prefs.consentGiven}
                  checked={prefs.jobAlerts}
                  onChange={(e) => setPrefs({ ...prefs, jobAlerts: e.target.checked })}
                />
                <span>New matching job notifications</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  disabled={!prefs.consentGiven}
                  checked={prefs.applicationReminders}
                  onChange={(e) =>
                    setPrefs({ ...prefs, applicationReminders: e.target.checked })
                  }
                />
                <span>Application &amp; interview reminders</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  disabled={!prefs.consentGiven}
                  checked={prefs.interviewPrepTips}
                  onChange={(e) => setPrefs({ ...prefs, interviewPrepTips: e.target.checked })}
                />
                <span>Interview preparation prompts</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingPrefs}
              className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 py-2 text-xs font-semibold text-white"
            >
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
