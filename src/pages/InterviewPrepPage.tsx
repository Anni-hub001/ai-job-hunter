import React, { useState } from 'react';
import { CheckSquare, Square, MessageSquare, Sparkles } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { InterviewEvaluation, InterviewQuestionItem, UserProfile } from '../types';

interface InterviewPrepPageProps {
  user: UserProfile;
}

export function InterviewPrepPage({ user }: InterviewPrepPageProps) {
  const { notify } = useToast();
  const [jobRole, setJobRole] = useState(user.preferredRole || 'Junior Software Engineer');
  const [experienceLevel, setExperienceLevel] = useState<string>(user.experienceLevel);
  const [category, setCategory] = useState<'Mixed' | 'Technical' | 'HR' | 'Behavioral' | 'Fresher'>('Mixed');
  const [generating, setGenerating] = useState(false);

  const [questions, setQuestions] = useState<InterviewQuestionItem[]>([]);
  const [checklist, setChecklist] = useState<string[]>([]);
  const [checkedItems, setCheckedItems] = useState<Set<string>>(new Set());
  const [expandedSample, setExpandedSample] = useState<string | null>(null);

  // Mock Interview Mode
  const [activeQuestion, setActiveQuestion] = useState<InterviewQuestionItem | null>(null);
  const [userAnswer, setUserAnswer] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<InterviewEvaluation | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setEvaluation(null);
    setActiveQuestion(null);
    try {
      const data = await apiRequest<{
        questions: InterviewQuestionItem[];
        checklist: string[];
      }>('/api/ai/interview', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'generate',
          jobRole,
          experienceLevel,
          category,
        }),
      });
      setQuestions(data.questions || []);
      setChecklist(data.checklist || []);
      if (data.questions?.length) {
        setActiveQuestion(data.questions[0]);
      }
      notify('Interview preparation set generated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate interview set.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuestion || userAnswer.trim().length < 15) {
      notify('Please write at least 15 characters for your practice response.', 'error');
      return;
    }
    setEvaluating(true);
    try {
      const data = await apiRequest<{ evaluation: InterviewEvaluation }>('/api/ai/interview', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'evaluate',
          jobRole,
          question: activeQuestion.question,
          userAnswer: userAnswer.trim(),
        }),
      });
      setEvaluation(data.evaluation);
      notify('Mock interview feedback ready.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Evaluation failed.', 'error');
    } finally {
      setEvaluating(false);
    }
  };

  const toggleChecklist = (item: string) => {
    setCheckedItems((prev) => {
      const next = new Set(prev);
      if (next.has(item)) next.delete(item);
      else next.add(item);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          AI Interview Preparation
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Generate role-specific Technical, HR, Behavioral, and Fresher questions, study sample
          answers, and practice in Mock Interview mode.
        </p>
      </div>

      {/* Config Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end"
      >
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Target Job Role
          </label>
          <input
            type="text"
            required
            value={jobRole}
            onChange={(e) => setJobRole(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Experience Level
          </label>
          <select
            value={experienceLevel}
            onChange={(e) => setExperienceLevel(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="Student / Intern">Student / Intern</option>
            <option value="Fresher (0-1 yrs)">Fresher (0-1 yrs)</option>
            <option value="Entry-level (1-2 yrs)">Entry-level (1-2 yrs)</option>
            <option value="Mid-level (3-5 yrs)">Mid-level (3-5 yrs)</option>
            <option value="Senior (6+ yrs)">Senior (6+ yrs)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Interview Category
          </label>
          <select
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as 'Mixed' | 'Technical' | 'HR' | 'Behavioral' | 'Fresher')
            }
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="Mixed">Mixed (All Rounds)</option>
            <option value="Technical">Technical</option>
            <option value="HR">HR</option>
            <option value="Behavioral">Behavioral (STAR)</option>
            <option value="Fresher">Fresher / Campus</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={generating}
          className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white"
        >
          {generating ? 'Generating Questions...' : 'Generate Prep Set'}
        </button>
      </form>

      {questions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <MessageSquare className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Choose a target role and generate your interview prep set
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            You will receive 5 tailored questions, sample answers, a readiness checklist, and an
            interactive mock answer evaluator.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Questions & Checklist */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tailored Questions
              </h2>
              <div className="space-y-3">
                {questions.map((item, idx) => {
                  const isSelected = activeQuestion?.id === item.id;
                  const showSample = expandedSample === item.id;
                  return (
                    <div
                      key={item.id || idx}
                      className={`rounded-xl border p-4 transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                        <span>
                          Q{idx + 1} · {item.category}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveQuestion(item);
                            setEvaluation(null);
                          }}
                          className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Practice in Mock Mode
                        </button>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.question}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        Tip: {item.evaluationTip}
                      </p>

                      <button
                        type="button"
                        onClick={() => setExpandedSample(showSample ? null : item.id)}
                        className="mt-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 underline"
                      >
                        {showSample ? 'Hide Sample Answer' : 'View Sample Answer'}
                      </button>

                      {showSample && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {item.sampleAnswer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {checklist.length > 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Interview Preparation Checklist
                </h2>
                <ul className="space-y-2">
                  {checklist.map((item) => {
                    const checked = checkedItems.has(item);
                    return (
                      <li key={item}>
                        <button
                          type="button"
                          onClick={() => toggleChecklist(item)}
                          className="flex items-start gap-2.5 text-left text-xs text-slate-700 dark:text-slate-300 w-full"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <span className={checked ? 'line-through text-slate-400' : ''}>{item}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* Mock Interview Mode */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
              <Sparkles className="w-4 h-4" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Mock Interview Practice
              </h2>
            </div>

            {activeQuestion ? (
              <form onSubmit={handleEvaluate} className="space-y-4">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-xs font-medium text-slate-500">Current Question ({activeQuestion.category})</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {activeQuestion.question}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Your Answer
                  </label>
                  <textarea
                    rows={6}
                    value={userAnswer}
                    onChange={(e) => setUserAnswer(e.target.value)}
                    placeholder="Write your response as you would speak in the interview (e.g., Situation, Task, Action, Result)..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={evaluating || userAnswer.trim().length < 15}
                  className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  {evaluating ? 'Evaluating Response...' : 'Get Clarity & Structure Feedback'}
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-500">Select any question on the left to practice.</p>
            )}

            {evaluation && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-[11px] text-slate-500">Clarity</p>
                    <p className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                      {evaluation.clarityScore}/100
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-[11px] text-slate-500">Relevance</p>
                    <p className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                      {evaluation.relevanceScore}/100
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-[11px] text-slate-500">Structure</p>
                    <p className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
                      {evaluation.structureScore}/100
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">Strengths</p>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {evaluation.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 text-xs">
                  <p className="font-semibold text-amber-700 dark:text-amber-400">
                    Suggestions to Improve
                  </p>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {evaluation.improvements.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white mb-1">
                    Refined Answer Example
                  </p>
                  <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                    {evaluation.refinedAnswer}
                  </p>
                </div>

                <p className="text-[11px] text-slate-500 italic">{evaluation.disclaimer}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
