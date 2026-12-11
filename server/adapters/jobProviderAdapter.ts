import type { JobListing } from '../../src/types/index.ts';

export interface JobProviderAdapter {
  id: string;
  name: string;
  type: 'Live Public Feed' | 'Sample Fallback' | 'Adapter Ready';
  fetchJobs(): Promise<JobListing[]>;
}

const ALLOWED_PROVIDER_HOSTS = new Set([
  'remotive.com',
  'www.remotive.com',
  'arbeitnow.com',
  'www.arbeitnow.com',
]);

function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferExperienceLevel(title: string, desc: string): JobListing['experienceLevel'] {
  const combined = `${title} ${desc}`.toLowerCase();
  if (combined.includes('intern') || combined.includes('trainee') || combined.includes('graduate')) {
    return 'Fresher';
  }
  if (combined.includes('junior') || combined.includes('entry') || combined.includes('associate')) {
    return 'Entry-level';
  }
  if (combined.includes('senior') || combined.includes('staff') || combined.includes('principal') || combined.includes('lead')) {
    return 'Senior';
  }
  return 'Mid-level';
}

function inferSkillsFromText(text: string, tags: string[]): string[] {
  const known = [
    'TypeScript', 'JavaScript', 'React', 'Node.js', 'Python', 'SQL', 'PostgreSQL',
    'AWS', 'Docker', 'Kubernetes', 'GraphQL', 'REST APIs', 'Java', 'Go',
    'Tailwind CSS', 'Next.js', 'Figma', 'Product Strategy', 'Data Analysis',
    'Machine Learning', 'PyTorch', 'TensorFlow', 'Git', 'CI/CD', 'Linux',
  ];
  const lower = text.toLowerCase();
  const matched = new Set<string>(
    tags.map((t) => t.trim()).filter((t) => t.length > 1 && t.length <= 28).slice(0, 5)
  );
  for (const skill of known) {
    if (lower.includes(skill.toLowerCase())) {
      matched.add(skill);
    }
    if (matched.size >= 6) break;
  }
  return Array.from(matched).slice(0, 6);
}

export function getValidatedProviderUrl(): string {
  const configured = (process.env.JOB_PROVIDER_URL || '').trim();
  if (!configured) {
    return 'https://remotive.com/api/remote-jobs?limit=20';
  }
  try {
    const parsed = new URL(configured);
    if (parsed.protocol === 'https:' && ALLOWED_PROVIDER_HOSTS.has(parsed.hostname)) {
      return parsed.toString();
    }
  } catch {
    // Fall back to default allowlisted provider
  }
  return 'https://remotive.com/api/remote-jobs?limit=20';
}

interface RemotiveApiJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  category: string;
  tags?: string[];
  job_type?: string;
  publication_date?: string;
  candidate_required_location?: string;
  salary?: string;
  description?: string;
}

export class RemotivePublicAdapter implements JobProviderAdapter {
  id = 'remotive-public';
  name = 'Remotive Public Remote Jobs Feed';
  type = 'Live Public Feed' as const;

  async fetchJobs(): Promise<JobListing[]> {
    const url = getValidatedProviderUrl();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AIJobHunter/1.0',
        },
      });
      if (!res.ok) {
        throw new Error(`Provider returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as { jobs?: RemotiveApiJob[] };
      const rawJobs = Array.isArray(data.jobs) ? data.jobs : [];

      return rawJobs.slice(0, 20).map((job) => {
        const cleanDesc = stripHtml(job.description || '');
        const summary = cleanDesc.slice(0, 210) + (cleanDesc.length > 210 ? '...' : '');
        const jobTypeRaw = (job.job_type || '').toLowerCase();
        const jobType: JobListing['jobType'] = jobTypeRaw.includes('part')
          ? 'Part-time'
          : jobTypeRaw.includes('intern')
            ? 'Internship'
            : 'Full-time';
        const safeUrl =
          typeof job.url === 'string' && job.url.startsWith('https://')
            ? job.url
            : 'https://remotive.com';

        return {
          id: `remotive-${job.id}`,
          title: String(job.title || 'Software Role').slice(0, 120),
          company: String(job.company_name || 'Remote Employer').slice(0, 80),
          location: String(job.candidate_required_location || 'Remote (Global)').slice(0, 80),
          workMode: 'Remote',
          jobType,
          experienceLevel: inferExperienceLevel(job.title || '', cleanDesc),
          salary: job.salary && job.salary.trim() ? job.salary.trim().slice(0, 60) : 'Not disclosed by employer',
          requiredSkills: inferSkillsFromText(`${job.title} ${cleanDesc}`, job.tags || []),
          descriptionSummary: summary || 'Remote opportunity retrieved from Remotive public job feed.',
          fullDescription: cleanDesc.slice(0, 2400) || summary,
          postedAt: job.publication_date ? job.publication_date.slice(0, 10) : new Date().toISOString().slice(0, 10),
          source: 'Remotive Public Feed',
          isSample: false,
          externalUrl: safeUrl,
          category: String(job.category || 'Software Development').slice(0, 60),
          reportedCount: 0,
          status: 'active',
        };
      });
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const SAMPLE_DEMO_JOBS: JobListing[] = [
  {
    id: 'sample-1',
    title: 'Junior Full-Stack Software Engineer',
    company: 'Northstar Civic Systems (Sample)',
    location: 'Austin, TX',
    workMode: 'Hybrid',
    jobType: 'Full-time',
    experienceLevel: 'Entry-level',
    salary: '$82,000 - $96,000 / yr',
    salaryMin: 82000,
    salaryMax: 96000,
    requiredSkills: ['TypeScript', 'React', 'Node.js', 'SQL', 'REST APIs', 'Git'],
    descriptionSummary: 'Build accessible municipal portal workflows with TypeScript, React, and relational APIs alongside senior mentors.',
    fullDescription:
      'Sample/demo listing for career planning and resume matching. Responsibilities include building React TypeScript views, maintaining Express/Node REST endpoints, writing SQL queries, and collaborating in code reviews. Ideal for recent CS graduates or early-career engineers with 0-2 years of experience.',
    postedAt: '2026-12-08',
    source: 'Sample / Demo Listing',
    isSample: true,
    externalUrl: 'https://example.org/sample-listing',
    category: 'Software Development',
    reportedCount: 0,
    status: 'active',
  },
  {
    id: 'sample-2',
    title: 'Software Engineering Intern — Cloud Platform',
    company: 'Harborline Computing (Sample)',
    location: 'Seattle, WA',
    workMode: 'Onsite',
    jobType: 'Internship',
    experienceLevel: 'Fresher',
    salary: '$38 - $44 / hr',
    salaryMin: 79000,
    salaryMax: 91000,
    requiredSkills: ['Python', 'Go', 'Docker', 'Linux', 'Git', 'REST APIs'],
    descriptionSummary: '12-week summer/co-op internship developing automated deployment diagnostics and observability dashboards.',
    fullDescription:
      'Sample/demo listing designed for college students and internship seekers. Work on containerized microservices, write unit and integration tests in Python or Go, and present a capstone architecture demo at the end of the term.',
    postedAt: '2026-12-09',
    source: 'Sample / Demo Listing',
    isSample: true,
    externalUrl: 'https://example.org/sample-listing',
    category: 'Cloud & DevOps',
    reportedCount: 0,
    status: 'active',
  },
  {
    id: 'sample-3',
    title: 'Associate Data Analyst',
    company: 'Meridian Health Analytics (Sample)',
    location: 'Chicago, IL',
    workMode: 'Hybrid',
    jobType: 'Full-time',
    experienceLevel: 'Fresher',
    salary: '$70,000 - $84,000 / yr',
    salaryMin: 70000,
    salaryMax: 84000,
    requiredSkills: ['SQL', 'Python', 'Data Analysis', 'Excel', 'Tableau', 'Statistics'],
    descriptionSummary: 'Clean operational datasets, write reproducible SQL reporting queries, and summarize weekly patient-throughput KPIs.',
    fullDescription:
      'Sample/demo listing for entry-level data roles and career switchers. You will partner with product and operations leads to validate metrics, build clean executive dashboards, and document data definitions.',
    postedAt: '2026-12-07',
    source: 'Sample / Demo Listing',
    isSample: true,
    externalUrl: 'https://example.org/sample-listing',
    category: 'Data & Analytics',
    reportedCount: 0,
    status: 'active',
  },
  {
    id: 'sample-4',
    title: 'Product Designer (Design Systems)',
    company: 'Kestrel Workspace Tools (Sample)',
    location: 'New York, NY',
    workMode: 'Remote',
    jobType: 'Full-time',
    experienceLevel: 'Mid-level',
    salary: '$115,000 - $138,000 / yr',
    salaryMin: 115000,
    salaryMax: 138000,
    requiredSkills: ['Figma', 'Design Systems', 'WCAG Accessibility', 'Prototyping', 'User Research'],
    descriptionSummary: 'Lead accessible component standards, typography tokens, and multi-platform UI specifications in Figma.',
    fullDescription:
      'Sample/demo listing for product designers. Maintain scalable component libraries, conduct usability sessions with engineers and customers, and partner directly with frontend teams to ship crisp interfaces.',
    postedAt: '2026-12-06',
    source: 'Sample / Demo Listing',
    isSample: true,
    externalUrl: 'https://example.org/sample-listing',
    category: 'Design',
    reportedCount: 0,
    status: 'active',
  },
  {
    id: 'sample-5',
    title: 'Junior Cybersecurity Analyst (SOC)',
    company: 'Shieldway Financial Tech (Sample)',
    location: 'Boston, MA',
    workMode: 'Onsite',
    jobType: 'Full-time',
    experienceLevel: 'Entry-level',
    salary: '$78,000 - $92,000 / yr',
    salaryMin: 78000,
    salaryMax: 92000,
    requiredSkills: ['Linux', 'Network Security', 'SIEM', 'Python', 'Incident Response', 'IAM'],
    descriptionSummary: 'Monitor security alerts, triage authentication anomalies, and document incident response runbooks.',
    fullDescription:
      'Sample/demo listing for cybersecurity graduates and career transitioners. Analyze SIEM logs, verify vulnerability scan remediations, and collaborate with cloud engineers on least-privilege access reviews.',
    postedAt: '2026-12-05',
    source: 'Sample / Demo Listing',
    isSample: true,
    externalUrl: 'https://example.org/sample-listing',
    category: 'Cybersecurity',
    reportedCount: 0,
    status: 'active',
  },
  {
    id: 'sample-6',
    title: 'Applied AI / ML Engineer (Part-Time Fellow)',
    company: 'Veridian Research Lab (Sample)',
    location: 'Remote (US / Canada)',
    workMode: 'Remote',
    jobType: 'Part-time',
    experienceLevel: 'Entry-level',
    salary: '$45 - $58 / hr',
    salaryMin: 60000,
    salaryMax: 78000,
    requiredSkills: ['Python', 'PyTorch', 'Machine Learning', 'Evaluation Benchmarks', 'REST APIs'],
    descriptionSummary: 'Evaluate structured extraction models, build retrieval test harnesses, and benchmark latency/accuracy tradeoffs.',
    fullDescription:
      'Sample/demo listing suitable for graduate students or part-time ML builders. Design clean evaluation suites, curate labeled test sets, and ship reproducible Python notebooks and APIs.',
    postedAt: '2026-12-09',
    source: 'Sample / Demo Listing',
    isSample: true,
    externalUrl: 'https://example.org/sample-listing',
    category: 'AI & Machine Learning',
    reportedCount: 0,
    status: 'active',
  },
  {
    id: 'sample-7',
    title: 'Senior Frontend Architect (React & Performance)',
    company: 'Clearledger Enterprise (Sample)',
    location: 'San Francisco, CA',
    workMode: 'Hybrid',
    jobType: 'Full-time',
    experienceLevel: 'Senior',
    salary: '$165,000 - $195,000 / yr',
    salaryMin: 165000,
    salaryMax: 195000,
    requiredSkills: ['React', 'TypeScript', 'Tailwind CSS', 'Web Performance', 'Testing', 'Architecture'],
    descriptionSummary: 'Own frontend architecture, bundle optimization, and automated end-to-end quality for financial reporting tools.',
    fullDescription:
      'Sample/demo listing for experienced frontend engineers. Drive technical architecture reviews, mentor mid-level developers, enforce accessibility compliance, and reduce core web vitals latency.',
    postedAt: '2026-12-04',
    source: 'Sample / Demo Listing',
    isSample: true,
    externalUrl: 'https://example.org/sample-listing',
    category: 'Software Development',
    reportedCount: 0,
    status: 'active',
  },
  {
    id: 'sample-8',
    title: 'Product Management Intern',
    company: 'Latticework EdTech (Sample)',
    location: 'Remote',
    workMode: 'Remote',
    jobType: 'Internship',
    experienceLevel: 'Fresher',
    salary: '$30 - $36 / hr',
    salaryMin: 62000,
    salaryMax: 75000,
    requiredSkills: ['Product Strategy', 'SQL', 'User Interviews', 'Roadmapping', 'Figma'],
    descriptionSummary: 'Shadow product leads on student onboarding metrics, synthesize user feedback, and draft feature PRDs.',
    fullDescription:
      'Sample/demo listing for aspiring product managers. Conduct structured student interviews, analyze funnel drop-offs using SQL, and coordinate sprint rituals with engineering and design.',
    postedAt: '2026-12-10',
    source: 'Sample / Demo Listing',
    isSample: true,
    externalUrl: 'https://example.org/sample-listing',
    category: 'Product Management',
    reportedCount: 0,
    status: 'active',
  },
];
