import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  ChevronDown,
  FileSearch,
  Layers,
  MapPin,
  MessageSquare,
  Moon,
  Search,
  Sun,
  Target,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../services/apiClient';
import type { JobListing } from '../types';

interface LandingPageProps {
  isAuthenticated: boolean;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onEnterWorkspace: (section?: string) => void;
}

const FAQ_ITEMS = [
  {
    q: 'Are the job listings on AI JOB HUNTER real?',
    a: 'Live remote roles are fetched directly from the Remotive Public Feed when online. Whenever a live external API is unavailable or when browsing curated career scenarios, listings are explicitly marked as "Sample / Demo Listing" so you always know the source.',
  },
  {
    q: 'How accurate is the AI Resume Analyzer score?',
    a: 'Scores are structured estimates comparing clarity, section completeness, and role keywords. They highlight practical improvements and ATS formatting guidance, and are never a guarantee of automated ATS screening or hiring outcomes.',
  },
  {
    q: 'Does the Career AI Assistant invent resume skills or experience?',
    a: 'No. Our AI Resume Builder and Assistant are strictly instructed to polish your real projects, internships, and coursework without fabricating degrees, employers, or metrics.',
  },
  {
    q: 'Can college students and freshers with no full-time experience use this?',
    a: 'Yes. Every module—from internship filtering and fresher mock interviews to academic project bullet improvement—is built specifically for students, recent graduates, and career switchers.',
  },
];

const SAMPLE_TESTIMONIALS = [
  {
    name: 'Meera Krishnan',
    role: 'Junior Backend Developer · Sample Profile',
    org: 'Graduated B.Tech Computer Science',
    avatar: '/src/assets/images/avatar_sample_one_1796973220100.jpg',
    quote:
      'Before organizing my capstone projects in the Resume Builder, my applications had zero structure. Identifying missing SQL and REST API keywords helped me prepare targeted applications in two weeks.',
  },
  {
    name: 'Devon Brooks',
    role: 'Product Designer · Sample Profile',
    org: 'Career Switcher from Graphic Design',
    avatar: '/src/assets/images/avatar_sample_two_1796973219520.jpg',
    quote:
      'The Skill Gap Analyzer mapped my visual design background against Product Design Systems roles and gave me a step-by-step accessibility roadmap instead of vague advice.',
  },
  {
    name: 'Hannah Park',
    role: 'Associate Data Analyst · Sample Profile',
    org: 'M.S. Applied Analytics Candidate',
    avatar: '/src/assets/images/avatar_sample_three_1796973219323.jpg',
    quote:
      'Practicing behavioral and SQL questions in Mock Interview mode with structured clarity and relevance feedback made my first technical screen feel calm and predictable.',
  },
];

export function LandingPage({
  isAuthenticated,
  onOpenAuth,
  onEnterWorkspace,
}: LandingPageProps) {
  const { theme, toggleTheme } = useTheme();
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [workModeFilter, setWorkModeFilter] = useState<'all' | 'Remote' | 'Hybrid' | 'Onsite'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [prepImgFailed, setPrepImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadJobs() {
      setJobsLoading(true);
      try {
        const params = new URLSearchParams({
          limit: '6',
          workMode: workModeFilter,
          q: searchQuery.trim(),
        });
        const data = await apiRequest<{ jobs: JobListing[] }>(`/api/jobs?${params.toString()}`);
        if (active) setJobs(data.jobs);
      } catch {
        if (active) setJobs([]);
      } finally {
        if (active) setJobsLoading(false);
      }
    }
    void loadJobs();
    return () => {
      active = false;
    };
  }, [workModeFilter, searchQuery]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-8 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            AI JOB HUNTER
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#latest-jobs"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Explore Jobs
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              FAQ
            </a>
          </nav>

          <div className="shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onEnterWorkspace('dashboard')}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
              >
                Open Workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
              >
                Get Started Free
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mb-4">
                Your Skills. Your Future. Your Next Opportunity.
              </p>
              <h1
                className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08] max-w-xl"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.75rem)', textWrap: 'balance' }}
              >
                Find Your Dream Job with AI.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Discover opportunities, improve your resume, and prepare for your next career move
                with your personal AI career assistant. Built for students, fresh graduates, and
                professionals navigating real hiring workflows.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    isAuthenticated ? onEnterWorkspace('dashboard') : onOpenAuth('register')
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-6 py-3 text-sm font-semibold text-white whitespace-nowrap transition-colors"
                >
                  {isAuthenticated ? 'Go to Dashboard' : 'Get Started Free'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#latest-jobs"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap transition-colors"
                >
                  Explore Jobs
                </a>
                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                  >
                    Sign In
                  </button>
                )}
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>PDF &amp; DOCX Resume Parsing</span>
                <span aria-hidden="true">·</span>
                <span>Natural-Language Job Matching</span>
                <span aria-hidden="true">·</span>
                <span>Kanban Application Tracker</span>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[300px] lg:min-h-[440px]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_career_workspace_1796973219005.jpg"
                    alt="Clean modern career planning workspace with laptop and leather portfolio"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 p-8 text-center text-white">
                    <Briefcase className="w-10 h-10 text-blue-400 mb-3" />
                    <p className="font-display text-lg font-semibold">AI JOB HUNTER Workspace</p>
                    <p className="text-sm text-slate-300 mt-1">
                      Structured job discovery, resume refinement, and interview preparation.
                    </p>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-6">
                  <p className="text-xs font-medium text-blue-300">End-to-End Career Workspace</p>
                  <p className="mt-1 text-sm font-medium text-white">
                    Search roles, diagnose resume gaps, and rehearse interviews in one place.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                How It Works
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-300">
                A clear workflow designed to take you from an unpolished draft to confident,
                well-tracked job applications.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="border-t border-slate-200 dark:border-slate-800 pt-6">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  01. Build Your Profile &amp; Resume
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Add your education, coursework, internships, and skills—or upload an existing PDF
                  or DOCX resume for structured formatting and ATS keyword guidance.
                </p>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-6">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  02. Match with Real Opportunities
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Filter by remote, hybrid, onsite, internships, or entry-level roles. Ask the AI
                  search engine why a listing matches your background and what skills are missing.
                </p>
              </div>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-6">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  03. Close Gaps &amp; Track Progress
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Follow a prioritized learning roadmap, rehearse role-specific interview questions,
                  and manage every stage from Interested to Offer on your Kanban board.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* AI-Powered Features Bento Grid */}
        <section id="features" className="mx-auto max-w-7xl px-4 sm:px-8 py-16 lg:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                AI-Powered Career Capabilities
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-300">
                Focused tools powered by server-side Gemini reasoning—without fluff or fabricated claims.
              </p>
            </div>
            <button
              type="button"
              onClick={() => (isAuthenticated ? onEnterWorkspace('jobs') : onOpenAuth('register'))}
              className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap self-start md:self-auto"
            >
              Launch interactive tools
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7">
              <div className="flex items-center gap-3 text-blue-600 dark:text-blue-400 mb-3">
                <Search className="w-5 h-5" />
                <span className="text-xs font-semibold">Smart Discovery</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Natural-Language AI Job Search &amp; Profile Matching
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400 max-w-2xl">
                Describe what you are looking for in plain English—such as &ldquo;entry-level backend
                roles using Python or SQL with remote flexibility&rdquo;—and inspect transparent
                explanations of why each role fits plus any missing qualifications.
              </p>
              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-4">
                <span>Role &amp; Skill Matching</span>
                <span aria-hidden="true">·</span>
                <span>Missing Qualification Flags</span>
                <span aria-hidden="true">·</span>
                <span>Alternative Title Suggestions</span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7">
              <div className="flex items-center gap-3 text-violet-600 dark:text-violet-400 mb-3">
                <FileSearch className="w-5 h-5" />
                <span className="text-xs font-semibold">Document Review</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                PDF &amp; DOCX Resume Analyzer
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Upload your resume securely for structure, keyword, and job-description alignment
                estimates—processed privately on the server.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7">
              <div className="flex items-center gap-3 text-blue-600 dark:text-blue-400 mb-3">
                <Target className="w-5 h-5" />
                <span className="text-xs font-semibold">Skill Roadmap</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Visual Skill Gap Analyzer
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Compare your existing skills against any target job to uncover high-priority gaps and
                check off learning milestones as you go.
              </p>
            </div>

            <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7">
              <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400 mb-3">
                <MessageSquare className="w-5 h-5" />
                <span className="text-xs font-semibold">Coaching &amp; Prep</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Career AI Assistant &amp; Mock Interview Coach
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400 max-w-2xl">
                Practice Technical, HR, Behavioral, and Fresher questions in mock interview mode with
                scoring on clarity, relevance, and structure. Draft recruiter outreach emails,
                LinkedIn summaries, and career roadmaps with consent-based profile context.
              </p>
            </div>
          </div>
        </section>

        {/* Latest Job Opportunities */}
        <section
          id="latest-jobs"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Latest Job Opportunities
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Live remote listings from Remotive Public Feed alongside clearly labeled Sample / Demo
                  roles for testing workflows.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by title or skill..."
                    className="w-full sm:w-56 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {(['all', 'Remote', 'Hybrid', 'Onsite'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setWorkModeFilter(mode)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                        workModeFilter === mode
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {mode === 'all' ? 'All Modes' : mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {jobsLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div
                    key={idx}
                    className="h-52 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-800/40 animate-pulse p-5"
                  />
                ))}
              </div>
            ) : jobs.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-10 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No jobs match your current filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setWorkModeFilter('all');
                    setSearchQuery('');
                  }}
                  className="mt-3 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {jobs.map((job) => (
                  <article
                    key={job.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                        <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                          {job.company}
                        </span>
                        <span className="shrink-0 font-mono-tabular">
                          {job.isSample ? 'Sample / Demo' : 'Live Feed'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {job.title}
                      </h3>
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
                        Skills: {job.requiredSkills.slice(0, 4).join(' · ') || 'General'}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <span className="text-xs font-mono-tabular font-medium text-slate-700 dark:text-slate-300 truncate">
                        {job.salary}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            isAuthenticated ? onEnterWorkspace('jobs') : onOpenAuth('register')
                          }
                          aria-label={`Save ${job.title}`}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            isAuthenticated ? onEnterWorkspace('jobs') : onOpenAuth('register')
                          }
                          className="rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                        >
                          Inspect Role
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Resume Analyzer & Career Benefits Split */}
        <section className="mx-auto max-w-7xl px-4 sm:px-8 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5 flex">
              <div className="w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 min-h-[280px]">
                {!prepImgFailed ? (
                  <img
                    src="/src/assets/images/feature_interview_prep_1796973219598.jpg"
                    alt="Graduate preparing structured career notes by natural window light"
                    referrerPolicy="no-referrer"
                    onError={() => setPrepImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center">
                    <Layers className="w-10 h-10 text-blue-600 mb-3" />
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Structured Preparation
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Resume Clarity &amp; Career Success Benefits
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-300 leading-relaxed">
                Replace guesswork with structured feedback before submitting an application.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Upload PDF or DOCX Privately
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Documents are validated and parsed on the server without public file exposure.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Compare Against Job Descriptions
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Paste any target job description to uncover missing technical terms and estimated alignment.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Print-Ready Resume Builder
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Switch between clean ATS templates, refine bullet points, and export directly to PDF.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Unified Application Pipeline
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Track interview dates, recruiter notes, and application stages in Kanban or table view.
                  </p>
                </div>
              </div>

              <div className="mt-8">
                <button
                  type="button"
                  onClick={() =>
                    isAuthenticated ? onEnterWorkspace('analyzer') : onOpenAuth('register')
                  }
                  className="rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                >
                  Analyze Your Resume Free
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Sample Testimonials */}
        <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Illustrative User Journeys (Sample Testimonials)
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Built for Every Stage of the Job Search
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {SAMPLE_TESTIMONIALS.map((item) => (
                <figure
                  key={item.name}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 flex flex-col justify-between"
                >
                  <blockquote className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                  <figcaption className="mt-6 flex items-center gap-3 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                    <img
                      src={item.avatar}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0 bg-slate-200"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.role}
                      </p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 truncate">
                        {item.org}
                      </p>
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-4xl px-4 sm:px-8 py-16 lg:py-20">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-center mb-10">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q} className="py-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left"
                    aria-expanded={isOpen}
                  >
                    <span className="text-base font-semibold text-slate-900 dark:text-white">
                      {faq.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
              AI JOB HUNTER
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your Skills. Your Future. Your Next Opportunity. Scores and AI insights are guidance estimates only.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-400">
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white">
              How It Works
            </a>
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white">
              Capabilities
            </a>
            <a href="#latest-jobs" className="hover:text-slate-900 dark:hover:text-white">
              Jobs
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white">
              FAQ
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark Mode</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light Mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
