import api from './api';

export type LearnerLevel = 1 | 2 | 3 | 4;

export type SignalProfile =
  | 'CHECK_CAUSE'
  | 'UPWARD_TREND'
  | 'REPEATED_FAILURES'
  | 'INSUFFICIENT_DATA'
  | 'STABLE';

export type AlertPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type AlertStatus =
  | 'OPEN'
  | 'MONITORING'
  | 'WAITING_TEACHER'
  | 'ACKNOWLEDGED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'DISMISSED';

export type AlertType =
  | 'LEVEL_4_PERSISTENT_FAILURES'
  | 'DROPOUT_WARNING'
  | 'ANOMALOUS_RISK_HIGH_SCORE'
  | 'INTERVENTION_INEFFECTIVE'
  | string;

export type InterventionTier =
  | 'M1_DIRECTIONAL'
  | 'M2_ALGORITHMIC'
  | 'M3_CODE_SKELETON'
  | 'M4_STEP_BY_STEP';

export type DecisionStatus =
  | 'PROPOSED'
  | 'APPLIED'
  | 'TEACHER_REVIEWED'
  | 'TEACHER_OVERRIDDEN'
  | 'RESOLVED_IMPROVED'
  | 'REJECTED';

export interface LearnerLevelSummary {
  studentId: string;
  name: string;
  email: string | null;
  sbd: string | null;
  class: string | null;
  primaryLevel: number;
  primaryLevelLabel: string;
  progressPct: number;
  recentScore: number;
  weakSkills: string[];
  primarySkillTag: string;
  dktMasteryPercent: number;
  lgbDropoutRisk: number;
  consecutiveFails: number;
  signalProfile: string;
  lastActiveAt: string | null;
  interventionState: 'NORMAL' | 'MONITORING' | 'IN_PROGRESS' | 'WAITING_TEACHER' | 'NEEDS_INTERVENTION';
  openAlertsCount: number;
  hasCriticalAlert: boolean;
  skills: Array<{
    skillTag: string;
    level: number;
    levelLabel: string;
    assessmentScore: number;
    verdict: string;
    signalProfile: string;
    trend: string;
    dktMasteryPercent: number;
    lgbDropoutRisk: number;
    updatedAt: string;
  }>;
}

export interface GroupLevelDistribution {
  level1: number;
  level2: number;
  level3: number;
  level4: number;
  unclassified: number;
}

export interface GroupOverviewMetrics {
  totalLearners: number;
  normalLearners: number;
  monitoringLearners: number;
  interventionLearners: number;
  unresolvedAlertsCount: number;
  completionRatePct: number;
  attentionTodayCount: number;
}

export interface AttentionTodayItem {
  studentId: string;
  name: string;
  sbd: string | null;
  primaryLevel: number;
  lgbDropoutRisk: number;
  dktMasteryPercent: number;
  weakSkill: string;
  openAlertsCount: number;
  reason: string;
}

export interface GroupSubmissionStats {
  totalSubmissions: number;
  acCount: number;
  waCount: number;
  ceCount: number;
  tleCount: number;
  otherCount: number;
  acRatePct: number;
  timeline: Array<{
    date: string;
    total: number;
    acCount: number;
    acRate: number;
    avgScore: number;
  }>;
}

export interface GroupLearnersLevelResponse {
  group: {
    id: string;
    name: string;
    code: string;
  };
  metrics: GroupOverviewMetrics;
  totalLearners: number;
  levelDistribution: GroupLevelDistribution;
  attentionToday: AttentionTodayItem[];
  learners: LearnerLevelSummary[];
  submissionStats?: GroupSubmissionStats;
}

export interface AlertEventHistoryItem {
  eventId: string;
  timestamp: string;
  alertType: string;
  priority: string;
  triggeredRule?: string;
  level?: number;
  consecutiveFailures?: number;
  dropoutRisk?: number;
  dktMasteryPercent?: number;
  details?: string;
  evidenceSummary?: string;
}

export interface TeacherAlertDto {
  id: string;
  groupId?: string;
  studentId: string;
  alertType: AlertType;
  priority: AlertPriority;
  status: AlertStatus;
  title: string;
  skillTag?: string | null;
  evidence?: {
    consecutiveFailures?: number;
    dropoutRisk?: number;
    dktMasteryPercent?: number;
    reassessmentStatus?: string;
    recurrenceCount?: number;
    firstDetectedAt?: string;
    lastDetectedAt?: string;
    eventHistory?: AlertEventHistoryItem[];
    [key: string]: any;
  };
  recurrenceCount: number;
  firstDetectedAt: string;
  lastDetectedAt: string;
  eventHistory: AlertEventHistoryItem[];
  interventionsTried?: any;
  triggeredRules?: any;
  acknowledgedAt?: string | null;
  acknowledgedBy?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  resolutionSummary?: string | null;
  teacherNotes?: string | null;
  createdAt: string;
  updatedAt?: string;
  student?: {
    id: string;
    name: string;
    sbd: string | null;
    class: string | null;
    email?: string | null;
  };
}

export interface PaginatedTeacherAlertsResponse {
  alerts: TeacherAlertDto[];
  totalItems: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface StudentSubmissionDto {
  id: string;
  problemId: string;
  problemTitle: string;
  session: number;
  language: string;
  code: string;
  verdict: string;
  score: number;
  runtimeMs: number;
  passedCases: number;
  totalCases: number;
  detailedLogs?: string | null;
  createdAt: string;
}

export interface LessonProgressItem {
  lessonId: string;
  lessonTitle: string;
  topicTitle: string;
  videoUrl?: string | null;
  hasVideo?: boolean;
  watchedSeconds: number;
  durationSeconds: number;
  videoProgressPct: number;
  isVideoCompleted: boolean;
  videoStatus?: 'NO_VIDEO' | 'EXEMPTED' | 'COMPLETED' | 'WATCHING' | 'NOT_STARTED';
  isCompleted: boolean;
  lastWatchedAt: string | null;
  standardTotalProblems?: number;
  standardSolvedProblems?: number;
  remedialTotalProblems?: number;
  remedialSolvedProblems?: number;
  totalProblems: number;
  solvedProblems: number;
}

export interface PedagogicalDecisionToolUsed {
  toolKey: string;
  toolName: string;
  toolType: string;
  description?: string;
  status: string;
  hintLevel?: string;
  hintText?: string;
  exerciseTitle?: string;
  assignedReason?: string;
  analysisText?: string;
}

export interface PedagogicalDecisionTraceDto {
  id: string;
  studentId: string;
  subjectId?: string | null;
  groupId?: string | null;
  problemId?: string | null;
  lessonId?: string | null;
  lessonTitle: string;
  problemTitle: string;
  skillTag: string;
  level: number;
  levelLabel?: string;
  signalProfile: string;
  status: string;
  confidence?: number;
  diagnosis?: string;
  rationale?: string;
  goal?: string;
  decidedBy: string;
  llmModel?: string;
  createdAt: string;
  submission?: {
    submissionId?: string | null;
    verdict?: string;
    score?: number;
    consecutiveFailures?: number;
    code?: string | null;
    errorLog?: string | null;
    submittedAt?: string;
  };
  dktMasteryPercent?: number;
  lgbDropoutRisk?: number;
  toolsUsed?: PedagogicalDecisionToolUsed[];
  hintDelivered?: string | null;
  remedialAssigned?: {
    id?: string;
    title: string;
    knowledgeTag?: string;
    difficulty?: string;
    isCompleted?: boolean;
    status: string;
    source?: string;
    assignedReason?: string;
  } | null;
  teacherAlertNotice?: {
    isTriggered: boolean;
    priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    title: string;
    reason: string;
    recommendation: string;
  } | null;
  evidence?: any;
  actions?: any;
  outcome?: any;
  allowedActions?: any;
  teacherReview?: any;
  toolConfigs?: {
    scaffoldingAgent: boolean;
    pedagogicalFeedback: boolean;
    remedialProblems: boolean;
    diagnosticDossier: boolean;
    aiChatbot: boolean;
  };
  allToolsDisabled?: boolean;
}

export interface LearnerSkillDetailResponse {
  group: { id: string; name: string };
  student: {
    id: string;
    name: string;
    email: string | null;
    sbd: string | null;
    class: string | null;
    school?: string | null;
  };
  telemetry?: {
    masteryPercent: number;
    dropoutRisk: number;
    avgMasteryPercent?: number;
    avgDropoutRisk?: number;
    pSuccess: number;
    shouldIntervene: boolean;
    weakestSkillTitle?: string | null;
    weakestSkillMastery?: number;
    weakestSkillRisk?: number;
    strongestSkillTitle?: string | null;
    strongestSkillMastery?: number;
    strongestSkillRisk?: number;
    featureImportance?: any;
    treeDecisionPath?: any;
    updatedAt?: string;
  } | null;
  lessonProgresses?: LessonProgressItem[];
  skills?: any[];
  assessments: any[];
  decisions: PedagogicalDecisionTraceDto[];
  alerts: TeacherAlertDto[];
  submissions: StudentSubmissionDto[];
  remedialSessions: any[];
  auditLogs: any[];
  subjectToolConfigs?: {
    scaffoldingAgent: boolean;
    pedagogicalFeedback: boolean;
    remedialProblems: boolean;
    diagnosticDossier: boolean;
    aiChatbot: boolean;
  };
  allToolsDisabled?: boolean;
}

export const teacherMonitorService = {
  getGroupLearnersLevel: async (groupId: string): Promise<GroupLearnersLevelResponse> => {
    const res = await api.get(`/teacher-monitor/groups/${groupId}/learners`);
    return res.data;
  },

  getLearnerSkillDetail: async (
    groupId: string,
    studentId: string,
  ): Promise<LearnerSkillDetailResponse> => {
    const res = await api.get(`/teacher-monitor/groups/${groupId}/learners/${studentId}`);
    return res.data;
  },

  getGroupAlerts: async (
    groupId: string,
    params?: {
      status?: string;
      priority?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<PaginatedTeacherAlertsResponse> => {
    const res = await api.get(`/teacher-monitor/groups/${groupId}/alerts`, { params });
    return res.data;
  },

  getAlertDetail: async (alertId: string): Promise<any> => {
    const res = await api.get(`/teacher-monitor/alerts/${alertId}`);
    return res.data;
  },

  acknowledgeAlert: async (
    alertId: string,
    teacherNotes?: string,
  ): Promise<TeacherAlertDto> => {
    const res = await api.patch(`/teacher-monitor/alerts/${alertId}/acknowledge`, {
      teacherNotes,
    });
    return res.data;
  },

  markMonitoringAlert: async (
    alertId: string,
    teacherNotes?: string,
  ): Promise<TeacherAlertDto> => {
    const res = await api.patch(`/teacher-monitor/alerts/${alertId}/monitoring`, {
      teacherNotes,
    });
    return res.data;
  },

  resolveAlert: async (
    alertId: string,
    resolutionSummary: string,
    teacherNotes?: string,
  ): Promise<TeacherAlertDto> => {
    const res = await api.patch(`/teacher-monitor/alerts/${alertId}/resolve`, {
      resolutionSummary,
      teacherNotes,
    });
    return res.data;
  },

  dismissAlert: async (
    alertId: string,
    reason: string,
    teacherNotes?: string,
  ): Promise<TeacherAlertDto> => {
    const res = await api.patch(`/teacher-monitor/alerts/${alertId}/dismiss`, {
      reason,
      teacherNotes,
    });
    return res.data;
  },

  addTeacherNote: async (
    alertId: string,
    note: string,
  ): Promise<TeacherAlertDto> => {
    const res = await api.post(`/teacher-monitor/alerts/${alertId}/notes`, {
      note,
    });
    return res.data;
  },

  reviewPedagogicalDecision: async (
    decisionId: string,
    payload: {
      approved: boolean;
      teacherNotes?: string;
      overrideActions?: any;
    },
  ): Promise<any> => {
    const res = await api.patch(`/teacher-monitor/decisions/${decisionId}/review`, payload);
    return res.data;
  },
};

export default teacherMonitorService;
