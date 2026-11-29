
export type AgenticActionCode = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6';

export type ActionDecisionStatus = 'active' | 'deferred' | 'not_selected';

export type ActivityLifecycleStatus = 'pending' | 'in_progress' | 'answered' | 'completed' | 'skipped';

export interface ActionDecision {
  actionId: AgenticActionCode;
  title: string;
  status: ActionDecisionStatus;
  reason: string;
  triggerConditions: string[];
  pedagogicalGoal?: string;
  activatedAt?: string;
  completedAt?: string;
}

export interface LivingMemoryDto {
  version: number;
  syncedHistoricalCount: number;
  includesCurrentEvent: boolean;
  lastSyncedAt: string;
  status: 'SYNCED' | 'SYNCING' | 'STALE' | 'ERROR';
  hasAgentAnalysis?: boolean;

  skillMastery: {
    skillTag: string;
    masteryBefore: number;
    masteryAfter: number;
    deltaMastery: number;
    riskBefore: number;
    riskAfter: number;
    deltaRisk: number;
    eventPerformanceLabel: string;
    competencyAnalysis: string;
  };

  learningStyle: {
    currentStyle: string;
    attentionBadge: 'TÍCH CỰC' | 'ỔN ĐỊNH' | 'CẦN CHÚ Ý';
    confidencePercent: number;
    historicalEvidence: string[];
    trendDescription: string;
    disclaimer: string;
  };

  behaviorAndPace: {
    observedMetrics: {
      currentDurationSec: number;
      currentDurationFormatted: string;
      historicalAvgDurationSec: number;
      historicalAvgDurationFormatted: string;
      recent5RangeFormatted: string;
      submissionsPerDayAvg: number;
      consecutiveAttemptsOnProblem: number;
    };
    agentInference: string;
  };
}

export type StrategyLevel = 0 | 1 | 2 | 3 | 4;

export const MAX_STRATEGY_LEVEL: StrategyLevel = 4;

export type InterventionOutcome =
  | 'RESOLVED'
  | 'IMPROVING'
  | 'NO_CHANGE'
  | 'REGRESSED';

export type MicroUnderstanding = 'UNDERSTOOD' | 'PARTIAL' | 'NOT_UNDERSTOOD' | 'UNKNOWN';

export type LearnerIssueStatus = 'OPEN' | 'IMPROVING' | 'RESOLVED' | 'RECURRED';

export const DECISION_STATUS_BY_OUTCOME: Record<InterventionOutcome, string> = {
  RESOLVED: 'RESOLVED_IMPROVED',
  IMPROVING: 'IMPROVING',
  NO_CHANGE: 'INEFFECTIVE',
  REGRESSED: 'REGRESSED',
};

export const INTERVENTION_STATUS_BY_OUTCOME: Record<InterventionOutcome, string> = {
  RESOLVED: 'EFFECTIVE',
  IMPROVING: 'EFFECTIVE',
  NO_CHANGE: 'INEFFECTIVE',
  REGRESSED: 'INEFFECTIVE',
};

export interface ObservedAttempt {
  submissionId: string;
  problemId: string;
  verdict: string;
  isAc: boolean;
  passedCases: number;
  totalCases: number;
  errorSignature: string | null;
  mastery: number | null;
  risk: number | null;
}

export interface OutcomeEvaluationInput {
  previous: ObservedAttempt;
  current: ObservedAttempt;
  previousStrategyLevel: StrategyLevel;
  micro: MicroUnderstanding;
}

export interface OutcomeEvaluationResult {
  outcome: InterventionOutcome;
  sameProblem: boolean;
  sameError: boolean;
  passedDelta: number | null;
  masteryDelta: number | null;
  verdictSeverityDelta: number;
  micro: MicroUnderstanding;
  recommendedLevel: StrategyLevel;
  escalateToTeacher: boolean;
  reasons: string[];
}

export interface BehaviorSnapshot {
  durationSeconds: number | null;
  attemptNoOnProblem: number;
  secondsSincePreviousAttempt: number | null;
  consecutiveFailuresOnProblem: number;
  recentVerdictsOnSkill: string[];
  historicalTotalSubmissions?: number;
  historicalAvgDurationSec?: number;
  recent5DurationsSec?: number[];
  recent5RangeFormatted?: string;
  submissionsPerDayAvg?: number;
  quickSubmitCountRecent?: number;
  isAnomalyQuickSubmit?: boolean;
}

export interface PreviousOutcomeSnapshot {
  decisionId: string;
  createdAt: string;
  problemId: string | null;
  previousActions: string[];
  previousStrategyLevel: StrategyLevel;
  previousDiagnosis: string | null;
  evaluation: OutcomeEvaluationResult;
}

export interface LearnerModelSnapshot {
  available: boolean;
  version?: number;
  processedSubmissions?: number;
  competency?: {
    masteryLevelLabel?: string;
    averageMastery?: number;
    averageRisk?: number;
    highestRiskSkill?: string;
    summary?: string;
  };
  learningStyle?: {
    styleName?: string;
    submissionHabit?: string;
    debuggingBehavior?: string;
  };
  behaviorAndPace?: {
    learningPaceLabel?: string;
    avgTimePerSubmissionFormatted?: string;
    practiceRhythm?: string;
    frequentErrorsAnalysis?: string;
  };
  trend?: string;
}

export interface OpenIssueSnapshot {
  issueKey: string;
  errorSignature: string | null;
  errorType: string | null;
  concept: string | null;
  status: LearnerIssueStatus;
  strategyLevel: StrategyLevel;
  occurrences: number;
  lastSeenAt: string;
}

export interface PriorAgentEpisodeDigest {
  attemptNo: number;
  submissionId: string;
  createdAt: string;
  verdict: string;
  passedCases: number | null;
  totalCases: number | null;
  errorSignature: string;
  agentPrimaryIssue: string;
  agentDiagnosisSummary: string;
  agentPlanSummary: string;
  strategyLevel: string | number;
  outcomeToNext?: string | null;
}

export interface PriorTrajectorySnapshot {
  episodes: PriorAgentEpisodeDigest[];
  hadPriorAcOnProblem: boolean;
  lastAcSubmissionId?: string | null;
  consecutiveFailuresAfterAc: number;
  sameErrorStreakCount: number;
  totalOccurrencesOfCurrentError: number;
  narrativeDigest: string;
}

export interface LearningSnapshot {
  submission: {
    submissionId: string;
    problemId: string;
    problemTitle: string;
    problemDescription?: string;
    problemPoints?: number;
    skillTag: string;
    language: string;
    verdict: string;
    isAc: boolean;
    score: number;
    passedCases: number;
    totalCases: number;
    errorSignature: string | null;
    firstFailureDetail: string | null;
    compilerOrRuntimeLog: string;
    numberedCode: string;
    rawCode?: string;
    isBlankOrTemplateCode?: boolean;
    diffFromPrevious: string | null;
  };
  skillState: {
    mastery: number | null;
    risk: number | null;
    masteryBefore: number | null;
    masteryDelta: number | null;
    riskBefore?: number | null;
    riskDelta?: number | null;
  };
  behavior: BehaviorSnapshot;
  learnerModel: LearnerModelSnapshot;
  openIssues: OpenIssueSnapshot[];
  matchedIssue: OpenIssueSnapshot | null;
  previousOutcome: PreviousOutcomeSnapshot | null;
  priorTrajectory?: PriorTrajectorySnapshot;
}

export interface ResultAssessmentDto {
  levelBadge: 'LEVEL_0' | 'LEVEL_1' | 'LEVEL_2' | 'LEVEL_3' | 'LEVEL_4';
  observedFacts: string;
  agentInference: string;
  reinforcementNote?: string;
}

export interface StructuredDiagnosisReport {
  primaryIssueKey: string;
  errorType: 'SYNTAX' | 'COMPILE' | 'LINK' | 'RUNTIME' | 'LOGIC' | 'BOUNDARY' | 'PERFORMANCE';
  causeCategory: 'MISSING_KNOWLEDGE' | 'MISCONCEPTION' | 'LOGIC_ERROR' | 'APPLICATION_SKILL' | 'CARELESS';
  codeLocationSnippet?: string;
  impact: string;
  whyStrategyChanged?: string;
  confidence: number;
}
