import React, { useState } from 'react';
import {
  Bell,
  Bookmark,
  Briefcase,
  FileCheck2,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  Shield,
  Sun,
  Target,
  User,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type { UserProfile } from '../types';

export type WorkspaceTab =
  | 'dashboard'
  | 'jobs'
  | 'builder'
  | 'analyzer'
  | 'assistant'
  | 'interview'
  | 'skill-gap'
  | 'applications'
  | 'saved'
  | 'profile'
  | 'admin';

interface WorkspaceLayoutProps {
  user: UserProfile;
  activeTab: WorkspaceTab;
  unreadNotifications: number;
  onSelectTab: (tab: WorkspaceTab) => void;
  onBackToLanding: () => void;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'jobs', label: 'Job Search', icon: Briefcase },
  { id: 'builder', label: 'Resume Builder', icon: FileText },
  { id: 'analyzer', label: 'Resume Analyzer', icon: FileCheck2 },
  { id: 'assistant', label: 'Career AI Assistant', icon: MessageSquare },
  { id: 'interview', label: 'Interview Prep', icon: Mic },
  { id: 'skill-gap', label: 'Skill Gap', icon: Target },
  { id: 'applications', label: 'Applications', icon: Briefcase },
  { id: 'saved', label: 'Saved & Alerts', icon: Bookmark },
  { id: 'profile', label: 'Profile', icon: User },
];

export function WorkspaceLayout({
  user,
  activeTab,
  unreadNotifications,
  onSelectTab,
  onBackToLanding,
  onLogout,
  children,
}: WorkspaceLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeLabel =
    NAV_ITEMS.find((i) => i.id === activeTab)?.label ||
    (activeTab === 'admin' ? 'Admin Console' : 'Dashboard');

  const renderSidebarLinks = (closeOnSelect: boolean) => (
    <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectTab(item.id);
              if (closeOnSelect) setMobileNavOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
              active
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {item.id === 'saved' && unreadNotifications > 0 && (
              <span
                className={`font-mono-tabular text-xs font-semibold ${
                  active ? 'text-blue-100' : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {unreadNotifications}
              </span>
            )}
          </button>
        );
      })}

      {user.role === 'admin' && (
        <button
          type="button"
          onClick={() => {
            onSelectTab('admin');
            if (closeOnSelect) setMobileNavOpen(false);
          }}
          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
            activeTab === 'admin'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <Shield className="w-4 h-4 shrink-0" />
          <span>Admin Console</span>
        </button>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 no-print">
        <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onBackToLanding}
            className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
          >
            AI JOB HUNTER
          </button>
        </div>

        {renderSidebarLinks(false)}

        <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="px-2">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {user.name}
            </p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                AI JOB HUNTER
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarLinks(true)}
            <div className="border-t border-slate-200 dark:border-slate-800 p-4">
              <button
                type="button"
                onClick={() => void onLogout()}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-4 sm:px-8 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-400 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {activeLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onBackToLanding}
              title="View Landing Page"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Homepage</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('saved')}
              aria-label="Notifications and saved alerts"
              className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="sr-only">{unreadNotifications} unread notifications</span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
