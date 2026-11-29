import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  BehaviorSnapshot,
  LearnerModelSnapshot,
  LearningSnapshot,
  LivingMemoryDto,
  OpenIssueSnapshot,
  PriorAgentEpisodeDigest,
  PriorTrajectorySnapshot,
} from './agentic.types';
import {
  buildErrorSignature,
  cleanJudgeLogs,
  extractFirstFailureDetail,
  inferCanonicalIssueKey,
  isBlankOrTemplateSource,
  isSameError,
  normalizeVerdict,
  numberCodeLines,
  simpleLineDiff,
} from './error-signature.util';
import { InterventionOutcomeEvaluatorService } from './intervention-outcome-evaluator.service';

export interface BuildSnapshotInput {
  groupId: string;
  studentId: string;
  problemId: string;
  submissionId: string;
  skillTag?: string;
  code?: string;
  verdict?: string;
  score?: number;
  errorLogs?: string;
  consecutiveFailures?: number;
  readOnly?: boolean;
}

@Injectable()
export class LearningEventPerceptionService {
  private readonly logger = new Logger(LearningEventPerceptionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outcomeEvaluator: InterventionOutcomeEvaluatorService,
  ) {}

  private get db(): any {
    return this.prisma as any;
  }

  public formatDurationVi(seconds?: number | null): string {
    const sec = Math.max(0, Math.round(Number(seconds) || 0));
    if (sec < 60) return `${sec} giây`;
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;
    if (mins < 60) {
      return remSec > 0 ? `${mins} phút ${remSec} giây` : `${mins} phút`;
    }
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hours} giờ ${remMins} phút` : `${hours} giờ`;
  }

  private detectBlankOrTemplateCode(code: string): boolean {
    if (!code || !code.trim()) return true;
    const withoutComments = code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .trim();
    if (!withoutComments) return true;
    return withoutComments.length < 12;
  }

  public async perceive(input: BuildSnapshotInput): Promise<LearningSnapshot> {
    const { groupId, studentId, problemId, submissionId } = input;

    const [subRecord, problem] = await Promise.all([
      this.prisma.contestSubmission.findUnique({
        where: { id: submissionId },
        include: { result: true },
      }),
      this.prisma.contestProblem.findUnique({
        where: { id: problemId },
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          subtopic: true,
          points: true,
        },
      }),
    ]);

    const skillTag = input.skillTag || problem?.subtopic || problem?.category || 'Kỹ năng tổng hợp';
    const subTimeMs = subRecord?.createdAt ? new Date(subRecord.createdAt).getTime() : Date.now();
    const cutoffDate = subRecord?.createdAt ? new Date(subTimeMs) : undefined;

    const [
      rawSubsOnProblem,
      rawSubsOnSkill,
      rawGroupSubsForTelemetry,
      skillSnapshots,
      studentEvalRecord,
      pastDecisions,
    ] = await Promise.all([
      this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          problemId,
          ...(cutoffDate ? { createdAt: { lte: cutoffDate } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          code: true,
          durationSeconds: true,
          createdAt: true,
          result: { select: { verdict: true, score: true, passedCases: true, totalCases: true, detailedLogs: true } },
        },
      }),
      this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          ...(cutoffDate ? { createdAt: { lte: cutoffDate } } : {}),
          problem: {
            groupId,
            OR: [{ id: problemId }, { subtopic: skillTag }, { category: skillTag }],
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          durationSeconds: true,
          createdAt: true,
          result: { select: { verdict: true } },
        },
      }),
      this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          ...(cutoffDate ? { createdAt: { lte: cutoffDate } } : {}),
          problem: { groupId },
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
        select: {
          id: true,
          durationSeconds: true,
          createdAt: true,
          result: { select: { verdict: true } },
        },
      }),
      this.prisma.groupSkillScoreSnapshot.findMany({
        where: {
          groupId,
          studentId,
          skillTag,
          ...(cutoffDate ? { createdAt: { lte: cutoffDate } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 2,
      }),
      this.db.groupStudentEvaluation.findUnique({
        where: { groupId_studentId: { groupId, studentId } },
        select: { evaluationJson: true, version: true, processedSubmissions: true },
      }),
      input.readOnly
        ? Promise.resolve([])
        : this.prisma.pedagogicalDecision.findMany({
            where: {
              groupId,
              studentId,
              OR: [{ problemId }, { skillTag }],
            },
            orderBy: { createdAt: 'desc' },
            take: 15,
            select: {
              id: true,
              problemId: true,
              skillTag: true,
              strategyLevel: true,
              level: true,
              diagnosis: true,
              planSummary: true,
              actionsJson: true,
              evidenceJson: true,
              outcomeJson: true,
              createdAt: true,
            },
          }),
    ]);

    const selfProbIdx = rawSubsOnProblem.findIndex((s) => s.id === submissionId);
    const recentSubsOnProblem = selfProbIdx >= 0 ? rawSubsOnProblem.slice(selfProbIdx) : rawSubsOnProblem;
    const selfSkillIdx = rawSubsOnSkill.findIndex((s) => s.id === submissionId);
    const recentSubsOnSkill = selfSkillIdx >= 0 ? rawSubsOnSkill.slice(selfSkillIdx) : rawSubsOnSkill;
    const selfGroupIdx = rawGroupSubsForTelemetry.findIndex((s) => s.id === submissionId);
    const allGroupSubsForTelemetry = selfGroupIdx >= 0 ? rawGroupSubsForTelemetry.slice(selfGroupIdx) : rawGroupSubsForTelemetry;

    const rawVerdict = subRecord?.result?.verdict || input.verdict || 'UNKNOWN';
    const verdict = normalizeVerdict(rawVerdict);
    const isAc = verdict === 'ACCEPTED';
    const score = subRecord?.result?.score ?? input.score ?? (isAc ? 100 : 0);
    const passedCases = subRecord?.result?.passedCases ?? 0;
    const totalCases = subRecord?.result?.totalCases ?? 0;
    const rawLogs = subRecord?.result?.detailedLogs || input.errorLogs || '';
    const cleanLogs = cleanJudgeLogs(rawLogs);

    const code = subRecord?.code || input.code || '';
    const numberedCode = numberCodeLines(code, 250);
    const isBlankOrTemplateCode = this.detectBlankOrTemplateCode(code);
    const errorSignature = buildErrorSignature(verdict, cleanLogs, code);
    const firstFailureDetail = extractFirstFailureDetail(cleanLogs);

    const previousSubOnProblem = recentSubsOnProblem.find(
      (s) => s.id !== submissionId && (!s.createdAt || new Date(s.createdAt).getTime() <= subTimeMs),
    );
    const previousSubInGroup = allGroupSubsForTelemetry.find(
      (s) => s.id !== submissionId && (!s.createdAt || new Date(s.createdAt).getTime() <= subTimeMs),
    );
    const diffFromPrevious = previousSubOnProblem ? simpleLineDiff(previousSubOnProblem.code, code) : null;

    const attemptNoOnProblem = Math.max(1, recentSubsOnProblem.length);
    const secondsSincePreviousAttempt =
      previousSubOnProblem && subRecord?.createdAt
        ? Math.max(
            0,
            Math.round((subTimeMs - new Date(previousSubOnProblem.createdAt).getTime()) / 1000),
          )
        : null;
    const secondsSincePreviousGroupSub =
      previousSubInGroup && subRecord?.createdAt
        ? Math.max(
            0,
            Math.round((subTimeMs - new Date(previousSubInGroup.createdAt).getTime()) / 1000),
          )
        : null;

    const rawDurationSec = Number(subRecord?.durationSeconds || 0);
    const durationSeconds =
      rawDurationSec > 0
        ? rawDurationSec
        : secondsSincePreviousAttempt !== null && secondsSincePreviousAttempt > 0 && secondsSincePreviousAttempt <= 3600
          ? secondsSincePreviousAttempt
          : secondsSincePreviousGroupSub !== null && secondsSincePreviousGroupSub > 0 && secondsSincePreviousGroupSub <= 3600
            ? secondsSincePreviousGroupSub
            : 0;

    let consecutiveFailures = 0;
    for (const s of recentSubsOnProblem) {
      const v = s.id === submissionId ? verdict : normalizeVerdict(s.result?.verdict);
      if (v === 'ACCEPTED') break;
      consecutiveFailures++;
    }

    const recentVerdictsOnSkill = recentSubsOnSkill
      .map((s) => (s.id === submissionId ? verdict : normalizeVerdict(s.result?.verdict)))
      .filter((v) => v !== 'UNKNOWN');

    const scopedTelemetrySubs =
      recentSubsOnProblem.length > 0
        ? recentSubsOnProblem
        : recentSubsOnSkill.length > 0
          ? recentSubsOnSkill
          : allGroupSubsForTelemetry;

    const resolveEffectiveSubDuration = (s: any, idxInDescList: number, list: any[]): number => {
      const d = Number(s?.durationSeconds || 0);
      if (d > 0) return d;
      const olderSub = list[idxInDescList + 1];
      if (olderSub?.createdAt && s?.createdAt) {
        const gap = Math.round(
          (new Date(s.createdAt).getTime() - new Date(olderSub.createdAt).getTime()) / 1000,
        );
        if (gap > 0 && gap <= 3600) return gap;
      }
      return 0;
    };

    const historicalSubs = scopedTelemetrySubs.filter((s) => s.id !== submissionId);
    const historicalTotalSubmissions = historicalSubs.length;

    const validHistoricalDurations = scopedTelemetrySubs
      .map((s, idx) => (s.id === submissionId ? 0 : resolveEffectiveSubDuration(s, idx, scopedTelemetrySubs)))
      .filter((d) => d > 0);

    const historicalAvgDurationSec =
      validHistoricalDurations.length > 0
        ? Math.round(validHistoricalDurations.reduce((acc, v) => acc + v, 0) / validHistoricalDurations.length)
        : durationSeconds > 0
          ? durationSeconds
          : 0;

    const recent5DurationsSec = scopedTelemetrySubs
      .slice(0, 5)
      .map((s, idx) => (s.id === submissionId ? durationSeconds : resolveEffectiveSubDuration(s, idx, scopedTelemetrySubs)))
      .filter((d) => d > 0);
    const minRecent5 = recent5DurationsSec.length > 0 ? Math.min(...recent5DurationsSec) : durationSeconds;
    const maxRecent5 = recent5DurationsSec.length > 0 ? Math.max(...recent5DurationsSec) : durationSeconds;
    const recent5RangeFormatted =
      recent5DurationsSec.length === 0 && durationSeconds === 0
        ? 'Chưa đủ dữ liệu'
        : minRecent5 === maxRecent5
          ? `${this.formatDurationVi(minRecent5)}/bài`
          : `${this.formatDurationVi(minRecent5)} – ${this.formatDurationVi(maxRecent5)}/bài`;

    const activeDaysSet = new Set(
      scopedTelemetrySubs
        .filter((s) => s.createdAt)
        .map((s) => new Date(s.createdAt).toISOString().slice(0, 10)),
    );
    const submissionsPerDayAvg =
      activeDaysSet.size > 0
        ? Math.round((scopedTelemetrySubs.length / activeDaysSet.size) * 10) / 10
        : scopedTelemetrySubs.length;

    const quickSubmitCountRecent = recent5DurationsSec.filter((d) => d > 0 && d <= 20).length;
    const isAnomalyQuickSubmit =
      durationSeconds > 0 &&
      (durationSeconds <= 15 ||
        (historicalAvgDurationSec >= 90 && durationSeconds <= Math.round(historicalAvgDurationSec * 0.2)));

    const behavior: BehaviorSnapshot = {
      durationSeconds,
      attemptNoOnProblem,
      secondsSincePreviousAttempt,
      consecutiveFailuresOnProblem: consecutiveFailures,
      recentVerdictsOnSkill,
      historicalTotalSubmissions,
      historicalAvgDurationSec,
      recent5DurationsSec,
      recent5RangeFormatted,
      submissionsPerDayAvg,
      quickSubmitCountRecent,
      isAnomalyQuickSubmit,
    };

    let resolvedSnapshots = skillSnapshots;
    if (resolvedSnapshots.length === 0 && !input.readOnly) {
      resolvedSnapshots = await this.prisma.groupSkillScoreSnapshot.findMany({
        where: { groupId, studentId, skillTag },
        orderBy: { createdAt: 'asc' },
        take: 2,
      });
    }

    const latestSnapshot = resolvedSnapshots[0] || null;
    const previousSnapshot = resolvedSnapshots[1] || null;

    const passRatio = totalCases > 0 ? passedCases / totalCases : isAc ? 1 : 0;
    const mastery =
      latestSnapshot?.masteryScore !== undefined
        ? Math.round(latestSnapshot.masteryScore * 10) / 10
        : Math.round((passRatio * 60 + (isAc ? 25 : 0)) * 10) / 10;
    const risk =
      latestSnapshot?.riskScore !== undefined
        ? Math.round(latestSnapshot.riskScore * 10) / 10
        : Math.min(90, Math.max(15, Math.round((isAc ? 25 : 55 + consecutiveFailures * 5) * 10) / 10));
    const skillComponents = this.safeParse(latestSnapshot?.componentsJson);

    const masteryBeforeRaw =
      skillComponents?.masteryBefore ??
      previousSnapshot?.masteryScore ??
      mastery;
    const masteryBefore = Math.round(Number(masteryBeforeRaw) * 10) / 10;

    const riskBeforeRaw =
      skillComponents?.riskBefore ??
      previousSnapshot?.riskScore ??
      risk;
    const riskBefore = Math.round(Number(riskBeforeRaw) * 10) / 10;

    const masteryDelta = mastery !== null ? Math.round((mastery - masteryBefore) * 10) / 10 : 0;
    const riskDelta = risk !== null ? Math.round((risk - riskBefore) * 10) / 10 : 0;

    const learnerModel = this.extractLearnerModelSnapshot(
      studentEvalRecord?.evaluationJson,
      studentEvalRecord?.version,
      studentEvalRecord?.processedSubmissions,
    );

    const previousOutcome = input.readOnly
      ? null
      : await this.outcomeEvaluator.evaluatePreviousIntervention({
          groupId,
          studentId,
          skillTag,
          currentSubmissionId: submissionId,
          currentProblemId: problemId,
          currentVerdict: verdict,
          currentPassedCases: passedCases,
          currentTotalCases: totalCases,
          currentCode: code,
          currentErrorLogs: cleanLogs,
          currentMasteryScore: mastery,
          currentRiskScore: risk,
        });

    const openIssues = input.readOnly ? [] : await this.loadOpenIssues(groupId, studentId, skillTag);
    const matchedIssue =
      openIssues.find((i) => i.errorSignature && isSameError(i.errorSignature, errorSignature)) ||
      openIssues.find((i) => i.issueKey && isSameError(i.issueKey, errorSignature)) ||
      openIssues.find((i) => i.status === 'OPEN' || i.status === 'IMPROVING' || i.status === 'RECURRED') ||
      null;

    const priorTrajectory = this.buildPriorTrajectorySnapshot({
      submissionId,
      problemTitle: problem?.title || 'Bài tập lập trình',
      currentVerdict: verdict,
      currentIsAc: isAc,
      currentPassedCases: passedCases,
      currentTotalCases: totalCases,
      currentErrorSignature: errorSignature || (isAc ? 'ac.verified' : `cpp.issue.${verdict.toLowerCase()}`),
      recentSubsOnProblem,
      pastDecisions: pastDecisions || [],
      previousOutcome,
    });

    const snapshot: LearningSnapshot = {
      submission: {
        submissionId,
        problemId,
        problemTitle: problem?.title || 'Bài tập lập trình',
        problemDescription: problem?.description || '',
        problemPoints: problem?.points ?? 10,
        skillTag,
        language: subRecord?.language || 'cpp',
        verdict,
        isAc,
        score,
        passedCases,
        totalCases,
        errorSignature,
        firstFailureDetail,
        compilerOrRuntimeLog: cleanLogs.slice(0, 1500),
        numberedCode,
        rawCode: code,
        isBlankOrTemplateCode,
        diffFromPrevious,
      },
      skillState: {
        mastery,
        risk,
        masteryBefore,
        masteryDelta,
        riskBefore,
        riskDelta,
      },
      behavior,
      learnerModel,
      openIssues,
      matchedIssue,
      previousOutcome,
      priorTrajectory,
    };

    if (!input.readOnly) {
      this.logger.log(
        `📸 [Perception] Dựng xong LearningSnapshot cho student=${studentId}, prob=${problemId}: ` +
          `verdict=${verdict} (${passedCases}/${totalCases}), M=${masteryBefore}%->${mastery}% (Δ${masteryDelta}%), ` +
          `R=${riskBefore}%->${risk}% (Δ${riskDelta}%), duration=${durationSeconds}s (avg=${historicalAvgDurationSec}s), ` +
          `openIssues=${openIssues.length}, previousOutcome=${previousOutcome?.evaluation?.outcome || 'NONE'}, ` +
          `sameErrorStreak=${priorTrajectory.sameErrorStreakCount}, consecFailsAfterAc=${priorTrajectory.consecutiveFailuresAfterAc}`,
      );
    }

    return snapshot;
  }

  public perceiveFromPreloadedData(params: {
    subRecord: any;
    problem: {
      id: string;
      title: string;
      description?: string | null;
      subtopic?: string | null;
      category?: string | null;
      points?: number | null;
    } | null;
    skillTag: string;
    allProblemSubmissionsDesc: any[];
    allSkillSubmissionsDesc: any[];
    allGroupSubmissionsDesc: any[];
    allSkillSnapshotsDesc: any[];
    studentEvalRecord: any;
  }): LearningSnapshot {
    const {
      subRecord,
      problem,
      skillTag,
      allProblemSubmissionsDesc,
      allSkillSubmissionsDesc,
      allGroupSubmissionsDesc,
      allSkillSnapshotsDesc,
      studentEvalRecord,
    } = params;

    const submissionId = subRecord.id;
    const problemId = subRecord.problemId || problem?.id || '';
    const subTimeMs = subRecord.createdAt ? new Date(subRecord.createdAt).getTime() : Date.now();

    const selfProbIdx = allProblemSubmissionsDesc.findIndex((s) => s.id === submissionId);
    const recentSubsOnProblem = (
      selfProbIdx >= 0
        ? allProblemSubmissionsDesc.slice(selfProbIdx)
        : allProblemSubmissionsDesc.filter((s) => !s.createdAt || new Date(s.createdAt).getTime() <= subTimeMs)
    ).slice(0, 50);

    const selfSkillIdx = allSkillSubmissionsDesc.findIndex((s) => s.id === submissionId);
    const recentSubsOnSkill = (
      selfSkillIdx >= 0
        ? allSkillSubmissionsDesc.slice(selfSkillIdx)
        : allSkillSubmissionsDesc.filter((s) => !s.createdAt || new Date(s.createdAt).getTime() <= subTimeMs)
    ).slice(0, 50);

    const selfGroupIdx = allGroupSubmissionsDesc.findIndex((s) => s.id === submissionId);
    const allGroupSubsAtTime = (
      selfGroupIdx >= 0
        ? allGroupSubmissionsDesc.slice(selfGroupIdx)
        : allGroupSubmissionsDesc.filter((s) => !s.createdAt || new Date(s.createdAt).getTime() <= subTimeMs)
    ).slice(0, 60);

    const rawVerdict = subRecord?.result?.verdict || subRecord?.status || 'UNKNOWN';
    const verdict = normalizeVerdict(rawVerdict);
    const isAc = verdict === 'ACCEPTED';
    const score = subRecord?.result?.score ?? (isAc ? 100 : 0);
    const passedCases = subRecord?.result?.passedCases ?? 0;
    const totalCases = subRecord?.result?.totalCases ?? 0;
    const rawLogs = subRecord?.result?.detailedLogs || '';
    const cleanLogs = cleanJudgeLogs(rawLogs);

    const code = subRecord?.code || '';
    const numberedCode = numberCodeLines(code, 250);
    const isBlankOrTemplateCode = this.detectBlankOrTemplateCode(code);
    const errorSignature = buildErrorSignature(verdict, cleanLogs, code);
    const firstFailureDetail = extractFirstFailureDetail(cleanLogs);

    const previousSubOnProblem = recentSubsOnProblem.find(
      (s) => s.id !== submissionId && (!s.createdAt || new Date(s.createdAt).getTime() <= subTimeMs),
    );
    const previousSubInGroup = allGroupSubsAtTime.find(
      (s) => s.id !== submissionId && (!s.createdAt || new Date(s.createdAt).getTime() <= subTimeMs),
    );
    const diffFromPrevious =
      previousSubOnProblem && previousSubOnProblem.code ? simpleLineDiff(previousSubOnProblem.code, code) : null;

    const attemptNoOnProblem = Math.max(1, recentSubsOnProblem.length);
    const secondsSincePreviousAttempt =
      previousSubOnProblem && subRecord?.createdAt
        ? Math.max(
            0,
            Math.round((subTimeMs - new Date(previousSubOnProblem.createdAt).getTime()) / 1000),
          )
        : null;
    const secondsSincePreviousGroupSub =
      previousSubInGroup && subRecord?.createdAt
        ? Math.max(
            0,
            Math.round((subTimeMs - new Date(previousSubInGroup.createdAt).getTime()) / 1000),
          )
        : null;

    const rawDurationSec = Number(subRecord?.durationSeconds || 0);
    const durationSeconds =
      rawDurationSec > 0
        ? rawDurationSec
        : secondsSincePreviousAttempt !== null && secondsSincePreviousAttempt > 0 && secondsSincePreviousAttempt <= 3600
          ? secondsSincePreviousAttempt
          : secondsSincePreviousGroupSub !== null && secondsSincePreviousGroupSub > 0 && secondsSincePreviousGroupSub <= 3600
            ? secondsSincePreviousGroupSub
            : 0;

    let consecutiveFailures = 0;
    for (const s of recentSubsOnProblem) {
      const v = normalizeVerdict(s.result?.verdict || s.status);
      if (v === 'ACCEPTED') break;
      consecutiveFailures++;
    }

    const recentVerdictsOnSkill = recentSubsOnSkill
      .map((s) => normalizeVerdict(s.result?.verdict || s.status))
      .filter((v) => v !== 'UNKNOWN');

    const scopedTelemetrySubs =
      recentSubsOnProblem.length > 0
        ? recentSubsOnProblem
        : recentSubsOnSkill.length > 0
          ? recentSubsOnSkill
          : allGroupSubsAtTime;

    const resolveEffectiveSubDuration = (s: any, idxInDescList: number, list: any[]): number => {
      const d = Number(s?.durationSeconds || 0);
      if (d > 0) return d;
      const olderSub = list[idxInDescList + 1];
      if (olderSub?.createdAt && s?.createdAt) {
        const gap = Math.round(
          (new Date(s.createdAt).getTime() - new Date(olderSub.createdAt).getTime()) / 1000,
        );
        if (gap > 0 && gap <= 3600) return gap;
      }
      return 0;
    };

    const historicalSubs = scopedTelemetrySubs.filter((s) => s.id !== submissionId);
    const historicalTotalSubmissions = historicalSubs.length;

    const validHistoricalDurations = scopedTelemetrySubs
      .map((s, idx) => (s.id === submissionId ? 0 : resolveEffectiveSubDuration(s, idx, scopedTelemetrySubs)))
      .filter((d) => d > 0);

    const historicalAvgDurationSec =
      validHistoricalDurations.length > 0
        ? Math.round(validHistoricalDurations.reduce((acc, v) => acc + v, 0) / validHistoricalDurations.length)
        : durationSeconds > 0
          ? durationSeconds
          : 0;

    const recent5DurationsSec = scopedTelemetrySubs
      .slice(0, 5)
      .map((s, idx) => (s.id === submissionId ? durationSeconds : resolveEffectiveSubDuration(s, idx, scopedTelemetrySubs)))
      .filter((d) => d > 0);
    const minRecent5 = recent5DurationsSec.length > 0 ? Math.min(...recent5DurationsSec) : durationSeconds;
    const maxRecent5 = recent5DurationsSec.length > 0 ? Math.max(...recent5DurationsSec) : durationSeconds;
    const recent5RangeFormatted =
      recent5DurationsSec.length === 0 && durationSeconds === 0
        ? 'Chưa đủ dữ liệu'
        : minRecent5 === maxRecent5
          ? `${this.formatDurationVi(minRecent5)}/bài`
          : `${this.formatDurationVi(minRecent5)} – ${this.formatDurationVi(maxRecent5)}/bài`;

    const activeDaysSet = new Set(
      scopedTelemetrySubs
        .filter((s) => s.createdAt)
        .map((s) => new Date(s.createdAt).toISOString().slice(0, 10)),
    );
    const submissionsPerDayAvg =
      activeDaysSet.size > 0
        ? Math.round((scopedTelemetrySubs.length / activeDaysSet.size) * 10) / 10
        : scopedTelemetrySubs.length;

    const quickSubmitCountRecent = recent5DurationsSec.filter((d) => d > 0 && d <= 20).length;
    const isAnomalyQuickSubmit =
      durationSeconds > 0 &&
      (durationSeconds <= 15 ||
        (historicalAvgDurationSec >= 90 && durationSeconds <= Math.round(historicalAvgDurationSec * 0.2)));

    const behavior: BehaviorSnapshot = {
      durationSeconds,
      attemptNoOnProblem,
      secondsSincePreviousAttempt,
      consecutiveFailuresOnProblem: consecutiveFailures,
      recentVerdictsOnSkill,
      historicalTotalSubmissions,
      historicalAvgDurationSec,
      recent5DurationsSec,
      recent5RangeFormatted,
      submissionsPerDayAvg,
      quickSubmitCountRecent,
      isAnomalyQuickSubmit,
    };

    const matchingSkillSnapshots = allSkillSnapshotsDesc.filter(
      (snap) => snap.skillTag === skillTag && new Date(snap.createdAt).getTime() <= subTimeMs,
    );
    const latestSnapshot = matchingSkillSnapshots[0] || null;
    const previousSnapshot = matchingSkillSnapshots[1] || null;

    let mastery: number;
    let masteryBefore: number;
    let risk: number;
    let riskBefore: number;

    if (latestSnapshot?.masteryScore !== undefined) {
      mastery = Math.round(Number(latestSnapshot.masteryScore) * 10) / 10;
      const skillComponents = this.safeParse(latestSnapshot?.componentsJson);
      masteryBefore = Math.round(
        Number(skillComponents?.masteryBefore ?? previousSnapshot?.masteryScore ?? mastery) * 10,
      ) / 10;
      risk = Math.round(Number(latestSnapshot.riskScore ?? 50) * 10) / 10;
      riskBefore = Math.round(
        Number(skillComponents?.riskBefore ?? previousSnapshot?.riskScore ?? risk) * 10,
      ) / 10;
    } else {
      const chronologicalSkillSubs = [...recentSubsOnSkill].reverse();
      let runningM = 35;
      let runningR = 50;
      let prevM = 35;
      let prevR = 50;
      for (const s of chronologicalSkillSubs) {
        prevM = runningM;
        prevR = runningR;
        const sVerdict = normalizeVerdict(s.result?.verdict || s.status);
        const sIsAc = sVerdict === 'ACCEPTED';
        const sPassed = Number(s.result?.passedCases ?? 0);
        const sTotal = Number(s.result?.totalCases ?? 0);
        const sRatio = sTotal > 0 ? sPassed / sTotal : sIsAc ? 1 : 0;
        if (sIsAc) {
          runningM = Math.min(98, runningM + (100 - runningM) * 0.22);
          runningR = Math.max(8, runningR * 0.72);
        } else {
          const drop = (1 - sRatio * 0.5) * 3.5;
          runningM = Math.max(5, runningM - drop);
          runningR = Math.min(95, runningR + (100 - runningR) * 0.14);
        }
      }
      mastery = Math.round(runningM * 10) / 10;
      masteryBefore = Math.round(prevM * 10) / 10;
      risk = Math.round(runningR * 10) / 10;
      riskBefore = Math.round(prevR * 10) / 10;
    }

    const masteryDelta = Math.round((mastery - masteryBefore) * 10) / 10;
    const riskDelta = Math.round((risk - riskBefore) * 10) / 10;

    const learnerModel = this.extractLearnerModelSnapshot(
      studentEvalRecord?.evaluationJson,
      studentEvalRecord?.version,
      studentEvalRecord?.processedSubmissions,
    );

    return {
      submission: {
        submissionId,
        problemId,
        problemTitle: problem?.title || 'Bài tập lập trình',
        problemDescription: problem?.description || '',
        problemPoints: problem?.points ?? 10,
        skillTag,
        language: subRecord?.language || 'cpp',
        verdict,
        isAc,
        score,
        passedCases,
        totalCases,
        errorSignature,
        firstFailureDetail,
        compilerOrRuntimeLog: cleanLogs.slice(0, 1500),
        numberedCode,
        rawCode: code,
        isBlankOrTemplateCode,
        diffFromPrevious,
      },
      skillState: {
        mastery,
        risk,
        masteryBefore,
        masteryDelta,
        riskBefore,
        riskDelta,
      },
      behavior,
      learnerModel,
      openIssues: [],
      matchedIssue: null,
      previousOutcome: null,
    };
  }

  public buildLivingMemoryDto(
    snapshot: LearningSnapshot,
    llmLivingMemoryUpdate?: {
      competencyAnalysis?: string;
      currentStyle?: string;
      attentionBadge?: 'TÍCH CỰC' | 'ỔN ĐỊNH' | 'CẦN CHÚ Ý';
      confidencePercent?: number;
      historicalEvidence?: string[];
      trendDescription?: string;
      behaviorInference?: string;
    },
  ): LivingMemoryDto {
    const masteryAfter = snapshot.skillState.mastery ?? 0;
    const masteryBefore = snapshot.skillState.masteryBefore ?? masteryAfter;
    const deltaMastery = snapshot.skillState.masteryDelta ?? Math.round((masteryAfter - masteryBefore) * 10) / 10;

    const riskAfter = snapshot.skillState.risk ?? 0;
    const riskBefore = snapshot.skillState.riskBefore ?? riskAfter;
    const deltaRisk = snapshot.skillState.riskDelta ?? Math.round((riskAfter - riskBefore) * 10) / 10;

    const { verdict, passedCases, totalCases, score, skillTag, isAc } = snapshot.submission;
    const casesStr = totalCases > 0 ? `${passedCases}/${totalCases} test cases · ` : '';
    const eventPerformanceLabel = isAc
      ? `AC (${casesStr}${score}/100đ)`
      : `${verdict} (${casesStr}${score}/100đ)`;

    const currDur = snapshot.behavior.durationSeconds ?? 0;
    const avgDur = snapshot.behavior.historicalAvgDurationSec ?? 0;
    const recentRange =
      snapshot.behavior.recent5RangeFormatted ||
      (currDur > 0 ? `${this.formatDurationVi(currDur)}/bài` : 'Chưa đủ dữ liệu');
    const subsPerDay = snapshot.behavior.submissionsPerDayAvg ?? 0;
    const consecFails = snapshot.behavior.consecutiveFailuresOnProblem ?? 0;
    const histCount = snapshot.behavior.historicalTotalSubmissions ?? 0;

    const defaultCompetencyAnalysis = isAc
      ? masteryAfter >= 70 && riskAfter <= 30
        ? `Sau sự kiện AC này, năng lực tích lũy ở kỹ năng "${skillTag}" tăng từ ${masteryBefore}% lên ${masteryAfter}% (ΔM = ${deltaMastery >= 0 ? '+' : ''}${deltaMastery}%) và rủi ro giảm về ${riskAfter}%. Bạn đã nắm vững nền tảng cốt lõi của kỹ năng này.`
        : `Bài nộp hiện tại đạt AC giúp điểm thành thạo M tăng từ ${masteryBefore}% lên ${masteryAfter}% (ΔM = ${deltaMastery >= 0 ? '+' : ''}${deltaMastery}%). Tuy nhiên chỉ số rủi ro tái phạm vẫn ở mức R = ${riskAfter}% do các lỗi trước đó, cần xác minh thêm mức độ hiểu sâu bản chất.`
      : `Sự kiện ${verdict} (${passedCases}/${totalCases} tests) khiến điểm thành thạo tích lũy ở kỹ năng "${skillTag}" dịch chuyển từ ${masteryBefore}% xuống ${masteryAfter}% (ΔM = ${deltaMastery}%) và chỉ số rủi ro tăng từ ${riskBefore}% lên ${riskAfter}% (ΔR = ${deltaRisk >= 0 ? '+' : ''}${deltaRisk}%).`;

    let inferredStyle = snapshot.learnerModel.learningStyle?.styleName || 'Đang hình thành phong cách';
    let attentionBadge: 'TÍCH CỰC' | 'ỔN ĐỊNH' | 'CẦN CHÚ Ý' = 'ỔN ĐỊNH';
    const totalObservedSessions = histCount + 1;
    let confidencePercent =
      totalObservedSessions <= 1
        ? 35
        : Math.min(95, Math.round(35 + Math.log2(totalObservedSessions + 1) * 14));

    if (consecFails >= 3 && (snapshot.behavior.quickSubmitCountRecent || 0) >= 2) {
      inferredStyle = 'Thử – Sai liên tục (Trial & Error)';
      attentionBadge = 'CẦN CHÚ Ý';
    } else if (snapshot.behavior.isAnomalyQuickSubmit && !isAc) {
      inferredStyle = 'Nộp bài nhanh khi chưa rà soát kỹ (Impulsive Submitter)';
      attentionBadge = 'CẦN CHÚ Ý';
    } else if (isAc && currDur >= 45 && consecFails === 0) {
      inferredStyle = 'Phân tích cẩn trọng & Tự chủ (Reflective Problem Solver)';
      attentionBadge = 'TÍCH CỰC';
    } else if (consecFails >= 2) {
      inferredStyle = 'Kiên trì gỡ lỗi qua từng lần nộp (Persistent Debugger)';
      attentionBadge = 'ỔN ĐỊNH';
    }

    const currDurLabel = currDur > 0 ? this.formatDurationVi(currDur) : 'Chưa ghi nhận';
    const avgDurLabel = avgDur > 0 ? this.formatDurationVi(avgDur) : 'Chưa đủ dữ liệu';

    const defaultHistoricalEvidence: string[] = [];
    defaultHistoricalEvidence.push(
      `Ghi nhận từ ${histCount} bài nộp lịch sử + 1 sự kiện hiện tại trong nhóm (trung bình ${subsPerDay} bài/ngày hoạt động).`,
    );
    if (consecFails > 0) {
      defaultHistoricalEvidence.push(
        `${consecFails} lần nộp chưa đạt liên tiếp trên bài "${snapshot.submission.problemTitle}" (chuỗi kết quả kỹ năng gần đây: ${snapshot.behavior.recentVerdictsOnSkill.slice(0, 5).join(' → ') || verdict}).`,
      );
    } else {
      defaultHistoricalEvidence.push(
        `Chuỗi kết quả gần đây trên kỹ năng "${skillTag}": ${snapshot.behavior.recentVerdictsOnSkill.slice(0, 5).join(' → ') || 'ACCEPTED'}.`,
      );
    }
    if (snapshot.matchedIssue) {
      defaultHistoricalEvidence.push(
        `Lỗi "${snapshot.matchedIssue.issueKey}" đã xuất hiện ${snapshot.matchedIssue.occurrences} lần trong lịch sử học tập kỹ năng này.`,
      );
    } else if (avgDur > 0) {
      defaultHistoricalEvidence.push(
        `Thời gian thực hiện 5 bài gần nhất dao động trong khoảng ${recentRange} (trung bình lịch sử: ${avgDurLabel}).`,
      );
    }

    const defaultTrend =
      snapshot.previousOutcome?.evaluation?.outcome === 'RESOLVED' || snapshot.previousOutcome?.evaluation?.outcome === 'IMPROVING'
        ? 'Xu hướng tích cực: Bạn đã tiếp thu phản hồi từ sự kiện trước để cải thiện kết quả bài nộp.'
        : consecFails >= 2
          ? 'Xu hướng cần điều chỉnh: Nhiều lần nộp liên tiếp chưa thay đổi triệt để nguyên nhân lỗi gốc.'
          : 'Xu hướng ổn định: Đang tích lũy thêm dữ kiện qua từng bài tập kỹ năng.';

    const defaultBehaviorInference = snapshot.behavior.isAnomalyQuickSubmit
      ? `Thời gian thực hiện lần này là ${currDurLabel}, ngắn hơn đáng kể so với mức trung bình lịch sử của bạn (${avgDurLabel}) và dải 5 bài gần nhất (${recentRange}). Bạn nên dành thêm thời gian phân tích kỹ điều kiện biên trước khi gửi bài.`
      : currDur > 0 && avgDur > 0
        ? `Thời gian thực hiện lần này là ${currDurLabel} so với mức trung bình lịch sử ${avgDurLabel} (5 bài gần nhất: ${recentRange}, mật độ trung bình ${subsPerDay} bài/ngày). Nhịp độ làm bài phản ánh quá trình tương tác thực tế của bạn trên bài tập này.`
        : `Hệ thống đang ghi nhận dữ liệu thời gian và mật độ nộp bài thực tế của bạn (${subsPerDay} bài/ngày) để đối chiếu nhịp độ học tập.`;

    return {
      version: (snapshot.learnerModel.version || histCount) + 1,
      syncedHistoricalCount: histCount,
      includesCurrentEvent: true,
      lastSyncedAt: new Date().toISOString(),
      status: 'SYNCED',
      skillMastery: {
        skillTag,
        masteryBefore,
        masteryAfter,
        deltaMastery,
        riskBefore,
        riskAfter,
        deltaRisk,
        eventPerformanceLabel,
        competencyAnalysis: llmLivingMemoryUpdate?.competencyAnalysis || defaultCompetencyAnalysis,
      },
      learningStyle: {
        currentStyle: llmLivingMemoryUpdate?.currentStyle || inferredStyle,
        attentionBadge: llmLivingMemoryUpdate?.attentionBadge || attentionBadge,
        confidencePercent: llmLivingMemoryUpdate?.confidencePercent ?? confidencePercent,
        historicalEvidence:
          Array.isArray(llmLivingMemoryUpdate?.historicalEvidence) && llmLivingMemoryUpdate.historicalEvidence.length >= 2
            ? llmLivingMemoryUpdate.historicalEvidence
            : defaultHistoricalEvidence,
        trendDescription: llmLivingMemoryUpdate?.trendDescription || defaultTrend,
        disclaimer: 'Đây là nhận định xác suất dựa trên dữ liệu lịch sử nộp bài, không phải kết luận cố định về tính cách người học.',
      },
      behaviorAndPace: {
        observedMetrics: {
          currentDurationSec: currDur,
          currentDurationFormatted: currDurLabel,
          historicalAvgDurationSec: avgDur,
          historicalAvgDurationFormatted: avgDurLabel,
          recent5RangeFormatted: recentRange,
          submissionsPerDayAvg: subsPerDay,
          consecutiveAttemptsOnProblem: snapshot.behavior.attemptNoOnProblem,
        },
        agentInference: llmLivingMemoryUpdate?.behaviorInference || defaultBehaviorInference,
      },
    };
  }

  private buildPriorTrajectorySnapshot(params: {
    submissionId: string;
    problemTitle: string;
    currentVerdict: string;
    currentIsAc: boolean;
    currentPassedCases: number | null;
    currentTotalCases: number | null;
    currentErrorSignature: string;
    recentSubsOnProblem: any[];
    pastDecisions: any[];
    previousOutcome: any;
  }): PriorTrajectorySnapshot {
    const {
      submissionId,
      problemTitle,
      currentVerdict,
      currentIsAc,
      currentPassedCases,
      currentTotalCases,
      currentErrorSignature,
      recentSubsOnProblem,
      pastDecisions,
      previousOutcome,
    } = params;

    const priorSubsDesc = (recentSubsOnProblem || []).filter((s: any) => s.id !== submissionId);
    const priorSubsAsc = [...priorSubsDesc].reverse();

    const decisionBySubId = new Map<string, any>();
    for (const dec of pastDecisions || []) {
      const ev = this.safeParse(dec?.evidenceJson) || dec?.rawEvidence || null;
      const sid = ev?.submissionId || dec?.triggerContextId;
      if (sid && !decisionBySubId.has(sid)) {
        decisionBySubId.set(sid, { dec, ev });
      }
    }

    let hadPriorAcOnProblem = false;
    let lastAcSubmissionId: string | null = null;
    let lastAcAttemptNo: number | null = null;
    let consecutiveFailuresAfterAc = 0;
    let totalPriorMatches = 0;

    const allPriorDigests: PriorAgentEpisodeDigest[] = priorSubsAsc.map((s: any, idx: number) => {
      const attemptNo = idx + 1;
      const vNorm = normalizeVerdict(s.result?.verdict || s.status || 'UNKNOWN');
      const isSubAc = vNorm === 'ACCEPTED' || vNorm === 'AC';
      const matched = decisionBySubId.get(s.id);
      const dec = matched?.dec;
      const ev = matched?.ev;
      const diagReport = ev?.diagnosisReport || ev?.diagnosis || null;
      const sig = isSubAc
        ? 'ac.verified'
        : inferCanonicalIssueKey({
            verdict: vNorm,
            compilerLog: s.result?.detailedLogs || s.compilerLog || ev?.compilerOrRuntimeLog || '',
            code: s.code || '',
            fallbackIssueKey: diagReport?.primaryIssueKey || ev?.errorSignature || null,
          });

      if (isSubAc) {
        hadPriorAcOnProblem = true;
        lastAcSubmissionId = s.id;
        lastAcAttemptNo = attemptNo;
        consecutiveFailuresAfterAc = 0;
      } else {
        if (hadPriorAcOnProblem) {
          consecutiveFailuresAfterAc += 1;
        }
        if (!currentIsAc && isSameError(sig, currentErrorSignature)) {
          totalPriorMatches += 1;
        }
      }

      const outcomeParsed = this.safeParse(dec?.outcomeJson);
      const passedCasesVal =
        typeof s.result?.passedCases === 'number'
          ? s.result.passedCases
          : typeof s.passedTests === 'number'
            ? s.passedTests
            : typeof ev?.passedCases === 'number'
              ? ev.passedCases
              : null;
      const totalCasesVal =
        typeof s.result?.totalCases === 'number'
          ? s.result.totalCases
          : typeof s.totalTests === 'number'
            ? s.totalTests
            : typeof ev?.totalCases === 'number'
              ? ev.totalCases
              : null;

      return {
        attemptNo,
        submissionId: s.id,
        verdict: vNorm,
        passedCases: passedCasesVal,
        totalCases: totalCasesVal,
        errorSignature: sig,
        agentPrimaryIssue: diagReport?.primaryIssueKey || sig,
        agentDiagnosisSummary:
          dec?.diagnosis ||
          diagReport?.impact ||
          diagReport?.diagnosisSummary ||
          (isSubAc
            ? `Đã vượt qua toàn bộ bộ test bài "${problemTitle}".`
            : `Gặp lỗi ${vNorm} (${sig}).`),
        agentPlanSummary:
          dec?.planSummary ||
          ev?.planSummary ||
          diagReport?.whyStrategyChanged ||
          '',
        strategyLevel: dec?.strategyLevel || dec?.level || 'L1',
        outcomeToNext: outcomeParsed?.outcome || dec?.outcomeStatus || null,
        createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : '',
      };
    });

    if (!currentIsAc && hadPriorAcOnProblem) {
      consecutiveFailuresAfterAc += 1;
    }

    let sameErrorStreakCount = currentIsAc ? 0 : 1;
    if (!currentIsAc) {
      for (let i = allPriorDigests.length - 1; i >= 0; i--) {
        const ep = allPriorDigests[i];
        if (ep.verdict !== 'ACCEPTED' && ep.verdict !== 'AC' && isSameError(ep.errorSignature, currentErrorSignature)) {
          sameErrorStreakCount += 1;
        } else {
          break;
        }
      }
    }

    const totalOccurrencesOfCurrentError = currentIsAc ? 0 : totalPriorMatches + 1;
    const recentEpisodes = allPriorDigests.slice(-5);

    const lines: string[] = [];
    const currentAttemptNo = allPriorDigests.length + 1;
    lines.push(
      `- Bài tập "${problemTitle}": Đang ở lần nộp thứ #${currentAttemptNo} trên bài này (Kết quả hiện tại: ${currentVerdict}${currentPassedCases !== null && currentTotalCases !== null ? ` ${currentPassedCases}/${currentTotalCases} tests` : ''}, mã lỗi chuẩn hóa: "${currentErrorSignature}").`,
    );

    if (hadPriorAcOnProblem && !currentIsAc) {
      lines.push(
        `- CẢNH BÁO SỤT GIẢM SAU AC: Người học ĐÃ TỪNG ĐẠT AC ở lần nộp #${lastAcAttemptNo} trên bài này, nhưng sau đó nộp sai ${consecutiveFailuresAfterAc} lần liên tiếp tính cả lần hiện tại. Tuyệt đối KHÔNG nhận xét là "đang tiến bộ" khi người học đang thử nghiệm lại và liên tục gặp lỗi sau lần AC.`,
      );
    } else if (!currentIsAc && sameErrorStreakCount >= 2) {
      lines.push(
        `- LẶP LẠI CÙNG GỐC LỖI: Người học đang gặp lại chính xác lỗi "${currentErrorSignature}" ${sameErrorStreakCount} lần liên tiếp (tổng cộng lần thứ #${totalOccurrencesOfCurrentError} trên bài này). Cần đối chiếu trực tiếp với lời khuyên ở lần nộp liền trước để chỉ rõ vì sao lỗi cũ vẫn chưa được khắc phục.`,
      );
    } else if (!currentIsAc && allPriorDigests.length > 0) {
      const lastEp = allPriorDigests[allPriorDigests.length - 1];
      const evalOutcome = previousOutcome?.evaluation?.outcome || 'NO_CHANGE';
      lines.push(
        `- ĐỐI CHIẾU VỚI LẦN NỘP LIỀN TRƯỚC (#${lastEp.attemptNo}): Lần trước kết quả là ${lastEp.verdict} (${lastEp.errorSignature}) → Lần này là ${currentVerdict} (${currentErrorSignature}). Đánh giá chuyển biến thực tế: ${evalOutcome}.`,
      );
    }

    if (recentEpisodes.length > 0) {
      lines.push(`- NHẬT KÝ NHẬN XÉT & CAN THIỆP CỦA AGENT Ở CÁC LẦN NỘP TRƯỚC (từ cũ đến mới):`);
      for (const ep of recentEpisodes) {
        const testStr =
          ep.passedCases !== null && ep.totalCases !== null ? ` (${ep.passedCases}/${ep.totalCases} tests)` : '';
        lines.push(
          `  + [Lần #${ep.attemptNo} | ${ep.verdict}${testStr} | Mã lỗi: ${ep.errorSignature} | Chiến lược ${ep.strategyLevel}]: Chẩn đoán trước đó của Agent: "${ep.agentDiagnosisSummary}"${ep.agentPlanSummary ? ` | Mục tiêu đã giao: "${ep.agentPlanSummary}"` : ''}.`,
        );
      }
    }

    return {
      episodes: recentEpisodes,
      hadPriorAcOnProblem,
      lastAcSubmissionId,
      consecutiveFailuresAfterAc,
      sameErrorStreakCount,
      totalOccurrencesOfCurrentError,
      narrativeDigest: lines.join('\n'),
    };
  }

  private async loadOpenIssues(
    groupId: string,
    studentId: string,
    skillTag: string,
  ): Promise<OpenIssueSnapshot[]> {
    try {
      const records = await this.db.learnerIssue.findMany({
        where: {
          groupId,
          studentId,
          skillTag,
          status: { in: ['OPEN', 'IMPROVING', 'RECURRED'] },
        },
        orderBy: { lastSeenAt: 'desc' },
        take: 5,
      });

      return records.map((r: any) => ({
        issueKey: r.issueKey,
        errorSignature: r.errorSignature,
        errorType: r.errorType,
        concept: r.concept,
        status: r.status,
        strategyLevel: r.strategyLevel,
        occurrences: r.occurrences,
        lastSeenAt: r.lastSeenAt ? new Date(r.lastSeenAt).toISOString() : '',
      }));
    } catch (e: any) {
      this.logger.warn(`[Perception] Lỗi đọc learner_issues: ${e.message}`);
      return [];
    }
  }

  private extractLearnerModelSnapshot(
    rawJson?: string | null,
    version?: number,
    processedSubmissions?: number,
  ): LearnerModelSnapshot {
    if (!rawJson) return { available: false, version: version || 0, processedSubmissions: processedSubmissions || 0 };
    try {
      const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      const lm = parsed?.learnerModeling;
      if (!lm) return { available: false, version: version || 0, processedSubmissions: processedSubmissions || 0 };

      return {
        available: true,
        version: version || 1,
        processedSubmissions: processedSubmissions || 0,
        competency: lm.currentCompetency
          ? {
              masteryLevelLabel: lm.currentCompetency.masteryLevelLabel,
              averageMastery: lm.currentCompetency.averageMastery,
              averageRisk: lm.currentCompetency.averageRisk,
              highestRiskSkill: lm.currentCompetency.highestRiskSkill,
              summary: lm.currentCompetency.summary,
            }
          : undefined,
        learningStyle: lm.learningStyle
          ? {
              styleName: lm.learningStyle.styleName,
              submissionHabit: lm.learningStyle.submissionHabit,
              debuggingBehavior: lm.learningStyle.debuggingBehavior,
            }
          : undefined,
        behaviorAndPace: lm.behaviorAndPace
          ? {
              learningPaceLabel: lm.behaviorAndPace.learningPaceLabel,
              avgTimePerSubmissionFormatted: lm.behaviorAndPace.avgTimePerSubmissionFormatted,
              practiceRhythm: lm.behaviorAndPace.practiceRhythm,
              frequentErrorsAnalysis: lm.behaviorAndPace.frequentErrorsAnalysis,
            }
          : undefined,
        trend: parsed.trend,
      };
    } catch {
      return { available: false, version: version || 0, processedSubmissions: processedSubmissions || 0 };
    }
  }

  private safeParse(raw?: string | null): any {
    if (!raw) return null;
    try {
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return null;
    }
  }
}
