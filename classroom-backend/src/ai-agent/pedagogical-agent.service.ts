import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { LightGbmPredictorService, LightGbmPredictionResult } from './lightgbm-predictor.service';
import { GeminiOrchestratorService } from './gemini-orchestrator.service';
import { LearnerLevelPolicyService, LevelPolicyDecision } from './policy/learner-level-policy.service';
import { matchCanonicalSkillTag } from './skill-tag-matcher.util';

export type NormalizedVerdict = 'AC' | 'WA' | 'TLE' | 'MLE' | 'RE' | 'CE' | 'PENDING' | 'OTHER';

export interface SubmissionEvidenceItem {
  id: string;
  attemptNumber: number;
  createdAt: string;
  verdict: string;
  normalized: NormalizedVerdict;
  score: number;
  passedCases: number;
  totalCases: number;
  runtimeMs: number;
  log: string;
}

export interface EvidenceSnapshot {
  skillTag: string;
  totalAttempts: number;
  judgedAttempts: number;
  acceptedCount: number;
  consecutiveFailures: number;
  lastScore: number;
  lastVerdict: string;
  lastVerdictNormalized: NormalizedVerdict | null;
  lastSubmissionId: string | null;
  lastSubmissionAt: string | null;
  errorExcerpt: string;
  verdictDistribution: Record<string, number>;
  recentScoreTrend: 'RISING' | 'STABLE' | 'FALLING';
  history: SubmissionEvidenceItem[];
  dkt: {
    masteryPercent: number;
    priorPercent: number;
    observations: number;
    correctObservations: number;
    assessedAt: string | null;
    method: string;
  };
  lgb: {
    dropoutRiskPercent: number;
    pSuccessPercent: number;
    interventionTier: LightGbmPredictionResult['interventionTier'];
    features: {
      watchedVideoPercent: number;
      consecutiveFailures: number;
      dktMasteryScore: number;
      avgTimePerAttemptSec: number;
      errorSeverity: number;
    };
    treeDecisionPath: string[];
    computedAt: string;
    method: string;
  };
}

export interface AgentSelectedAction {
  actionName: string;
  actionType: string;
  actionTitle: string;
  rationale: string;
  learningGoal: string;
  rootCauseDiagnosis: string;
  errorPattern: string;
  encouragement?: string;
  confidence: number;
  currentHintLevel?: string;
  contentPayload: {
    hints?: string[];
    socraticQuestions?: string[];
    pseudocode?: string;
    codeSkeleton?: string;
    subProblemDecomposition?: Array<{ step: number; title: string; instruction: string }>;
    theoryRemedial?: string;
    candidateRemedial?: RemedialCandidate | null;
  };
}

export interface RemedialCandidate {
  id: string;
  title: string;
  skillTag: string;
  description?: string;
  difficulty?: string;
  points?: number;
  source: 'REMEDIAL_BANK' | 'CONTEST_PROBLEM';
}

export interface AgentSessionView {
  id: string;
  createdAt: string;
  llmModel: string | null;
  latencyMs: number;
  submissionsAnalyzed: number;
  lastSubmissionId: string | null;
  level: number | null;
  actionType: string;
  actionTitle: string;
  decisionId: string | null;
  selectedAction: AgentSelectedAction;
  evidenceSummary: any;
}

const ACTION_TYPES = [
  'SOCRATIC',
  'ALGORITHMIC',
  'SKELETON',
  'DECOMPOSITION',
  'ERROR_FIX_GUIDE',
  'REMEDIAL_PRACTICE',
  'TEACHER_ESCALATION',
] as const;

const HINT_LEVELS = ['M1_DIRECTIONAL', 'M2_ALGORITHMIC', 'M3_CODE_SKELETON', 'M4_STEP_BY_STEP'] as const;

const ACTION_NAME_BY_TYPE: Record<string, string> = {
  SOCRATIC: 'deliver_hint',
  ALGORITHMIC: 'deliver_hint',
  SKELETON: 'deliver_hint',
  DECOMPOSITION: 'decompose_sub_problems',
  ERROR_FIX_GUIDE: 'explain_error',
  REMEDIAL_PRACTICE: 'assign_exercise',
  TEACHER_ESCALATION: 'create_teacher_alert',
};

const NEXT_ACTION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    actionType: { type: 'STRING', enum: [...ACTION_TYPES] },
    actionTitle: { type: 'STRING' },
    errorPattern: { type: 'STRING' },
    rootCauseDiagnosis: { type: 'STRING' },
    rationale: { type: 'STRING' },
    learningGoal: { type: 'STRING' },
    hintLevel: { type: 'STRING', enum: [...HINT_LEVELS] },
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          step: { type: 'INTEGER' },
          title: { type: 'STRING' },
          instruction: { type: 'STRING' },
        },
        required: ['step', 'title', 'instruction'],
      },
    },
    socraticQuestions: { type: 'ARRAY', items: { type: 'STRING' } },
    hints: { type: 'ARRAY', items: { type: 'STRING' } },
    pseudocode: { type: 'STRING' },
    codeSkeleton: { type: 'STRING' },
    theoryRemedial: { type: 'STRING' },
    recommendRemedialId: { type: 'STRING' },
    encouragement: { type: 'STRING' },
    confidence: { type: 'NUMBER' },
  },
  required: [
    'actionType',
    'actionTitle',
    'errorPattern',
    'rootCauseDiagnosis',
    'rationale',
    'learningGoal',
    'hintLevel',
    'steps',
    'hints',
    'confidence',
  ],
};

export interface AdaptiveLessonData {
  lessonId: string;
  problemId: string;
  problemTitle: string;
  skillTag: string;
  level: number;
  levelName: string;
  llmModel: string;
  latencyMs: number;
  generatedAt: string;
  totalAttempts: number;
  consecutiveFailures: number;
  lastVerdict: string;

  coreTheory: {
    title: string;
    learningObjectives: string[];
    generalConcept: string;
    syntaxRules: string[];
    leadInToStudentError: string;
    standardCodeExample: {
      generalCode: string;
      studentContextCode: string;
      lineByLineExplanation: Array<{ component: string; explanation: string }>;
    };
    commonPitfalls: string[];
    conceptCheckQuestion: {
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
      hint: string;
    };
  };

  illustrationComparison: {
    correctExample: {
      code: string;
      explanation: string;
    };
    intentionalWrongExample: {
      code: string;
      explanation: string;
      whyItFails: string;
    };
    sideBySideComparison: Array<{
      aspect: string;
      correctApproach: string;
      incorrectApproach: string;
    }>;
    outputOrCompilerPrediction: {
      expectedCompilerOrRuntimeResult: string;
      whyBad: string;
    };
    ruleDiscoveryQuestion: {
      question: string;
      options: string[];
      correctIndex: number;
      takeawayRule: string;
      explanation: string;
    };
  };

  submissionErrorAnalysis: {
    submissionStatus: {
      lastVerdict: string;
      consecutiveFailures: number;
      totalAttempts: number;
      actualErrorLog: string;
    };
    buggyCodeAnalysis: {
      faultySnippet: string;
      locationHint: string;
      rootCause: string;
    };
    theoryConnection: string;
    multiLevelHints: Array<{
      level: number;
      title: string;
      hint: string;
    }>;
    interactiveSandbox: {
      initialCode: string;
      testCases: Array<{ input: string; expectedOutput: string }>;
      fixedCodeSkeleton: string;
    };
    postFixExplanation: {
      whyItWasWrong: string;
      whatToRemember: string;
    };
  };

  practiceAndConsolidation: {
    exercises: Array<{
      id: string;
      type: 'BASIC_APPLICATION' | 'VARIATION_SITUATION' | 'DEBUG_FIND_FIX';
      typeLabel: string;
      title: string;
      description: string;
      codeSnippet?: string;
      options: string[];
      correctIndex: number;
      explanation: string;
      hint: string;
    }>;
    skillSummary: {
      acquiredSkills: string[];
      topicsToReview: string[];
    };
  };

  theorySummary?: {
    title: string;
    concept: string;
    keyPoints: string[];
    commonMistake: string;
  };
  studentCodeAnalysis?: {
    faultyExcerpt: string;
    lineOrBlockDescription: string;
    verdictObserved: string;
    whyItFailedBasedOnTheory: string;
    counterExample: {
      inputSample: string;
      studentOutput: string;
      expectedOutput: string;
      explanation: string;
    };
  };
  interactiveQuestions?: Array<{
    id: string;
    prompt: string;
    codeSnippet?: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    hint: string;
  }>;
  fixGuidance?: {
    actionPlanSteps: string[];
    fixedCodeSkeleton: string;
    keyTakeaway: string;
  };
}

const ADAPTIVE_LESSON_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    coreTheory: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        learningObjectives: { type: 'ARRAY', items: { type: 'STRING' } },
        generalConcept: { type: 'STRING' },
        syntaxRules: { type: 'ARRAY', items: { type: 'STRING' } },
        leadInToStudentError: { type: 'STRING' },
        standardCodeExample: {
          type: 'OBJECT',
          properties: {
            generalCode: { type: 'STRING' },
            studentContextCode: { type: 'STRING' },
            lineByLineExplanation: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  component: { type: 'STRING' },
                  explanation: { type: 'STRING' },
                },
                required: ['component', 'explanation'],
              },
            },
          },
          required: ['generalCode', 'studentContextCode', 'lineByLineExplanation'],
        },
        commonPitfalls: { type: 'ARRAY', items: { type: 'STRING' } },
        conceptCheckQuestion: {
          type: 'OBJECT',
          properties: {
            question: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            correctIndex: { type: 'INTEGER' },
            explanation: { type: 'STRING' },
            hint: { type: 'STRING' },
          },
          required: ['question', 'options', 'correctIndex', 'explanation', 'hint'],
        },
      },
      required: [
        'title',
        'learningObjectives',
        'generalConcept',
        'syntaxRules',
        'leadInToStudentError',
        'standardCodeExample',
        'commonPitfalls',
        'conceptCheckQuestion',
      ],
    },

    illustrationComparison: {
      type: 'OBJECT',
      properties: {
        correctExample: {
          type: 'OBJECT',
          properties: {
            code: { type: 'STRING' },
            explanation: { type: 'STRING' },
          },
          required: ['code', 'explanation'],
        },
        intentionalWrongExample: {
          type: 'OBJECT',
          properties: {
            code: { type: 'STRING' },
            explanation: { type: 'STRING' },
            whyItFails: { type: 'STRING' },
          },
          required: ['code', 'explanation', 'whyItFails'],
        },
        sideBySideComparison: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              aspect: { type: 'STRING' },
              correctApproach: { type: 'STRING' },
              incorrectApproach: { type: 'STRING' },
            },
            required: ['aspect', 'correctApproach', 'incorrectApproach'],
          },
        },
        outputOrCompilerPrediction: {
          type: 'OBJECT',
          properties: {
            expectedCompilerOrRuntimeResult: { type: 'STRING' },
            whyBad: { type: 'STRING' },
          },
          required: ['expectedCompilerOrRuntimeResult', 'whyBad'],
        },
        ruleDiscoveryQuestion: {
          type: 'OBJECT',
          properties: {
            question: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            correctIndex: { type: 'INTEGER' },
            takeawayRule: { type: 'STRING' },
            explanation: { type: 'STRING' },
          },
          required: ['question', 'options', 'correctIndex', 'takeawayRule', 'explanation'],
        },
      },
      required: [
        'correctExample',
        'intentionalWrongExample',
        'sideBySideComparison',
        'outputOrCompilerPrediction',
        'ruleDiscoveryQuestion',
      ],
    },

    submissionErrorAnalysis: {
      type: 'OBJECT',
      properties: {
        submissionStatus: {
          type: 'OBJECT',
          properties: {
            lastVerdict: { type: 'STRING' },
            consecutiveFailures: { type: 'INTEGER' },
            totalAttempts: { type: 'INTEGER' },
            actualErrorLog: { type: 'STRING' },
          },
          required: ['lastVerdict', 'consecutiveFailures', 'totalAttempts', 'actualErrorLog'],
        },
        buggyCodeAnalysis: {
          type: 'OBJECT',
          properties: {
            faultySnippet: { type: 'STRING' },
            locationHint: { type: 'STRING' },
            rootCause: { type: 'STRING' },
          },
          required: ['faultySnippet', 'locationHint', 'rootCause'],
        },
        theoryConnection: { type: 'STRING' },
        multiLevelHints: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              level: { type: 'INTEGER' },
              title: { type: 'STRING' },
              hint: { type: 'STRING' },
            },
            required: ['level', 'title', 'hint'],
          },
        },
        interactiveSandbox: {
          type: 'OBJECT',
          properties: {
            initialCode: { type: 'STRING' },
            testCases: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  input: { type: 'STRING' },
                  expectedOutput: { type: 'STRING' },
                },
                required: ['input', 'expectedOutput'],
              },
            },
            fixedCodeSkeleton: { type: 'STRING' },
          },
          required: ['initialCode', 'testCases', 'fixedCodeSkeleton'],
        },
        postFixExplanation: {
          type: 'OBJECT',
          properties: {
            whyItWasWrong: { type: 'STRING' },
            whatToRemember: { type: 'STRING' },
          },
          required: ['whyItWasWrong', 'whatToRemember'],
        },
      },
      required: [
        'submissionStatus',
        'buggyCodeAnalysis',
        'theoryConnection',
        'multiLevelHints',
        'interactiveSandbox',
        'postFixExplanation',
      ],
    },

    practiceAndConsolidation: {
      type: 'OBJECT',
      properties: {
        exercises: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              id: { type: 'STRING' },
              type: { type: 'STRING' },
              typeLabel: { type: 'STRING' },
              title: { type: 'STRING' },
              description: { type: 'STRING' },
              codeSnippet: { type: 'STRING' },
              options: { type: 'ARRAY', items: { type: 'STRING' } },
              correctIndex: { type: 'INTEGER' },
              explanation: { type: 'STRING' },
              hint: { type: 'STRING' },
            },
            required: [
              'id',
              'type',
              'typeLabel',
              'title',
              'description',
              'options',
              'correctIndex',
              'explanation',
              'hint',
            ],
          },
        },
        skillSummary: {
          type: 'OBJECT',
          properties: {
            acquiredSkills: { type: 'ARRAY', items: { type: 'STRING' } },
            topicsToReview: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['acquiredSkills', 'topicsToReview'],
        },
      },
      required: ['exercises', 'skillSummary'],
    },
  },
  required: ['coreTheory', 'illustrationComparison', 'submissionErrorAnalysis', 'practiceAndConsolidation'],
};

const BKT = { pInit: 0.416, pTransit: 0.15, pForget: 0.05, pSlip: 0.1, pGuess: 0.2 };

@Injectable()
export class PedagogicalAgentService {
  private readonly logger = new Logger(PedagogicalAgentService.name);
  private readonly inFlight = new Map<string, Promise<AgentSessionView>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly lightgbm: LightGbmPredictorService,
    private readonly gemini: GeminiOrchestratorService,
    private readonly levelPolicy: LearnerLevelPolicyService,
  ) {}

  static normalizeVerdict(raw?: string | null): NormalizedVerdict {
    const v = (raw || '').toUpperCase().trim();
    if (!v || v === 'PENDING' || v === 'JUDGING' || v === 'QUEUED') return 'PENDING';
    if (v === 'AC' || v === 'ACCEPTED' || v === 'OK') return 'AC';
    if (v === 'CE' || v === 'CTE' || v.includes('COMPIL')) return 'CE';
    if (v === 'TLE' || v.includes('TIME')) return 'TLE';
    if (v === 'MLE' || v.includes('MEMORY')) return 'MLE';
    if (v === 'RE' || v === 'RTE' || v.includes('RUNTIME')) return 'RE';
    if (v === 'WA' || v.includes('WRONG')) return 'WA';
    return 'OTHER';
  }

  static isAccepted(result?: { success?: boolean | null; verdict?: string | null; score?: number | null } | null): boolean {
    if (!result) return false;
    if (result.success) return true;
    if (PedagogicalAgentService.normalizeVerdict(result.verdict) === 'AC') return true;
    return Number(result.score ?? 0) >= 100;
  }

  private static errorSeverityOf(v: NormalizedVerdict | null): number {
    switch (v) {
      case 'CE':
        return 0.9;
      case 'RE':
        return 0.85;
      case 'MLE':
        return 0.7;
      case 'TLE':
        return 0.6;
      case 'WA':
        return 0.5;
      case 'AC':
        return 0.2;
      default:
        return 0.5;
    }
  }

  private static truncate(s: string, max: number): string {
    const t = (s || '').trim();
    return t.length > max ? `${t.substring(0, max)}…` : t;
  }

  static levelNameOf(level: number): string {
    return level === 1 ? 'Mức 1: Giỏi / Tốt' : level === 2 ? 'Mức 2: Khá' : level === 3 ? 'Mức 3: Trung bình' : 'Mức 4: Yếu / Kém';
  }

  async computeEvidence(
    studentId: string,
    problem: { id: string; category?: string | null; subtopic?: string | null; lessonId?: string | null },
  ): Promise<EvidenceSnapshot> {
    const skillTag = problem.category || problem.subtopic || 'algorithmic_logic';

    const [totalAttempts, subs] = await Promise.all([
      this.prisma.contestSubmission.count({ where: { studentId, problemId: problem.id } }),
      this.prisma.contestSubmission.findMany({
        where: { studentId, problemId: problem.id },
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: {
          id: true,
          createdAt: true,
          status: true,
          durationSeconds: true,
          result: {
            select: {
              success: true,
              verdict: true,
              score: true,
              passedCases: true,
              totalCases: true,
              runtimeMs: true,
              detailedLogs: true,
            },
          },
        },
      }),
    ]);

    const history: SubmissionEvidenceItem[] = subs.map((s, idx) => {
      const verdict = s.result?.verdict || s.status || 'PENDING';
      return {
        id: s.id,
        attemptNumber: totalAttempts - idx,
        createdAt: s.createdAt.toISOString(),
        verdict,
        normalized: s.result ? PedagogicalAgentService.normalizeVerdict(verdict) : 'PENDING',
        score: Number(s.result?.score ?? 0),
        passedCases: s.result?.passedCases ?? 0,
        totalCases: s.result?.totalCases ?? 0,
        runtimeMs: s.result?.runtimeMs ?? 0,
        log: (s.result?.detailedLogs || '').trim(),
      };
    });

    const judged = history.filter((h) => h.normalized !== 'PENDING');

    let consecutiveFailures = 0;
    for (const s of subs) {
      if (!s.result) continue;
      if (PedagogicalAgentService.isAccepted(s.result)) break;
      consecutiveFailures++;
    }

    const acceptedCount = subs.filter((s) => PedagogicalAgentService.isAccepted(s.result)).length;

    const verdictDistribution: Record<string, number> = {};
    for (const h of judged) verdictDistribution[h.normalized] = (verdictDistribution[h.normalized] || 0) + 1;

    const last = judged[0] || null;
    const rawLog = (last?.log || '').trim();
    let cleanLog = rawLog;
    if (cleanLog.includes('=== AI_FEEDBACK ===')) {
      cleanLog = cleanLog.split('=== AI_FEEDBACK ===')[0].trim();
    } else if (cleanLog.includes('--- AI_FEEDBACK ---')) {
      cleanLog = cleanLog.split('--- AI_FEEDBACK ---')[0].trim();
    } else if (cleanLog.includes('AI_FEEDBACK')) {
      cleanLog = cleanLog.split(/[-=]+\s*AI_FEEDBACK\s*[-=]+/i)[0].trim();
    }
    if (cleanLog.startsWith('{') && cleanLog.includes('"overview"')) {
      cleanLog = '';
    }
    const errorExcerpt = cleanLog
      ? PedagogicalAgentService.truncate(cleanLog, 400)
      : last
      ? `Kết quả trình chấm: ${last.verdict} (${last.score}/100đ, ${last.passedCases}/${last.totalCases} test cases)`
      : 'Chưa có lần nộp nào';

    let recentScoreTrend: 'RISING' | 'STABLE' | 'FALLING' = 'STABLE';
    if (judged.length >= 4) {
      const recent = judged.slice(0, 3);
      const prev = judged.slice(3, 6);
      const avg = (arr: SubmissionEvidenceItem[]) => arr.reduce((a, b) => a + b.score, 0) / (arr.length || 1);
      const diff = avg(recent) - avg(prev);
      recentScoreTrend = diff >= 10 ? 'RISING' : diff <= -10 ? 'FALLING' : 'STABLE';
    }

    const existingMastery = await this.prisma.studentMasteryScore.findFirst({
      where: {
        studentId,
        OR: [
          { learningObjectiveId: skillTag },
          { loTitle: skillTag },
        ],
      },
      orderBy: { lastAssessedAt: 'desc' },
    });

    let mastery = existingMastery ? existingMastery.masteryPercent / 100.0 : BKT.pInit;
    let dktAssessedAt = existingMastery?.lastAssessedAt?.toISOString() || null;
    let observationsCount = existingMastery?.totalAttempts || 0;
    let correctObsCount = existingMastery?.correctAttempts || 0;

    const skillSubs = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        OR: [{ problemId: problem.id }, { problem: { category: skillTag } }, { problem: { subtopic: skillTag } }],
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: { createdAt: true, result: { select: { success: true, verdict: true, score: true } } },
    });
    const observations = skillSubs.filter((s) => !!s.result).reverse();

    if (!existingMastery && observations.length > 0) {
      let currentM = BKT.pInit;
      let cObs = 0;
      for (const obs of observations) {
        const correct = PedagogicalAgentService.isAccepted(obs.result);
        if (correct) cObs++;
        const pObs = correct
          ? (currentM * (1 - BKT.pSlip)) / (currentM * (1 - BKT.pSlip) + (1 - currentM) * BKT.pGuess || 1)
          : (currentM * BKT.pSlip) / (currentM * BKT.pSlip + (1 - currentM) * (1 - BKT.pGuess) || 1);
        currentM = pObs + (1 - pObs) * (correct ? BKT.pTransit : BKT.pForget);
        currentM = Math.max(0.05, Math.min(0.99, currentM));
      }
      mastery = currentM;
      observationsCount = observations.length;
      correctObsCount = cObs;
      dktAssessedAt = observations[observations.length - 1].createdAt.toISOString();
    }

    const masteryPercent = Math.round(mastery * 1000) / 10;

    const durations = subs.map((s) => s.durationSeconds || 0).filter((d) => d > 0);
    let avgTimePerAttemptSec = 120;
    if (durations.length) {
      avgTimePerAttemptSec = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
    } else if (subs.length >= 2) {
      const gaps: number[] = [];
      for (let i = 0; i < subs.length - 1; i++) {
        const g = (subs[i].createdAt.getTime() - subs[i + 1].createdAt.getTime()) / 1000;
        if (g > 0 && g <= 1800) gaps.push(g);
      }
      if (gaps.length) {
        gaps.sort((a, b) => a - b);
        avgTimePerAttemptSec = Math.round(gaps[Math.floor(gaps.length / 2)]);
      }
    }

    let watchedVideoPercent = 0.85;
    if (problem.lessonId) {
      const progress = await this.prisma.studentLessonProgress.findUnique({
        where: { studentId_lessonId: { studentId, lessonId: problem.lessonId } },
        select: { durationSeconds: true, maxPositionSeconds: true, isCompleted: true },
      });
      if (progress) {
        watchedVideoPercent = progress.isCompleted
          ? 1
          : progress.durationSeconds > 0
            ? Math.min(1, progress.maxPositionSeconds / progress.durationSeconds)
            : 0.85;
      }
    }

    const features = {
      watchedVideoPercent: Math.round(watchedVideoPercent * 100) / 100,
      consecutiveFailures,
      dktMasteryScore: Math.max(0.01, mastery),
      avgTimePerAttemptSec,
      errorSeverity: PedagogicalAgentService.errorSeverityOf(last?.normalized ?? null),
    };
    const lgbResult = this.lightgbm.predict(features, { silent: true });

    return {
      skillTag,
      totalAttempts,
      judgedAttempts: judged.length,
      acceptedCount,
      consecutiveFailures,
      lastScore: last ? last.score : 0,
      lastVerdict: last?.verdict || (totalAttempts > 0 ? 'PENDING' : 'CHƯA NỘP'),
      lastVerdictNormalized: last?.normalized ?? null,
      lastSubmissionId: history[0]?.id || null,
      lastSubmissionAt: history[0]?.createdAt || null,
      errorExcerpt,
      verdictDistribution,
      recentScoreTrend,
      history,
      dkt: {
        masteryPercent,
        priorPercent: BKT.pInit * 100,
        observations: observationsCount,
        correctObservations: correctObsCount,
        assessedAt: dktAssessedAt,
        method: existingMastery
          ? `Mô hình DKT/BKT đã lưu theo kỹ năng "${skillTag}" (${observationsCount} quan sát)`
          : `BKT replay ${observationsCount} quan sát kỹ năng "${skillTag}" (P0=41.6%, T=15%, S=10%, G=20%)`,
      },
      lgb: {
        dropoutRiskPercent: lgbResult.dropoutRisk,
        pSuccessPercent: lgbResult.pSuccess,
        interventionTier: lgbResult.interventionTier,
        features,
        treeDecisionPath: lgbResult.treeDecisionPath,
        computedAt: new Date().toISOString(),
        method: 'LightGBM ensemble (3 cây) — đặc trưng tính trực tiếp từ lịch sử nộp bài',
      },
    };
  }

  classify(evidence: EvidenceSnapshot): LevelPolicyDecision {
    return this.levelPolicy.classifyLearner({
      assessmentScore: evidence.lastScore,
      submissionVerdict: evidence.lastVerdict,
      consecutiveFailures: evidence.consecutiveFailures,
      dktMasteryPercent: Math.round(evidence.dkt.masteryPercent),
      lgbDropoutRisk: evidence.lgb.dropoutRiskPercent / 100,
      lgbPSuccess: evidence.lgb.pSuccessPercent / 100,
      recentScoreTrend: evidence.recentScoreTrend,
      totalHistoryAttempts: evidence.judgedAttempts,
    });
  }

  async getRemedialCandidates(skillTag: string, problemId: string): Promise<RemedialCandidate[]> {
    const out: RemedialCandidate[] = [];
    try {
      const canonicalSkill = matchCanonicalSkillTag(skillTag);
      const bank = await this.prisma.remedialProblemBank.findMany({
        where: {
          skillTag: canonicalSkill,
        },
        take: 5,
        select: { id: true, title: true, skillTag: true, description: true, difficulty: true },
      });
      for (const b of bank) {
        out.push({
          id: b.id,
          title: b.title,
          skillTag: canonicalSkill,
          description: PedagogicalAgentService.truncate(b.description || '', 200),
          difficulty: b.difficulty,
          source: 'REMEDIAL_BANK',
        });
      }
    } catch (err: any) {
      this.logger.warn(`getRemedialCandidates failed: ${err?.message}`);
    }
    return out;
  }

  private toView(row: any): AgentSessionView {
    let outcome: any = {};
    let evidenceSummary: any = null;
    try {
      outcome = row.outcomeJson ? JSON.parse(row.outcomeJson) : {};
    } catch {}
    try {
      evidenceSummary = row.evidenceJson ? JSON.parse(row.evidenceJson) : null;
    } catch {}

    const selectedAction: AgentSelectedAction = outcome.selectedAction || {
      actionName: 'deliver_hint',
      actionType: 'DECOMPOSITION',
      actionTitle: row.goal || 'Hành động sư phạm tiếp theo',
      rationale: row.rationale || '',
      learningGoal: row.goal || '',
      rootCauseDiagnosis: row.diagnosis || '',
      errorPattern: '',
      confidence: row.confidence ?? 0.85,
      contentPayload: {},
    };

    return {
      id: row.id,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      llmModel: row.llmModel,
      latencyMs: outcome.latencyMs || 0,
      submissionsAnalyzed: outcome.submissionsAnalyzed || 0,
      lastSubmissionId: outcome.lastSubmissionId || null,
      level: row.level,
      actionType: selectedAction.actionType || 'DECOMPOSITION',
      actionTitle: selectedAction.actionTitle || 'Hành động sư phạm tiếp theo',
      decisionId: row.id,
      selectedAction,
      evidenceSummary,
    };
  }

  async getLatestSession(studentId: string, problemId: string): Promise<AgentSessionView | null> {
    const row = await this.prisma.pedagogicalDecision.findFirst({
      where: { studentId, problemId, decidedBy: 'GEMINI_LLM' },
      orderBy: { createdAt: 'desc' },
    });
    return row ? this.toView(row) : null;
  }

  async listSessions(studentId: string, problemId: string, take = 20): Promise<{ total: number; sessions: AgentSessionView[] }> {
    const [total, rows] = await Promise.all([
      this.prisma.pedagogicalDecision.count({ where: { studentId, problemId, decidedBy: 'GEMINI_LLM' } }),
      this.prisma.pedagogicalDecision.findMany({
        where: { studentId, problemId, decidedBy: 'GEMINI_LLM' },
        orderBy: { createdAt: 'desc' },
        take: Math.min(50, Math.max(1, take)),
      }),
    ]);
    return { total, sessions: rows.map((r) => this.toView(r)) };
  }

  async generateNextAction(studentId: string, problemId: string, opts: { editorCode?: string; language?: string } = {}) {
    const key = `${studentId}:${problemId}`;
    const existing = this.inFlight.get(key);
    if (existing) return existing;

    const job = this.runGenerateNextAction(studentId, problemId, opts).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, job);
    return job;
  }

  private async runGenerateNextAction(
    studentId: string,
    problemId: string,
    opts: { editorCode?: string; language?: string },
  ): Promise<AgentSessionView> {
    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      select: { id: true, title: true, description: true, category: true, subtopic: true, lessonId: true },
    });
    if (!problem) throw new BadRequestException('Không tìm thấy bài tập được chỉ định.');

    const evidence = await this.computeEvidence(studentId, problem);
    const classification = this.classify(evidence);
    const level = classification.level;

    const [candidates, latestCodeSub, previousDecisions] = await Promise.all([
      this.getRemedialCandidates(evidence.skillTag, problemId),
      this.prisma.contestSubmission.findFirst({
        where: { studentId, problemId },
        orderBy: { createdAt: 'desc' },
        select: { code: true, language: true },
      }),
      this.prisma.pedagogicalDecision.findMany({
        where: { studentId, problemId, decidedBy: 'GEMINI_LLM' },
        orderBy: { createdAt: 'desc' },
        take: 2,
        select: { actionsJson: true, rationale: true, goal: true, createdAt: true },
      }),
    ]);

    const editorCode = (opts.editorCode || '').trim();
    const codeSource = editorCode ? 'EDITOR HIỆN TẠI' : 'LẦN NỘP GẦN NHẤT';
    const rawCode = editorCode || latestCodeSub?.code || '';
    const codeLines = rawCode.split('\n');
    const code = codeLines.length > 80 ? `${codeLines.slice(0, 80).join('\n')}\n// ... [lược ${codeLines.length - 80} dòng]` : rawCode;
    const language = opts.language || latestCodeSub?.language || 'cpp';

    const filtered = evidence.history.filter((h) => h.normalized !== 'PENDING').slice(0, 8);
    const seenLogs = new Map<string, number>();
    const historyLines = filtered
      .map((h) => {
        const logKey = h.log.substring(0, 160);
        let logText = h.log ? `"${PedagogicalAgentService.truncate(h.log.replace(/\s+/g, ' '), 220)}"` : '(không có log)';
        if (h.log && seenLogs.has(logKey)) logText = `(log giống lần #${seenLogs.get(logKey)})`;
        else if (h.log) seenLogs.set(logKey, h.attemptNumber);
        return `#${h.attemptNumber} ${h.normalized} (${h.verdict}) | ${h.score}đ | test ${h.passedCases}/${h.totalCases} | ${new Date(h.createdAt).toLocaleString('vi-VN')} | log: ${logText}`;
      })
      .join('\n');

    const prevLines = previousDecisions.length
      ? previousDecisions
          .map((p) => {
            let actType = 'CAN_THIEP';
            try {
              const parsed = JSON.parse(p.actionsJson || '[]');
              actType = parsed[0]?.actionType || parsed[0]?.actionName || actType;
            } catch {}
            const after = evidence.history.filter((h) => new Date(h.createdAt) > p.createdAt && h.normalized !== 'PENDING');
            const improved = after.some((h) => h.normalized === 'AC');
            return `- ${p.createdAt.toLocaleString('vi-VN')}: ${actType} "${p.goal || p.rationale || ''}" → sau đó nộp ${after.length} lần${after.length ? `, ${improved ? 'ĐÃ có AC' : 'vẫn chưa AC (' + after.map((a) => a.normalized).join(',') + ')'}` : ''}`;
          })
          .join('\n')
      : '- Chưa có phiên can thiệp nào.';

    const candidateLines = candidates.length
      ? candidates.map((c) => `- id=${c.id} | ${c.title} | kỹ năng: ${c.skillTag}${c.difficulty ? ` | độ khó: ${c.difficulty}` : ''}`).join('\n')
      : '- (Không có bài bổ trợ khả dụng → recommendRemedialId để rỗng)';

    const distText = Object.entries(evidence.verdictDistribution).map(([k, v]) => `${k}: ${v}`).join(', ') || 'chưa có';

    const systemInstruction = `Bạn là "CodeAdapt Pedagogical Agent" — chuyên gia sư phạm lập trình.
Nhiệm vụ: dựa trên BẰNG CHỨNG đã được backend lọc (lịch sử nộp bài, log trình chấm, mã nguồn, DKT, LightGBM, mức năng lực), chọn ĐÚNG 01 hành động sư phạm tối ưu tiếp theo và soạn nội dung cụ thể cho người học.

QUY TẮC BẮT BUỘC:
1. Bám sát lỗi THỰC TẾ: trích dẫn thông điệp lỗi/dòng code cụ thể, không viết chung chung kiểu "kiểm tra biên", "dùng long long" nếu bằng chứng không cho thấy điều đó.
2. KHÔNG đưa lời giải hoàn chỉnh. codeSkeleton (nếu có) chỉ là khung với các chỗ /* TODO */, không chứa logic giải.
3. Phù hợp mức năng lực: Mức 1 → câu hỏi Socratic/thử thách tối ưu; Mức 2 → chiến lược + mã giả; Mức 3 → khung code/giàn giáo; Mức 4 → chia nhỏ từng bước + lý thuyết tiên quyết. Lỗi biên dịch/cú pháp lặp lại → ưu tiên ERROR_FIX_GUIDE.
4. Nếu can thiệp trước KHÔNG hiệu quả, phải đổi chiến lược khác. Chỉ chọn TEACHER_ESCALATION khi lỗi kéo dài, rủi ro LightGBM rất cao và các can thiệp trước đã thất bại.
5. steps: 3–5 bước hành động cụ thể, có thể làm ngay. hints: 2–4 gợi ý ngắn. Trường không liên quan tới actionType để chuỗi rỗng/mảng rỗng.
6. recommendRemedialId chỉ được chọn từ danh sách id cung cấp, hoặc rỗng.
7. Toàn bộ nội dung bằng tiếng Việt, ngắn gọn, giọng khích lệ. confidence ∈ [0,1] phản ánh mức chắc chắn của chẩn đoán.`;

    const prompt = `## BÀI TẬP
- Tiêu đề: ${problem.title}
- Kỹ năng: ${evidence.skillTag}
- Ngôn ngữ: ${language}
- Mô tả: ${PedagogicalAgentService.truncate((problem.description || '').replace(/\s+/g, ' '), 500)}

## CHỈ SỐ ĐO LƯỜNG (tính từ TOÀN BỘ lịch sử)
- Tổng số lần nộp: ${evidence.totalAttempts} (AC: ${evidence.acceptedCount})
- Lỗi liên tiếp hiện tại: ${evidence.consecutiveFailures}
- Phân bố kết quả: ${distText}
- Xu hướng điểm: ${evidence.recentScoreTrend}
- DKT mastery kỹ năng: ${evidence.dkt.masteryPercent}% (${evidence.dkt.observations} quan sát, ${evidence.dkt.correctObservations} đúng)
- LightGBM: rủi ro bỏ học ${evidence.lgb.dropoutRiskPercent}%, P(AC lần tới) ${evidence.lgb.pSuccessPercent}%, tầng can thiệp ${evidence.lgb.interventionTier}
- Chính sách: ${PedagogicalAgentService.levelNameOf(level)} (${classification.levelLabel}), tín hiệu ${classification.signalProfile}
- Mục tiêu sư phạm của chính sách: ${classification.pedagogicalGoal}

## LỊCH SỬ NỘP ĐÃ LỌC (mới nhất trước, tối đa 8)
${historyLines || '(chưa có lần nộp)'}

## MÃ NGUỒN (${codeSource})
\`\`\`${language}
${code || '// chưa có code'}
\`\`\`

## CAN THIỆP TRƯỚC ĐÓ
${prevLines}

## BÀI BỔ TRỢ KHẢ DỤNG
${candidateLines}

Hãy trả về JSON theo schema.`;

    const startedAt = Date.now();
    const { json, model } = await this.gemini.generateJson<any>(prompt, {
      systemInstruction,
      responseSchema: NEXT_ACTION_RESPONSE_SCHEMA,
      thinkingLevel: 'low',
      temperature: 0.4,
      maxOutputTokens: 3072,
      callerContext: 'PedagogicalAgent:NextAction',
    });
    const latencyMs = Date.now() - startedAt;

    const selectedAction = this.sanitizeAction(json, candidates);

    const evidenceSummary = {
      totalAttempts: evidence.totalAttempts,
      acceptedCount: evidence.acceptedCount,
      consecutiveFailures: evidence.consecutiveFailures,
      verdictDistribution: evidence.verdictDistribution,
      lastVerdict: evidence.lastVerdict,
      lastScore: evidence.lastScore,
      dktMasteryPercent: evidence.dkt.masteryPercent,
      lgbDropoutRiskPercent: evidence.lgb.dropoutRiskPercent,
      lgbPSuccessPercent: evidence.lgb.pSuccessPercent,
      level,
      levelLabel: classification.levelLabel,
      signalProfile: classification.signalProfile,
      codeSource,
    };

    const outcomeData = {
      selectedAction,
      latencyMs,
      submissionsAnalyzed: filtered.length,
      lastSubmissionId: evidence.lastSubmissionId,
    };

    const decision = await this.prisma.pedagogicalDecision.create({
      data: {
        studentId,
        problemId,
        skillTag: evidence.skillTag,
        level,
        signalProfile: classification.signalProfile,
        evidenceJson: JSON.stringify(evidenceSummary),
        diagnosis: selectedAction.rootCauseDiagnosis,
        confidence: selectedAction.confidence,
        allowedActionsJson: JSON.stringify(classification.allowedActionTypes),
        actionsJson: JSON.stringify([
          { actionName: selectedAction.actionName, actionType: selectedAction.actionType, actionTitle: selectedAction.actionTitle, timestamp: new Date().toISOString() },
        ]),
        rationale: selectedAction.rationale,
        goal: selectedAction.learningGoal,
        decidedBy: 'GEMINI_LLM',
        llmModel: model,
        status: 'ACTIVE',
        policyVersion: 'v2.0-llm',
        correlationId: `llm-next-${Date.now()}`,
        outcomeJson: JSON.stringify(outcomeData),
      },
    });

    this.logger.log(
      `[NextAction] student=${studentId} problem=${problemId} → ${selectedAction.actionType} via ${model} in ${latencyMs}ms`,
    );

    return this.toView(decision);
  }

  private sanitizeAction(raw: any, candidates: RemedialCandidate[]): AgentSelectedAction {
    const str = (v: any, max = 2000) => (typeof v === 'string' ? PedagogicalAgentService.truncate(v, max) : '');
    const strArr = (v: any, maxItems = 6) =>
      Array.isArray(v) ? v.map((x) => str(x, 600)).filter(Boolean).slice(0, maxItems) : [];

    const actionType = (ACTION_TYPES as readonly string[]).includes(raw?.actionType) ? raw.actionType : 'DECOMPOSITION';
    const hintLevel = (HINT_LEVELS as readonly string[]).includes(raw?.hintLevel) ? raw.hintLevel : 'M4_STEP_BY_STEP';
    const steps = Array.isArray(raw?.steps)
      ? raw.steps
          .map((s: any, i: number) => ({
            step: Number.isFinite(Number(s?.step)) ? Number(s.step) : i + 1,
            title: str(s?.title, 200),
            instruction: str(s?.instruction, 800),
          }))
          .filter((s: any) => s.title || s.instruction)
          .slice(0, 6)
      : [];

    const remedialId = str(raw?.recommendRemedialId, 64);
    const candidateRemedial = remedialId ? candidates.find((c) => c.id === remedialId) || null : null;

    let confidence = Number(raw?.confidence);
    if (!Number.isFinite(confidence)) confidence = 0.7;
    if (confidence > 1) confidence = confidence / 100;
    confidence = Math.max(0, Math.min(1, confidence));

    return {
      actionName: ACTION_NAME_BY_TYPE[actionType] || 'deliver_hint',
      actionType,
      actionTitle: str(raw?.actionTitle, 250) || 'Hành động sư phạm tiếp theo',
      rationale: str(raw?.rationale, 1200),
      learningGoal: str(raw?.learningGoal, 600),
      rootCauseDiagnosis: str(raw?.rootCauseDiagnosis, 1200),
      errorPattern: str(raw?.errorPattern, 300),
      encouragement: str(raw?.encouragement, 400),
      confidence: Math.round(confidence * 100) / 100,
      currentHintLevel: hintLevel,
      contentPayload: {
        hints: strArr(raw?.hints),
        socraticQuestions: strArr(raw?.socraticQuestions, 5),
        pseudocode: str(raw?.pseudocode, 3000),
        codeSkeleton: str(raw?.codeSkeleton, 4000),
        subProblemDecomposition: steps,
        theoryRemedial: str(raw?.theoryRemedial, 1200),
        candidateRemedial,
      },
    };
  }

  async getAdaptiveLesson(studentId: string, problemId: string): Promise<AdaptiveLessonData> {
    const existing = await this.prisma.pedagogicalDecision.findFirst({
      where: { studentId, problemId, decidedBy: 'GEMINI_LESSON' },
      orderBy: { createdAt: 'desc' },
    });

    if (existing?.outcomeJson) {
      try {
        const parsed = JSON.parse(existing.outcomeJson);
        if (
          parsed?.coreTheory &&
          parsed?.illustrationComparison &&
          parsed?.submissionErrorAnalysis &&
          parsed?.practiceAndConsolidation
        ) {
          return parsed;
        }
      } catch {}
    }

    return this.generateAdaptiveLesson(studentId, problemId);
  }

  async generateAdaptiveLesson(
    studentId: string,
    problemId: string,
    opts: { editorCode?: string; language?: string } = {},
  ): Promise<AdaptiveLessonData> {
    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      select: { id: true, title: true, description: true, category: true, subtopic: true },
    });
    if (!problem) throw new BadRequestException('Không tìm thấy bài tập được chỉ định.');

    const evidence = await this.computeEvidence(studentId, problem);
    const classification = this.classify(evidence);
    const level = classification.level;
    const levelName = PedagogicalAgentService.levelNameOf(level);

    const latestCodeSub = await this.prisma.contestSubmission.findFirst({
      where: { studentId, problemId },
      orderBy: { createdAt: 'desc' },
      select: {
        code: true,
        language: true,
        result: {
          select: { verdict: true, detailedLogs: true },
        },
      },
    });

    const editorCode = (opts.editorCode || '').trim();
    const rawCode = editorCode || latestCodeSub?.code || '';
    const code = rawCode.length > 3000 ? `${rawCode.substring(0, 3000)}\n// ... [mã nguồn đã rút gọn]` : rawCode;
    const language = opts.language || latestCodeSub?.language || 'cpp';
    const lastVerdict = evidence.lastVerdict || latestCodeSub?.result?.verdict || 'FAIL';
    const errorLog =
      evidence.errorExcerpt ||
      latestCodeSub?.result?.detailedLogs ||
      '(Không có log compiler chi tiết, có thể là Wrong Answer hoặc Runtime Error)';

    const systemInstruction = `Bạn là "Chuyên gia Thiết kế Bài học Thu nhỏ Sư phạm Cá nhân hóa" (CodeAdapt Micro-Lesson Pedagogical Designer).
Nhiệm vụ cốt lõi:
VỎ BỌC là các khái niệm, nguyên tắc, cú pháp chuẩn của bài học (nhắc lại lý thuyết), nhưng LÕI PHẢI XOAY QUANH VÀ XOÁY SÂU VÀO kết quả bài làm thực tế của học sinh (${evidence.consecutiveFailures}/${evidence.totalAttempts} lần nộp, kết quả ${lastVerdict}, lỗi compiler/test case, đoạn mã đã nộp)!

Hãy tạo đối tượng JSON theo đúng cấu trúc 4 trụ cột sư phạm:

1. coreTheory (1. Lý thuyết cốt lõi - Hiểu kiến thức):
   - title: Tiêu đề lý thuyết trọng tâm ngắn gọn.
   - learningObjectives: 3 mục tiêu học tập (sau bài này cần hiểu được gì).
   - generalConcept: Khái niệm & nguyên tắc chung cơ bản.
   - syntaxRules: Danh sách 2-4 quy tắc cú pháp quan trọng.
   - leadInToStudentError: Đoạn văn dẫn dắt sư phạm từ quy tắc chung đi thẳng vào lỗi mà người học đã gặp phải qua ${evidence.consecutiveFailures} lần nộp gần nhất.
   - standardCodeExample:
     * generalCode: Ví dụ code chuẩn mực chung.
     * studentContextCode: Ví dụ code chuẩn áp dụng chính xác vào đề bài toán "${problem.title}".
     * lineByLineExplanation: Mảng giải thích chi tiết từng thành phần (component: tên thành phần/lệnh, explanation: ý nghĩa và vai trò).
   - commonPitfalls: Danh sách 2-3 lỗi thường gặp và lưu ý cần ghi nhớ.
   - conceptCheckQuestion: 1 câu hỏi ngắn kiểm tra mức độ hiểu bài (question, options [4], correctIndex [0-3], explanation, hint).

2. illustrationComparison (2. Ví dụ minh họa và đối chiếu - Phân tích kiến thức):
   - correctExample: { code: string, explanation: string } (Một ví dụ đúng hoàn chỉnh).
   - intentionalWrongExample: { code: string, explanation: string, whyItFails: string } (Một ví dụ sai CÓ CHỦ ĐÍCH tương đồng với cách học sinh đã viết sai).
   - sideBySideComparison: Mảng 2-3 tiêu chí so sánh đối chiếu giữa 2 cách viết (aspect, correctApproach, incorrectApproach).
   - outputOrCompilerPrediction: { expectedCompilerOrRuntimeResult: string, whyBad: string } (Dự đoán chính xác kết quả biên dịch hoặc đầu ra khi chạy cách sai).
   - ruleDiscoveryQuestion: 1 câu hỏi yêu cầu người học tự rút ra quy tắc (question, options [4], correctIndex [0-3], takeawayRule: quy tắc cốt lõi rút ra, explanation).

3. submissionErrorAnalysis (3. Phân tích lỗi bài nộp - Cá nhân hóa):
   - submissionStatus: { lastVerdict: "${lastVerdict}", consecutiveFailures: ${evidence.consecutiveFailures}, totalAttempts: ${evidence.totalAttempts}, actualErrorLog: "${PedagogicalAgentService.truncate(errorLog.replace(/"/g, "'"), 400)}" }.
   - buggyCodeAnalysis: { faultySnippet: "trích đoạn code gây lỗi của học sinh", locationHint: "vị trí phát sinh lỗi", rootCause: "nguyên nhân gốc rễ kỹ thuật" }.
   - theoryConnection: Đối chiếu trực tiếp với kiến thức liên quan ở mục 1 (chỉ rõ vì sao vi phạm nguyên tắc ở mục 1).
   - multiLevelHints: 3 cấp độ gợi ý sửa lỗi không đưa đáp án ngay (level 1: gợi mở tư duy; level 2: vị trí và thuật toán; level 3: hướng dẫn sửa cụ thể).
   - interactiveSandbox: { initialCode: "đoạn code của học sinh cần sửa", testCases: [{ input, expectedOutput }, { input, expectedOutput }], fixedCodeSkeleton: "khung code sau khi sửa đúng giàn giáo" }.
   - postFixExplanation: { whyItWasWrong: "giải thích vì sao trước khi sửa lại sai", whatToRemember: "điều cần ghi nhớ sâu sắc" }.

4. practiceAndConsolidation (4. Luyện tập và củng cố - Vận dụng kiến thức):
   - exercises: Mảng 3 bài tập vận dụng đa dạng:
     * Bài 1: type="BASIC_APPLICATION", typeLabel="Bài tập cơ bản áp dụng trực tiếp", title, description, codeSnippet, options [4], correctIndex, explanation, hint.
     * Bài 2: type="VARIATION_SITUATION", typeLabel="Bài tập tương tự biến thể tình huống", title, description, codeSnippet, options [4], correctIndex, explanation, hint.
     * Bài 3: type="DEBUG_FIND_FIX", typeLabel="Bài tập tìm và sửa lỗi", title, description, codeSnippet, options [4], correctIndex, explanation, hint.
   - skillSummary: { acquiredSkills: ["kỹ năng 1", "kỹ năng 2"], topicsToReview: ["nội dung cần ôn lại"] }.

Tất cả nội dung phải bằng tiếng Việt, chuẩn mực sư phạm, khích lệ học sinh, giải thích tường minh, khoa học.`;

    const prompt = `## BÀI TẬP: "${problem.title}"
- Kỹ năng mục tiêu: ${evidence.skillTag}
- Mô tả bài toán: ${PedagogicalAgentService.truncate((problem.description || '').replace(/\s+/g, ' '), 500)}

## THỐNG KÊ LỖI VÀ LỊCH SỬ NỘP BÀI CỦA HỌC SINH
- Chuỗi sai liên tiếp: ${evidence.consecutiveFailures} / ${evidence.totalAttempts} lần nộp
- Kết quả nộp gần nhất: ${lastVerdict} (Điểm: ${evidence.lastScore}/100)
- Trích đoạn lỗi từ trình chấm:
${errorLog}

## MÃ NGUỒN CỦA HỌC SINH (${language})
\`\`\`${language}
${code || '// Chưa có mã nguồn nộp'}
\`\`\`

Hãy thiết kế bài học thu nhỏ 4 trụ cột tương tác theo đúng schema JSON chuẩn xác.`;

    const startedAt = Date.now();
    let lessonResult: any;
    let usedModel = 'gemini-3-flash-preview';

    try {
      const { json, model } = await this.gemini.generateJson<any>(prompt, {
        systemInstruction,
        responseSchema: ADAPTIVE_LESSON_RESPONSE_SCHEMA,
        thinkingLevel: 'low',
        temperature: 0.35,
        maxOutputTokens: 5000,
        callerContext: 'PedagogicalAgent:AdaptiveLesson',
      });
      lessonResult = json;
      usedModel = model;
    } catch (err: any) {
      this.logger.warn(`Gemini generation for AdaptiveLesson failed, using smart rule-based fallback: ${err?.message}`);
      lessonResult = this.buildFallbackLesson(problem, evidence, code, language);
    }

    const fallback = this.buildFallbackLesson(problem, evidence, code, language);
    const latencyMs = Date.now() - startedAt;

    const coreTheory = lessonResult?.coreTheory || fallback.coreTheory;
    const illustrationComparison = lessonResult?.illustrationComparison || fallback.illustrationComparison;
    const submissionErrorAnalysis = lessonResult?.submissionErrorAnalysis || fallback.submissionErrorAnalysis;
    const practiceAndConsolidation = lessonResult?.practiceAndConsolidation || fallback.practiceAndConsolidation;

    const lessonData: AdaptiveLessonData = {
      lessonId: `lesson-${Date.now()}`,
      problemId,
      problemTitle: problem.title,
      skillTag: evidence.skillTag,
      level,
      levelName,
      llmModel: usedModel,
      latencyMs,
      generatedAt: new Date().toISOString(),
      totalAttempts: evidence.totalAttempts,
      consecutiveFailures: evidence.consecutiveFailures,
      lastVerdict,

      coreTheory,
      illustrationComparison,
      submissionErrorAnalysis,
      practiceAndConsolidation,

      theorySummary: {
        title: coreTheory.title,
        concept: coreTheory.generalConcept,
        keyPoints: coreTheory.syntaxRules,
        commonMistake: coreTheory.commonPitfalls?.[0] || 'Lỗi logic hoặc biên dữ liệu.',
      },
      studentCodeAnalysis: {
        faultyExcerpt: submissionErrorAnalysis.buggyCodeAnalysis.faultySnippet,
        lineOrBlockDescription: submissionErrorAnalysis.buggyCodeAnalysis.locationHint,
        verdictObserved: lastVerdict,
        whyItFailedBasedOnTheory: submissionErrorAnalysis.theoryConnection,
        counterExample: {
          inputSample: submissionErrorAnalysis.interactiveSandbox.testCases?.[0]?.input || 'Ca kiểm thử mẫu',
          studentOutput: 'Kết quả sai lệch hoặc lỗi biên dịch',
          expectedOutput: submissionErrorAnalysis.interactiveSandbox.testCases?.[0]?.expectedOutput || 'Kết quả đúng',
          explanation: submissionErrorAnalysis.buggyCodeAnalysis.rootCause,
        },
      },
      interactiveQuestions: (practiceAndConsolidation.exercises || []).map((ex: any) => ({
        id: ex.id,
        prompt: ex.title ? `${ex.title}: ${ex.description}` : ex.description,
        codeSnippet: ex.codeSnippet,
        options: ex.options,
        correctIndex: ex.correctIndex,
        explanation: ex.explanation,
        hint: ex.hint,
      })),
      fixGuidance: {
        actionPlanSteps: (submissionErrorAnalysis.multiLevelHints || []).map((h: any) => `${h.title}: ${h.hint}`),
        fixedCodeSkeleton: submissionErrorAnalysis.interactiveSandbox.fixedCodeSkeleton,
        keyTakeaway: submissionErrorAnalysis.postFixExplanation.whatToRemember,
      },
    };

    try {
      await this.prisma.pedagogicalDecision.create({
        data: {
          studentId,
          problemId,
          skillTag: evidence.skillTag,
          level,
          signalProfile: classification.signalProfile,
          evidenceJson: JSON.stringify({
            totalAttempts: evidence.totalAttempts,
            consecutiveFailures: evidence.consecutiveFailures,
            lastVerdict,
          }),
          diagnosis: lessonData.coreTheory.title,
          confidence: 0.9,
          allowedActionsJson: JSON.stringify(['ADAPTIVE_LESSON']),
          actionsJson: JSON.stringify([{ actionType: 'ADAPTIVE_LESSON', timestamp: lessonData.generatedAt }]),
          rationale: lessonData.submissionErrorAnalysis.theoryConnection,
          goal: lessonData.coreTheory.title,
          decidedBy: 'GEMINI_LESSON',
          llmModel: usedModel,
          status: 'ACTIVE',
          policyVersion: 'v2.0-lesson',
          correlationId: lessonData.lessonId,
          outcomeJson: JSON.stringify(lessonData),
        },
      });
    } catch (saveErr: any) {
      this.logger.warn(`Could not persist AdaptiveLesson decision: ${saveErr?.message}`);
    }

    return lessonData;
  }

  private buildFallbackLesson(problem: any, evidence: any, code: string, language: string): any {
    const lastVerdict = evidence?.lastVerdict || 'WA';
    const sampleCodeSnippet = code ? code.substring(0, 180) : '// Chưa có mã nguồn nộp';

    return {
      coreTheory: {
        title: `Lý thuyết nền tảng & Khắc phục lỗi: ${problem.title}`,
        learningObjectives: [
          'Hiểu rõ cấu trúc chương trình chuẩn và kiểu dữ liệu phù hợp với bài toán.',
          'Nắm vững quy tắc kiểm tra điều kiện biên và giới hạn đầu vào của đề bài.',
          'Rút ra kinh nghiệm khắc phục lỗi từ các lần nộp không thành công trước đó.',
        ],
        generalConcept: `Bài toán thuộc chủ đề ${evidence.skillTag}. Khi giải, cần đảm bảo tính đúng đắn của giải thuật, xử lý triệt để các ca biên và bảo toàn phạm vi dữ liệu tính toán.`,
        syntaxRules: [
          'Khai báo đầy đủ thư viện chuẩn và không gian tên phù hợp với ngôn ngữ.',
          'Sử dụng kiểu dữ liệu có phạm vi đủ lớn (ví dụ: long long trong C++ khi giá trị có thể vượt quá 2 × 10^9).',
          'Quản lý chỉ số mảng chính xác để tránh truy cập ngoài bộ nhớ cho phép (Runtime Error).',
        ],
        leadInToStudentError: `Dựa trên kết quả ${evidence.consecutiveFailures} lần nộp bài liên tiếp vừa qua (${lastVerdict}), hệ thống nhận thấy bạn đang gặp vướng mắc tại phần xử lý dữ liệu và cấu trúc giải thuật của bài toán này. Hãy cùng đối chiếu với các nguyên tắc chuẩn dưới đây để tìm ra điểm nghẽn.`,
        standardCodeExample: {
          generalCode: `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Đọc dữ liệu đầu vào chuẩn\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    \n    // Khai báo biến với kiểu dữ liệu an toàn\n    long long n;\n    if (cin >> n) {\n        // Xử lý và in kết quả\n        cout << n << "\\n";\n    }\n    return 0;\n}`,
          studentContextCode: `// Ví dụ chuẩn áp dụng cho bài "${problem.title}":\n#include <iostream>\nusing namespace std;\n\nint main() {\n    // Nhập và xử lý ca biên an toàn cho ${evidence.skillTag}\n    long long ans = 0;\n    // ... thực hiện tính toán cốt lõi\n    cout << ans << "\\n";\n    return 0;\n}`,
          lineByLineExplanation: [
            { component: 'ios_base::sync_with_stdio(false)', explanation: 'Tối ưu tốc độ nhập xuất dữ liệu để tránh Time Limit Exceeded (TLE).' },
            { component: 'long long', explanation: 'Tránh lỗi tràn số nguyên khi dữ liệu đầu vào hoặc kết quả vượt quá 2^31 - 1.' },
            { component: 'return 0', explanation: 'Báo hiệu hệ điều hành rằng chương trình kết thúc thành công.' },
          ],
        },
        commonPitfalls: [
          'Dùng kiểu dữ liệu int (32-bit) dẫn đến tràn số khi giá trị tích lũy vượt quá 2 × 10^9.',
          'Quên kiểm tra ca biên đặc biệt như N = 0, N = 1 hoặc giá trị rỗng.',
          'Vòng lặp không có điều kiện dừng rõ ràng hoặc cập nhật sai biến đếm gây TLE.',
        ],
        conceptCheckQuestion: {
          question: 'Khi một bài toán có kết quả tính toán có thể đạt tới 10^12, ta nên sử dụng kiểu dữ liệu số nguyên nào trong C++?',
          options: ['int', 'long long', 'short', 'float'],
          correctIndex: 1,
          explanation: 'Chính xác! Kiểu int chỉ lưu được khoảng ±2 × 10^9, do đó để lưu số tới 10^12 bắt buộc phải sử dụng kiểu 64-bit như long long.',
          hint: 'Hãy xem lại giới hạn tối đa mà kiểu số nguyên 32-bit có thể biểu diễn.',
        },
      },

      illustrationComparison: {
        correctExample: {
          code: `// CÁCH VIẾT CHUẨN XÁC:\nlong long sum = 0;\nfor (int i = 0; i < n; i++) {\n    long long x;\n    cin >> x;\n    sum += x; // Không bị tràn số\n}\ncout << sum << "\\n";`,
          explanation: 'Biến sum được khai báo là long long ngay từ đầu, đảm bảo tích lũy không bị tràn số âm.',
        },
        intentionalWrongExample: {
          code: `// CÁCH VIẾT CÓ LỖI (Tương tự lỗi bài làm):\nint sum = 0;\nfor (int i = 0; i < n; i++) {\n    int x;\n    cin >> x;\n    sum += x; // Lỗi tràn số khi n lớn!\n}\ncout << sum << "\\n";`,
          explanation: 'Sử dụng int cho biến tích lũy sum dẫn đến kết quả sai lệch hoặc số âm khi tổng vượt quá 2 × 10^9.',
          whyItFails: 'Giá trị tổng vượt quá ngưỡng tối đa của int 32-bit, dẫn đến hiện tượng Integer Overflow và kết quả chấm là Wrong Answer (WA).',
        },
        sideBySideComparison: [
          {
            aspect: 'Kiểu dữ liệu biến tích lũy',
            correctApproach: 'Sử dụng long long (64-bit, tối đa ~9 × 10^18)',
            incorrectApproach: 'Dùng int thông thường (32-bit, tối đa ~2 × 10^9)',
          },
          {
            aspect: 'Xử lý các ca biên',
            correctApproach: 'Kiểm tra tường minh trường hợp n = 0 hoặc n = 1',
            incorrectApproach: 'Bỏ qua ca biên dẫn đến truy cập ngoài mảng hoặc lặp vô hạn',
          },
        ],
        outputOrCompilerPrediction: {
          expectedCompilerOrRuntimeResult: 'Wrong Answer (WA) trên các test case có dữ liệu lớn.',
          whyBad: 'Chương trình vẫn chạy và in ra một số nguyên nhưng là giá trị âm hoặc sai lệch hoàn toàn so với đáp án mẫu.',
        },
        ruleDiscoveryQuestion: {
          question: 'Từ việc đối chiếu hai cách viết trên, bạn rút ra quy tắc quan trọng nào khi giải bài toán lập trình thi đấu?',
          options: [
            'Luôn tính toán trước giới hạn tối đa của biến kết quả để chọn kiểu dữ liệu phù hợp trước khi viết code',
            'Cứ dùng kiểu float cho mọi bài toán để không bao giờ sợ tràn',
            'Chỉ cần code chạy đúng với ví dụ mẫu trong đề là đủ',
            'Không cần quan tâm đến kích thước dữ liệu',
          ],
          correctIndex: 0,
          takeawayRule: 'Luôn xác định khoảng giá trị tối đa của kết quả tính toán để lựa chọn kiểu dữ liệu chuẩn xác.',
          explanation: 'Chính xác! Đánh giá cận trên của dữ liệu là bước bắt buộc trước khi bắt tay vào hiện thực hóa code.',
        },
      },

      submissionErrorAnalysis: {
        submissionStatus: {
          lastVerdict,
          consecutiveFailures: evidence?.consecutiveFailures || 1,
          totalAttempts: evidence?.totalAttempts || 1,
          actualErrorLog: evidence?.errorExcerpt || 'Chương trình chưa vượt qua toàn bộ các ca kiểm thử ẩn.',
        },
        buggyCodeAnalysis: {
          faultySnippet: sampleCodeSnippet,
          locationHint: 'Khối xử lý logic và tính toán đầu ra',
          rootCause: `Chương trình nhận kết quả ${lastVerdict} do logic xử lý hoặc phạm vi kiểu dữ liệu chưa đáp ứng trọn vẹn yêu cầu của bài toán.`,
        },
        theoryConnection: 'Đoạn code trên vi phạm nguyên tắc an toàn dữ liệu và điều kiện kiểm thử biên đã được nêu tại Mục 1.',
        multiLevelHints: [
          {
            level: 1,
            title: 'Cấp độ 1: Gợi mở tư duy',
            hint: 'Hãy kiểm tra xem kết quả của phép toán có thể vượt quá phạm vi lưu trữ của kiểu dữ liệu bạn đang dùng hay không.',
          },
          {
            level: 2,
            title: 'Cấp độ 2: Khoanh vùng vị trí & thuật toán',
            hint: 'Tập trung vào phần vòng lặp và các biến cộng dồn hoặc biến lưu kết quả cuối cùng trước khi in.',
          },
          {
            level: 3,
            title: 'Cấp độ 3: Hướng dẫn sửa cụ thể',
            hint: 'Đổi kiểu dữ liệu của biến lưu kết quả sang kiểu 64-bit (long long) và rà soát lại điều kiện kết thúc vòng lặp.',
          },
        ],
        interactiveSandbox: {
          initialCode: sampleCodeSnippet,
          testCases: [
            { input: '1\n100', expectedOutput: 'Kết quả ca kiểm thử 1' },
            { input: '5\n1000000000', expectedOutput: 'Kết quả ca kiểm thử 2' },
          ],
          fixedCodeSkeleton: `// Khung code gợi ý khắc phục:\n#include <iostream>\nusing namespace std;\n\nint main() {\n    // TODO: Khai báo biến với kiểu dữ liệu phù hợp\n    // TODO: Nhập và xử lý an toàn\n    return 0;\n}`,
        },
        postFixExplanation: {
          whyItWasWrong: 'Trước khi sửa, mã nguồn bị giới hạn bởi kiểu dữ liệu hẹp hoặc thiếu xử lý ca biên đặc biệt.',
          whatToRemember: 'Quy tắc vàng: Đọc kỹ ràng buộc đầu vào trong đề bài, nhân nhẩm giá trị tối đa để chọn kiểu dữ liệu phù hợp.',
        },
      },

      practiceAndConsolidation: {
        exercises: [
          {
            id: 'ex-1',
            type: 'BASIC_APPLICATION',
            typeLabel: 'Bài tập cơ bản: Áp dụng trực tiếp',
            title: 'Khắc phục tràn số cơ bản',
            description: 'Cho hai số nguyên $A, B \\le 10^9$. Hãy chọn câu lệnh tính tích của $A$ và $B$ an toàn nhất trong C++:',
            codeSnippet: `int a = 1000000000, b = 1000000000;\n// Chọn câu lệnh tính tích đúng:`,
            options: [
              'long long p = a * b;',
              'long long p = (long long)a * b;',
              'int p = a * b;',
              'float p = a * b;',
            ],
            correctIndex: 1,
            explanation: 'Chính xác! Phải ép kiểu ít nhất một thừa số sang long long trước khi nhân, nếu không phép nhân int * int vẫn bị tràn trước khi gán cho long long.',
            hint: 'Chú ý hiện tượng tràn số ngay trong quá trình thực hiện phép tính trung gian.',
          },
          {
            id: 'ex-2',
            type: 'VARIATION_SITUATION',
            typeLabel: 'Bài tập tương tự: Biến thể tình huống',
            title: 'Tính tổng mảng với điều kiện biên',
            description: 'Cho mảng gồm $N$ phần tử ($N \\le 10^5$, mỗi phần tử $\\le 10^9$). Nếu mảng có thể rỗng ($N=0$), cách xử lý nào là chuẩn mực?',
            codeSnippet: `if (n == 0) {\n    // Cần làm gì?\n}`,
            options: [
              'In ra 0 và kết thúc chương trình an toàn',
              'Vẫn duyệt mảng từ 0 đến n mà không kiểm tra',
              'Báo lỗi compiler',
              'Gán n = 1 để chạy thử',
            ],
            correctIndex: 0,
            explanation: 'Rất tốt! Luôn kiểm tra ca mảng rỗng trước để tránh truy cập ô nhớ không hợp lệ và trả về kết quả 0 đúng định dạng.',
            hint: 'Hãy nhớ lại nguyên tắc xử lý ca biên rỗng.',
          },
          {
            id: 'ex-3',
            type: 'DEBUG_FIND_FIX',
            typeLabel: 'Bài tập tìm & sửa lỗi: Debugging',
            title: 'Phát hiện lỗi tiềm ẩn trong đoạn code',
            description: 'Đoạn code sau đây gặp lỗi gì khi chạy với $n = 10^6$?\nfor (int i = 0; i <= n; i++) a[i] = i;',
            codeSnippet: `int a[1000000];\nfor (int i = 0; i <= n; i++) {\n    a[i] = i;\n}`,
            options: [
              'Lỗi truy cập tràn chỉ số mảng tại i = n vì mảng kích thước 10^6 chỉ có chỉ số từ 0 đến 10^6 - 1',
              'Lỗi tràn số nguyên ở biến i',
              'Lỗi cú pháp vòng lặp for',
              'Không có lỗi nào',
            ],
            correctIndex: 0,
            explanation: 'Chính xác! Mảng a[1000000] chỉ có các chỉ số từ 0 đến 999999. Khi i = 1000000 (do điều kiện i <= n), truy cập a[i] sẽ gây Out of Bounds / Runtime Error (SIGSEGV).',
            hint: 'Chú ý quan sát kích thước khai báo mảng và toán tử so sánh `<=` trong vòng lặp.',
          },
        ],
        skillSummary: {
          acquiredSkills: [
            'Thành thạo chọn kiểu dữ liệu 64-bit để triệt tiêu lỗi Integer Overflow.',
            'Bao quát đầy đủ các ca kiểm thử biên (N = 0, mảng rỗng, giá trị cực đại).',
            'Kỹ năng đọc log compiler và phân loại nguyên nhân phát sinh lỗi.',
          ],
          topicsToReview: [
            'Phạm vi giá trị của các kiểu dữ liệu nguyên bản trong ngôn ngữ lập trình.',
            'Kỹ thuật gỡ lỗi (Debugging) và kiểm thử với các trường hợp đặc biệt.',
          ],
        },
      },
    };
  }
}

