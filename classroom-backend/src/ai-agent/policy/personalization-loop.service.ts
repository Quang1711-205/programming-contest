import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../database/prisma.service';
import { LearnerLevelPolicyService, LevelPolicyDecision } from './learner-level-policy.service';
import { TeacherAlertPolicyService } from './teacher-alert-policy.service';
import { AgentActionDispatcherService } from '../actions/agent-action-dispatcher.service';

export interface ProcessSubmissionEventParams {
  studentId: string;
  problemId: string;
  submissionId?: string;
  score?: number;
  verdict?: string;
  isCorrect: boolean;
  consecutiveFailures?: number;
  subjectId?: string;
  groupId?: string;
  lessonId?: string;
  code?: string;
}

export interface PersonalizationLoopResult {
  assessmentId: string;
  decisionId: string;
  level: number;
  levelLabel: string;
  signalProfile: string;
  actionsExecuted: Array<{ actionName: string; status: string; result?: any; payload?: any }>;
  alertCreated: boolean;
  reassessedDecisionIds: string[];
}

@Injectable()
export class PersonalizationLoopService {
  private readonly logger = new Logger(PersonalizationLoopService.name);
  public static readonly POLICY_VERSION = 'v1.0';

  constructor(
    private readonly prisma: PrismaService,
    private readonly learnerLevelPolicy: LearnerLevelPolicyService,
    private readonly teacherAlertPolicy: TeacherAlertPolicyService,
    private readonly actionDispatcher?: AgentActionDispatcherService,
  ) {}

  async processSubmissionEvent(params: ProcessSubmissionEventParams): Promise<PersonalizationLoopResult> {
    const correlationId = uuidv4();
    const {
      studentId,
      problemId,
      submissionId,
      score = 0,
      verdict = 'UNKNOWN',
      isCorrect,
      consecutiveFailures = 0,
    } = params;

    this.logger.log(`[PersonalizationLoop] Processing submission for student=${studentId}, problem=${problemId}, isCorrect=${isCorrect}`);

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      select: {
        id: true,
        title: true,
        category: true,
        subtopic: true,
        points: true,
        subjectId: true,
        groupId: true,
        lessonId: true,
      },
    });

    const skillTag = problem?.category || problem?.subtopic || 'algorithmic_logic';
    const subjectId = params.subjectId || problem?.subjectId || null;
    const groupId = params.groupId || problem?.groupId || null;
    const lessonId = params.lessonId || problem?.lessonId || null;

    let toolConfig: any = null;
    let studentOverride: any = null;
    if (subjectId) {
      toolConfig = await (this.prisma as any).subjectToolConfig.findUnique({
        where: { subjectId },
      });
      if (studentId) {
        studentOverride = await (this.prisma as any).subjectStudentToolOverride.findUnique({
          where: {
            subjectId_studentId: { subjectId, studentId },
          },
        });
      }
    }

    const effectiveTools = {
      scaffoldingAgent: studentOverride?.scaffoldingAgent ?? toolConfig?.scaffoldingAgent ?? true,
      pedagogicalFeedback: studentOverride?.pedagogicalFeedback ?? toolConfig?.pedagogicalFeedback ?? true,
      remedialProblems: studentOverride?.remedialProblems ?? toolConfig?.remedialProblems ?? true,
      diagnosticDossier: studentOverride?.diagnosticDossier ?? toolConfig?.diagnosticDossier ?? true,
      aiChatbot: studentOverride?.aiChatbot ?? toolConfig?.aiChatbot ?? true,
    };

    const isHintAllowed = effectiveTools.scaffoldingAgent || effectiveTools.pedagogicalFeedback;
    const isRemedialAllowed = effectiveTools.remedialProblems;
    const isContentGenAllowed = effectiveTools.scaffoldingAgent;
    const allStudentToolsDisabled = !isHintAllowed && !isRemedialAllowed && !isContentGenAllowed;

    const dktSnapshot = await this.prisma.studentMasteryScore.findFirst({
      where: {
        studentId,
        OR: [
          { learningObjectiveId: skillTag },
          { loTitle: { contains: skillTag } },
        ],
      },
      orderBy: { lastAssessedAt: 'desc' },
    });

    const lgbSnapshot = subjectId
      ? await this.prisma.studentTelemetryPrediction.findFirst({
          where: { studentId, subjectId },
          orderBy: { updatedAt: 'desc' },
        })
      : null;

    const recentSubmissions = await this.prisma.contestSubmission.findMany({
      where: { studentId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { result: { select: { score: true } } },
    });

    let recentTrend: 'RISING' | 'STABLE' | 'FALLING' = 'STABLE';
    if (recentSubmissions.length >= 3) {
      const scores = recentSubmissions
        .map(s => Number(s.result?.score ?? 0))
        .filter(s => !isNaN(s));
      if (scores[0] > scores[scores.length - 1] + 15) {
        recentTrend = 'RISING';
      } else if (scores[0] < scores[scores.length - 1] - 15) {
        recentTrend = 'FALLING';
      }
    }

    const assessmentScore = Math.round((Number(score) / 10.0) * 100) / 100;
    const policyDecision: LevelPolicyDecision = this.learnerLevelPolicy.classifyLearner({
      assessmentScore,
      submissionVerdict: verdict,
      consecutiveFailures,
      dktMasteryPercent: dktSnapshot?.masteryPercent ?? undefined,
      dktModelVersion: 'dkt-v2.1',
      lgbPSuccess: lgbSnapshot?.pSuccess ?? undefined,
      lgbDropoutRisk: lgbSnapshot?.dropoutRisk ?? undefined,
      lgbModelVersion: 'lgb-v1.4',
      recentScoreTrend: recentTrend,
      totalHistoryAttempts: recentSubmissions.length,
      hasModelError: false,
    });

    const filteredAllowedActionTypes = policyDecision.allowedActionTypes.filter((actType) => {
      if (actType === 'deliver_hint' || actType === 'explain_error' || actType === 'send_learning_message') {
        return isHintAllowed;
      }
      if (actType === 'assign_exercise' || actType === 'create_practice_set') {
        return isRemedialAllowed;
      }
      if (actType === 'create_content') {
        return isContentGenAllowed;
      }
      return true;
    });

    const signalsJson = JSON.stringify({
      observed: {
        problemId,
        problemTitle: problem?.title,
        skillTag,
        rawScore: score,
        normalizedScore: assessmentScore,
        verdict,
        consecutiveFailures,
        trend: policyDecision.trend,
        submissionId,
      },
      modelOutputs: {
        dkt: {
          masteryPercent: dktSnapshot?.masteryPercent ?? null,
          modelVersion: 'dkt-v2.1',
        },
        lightgbm: {
          pSuccess: lgbSnapshot?.pSuccess ?? null,
          dropoutRisk: lgbSnapshot?.dropoutRisk ?? null,
          modelVersion: 'lgb-v1.4',
        },
      },
      aiInferences: {
        level: policyDecision.level,
        levelLabel: policyDecision.levelLabel,
        signalProfile: policyDecision.signalProfile,
        dataSufficiency: policyDecision.dataSufficiency,
        pedagogicalGoal: allStudentToolsDisabled
          ? 'Ghi nhận phân tích cho Giảng viên; Không kích hoạt can thiệp do Giảng viên đã tắt công cụ hỗ trợ người học.'
          : policyDecision.pedagogicalGoal,
      },
      featureFlags: effectiveTools,
    });

    const assessment = await this.prisma.learnerSkillAssessment.create({
      data: {
        studentId,
        subjectId,
        groupId,
        problemId,
        submissionId,
        skillTag,
        currentScore: assessmentScore,
        assessmentScore,
        scoreSource: 'CONTEST_SUBMISSION',
        verdict,
        errorType: isCorrect ? 'NONE' : verdict,
        attemptCount: recentSubmissions.length,
        consecutiveFailures,
        evidenceCount: 1,
        level: policyDecision.level,
        levelLabel: policyDecision.levelLabel,
        signalProfile: policyDecision.signalProfile,
        trend: policyDecision.trend,
        dataSufficiency: policyDecision.dataSufficiency,
        dktMasteryPercent: dktSnapshot?.masteryPercent ?? null,
        dktModelVersion: 'dkt-v2.1',
        lgbPSuccess: lgbSnapshot?.pSuccess ?? null,
        lgbDropoutRisk: lgbSnapshot?.dropoutRisk ?? null,
        lgbModelVersion: 'lgb-v1.4',
        modelSnapshotAt: new Date(),
        signalsJson,
        policyVersion: PersonalizationLoopService.POLICY_VERSION,
        correlationId,
      },
    });

    const priorDecisions = await this.prisma.pedagogicalDecision.findMany({
      where: {
        studentId,
        skillTag,
        status: { in: ['ACTIVE', 'INEFFECTIVE'] },
      },
    });

    const reassessedDecisionIds: string[] = [];
    let hasIneffectiveIntervention = false;

    for (const prior of priorDecisions) {
      const isImproved = isCorrect || assessmentScore >= 6.5;
      const newStatus = isImproved ? 'RESOLVED_IMPROVED' : (consecutiveFailures >= 2 ? 'INEFFECTIVE' : 'ACTIVE');

      const outcomeData = {
        reassessmentScore: assessmentScore,
        reassessedVerdict: verdict,
        isImproved,
        previousLevel: prior.level,
        currentLevel: policyDecision.level,
        reassessedAt: new Date().toISOString(),
      };

      await this.prisma.pedagogicalDecision.update({
        where: { id: prior.id },
        data: {
          status: newStatus,
          reassessedAt: new Date(),
          outcomeJson: JSON.stringify(outcomeData),
        },
      });

      reassessedDecisionIds.push(prior.id);
      if (newStatus === 'INEFFECTIVE') {
        hasIneffectiveIntervention = true;
      }
    }

    const alertResult = await this.teacherAlertPolicy.evaluateAndTriggerAlert({
      studentId,
      subjectId: subjectId || undefined,
      groupId: groupId || undefined,
      skillTag,
      problemId,
      level: policyDecision.level,
      assessmentScore,
      consecutiveFailures,
      dropoutRisk: lgbSnapshot?.dropoutRisk ?? undefined,
      dktMasteryPercent: dktSnapshot?.masteryPercent ?? undefined,
      cycleCount: reassessedDecisionIds.length,
      reassessmentStatus: isCorrect ? 'IMPROVED' : (hasIneffectiveIntervention ? 'WORSENED' : 'NO_CHANGE'),
      correlationId,
    });

    const actionsExecuted: Array<{ actionName: string; status: string; result?: any; payload?: any }> = [];
    const plannedActions: Array<{ actionName: string; payload: any }> = [];

    let isGroupAgentActive = false;
    if (groupId) {
      const gPolicy = await (this.prisma as any).groupAgentPolicy.findUnique({
        where: { groupId },
        select: { enabled: true },
      });
      if (gPolicy?.enabled) {
        isGroupAgentActive = true;
      }
    }

    if (!allStudentToolsDisabled && !isGroupAgentActive) {
      switch (policyDecision.level) {
        case 1:
          if (isHintAllowed) {
            plannedActions.push({
              actionName: 'deliver_hint',
              payload: {
                studentId,
                problemId,
                hintLevel: 'M1_DIRECTIONAL',
                content: 'Hãy phân tích độ phức tạp thời gian O(N) và không gian O(1) để tối ưu hóa bài toán tốt hơn.',
              },
            });
          }
          break;

        case 2:
          if (isHintAllowed) {
            plannedActions.push({
              actionName: 'deliver_hint',
              payload: {
                studentId,
                problemId,
                hintLevel: 'M2_ALGORITHMIC',
                content: 'Hãy xem xét phương pháp chia để trị hoặc dùng cấu trúc dữ liệu thích hợp để giảm số lần lặp lồng nhau.',
              },
            });
          }
          break;

        case 3:
          if (isHintAllowed) {
            plannedActions.push({
              actionName: 'deliver_hint',
              payload: {
                studentId,
                problemId,
                hintLevel: 'M3_STRUCTURAL',
                content: 'Gợi ý cấu trúc: 1. Khởi tạo biến/mảng phù hợp; 2. Duyệt qua dữ liệu; 3. Kiểm tra điều kiện biên trước khi in kết quả.',
              },
            });
          }
          break;

        case 4:
        default:
          if (isHintAllowed) {
            const hintText = 'Ví dụ tương tự từng bước: Để tìm giá trị hoặc xử lý bài toán, hãy kiểm tra dấu chấm phẩy, khai báo kiểu dữ liệu và thứ tự thực hiện.';
            plannedActions.push({
              actionName: 'deliver_hint',
              payload: {
                studentId,
                problemId,
                hintLevel: 'M4_ANALOGOUS_EXAMPLE',
                hintContent: hintText,
                content: hintText,
              },
            });
          }
          if (isContentGenAllowed && lessonId) {
            plannedActions.push({
              actionName: 'create_content',
              payload: {
                studentId,
                lessonId,
                errorLog: `Lỗi nộp bài: ${verdict} trên bài tập ${problem?.title}`,
                topic: skillTag,
              },
            });
          }
          break;
      }
    }

    if (this.actionDispatcher && plannedActions.length > 0) {
      for (const act of plannedActions) {
        if (filteredAllowedActionTypes.includes(act.actionName)) {
          try {
            const res = await this.actionDispatcher.executeAction(act.actionName, act.payload, 'AI_AGENT');
            actionsExecuted.push({
              actionName: act.actionName,
              status: 'EXECUTED',
              result: res,
              payload: act.payload,
            });
          } catch (actErr: any) {
            this.logger.warn(`Action ${act.actionName} execution failed: ${actErr.message}`);
            actionsExecuted.push({
              actionName: act.actionName,
              status: 'FAILED',
              result: actErr.message,
              payload: act.payload,
            });
          }
        }
      }
    }

    let finalDiagnosis = `Người học ở Mức ${policyDecision.level} (${policyDecision.levelLabel}) trên kỹ năng "${skillTag}". Điểm: ${assessmentScore}/10. ${policyDecision.rationale}`;
    if (allStudentToolsDisabled) {
      finalDiagnosis += ' (LƯU Ý: Giảng viên đã TẮT toàn bộ công cụ can thiệp AI cho người học trong môn học này)';
    }

    const decision = await this.prisma.pedagogicalDecision.create({
      data: {
        assessmentId: assessment.id,
        studentId,
        subjectId,
        groupId,
        problemId,
        skillTag,
        level: policyDecision.level,
        signalProfile: policyDecision.signalProfile,
        evidenceJson: signalsJson,
        diagnosis: finalDiagnosis,
        confidence: 0.92,
        allowedActionsJson: JSON.stringify(filteredAllowedActionTypes),
        actionsJson: JSON.stringify(actionsExecuted),
        rationale: policyDecision.rationale,
        goal: allStudentToolsDisabled
          ? 'Ghi nhận phân tích cho Giảng viên; Không kích hoạt can thiệp do Giảng viên đã tắt công cụ hỗ trợ người học.'
          : policyDecision.pedagogicalGoal,
        reassessCriteria: 'Đánh giá lại tại lần nộp bài tiếp theo trên cùng kỹ năng; mục tiêu điểm >= 6.5 hoặc cải thiện verdict.',
        decidedBy: 'POLICY_ENGINE',
        llmModel: 'gemini-2.5-flash',
        status: 'ACTIVE',
        policyVersion: PersonalizationLoopService.POLICY_VERSION,
        correlationId,
      },
    });

    this.logger.log(`✅ [PersonalizationLoop] Completed loop for student=${studentId}. Decision=${decision.id}, Level=${policyDecision.level}`);

    return {
      assessmentId: assessment.id,
      decisionId: decision.id,
      level: policyDecision.level,
      levelLabel: policyDecision.levelLabel,
      signalProfile: policyDecision.signalProfile,
      actionsExecuted,
      alertCreated: alertResult.shouldAlert && !alertResult.isDuplicate,
      reassessedDecisionIds,
    };
  }
}
