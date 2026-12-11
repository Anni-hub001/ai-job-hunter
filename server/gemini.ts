import { GoogleGenAI, Type } from '@google/genai';
import type {
  AIJobSearchResponse,
  ChatMessage,
  InterviewEvaluation,
  InterviewQuestionItem,
  JobListing,
  ResumeAnalysisResult,
  SkillGapReport,
  UserProfile,
} from '../src/types/index.ts';

const MODEL = 'gemini-4-hydrogen';

export class GeminiServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to use AI features.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return new GeminiServiceError(
      'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
      403
    );
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return new GeminiServiceError(
      'Gemini API rate limit reached. Please wait a moment and try again.',
      429
    );
  }
  return new GeminiServiceError(`AI service error: ${msg}`, 502);
}

export async function aiJobSearchAndMatch(
  naturalQuery: string,
  jobs: JobListing[],
  userProfile: UserProfile | null
): Promise<AIJobSearchResponse> {
  try {
    const ai = getAiClient();
    const compactJobs = jobs.slice(0, 25).map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      location: j.location,
      workMode: j.workMode,
      jobType: j.jobType,
      experienceLevel: j.experienceLevel,
      requiredSkills: j.requiredSkills,
      summary: j.descriptionSummary,
    }));

    const profileSummary = userProfile
      ? {
          skills: userProfile.skills,
          experienceLevel: userProfile.experienceLevel,
          preferredRole: userProfile.preferredRole,
          preferredLocation: userProfile.preferredLocation,
          employmentType: userProfile.employmentType,
          degree: userProfile.degree,
          specialization: userProfile.specialization,
        }
      : null;

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: JSON.stringify({
        searchQuery: naturalQuery,
        candidateProfile: profileSummary,
        availableJobs: compactJobs,
      }),
      config: {
        systemInstruction:
          'You are a career matching specialist for AI JOB HUNTER. Analyze the user natural-language job search query and candidate profile against the provided availableJobs list ONLY. Do NOT invent jobs or IDs outside availableJobs. Explain clearly why each top matching job fits, list honest missing qualifications, and suggest 3-5 relevant job titles.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            interpretedIntent: { type: Type.STRING },
            suggestedJobTitles: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  jobId: { type: Type.STRING },
                  matchScore: { type: Type.INTEGER },
                  whyItMatches: { type: Type.STRING },
                  missingQualifications: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['jobId', 'matchScore', 'whyItMatches', 'missingQualifications'],
              },
            },
          },
          required: ['interpretedIntent', 'suggestedJobTitles', 'recommendations'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim()) as AIJobSearchResponse;
    return parsed;
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function aiResumeAssist(
  action: 'summary' | 'improve_experience' | 'improve_project' | 'suggest_skills',
  payload: Record<string, unknown>
): Promise<{ resultText?: string; suggestedSkills?: string[] }> {
  try {
    const ai = getAiClient();
    const systemPrompt =
      'You are an ethical, ATS-focused resume editor. CRITICAL RULE: Never invent qualifications, degrees, employers, metrics, or achievements that the user did not provide. Only polish phrasing, clarity, action verbs, and structure based strictly on the provided facts.';

    if (action === 'suggest_skills') {
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: JSON.stringify(payload),
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedSkills: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['suggestedSkills'],
          },
        },
      });
      return JSON.parse((response.text || '{}').trim()) as { suggestedSkills: string[] };
    }

    const instructionMap: Record<string, string> = {
      summary: 'Write a concise 2-3 sentence professional resume summary grounded strictly in the user facts.',
      improve_experience: 'Rewrite this work/internship description into crisp, active bullet points without fabricating numbers or credentials.',
      improve_project: 'Improve this project description to highlight engineering problem, tools used, and verified outcome without inventing metrics.',
    };

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `${instructionMap[action]}\n\nUser input:\n${JSON.stringify(payload)}`,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            resultText: { type: Type.STRING },
          },
          required: ['resultText'],
        },
      },
    });
    return JSON.parse((response.text || '{}').trim()) as { resultText: string };
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function aiAnalyzeResume(
  resumeText: string,
  targetJobDescription?: string
): Promise<ResumeAnalysisResult> {
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: JSON.stringify({
        resumeText: resumeText.slice(0, 18000),
        targetJobDescription: targetJobDescription ? targetJobDescription.slice(0, 6000) : null,
      }),
      config: {
        systemInstruction:
          'You are an objective Resume & ATS Reviewer. Evaluate structure, skills, education, experience, project descriptions, keywords, formatting clarity, and missing information. Provide an estimatedScore (0-100) and, if targetJobDescription is provided, jobMatchScore (0-100) and jobMatchExplanation. Never fabricate credentials. Always include a clear disclaimer that scores are estimates and do not guarantee ATS outcomes or hiring decisions.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            estimatedScore: { type: Type.INTEGER },
            structureFeedback: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            skillRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            atsGuidance: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingSections: { type: Type.ARRAY, items: { type: Type.STRING } },
            jobMatchScore: { type: Type.INTEGER },
            jobMatchExplanation: { type: Type.STRING },
            disclaimer: { type: Type.STRING },
          },
          required: [
            'estimatedScore',
            'structureFeedback',
            'strengths',
            'improvements',
            'missingKeywords',
            'skillRecommendations',
            'atsGuidance',
            'missingSections',
            'disclaimer',
          ],
        },
      },
    });
    const result = JSON.parse((response.text || '{}').trim()) as ResumeAnalysisResult;
    if (!result.disclaimer) {
      result.disclaimer =
        'Estimated guidance only — scores are heuristic assessments and do not guarantee ATS parsing results or hiring outcomes.';
    }
    return result;
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function aiCareerAssistantChat(
  history: ChatMessage[],
  userMessage: string,
  userProfile: UserProfile | null,
  useProfileContext: boolean
): Promise<string> {
  try {
    const ai = getAiClient();
    const profileSection =
      useProfileContext && userProfile
        ? `\n\nConsented User Profile Context:\n- Name: ${userProfile.name}\n- Education: ${userProfile.educationLevel} in ${userProfile.degree} (${userProfile.specialization})\n- Experience: ${userProfile.experienceLevel}\n- Preferred Role: ${userProfile.preferredRole}\n- Skills: ${userProfile.skills.join(', ') || 'Not listed yet'}`
        : '\n\nUser has opted not to include personal profile data in this chat.';

    const recentHistory = history
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'Candidate' : 'Career AI Assistant'}: ${m.content}`)
      .join('\n');

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `${recentHistory ? `Conversation so far:\n${recentHistory}\n\n` : ''}Candidate: ${userMessage}`,
      config: {
        systemInstruction:
          `You are "Career AI Assistant" inside AI JOB HUNTER. Help students, fresh graduates, career switchers, and experienced professionals with career paths, job requirements, resume refinement, skill gaps, career planning, interview questions, professional emails, and LinkedIn profile optimization. Be concrete, structured, honest, and realistic. Never invent credentials or promise hiring outcomes.${profileSection}`,
      },
    });
    return (response.text || 'I could not generate a response right now. Please try rephrasing your question.').trim();
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function aiGenerateInterviewPrep(params: {
  jobRole: string;
  experienceLevel: string;
  category: 'Technical' | 'HR' | 'Behavioral' | 'Fresher' | 'Mixed';
}): Promise<{ questions: InterviewQuestionItem[]; checklist: string[] }> {
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: JSON.stringify(params),
      config: {
        systemInstruction:
          'Generate 5 realistic, high-value interview questions tailored to the jobRole, experienceLevel, and category, along with structured sample answers (using STAR method for behavioral), evaluation tips, and a practical 6-item interview preparation checklist.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question: { type: Type.STRING },
                  category: { type: Type.STRING },
                  sampleAnswer: { type: Type.STRING },
                  evaluationTip: { type: Type.STRING },
                },
                required: ['id', 'question', 'category', 'sampleAnswer', 'evaluationTip'],
              },
            },
            checklist: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['questions', 'checklist'],
        },
      },
    });
    return JSON.parse((response.text || '{}').trim()) as {
      questions: InterviewQuestionItem[];
      checklist: string[];
    };
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function aiEvaluateInterviewAnswer(params: {
  jobRole: string;
  question: string;
  userAnswer: string;
}): Promise<InterviewEvaluation> {
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: JSON.stringify(params),
      config: {
        systemInstruction:
          'Evaluate the candidate mock interview answer objectively on clarityScore (1-100), relevanceScore (1-100), and structureScore (1-100). Provide actionable strengths, improvements, and a refined example answer grounded in the user input. Include a disclaimer noting feedback is practice guidance and does not predict hiring decisions.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            clarityScore: { type: Type.INTEGER },
            relevanceScore: { type: Type.INTEGER },
            structureScore: { type: Type.INTEGER },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            refinedAnswer: { type: Type.STRING },
            disclaimer: { type: Type.STRING },
          },
          required: [
            'clarityScore',
            'relevanceScore',
            'structureScore',
            'strengths',
            'improvements',
            'refinedAnswer',
            'disclaimer',
          ],
        },
      },
    });
    return JSON.parse((response.text || '{}').trim()) as InterviewEvaluation;
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function aiAnalyzeSkillGap(params: {
  userSkills: string[];
  targetRole: string;
  targetSkills: string[];
  targetDescription?: string;
}): Promise<SkillGapReport> {
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: JSON.stringify(params),
      config: {
        systemInstruction:
          'Compare the candidate userSkills against the targetRole and targetSkills. Return accurate existingSkills, missingSkills, recommendedSkills, priorityAreas, a beginner-friendly 3-phase learning roadmap, and reputable free/accessible learning resources (e.g., MDN, official docs, freeCodeCamp, Coursera audit, CS50, Kaggle).',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            targetRole: { type: Type.STRING },
            matchPercentage: { type: Type.INTEGER },
            existingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            priorityAreas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  skill: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['skill', 'priority', 'reason'],
              },
            },
            roadmap: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  phase: { type: Type.STRING },
                  duration: { type: Type.STRING },
                  focus: { type: Type.STRING },
                  actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['phase', 'duration', 'focus', 'actionItems'],
              },
            },
            resources: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  provider: { type: Type.STRING },
                  type: { type: Type.STRING },
                  skillCovered: { type: Type.STRING },
                },
                required: ['title', 'provider', 'type', 'skillCovered'],
              },
            },
          },
          required: [
            'targetRole',
            'matchPercentage',
            'existingSkills',
            'missingSkills',
            'recommendedSkills',
            'priorityAreas',
            'roadmap',
            'resources',
          ],
        },
      },
    });
    return JSON.parse((response.text || '{}').trim()) as SkillGapReport;
  } catch (err) {
    throw mapGeminiError(err);
  }
}
