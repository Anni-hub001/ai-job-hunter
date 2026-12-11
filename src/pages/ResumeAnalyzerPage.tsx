import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, Upload } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { getAuthToken } from '../services/apiClient';
import type { JobListing, ResumeAnalysisResult } from '../types';

interface ResumeAnalyzerPageProps {
  jobs: JobListing[];
  onRefreshResumes: () => Promise<void>;
}

export function ResumeAnalyzerPage({ jobs, onRefreshResumes }: ResumeAnalyzerPageProps) {
  const { notify } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState('');
  const [selectedJobId, setSelectedJobId] = useState('');
  const [targetJobDescription, setTargetJobDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<ResumeAnalysisResult | null>(null);

  const handleSelectJob = (jobId: string) => {
    setSelectedJobId(jobId);
    const job = jobs.find((j) => j.id === jobId);
    if (job) {
      setTargetJobDescription(
        `${job.title} at ${job.company}\nRequired Skills: ${job.requiredSkills.join(', ')}\n\n${job.fullDescription}`
      );
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file && resumeText.trim().length < 40) {
      notify('Upload a PDF/DOCX file or paste at least 40 characters of resume text.', 'error');
      return;
    }

    setAnalyzing(true);
    try {
      const formData = new FormData();
      if (file) formData.append('resume', file);
      if (resumeText.trim()) formData.append('resumeText', resumeText.trim());
      if (targetJobDescription.trim()) {
        formData.append('targetJobDescription', targetJobDescription.trim());
      }

      const headers: Record<string, string> = {
        'X-Requested-With': 'AIJobHunter',
      };
      const token = getAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/resumes/upload-analyze', {
        method: 'POST',
        headers,
        body: formData,
        credentials: 'include',
      });
      const data = (await res.json()) as {
        analysis?: ResumeAnalysisResult;
        extractedPreview?: string;
        error?: string;
      };
      if (!res.ok || !data.analysis) {
        throw new Error(data.error || 'Resume analysis failed.');
      }
      setResult(data.analysis);
      await onRefreshResumes();
      notify('Resume analysis complete.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Resume analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          AI Resume Analyzer
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Upload a PDF or DOCX resume privately to inspect structure, missing keywords, ATS
          compatibility tips, and job description alignment.
        </p>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upload / Text Input */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              1. Upload Resume (PDF or DOCX, max 5 MB)
            </label>
            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 text-center cursor-pointer hover:border-blue-500 transition-colors">
              <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {file ? file.name : 'Click to choose a PDF or DOCX file'}
              </span>
              <span className="text-[11px] text-slate-500 mt-1">
                Processed privately on the server; never published publicly.
              </span>
              <input
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Or paste resume text directly
              </label>
              <textarea
                rows={5}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Paste your resume text here if you prefer not to upload a file..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Optional Target Job Comparison */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              2. Optional: Compare Against a Job Description
            </label>
            <select
              value={selectedJobId}
              onChange={(e) => handleSelectJob(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">Select a listing from Job Search (optional)</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} — {j.company}
                </option>
              ))}
            </select>

            <textarea
              rows={8}
              value={targetJobDescription}
              onChange={(e) => setTargetJobDescription(e.target.value)}
              placeholder="Paste any job description here to compute an estimated match score and missing keyword explanation..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Note: Resume scores are AI-generated estimates and do not guarantee ATS or hiring outcomes.
          </p>
          <button
            type="submit"
            disabled={analyzing}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2.5 text-xs font-semibold text-white"
          >
            {analyzing ? 'Analyzing Document...' : 'Analyze Resume'}
          </button>
        </div>
      </form>

      {result && (
        <div className="space-y-6">
          {/* Scores Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Estimated Resume Quality Score
              </p>
              <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white">
                {result.estimatedScore} / 100
              </p>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {result.structureFeedback}
              </p>
            </div>

            {typeof result.jobMatchScore === 'number' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Estimated Job Description Match
                </p>
                <p className="mt-2 font-mono-tabular text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {result.jobMatchScore} / 100
                </p>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {result.jobMatchExplanation}
                </p>
              </div>
            )}
          </div>

          {/* Breakdown Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Strengths</h2>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {result.strengths.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Improvement Suggestions
                </h2>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {result.improvements.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                <FileText className="w-4 h-4" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Missing Keywords &amp; Skill Recommendations
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Missing keywords: {result.missingKeywords.join(' · ') || 'None detected'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Recommended skills: {result.skillRecommendations.join(' · ') || 'None'}
              </p>
              {result.missingSections.length > 0 && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Missing sections: {result.missingSections.join(', ')}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                ATS Compatibility Guidance
              </h2>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {result.atsGuidance.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 italic">{result.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
