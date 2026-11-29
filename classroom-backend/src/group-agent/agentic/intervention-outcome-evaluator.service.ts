import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  DECISION_STATUS_BY_OUTCOME,
  INTERVENTION_STATUS_BY_OUTCOME,
  MicroUnderstanding,
  ObservedAttempt,
  OutcomeEvaluationResult,
  PreviousOutcomeSnapshot,
  StrategyLevel,
} from './agentic.types';
import { buildErrorSignature, cleanJudgeLogs, normalizeVerdict } from './error-signature.util';
import {
  clampLevel,
  evaluateInterventionOutcome,
  inferLegacyStrategyLevel,
  summarizeMicroUnderstanding,
} from './outcome-rules';

export interface EvaluatePreviousInterventionParams {
  groupId: string;
  studentId: string;
  skillTag: string;
  currentSubmissionId: string;
  currentProblemId: string;
  currentVerdict: string;
  currentPassedCases: number;
  currentTotalCases: number;
  currentCode?: string;
  currentErrorLogs?: string;
  currentMasteryScore?: number | null;
  currentRiskScore?: number | null;
}

@Injectable()
export class InterventionOutcomeEvaluatorService {
  private readonly logger = new Logger(InterventionOutcomeEvaluatorService.name);

  constructor(private readonly prisma: PrismaService) {}

  private get db(): any {
    return this.prisma as any;
  }

  public async evaluatePreviousIntervention(
    params: EvaluatePreviousInterventionParams,
  ): Promise<PreviousOutcomeSnapshot | null> {
    const {
      groupId,
      studentId,
      skillTag,
      currentSubmissionId,
      currentProblemId,
      currentVerdict,
      currentPassedCases,
      currentTotalCases,
      currentCode,
      currentErrorLogs,
      currentMasteryScore,
      currentRiskScore,
    } = params;

    const pastDecision = await this.prisma.pedagogicalDecision.findFirst({
      where: {
        groupId,
        studentId,
        skillTag,
        status: { in: ['ACTIVE', 'NEW', 'PENDING'] },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        interventions: {
          select: {
            id: true,
            actionCode: true,
            status: true,
            quizScore: true,
            responseJson: true,
          },
        },
      },
    });

    if (!pastDecision) {
      this.logger.debug(
        `[OutcomeEvaluator] Không có can thiệp ACTIVE cần đánh giá lại cho student=${studentId}, skill=${skillTag}.`,
      );
      return null;
    }

    const prevEvidence = this.safeParse(pastDecision.evidenceJson) || {};
    const prevSubmissionId =
      prevEvidence.submissionId ||
      this.extractSubmissionIdFromEvidence(pastDecision.evidenceJson) ||
      pastDecision.problemId;

    let prevSubRecord: any = null;
    if (prevEvidence.submissionId) {
      prevSubRecord = await this.prisma.contestSubmission.findUnique({
        where: { id: prevEvidence.submissionId },
        include: { result: true },
      });
    }

    const prevVerdict = normalizeVerdict(
      prevSubRecord?.result?.verdict || prevEvidence.verdict || 'UNKNOWN',
    );
    const prevPassed = prevSubRecord?.result?.passedCases ?? prevEvidence.passedCases ?? 0;
    const prevTotal = prevSubRecord?.result?.totalCases ?? prevEvidence.totalCases ?? currentTotalCases;
    const prevLogs = cleanJudgeLogs(prevSubRecord?.result?.detailedLogs || prevEvidence.errorLogs || '');
    const prevCode = prevSubRecord?.code ?? prevEvidence?.diagnosisReport?.codeLocationSnippet;
    const prevSignature = buildErrorSignature(prevVerdict, prevLogs, prevCode);
    const prevMastery = prevEvidence.masteryPercent ?? null;
    const prevRisk = prevEvidence.riskScore ?? null;

    const previousAttempt: ObservedAttempt = {
      submissionId: prevSubmissionId || 'unknown',
      problemId: pastDecision.problemId || currentProblemId,
      verdict: prevVerdict,
      isAc: prevVerdict === 'ACCEPTED',
      passedCases: prevPassed,
      totalCases: prevTotal,
      errorSignature: prevSignature,
      mastery: prevMastery,
      risk: prevRisk,
    };

    const currVerdictNorm = normalizeVerdict(currentVerdict);
    const currentSignature = buildErrorSignature(currVerdictNorm, currentErrorLogs, currentCode);

    const currentAttempt: ObservedAttempt = {
      submissionId: currentSubmissionId,
      problemId: currentProblemId,
      verdict: currVerdictNorm,
      isAc: currVerdictNorm === 'ACCEPTED',
      passedCases: currentPassedCases,
      totalCases: currentTotalCases,
      errorSignature: currentSignature,
      mastery: currentMasteryScore ?? null,
      risk: currentRiskScore ?? null,
    };

    const quizScores: number[] = [];
    const socraticVerdicts: string[] = [];

    for (const inv of pastDecision.interventions) {
      if (inv.actionCode === 'A4' && typeof inv.quizScore === 'number') {
        quizScores.push(inv.quizScore);
      }
      if (inv.actionCode === 'A3' && inv.responseJson) {
        const parsed = this.safeParse(inv.responseJson);
        const answers = parsed?.socraticAnswers || {};
        for (const k of Object.keys(answers)) {
          if (answers[k]?.verdict) socraticVerdicts.push(answers[k].verdict);
        }
      }
    }

    const micro: MicroUnderstanding = summarizeMicroUnderstanding({ quizScores, socraticVerdicts });

    const prevStrategyLevel: StrategyLevel =
      typeof (pastDecision as any).strategyLevel === 'number'
        ? clampLevel((pastDecision as any).strategyLevel)
        : inferLegacyStrategyLevel(this.safeParse(pastDecision.actionsJson) || []);

    const result: OutcomeEvaluationResult = evaluateInterventionOutcome({
      previous: previousAttempt,
      current: currentAttempt,
      previousStrategyLevel: prevStrategyLevel,
      micro,
    });

    this.logger.log(
      `🎯 [OutcomeEvaluator] Đánh giá lại can thiệp decision=${pastDecision.id} (L${prevStrategyLevel}): ` +
        `Outcome=${result.outcome}, RecommendedLevel=L${result.recommendedLevel}. Lý do: ${result.reasons.join('; ')}`,
    );

    const newDecisionStatus = DECISION_STATUS_BY_OUTCOME[result.outcome] || 'COMPLETED';
    await (this.prisma.pedagogicalDecision as any).update({
      where: { id: pastDecision.id },
      data: {
        status: newDecisionStatus,
        outcomeJson: JSON.stringify(result),
        reassessedAt: new Date(),
      },
    });

    const newInterventionStatus = INTERVENTION_STATUS_BY_OUTCOME[result.outcome];
    const updateInterventionIds = pastDecision.interventions
      .filter((i) => !['REJECTED', 'REVOKED', 'EFFECTIVE', 'INEFFECTIVE'].includes(i.status))
      .map((i) => i.id);

    if (updateInterventionIds.length > 0) {
      await this.db.groupAgentIntervention.updateMany({
        where: { id: { in: updateInterventionIds } },
        data: { status: newInterventionStatus },
      });
      this.logger.log(
        `[OutcomeEvaluator] Đã cập nhật ${updateInterventionIds.length} can thiệp thành status='${newInterventionStatus}'.`,
      );
    }

    await this.updateLearnerIssues({
      groupId,
      studentId,
      skillTag,
      decisionId: pastDecision.id,
      problemId: currentProblemId,
      outcomeResult: result,
      issueKeys: this.safeParse((pastDecision as any).issueKeysJson) || [],
      errorSignature: previousAttempt.errorSignature,
    });

    return {
      decisionId: pastDecision.id,
      createdAt: pastDecision.createdAt.toISOString(),
      problemId: pastDecision.problemId,
      previousActions: this.safeParse(pastDecision.actionsJson) || [],
      previousStrategyLevel: prevStrategyLevel,
      previousDiagnosis: pastDecision.diagnosis,
      evaluation: result,
    };
  }

  private async updateLearnerIssues(params: {
    groupId: string;
    studentId: string;
    skillTag: string;
    decisionId: string;
    problemId: string;
    outcomeResult: OutcomeEvaluationResult;
    issueKeys: string[];
    errorSignature: string | null;
  }) {
    const { groupId, studentId, skillTag, decisionId, problemId, outcomeResult, issueKeys, errorSignature } = params;

    const whereOr: any[] = [];
    if (issueKeys.length > 0) whereOr.push({ issueKey: { in: issueKeys } });
    if (errorSignature) whereOr.push({ errorSignature });

    if (whereOr.length === 0) return;

    try {
      const issues = await this.db.learnerIssue.findMany({
        where: {
          groupId,
          studentId,
          skillTag,
          OR: whereOr,
        },
      });

      for (const iss of issues) {
        const history = this.safeParse(iss.historyJson) || [];
        history.push({
          at: new Date().toISOString(),
          decisionId,
          problemId,
          level: iss.strategyLevel,
          outcome: outcomeResult.outcome,
          recommendedLevel: outcomeResult.recommendedLevel,
          reasons: outcomeResult.reasons,
        });

        const newStatus =
          outcomeResult.outcome === 'RESOLVED'
            ? 'RESOLVED'
            : outcomeResult.outcome === 'IMPROVING'
              ? 'IMPROVING'
              : iss.status === 'RESOLVED'
                ? 'RECURRED'
                : 'OPEN';

        await this.db.learnerIssue.update({
          where: { id: iss.id },
          data: {
            status: newStatus,
            strategyLevel: outcomeResult.recommendedLevel,
            lastProblemId: problemId,
            lastDecisionId: decisionId,
            resolvedAt: newStatus === 'RESOLVED' ? new Date() : null,
            lastSeenAt: new Date(),
            historyJson: JSON.stringify(history.slice(-20)),
          },
        });
      }
    } catch (e: any) {
      this.logger.warn(`[OutcomeEvaluator] Cập nhật LearnerIssue lỗi: ${e.message}`);
    }
  }

  private safeParse(jsonString?: string | null): any {
    if (!jsonString) return null;
    try {
      return typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString;
    } catch {
      return null;
    }
  }

  private extractSubmissionIdFromEvidence(rawJson?: string | null): string | null {
    if (!rawJson) return null;
    const match = rawJson.match(/submissionId["']?\s*:\s*["']?([a-zA-Z0-9_-]+)/i);
    return match ? match[1] : null;
  }
}
