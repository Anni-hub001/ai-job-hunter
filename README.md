# AI JOB HUNTER

**Tagline:** *Your Skills. Your Future. Your Next Opportunity.*

An AI-powered smart job discovery and career development platform built with React, TypeScript, Tailwind CSS, Express, and the Google Gemini API (`@google/genai`).

## Core Features

- **Landing Page & Onboarding**: Clean SaaS landing page with live job preview, sample candidate journeys, FAQ, light/dark mode, and account registration collecting education, skills, and role preferences.
- **Personalized Dashboard**: Real profile completion progress, recommended roles, recently viewed jobs, saved jobs, application statistics, latest resume score, upcoming interview tasks, and skill recommendations.
- **AI Job Search Engine**: Filter by title, company, location, work mode (`Remote`, `Hybrid`, `Onsite`), job type (`Full-time`, `Part-time`, `Internship`), experience level, skill, and source, plus natural-language AI job matching.
- **Job Data Transparency**: Fetches live remote roles via the Remotive public feed adapter (`server/adapters/jobProviderAdapter.ts`) and clearly tags fallback/curated roles as `Sample / Demo Listing`.
- **AI Resume Builder**: Editable sections, 3 clean templates (`Executive`, `Minimal`, `Modern`), AI writing assistance grounded strictly in user-provided facts, and direct PDF export (`jspdf`).
- **AI Resume Analyzer**: Server-side PDF (`unpdf`) and DOCX (`mammoth`) text extraction with magic-byte validation, estimated quality score, ATS guidance, missing keywords, and optional job description match scoring.
- **Career AI Assistant**: Multi-turn conversational advisor with consent-based profile context toggle and starter prompts.
- **AI Interview Preparation**: Role/level/category question generator, sample answers, checklist, and mock interview answer feedback on clarity, relevance, and structure.
- **Skill Gap Analyzer**: Compares user skills against target roles with a visual readiness bar, priority learning areas, 3-phase roadmap, learning resources, and persistent completion tracking.
- **Job Application Tracker**: Kanban and table views across 6 stages (`Interested`, `Applied`, `Assessment`, `Interview`, `Offer`, `Rejected`) with interview dates and notes.
- **Admin Console**: Role-protected dashboard for platform stats, listing creation/deletion, reported listing triage, category management, provider sync, and error logs.

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY`: Server-side Google Gemini API key (configured via Settings > Secrets; never exposed to the client).
- `APP_URL`: Hosted application URL.
- `ADMIN_PASSCODE` *(optional)*: Server-side passcode to unlock the Admin Console. If left unset, the first administrator can claim initial access via the inline setup form.
- `JOB_PROVIDER_URL` *(optional)*: Custom HTTPS job feed URL from the allowlisted provider domain.

## Persistence & Adapter Architecture

- **Server Persistence**: User profiles, scrypt-hashed credentials, resumes, tracked applications, saved jobs, notifications, and logs are persisted server-side in `.data/ai_job_hunter.json` via `server/db.ts`.
- **External Auth / Database Adapters**: Because Firebase setup was not enabled in this workspace, email/password authentication uses server-side `crypto.scryptSync` + HMAC-signed `HttpOnly` session cookies and in-memory Bearer tokens. To enable Google Sign-In or cloud Firestore storage later, connect Firebase Auth / Firestore or a Google Cloud OAuth Client ID in deployment.

## Build & Run Commands

```bash
npm install
npm run dev      # Starts Express + Vite middleware on port 3000
npm run lint     # Type-checks TypeScript
npm run build    # Builds production frontend bundle to dist/
NODE_ENV=production npm start
```
