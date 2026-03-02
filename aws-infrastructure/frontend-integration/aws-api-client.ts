// ============================================================================
// AWS API Client — Frontend Integration for Next.js
// ============================================================================
// Drop-in API client for calling the AWS serverless backend from the
// Interview.AI Next.js frontend. Uses fetch with proper error handling.
//
// Usage:
//   import { awsApi } from '@/lib/aws-api-client';
//   const questions = await awsApi.generateQuestions({ role: 'Backend Developer' });
// ============================================================================

// ─── Configuration ─────────────────────────────────────────────────────────────

const API_BASE_URL =
  process.env.NEXT_PUBLIC_AWS_API_URL ||
  "https://<your-api-id>.execute-api.ap-south-1.amazonaws.com/prod";

const DEFAULT_HEADERS = {
  "Content-Type": "application/json",
};

// ─── Generic Fetch Wrapper ─────────────────────────────────────────────────────

interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  timestamp: string;
}

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;

  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...DEFAULT_HEADERS,
        ...options.headers,
      },
    });

    const json: ApiResponse<T> = await response.json();

    if (!response.ok || !json.success) {
      throw new Error(json.error || `API request failed with status ${response.status}`);
    }

    return json.data;
  } catch (error: any) {
    console.error(`[AWS API] ${endpoint} failed:`, error.message);
    throw error;
  }
}

// ─── Type Definitions ──────────────────────────────────────────────────────────

export interface GenerateQuestionsRequest {
  role: string;
  techStack?: string;
  difficulty?: "easy" | "medium" | "hard";
  questionCount?: number;
  questionType?: "technical" | "behavioral" | "situational" | "mixed";
  sessionId?: string;
  userId?: string;
  includeFollowUps?: boolean;
}

export interface InterviewQuestion {
  id: number;
  text: string;
  type: string;
  difficulty: string;
  category: string;
  expectedKeyPoints: string[];
  followUp: string;
  timeLimit: number;
  maxScore: number;
  evaluationCriteria: {
    technicalAccuracy: number;
    communication: number;
    problemSolving: number;
  };
}

export interface GenerateQuestionsResponse {
  questionSetId: string;
  generatedAt: string;
  questions: InterviewQuestion[];
  metadata: {
    role: string;
    totalQuestions: number;
    estimatedDuration: string;
    difficultyDistribution: {
      easy: number;
      medium: number;
      hard: number;
    };
  };
}

export interface EvaluateAnswerRequest {
  sessionId?: string;
  questionId?: number;
  question: string;
  answer: string;
  expectedKeyPoints?: string[];
  evaluationCriteria?: Record<string, number>;
  questionType?: string;
  role?: string;
  transcript?: string;
}

export interface ScoreDetail {
  score: number;
  maxScore: number;
  feedback: string;
}

export interface EvaluateAnswerResponse {
  evaluationId: string;
  evaluatedAt: string;
  overallScore: number;
  maxScore: number;
  grade: string;
  scores: {
    technicalAccuracy: ScoreDetail;
    communication: ScoreDetail;
    problemSolving: ScoreDetail;
    completeness: ScoreDetail;
    confidence: ScoreDetail;
  };
  keyPointsCovered: string[];
  keyPointsMissed: string[];
  strengths: Array<{ area: string; description: string }>;
  weaknesses: Array<{ area: string; description: string; severity: string }>;
  improvements: Array<{ title: string; description: string; example: string }>;
  idealAnswer: string;
  sentimentAnalysis: {
    overall: string;
    confidence: number;
    clarity: number;
    enthusiasm: number;
  };
  followUpSuggestion: string;
}

export interface SaveSessionRequest {
  sessionId?: string;
  userId: string;
  role?: string;
  techStack?: string;
  difficulty?: string;
  questions?: InterviewQuestion[];
  responses?: Array<{
    questionId: number;
    question: string;
    answer: string;
    evaluation: EvaluateAnswerResponse;
  }>;
  transcript?: Array<{ role: string; content: string }>;
  duration?: number;
  status?: string;
  interviewerName?: string;
  candidateName?: string;
  candidateEmail?: string;
  tabSwitchCount?: number;
}

export interface SaveSessionResponse {
  sessionId: string;
  status: string;
  averageScore: number;
  percentageScore: number;
  grade: string;
  questionCount: number;
  responseCount: number;
  reportUrl: string;
}

export interface InterviewSession {
  sessionId: string;
  role: string;
  techStack: string;
  difficulty: string;
  averageScore: number;
  percentageScore: number;
  grade: string;
  status: string;
  createdAt: string;
  questionCount: number;
  responseCount: number;
  responseSummaries: Array<{ questionId: number; score: number; grade: string }>;
}

export interface UserSessionsResponse {
  sessions: InterviewSession[];
  stats: {
    totalSessions: number;
    completedSessions: number;
    averageScore: number;
    highestScore: number;
    gradeDistribution: Record<string, number>;
    rolesInterviewed: string[];
  };
  pagination: {
    total: number;
    returned: number;
    limit: number;
  };
}

export interface UserProfile {
  userId: string;
  email: string;
  name: string;
  plan: string;
  totalInterviews: number;
  averageScore: number;
  highestScore: number;
  streakDays: number;
  lastInterviewDate: string | null;
  createdAt: string;
}

// ─── API Methods ───────────────────────────────────────────────────────────────

export const awsApi = {
  /**
   * Generate interview questions using Amazon Bedrock
   *
   * @example
   * const result = await awsApi.generateQuestions({
   *   role: "Backend Developer",
   *   techStack: "Node.js, AWS, MongoDB",
   *   difficulty: "medium",
   *   questionCount: 5,
   * });
   */
  generateQuestions: async (
    params: GenerateQuestionsRequest
  ): Promise<GenerateQuestionsResponse> => {
    return apiRequest<GenerateQuestionsResponse>("/generate-question", {
      method: "POST",
      body: JSON.stringify(params),
    });
  },

  /**
   * Evaluate a candidate's answer using Amazon Bedrock
   *
   * @example
   * const evaluation = await awsApi.evaluateAnswer({
   *   question: "Explain REST vs GraphQL",
   *   answer: "REST uses endpoints while GraphQL uses queries...",
   *   role: "Backend Developer",
   * });
   */
  evaluateAnswer: async (
    params: EvaluateAnswerRequest
  ): Promise<EvaluateAnswerResponse> => {
    return apiRequest<EvaluateAnswerResponse>("/evaluate-answer", {
      method: "POST",
      body: JSON.stringify(params),
    });
  },

  /**
   * Save a complete interview session
   *
   * @example
   * const result = await awsApi.saveSession({
   *   userId: "clerk-user-id",
   *   role: "Backend Developer",
   *   questions: [...],
   *   responses: [...],
   *   duration: 1800,
   * });
   */
  saveSession: async (
    params: SaveSessionRequest
  ): Promise<SaveSessionResponse> => {
    return apiRequest<SaveSessionResponse>("/save-session", {
      method: "POST",
      body: JSON.stringify(params),
    });
  },

  /**
   * Get a specific interview result
   *
   * @example
   * const result = await awsApi.getInterviewResult("session-uuid");
   */
  getInterviewResult: async (
    sessionId: string,
    fullReport: boolean = false
  ): Promise<InterviewSession> => {
    const params = new URLSearchParams({ sessionId });
    if (fullReport) params.set("fullReport", "true");
    return apiRequest<InterviewSession>(`/interview-result?${params.toString()}`);
  },

  /**
   * Get all interview sessions for a user
   *
   * @example
   * const { sessions, stats } = await awsApi.getUserSessions("user-id", 20);
   */
  getUserSessions: async (
    userId: string,
    limit: number = 10
  ): Promise<UserSessionsResponse> => {
    const params = new URLSearchParams({
      userId,
      limit: limit.toString(),
    });
    return apiRequest<UserSessionsResponse>(`/interview-result?${params.toString()}`);
  },

  /**
   * Create or update a user profile
   *
   * @example
   * const user = await awsApi.upsertUser({
   *   userId: "clerk-id",
   *   email: "john@email.com",
   *   name: "John Doe",
   * });
   */
  upsertUser: async (params: {
    userId: string;
    email: string;
    name?: string;
    organizationId?: string;
    plan?: string;
  }): Promise<UserProfile> => {
    return apiRequest<UserProfile>("/user", {
      method: "POST",
      body: JSON.stringify(params),
    });
  },

  /**
   * Get a user profile
   *
   * @example
   * const user = await awsApi.getUser("clerk-id");
   */
  getUser: async (userId: string): Promise<UserProfile> => {
    return apiRequest<UserProfile>(`/user?id=${userId}`);
  },
};

// ─── React Hooks (Optional) ───────────────────────────────────────────────────

/**
 * Example React hook usage with the API client:
 *
 * ```tsx
 * "use client";
 * import { useState } from "react";
 * import { awsApi, GenerateQuestionsResponse } from "@/lib/aws-api-client";
 *
 * export function useGenerateQuestions() {
 *   const [loading, setLoading] = useState(false);
 *   const [questions, setQuestions] = useState<GenerateQuestionsResponse | null>(null);
 *   const [error, setError] = useState<string | null>(null);
 *
 *   const generate = async (role: string, techStack: string, difficulty: string) => {
 *     setLoading(true);
 *     setError(null);
 *     try {
 *       const result = await awsApi.generateQuestions({
 *         role,
 *         techStack,
 *         difficulty: difficulty as "easy" | "medium" | "hard",
 *         questionCount: 5,
 *       });
 *       setQuestions(result);
 *     } catch (err: any) {
 *       setError(err.message);
 *     } finally {
 *       setLoading(false);
 *     }
 *   };
 *
 *   return { generate, questions, loading, error };
 * }
 * ```
 */

export default awsApi;
