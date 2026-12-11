import React, { useCallback, useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { WorkspaceLayout, type WorkspaceTab } from './layouts/WorkspaceLayout';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { CareerAssistantPage } from './pages/CareerAssistantPage';
import { DashboardOverview } from './pages/DashboardOverview';
import { InterviewPrepPage } from './pages/InterviewPrepPage';
import { JobSearchPage } from './pages/JobSearchPage';
import { LandingPage } from './pages/LandingPage';
import { ProfilePage } from './pages/ProfilePage';
import { ResumeAnalyzerPage } from './pages/ResumeAnalyzerPage';
import { ResumeBuilderPage } from './pages/ResumeBuilderPage';
import { SavedAlertsPage } from './pages/SavedAlertsPage';
import { SkillGapPage } from './pages/SkillGapPage';
import { apiRequest } from './services/apiClient';
import type {
  ApplicationRecord,
  JobListing,
  NotificationRecord,
  ResumeDocument,
  SavedJobRecord,
  UserProfile,
} from './types';

function AppShell() {
  const { user, loading, logout, setUserDirect } = useAuth();
  const { notify } = useToast();

  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>('landing');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('register');

  // Shared workspace state backed by server persistence
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [savedJobs, setSavedJobs] = useState<SavedJobRecord[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  // Cross-tab contextual handoffs
  const [jobForInspect, setJobForInspect] = useState<JobListing | null>(null);
  const [jobForSkillGap, setJobForSkillGap] = useState<JobListing | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    try {
      const [jobsRes, savedRes, appsRes, resRes, ntfRes] = await Promise.all([
        apiRequest<{ jobs: JobListing[] }>('/api/jobs?limit=50'),
        apiRequest<{ savedJobs: SavedJobRecord[] }>('/api/saved-jobs'),
        apiRequest<{ applications: ApplicationRecord[] }>('/api/applications'),
        apiRequest<{ resumes: ResumeDocument[] }>('/api/resumes'),
        apiRequest<{ notifications: NotificationRecord[]; unreadCount: number }>(
          '/api/notifications'
        ),
      ]);
      setJobs(jobsRes.jobs);
      setSavedJobs(savedRes.savedJobs);
      setApplications(appsRes.applications);
      setResumes(resRes.resumes);
      setNotifications(ntfRes.notifications);
      setUnreadNotifications(ntfRes.unreadCount);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load workspace data.', 'error');
    }
  }, [user, notify]);

  useEffect(() => {
    if (user) {
      void loadWorkspaceData();
    } else {
      setSavedJobs([]);
      setApplications([]);
      setResumes([]);
      setNotifications([]);
      setUnreadNotifications(0);
    }
  }, [user, loadWorkspaceData]);

  const handleOpenAuth = (mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleEnterWorkspace = (section?: string) => {
    if (!user) {
      handleOpenAuth('login');
      return;
    }
    if (section) {
      setActiveTab(section as WorkspaceTab);
    }
    setViewMode('workspace');
  };

  const handleToggleSaveJob = async (jobId: string) => {
    const isSaved = savedJobs.some((s) => s.jobId === jobId);
    try {
      if (isSaved) {
        await apiRequest(`/api/saved-jobs/${jobId}`, { method: 'DELETE' });
        setSavedJobs((prev) => prev.filter((s) => s.jobId !== jobId));
        notify('Removed from saved jobs.', 'info');
      } else {
        const res = await apiRequest<{ savedJob: SavedJobRecord }>(`/api/saved-jobs/${jobId}`, {
          method: 'POST',
        });
        setSavedJobs((prev) => [res.savedJob, ...prev]);
        notify('Job saved to your bookmarks.', 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update saved job.', 'error');
    }
  };

  const handleTrackApplication = async (job: JobListing) => {
    try {
      await apiRequest('/api/applications', {
        method: 'POST',
        body: JSON.stringify({
          jobId: job.id,
          jobTitle: job.title,
          company: job.company,
          location: job.location,
          salary: job.salary,
          jobType: job.jobType,
          status: 'Applied',
        }),
      });
      await loadWorkspaceData();
      notify(`Added "${job.title}" to your Application Tracker.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not track application.', 'error');
    }
  };

  const handleJobViewed = useCallback(
    async (job: JobListing) => {
      if (!user) return;
      try {
        const res = await apiRequest<{ recentlyViewedJobIds: string[] }>(
          `/api/jobs/${job.id}/view`,
          { method: 'POST' }
        );
        setUserDirect({ ...user, recentlyViewedJobIds: res.recentlyViewedJobIds });
      } catch {
        // Non-blocking history update
      }
    },
    [user, setUserDirect]
  );

  const handleToggleSkillComplete = async (skill: string) => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/skill-progress/toggle', {
        method: 'POST',
        body: JSON.stringify({ skill }),
      });
      setUserDirect(res.user);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update skill progress.', 'error');
    }
  };

  const handleLogout = async () => {
    await logout();
    setViewMode('landing');
    setActiveTab('dashboard');
    notify('Signed out safely.', 'info');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Loading AI JOB HUNTER...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {viewMode === 'landing' || !user ? (
        <LandingPage
          isAuthenticated={Boolean(user)}
          onOpenAuth={handleOpenAuth}
          onEnterWorkspace={handleEnterWorkspace}
        />
      ) : (
        <WorkspaceLayout
          user={user}
          activeTab={activeTab}
          unreadNotifications={unreadNotifications}
          onSelectTab={setActiveTab}
          onBackToLanding={() => setViewMode('landing')}
          onLogout={handleLogout}
        >
          {activeTab === 'dashboard' && (
            <DashboardOverview
              user={user}
              jobs={jobs}
              savedJobs={savedJobs}
              applications={applications}
              resumes={resumes}
              onNavigate={(tab) => setActiveTab(tab as WorkspaceTab)}
              onInspectJob={(job) => {
                setJobForInspect(job);
                setActiveTab('jobs');
              }}
            />
          )}

          {activeTab === 'jobs' && (
            <JobSearchPage
              savedJobs={savedJobs}
              onToggleSave={handleToggleSaveJob}
              onTrackApplication={handleTrackApplication}
              onOpenSkillGap={(job) => {
                setJobForSkillGap(job);
                setActiveTab('skill-gap');
              }}
              onJobViewed={handleJobViewed}
              selectedJobExternal={jobForInspect}
              onClearExternalSelection={() => setJobForInspect(null)}
            />
          )}

          {activeTab === 'builder' && (
            <ResumeBuilderPage
              user={user}
              resumes={resumes}
              onRefreshResumes={loadWorkspaceData}
            />
          )}

          {activeTab === 'analyzer' && (
            <ResumeAnalyzerPage jobs={jobs} onRefreshResumes={loadWorkspaceData} />
          )}

          {activeTab === 'assistant' && <CareerAssistantPage user={user} />}

          {activeTab === 'interview' && <InterviewPrepPage user={user} />}

          {activeTab === 'skill-gap' && (
            <SkillGapPage
              user={user}
              jobs={jobs}
              initialJob={jobForSkillGap}
              onToggleSkillComplete={handleToggleSkillComplete}
            />
          )}

          {activeTab === 'applications' && (
            <ApplicationsPage
              applications={applications}
              onRefreshApplications={loadWorkspaceData}
            />
          )}

          {activeTab === 'saved' && (
            <SavedAlertsPage
              user={user}
              jobs={jobs}
              savedJobs={savedJobs}
              notifications={notifications}
              onToggleSave={handleToggleSaveJob}
              onInspectJob={(job) => {
                setJobForInspect(job);
                setActiveTab('jobs');
              }}
              onRefreshNotifications={loadWorkspaceData}
              onUserUpdated={setUserDirect}
            />
          )}

          {activeTab === 'profile' && (
            <ProfilePage onOpenAdmin={() => setActiveTab('admin')} />
          )}

          {activeTab === 'admin' && <AdminDashboardPage />}
        </WorkspaceLayout>
      )}

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => {
          setViewMode('workspace');
          setActiveTab('dashboard');
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
