import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, Plus, Printer, Save, Sparkles, Trash2 } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/apiClient';
import type { ResumeDocument, UserProfile } from '../types';

interface ResumeBuilderPageProps {
  user: UserProfile;
  resumes: ResumeDocument[];
  onRefreshResumes: () => Promise<void>;
}

function makeEmptyResume(user: UserProfile): Omit<ResumeDocument, 'id' | 'userId' | 'createdAt' | 'updatedAt'> {
  return {
    title: `${user.preferredRole || 'Career'} Resume`,
    template: 'executive',
    personalDetails: {
      fullName: user.name,
      email: user.email,
      phone: '',
      location: user.preferredLocation || '',
      linkedin: '',
      portfolio: '',
      headline: user.preferredRole || '',
    },
    summary: '',
    education: user.degree
      ? [
          {
            id: `edu-${Date.now()}`,
            institution: '',
            degree: user.degree,
            field: user.specialization,
            startYear: '',
            endYear: '',
            gpa: '',
          },
        ]
      : [],
    skills: [...user.skills],
    projects: [],
    internships: [],
    experience: [],
    certifications: [],
    achievements: [],
    analysisScore: null,
    lastAnalyzedAt: null,
  };
}

export function ResumeBuilderPage({
  user,
  resumes,
  onRefreshResumes,
}: ResumeBuilderPageProps) {
  const { notify } = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(resumes[0]?.id || null);
  const [draft, setDraft] = useState(() =>
    resumes[0] ? { ...resumes[0] } : { ...makeEmptyResume(user), id: '', userId: user.id, createdAt: '', updatedAt: '' }
  );
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [newSkill, setNewSkill] = useState('');
  const [newCert, setNewCert] = useState('');
  const [newAchievement, setNewAchievement] = useState('');

  const selectResume = (res: ResumeDocument) => {
    setSelectedId(res.id);
    setDraft({ ...res });
  };

  const createNewDraft = () => {
    setSelectedId(null);
    setDraft({
      ...makeEmptyResume(user),
      id: '',
      userId: user.id,
      createdAt: '',
      updatedAt: '',
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (selectedId) {
        const res = await apiRequest<{ resume: ResumeDocument }>(`/api/resumes/${selectedId}`, {
          method: 'PUT',
          body: JSON.stringify(draft),
        });
        setDraft(res.resume);
        notify('Resume draft saved.', 'success');
      } else {
        const res = await apiRequest<{ resume: ResumeDocument }>('/api/resumes', {
          method: 'POST',
          body: JSON.stringify(draft),
        });
        setSelectedId(res.resume.id);
        setDraft(res.resume);
        notify('New resume created and saved.', 'success');
      }
      await onRefreshResumes();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save resume.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/resumes/${id}`, { method: 'DELETE' });
      await onRefreshResumes();
      createNewDraft();
      notify('Resume deleted.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete resume.', 'error');
    }
  };

  const handleAiAssist = async (
    action: 'summary' | 'improve_experience' | 'improve_project' | 'suggest_skills',
    payload: Record<string, unknown>,
    onApply: (data: { resultText?: string; suggestedSkills?: string[] }) => void,
    busyKey: string
  ) => {
    setAiBusy(busyKey);
    try {
      const data = await apiRequest<{ resultText?: string; suggestedSkills?: string[] }>(
        '/api/ai/resume-assist',
        {
          method: 'POST',
          body: JSON.stringify({ action, payload }),
        }
      );
      onApply(data);
      notify('AI suggestion applied based on your provided facts.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI assistant error.', 'error');
    } finally {
      setAiBusy(null);
    }
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 44;
    const maxWidth = 595 - margin * 2;
    let y = 50;

    const addLineBlock = (text: string, size = 10, bold = false, spacing = 14) => {
      if (!text.trim()) return;
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(text, maxWidth) as string[];
      for (const line of lines) {
        if (y > 780) {
          doc.addPage();
          y = 50;
        }
        doc.text(line, margin, y);
        y += spacing;
      }
    };

    addLineBlock(draft.personalDetails.fullName || 'Candidate Name', 18, true, 22);
    if (draft.personalDetails.headline) {
      addLineBlock(draft.personalDetails.headline, 11, false, 16);
    }
    const contactParts = [
      draft.personalDetails.email,
      draft.personalDetails.phone,
      draft.personalDetails.location,
      draft.personalDetails.linkedin,
      draft.personalDetails.portfolio,
    ].filter(Boolean);
    if (contactParts.length) {
      addLineBlock(contactParts.join(' | '), 9, false, 16);
    }

    const addSectionTitle = (title: string) => {
      y += 6;
      if (y > 760) {
        doc.addPage();
        y = 50;
      }
      doc.setDrawColor(200, 208, 220);
      doc.line(margin, y, 595 - margin, y);
      y += 14;
      addLineBlock(title.toUpperCase(), 10, true, 14);
    };

    if (draft.summary) {
      addSectionTitle('Professional Summary');
      addLineBlock(draft.summary, 10, false, 14);
    }

    if (draft.skills.length) {
      addSectionTitle('Skills');
      addLineBlock(draft.skills.join(', '), 10, false, 14);
    }

    if (draft.experience.length) {
      addSectionTitle('Work Experience');
      for (const exp of draft.experience) {
        addLineBlock(`${exp.role} — ${exp.company} (${exp.duration})`, 10, true, 14);
        addLineBlock(exp.description, 9.5, false, 13);
      }
    }

    if (draft.internships.length) {
      addSectionTitle('Internships');
      for (const intern of draft.internships) {
        addLineBlock(`${intern.role} — ${intern.company} (${intern.duration})`, 10, true, 14);
        addLineBlock(intern.description, 9.5, false, 13);
      }
    }

    if (draft.projects.length) {
      addSectionTitle('Projects');
      for (const proj of draft.projects) {
        addLineBlock(`${proj.name}${proj.technologies ? ` | ${proj.technologies}` : ''}`, 10, true, 14);
        addLineBlock(proj.description, 9.5, false, 13);
      }
    }

    if (draft.education.length) {
      addSectionTitle('Education');
      for (const edu of draft.education) {
        addLineBlock(
          `${edu.degree} ${edu.field ? `in ${edu.field}` : ''} — ${edu.institution} (${edu.startYear}-${edu.endYear})`,
          10,
          false,
          14
        );
      }
    }

    if (draft.certifications.length) {
      addSectionTitle('Certifications');
      addLineBlock(draft.certifications.join(' · '), 9.5, false, 13);
    }

    if (draft.achievements.length) {
      addSectionTitle('Achievements');
      for (const ach of draft.achievements) {
        addLineBlock(`- ${ach}`, 9.5, false, 13);
      }
    }

    const safeName = (draft.personalDetails.fullName || 'resume')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    doc.save(`${safeName}-resume.pdf`);
    notify('PDF exported successfully.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Resume Builder
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Edit structured sections, refine phrasing without inventing credentials, preview
            templates, and export to PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={createNewDraft}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <Plus className="w-3.5 h-3.5" />
            New Draft
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Saved Drafts & Template Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Saved Drafts:</span>
          {resumes.length === 0 ? (
            <span className="text-xs text-slate-400">Unsaved draft</span>
          ) : (
            resumes.map((r) => (
              <div key={r.id} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => selectResume(r)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedId === r.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {r.title}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(r.id)}
                  aria-label={`Delete ${r.title}`}
                  className="p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(['executive', 'minimal', 'modern'] as const).map((tpl) => (
            <button
              key={tpl}
              type="button"
              onClick={() => setDraft((d) => ({ ...d, template: tpl }))}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                draft.template === tpl
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tpl}
            </button>
          ))}
        </div>
      </div>

      {/* Editor + Live Preview Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Editor */}
        <div className="xl:col-span-6 space-y-5 no-print">
          {/* Personal Details */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Personal &amp; Contact Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Draft title (e.g., Backend SWE)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={draft.personalDetails.fullName}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    personalDetails: { ...draft.personalDetails, fullName: e.target.value },
                  })
                }
                placeholder="Full Name"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={draft.personalDetails.headline}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    personalDetails: { ...draft.personalDetails, headline: e.target.value },
                  })
                }
                placeholder="Headline (e.g., Full-Stack Developer)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="email"
                value={draft.personalDetails.email}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    personalDetails: { ...draft.personalDetails, email: e.target.value },
                  })
                }
                placeholder="Email"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={draft.personalDetails.phone}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    personalDetails: { ...draft.personalDetails, phone: e.target.value },
                  })
                }
                placeholder="Phone"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={draft.personalDetails.location}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    personalDetails: { ...draft.personalDetails, location: e.target.value },
                  })
                }
                placeholder="Location"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={draft.personalDetails.linkedin}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    personalDetails: { ...draft.personalDetails, linkedin: e.target.value },
                  })
                }
                placeholder="LinkedIn URL"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={draft.personalDetails.portfolio}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    personalDetails: { ...draft.personalDetails, portfolio: e.target.value },
                  })
                }
                placeholder="GitHub / Portfolio URL"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </section>

          {/* Professional Summary */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Professional Summary
              </h2>
              <button
                type="button"
                disabled={aiBusy === 'summary'}
                onClick={() =>
                  void handleAiAssist(
                    'summary',
                    {
                      headline: draft.personalDetails.headline,
                      skills: draft.skills,
                      education: draft.education,
                      experience: draft.experience,
                      projects: draft.projects,
                      existingSummary: draft.summary,
                    },
                    (d) => {
                      if (d.resultText) setDraft((prev) => ({ ...prev, summary: d.resultText! }));
                    },
                    'summary'
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiBusy === 'summary' ? 'Generating...' : 'AI Draft Summary'}
              </button>
            </div>
            <textarea
              rows={3}
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              placeholder="Concise summary of your verified education, technical stack, and target contribution..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </section>

          {/* Skills */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Skills</h2>
              <button
                type="button"
                disabled={aiBusy === 'skills'}
                onClick={() =>
                  void handleAiAssist(
                    'suggest_skills',
                    {
                      targetRole: draft.personalDetails.headline || user.preferredRole,
                      currentSkills: draft.skills,
                      projects: draft.projects,
                    },
                    (d) => {
                      if (d.suggestedSkills?.length) {
                        setDraft((prev) => ({
                          ...prev,
                          skills: Array.from(new Set([...prev.skills, ...d.suggestedSkills!])),
                        }));
                      }
                    },
                    'skills'
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiBusy === 'skills' ? 'Suggesting...' : 'Suggest Complementary Skills'}
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newSkill.trim()) {
                    e.preventDefault();
                    setDraft((d) => ({
                      ...d,
                      skills: Array.from(new Set([...d.skills, newSkill.trim()])),
                    }));
                    setNewSkill('');
                  }
                }}
                placeholder="Add skill and press Enter"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSkill.trim()) return;
                  setDraft((d) => ({
                    ...d,
                    skills: Array.from(new Set([...d.skills, newSkill.trim()])),
                  }));
                  setNewSkill('');
                }}
                className="rounded-lg bg-slate-900 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-white"
              >
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {draft.skills.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({ ...d, skills: d.skills.filter((item) => item !== s) }))
                  }
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200 hover:border-red-400"
                  title="Click to remove"
                >
                  {s} ×
                </button>
              ))}
            </div>
          </section>

          {/* Education */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Education</h2>
              <button
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    education: [
                      ...d.education,
                      {
                        id: `edu-${Date.now()}`,
                        institution: '',
                        degree: '',
                        field: '',
                        startYear: '',
                        endYear: '',
                        gpa: '',
                      },
                    ],
                  }))
                }
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                + Add Education
              </button>
            </div>
            {draft.education.map((edu, idx) => (
              <div
                key={edu.id}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 first:border-0 first:pt-0"
              >
                <input
                  type="text"
                  value={edu.institution}
                  onChange={(e) => {
                    const next = [...draft.education];
                    next[idx] = { ...edu, institution: e.target.value };
                    setDraft({ ...draft, education: next });
                  }}
                  placeholder="Institution / University"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={edu.degree}
                  onChange={(e) => {
                    const next = [...draft.education];
                    next[idx] = { ...edu, degree: e.target.value };
                    setDraft({ ...draft, education: next });
                  }}
                  placeholder="Degree (e.g., B.S.)"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={edu.field}
                  onChange={(e) => {
                    const next = [...draft.education];
                    next[idx] = { ...edu, field: e.target.value };
                    setDraft({ ...draft, education: next });
                  }}
                  placeholder="Field of Study"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={edu.endYear}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, endYear: e.target.value };
                      setDraft({ ...draft, education: next });
                    }}
                    placeholder="Grad Year"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        education: draft.education.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-xs text-red-500 px-2"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </section>

          {/* Work Experience & Internships */}
          {(['experience', 'internships'] as const).map((sectionKey) => (
            <section
              key={sectionKey}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white capitalize">
                  {sectionKey === 'experience' ? 'Work Experience' : 'Internships'}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      [sectionKey]: [
                        ...d[sectionKey],
                        {
                          id: `${sectionKey}-${Date.now()}`,
                          role: '',
                          company: '',
                          duration: '',
                          location: '',
                          description: '',
                        },
                      ],
                    }))
                  }
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  + Add {sectionKey === 'experience' ? 'Experience' : 'Internship'}
                </button>
              </div>
              {draft[sectionKey].map((item, idx) => (
                <div
                  key={item.id}
                  className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 first:border-0 first:pt-0"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={item.role}
                      onChange={(e) => {
                        const next = [...draft[sectionKey]];
                        next[idx] = { ...item, role: e.target.value };
                        setDraft({ ...draft, [sectionKey]: next });
                      }}
                      placeholder="Role / Title"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={item.company}
                      onChange={(e) => {
                        const next = [...draft[sectionKey]];
                        next[idx] = { ...item, company: e.target.value };
                        setDraft({ ...draft, [sectionKey]: next });
                      }}
                      placeholder="Company"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={item.duration}
                      onChange={(e) => {
                        const next = [...draft[sectionKey]];
                        next[idx] = { ...item, duration: e.target.value };
                        setDraft({ ...draft, [sectionKey]: next });
                      }}
                      placeholder="Dates (e.g., May-Aug 2025)"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={item.description}
                    onChange={(e) => {
                      const next = [...draft[sectionKey]];
                      next[idx] = { ...item, description: e.target.value };
                      setDraft({ ...draft, [sectionKey]: next });
                    }}
                    placeholder="Describe your actual responsibilities and outcomes..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                  />
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      disabled={!item.description.trim() || aiBusy === `${sectionKey}-${idx}`}
                      onClick={() =>
                        void handleAiAssist(
                          'improve_experience',
                          { role: item.role, company: item.company, description: item.description },
                          (d) => {
                            if (d.resultText) {
                              const next = [...draft[sectionKey]];
                              next[idx] = { ...item, description: d.resultText };
                              setDraft((prev) => ({ ...prev, [sectionKey]: next }));
                            }
                          },
                          `${sectionKey}-${idx}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-40"
                    >
                      <Sparkles className="w-3 h-3" />
                      {aiBusy === `${sectionKey}-${idx}` ? 'Refining...' : 'Improve Phrasing with AI'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          [sectionKey]: draft[sectionKey].filter((_, i) => i !== idx),
                        })
                      }
                      className="text-xs text-red-500"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </section>
          ))}

          {/* Projects */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Projects</h2>
              <button
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    projects: [
                      ...d.projects,
                      { id: `proj-${Date.now()}`, name: '', technologies: '', link: '', description: '' },
                    ],
                  }))
                }
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                + Add Project
              </button>
            </div>
            {draft.projects.map((proj, idx) => (
              <div
                key={proj.id}
                className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800 first:border-0 first:pt-0"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={proj.name}
                    onChange={(e) => {
                      const next = [...draft.projects];
                      next[idx] = { ...proj, name: e.target.value };
                      setDraft({ ...draft, projects: next });
                    }}
                    placeholder="Project Name"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={proj.technologies}
                    onChange={(e) => {
                      const next = [...draft.projects];
                      next[idx] = { ...proj, technologies: e.target.value };
                      setDraft({ ...draft, projects: next });
                    }}
                    placeholder="Tech Stack (e.g., React, PostgreSQL)"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={proj.description}
                  onChange={(e) => {
                    const next = [...draft.projects];
                    next[idx] = { ...proj, description: e.target.value };
                    setDraft({ ...draft, projects: next });
                  }}
                  placeholder="Describe what you built and how it works..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                />
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    disabled={!proj.description.trim() || aiBusy === `proj-${idx}`}
                    onClick={() =>
                      void handleAiAssist(
                        'improve_project',
                        { name: proj.name, technologies: proj.technologies, description: proj.description },
                        (d) => {
                          if (d.resultText) {
                            const next = [...draft.projects];
                            next[idx] = { ...proj, description: d.resultText };
                            setDraft((prev) => ({ ...prev, projects: next }));
                          }
                        },
                        `proj-${idx}`
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-40"
                  >
                    <Sparkles className="w-3 h-3" />
                    {aiBusy === `proj-${idx}` ? 'Refining...' : 'Improve Project Description'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        projects: draft.projects.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-xs text-red-500"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </section>

          {/* Certifications & Achievements */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Certifications</h2>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newCert}
                  onChange={(e) => setNewCert(e.target.value)}
                  placeholder="AWS Cloud Practitioner"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCert.trim()) return;
                    setDraft((d) => ({ ...d, certifications: [...d.certifications, newCert.trim()] }));
                    setNewCert('');
                  }}
                  className="rounded-lg bg-slate-900 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-white"
                >
                  Add
                </button>
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {draft.certifications.map((c, i) => (
                  <li key={`${c}-${i}`} className="flex justify-between">
                    <span>{c}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          certifications: d.certifications.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="text-red-500"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Achievements</h2>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newAchievement}
                  onChange={(e) => setNewAchievement(e.target.value)}
                  placeholder="Dean's List / Hackathon Finalist"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newAchievement.trim()) return;
                    setDraft((d) => ({
                      ...d,
                      achievements: [...d.achievements, newAchievement.trim()],
                    }));
                    setNewAchievement('');
                  }}
                  className="rounded-lg bg-slate-900 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-white"
                >
                  Add
                </button>
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {draft.achievements.map((a, i) => (
                  <li key={`${a}-${i}`} className="flex justify-between">
                    <span>{a}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          achievements: d.achievements.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="text-red-500"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        {/* Right Live Resume Sheet Preview */}
        <div className="xl:col-span-6">
          <div className="print-only-sheet rounded-xl border border-slate-200 dark:border-slate-700 bg-white text-slate-900 p-8 sm:p-10 shadow-sm min-h-[720px]">
            {/* Header */}
            <div
              className={`pb-4 mb-5 ${
                draft.template === 'modern'
                  ? 'border-b-2 border-blue-600'
                  : draft.template === 'executive'
                    ? 'border-b border-slate-900 text-center'
                    : 'border-b border-slate-200'
              }`}
            >
              <h2 className="font-display text-2xl font-bold text-slate-900">
                {draft.personalDetails.fullName || 'Your Full Name'}
              </h2>
              {draft.personalDetails.headline && (
                <p className="text-sm font-medium text-blue-700 mt-0.5">
                  {draft.personalDetails.headline}
                </p>
              )}
              <p className="mt-2 text-xs text-slate-600">
                {[
                  draft.personalDetails.email,
                  draft.personalDetails.phone,
                  draft.personalDetails.location,
                  draft.personalDetails.linkedin,
                  draft.personalDetails.portfolio,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Email · Phone · Location'}
              </p>
            </div>

            {draft.summary && (
              <div className="mb-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Summary
                </h3>
                <p className="text-xs leading-relaxed text-slate-700">{draft.summary}</p>
              </div>
            )}

            {draft.skills.length > 0 && (
              <div className="mb-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Skills
                </h3>
                <p className="text-xs text-slate-800">{draft.skills.join(' · ')}</p>
              </div>
            )}

            {draft.experience.length > 0 && (
              <div className="mb-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Experience
                </h3>
                <div className="space-y-3">
                  {draft.experience.map((exp) => (
                    <div key={exp.id}>
                      <div className="flex justify-between text-xs font-semibold text-slate-900">
                        <span>
                          {exp.role} — {exp.company}
                        </span>
                        <span className="text-slate-500 font-normal">{exp.duration}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                        {exp.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {draft.internships.length > 0 && (
              <div className="mb-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Internships
                </h3>
                <div className="space-y-3">
                  {draft.internships.map((intern) => (
                    <div key={intern.id}>
                      <div className="flex justify-between text-xs font-semibold text-slate-900">
                        <span>
                          {intern.role} — {intern.company}
                        </span>
                        <span className="text-slate-500 font-normal">{intern.duration}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                        {intern.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {draft.projects.length > 0 && (
              <div className="mb-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Projects
                </h3>
                <div className="space-y-2.5">
                  {draft.projects.map((p) => (
                    <div key={p.id}>
                      <p className="text-xs font-semibold text-slate-900">
                        {p.name}
                        {p.technologies ? ` · ${p.technologies}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-700">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {draft.education.length > 0 && (
              <div className="mb-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Education
                </h3>
                <div className="space-y-1.5">
                  {draft.education.map((edu) => (
                    <div key={edu.id} className="flex justify-between text-xs text-slate-800">
                      <span>
                        <strong>{edu.degree}</strong> {edu.field ? `in ${edu.field}` : ''} —{' '}
                        {edu.institution}
                      </span>
                      <span className="text-slate-500">{edu.endYear}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(draft.certifications.length > 0 || draft.achievements.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                {draft.certifications.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Certifications
                    </h3>
                    <ul className="text-xs text-slate-700 space-y-0.5">
                      {draft.certifications.map((c, idx) => (
                        <li key={idx}>• {c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {draft.achievements.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Achievements
                    </h3>
                    <ul className="text-xs text-slate-700 space-y-0.5">
                      {draft.achievements.map((a, idx) => (
                        <li key={idx}>• {a}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
