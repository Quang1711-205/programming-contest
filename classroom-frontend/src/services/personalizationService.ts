import api from './api';

export interface LearningObjective {
  id: string;
  title: string;
  description?: string;
}

export interface DktSkillMastery {
  loId: string;
  loTitle: string;
  masteryPercent: number;
  totalAttempts: number;
  correctAttempts: number;
  consecutiveFailures?: number;
  riskPercent?: number;
  lastAssessedAt?: string;
  hasData?: boolean;
}

export interface RiskForecastSession {
  session: number;
  expectedRisk: number;
  lowerBound: number;
  upperBound: number;
  pHighRisk: number;
  expectedMastery: number;
  pSuccess: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export interface RiskForecastResult {
  horizon: number;
  baselineRisk: number;
  baselineMastery: number;
  sessions: RiskForecastSession[];
  withIntervention: { session: number; expectedRisk: number; expectedMastery: number }[];
  trend: 'WORSENING' | 'STABLE' | 'IMPROVING';
  trendDelta: number;
  peakSession: number;
  peakRisk: number;
  interventionGain: number;
  summary: string;
  method?: string;
}

export interface StudentTelemetryPredictionDto {
  id?: string;
  studentId?: string;
  subjectId?: string;
  weakestSkillTitle?: string;
  strongestSkillTitle?: string;
  masteryPercent?: number;
  dropoutRisk?: number;
  pSuccess?: number;
  shouldIntervene?: boolean;
  interventionTier?: 'NONE' | 'TIER_1_NUDGE' | 'TIER_2_REMEDIAL' | 'TIER_3_ROADMAP_RESTRUCTURE';
  localAttribution?: {
    consecutiveFailuresImpact: number;
    dktMasteryImpact: number;
    cognitiveFrictionImpact: number;
    baselineBiasLogit: number;
    totalLogit: number;
  };
  featureImportanceJson?: string;
  treeDecisionPathJson?: string;
  riskForecast?: RiskForecastResult;
  createdAt?: string;
  updatedAt?: string;
}

export interface SkillXaiTimelinePoint {
  index: number;
  createdAt: string;
  isCorrect: boolean;
  masteryBefore: number;
  masteryAfter: number;
  delta: number;
  problemTitle: string;
}

export interface SkillXaiBktBreakdown {
  initialPrior: number;
  correctSubmissions: number;
  incorrectSubmissions: number;
  totalPositiveDelta: number;
  totalNegativeDelta: number;
  avgDeltaPerCorrect: number;
  avgDeltaPerIncorrect: number;
  pTransit: number;
  pSlip: number;
  pGuess: number;
  explanation: string;
}

export interface SkillXaiRiskFactor {
  factor: string;
  value: number;
  impact: string;
  contribution: number;
  description: string;
}

export interface SkillXaiRiskAnalysis {
  dropoutRisk: number;
  pSuccess: number;
  shouldIntervene: boolean;
  interventionTier?: 'NONE' | 'TIER_1_NUDGE' | 'TIER_2_REMEDIAL' | 'TIER_3_ROADMAP_RESTRUCTURE';
  featureImportance: Record<string, number>;
  localAttribution?: {
    consecutiveFailuresImpact: number;
    dktMasteryImpact: number;
    cognitiveFrictionImpact: number;
    baselineBiasLogit: number;
    totalLogit: number;
  };
  treeDecisionPath: string[];
  riskFactors: SkillXaiRiskFactor[];
  riskForecast?: RiskForecastResult;
}

export interface SkillXaiDetail {
  skillTag: string;
  masteryPercent: number;
  totalAttempts: number;
  correctAttempts: number;
  consecutiveFailures: number;
  lastAssessedAt: string | null;
  masteryTimeline: SkillXaiTimelinePoint[];
  bktBreakdown: SkillXaiBktBreakdown;
  riskAnalysis: SkillXaiRiskAnalysis;
}

export interface AiNotificationItem {
  id: string;
  type: 'HIGH_RISK_REMEDIATION' | 'FAST_TRACK_EXCELLENCE' | 'ZPD_PRACTICE_RECOMMENDATION' | 'SYSTEM_INITIALIZATION';
  title: string;
  timestamp: string;
  reason: string;
  dktSkill: string;
  dktScore: number;
  lightgbmPrediction: {
    successProb: number;
    dropoutRisk: number;
  };
  aiAction: string;
  status: 'READ' | 'UNREAD';
}

export interface StudentAiNotificationsResponse {
  subjectId: string;
  notifications: AiNotificationItem[];
}

export interface ChallengeStatus {
  hasTest: boolean;
  passThreshold: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  cooldownHours: number;
  attemptsUsed: number;
  attemptsRemaining: number;
  isPassed: boolean;
  canAttempt: boolean;
  cooldownLeftSeconds: number;
  learningObjectives: LearningObjective[];
  attempts: {
    id: string;
    attemptNumber: number;
    score: number;
    isPassed: boolean;
    createdAt: string;
  }[];
}

export interface ChallengeHistoryAttempt {
  id: string;
  attemptNumber: number;
  score: number;
  totalQuestions: number;
  correctCount: number;
  isPassed: boolean;
  durationSeconds: number;
  answers: Record<string, number>;
  codingAnswers: Record<string, { code: string; language?: string }>;
  aiFeedback?: any;
  createdAt: string;
}

export interface ChallengeHistoryResponse {
  lessonId: string;
  lessonTitle: string;
  maxAttempts: number;
  passThreshold: number;
  questions: any[];
  attempts: ChallengeHistoryAttempt[];
}

export interface ChallengeQuestion {
  id: string;
  type: 'QUIZ' | 'CODING';
  question?: string;
  options?: string[];
  title?: string;
  problemDescription?: string;
  sampleInput?: string;
  sampleOutput?: string;
  knowledgeTag?: string;
  learningObjectiveId?: string;
  points?: number;
}

export interface ChallengeTestPayload {
  testId: string;
  lessonId: string;
  timeLimitMinutes: number;
  passThreshold: number;
  attemptNumber: number;
  maxAttempts: number;
  questions: ChallengeQuestion[];
  learningObjectives: LearningObjective[];
}

export interface ChallengeSubmitResult {
  isPassed: boolean;
  score: number;
  passThreshold: number;
  attemptNumber: number;
  attemptsRemaining?: number;
  decisionReason?: string;
  totalQuestions?: number;
  correctCount?: number;
  aiFeedback: {
    overview: string;
    strengths: string[];
    areasToImprove: string[];
    recommendation: string;
  };
  details?: Record<string, { isCorrect: boolean; correctAnswer?: number; studentAnswer?: number; explanation?: string; feedback?: string; code?: string }>;
  codingEvaluations?: Record<string, { isPassed: boolean; feedback: string; code?: string }>;
  hasAiInserted?: boolean;
  insertedQuizCount?: number;
  insertedExerciseCount?: number;
}

export interface AiQuizItem {
  id: string;
  lessonId?: string;
  attemptId: string;
  totalQuestions: number;
  isCompleted: boolean;
  score?: number;
  completedAt?: string;
  questions: any[];
  answers: Record<string, number>;
  createdAt: string;
}

export interface AiExerciseItem {
  id: string;
  lessonId?: string;
  attemptId: string;
  title: string;
  description: string;
  knowledgeTag?: string;
  learningObjectiveId?: string;
  difficulty?: string;
  sampleInput?: string;
  sampleOutput?: string;
  hints?: string[];
  studentCode?: string;
  studentLanguage?: string;
  isCompleted: boolean;
  needsReview: boolean;
  isStealthCheckpoint?: boolean;
  aiFeedback?: any;
  createdAt: string;
}

export const personalizationService = {
  getChallengeStatus: async (lessonId: string): Promise<ChallengeStatus> => {
    const res = await api.get(`/personalization/lessons/${lessonId}/challenge/status`);
    return res.data;
  },

  getChallengeTest: async (lessonId: string): Promise<ChallengeTestPayload> => {
    const res = await api.get(`/personalization/lessons/${lessonId}/challenge`);
    return res.data;
  },

  getChallengeTestPayload: async (lessonId: string): Promise<ChallengeTestPayload> => {
    const res = await api.get(`/personalization/lessons/${lessonId}/challenge`);
    return res.data;
  },

  submitChallengeTest: async (
    lessonId: string,
    answers: Record<string, number>,
    codingAnswers?: Record<string, { code: string; language: string }>,
    durationSeconds?: number,
  ): Promise<ChallengeSubmitResult> => {
    const res = await api.post(`/personalization/lessons/${lessonId}/challenge/submit`, {
      answers,
      codingAnswers,
      durationSeconds,
    });
    return res.data;
  },

  getChallengeHistory: async (lessonId: string): Promise<ChallengeHistoryResponse> => {
    const res = await api.get(`/personalization/lessons/${lessonId}/challenge/history`);
    return res.data;
  },

  getStudentAiContent: async (lessonId: string): Promise<{ quizzes: AiQuizItem[]; exercises: AiExerciseItem[] }> => {
    const res = await api.get(`/personalization/lessons/${lessonId}/ai-content`);
    return res.data;
  },

  submitAiQuiz: async (quizId: string, answers: Record<string, number>): Promise<any> => {
    const res = await api.post(`/personalization/ai-quiz/${quizId}/submit`, { answers });
    return res.data;
  },

  submitAiExercise: async (exerciseId: string, code: string, language: string): Promise<any> => {
    const res = await api.post(`/personalization/ai-exercise/${exerciseId}/submit`, { code, language });
    return res.data;
  },

  runAiExerciseSql: async (exerciseId: string, code: string): Promise<any> => {
    const res = await api.post(`/personalization/ai-exercise/${exerciseId}/run-sql`, { code });
    return res.data;
  },

  getTeacherChallengeTest: async (lessonId: string): Promise<any> => {
    const res = await api.get(`/personalization/teacher/lessons/${lessonId}/challenge`);
    return res.data;
  },

  saveTeacherChallengeTest: async (lessonId: string, data: any): Promise<any> => {
    const res = await api.post(`/personalization/teacher/lessons/${lessonId}/challenge`, data);
    return res.data;
  },

  saveTeacherLearningObjectives: async (lessonId: string, objectives: LearningObjective[]): Promise<any> => {
    const res = await api.post(`/personalization/teacher/lessons/${lessonId}/objectives`, { objectives });
    return res.data;
  },

  generateTeacherLearningObjectives: async (lessonId: string, customPrompt?: string): Promise<{ objectives: LearningObjective[] }> => {
    const res = await api.post(`/personalization/teacher/lessons/${lessonId}/generate-objectives`, { customPrompt });
    return res.data;
  },

  generateTeacherChallengeTest: async (lessonId: string, customPrompt?: string): Promise<any> => {
    const res = await api.post(`/personalization/teacher/lessons/${lessonId}/generate-challenge`, { customPrompt });
    return res.data;
  },

  getTeacherPersonalizationStats: async (lessonId: string): Promise<any> => {
    const res = await api.get(`/personalization/teacher/lessons/${lessonId}/stats`);
    return res.data;
  },

  getStudentPlacementResult: async (subjectId: string): Promise<any> => {
    const res = await api.get(`/personalization/placement/${subjectId}/result`);
    return res.data;
  },

  generatePlacementTest: async (subjectId: string, selfAssessedLessonIds: string[]): Promise<any> => {
    const res = await api.post(`/personalization/placement/${subjectId}/generate`, { selfAssessedLessonIds });
    return res.data;
  },

  submitPlacementTest: async (subjectId: string, selfAssessedLessonIds: string[], answers: Record<string, number>): Promise<any> => {
    const res = await api.post(`/personalization/placement/${subjectId}/submit`, { selfAssessedLessonIds, answers });
    return res.data;
  },

  getStudentMasteryMap: async (subjectId: string): Promise<any> => {
    const res = await api.get(`/personalization/mastery/${subjectId}`);
    return res.data;
  },

  getSkillXaiDetail: async (subjectId: string, skillTag: string): Promise<SkillXaiDetail> => {
    const res = await api.get(`/personalization/mastery/${subjectId}/skill-xai/${encodeURIComponent(skillTag)}`);
    return res.data;
  },

  getTelemetryPrediction: async (subjectId: string): Promise<any> => {
    const res = await api.get(`/personalization/telemetry-prediction/${subjectId}`);
    return res.data;
  },

  getStudentRemedialNodes: async (lessonId: string): Promise<any> => {
    const res = await api.get(`/personalization/remedial/${lessonId}`);
    return res.data;
  },

  evaluateStealthCheckpoint: async (lessonId: string, exerciseResults: any[]): Promise<any> => {
    const res = await api.post(`/personalization/stealth/${lessonId}/evaluate`, { exerciseResults });
    return res.data;
  },

  getTeacherClassMasteryOverview: async (subjectId: string): Promise<any> => {
    const res = await api.get(`/personalization/teacher/mastery/${subjectId}/overview`);
    return res.data;
  },

  evaluateAiAgentSubmission: async (payload: {
    lessonId: string;
    problemId: string;
    code: string;
    language?: string;
    errorLogs?: string;
    consecutiveFailures: number;
    watchedVideoPercent: number;
  }): Promise<any> => {
    const res = await api.post('/ai-agent/evaluate-submission', payload);
    return res.data;
  },

  predictLightgbmTelemetry: async (params: {
    watchedVideoPercent?: number;
    consecutiveFailures?: number;
    dktMasteryScore?: number;
  }): Promise<any> => {
    const res = await api.get('/ai-agent/predict-telemetry', { params });
    return res.data;
  },

  getStudentAiNotifications: async (subjectId: string): Promise<StudentAiNotificationsResponse> => {
    const res = await api.get(`/personalization/notifications/${subjectId}`);
    return res.data;
  },

  getTeacherClassNotifications: async (subjectId: string): Promise<any> => {
    const res = await api.get(`/personalization/teacher/subjects/${subjectId}/notifications`);
    return res.data;
  },

  getTeacherClassActivities: async (subjectId: string): Promise<any> => {
    const res = await api.get(`/personalization/teacher/subjects/${subjectId}/activities`);
    return res.data;
  },

  getTeacherGroupLearnersLevel: async (groupId: string): Promise<any> => {
    const res = await api.get(`/teacher-monitor/groups/${groupId}/learners`);
    return res.data;
  },

  getTeacherLearnerSkillDetail: async (groupId: string, studentId: string): Promise<any> => {
    const res = await api.get(`/teacher-monitor/groups/${groupId}/learners/${studentId}`);
    return res.data;
  },

  getTeacherGroupAlerts: async (groupId: string, params?: any): Promise<any> => {
    const res = await api.get(`/teacher-monitor/groups/${groupId}/alerts`, { params });
    return res.data;
  },

  acknowledgeTeacherAlert: async (alertId: string, teacherNotes?: string): Promise<any> => {
    const res = await api.patch(`/teacher-monitor/alerts/${alertId}/acknowledge`, { teacherNotes });
    return res.data;
  },

  resolveTeacherAlert: async (alertId: string, resolutionSummary: string, teacherNotes?: string): Promise<any> => {
    const res = await api.patch(`/teacher-monitor/alerts/${alertId}/resolve`, { resolutionSummary, teacherNotes });
    return res.data;
  },

  reviewPedagogicalDecision: async (decisionId: string, payload: { approved: boolean; teacherNotes?: string; overrideActions?: any }): Promise<any> => {
    const res = await api.patch(`/teacher-monitor/decisions/${decisionId}/review`, payload);
    return res.data;
  },
};
