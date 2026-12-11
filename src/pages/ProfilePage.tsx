import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { UserProfile } from '../types';

interface ProfilePageProps {
  onOpenAdmin: () => void;
}

export function ProfilePage({ onOpenAdmin }: ProfilePageProps) {
  const { user, updateProfile } = useAuth();
  const { notify } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [educationLevel, setEducationLevel] = useState<UserProfile['educationLevel']>(
    user?.educationLevel || "Bachelor's Degree"
  );
  const [degree, setDegree] = useState(user?.degree || '');
  const [specialization, setSpecialization] = useState(user?.specialization || '');
  const [skillsText, setSkillsText] = useState(user?.skills.join(', ') || '');
  const [experienceLevel, setExperienceLevel] = useState<UserProfile['experienceLevel']>(
    user?.experienceLevel || 'Fresher (0-1 yrs)'
  );
  const [preferredRole, setPreferredRole] = useState(user?.preferredRole || '');
  const [preferredLocation, setPreferredLocation] = useState(user?.preferredLocation || '');
  const [employmentType, setEmploymentType] = useState<UserProfile['employmentType']>(
    user?.employmentType || 'Full-time'
  );
  const [consentAIProfile, setConsentAIProfile] = useState(user?.consentAIProfile ?? true);
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const skills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await updateProfile({
        name: name.trim(),
        educationLevel,
        degree: degree.trim(),
        specialization: specialization.trim(),
        skills,
        experienceLevel,
        preferredRole: preferredRole.trim(),
        preferredLocation: preferredLocation.trim(),
        employmentType,
        consentAIProfile,
      });
      notify('Career profile updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Profile update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Career Profile &amp; Settings
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Keep your education, skills, and job preferences accurate for relevant role matching.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950/60 px-3 py-2 text-sm text-slate-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Education Level
            </label>
            <select
              value={educationLevel}
              onChange={(e) =>
                setEducationLevel(e.target.value as UserProfile['educationLevel'])
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="High School">High School</option>
              <option value="Associate Degree">Associate Degree</option>
              <option value="Bachelor's Degree">Bachelor's Degree</option>
              <option value="Master's Degree">Master's Degree</option>
              <option value="PhD / Doctorate">PhD / Doctorate</option>
              <option value="Bootcamp / Self-Taught">Bootcamp / Self-Taught</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Degree
            </label>
            <input
              type="text"
              value={degree}
              onChange={(e) => setDegree(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Specialization
            </label>
            <input
              type="text"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Skills (comma-separated)
          </label>
          <input
            type="text"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="TypeScript, React, Python, SQL"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Experience Level
            </label>
            <select
              value={experienceLevel}
              onChange={(e) =>
                setExperienceLevel(e.target.value as UserProfile['experienceLevel'])
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="Student / Intern">Student / Intern</option>
              <option value="Fresher (0-1 yrs)">Fresher (0-1 yrs)</option>
              <option value="Entry-level (1-2 yrs)">Entry-level (1-2 yrs)</option>
              <option value="Mid-level (3-5 yrs)">Mid-level (3-5 yrs)</option>
              <option value="Senior (6+ yrs)">Senior (6+ yrs)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Preferred Job Role
            </label>
            <input
              type="text"
              value={preferredRole}
              onChange={(e) => setPreferredRole(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Preferred Location
            </label>
            <input
              type="text"
              value={preferredLocation}
              onChange={(e) => setPreferredLocation(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Employment Type
            </label>
            <select
              value={employmentType}
              onChange={(e) =>
                setEmploymentType(e.target.value as UserProfile['employmentType'])
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="Full-time">Full-time</option>
              <option value="Part-time">Part-time</option>
              <option value="Internship">Internship</option>
              <option value="Contract">Contract</option>
              <option value="Any">Any</option>
            </select>
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="checkbox"
            checked={consentAIProfile}
            onChange={(e) => setConsentAIProfile(e.target.checked)}
            className="mt-0.5 rounded border-slate-300"
          />
          <span>
            Allow AI Job Search and Career AI Assistant to reference my saved skills and career
            preferences when generating personalized recommendations.
          </span>
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white"
          >
            {saving ? 'Saving Profile...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Role-Based Admin Console Access */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Administrator Console
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user.role === 'admin'
                ? 'Your account has administrator privileges for managing job providers and reports.'
                : 'Restricted to authorized administrators with server-verified credentials.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenAdmin}
          className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 self-start sm:self-center shrink-0"
        >
          {user.role === 'admin' ? 'Open Admin Dashboard' : 'Admin Verification'}
        </button>
      </div>
    </div>
  );
}
