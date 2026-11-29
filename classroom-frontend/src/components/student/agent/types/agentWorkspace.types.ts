export type ActionId = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6';
export type ActionDecisionStatus = 'active' | 'deferred' | 'not_selected';
export type ActivityLifecycleStatus = 'pending' | 'in_progress' | 'answered' | 'completed' | 'skipped';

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

export interface ActionDecision {
  actionId: ActionId;
  title: string;
  status: ActionDecisionStatus;
  reason: string;
  triggerConditions: string[];
  pedagogicalGoal?: string;
  activatedAt?: string;
  completedAt?: string;
}

export interface LearningActivityDto {
  id: string;
  eventId: string;
  actionId: ActionId;
  title: string;
  type: 'hint' | 'lesson' | 'socratic_question' | 'quiz' | 'example' | 'challenge';
  status: ActivityLifecycleStatus;
  currentStepIndex: number;
  attemptsCount: number;
  progressSummary: string;
  content: any;
  userResponse?: any;
  quizScore?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface LearningEventDto {
  id: string;
  hasAgentAnalysis?: boolean;
  eventIndex: number;
  submissionId: string;
  problemId: string;
  problemTitle: string;
  skillTag: string;
  verdict: string;
  score: number;
  passedCases: number;
  totalCases: number;
  submittedCode?: string;
  compilerLog?: string;
  strategyLevel: number;
  decisionStatus: string;
  decidedBy: string;
  createdAt: string;
  memoryVersion: number;
  memorySnapshot: LivingMemoryDto;
  diagnosis: {
    primaryIssueKey?: string;
    errorType?: string;
    causeCategory?: string;
    summary: string;
    codeLocationSnippet?: string;
    whyStrategyChanged?: string;
    planSummary?: string;
    rationale?: string;
    goal?: string;
  };
  decisions: ActionDecision[];
  activities: LearningActivityDto[];
  comparativeAnalysis?: ComparativeEventAnalysisDto;
}

export interface ComparativeEventAnalysisDto {
  errorSignature: string;
  readableErrorLabel: string;
  isRepeatedError: boolean;
  occurrenceIndex: number;
  isRapidRetry: boolean;
  previousEventIndex: number | null;
  previousVerdict: string | null;
  passedCasesDelta: number;
  scoreDelta: number;
  masteryDelta: number;
  riskDelta: number;
  currentDurationSec: number;
  historicalAvgDurationSec: number;
  durationVsAvgPercent: number;
  previousInterventionOutcome: 'RESOLVED' | 'IMPROVING' | 'NO_CHANGE' | 'REGRESSED' | 'FIRST_EVENT';
  previousInterventionSummary: string;
  codeAnalysis: {
    lineRangeLabel: string;
    primaryErrorTitle: string;
    primaryErrorDetail: string;
    secondaryPotentialRisks: string[];
    remedySteps: string[];
  };
}

export interface TimelineSeriesPointDto {
  eventIndex: number;
  eventId: string;
  createdAt: string;
  problemTitle: string;
  verdict: string;
  score: number;
  passedCases: number;
  totalCases: number;
  masteryBefore: number;
  masteryAfter: number;
  deltaMastery: number;
  riskBefore: number;
  riskAfter: number;
  deltaRisk: number;
  durationSec: number;
  historicalAvgDurationSec: number;
  paceCategory: 'FAST_TRIAL' | 'BALANCED' | 'DEEP_THINKING';
  strategyLevel: number;
  isRepeatedError: boolean;
  occurrenceIndex: number;
  errorSignature: string;
  readableErrorLabel: string;
  outcomeStatus: 'RESOLVED' | 'IMPROVING' | 'NO_CHANGE' | 'REGRESSED' | 'FIRST_EVENT';
  activeActions: string[];
}

export interface SkillOverviewItemDto {
  skillTag: string;
  isCurrentSkill: boolean;
  masteryScore: number;
  riskScore: number;
  solvedProblemsCount: number;
  totalProblemsCount: number;
  submissionsCount: number;
  hasAttempted: boolean;
  status: 'MASTERED' | 'CONSOLIDATING' | 'WEAK_RISK' | 'NOT_STARTED';
}

export interface AnalyticsDashboardDto {
  kpiSummary: {
    currentMastery: number;
    initialMastery: number;
    masteryDeltaFromStart: number;
    masteryDeltaFromPrev: number;
    masteryTarget: number;
    currentRisk: number;
    initialRisk: number;
    riskDeltaFromStart: number;
    riskDeltaFromPrev: number;
    riskTarget: number;
    currentDurationSec: number;
    historicalAvgDurationSec: number;
    durationVsAvgPercent: number;
    totalStudyTimeSec: number;
    totalEvents: number;
    acEventsCount: number;
    passRatePercent: number;
    firstTimeErrorEventsCount: number;
    repeatedErrorEventsCount: number;
    resolvedTransitionsCount: number;
    resolutionRatePercent: number;
    latestEventIsRepeated: boolean;
    latestEventOccurrenceIndex: number;
  };
  timelineSeries: TimelineSeriesPointDto[];
  verdictDistribution: Array<{
    verdict: string;
    label: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  errorMemoryBreakdown: {
    firstTimeErrors: number;
    repeatedErrors: number;
    acSubmissions: number;
    topRecurringIssues: Array<{
      signature: string;
      readableName: string;
      occurrences: number;
      status: 'RESOLVED' | 'RECURRING' | 'FIRST_TIME';
      lastSeenEventIndex: number;
    }>;
  };
  allSkillsOverview: SkillOverviewItemDto[];
}

export interface RecommendedProblemDto {
  id: string;
  title: string;
  subtopic: string;
  category: string;
  points: number;
  similarityScore: number;
  sharedAlgorithmicTags: string[];
  relationshipLabel: string;
  foundationLinkReason: string;
  expectedMasteryGain: string;
  expectedRiskReduction: string;
}

export interface WeakSkillReminderDto {
  skillTag: string;
  masteryScore: number;
  riskScore: number;
  unsolvedCount: number;
  recommendedProblemId: string;
  recommendedProblemTitle: string;
  reminderMessage: string;
}

export interface SkillNavigationDto {
  currentPhase: 'FIXING_ERRORS' | 'CONSOLIDATING_MASTERY' | 'SKILL_MASTERED';
  phaseHeadline: string;
  phaseExplanation: string;
  masteryGapToTarget: number;
  riskExcessAboveTarget: number;
  sameSkillSolvedCount: number;
  sameSkillTotalCount: number;
  recommendationStatus: 'AVAILABLE' | 'ALL_SOLVED_IN_SKILL' | 'NO_SIMILAR_FOUNDATION_PROBLEM';
  recommendationStatusMessage: string;
  recommendedProblems: RecommendedProblemDto[];
  weakSkillReminders: WeakSkillReminderDto[];
}

export interface AgentWorkspaceResponseDto {
  livingMemory: LivingMemoryDto | null;
  currentEvent: LearningEventDto | null;
  eventHistory: LearningEventDto[];
  totalHistoricalSubmissions: number;
  analyticsDashboard?: AnalyticsDashboardDto;
  skillNavigation?: SkillNavigationDto;
}

