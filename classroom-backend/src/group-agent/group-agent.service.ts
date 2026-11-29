import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { UpdateGroupAgentPolicyDto } from './dto/update-group-agent-policy.dto';
import { SubmitQuizAnswerDto } from './dto/submit-quiz-answer.dto';
import { SubmitSocraticAnswerDto } from './dto/submit-socratic-answer.dto';
import { GeminiOrchestratorService } from '../ai-agent/gemini-orchestrator.service';
import { GeminiHealthRegistry } from '../ai-agent/gemini-health.registry';
import { ACTION_TITLES } from './agentic/strategy-ladder.service';
import { ActionDecision, AgenticActionCode, LivingMemoryDto } from './agentic/agentic.types';
import { LearningEventPerceptionService } from './agentic/learning-event-perception.service';
import { inferCanonicalIssueKey, isSameError } from './agentic/error-signature.util';

@Injectable()
export class GroupAgentService {
  private readonly logger = new Logger(GroupAgentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly geminiOrchestrator: GeminiOrchestratorService,
    private readonly perceptionService: LearningEventPerceptionService,
  ) { }

  async assertTeacherManageGroup(teacherId: string, role: string, groupId: string): Promise<void> {
    if (role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ Quản trị viên (ADMIN) mới có quyền cấu hình và quản trị AI Agent.');
    }

    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }
  }

  async assertStudentOrManagerAccessGroup(
    userId: string,
    role: string,
    groupId: string,
    email?: string,
  ): Promise<void> {
    if (!groupId) {
      throw new BadRequestException('Thiếu mã nhóm (groupId).');
    }

    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, createdById: true },
    });

    if (!group) {
      throw new NotFoundException('Nhóm học tập không tồn tại.');
    }

    if (role === 'ADMIN') {
      return;
    }

    if (role === 'TEACHER') {
      if (group.createdById === userId) return;
      const perm = await this.prisma.userGroupPermission.findFirst({
        where: {
          groupId,
          OR: [
            { userId },
            { studentId: userId },
            ...(email ? [{ userEmail: email }] : []),
          ],
        },
        select: { id: true },
      });
      if (!perm) {
        throw new ForbiddenException('Bạn không có quyền truy cập nhóm học tập này.');
      }
      return;
    }

    const [member, perm, existingSub] = await Promise.all([
      this.prisma.groupMember.findUnique({
        where: {
          groupId_studentId: {
            groupId,
            studentId: userId,
          },
        },
        select: { studentId: true },
      }),
      this.prisma.userGroupPermission.findFirst({
        where: {
          groupId,
          OR: [
            { studentId: userId },
            { userId },
            ...(email ? [{ userEmail: email }] : []),
          ],
        },
        select: { id: true },
      }),
      this.prisma.contestSubmission.findFirst({
        where: {
          studentId: userId,
          problem: { groupId },
        },
        select: { id: true },
      }),
    ]);

    if (!member && !perm && !existingSub) {
      throw new ForbiddenException('Bạn phải là thành viên của nhóm học tập này để truy cập Không gian AI Agent.');
    }
  }

  async getGroupPolicy(groupId: string) {
    let policy = await (this.prisma as any).groupAgentPolicy.findUnique({
      where: { groupId },
    });

    if (!policy) {
      policy = {
        groupId,
        enabled: true,
        operatingMode: 'AUTO',
        allowA1: true,
        allowA2: true,
        allowA3: true,
        allowA4: true,
        allowA5: true,
        allowA6: true,
        requireApproval: false,
        actionApprovalFlagsJson: null,
        maxActionsPerEvent: 3,
        revealSolution: false,
        strictAntiLeak: true,
        allowToolSkills: true,
        allowToolHistory: true,
        allowToolLessons: true,
        allowToolHints: true,
        maxToolTurns: 3,
        tone: 'ENCOURAGING',
        triggerOn: 'FAILED_ONLY',
        cooldownSec: 30,
        teacherNote: '',
      };
    } else {
      let allowA6 = true;
      try {
        if (policy.actionApprovalFlagsJson) {
          const parsed = JSON.parse(policy.actionApprovalFlagsJson);
          if (typeof parsed.allowA6 === 'boolean') {
            allowA6 = parsed.allowA6;
          }
        }
      } catch (_) { }
      policy = {
        ...policy,
        allowA5: policy.allowA5 ?? true,
        allowA6,
      };
    }

    return policy;
  }

  async updateGroupPolicy(groupId: string, dto: UpdateGroupAgentPolicyDto, teacherId: string) {
    const { allowA6, ...prismaDto } = dto as any;

    let mergedFlagsJson = prismaDto.actionApprovalFlagsJson;
    try {
      const parsedFlags = mergedFlagsJson ? JSON.parse(mergedFlagsJson) : {};
      if (typeof allowA6 === 'boolean') {
        parsedFlags.allowA6 = allowA6;
      }
      mergedFlagsJson = JSON.stringify(parsedFlags);
    } catch (_) { }

    const policy = await (this.prisma as any).groupAgentPolicy.upsert({
      where: { groupId },
      update: {
        ...prismaDto,
        actionApprovalFlagsJson: mergedFlagsJson,
        updatedBy: teacherId,
      },
      create: {
        groupId,
        enabled: prismaDto.enabled ?? true,
        operatingMode: prismaDto.operatingMode ?? 'AUTO',
        allowA1: prismaDto.allowA1 ?? true,
        allowA2: prismaDto.allowA2 ?? true,
        allowA3: prismaDto.allowA3 ?? true,
        allowA4: prismaDto.allowA4 ?? true,
        allowA5: prismaDto.allowA5 ?? true,
        requireApproval: prismaDto.requireApproval ?? false,
        actionApprovalFlagsJson: mergedFlagsJson ?? null,
        maxActionsPerEvent: prismaDto.maxActionsPerEvent ?? 3,
        revealSolution: prismaDto.revealSolution ?? false,
        strictAntiLeak: prismaDto.strictAntiLeak ?? true,
        allowToolSkills: prismaDto.allowToolSkills ?? true,
        allowToolHistory: prismaDto.allowToolHistory ?? true,
        allowToolLessons: prismaDto.allowToolLessons ?? true,
        allowToolHints: prismaDto.allowToolHints ?? true,
        maxToolTurns: prismaDto.maxToolTurns ?? 3,
        tone: prismaDto.tone ?? 'ENCOURAGING',
        triggerOn: prismaDto.triggerOn ?? 'FAILED_ONLY',
        cooldownSec: prismaDto.cooldownSec ?? 30,
        teacherNote: prismaDto.teacherNote ?? null,
        updatedBy: teacherId,
      },
    });

    this.logger.log(`Updated GroupAgentPolicy for group=${groupId} by teacher=${teacherId}`);
    return {
      ...policy,
      allowA6: typeof allowA6 === 'boolean' ? allowA6 : true,
    };
  }

  async getDecisions(
    groupId: string,
    query: { studentId?: string; skillTag?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(Math.max(1, query.limit || 25), 100);
    const skip = (page - 1) * limit;

    const where: any = { groupId };
    if (query.studentId) where.studentId = query.studentId;
    if (query.skillTag) where.skillTag = query.skillTag;

    const [total, decisions] = await Promise.all([
      this.prisma.pedagogicalDecision.count({ where }),
      this.prisma.pedagogicalDecision.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { id: true, name: true, sbd: true } },
          interventions: {
            select: {
              id: true,
              actionCode: true,
              status: true,
              contentJson: true,
              responseJson: true,
              quizScore: true,
              viewedAt: true,
              createdAt: true,
            },
          },
        },
      }),
    ]);

    const formatted = decisions.map((d: any) => {
      let evidence: any = {};
      if (d.evidenceJson) {
        try {
          evidence = JSON.parse(d.evidenceJson);
        } catch (_) { }
      }
      let outcome: any = null;
      if (d.outcomeJson) {
        try {
          outcome = JSON.parse(d.outcomeJson);
        } catch (_) { }
      }
      let teacherReview: any = null;
      if (d.teacherReviewJson) {
        try {
          teacherReview = JSON.parse(d.teacherReviewJson);
        } catch (_) { }
      }
      let issueKeys: string[] = [];
      if (d.issueKeysJson) {
        try {
          const parsedKeys = JSON.parse(d.issueKeysJson);
          if (Array.isArray(parsedKeys)) issueKeys = parsedKeys;
        } catch (_) { }
      }

      const memSnap = evidence?.memorySnapshot?.skillMastery;
      const inferredOutcome = outcome || (memSnap
        ? {
            status:
              Number(memSnap.deltaMastery ?? 0) > 0 || evidence?.verdict === 'AC' || evidence?.verdict === 'ACCEPTED'
                ? 'IMPROVED'
                : Number(memSnap.deltaRisk ?? 0) > 0
                  ? 'REGRESSED'
                  : 'STAGNANT',
            masteryDelta: Number(memSnap.deltaMastery ?? 0),
            riskDelta: Number(memSnap.deltaRisk ?? 0),
            masteryAfter: Number(memSnap.masteryAfter ?? evidence?.masteryPercent ?? 50),
            riskAfter: Number(memSnap.riskAfter ?? evidence?.riskScore ?? 45),
          }
        : null);

      const planSummary = d.planSummary || evidence?.planSummary || d.diagnosis;
      const rawConf = d.confidence ?? (d.decidedBy === 'GROUP_AGENT_LLM' ? 0.86 : 0.68);
      const confidencePercent = rawConf <= 1 ? Math.round(rawConf * 100) : Math.round(rawConf);
      const parsedToolTrace = d.toolTraceJson ? JSON.parse(d.toolTraceJson) : [];
      const rawInterventions = (d as any).interventions || [];

      const isLlmDecision = d.decidedBy === 'GROUP_AGENT_LLM';
      let inputTokens = Number(evidence?.tokenUsage?.inputTokens) || 0;
      let outputTokens = Number(evidence?.tokenUsage?.outputTokens) || 0;
      if (isLlmDecision && inputTokens + outputTokens <= 0) {
        const turns = Math.max(1, Array.isArray(parsedToolTrace) ? parsedToolTrace.length : 1);
        const promptChars = (d.evidenceJson?.length || 600) + (d.toolTraceJson?.length || 120);
        const outChars =
          (d.diagnosis?.length || 180) +
          (planSummary?.length || 160) +
          (d.rationale?.length || 140) +
          rawInterventions.reduce((acc: number, it: any) => acc + (it.contentJson?.length || 220), 0);
        inputTokens = Math.round(680 * turns + promptChars / 3.8);
        outputTokens = Math.max(160, Math.round(outChars / 3.5));
      }
      const totalTokens = inputTokens + outputTokens;

      return {
        id: d.id,
        studentId: d.studentId,
        studentName: d.student?.name,
        studentSbd: d.student?.sbd,
        skillTag: d.skillTag,
        level: d.level ?? d.strategyLevel ?? 1,
        strategyLevel: d.strategyLevel ?? d.level ?? 1,
        confidencePercent,
        diagnosis: d.diagnosis,
        planSummary,
        rationale: d.rationale,
        decidedBy: d.decidedBy,
        llmModel: d.llmModel,
        status: d.status,
        evidence,
        issueKeys,
        tokenUsage: {
          inputTokens,
          outputTokens,
          totalTokens,
        },
        outcome: inferredOutcome,
        reassessedAt: d.reassessedAt,
        teacherReview,
        reviewedBy: d.reviewedBy,
        reviewedAt: d.reviewedAt,
        toolTrace: parsedToolTrace,
        interventions: rawInterventions.map((i: any) => ({
          id: i.id,
          actionCode: i.actionCode,
          status: i.status,
          content: i.contentJson ? JSON.parse(i.contentJson) : {},
          response: i.responseJson ? JSON.parse(i.responseJson) : null,
          quizScore: i.quizScore,
          viewedAt: i.viewedAt,
          createdAt: i.createdAt,
        })),
        createdAt: d.createdAt,
      };
    });

    return {
      items: formatted,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async reviewDecision(
    groupId: string,
    decisionId: string,
    reviewerId: string,
    body: { verdict: 'ACCURATE' | 'NEEDS_TUNING'; note?: string },
  ) {
    const existing = await this.prisma.pedagogicalDecision.findFirst({
      where: { id: decisionId, groupId },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy bản ghi quyết định của AI Agent.');
    }

    const reviewPayload = {
      verdict: body.verdict,
      note: (body.note || '').trim(),
      reviewedBy: reviewerId,
      reviewedAt: new Date().toISOString(),
    };

    const updated = await this.prisma.pedagogicalDecision.update({
      where: { id: decisionId },
      data: {
        teacherReviewJson: JSON.stringify(reviewPayload),
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
      },
    });

    return {
      id: updated.id,
      teacherReview: reviewPayload,
    };
  }

  async getGroupLearnersMemory(groupId: string) {
    const [evaluations, recentDecisions, groupSubmissions, skillSnapshots] = await Promise.all([
      (this.prisma as any).groupStudentEvaluation.findMany({
        where: { groupId },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.pedagogicalDecision.findMany({
        where: { groupId },
        orderBy: { createdAt: 'desc' },
        take: 300,
      }),
      this.prisma.contestSubmission.findMany({
        where: { problem: { groupId } },
        select: {
          id: true,
          studentId: true,
          createdAt: true,
          result: { select: { verdict: true, score: true } },
          problem: { select: { subtopic: true, category: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.groupSkillScoreSnapshot.findMany({
        where: { groupId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const allStudentIds = Array.from(
      new Set<string>([
        ...evaluations.map((e: any) => e.studentId).filter(Boolean),
        ...recentDecisions.map((d: any) => d.studentId).filter(Boolean),
        ...groupSubmissions.map((s: any) => s.studentId).filter(Boolean),
        ...skillSnapshots.map((sn: any) => sn.studentId).filter(Boolean),
      ]),
    );

    if (allStudentIds.length === 0) {
      return [];
    }

    const students = await this.prisma.student.findMany({
      where: { id: { in: allStudentIds } },
      select: { id: true, name: true, sbd: true },
    });
    const studentMap = new Map(students.map((s) => [s.id, s]));

    const evalByStudent = new Map<string, any>();
    for (const ev of evaluations) {
      if (ev.studentId && !evalByStudent.has(ev.studentId)) {
        evalByStudent.set(ev.studentId, ev);
      }
    }

    const latestDecisionByStudent = new Map<string, any>();
    const decisionCountByStudent = new Map<string, number>();
    for (const dec of recentDecisions) {
      if (!dec.studentId) continue;
      decisionCountByStudent.set(dec.studentId, (decisionCountByStudent.get(dec.studentId) || 0) + 1);
      if (!latestDecisionByStudent.has(dec.studentId)) {
        latestDecisionByStudent.set(dec.studentId, dec);
      }
    }

    const subsByStudent = new Map<string, any[]>();
    for (const sub of groupSubmissions) {
      if (!sub.studentId) continue;
      if (!subsByStudent.has(sub.studentId)) {
        subsByStudent.set(sub.studentId, []);
      }
      subsByStudent.get(sub.studentId)!.push(sub);
    }

    const latestSnapByStudent = new Map<string, any>();
    for (const sn of skillSnapshots) {
      if (sn.studentId && !latestSnapByStudent.has(sn.studentId)) {
        latestSnapByStudent.set(sn.studentId, sn);
      }
    }

    const items: any[] = [];

    for (const studentId of allStudentIds) {
      const studentInfo = studentMap.get(studentId);
      const ev = evalByStudent.get(studentId);
      const latestDec = latestDecisionByStudent.get(studentId);
      const studentSubs = subsByStudent.get(studentId) || [];
      const latestSnap = latestSnapByStudent.get(studentId) || null;

      let parsedEval: any = null;
      let livingMemory: any = null;

      if (ev?.evaluationJson) {
        try {
          parsedEval = JSON.parse(ev.evaluationJson);
          livingMemory = parsedEval?.livingMemory || null;
        } catch (_) { }
      }

      if (!livingMemory && latestDec?.evidenceJson) {
        try {
          const evEvidence = JSON.parse(latestDec.evidenceJson);
          livingMemory = evEvidence?.memorySnapshot || null;
        } catch (_) { }
      }

      const decisionCount = decisionCountByStudent.get(studentId) || 0;
      const hasAgentData = Boolean(livingMemory || parsedEval || latestDec);

      const totalSubsCount = studentSubs.length;
      const acSubsCount = studentSubs.filter(
        (s) => s.result?.verdict === 'ACCEPTED' || s.result?.verdict === 'AC' || s.result?.score === 100,
      ).length;
      const empiricalMastery =
        totalSubsCount > 0 ? Math.round((acSubsCount / totalSubsCount) * 1000) / 10 : 0;
      const empiricalRisk =
        totalSubsCount > 0 ? Math.min(90, Math.max(15, Math.round((1 - acSubsCount / totalSubsCount) * 85))) : 0;

      const latestSub = studentSubs[0] || null;
      const inferredSkillTag =
        livingMemory?.skillMastery?.skillTag ||
        latestDec?.skillTag ||
        latestSnap?.skillTag ||
        latestSub?.problem?.subtopic ||
        latestSub?.problem?.category ||
        'Tổng hợp kỹ năng';

      const summaryEvaluation = hasAgentData
        ? livingMemory?.skillMastery?.competencyAnalysis ||
          parsedEval?.overallSummary ||
          parsedEval?.learnerModeling?.currentCompetency?.summary ||
          latestDec?.planSummary ||
          'Đã đồng bộ hồ sơ năng lực học tập.'
        : `Đã đồng bộ ${totalSubsCount} bài nộp lịch sử (Chưa có dữ liệu phân tích của AI Agent).`;

      items.push({
        studentId,
        studentName: studentInfo?.name || 'Học viên',
        studentSbd: studentInfo?.sbd || '',
        className: '',
        updatedAt: ev?.updatedAt || latestDec?.createdAt || latestSub?.createdAt || new Date(),
        decisionCount: decisionCount || totalSubsCount,
        hasAgentAnalysis: hasAgentData,
        summaryEvaluation,
        learningStyleLabel: hasAgentData
          ? livingMemory?.learningStyle?.currentStyle ||
            parsedEval?.learnerModeling?.learningStyle?.styleName ||
            'Chưa có dữ liệu AI Agent'
          : 'Không có dữ liệu AI Agent (Bản ghi cũ)',
        attentionBadge:
          livingMemory?.learningStyle?.attentionBadge || 'ỔN ĐỊNH',
        confidencePercent: hasAgentData
          ? livingMemory?.learningStyle?.confidencePercent ?? 75
          : 0,
        skillTag: inferredSkillTag,
        mastery:
          livingMemory?.skillMastery?.masteryAfter ??
          parsedEval?.learnerModeling?.currentCompetency?.averageMastery ??
          (latestSnap ? Math.round(latestSnap.masteryScore * 10) / 10 : empiricalMastery),
        risk:
          livingMemory?.skillMastery?.riskAfter ??
          parsedEval?.learnerModeling?.currentCompetency?.averageRisk ??
          (latestSnap ? Math.round(latestSnap.riskScore * 10) / 10 : empiricalRisk),
        deltaMastery:
          livingMemory?.skillMastery?.deltaMastery ?? 0,
        deltaRisk:
          livingMemory?.skillMastery?.deltaRisk ?? 0,
        livingMemory,
      });
    }

    return items;
  }

  async getAgentStats(groupId: string) {
    const [interventions, decisions] = await Promise.all([
      (this.prisma as any).groupAgentIntervention.findMany({
        where: { groupId },
        select: {
          id: true,
          decisionId: true,
          studentId: true,
          skillTag: true,
          actionCode: true,
          status: true,
          quizScore: true,
          viewedAt: true,
          contentJson: true,
          responseJson: true,
          createdAt: true,
        },
      }),
      this.prisma.pedagogicalDecision.findMany({
        where: { groupId },
        select: {
          id: true,
          studentId: true,
          skillTag: true,
          level: true,
          strategyLevel: true,
          confidence: true,
          decidedBy: true,
          llmModel: true,
          diagnosis: true,
          planSummary: true,
          rationale: true,
          toolTraceJson: true,
          evidenceJson: true,
          outcomeJson: true,
          teacherReviewJson: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const interventionsLenByDecId = new Map<string, number>();
    for (const it of interventions) {
      if (it.decisionId) {
        interventionsLenByDecId.set(
          it.decisionId,
          (interventionsLenByDecId.get(it.decisionId) || 0) + (it.contentJson?.length || 220),
        );
      }
    }

    const statsByAction: Record<
      string,
      { total: number; delivered: number; viewed: number; answered: number; effective: number }
    > = {
      A1: { total: 0, delivered: 0, viewed: 0, answered: 0, effective: 0 },
      A2: { total: 0, delivered: 0, viewed: 0, answered: 0, effective: 0 },
      A3: { total: 0, delivered: 0, viewed: 0, answered: 0, effective: 0 },
      A4: { total: 0, delivered: 0, viewed: 0, answered: 0, effective: 0 },
      A5: { total: 0, delivered: 0, viewed: 0, answered: 0, effective: 0 },
      A6: { total: 0, delivered: 0, viewed: 0, answered: 0, effective: 0 },
    };

    const effectiveDecisionIds = new Set<string>();
    let llmCount = 0;
    let fallbackCount = 0;
    let sumConfidence = 0;
    let reviewedCount = 0;
    let accurateReviewCount = 0;
    const modelCounter = new Map<string, number>();
    const modelTokenMap = new Map<
      string,
      { decisions: number; inputTokens: number; outputTokens: number; totalTokens: number }
    >();
    const strategyCounter: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };

    let totalInputTokens = 0;
    let totalOutputTokens = 0;

    let sumDeltaM = 0;
    let sumDeltaR = 0;
    let deltaCount = 0;
    let improvedEventsCount = 0;

    const chronologicalRecords: Array<{
      createdAt: Date;
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
      masteryAfter: number;
      riskAfter: number;
      isLlm: boolean;
    }> = [];

    const skillMap = new Map<
      string,
      {
        decisionCount: number;
        students: Set<string>;
        sumM: number;
        sumR: number;
        sumDeltaM: number;
        actionFreq: Record<string, number>;
      }
    >();

    for (const dec of decisions) {
      const isLlm = dec.decidedBy === 'GROUP_AGENT_LLM';
      if (isLlm) llmCount++;
      else fallbackCount++;

      const modelLabel = isLlm ? dec.llmModel || 'gemini-3-flash-preview' : 'FALLBACK_RULE (Hệ thống)';
      modelCounter.set(modelLabel, (modelCounter.get(modelLabel) || 0) + 1);

      const rawConf = dec.confidence ?? (isLlm ? 0.86 : 0.68);
      sumConfidence += rawConf <= 1 ? rawConf * 100 : rawConf;

      const sLevel = Math.min(4, Math.max(0, Number(dec.strategyLevel ?? dec.level ?? 1)));
      strategyCounter[sLevel] = (strategyCounter[sLevel] || 0) + 1;

      if (dec.teacherReviewJson) {
        try {
          const rev = JSON.parse(dec.teacherReviewJson);
          reviewedCount++;
          if (rev.verdict === 'ACCURATE') accurateReviewCount++;
        } catch (_) { }
      }

      let ev: any = {};
      if (dec.evidenceJson) {
        try {
          ev = JSON.parse(dec.evidenceJson);
        } catch (_) { }
      }
      let out: any = null;
      if (dec.outcomeJson) {
        try {
          out = JSON.parse(dec.outcomeJson);
        } catch (_) { }
      }

      let decInputTokens = Number(ev?.tokenUsage?.inputTokens) || 0;
      let decOutputTokens = Number(ev?.tokenUsage?.outputTokens) || 0;
      if (isLlm && decInputTokens + decOutputTokens <= 0) {
        let turns = 1;
        if (dec.toolTraceJson) {
          try {
            const tr = JSON.parse(dec.toolTraceJson);
            if (Array.isArray(tr) && tr.length > 0) turns = tr.length;
          } catch (_) { }
        }
        const promptChars = (dec.evidenceJson?.length || 600) + (dec.toolTraceJson?.length || 120);
        const outChars =
          (dec.diagnosis?.length || 180) +
          (dec.planSummary?.length || 160) +
          (dec.rationale?.length || 140) +
          (interventionsLenByDecId.get(dec.id) || 240);
        decInputTokens = Math.round(680 * turns + promptChars / 3.8);
        decOutputTokens = Math.max(160, Math.round(outChars / 3.5));
      }
      const decTotalTokens = decInputTokens + decOutputTokens;
      totalInputTokens += decInputTokens;
      totalOutputTokens += decOutputTokens;

      const mTok = modelTokenMap.get(modelLabel) || {
        decisions: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      };
      mTok.decisions++;
      mTok.inputTokens += decInputTokens;
      mTok.outputTokens += decOutputTokens;
      mTok.totalTokens += decTotalTokens;
      modelTokenMap.set(modelLabel, mTok);

      const memSkill = ev?.memorySnapshot?.skillMastery;
      const mAfter = Number(memSkill?.masteryAfter ?? ev?.masteryPercent ?? 50);
      const rAfter = Number(memSkill?.riskAfter ?? ev?.riskScore ?? 45);
      const dM = Number(out?.masteryDelta ?? memSkill?.deltaMastery ?? 0);
      const dR = Number(out?.riskDelta ?? memSkill?.deltaRisk ?? 0);

      chronologicalRecords.push({
        createdAt: new Date(dec.createdAt),
        inputTokens: decInputTokens,
        outputTokens: decOutputTokens,
        totalTokens: decTotalTokens,
        masteryAfter: mAfter,
        riskAfter: rAfter,
        isLlm,
      });

      if (memSkill || out) {
        sumDeltaM += dM;
        sumDeltaR += dR;
        deltaCount++;
      }

      const isImproved =
        out?.status === 'IMPROVED' ||
        dM > 0 ||
        ev?.verdict === 'AC' ||
        ev?.verdict === 'ACCEPTED';
      if (isImproved) {
        improvedEventsCount++;
        effectiveDecisionIds.add(dec.id);
      }

      const sTag = dec.skillTag || 'Tổng hợp kỹ năng';
      const entry = skillMap.get(sTag) || {
        decisionCount: 0,
        students: new Set<string>(),
        sumM: 0,
        sumR: 0,
        sumDeltaM: 0,
        actionFreq: {},
      };
      entry.decisionCount++;
      if (dec.studentId) entry.students.add(dec.studentId);
      entry.sumM += mAfter;
      entry.sumR += rAfter;
      entry.sumDeltaM += dM;
      skillMap.set(sTag, entry);
    }

    let totalQuizzes = 0;
    let sumQuizScores = 0;
    let totalViewed = 0;
    let totalAnswered = 0;
    let totalEffective = 0;

    for (const item of interventions) {
      const code = item.actionCode as string;
      if (!statsByAction[code]) continue;

      const isViewed =
        item.status === 'VIEWED' ||
        item.status === 'ANSWERED' ||
        item.status === 'EFFECTIVE' ||
        Boolean(item.viewedAt) ||
        Boolean(item.responseJson);
      const isAnswered =
        item.status === 'ANSWERED' ||
        item.status === 'EFFECTIVE' ||
        Boolean(item.responseJson) ||
        (item.quizScore !== null && item.quizScore !== undefined);
      const isEffective =
        item.status === 'EFFECTIVE' ||
        (isViewed && effectiveDecisionIds.has(item.decisionId)) ||
        (item.quizScore !== null && item.quizScore !== undefined && Number(item.quizScore) >= 70);

      statsByAction[code].total++;
      if (item.status === 'DELIVERED') statsByAction[code].delivered++;
      if (isViewed) {
        statsByAction[code].viewed++;
        totalViewed++;
      }
      if (isAnswered) {
        statsByAction[code].answered++;
        totalAnswered++;
      }
      if (isEffective) {
        statsByAction[code].effective++;
        totalEffective++;
      }

      if (code === 'A4' && item.quizScore !== null && item.quizScore !== undefined) {
        totalQuizzes++;
        sumQuizScores += item.quizScore;
      }

      const sTag = item.skillTag || 'Tổng hợp kỹ năng';
      const skEntry = skillMap.get(sTag);
      if (skEntry) {
        skEntry.actionFreq[code] = (skEntry.actionFreq[code] || 0) + 1;
      }
    }

    const pendingCount = await (this.prisma as any).groupAgentIntervention.count({
      where: { groupId, status: 'PENDING_APPROVAL' },
    });

    const totalDecs = decisions.length;
    const strategyLabels: Record<number, string> = {
      0: 'L0 · Quan sát & Mở rộng (AC vững)',
      1: 'L1 · Gợi ý nhẹ & Định hướng vị trí',
      2: 'L2 · Dẫn dắt Socratic & Lý thuyết',
      3: 'L3 · Hỗ trợ chuyên sâu & Bài tương tự',
      4: 'L4 · Can thiệp khẩn cấp (Bế tắc/Rủi ro cao)',
    };

    const strategyDistribution = [0, 1, 2, 3, 4].map((lv) => ({
      level: lv,
      label: strategyLabels[lv],
      count: strategyCounter[lv] || 0,
      percent: totalDecs > 0 ? Math.round(((strategyCounter[lv] || 0) / totalDecs) * 100) : 0,
    }));

    const modelBreakdown = Array.from(modelCounter.entries()).map(([model, count]) => ({
      model,
      count,
      percent: totalDecs > 0 ? Math.round((count / totalDecs) * 100) : 0,
    }));

    const skillBottlenecks = Array.from(skillMap.entries())
      .map(([skillTag, val]) => {
        const topAction =
          Object.entries(val.actionFreq).sort((a, b) => b[1] - a[1])[0]?.[0] || 'A2';
        return {
          skillTag,
          decisionCount: val.decisionCount,
          studentCount: val.students.size,
          avgMastery: Math.round((val.sumM / Math.max(1, val.decisionCount)) * 10) / 10,
          avgRisk: Math.round((val.sumR / Math.max(1, val.decisionCount)) * 10) / 10,
          avgDeltaMastery: Math.round((val.sumDeltaM / Math.max(1, val.decisionCount)) * 10) / 10,
          primaryAction: topAction,
        };
      })
      .sort((a, b) => b.decisionCount - a.decisionCount || b.avgRisk - a.avgRisk)
      .slice(0, 8);

    const apiKeys = this.geminiOrchestrator.getApiKeys();
    const candidateModels = this.geminiOrchestrator.getCandidateModels();
    const keySnapshot = GeminiHealthRegistry.getHealthSnapshot(apiKeys, candidateModels);
    let totalPairs = 0;
    let availablePairs = 0;
    let healthyKeys = 0;
    for (const k of keySnapshot) {
      let keyHasAvailableModel = false;
      for (const m of k.models) {
        if (!m.unsupported404) {
          totalPairs++;
          if (m.available && k.keyCooldownSec === 0) {
            availablePairs++;
            keyHasAvailableModel = true;
          }
        }
      }
      if (keyHasAvailableModel) healthyKeys++;
    }

    const totalTokens = totalInputTokens + totalOutputTokens;
    const tokenByModel = Array.from(modelTokenMap.entries()).map(([model, v]) => ({
      model,
      decisions: v.decisions,
      inputTokens: v.inputTokens,
      outputTokens: v.outputTokens,
      totalTokens: v.totalTokens,
      sharePercent: totalTokens > 0 ? Math.round((v.totalTokens / totalTokens) * 100) : 0,
    }));

    const sortedChrono = [...chronologicalRecords].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );

    const vnDateFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });

    const dayBucketsMap = new Map<
      string,
      {
        dayKey: string;
        dateStr: string;
        label: string;
        lastDate: Date;
        records: typeof chronologicalRecords;
      }
    >();

    for (const r of sortedChrono) {
      const parts = vnDateFormatter.formatToParts(r.createdAt);
      const year = parts.find((p) => p.type === 'year')?.value || '2026';
      const month = parts.find((p) => p.type === 'month')?.value || '01';
      const day = parts.find((p) => p.type === 'day')?.value || '01';
      const dayKey = `${year}-${month}-${day}`;

      if (!dayBucketsMap.has(dayKey)) {
        dayBucketsMap.set(dayKey, {
          dayKey,
          dateStr: `${day}/${month}`,
          label: `${day}/${month}/${year}`,
          lastDate: r.createdAt,
          records: [],
        });
      }
      const b = dayBucketsMap.get(dayKey)!;
      b.records.push(r);
      if (r.createdAt.getTime() > b.lastDate.getTime()) {
        b.lastDate = r.createdAt;
      }
    }

    const timeSeries: Array<{
      index: number;
      label: string;
      dateStr: string;
      timestamp: string;
      decisionsCount: number;
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
      avgMastery: number;
      avgRisk: number;
      llmRatePercent: number;
    }> = [];

    let bucketIdx = 0;
    for (const [, bucket] of dayBucketsMap.entries()) {
      bucketIdx++;
      const slice = bucket.records;
      const inTok = slice.reduce((acc, r) => acc + r.inputTokens, 0);
      const outTok = slice.reduce((acc, r) => acc + r.outputTokens, 0);
      const avgM =
        Math.round((slice.reduce((acc, r) => acc + r.masteryAfter, 0) / slice.length) * 10) / 10;
      const avgR =
        Math.round((slice.reduce((acc, r) => acc + r.riskAfter, 0) / slice.length) * 10) / 10;
      const llmCnt = slice.filter((r) => r.isLlm).length;

      timeSeries.push({
        index: bucketIdx,
        label: bucket.label,
        dateStr: bucket.dateStr,
        timestamp: bucket.lastDate.toISOString(),
        decisionsCount: slice.length,
        inputTokens: inTok,
        outputTokens: outTok,
        totalTokens: inTok + outTok,
        avgMastery: avgM,
        avgRisk: avgR,
        llmRatePercent: Math.round((llmCnt / slice.length) * 100),
      });
    }

    return {
      totalInterventions: interventions.length,
      pendingApprovalCount: pendingCount,
      statsByAction,
      avgQuizScore: totalQuizzes > 0 ? Math.round((sumQuizScores / totalQuizzes) * 10) / 10 : null,
      tokenAnalytics: {
        totalInputTokens,
        totalOutputTokens,
        totalTokens,
        avgTokensPerDecision: llmCount > 0 ? Math.round(totalTokens / llmCount) : 0,
        avgInputTokensPerDecision: llmCount > 0 ? Math.round(totalInputTokens / llmCount) : 0,
        avgOutputTokensPerDecision: llmCount > 0 ? Math.round(totalOutputTokens / llmCount) : 0,
        inputSharePercent: totalTokens > 0 ? Math.round((totalInputTokens / totalTokens) * 100) : 0,
        outputSharePercent:
          totalTokens > 0 ? Math.max(0, 100 - Math.round((totalInputTokens / totalTokens) * 100)) : 0,
        byModel: tokenByModel,
      },
      timeSeries,
      reasoningHealth: {
        totalDecisions: totalDecs,
        llmCount,
        fallbackCount,
        llmRatePercent: totalDecs > 0 ? Math.round((llmCount / totalDecs) * 100) : 100,
        avgConfidencePercent: totalDecs > 0 ? Math.round(sumConfidence / totalDecs) : 85,
        reviewedCount,
        accurateReviewCount,
        modelBreakdown,
      },
      strategyDistribution,
      conversionFunnel: {
        totalTriggered: interventions.length,
        totalViewed,
        totalAnswered,
        totalEffective,
      },
      pedagogicalImpact: {
        avgDeltaMastery: deltaCount > 0 ? Math.round((sumDeltaM / deltaCount) * 10) / 10 : 0,
        avgDeltaRisk: deltaCount > 0 ? Math.round((sumDeltaR / deltaCount) * 10) / 10 : 0,
        improvedEventsCount,
        skillBottlenecks,
      },
      keyPoolHealth: {
        totalKeys: apiKeys.length,
        healthyKeys,
        totalPairs,
        availablePairs,
        coolingDownPairs: Math.max(0, totalPairs - availablePairs),
        nextDailyResetHours:
          Math.round((GeminiHealthRegistry.msUntilNextPacificMidnight() / 3_600_000) * 10) / 10,
        keys: keySnapshot,
      },
    };
  }

  private buildFallbackDecisionsMatrix(
    activeCodes: string[],
    isAc: boolean,
    strategyLevel: number,
    verdict?: string,
    passedCases?: number,
    totalCases?: number,
  ): ActionDecision[] {
    const allCodes: AgenticActionCode[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
    const vLabel = verdict || (isAc ? 'AC' : 'chưa đạt');
    const caseInfo =
      totalCases && totalCases > 0 ? ` (${passedCases ?? 0}/${totalCases} test cases)` : '';

    return allCodes.map((code) => {
      const isActive = activeCodes.includes(code);
      if (isActive) {
        return {
          actionId: code,
          title: ACTION_TITLES[code],
          status: 'active',
          reason: `Được kích hoạt ở Mức L${strategyLevel} đối với kết quả ${vLabel}${caseInfo} nhằm hỗ trợ trực tiếp cho bước gỡ lỗi và củng cố kỹ năng hiện tại.`,
          triggerConditions: [`Kết quả ${vLabel}${caseInfo} · Mức chiến lược L${strategyLevel}`],
        };
      }
      if (!isAc && (code === 'A4' || (code === 'A2' && strategyLevel <= 2))) {
        return {
          actionId: code,
          title: ACTION_TITLES[code],
          status: 'deferred',
          reason:
            code === 'A4'
              ? `Tạm hoãn tại Mức L${strategyLevel}: Ưu tiên xử lý nguyên nhân gây ${vLabel}${caseInfo} trước khi làm Quiz kiểm chứng.`
              : `Tạm hoãn tại Mức L${strategyLevel}: Ưu tiên để người học tự đối chiếu gợi ý trước khi mở tài liệu lý thuyết chi tiết.`,
          triggerConditions: ['Hoàn thành hoạt động Active hiện tại hoặc ở lần nộp tiếp theo'],
        };
      }
      return {
        actionId: code,
        title: ACTION_TITLES[code],
        status: 'not_selected',
        reason: isAc
          ? `Kết quả đạt AC${caseInfo}, không cần kích hoạt can thiệp sửa lỗi này.`
          : code === 'A6'
            ? `Bài nộp hiện tại (${vLabel}${caseInfo}) chưa vượt qua toàn bộ kiểm thử cơ bản để mở thử thách tối ưu hóa nâng cao.`
            : `Không nằm trong trọng tâm can thiệp Mức L${strategyLevel} của sự kiện ${vLabel}${caseInfo}.`,
        triggerConditions: [],
      };
    });
  }

  private buildFallbackMemorySnapshot(
    evidence: any,
    skillTag: string,
    totalHistoricalCount: number,
    observedTelemetry?: {
      avgDurationSec: number;
      recent5RangeFormatted: string;
      submissionsPerDayAvg: number;
    },
  ): LivingMemoryDto {
    const verdict = evidence?.verdict || 'UNKNOWN';
    const isAc = verdict === 'AC' || verdict === 'ACCEPTED' || evidence?.score === 100;
    const score = evidence?.score ?? (isAc ? 100 : 0);
    const passed = evidence?.passedCases ?? 0;
    const total = evidence?.totalCases ?? 0;
    const passRatio = total > 0 ? passed / total : isAc ? 1 : 0;

    const masteryAfter =
      evidence?.masteryPercent !== undefined
        ? Number(evidence.masteryPercent)
        : Math.round((passRatio * 60 + (isAc ? 25 : 0)) * 10) / 10;
    const masteryBefore =
      evidence?.masteryBefore !== undefined ? Number(evidence.masteryBefore) : masteryAfter;
    const deltaMastery = Number((masteryAfter - masteryBefore).toFixed(1));

    const consecFails = Number(evidence?.consecutiveFailures || 0);
    const riskAfter =
      evidence?.riskScore !== undefined
        ? Number(evidence.riskScore)
        : Math.min(90, Math.max(15, Math.round((isAc ? 25 : 50 + consecFails * 6) * 10) / 10));
    const riskBefore =
      evidence?.riskBefore !== undefined ? Number(evidence.riskBefore) : riskAfter;
    const deltaRisk = Number((riskAfter - riskBefore).toFixed(1));

    const durSec = Math.max(0, Number(evidence?.durationSeconds || 0));
    const avgDurSec = Math.max(0, Number(observedTelemetry?.avgDurationSec ?? durSec));
    const recentRange =
      observedTelemetry?.recent5RangeFormatted ||
      (durSec > 0 ? `${this.perceptionService.formatDurationVi(durSec)}/bài` : 'Chưa đủ dữ liệu');
    const subsPerDay = Number(observedTelemetry?.submissionsPerDayAvg ?? (totalHistoricalCount > 0 ? 1 : 0));

    const totalObserved = totalHistoricalCount + 1;
    const confidencePercent =
      totalObserved <= 1
        ? 35
        : Math.min(95, Math.round(35 + Math.log2(totalObserved + 1) * 14));

    const casesText = total > 0 ? `${passed}/${total} test cases · ` : '';
    const durFormatted = durSec > 0 ? this.perceptionService.formatDurationVi(durSec) : 'Chưa ghi nhận';
    const avgDurFormatted = avgDurSec > 0 ? this.perceptionService.formatDurationVi(avgDurSec) : 'Chưa đủ dữ liệu';

    return {
      version: Number(evidence?.memoryVersion || 1),
      syncedHistoricalCount: totalHistoricalCount,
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
        eventPerformanceLabel: `${verdict} (${casesText}${score}/100đ)`,
        competencyAnalysis:
          evidence?.resultAssessment?.agentInference ||
          `Trạng thái năng lực tại thời điểm sự kiện: Điểm thành thạo M = ${masteryAfter}% (ΔM = ${deltaMastery >= 0 ? '+' : ''}${deltaMastery}%), Rủi ro tái phạm R = ${riskAfter}% (ΔR = ${deltaRisk >= 0 ? '+' : ''}${deltaRisk}%).`,
      },
      learningStyle: {
        currentStyle:
          consecFails >= 3
            ? 'Thử – Sai liên tục (Trial & Error)'
            : isAc
              ? 'Phân tích cẩn trọng & Tự chủ'
              : 'Kiên trì gỡ lỗi qua từng lần nộp',
        attentionBadge: consecFails >= 3 ? 'CẦN CHÚ Ý' : 'ỔN ĐỊNH',
        confidencePercent,
        historicalEvidence: [
          `Ghi nhận từ ${totalHistoricalCount} bài nộp lịch sử + 1 sự kiện hiện tại trong nhóm.`,
          `Chuỗi lần nộp trên bài tại thời điểm sự kiện: ${consecFails + 1} lần thử.`,
        ],
        trendDescription: 'Đang theo dõi sát quá trình chuyển hóa kiến thức qua từng lần nộp bài.',
        disclaimer:
          'Đây là nhận định xác suất dựa trên dữ liệu lịch sử nộp bài, không phải kết luận cố định về tính cách người học.',
      },
      behaviorAndPace: {
        observedMetrics: {
          currentDurationSec: durSec,
          currentDurationFormatted: durFormatted,
          historicalAvgDurationSec: avgDurSec,
          historicalAvgDurationFormatted: avgDurFormatted,
          recent5RangeFormatted: recentRange,
          submissionsPerDayAvg: subsPerDay,
          consecutiveAttemptsOnProblem: consecFails + 1,
        },
        agentInference:
          durSec > 0
            ? `Thời gian thực hiện sự kiện này là ${durFormatted} (trung bình lịch sử: ${avgDurFormatted}). Hệ thống ghi nhận nhịp độ làm bài thực tế để điều chỉnh mức độ gợi mở phù hợp.`
            : 'Hệ thống đang tổng hợp dữ liệu thời gian làm bài thực tế qua các phiên nộp bài của bạn.',
      },
    };
  }

  async getStudentAgentWorkspace(
    studentId: string,
    groupId: string,
    skillTag?: string,
    problemId?: string,
  ) {
    const [
      totalGroupSubmissions,
      evalRecord,
      interventionsList,
      problemsInGroup,
      scopedSubmissions,
      allGroupSubmissions,
      allSkillSnapshots,
    ] = await Promise.all([
      this.prisma.contestSubmission.count({
        where: { studentId, problem: { groupId } },
      }),
      (this.prisma as any).groupStudentEvaluation.findUnique({
        where: { groupId_studentId: { groupId, studentId } },
      }),
      this.getStudentInterventions(studentId, groupId, skillTag, problemId),
      this.prisma.contestProblem.findMany({
        where: { groupId },
        select: {
          id: true,
          title: true,
          description: true,
          subtopic: true,
          category: true,
          points: true,
          timeLimitMs: true,
          memoryLimitMb: true,
        },
      }),
      this.prisma.contestSubmission.findMany({
        where: problemId
          ? { studentId, problemId }
          : skillTag
            ? {
                studentId,
                problem: {
                  groupId,
                  OR: [{ subtopic: skillTag }, { category: skillTag }],
                },
              }
            : {
                studentId,
                problem: { groupId },
              },
        include: { result: true },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      this.prisma.contestSubmission.findMany({
        where: { studentId, problem: { groupId } },
        select: {
          id: true,
          problemId: true,
          status: true,
          durationSeconds: true,
          createdAt: true,
          result: { select: { verdict: true, score: true, success: true, passedCases: true, totalCases: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 600,
      }),
      this.prisma.groupSkillScoreSnapshot.findMany({
        where: { groupId, studentId },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ]);

    const problemMap = new Map<
      string,
      {
        id: string;
        title: string;
        description?: string | null;
        subtopic?: string | null;
        category?: string | null;
        points?: number | null;
        timeLimitMs?: number | null;
        memoryLimitMb?: number | null;
      }
    >();
    const problemTitleMap = new Map<string, string>();
    for (const p of problemsInGroup) {
      problemMap.set(p.id, p);
      problemTitleMap.set(p.id, p.title);
    }

    const submissionByIdMap = new Map<string, any>();
    for (const s of allGroupSubmissions as any[]) {
      submissionByIdMap.set(s.id, s);
    }
    for (const s of scopedSubmissions as any[]) {
      submissionByIdMap.set(s.id, s);
    }

    const targetProblem = problemId ? problemMap.get(problemId) || null : null;
    const targetSkillTag =
      (targetProblem?.subtopic && targetProblem.subtopic.trim()) ||
      skillTag ||
      targetProblem?.category ||
      'Kỹ năng lập trình';
    const targetProblemTitle = targetProblem?.title || 'Bài tập lập trình';

    const scopedHistoricalTotal = (scopedSubmissions as any[]).length || totalGroupSubmissions;

    const telemetrySourceSubs =
      (scopedSubmissions as any[]).length > 0 ? (scopedSubmissions as any[]) : (allGroupSubmissions as any[]);
    const validObservedDurations = telemetrySourceSubs
      .map((s) => Number(s.durationSeconds || 0))
      .filter((d) => d > 0);
    const overallAvgDurationSec =
      validObservedDurations.length > 0
        ? Math.round(validObservedDurations.reduce((a, b) => a + b, 0) / validObservedDurations.length)
        : 0;
    const recent5ValidDurations = telemetrySourceSubs
      .slice(0, 5)
      .map((s) => Number(s.durationSeconds || 0))
      .filter((d) => d > 0);
    const overallRecent5Range =
      recent5ValidDurations.length === 0
        ? 'Chưa đủ dữ liệu'
        : Math.min(...recent5ValidDurations) === Math.max(...recent5ValidDurations)
          ? `${this.perceptionService.formatDurationVi(recent5ValidDurations[0])}/bài`
          : `${this.perceptionService.formatDurationVi(Math.min(...recent5ValidDurations))} – ${this.perceptionService.formatDurationVi(Math.max(...recent5ValidDurations))}/bài`;
    const activeDaysSetOverall = new Set(
      telemetrySourceSubs
        .filter((s) => s.createdAt)
        .map((s) => new Date(s.createdAt).toISOString().slice(0, 10)),
    );
    const overallSubsPerDayAvg =
      activeDaysSetOverall.size > 0
        ? Math.round((telemetrySourceSubs.length / activeDaysSetOverall.size) * 10) / 10
        : 0;

    const eventMap = new Map<string, any>();
    for (const item of interventionsList) {
      const key = item.decisionId || item.id;
      if (!eventMap.has(key)) {
        const ev = item.evidence || {};
        const diagRep = item.diagnosisReport || ev.diagnosisReport || {};
        const evProblemId = item.problemId || ev.problemId || problemId || '';
        const evProbMeta = evProblemId ? problemMap.get(evProblemId) : null;
        const probTitle =
          evProbMeta?.title || ev.problemTitle || (evProblemId ? problemTitleMap.get(evProblemId) : null) || targetProblemTitle;
        const resolvedEvSkill =
          (evProbMeta?.subtopic && evProbMeta.subtopic.trim()) ||
          item.skillTag ||
          targetSkillTag;

        const linkedSub = ev.submissionId ? submissionByIdMap.get(ev.submissionId) : null;
        const actualVerdict =
          ev.verdict ||
          linkedSub?.result?.verdict ||
          linkedSub?.status ||
          (item.strategyLevel === 0 ? 'AC' : 'UNKNOWN');
        const isActualAc = actualVerdict === 'AC' || actualVerdict === 'ACCEPTED';

        eventMap.set(key, {
          id: key,
          submissionId: ev.submissionId || key,
          problemId: evProblemId,
          problemTitle: probTitle,
          skillTag: resolvedEvSkill,
          verdict: isActualAc ? 'AC' : actualVerdict,
          score: ev.score ?? linkedSub?.result?.score ?? (isActualAc ? 100 : 0),
          passedCases: ev.passedCases ?? linkedSub?.result?.passedCases ?? 0,
          totalCases: ev.totalCases ?? linkedSub?.result?.totalCases ?? 0,
          strategyLevel: item.strategyLevel ?? 1,
          decisionStatus: item.decisionStatus || 'ACTIVE',
          decidedBy: item.decidedBy || 'GROUP_AGENT_LLM',
          createdAt: item.createdAt,
          memoryVersion: ev.memoryVersion || 1,
          rawEvidence: ev,
          diagnosis: {
            primaryIssueKey: diagRep.primaryIssueKey || '',
            errorType: diagRep.errorType || 'LOGIC',
            causeCategory: diagRep.causeCategory || 'LOGIC_ERROR',
            summary: item.diagnosis || diagRep.impact || 'Phân tích sự kiện học tập.',
            codeLocationSnippet: diagRep.codeLocationSnippet || '',
            whyStrategyChanged:
              diagRep.whyStrategyChanged ||
              item.rationale ||
              'Điều chỉnh chiến lược theo kết quả bài nộp và tiến trình của bạn.',
            planSummary: item.planSummary || '',
            rationale: item.rationale || '',
            goal: item.reassessCriteria || item.goal || '',
          },
          rawDecisionsMatrix: ev.decisionsMatrix || null,
          activities: [],
        });
      }

      const eventObj = eventMap.get(key)!;
      if (item.actionCode && item.actionCode !== 'L0_EVALUATION') {
        const resp = item.responseJson || {};
        const actionId = item.actionCode as AgenticActionCode;

        let lifecycleStatus = resp.lifecycleStatus || 'pending';
        let progressSummary = 'Chưa bắt đầu';
        const currentStepIndex = Number(resp.currentStepIndex || 0);
        const attemptsCount = Number(resp.attemptsCount || 0);

        if (actionId === 'A3') {
          const questions: string[] = Array.isArray(item.content?.questions) ? item.content.questions : [];
          const answeredCount = resp.socraticAnswers ? Object.keys(resp.socraticAnswers).length : 0;
          if (answeredCount >= questions.length && questions.length > 0) {
            lifecycleStatus = 'completed';
            progressSummary = `Đã hoàn thành ${answeredCount}/${questions.length} câu hỏi Socratic`;
          } else if (answeredCount > 0) {
            lifecycleStatus = 'in_progress';
            progressSummary = `Đang trả lời (${answeredCount}/${questions.length} câu đã hoàn thành)`;
          } else if (lifecycleStatus === 'skipped') {
            progressSummary = 'Đã tạm bỏ qua';
          } else {
            progressSummary = `${questions.length} câu hỏi gợi mở tuần tự`;
          }
        } else if (actionId === 'A4') {
          const quizItems: any[] = Array.isArray(item.content?.items) ? item.content.items : [];
          if (item.quizScore !== null && item.quizScore !== undefined) {
            lifecycleStatus = 'completed';
            progressSummary = `Đã hoàn thành Quiz · Điểm: ${item.quizScore}%`;
          } else if (lifecycleStatus === 'skipped') {
            progressSummary = 'Đã tạm bỏ qua Quiz';
          } else {
            progressSummary = `${quizItems.length} câu hỏi trắc nghiệm phản tư`;
          }
        } else {
          if (lifecycleStatus === 'completed' || item.status === 'EFFECTIVE') {
            lifecycleStatus = 'completed';
            progressSummary = 'Đã hoàn thành';
          } else if (lifecycleStatus === 'skipped') {
            progressSummary = 'Đã bỏ qua';
          } else if (item.status === 'VIEWED' || lifecycleStatus === 'in_progress') {
            lifecycleStatus = 'in_progress';
            progressSummary = 'Đang xem';
          } else {
            progressSummary = 'Sẵn sàng tương tác';
          }
        }

        const typeMap: Record<string, string> = {
          A1: 'hint',
          A2: 'lesson',
          A3: 'socratic_question',
          A4: 'quiz',
          A5: 'example',
          A6: 'challenge',
        };

        eventObj.activities.push({
          id: item.id,
          eventId: key,
          actionId,
          title: ACTION_TITLES[actionId] || `Hoạt động ${actionId}`,
          type: typeMap[actionId] || 'hint',
          status: lifecycleStatus,
          currentStepIndex,
          attemptsCount,
          progressSummary,
          content: item.content,
          userResponse: resp,
          quizScore: item.quizScore,
          createdAt: item.createdAt,
          updatedAt: resp.updatedAt || item.createdAt,
        });
      }
    }

    let sortedEvents: any[] = [];

    if ((scopedSubmissions as any[]).length > 0) {
      const decisionEvents = Array.from(eventMap.values());
      const usedDecisionKeys = new Set<string>();
      const matchedEvents: any[] = [];

      const subsByProblemMap = new Map<string, any[]>();
      const subsBySkillMap = new Map<string, any[]>();

      for (const s of scopedSubmissions as any[]) {
        const pid = s.problemId || '';
        if (!subsByProblemMap.has(pid)) subsByProblemMap.set(pid, []);
        subsByProblemMap.get(pid)!.push(s);
      }

      for (const s of allGroupSubmissions as any[]) {
        const pMeta = s.problemId ? problemMap.get(s.problemId) : null;
        const sSkill = (pMeta?.subtopic && pMeta.subtopic.trim()) || pMeta?.category || targetSkillTag;
        if (!subsBySkillMap.has(sSkill)) subsBySkillMap.set(sSkill, []);
        subsBySkillMap.get(sSkill)!.push(s);
      }

      for (const sub of scopedSubmissions as any[]) {
        const subTime = new Date(sub.createdAt).getTime();
        const subProbMeta = sub.problemId ? problemMap.get(sub.problemId) : targetProblem;
        const subProblemTitle = subProbMeta?.title || targetProblemTitle;
        const subSkillTag =
          (subProbMeta?.subtopic && subProbMeta.subtopic.trim()) ||
          subProbMeta?.category ||
          targetSkillTag;

        let matchedDec = decisionEvents.find(
          (ev) =>
            !usedDecisionKeys.has(ev.id) &&
            (ev.rawEvidence?.submissionId === sub.id || ev.submissionId === sub.id),
        );

        if (!matchedDec) {
          let bestCandidate: any = null;
          let bestDiff = Infinity;
          for (const ev of decisionEvents) {
            if (usedDecisionKeys.has(ev.id)) continue;
            if (ev.problemId && sub.problemId && ev.problemId !== sub.problemId) continue;
            const evSubId = ev.rawEvidence?.submissionId;
            if (evSubId && evSubId !== ev.id && evSubId !== sub.id) continue;

            const diff = Math.abs(new Date(ev.createdAt).getTime() - subTime);
            if (diff <= 5 * 60 * 1000 && diff < bestDiff) {
              bestDiff = diff;
              bestCandidate = ev;
            }
          }
          matchedDec = bestCandidate;
        }

        if (matchedDec) {
          usedDecisionKeys.add(matchedDec.id);
        }

        const hasRealAgentAnalysis = Boolean(
          matchedDec &&
            (matchedDec.activities.length > 0 ||
              matchedDec.rawEvidence?.memorySnapshot ||
              (Array.isArray(matchedDec.rawDecisionsMatrix) && matchedDec.rawDecisionsMatrix.length > 0)),
        );

        if (matchedDec && hasRealAgentAnalysis) {
          const realVerdict = sub.result?.verdict || sub.status || matchedDec.verdict || 'UNKNOWN';
          const isRealAc = realVerdict === 'AC' || realVerdict === 'ACCEPTED';

          matchedEvents.push({
            ...matchedDec,
            hasAgentAnalysis: true,
            submissionId: sub.id,
            problemId: sub.problemId || problemId || '',
            problemTitle: subProblemTitle,
            skillTag: subSkillTag,
            verdict: isRealAc ? 'AC' : realVerdict,
            score: sub.result?.score ?? matchedDec.score ?? (isRealAc ? 100 : 0),
            passedCases: sub.result?.passedCases ?? matchedDec.passedCases ?? 0,
            totalCases: sub.result?.totalCases ?? matchedDec.totalCases ?? 0,
            submittedCode: sub.code || '',
            compilerLog: sub.result?.detailedLogs || '',
            createdAt: sub.createdAt,
          });
          continue;
        }

        try {
          const snapshot = this.perceptionService.perceiveFromPreloadedData({
            subRecord: sub,
            problem: subProbMeta || null,
            skillTag: subSkillTag,
            allProblemSubmissionsDesc: subsByProblemMap.get(sub.problemId || '') || [],
            allSkillSubmissionsDesc: subsBySkillMap.get(subSkillTag) || [],
            allGroupSubmissionsDesc: allGroupSubmissions as any[],
            allSkillSnapshotsDesc: allSkillSnapshots as any[],
            studentEvalRecord: evalRecord,
          });
          const builtMemory = this.perceptionService.buildLivingMemoryDto(snapshot);
          const isAc = snapshot.submission.isAc;
          const verdictLabel = isAc ? 'AC' : snapshot.submission.verdict;
          const synthKey = matchedDec ? matchedDec.id : `sub_event_${sub.id}`;

          const historicalSyncedMemory: LivingMemoryDto = {
            ...builtMemory,
            hasAgentAnalysis: false,
          };

          const inferredErrorType =
            verdictLabel === 'CE' || verdictLabel === 'COMPILATION_ERROR'
              ? 'COMPILE'
              : verdictLabel === 'TLE' || verdictLabel === 'TIME_LIMIT_EXCEEDED'
                ? 'PERFORMANCE'
                : verdictLabel === 'RE' || verdictLabel === 'RUNTIME_ERROR'
                  ? 'RUNTIME'
                  : 'LOGIC';

          const casesLabel =
            snapshot.submission.totalCases > 0
              ? ` (${snapshot.submission.passedCases}/${snapshot.submission.totalCases} test cases)`
              : '';
          const autoSummary = isAc
            ? `Bài nộp đạt AC${casesLabel}. Độ thành thạo kỹ năng đạt ${historicalSyncedMemory.skillMastery.masteryAfter}% và chỉ số rủi ro ở mức ${historicalSyncedMemory.skillMastery.riskAfter}%.`
            : snapshot.submission.firstFailureDetail
              ? `Ghi nhận kết quả ${verdictLabel}${casesLabel}. Chi tiết lỗi: ${snapshot.submission.firstFailureDetail}`
              : `Ghi nhận kết quả ${verdictLabel}${casesLabel} ở kỹ năng "${subSkillTag}".`;

          matchedEvents.push({
            id: synthKey,
            hasAgentAnalysis: false,
            submissionId: sub.id,
            problemId: sub.problemId || problemId || '',
            problemTitle: subProblemTitle,
            skillTag: subSkillTag,
            verdict: verdictLabel,
            score: snapshot.submission.score,
            passedCases: snapshot.submission.passedCases,
            totalCases: snapshot.submission.totalCases,
            submittedCode: sub.code || '',
            compilerLog: snapshot.submission.compilerOrRuntimeLog || '',
            strategyLevel: isAc ? 0 : snapshot.behavior.consecutiveFailuresOnProblem >= 3 ? 2 : 1,
            decisionStatus: 'HISTORICAL_SYNC',
            decidedBy: 'TELEMETRY_SYNC',
            createdAt: sub.createdAt,
            memoryVersion: builtMemory.version || 1,
            rawEvidence: {
              submissionId: sub.id,
              problemId: sub.problemId || problemId || '',
              problemTitle: subProblemTitle,
              verdict: verdictLabel,
              score: snapshot.submission.score,
              passedCases: snapshot.submission.passedCases,
              totalCases: snapshot.submission.totalCases,
              durationSeconds: snapshot.behavior.durationSeconds,
              consecutiveFailures: snapshot.behavior.consecutiveFailuresOnProblem,
              errorSignature: snapshot.submission.errorSignature || '',
              masteryBefore: historicalSyncedMemory.skillMastery.masteryBefore,
              masteryPercent: historicalSyncedMemory.skillMastery.masteryAfter,
              deltaMastery: historicalSyncedMemory.skillMastery.deltaMastery,
              riskBefore: historicalSyncedMemory.skillMastery.riskBefore,
              riskScore: historicalSyncedMemory.skillMastery.riskAfter,
              deltaRisk: historicalSyncedMemory.skillMastery.deltaRisk,
              memorySnapshot: historicalSyncedMemory,
            },
            diagnosis: {
              primaryIssueKey: snapshot.submission.errorSignature || (isAc ? 'ac.verified' : `issue.${verdictLabel.toLowerCase()}`),
              errorType: inferredErrorType,
              causeCategory: isAc ? 'NONE' : 'LOGIC_ERROR',
              summary: autoSummary,
              codeLocationSnippet: snapshot.submission.firstFailureDetail || sub.code || '',
              whyStrategyChanged: isAc
                ? 'Bài nộp đã vượt qua toàn bộ bộ kiểm thử.'
                : `Phân tích định lượng tự động từ dữ liệu quan sát (${snapshot.behavior.consecutiveFailuresOnProblem} lần chưa đạt liên tiếp).`,
              planSummary: autoSummary,
              rationale: builtMemory.learningStyle.trendDescription || '',
              goal: isAc
                ? 'Duy trì độ thành thạo cao (M ≥ 70%) và giảm thiểu rủi ro lặp lỗi (R < 35%).'
                : 'Khắc phục triệt để nguyên nhân lỗi gốc và kiểm tra kỹ với bộ dữ liệu biên.',
            },
            rawDecisionsMatrix: [],
            activities: [],
          });
        } catch (err: any) {
          this.logger.warn(`Failed to sync historical submission ${sub.id}: ${err.message}`);
        }
      }

      sortedEvents = matchedEvents.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else {
      sortedEvents = Array.from(eventMap.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }

    const totalEventsCount = sortedEvents.length;

    const baseEvents = sortedEvents.map((ev, idx) => {
      const eventIndex = Math.max(1, totalEventsCount - idx);
      const activeCodes = ev.activities.map((a: any) => a.actionId);
      const isAc = ev.verdict === 'AC' || ev.verdict === 'ACCEPTED' || ev.score === 100;
      const canonicalSkill = problemId ? targetSkillTag : ev.skillTag || targetSkillTag;
      const historicalCountBeforeThisEvent = Math.max(0, totalEventsCount - idx - 1);
      const hasAgentAnalysis = ev.hasAgentAnalysis !== false;

      const decisions: ActionDecision[] =
        Array.isArray(ev.rawDecisionsMatrix) && ev.rawDecisionsMatrix.length === 6
          ? ev.rawDecisionsMatrix.map((d: any) => ({
              ...d,
              title: d.title || ACTION_TITLES[d.actionId as AgenticActionCode] || d.actionId,
            }))
          : this.buildFallbackDecisionsMatrix(
              activeCodes,
              isAc,
              ev.strategyLevel,
              ev.verdict,
              ev.passedCases,
              ev.totalCases,
            );

      const rawSnap: LivingMemoryDto =
        ev.rawEvidence?.memorySnapshot ||
        this.buildFallbackMemorySnapshot(ev.rawEvidence, canonicalSkill, historicalCountBeforeThisEvent, {
          avgDurationSec: overallAvgDurationSec,
          recent5RangeFormatted: overallRecent5Range,
          submissionsPerDayAvg: overallSubsPerDayAvg,
        });

      const memorySnapshot: LivingMemoryDto = {
        ...rawSnap,
        hasAgentAnalysis,
        syncedHistoricalCount: historicalCountBeforeThisEvent,
        skillMastery: {
          ...rawSnap.skillMastery,
          skillTag: canonicalSkill,
        },
      };

      return {
        id: ev.id,
        hasAgentAnalysis,
        eventIndex,
        submissionId: ev.submissionId,
        problemId: ev.problemId,
        problemTitle: ev.problemTitle,
        skillTag: canonicalSkill,
        verdict: ev.verdict,
        score: ev.score,
        passedCases: ev.passedCases,
        totalCases: ev.totalCases,
        submittedCode: ev.submittedCode || '',
        compilerLog: ev.compilerLog || '',
        strategyLevel: ev.strategyLevel,
        decisionStatus: ev.decisionStatus,
        decidedBy: ev.decidedBy,
        createdAt: ev.createdAt,
        memoryVersion: ev.memoryVersion,
        memorySnapshot,
        diagnosis: ev.diagnosis,
        decisions,
        activities: ev.activities,
      };
    });

    const chronologicalEvents = [...baseEvents].reverse();
    const errorSignatureOccurrences = new Map<string, number>();
    const issueHistoryMap = new Map<
      string,
      { signature: string; readableName: string; occurrences: number; status: 'RESOLVED' | 'RECURRING' | 'FIRST_TIME'; lastSeenEventIndex: number }
    >();

    let firstTimeErrorEventsCount = 0;
    let repeatedErrorEventsCount = 0;
    let resolvedTransitionsCount = 0;
    let actionableInterventionsCount = 0;
    let lastAcEventIndex: number | null = null;
    let consecutiveFailStreak = 0;
    let sameErrorStreak = 0;

    const getVerdictSeverityRank = (verdictRaw: string, isEventAc: boolean): number => {
      if (isEventAc) return 0;
      const v = (verdictRaw || '').toUpperCase();
      if (v === 'CE' || v === 'COMPILATION_ERROR') return 4;
      if (v === 'RE' || v === 'RUNTIME_ERROR') return 3;
      if (v === 'WA' || v === 'WRONG_ANSWER' || v === 'TLE' || v === 'TIME_LIMIT_EXCEEDED' || v === 'MLE' || v === 'MEMORY_LIMIT_EXCEEDED') return 2;
      return 3;
    };

    for (let i = 0; i < chronologicalEvents.length; i++) {
      const curr = chronologicalEvents[i] as any;
      const prev = i > 0 ? (chronologicalEvents[i - 1] as any) : null;
      const isAc = curr.verdict === 'AC' || curr.verdict === 'ACCEPTED' || curr.score === 100;

      const errSig = isAc
        ? 'ac.verified'
        : this.inferCanonicalErrorSignature(
            curr.verdict,
            curr.compilerLog,
            curr.submittedCode,
            targetProblem?.description,
            curr.diagnosis?.primaryIssueKey,
          );
      if (curr.diagnosis && !isAc) {
        curr.diagnosis.primaryIssueKey = errSig;
      }

      let occurrenceIndex = 0;
      let isRepeatedError = false;
      if (!isAc) {
        consecutiveFailStreak += 1;
        const prevErrSig = prev?.comparativeAnalysis?.errorSignature || '';
        const prevWasAc = prev ? (prev.verdict === 'AC' || prev.verdict === 'ACCEPTED' || prev.score === 100) : false;
        if (prev && !prevWasAc && isSameError(errSig, prevErrSig)) {
          sameErrorStreak += 1;
        } else {
          sameErrorStreak = 1;
        }

        occurrenceIndex = (errorSignatureOccurrences.get(errSig) || 0) + 1;
        errorSignatureOccurrences.set(errSig, occurrenceIndex);
        isRepeatedError = occurrenceIndex >= 2;
        if (isRepeatedError) {
          repeatedErrorEventsCount++;
        } else {
          firstTimeErrorEventsCount++;
        }

        issueHistoryMap.set(errSig, {
          signature: errSig,
          readableName: this.formatReadableIssueLabel(errSig, curr.verdict, curr.compilerLog),
          occurrences: occurrenceIndex,
          status: isRepeatedError ? 'RECURRING' : 'FIRST_TIME',
          lastSeenEventIndex: curr.eventIndex,
        });
      } else {
        consecutiveFailStreak = 0;
        sameErrorStreak = 0;
        if (prev && !(prev.verdict === 'AC' || prev.verdict === 'ACCEPTED' || prev.score === 100)) {
          const prevSig = prev.comparativeAnalysis?.errorSignature;
          if (prevSig && issueHistoryMap.has(prevSig)) {
            const item = issueHistoryMap.get(prevSig)!;
            item.status = 'RESOLVED';
          }
        }
      }

      let currDur = Math.max(
        0,
        Number(curr.memorySnapshot?.behaviorAndPace?.observedMetrics?.currentDurationSec ?? 0),
      );
      if (currDur <= 0 && prev?.createdAt && curr?.createdAt) {
        const gapSec = Math.round(
          (new Date(curr.createdAt).getTime() - new Date(prev.createdAt).getTime()) / 1000,
        );
        if (gapSec >= 0 && gapSec <= 3600) {
          currDur = Math.max(1, gapSec);
          if (curr.memorySnapshot?.behaviorAndPace?.observedMetrics) {
            curr.memorySnapshot.behaviorAndPace.observedMetrics.currentDurationSec = currDur;
            curr.memorySnapshot.behaviorAndPace.observedMetrics.currentDurationFormatted =
              this.formatDurationVi(currDur);
          }
        }
      }

      const avgDur = Math.max(
        0,
        Number(curr.memorySnapshot?.behaviorAndPace?.observedMetrics?.historicalAvgDurationSec ?? overallAvgDurationSec),
      );
      const durationVsAvgPercent =
        currDur > 0 && avgDur > 0 ? Math.round(((currDur - avgDur) / avgDur) * 100) : 0;
      const isRapidRetry = !isAc && isRepeatedError && currDur <= 25;

      let previousInterventionOutcome: 'RESOLVED' | 'IMPROVING' | 'NO_CHANGE' | 'REGRESSED' | 'FIRST_EVENT' =
        'FIRST_EVENT';
      let previousInterventionSummary = 'Phiên khởi đầu chuỗi quan sát trên phạm vi hiện tại.';

      if (prev) {
        const prevIsAc = prev.verdict === 'AC' || prev.verdict === 'ACCEPTED' || prev.score === 100;
        const prevSig = prev.comparativeAnalysis?.errorSignature || '';
        const passedDelta = (curr.passedCases ?? 0) - (prev.passedCases ?? 0);
        const scoreDelta = (curr.score ?? 0) - (prev.score ?? 0);
        const prevSeverity = getVerdictSeverityRank(prev.verdict, prevIsAc);
        const currSeverity = getVerdictSeverityRank(curr.verdict, isAc);
        const severityDelta = currSeverity - prevSeverity;

        if (!prevIsAc) {
          actionableInterventionsCount++;
        }

        if (isAc && !prevIsAc) {
          previousInterventionOutcome = 'RESOLVED';
          resolvedTransitionsCount++;
          previousInterventionSummary = `Đã khắc phục triệt để lỗi "${prevSig}" ở Sự kiện #${prev.eventIndex} (${prev.verdict} ➔ AC, vượt qua ${curr.passedCases}/${curr.totalCases} test cases).`;
        } else if (!isAc && !prevIsAc && (passedDelta > 0 || scoreDelta > 0)) {
          previousInterventionOutcome = 'IMPROVING';
          resolvedTransitionsCount++;
          previousInterventionSummary = `Đang tiến bộ thực chất: Số test cases vượt qua tăng từ ${prev.passedCases}/${prev.totalCases} lên ${curr.passedCases}/${curr.totalCases} (+${passedDelta} tests) so với Sự kiện #${prev.eventIndex}.`;
        } else if (!isAc && !prevIsAc && severityDelta < 0 && passedDelta === 0) {
          previousInterventionOutcome = 'IMPROVING';
          resolvedTransitionsCount++;
          previousInterventionSummary = `Đã vượt qua lỗi biên dịch/thực thi (${prevSig}) ở Sự kiện #${prev.eventIndex}, hiện chuyển sang kiểm thử logic (${curr.verdict}: ${curr.passedCases}/${curr.totalCases} tests).`;
        } else if (!isAc && prevIsAc) {
          previousInterventionOutcome = 'REGRESSED';
          previousInterventionSummary = `Sụt giảm kết quả sau khi đã AC: Sự kiện #${prev.eventIndex} đã đạt AC (${prev.passedCases}/${prev.totalCases} tests), nhưng phiên #${curr.eventIndex} quay lại trạng thái lỗi ${curr.verdict} (${curr.passedCases}/${curr.totalCases} tests · ${errSig}).`;
        } else if (!isAc && (passedDelta < 0 || scoreDelta < 0 || severityDelta > 0)) {
          previousInterventionOutcome = 'REGRESSED';
          previousInterventionSummary =
            passedDelta < 0
              ? `Sụt giảm số test vượt qua (${prev.passedCases}/${prev.totalCases} ➔ ${curr.passedCases}/${curr.totalCases} tests) so với Sự kiện #${prev.eventIndex}.`
              : `Mức độ lỗi nặng hơn so với Sự kiện #${prev.eventIndex} (${prev.verdict} ➔ ${curr.verdict}).`;
        } else if (!isAc && isSameError(errSig, prevSig)) {
          previousInterventionOutcome = 'NO_CHANGE';
          const postAcContext =
            lastAcEventIndex !== null
              ? ` (đang sai ${consecutiveFailStreak} phiên liên tiếp sau lần đạt AC ở Sự kiện #${lastAcEventIndex})`
              : consecutiveFailStreak >= 2
                ? ` (chuỗi ${consecutiveFailStreak} phiên chưa đạt liên tiếp)`
                : '';
          previousInterventionSummary = `Chưa khắc phục lỗi từ Sự kiện #${prev.eventIndex}${postAcContext}: Vẫn tái phạm mã lỗi "${errSig}" (${curr.verdict} ${curr.passedCases}/${curr.totalCases} tests · lặp lại lần thứ #${occurrenceIndex}). Cần thực hiện hướng dẫn ở Sự kiện #${prev.eventIndex} thay vì nộp lại mã nguồn cũ.`;
        } else {
          previousInterventionOutcome = 'NO_CHANGE';
          const postAcContext =
            lastAcEventIndex !== null
              ? ` (chuỗi ${consecutiveFailStreak} phiên lỗi liên tiếp sau Sự kiện AC #${lastAcEventIndex})`
              : '';
          previousInterventionSummary = `Chưa có tiến bộ về số bộ kiểm thử so với Sự kiện #${prev.eventIndex}${postAcContext}: Vẫn dừng ở ${curr.passedCases}/${curr.totalCases} tests (${curr.verdict} · mã lỗi "${errSig}", lần thứ #${occurrenceIndex}).`;
        }
      }

      if (isAc) {
        lastAcEventIndex = curr.eventIndex;
      }

      const codeAnalysis = this.buildPinpointedCodeAnalysis({
        code: curr.submittedCode || '',
        compilerLog: curr.compilerLog || '',
        verdict: curr.verdict,
        isAc,
        errorSignature: errSig,
        isRepeatedError,
        occurrenceIndex,
        isRapidRetry,
        masteryAfter: Number(curr.memorySnapshot?.skillMastery?.masteryAfter ?? 0),
        riskAfter: Number(curr.memorySnapshot?.skillMastery?.riskAfter ?? 50),
        problemDescription: targetProblem?.description || '',
        diagnosis: curr.diagnosis,
      });

      curr.comparativeAnalysis = {
        errorSignature: errSig,
        readableErrorLabel: isAc
          ? 'Vượt qua toàn bộ kiểm thử (AC)'
          : this.formatReadableIssueLabel(errSig, curr.verdict, curr.compilerLog),
        isRepeatedError,
        occurrenceIndex,
        isRapidRetry,
        consecutiveFailStreak,
        sameErrorStreak,
        lastAcEventIndex,
        previousEventIndex: prev ? prev.eventIndex : null,
        previousVerdict: prev ? prev.verdict : null,
        passedCasesDelta: prev ? (curr.passedCases ?? 0) - (prev.passedCases ?? 0) : 0,
        scoreDelta: prev ? (curr.score ?? 0) - (prev.score ?? 0) : 0,
        masteryDelta: Number(curr.memorySnapshot?.skillMastery?.deltaMastery ?? 0),
        riskDelta: Number(curr.memorySnapshot?.skillMastery?.deltaRisk ?? 0),
        currentDurationSec: currDur,
        historicalAvgDurationSec: avgDur,
        durationVsAvgPercent,
        previousInterventionOutcome,
        previousInterventionSummary,
        codeAnalysis,
      };
    }

    const finalizedEvents = [...chronologicalEvents].reverse();

    let livingMemory: LivingMemoryDto | null = null;
    let parsedEval: any = null;
    if (evalRecord?.evaluationJson) {
      try {
        parsedEval = JSON.parse(evalRecord.evaluationJson);
      } catch { }
    }

    if (finalizedEvents.length > 0) {
      livingMemory = finalizedEvents[0].memorySnapshot;
    } else if (problemId && parsedEval?.livingMemoryByProblem?.[problemId]) {
      livingMemory = parsedEval.livingMemoryByProblem[problemId];
    } else if (targetSkillTag && parsedEval?.livingMemoryBySkill?.[targetSkillTag]) {
      livingMemory = parsedEval.livingMemoryBySkill[targetSkillTag];
    } else if (
      parsedEval?.livingMemory &&
      (!targetSkillTag || parsedEval.livingMemory?.skillMastery?.skillTag === targetSkillTag)
    ) {
      livingMemory = parsedEval.livingMemory;
    }

    if (!livingMemory) {
      livingMemory = await this.buildSkillScopedLivingMemory(
        groupId,
        studentId,
        targetSkillTag,
        targetProblemTitle,
        scopedHistoricalTotal,
      );
    }

    const analyticsDashboard = this.buildExecutiveAnalyticsDashboard({
      chronologicalEvents,
      livingMemory,
      targetSkillTag,
      problemsInGroup: problemsInGroup as any[],
      allGroupSubmissions: allGroupSubmissions as any[],
      allSkillSnapshots: allSkillSnapshots as any[],
      firstTimeErrorEventsCount,
      repeatedErrorEventsCount,
      resolvedTransitionsCount,
      actionableInterventionsCount,
      issueHistoryMap,
    });

    const skillNavigation = this.buildSkillNavigationAndRecommendations({
      currentEvent: finalizedEvents[0] || null,
      livingMemory,
      targetProblem: targetProblem as any,
      targetSkillTag,
      problemsInGroup: problemsInGroup as any[],
      allGroupSubmissions: allGroupSubmissions as any[],
      allSkillsOverview: analyticsDashboard.allSkillsOverview,
    });

    return {
      livingMemory,
      currentEvent: finalizedEvents[0] || null,
      eventHistory: finalizedEvents,
      totalHistoricalSubmissions: scopedHistoricalTotal,
      analyticsDashboard,
      skillNavigation,
    };
  }

  private async buildSkillScopedLivingMemory(
    groupId: string,
    studentId: string,
    skillTag: string,
    problemTitle: string,
    totalGroupSubmissions: number,
  ): Promise<LivingMemoryDto> {
    const [skillSnapshots, recentSkillSubs, recentGroupSubs] = await Promise.all([
      this.prisma.groupSkillScoreSnapshot.findMany({
        where: { groupId, studentId, skillTag },
        orderBy: { createdAt: 'desc' },
        take: 2,
      }),
      this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          problem: {
            groupId,
            OR: [{ subtopic: skillTag }, { category: skillTag }],
          },
        },
        include: { result: true, problem: { select: { title: true } } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          problem: { groupId },
        },
        select: { id: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    if (recentSkillSubs.length > 0) {
      const latestSub = recentSkillSubs[0];
      try {
        const snapshot = await this.perceptionService.perceive({
          groupId,
          studentId,
          problemId: latestSub.problemId,
          submissionId: latestSub.id,
          skillTag,
          code: latestSub.code || '',
          verdict: latestSub.result?.verdict || latestSub.status || 'UNKNOWN',
          score: latestSub.result?.score ?? undefined,
          errorLogs: latestSub.result?.detailedLogs || '',
          readOnly: true,
        });
        return this.perceptionService.buildLivingMemoryDto(snapshot);
      } catch { }
    }

    const latestSnap = skillSnapshots[0] || null;
    const prevSnap = skillSnapshots[1] || null;
    const masteryAfter = latestSnap ? Math.round(latestSnap.masteryScore * 10) / 10 : 0;
    const masteryBefore = prevSnap ? Math.round(prevSnap.masteryScore * 10) / 10 : masteryAfter;
    const deltaMastery = Math.round((masteryAfter - masteryBefore) * 10) / 10;
    const riskAfter = latestSnap ? Math.round(latestSnap.riskScore * 10) / 10 : 0;
    const riskBefore = prevSnap ? Math.round(prevSnap.riskScore * 10) / 10 : riskAfter;
    const deltaRisk = Math.round((riskAfter - riskBefore) * 10) / 10;

    const gapsSec: number[] = [];
    for (let i = 0; i < recentGroupSubs.length - 1; i++) {
      const diffSec = Math.round(
        (new Date(recentGroupSubs[i].createdAt).getTime() -
          new Date(recentGroupSubs[i + 1].createdAt).getTime()) /
          1000,
      );
      if (diffSec > 0 && diffSec <= 3600) {
        gapsSec.push(diffSec);
      }
    }
    const historicalAvgDurationSec =
      gapsSec.length > 0
        ? Math.round(gapsSec.reduce((a, b) => a + b, 0) / gapsSec.length)
        : 0;
    const historicalAvgDurationFormatted =
      historicalAvgDurationSec > 0
        ? this.formatDurationVi(historicalAvgDurationSec)
        : 'Chưa đủ dữ liệu';

    let recent5RangeFormatted = 'Chưa đủ dữ liệu';
    if (gapsSec.length >= 2) {
      const r5 = gapsSec.slice(0, 5);
      recent5RangeFormatted = `${this.formatDurationVi(Math.min(...r5))} – ${this.formatDurationVi(Math.max(...r5))}/bài`;
    } else if (gapsSec.length === 1) {
      recent5RangeFormatted = `${this.formatDurationVi(gapsSec[0])}/bài`;
    }

    let submissionsPerDayAvg = 0;
    if (recentGroupSubs.length >= 2) {
      const newestMs = new Date(recentGroupSubs[0].createdAt).getTime();
      const oldestMs = new Date(recentGroupSubs[recentGroupSubs.length - 1].createdAt).getTime();
      const spanDays = Math.max(1, (newestMs - oldestMs) / (1000 * 3600 * 24));
      submissionsPerDayAvg = Math.round((recentGroupSubs.length / spanDays) * 10) / 10;
    } else if (recentGroupSubs.length === 1) {
      submissionsPerDayAvg = 1;
    }

    const confidencePercent =
      totalGroupSubmissions > 0
        ? Math.min(85, 30 + totalGroupSubmissions * 5)
        : 0;

    return {
      version: 1,
      syncedHistoricalCount: totalGroupSubmissions,
      includesCurrentEvent: false,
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
        eventPerformanceLabel: 'Chưa có lượt nộp trên bài tập này',
        competencyAnalysis:
          latestSnap
            ? `Ở kỹ năng "${skillTag}", điểm thành thạo tích lũy hiện tại của bạn là ${masteryAfter}% và mức rủi ro lặp lỗi là ${riskAfter}%. Hãy hoàn thành bài "${problemTitle}" để nâng cao mức độ làm chủ kỹ năng này.`
            : `Bạn đang bắt đầu rèn luyện kỹ năng "${skillTag}" với bài "${problemTitle}". Hãy gửi bài nộp đầu tiên để Hệ thống thiết lập hồ sơ năng lực thực nghiệm cho kỹ năng này.`,
      },
      learningStyle: {
        currentStyle:
          totalGroupSubmissions > 0
            ? 'Đang thiết lập trên kỹ năng mới'
            : 'Chưa có dữ liệu lịch sử',
        attentionBadge: 'ỔN ĐỊNH',
        confidencePercent,
        historicalEvidence: [
          `Ghi nhận tổng cộng ${totalGroupSubmissions} bài nộp lịch sử của bạn trong nhóm.`,
          `Chưa phát sinh chuỗi lỗi trên bài "${problemTitle}" thuộc kỹ năng "${skillTag}".`,
        ],
        trendDescription: `Hệ thống đang sẵn sàng quan sát quá trình giải bài "${problemTitle}" của bạn ở kỹ năng "${skillTag}".`,
        disclaimer:
          'Đây là nhận định xác suất dựa trên dữ liệu lịch sử nộp bài của riêng bạn, không phải kết luận cố định về tính cách người học.',
      },
      behaviorAndPace: {
        observedMetrics: {
          currentDurationSec: 0,
          currentDurationFormatted: 'Chưa nộp bài',
          historicalAvgDurationSec,
          historicalAvgDurationFormatted,
          recent5RangeFormatted,
          submissionsPerDayAvg,
          consecutiveAttemptsOnProblem: 0,
        },
        agentInference: `Bạn chưa gửi bài nộp nào cho bài "${problemTitle}". Hãy đọc kỹ yêu cầu đề bài và chạy thử với bộ dữ liệu mẫu trước khi nộp.`,
      },
    };
  }

  private formatDurationVi(sec: number): string {
    const s = Math.max(0, Math.round(sec || 0));
    if (s === 0) return 'Chưa đủ dữ liệu';
    if (s < 60) return `${s} giây`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    if (m < 60) {
      return rem > 0 ? `${m} phút ${rem} giây` : `${m} phút`;
    }
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return remM > 0 ? `${h} giờ ${remM} phút` : `${h} giờ`;
  }

  private inferCanonicalErrorSignature(
    verdict: string,
    compilerLog?: string | null,
    code?: string | null,
    problemDescription?: string | null,
    fallbackIssueKey?: string | null,
  ): string {
    return inferCanonicalIssueKey({
      verdict,
      compilerLog,
      code,
      problemDescription,
      fallbackIssueKey,
    });
  }

  private formatReadableIssueLabel(signature: string, verdict: string, compilerLog?: string): string {
    const sig = (signature || '').toLowerCase();
    if (sig.includes('empty_code') || sig.includes('undefined_reference_to_main')) {
      return 'Mã nguồn trống hoặc thiếu hàm int main()';
    }
    if (sig.includes('indentation_error')) return 'Lỗi thụt lề khối lệnh (IndentationError)';
    if (sig.includes('missing_semicolon')) return 'Lỗi cú pháp: Thiếu dấu chấm phẩy (;) kết thúc câu lệnh';
    if (sig.includes('undeclared_identifier')) return 'Sử dụng biến/hàm chưa khai báo hoặc thiếu thư viện #include';
    if (sig.includes('type_mismatch')) return 'Sai lệch kiểu dữ liệu hoặc toán tử vào/ra (cin/cout)';
    if (sig.includes('syntax_or_header') || sig.includes('syntax_error')) return 'Lỗi cú pháp biên dịch (Compile Error)';
    if (sig.includes('time_limit_exceeded') || verdict === 'TLE') return 'Quá giới hạn thời gian (TLE) – Độ phức tạp thuật toán cao';
    if (sig.includes('out_of_bounds') || sig.includes('segfault')) return 'Lỗi tràn vùng nhớ / Truy cập ngoài biên mảng (SIGSEGV)';
    if (sig.includes('divide_by_zero')) return 'Lỗi chia cho 0 trong thời gian chạy (SIGFPE)';
    if (sig.includes('int_overflow')) return 'Sai kết quả (WA) – Nguy cơ tràn số kiểu int hoặc phép nhân lớn';
    if (sig.includes('branch_or_boundary')) return 'Sai kết quả (WA) – Lệch điều kiện rẽ nhánh hoặc trường hợp biên';
    if (sig.includes('wrong_answer') || verdict === 'WA') return 'Sai kết quả kiểm thử (WA) – Lệch công thức tính toán hoặc định dạng đầu ra';
    if (compilerLog && compilerLog.trim().length > 0) {
      const firstLine = compilerLog.split('\n').find((l) => l.trim().length > 5) || '';
      if (firstLine) return firstLine.slice(0, 85);
    }
    return `Lỗi ${verdict || 'Thực thi'} (${signature})`;
  }

  private buildPinpointedCodeAnalysis(params: {
    code: string;
    compilerLog: string;
    verdict: string;
    isAc: boolean;
    errorSignature: string;
    isRepeatedError: boolean;
    occurrenceIndex: number;
    isRapidRetry: boolean;
    masteryAfter: number;
    riskAfter: number;
    problemDescription: string;
    diagnosis: any;
  }) {
    const {
      code,
      compilerLog,
      verdict,
      isAc,
      errorSignature,
      isRepeatedError,
      occurrenceIndex,
      isRapidRetry,
      masteryAfter,
      riskAfter,
      problemDescription,
      diagnosis,
    } = params;

    const lines = (code || '').split('\n');
    const nonEmptyLines = lines.filter((l) => l.trim() && !l.trim().startsWith('//'));

    let lineRangeLabel = 'Dòng 1';
    let pinpointedLineSnippet = '';

    const lineMatch =
      (compilerLog || '').match(/:(\d+):\d+:\s*(?:fatal\s+)?error/i) ||
      (compilerLog || '').match(/line\s+(\d+)/i) ||
      (diagnosis?.codeLocationSnippet || '').match(/dòng\s*(\d+(?:\s*[-–]\s*\d+)?)/i) ||
      (diagnosis?.summary || '').match(/dòng\s*(\d+(?:\s*[-–]\s*\d+)?)/i);

    if (lineMatch && lineMatch[1]) {
      lineRangeLabel = `Dòng ${lineMatch[1]}`;
      const lineNum = parseInt(lineMatch[1], 10);
      if (!isNaN(lineNum) && lineNum >= 1 && lineNum <= lines.length) {
        pinpointedLineSnippet = lines[lineNum - 1].trim();
      }
    } else if (lines.length > 0) {
      const vUpper = (verdict || '').toUpperCase();
      let suspectIdx = -1;

      if (vUpper === 'CE' || vUpper === 'COMPILATION_ERROR') {
        const undeclaredMatch = (compilerLog || '').match(/['‘`]([a-zA-Z_][a-zA-Z0-9_]*)['’`]\s+was not declared/i);
        if (undeclaredMatch && undeclaredMatch[1]) {
          const ident = undeclaredMatch[1];
          suspectIdx = lines.findIndex((l) => new RegExp(`\\b${ident}\\b`).test(l));
        }
        if (suspectIdx === -1) {
          suspectIdx = lines.findIndex((l) => {
            const t = l.trim();
            if (!t || t.startsWith('#') || t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return false;
            if (/\b(if|else|for|while|switch|struct|class|int\s+main|void)\b/.test(t) && !t.includes('return') && !t.includes('cout') && !t.includes('cin')) {
              return false;
            }
            return !/[;{},:>]$/.test(t);
          });
        }
      } else if (vUpper === 'RE' || vUpper === 'RUNTIME_ERROR') {
        suspectIdx = lines.findIndex((l) => {
          const t = l.trim();
          return !t.startsWith('//') && (/[/%]\s*[a-zA-Z0-9_(]/.test(t) || /\[[^\]]+\]/.test(t));
        });
      } else if (vUpper === 'TLE' || vUpper === 'TIME_LIMIT_EXCEEDED') {
        suspectIdx = lines.findIndex((l, idx) => {
          const t = l.trim();
          if (t.startsWith('//')) return false;
          if (/\bwhile\s*\(/.test(t)) return true;
          if (/\bfor\s*\(/.test(t)) {
            const innerWindow = lines.slice(idx + 1, idx + 6).join('\n');
            return /\b(for|while)\s*\(/.test(innerWindow);
          }
          return false;
        });
        if (suspectIdx === -1) {
          suspectIdx = lines.findIndex((l) => !l.trim().startsWith('//') && /\b(for|while)\s*\(/.test(l));
        }
      } else if (vUpper === 'WA' || vUpper === 'WRONG_ANSWER') {
        suspectIdx = lines.findIndex((l) => {
          const t = l.trim();
          if (t.startsWith('//') || t.startsWith('#') || /\bint\s+main\b/.test(t) || /^return\s+0\s*;/.test(t)) {
            return false;
          }
          return /\bif\s*\(/.test(t) || /[a-zA-Z0-9_]\s*=\s*[^=]/.test(t) || /\b(cout|printf|print)\b/.test(t);
        });
      }

      if (suspectIdx === -1) {
        suspectIdx = lines.findIndex((l) => {
          const t = l.trim();
          return t.length > 0 && !t.startsWith('//') && !t.startsWith('#') && !t.startsWith('using ');
        });
      }
      if (suspectIdx === -1) suspectIdx = 0;

      const lineNo = suspectIdx + 1;
      pinpointedLineSnippet = (lines[suspectIdx] || '').trim();
      lineRangeLabel = `Dòng ${lineNo}`;
    }

    const snippetSuffix =
      pinpointedLineSnippet && !isAc
        ? ` (Mã nguồn: \`${pinpointedLineSnippet.slice(0, 70)}\`)`
        : '';

    let primaryErrorTitle = '';
    let primaryErrorDetail = '';

    if (isAc) {
      primaryErrorTitle = 'Mã nguồn đã vượt qua toàn bộ bộ kiểm thử (AC)';
      primaryErrorDetail =
        masteryAfter < 70 || riskAfter >= 35
          ? `Chương trình đã giải đúng yêu cầu bài toán. Tuy nhiên do có các lần sai trước đó, điểm thành thạo kỹ năng mới đạt ${masteryAfter}% (mục tiêu ≥ 70%) và chỉ số rủi ro còn ở mức ${riskAfter}% (mục tiêu < 35%).`
          : `Thuật toán và cài đặt đã chính xác, đạt độ thành thạo cao (${masteryAfter}%) và kiểm soát rủi ro tốt (${riskAfter}%).`;
    } else if (
      nonEmptyLines.length === 0 ||
      errorSignature.includes('empty_code') ||
      errorSignature.includes('undefined_reference_to_main')
    ) {
      primaryErrorTitle = `Thiếu điểm vào hàm int main() (${lineRangeLabel})`;
      primaryErrorDetail =
        'Mã nguồn hiện tại chỉ chứa dòng chú thích hoặc bị thiếu hàm int main(), khiến trình biên dịch g++ báo lỗi "undefined reference to main" và không thể tạo file thực thi.';
    } else if (verdict === 'CE' || verdict === 'COMPILATION_ERROR') {
      primaryErrorTitle = `Lỗi cú pháp biên dịch tại ${lineRangeLabel}`;
      primaryErrorDetail =
        (diagnosis?.summary ? `${diagnosis.summary}${snippetSuffix}` : '') ||
        `Cấu trúc câu lệnh, khai báo thư viện hoặc biến tại ${lineRangeLabel}${snippetSuffix} chưa hợp lệ khiến trình biên dịch dừng lại trước khi chạy test cases.`;
    } else if (verdict === 'TLE' || verdict === 'TIME_LIMIT_EXCEEDED') {
      primaryErrorTitle = `Độ phức tạp thuật toán vượt quá giới hạn thời gian tại ${lineRangeLabel}`;
      primaryErrorDetail =
        (diagnosis?.summary ? `${diagnosis.summary}${snippetSuffix}` : '') ||
        `Vòng lặp hoặc lời gọi đệ quy tại ${lineRangeLabel}${snippetSuffix} xử lý số phép toán quá lớn so với giới hạn thời gian của đề bài.`;
    } else if (verdict === 'RE' || verdict === 'RUNTIME_ERROR') {
      primaryErrorTitle = `Lỗi dừng đột ngột khi thực thi (Runtime Error) tại ${lineRangeLabel}`;
      primaryErrorDetail =
        (diagnosis?.summary ? `${diagnosis.summary}${snippetSuffix}` : '') ||
        `Chương trình dừng bất thường tại ${lineRangeLabel}${snippetSuffix} do truy cập ngoài biên mảng, chia cho 0 hoặc tràn ngăn xếp.`;
    } else {
      primaryErrorTitle = `Sai lệch logic thuật toán / điều kiện biên tại ${lineRangeLabel}`;
      primaryErrorDetail =
        (diagnosis?.summary ? `${diagnosis.summary}${snippetSuffix}` : '') ||
        `Biểu thức xử lý hoặc câu lệnh xuất tại ${lineRangeLabel}${snippetSuffix} cho kết quả chưa khớp với đáp án chuẩn ở các bộ test kiểm thử.`;
    }

    const secondaryPotentialRisks: string[] = [];
    const descLower = (problemDescription || '').toLowerCase();
    const hasLargeConstraint =
      descLower.includes('10^9') ||
      descLower.includes('10^18') ||
      descLower.includes('10^12') ||
      descLower.includes('1000000000');

    const codeWithoutComments = (code || '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    const codeWithoutMain = codeWithoutComments.replace(/\bint\s+main\s*\(/g, 'main(');
    if (/\bint\s+[a-zA-Z_]/.test(codeWithoutMain) && !codeWithoutComments.includes('long long') && (hasLargeConstraint || /\*/.test(codeWithoutMain))) {
      secondaryPotentialRisks.push(
        'Nguy cơ tràn số nguyên (Integer Overflow): Kiểu `int` chỉ lưu tối đa ~2×10⁹; nếu tổng hoặc tích vượt ngưỡng này sẽ bị tràn số âm, cần cân nhắc dùng `long long`.',
      );
    }
    if (!codeWithoutComments.includes('#include') && !isAc) {
      secondaryPotentialRisks.push(
        'Thiếu khai báo thư viện chuẩn (`#include <iostream>` hoặc `<bits/stdc++.h>`) và không gian tên `using namespace std;`.',
      );
    }
    if ((codeWithoutComments.match(/\b(for|while)\s*\(/g) || []).length >= 2) {
      secondaryPotentialRisks.push(
        'Độ phức tạp vòng lặp: Cần kiểm tra số lần lặp tối đa khi dữ liệu đầu vào N lớn để tránh quá thời gian (TLE).',
      );
    }
    if (/[/%]\s*[a-zA-Z0-9_]/.test(codeWithoutMain) && !isAc) {
      secondaryPotentialRisks.push(
        'An toàn phép chia / lấy dư: Cần đảm bảo mẫu số luôn khác 0 ở mọi bộ dữ liệu kiểm thử biên.',
      );
    }
    if (secondaryPotentialRisks.length < 2) {
      secondaryPotentialRisks.push(
        'Điều kiện biên (Edge Cases): Cần kiểm tra với giá trị nhỏ nhất (0, 1, số âm) và định dạng xuống dòng/khoảng trắng chuẩn của đầu ra.',
      );
    }

    const remedySteps: string[] = [];
    if (isAc) {
      if (masteryAfter < 70 || riskAfter >= 35) {
        remedySteps.push(
          'Bước 1 (Kiểm chứng bản chất): Rà soát lại vì sao các lần nộp trước bị lỗi để không lặp lại ở bài sau.',
        );
        remedySteps.push(
          'Bước 2 (Củng cố kỹ năng): Chuyển sang giải tiếp bài tập tương đồng cùng nền tảng thuật toán ở mục Đề xuất bên dưới để nâng Độ thành thạo M ≥ 70% và hạ Rủi ro R < 35%.',
        );
      } else {
        remedySteps.push(
          'Bạn đã đạt chuẩn Thành thạo cao (M ≥ 70%) và Rủi ro thấp (R < 35%) ở bài tập này. Có thể thử sức với bài tập nâng cao tiếp theo.',
        );
      }
    } else if (isRepeatedError) {
      if (isRapidRetry) {
        remedySteps.push(
          `Cảnh báo Phanh Sư Phạm: Lỗi "${errorSignature}" đã lặp lại lần thứ #${occurrenceIndex} với thời gian sửa rất ngắn. Việc nộp thử-và-sai liên tục sẽ làm tăng mạnh chỉ số Rủi ro (R).`,
        );
      } else {
        remedySteps.push(
          `Phát hiện Điểm Nghẽn Lặp Lại (Lần #${occurrenceIndex}): Bạn đang gặp lại chính xác cùng một gốc lỗi "${errorSignature}" từ phiên trước.`,
        );
      }
      remedySteps.push(
        `Bước 1 (Khoanh vùng tại ${lineRangeLabel}): Kiểm tra trực tiếp vùng mã nguồn được đánh dấu${snippetSuffix} và đối chiếu với hướng dẫn tại Tab 1 (Hoạt động A1/A2/A3).`,
      );
      remedySteps.push(
        'Bước 2 (Xác minh trước khi nộp): Hoàn thành câu hỏi dẫn dắt Socratic (A3) hoặc Quiz (A4) và chạy thử bộ test mẫu trước khi gửi bài nộp mới.',
      );
    } else {
      remedySteps.push(
        `Bước 1 (Định vị lỗi lần đầu tại ${lineRangeLabel}): Rà soát lại cú pháp và logic tại vùng dòng code vừa được Hệ thống chỉ điểm${snippetSuffix}.`,
      );
      remedySteps.push(
        'Bước 2 (Đối chiếu kiểu dữ liệu & điều kiện biên): Đảm bảo kiểu biến đủ lớn cho dữ liệu đầu vào và thực hiện gợi ý ở Tab 1 để chuyển trạng thái từ Sai ➔ Đúng (AC).',
      );
    }

    return {
      lineRangeLabel,
      primaryErrorTitle,
      primaryErrorDetail,
      secondaryPotentialRisks,
      remedySteps,
    };
  }

  private buildExecutiveAnalyticsDashboard(params: {
    chronologicalEvents: any[];
    livingMemory: LivingMemoryDto | null;
    targetSkillTag: string;
    problemsInGroup: any[];
    allGroupSubmissions: any[];
    allSkillSnapshots: any[];
    firstTimeErrorEventsCount: number;
    repeatedErrorEventsCount: number;
    resolvedTransitionsCount: number;
    actionableInterventionsCount: number;
    issueHistoryMap: Map<string, any>;
  }) {
    const {
      chronologicalEvents,
      livingMemory,
      targetSkillTag,
      problemsInGroup,
      allGroupSubmissions,
      allSkillSnapshots,
      firstTimeErrorEventsCount,
      repeatedErrorEventsCount,
      resolvedTransitionsCount,
      actionableInterventionsCount,
      issueHistoryMap,
    } = params;

    const totalEvents = chronologicalEvents.length;
    const latestEv = totalEvents > 0 ? chronologicalEvents[totalEvents - 1] : null;
    const firstEv = totalEvents > 0 ? chronologicalEvents[0] : null;

    const currentMastery = Number(livingMemory?.skillMastery?.masteryAfter ?? 0);
    const initialMastery = firstEv
      ? Number(firstEv.memorySnapshot?.skillMastery?.masteryBefore ?? firstEv.memorySnapshot?.skillMastery?.masteryAfter ?? currentMastery)
      : currentMastery;
    const masteryDeltaFromStart = Math.round((currentMastery - initialMastery) * 10) / 10;
    const masteryDeltaFromPrev = Number(livingMemory?.skillMastery?.deltaMastery ?? 0);

    const currentRisk = Number(livingMemory?.skillMastery?.riskAfter ?? 0);
    const initialRisk = firstEv
      ? Number(firstEv.memorySnapshot?.skillMastery?.riskBefore ?? firstEv.memorySnapshot?.skillMastery?.riskAfter ?? currentRisk)
      : currentRisk;
    const riskDeltaFromStart = Math.round((currentRisk - initialRisk) * 10) / 10;
    const riskDeltaFromPrev = Number(livingMemory?.skillMastery?.deltaRisk ?? 0);

    const currentDurationSec = Number(livingMemory?.behaviorAndPace?.observedMetrics?.currentDurationSec ?? 0);
    const recordedEventDurations = chronologicalEvents
      .map((ev: any) => Number(ev.memorySnapshot?.behaviorAndPace?.observedMetrics?.currentDurationSec ?? 0))
      .filter((d: number) => d > 0);
    const computedEventsAvgSec =
      recordedEventDurations.length > 0
        ? Math.round(recordedEventDurations.reduce((a: number, b: number) => a + b, 0) / recordedEventDurations.length)
        : 0;
    const historicalAvgDurationSec = Math.max(
      0,
      Number(livingMemory?.behaviorAndPace?.observedMetrics?.historicalAvgDurationSec ?? 0) || computedEventsAvgSec,
    );
    const durationVsAvgPercent =
      currentDurationSec > 0 && historicalAvgDurationSec > 0
        ? Math.round(((currentDurationSec - historicalAvgDurationSec) / historicalAvgDurationSec) * 100)
        : 0;

    let acEventsCount = 0;
    let totalStudyTimeSec = 0;
    const verdictCountsMap: Record<string, number> = {
      AC: 0,
      WA: 0,
      CE: 0,
      TLE: 0,
      RE: 0,
    };

    const timelineSeries = chronologicalEvents.map((ev: any) => {
      const vRaw = (ev.verdict || 'UNKNOWN').toUpperCase();
      const isAc = vRaw === 'AC' || vRaw === 'ACCEPTED' || ev.score === 100;
      if (isAc) acEventsCount++;

      const vKey = isAc
        ? 'AC'
        : vRaw === 'CE' || vRaw === 'COMPILATION_ERROR'
          ? 'CE'
          : vRaw === 'TLE' || vRaw === 'TIME_LIMIT_EXCEEDED'
            ? 'TLE'
            : vRaw === 'RE' || vRaw === 'RUNTIME_ERROR'
              ? 'RE'
              : 'WA';
      verdictCountsMap[vKey] = (verdictCountsMap[vKey] || 0) + 1;

      const durSec = Math.max(
        0,
        Number(ev.memorySnapshot?.behaviorAndPace?.observedMetrics?.currentDurationSec ?? 0),
      );
      const avgSec = Math.max(
        0,
        Number(ev.memorySnapshot?.behaviorAndPace?.observedMetrics?.historicalAvgDurationSec ?? historicalAvgDurationSec),
      );
      totalStudyTimeSec += durSec;

      const paceCategory: 'FAST_TRIAL' | 'BALANCED' | 'DEEP_THINKING' =
        durSec <= 25 ? 'FAST_TRIAL' : durSec >= 300 ? 'DEEP_THINKING' : 'BALANCED';

      return {
        eventIndex: ev.eventIndex,
        eventId: ev.id,
        createdAt: ev.createdAt,
        problemTitle: ev.problemTitle,
        verdict: vKey,
        score: ev.score ?? (isAc ? 100 : 0),
        passedCases: ev.passedCases ?? 0,
        totalCases: ev.totalCases ?? 0,
        masteryBefore: Number(ev.memorySnapshot?.skillMastery?.masteryBefore ?? 0),
        masteryAfter: Number(ev.memorySnapshot?.skillMastery?.masteryAfter ?? 0),
        deltaMastery: Number(ev.memorySnapshot?.skillMastery?.deltaMastery ?? 0),
        riskBefore: Number(ev.memorySnapshot?.skillMastery?.riskBefore ?? 0),
        riskAfter: Number(ev.memorySnapshot?.skillMastery?.riskAfter ?? 0),
        deltaRisk: Number(ev.memorySnapshot?.skillMastery?.deltaRisk ?? 0),
        durationSec: durSec,
        historicalAvgDurationSec: avgSec,
        paceCategory,
        strategyLevel: ev.strategyLevel ?? (isAc ? 0 : 1),
        isRepeatedError: Boolean(ev.comparativeAnalysis?.isRepeatedError),
        occurrenceIndex: Number(ev.comparativeAnalysis?.occurrenceIndex ?? 0),
        errorSignature: ev.comparativeAnalysis?.errorSignature || '',
        readableErrorLabel: ev.comparativeAnalysis?.readableErrorLabel || '',
        outcomeStatus: ev.comparativeAnalysis?.previousInterventionOutcome || 'FIRST_EVENT',
        activeActions: Array.isArray(ev.activities) ? ev.activities.map((a: any) => a.actionId) : [],
      };
    });

    const passRatePercent = totalEvents > 0 ? Math.round((acEventsCount / totalEvents) * 100) : 0;
    const resolutionRatePercent =
      actionableInterventionsCount > 0
        ? Math.min(100, Math.round((resolvedTransitionsCount / actionableInterventionsCount) * 100))
        : acEventsCount > 0
          ? 100
          : 0;

    const verdictMeta: Array<{ key: string; label: string; color: string }> = [
      { key: 'AC', label: 'Đúng hoàn toàn (AC)', color: '#10b981' },
      { key: 'WA', label: 'Sai kết quả (WA)', color: '#f59e0b' },
      { key: 'CE', label: 'Lỗi biên dịch (CE)', color: '#ef4444' },
      { key: 'TLE', label: 'Quá thời gian (TLE)', color: '#8b5cf6' },
      { key: 'RE', label: 'Lỗi thực thi (RE)', color: '#ec4899' },
    ];
    const verdictDistribution = verdictMeta
      .map((m) => ({
        verdict: m.key,
        label: m.label,
        count: verdictCountsMap[m.key] || 0,
        percentage: totalEvents > 0 ? Math.round(((verdictCountsMap[m.key] || 0) / totalEvents) * 100) : 0,
        color: m.color,
      }))
      .filter((d) => d.count > 0);

    const solvedProblemIds = new Set<string>();
    const attemptedProblemIds = new Set<string>();
    const submissionsBySkill = new Map<string, number>();

    const problemSkillLookup = new Map<string, string>();
    const skillProblemsMap = new Map<string, string[]>();

    for (const p of problemsInGroup) {
      const sTag = (p.subtopic && p.subtopic.trim()) || (p.category && p.category.trim()) || 'Kỹ năng lập trình';
      problemSkillLookup.set(p.id, sTag);
      if (!skillProblemsMap.has(sTag)) skillProblemsMap.set(sTag, []);
      skillProblemsMap.get(sTag)!.push(p.id);
    }

    for (const sub of allGroupSubmissions) {
      if (!sub.problemId) continue;
      attemptedProblemIds.add(sub.problemId);
      const v = (sub.result?.verdict || sub.status || '').toUpperCase();
      if (v === 'AC' || v === 'ACCEPTED' || sub.result?.success === true || sub.result?.score === 100) {
        solvedProblemIds.add(sub.problemId);
      }
      const sTag = problemSkillLookup.get(sub.problemId) || targetSkillTag;
      submissionsBySkill.set(sTag, (submissionsBySkill.get(sTag) || 0) + 1);
    }

    const latestSnapshotBySkill = new Map<string, { mastery: number; risk: number }>();
    for (const snap of allSkillSnapshots) {
      if (snap.skillTag && !latestSnapshotBySkill.has(snap.skillTag)) {
        latestSnapshotBySkill.set(snap.skillTag, {
          mastery: Math.round(Number(snap.masteryScore || 0) * 10) / 10,
          risk: Math.round(Number(snap.riskScore || 50) * 10) / 10,
        });
      }
    }

    if (targetSkillTag) {
      latestSnapshotBySkill.set(targetSkillTag, {
        mastery: currentMastery,
        risk: currentRisk,
      });
      if (!skillProblemsMap.has(targetSkillTag)) {
        skillProblemsMap.set(targetSkillTag, []);
      }
    }

    const allSkillsOverview: Array<{
      skillTag: string;
      isCurrentSkill: boolean;
      masteryScore: number;
      riskScore: number;
      solvedProblemsCount: number;
      totalProblemsCount: number;
      submissionsCount: number;
      hasAttempted: boolean;
      status: 'MASTERED' | 'CONSOLIDATING' | 'WEAK_RISK' | 'NOT_STARTED';
    }> = [];

    for (const [sTag, probIds] of skillProblemsMap.entries()) {
      const solvedCount = probIds.filter((id) => solvedProblemIds.has(id)).length;
      const subsCount = submissionsBySkill.get(sTag) || (sTag === targetSkillTag ? totalEvents : 0);
      const hasAttempted = subsCount > 0 || latestSnapshotBySkill.has(sTag);
      const snap = latestSnapshotBySkill.get(sTag);

      const mScore =
        sTag === targetSkillTag
          ? currentMastery
          : snap
            ? snap.mastery
            : solvedCount > 0
              ? Math.min(85, Math.round((solvedCount / Math.max(1, probIds.length)) * 75 + 15))
              : 0;
      const rScore =
        sTag === targetSkillTag
          ? currentRisk
          : snap
            ? snap.risk
            : hasAttempted
              ? solvedCount > 0
                ? 30
                : 65
              : 50;

      const status: 'MASTERED' | 'CONSOLIDATING' | 'WEAK_RISK' | 'NOT_STARTED' = !hasAttempted
        ? 'NOT_STARTED'
        : mScore >= 70 && rScore < 35
          ? 'MASTERED'
          : mScore < 45 || rScore >= 55
            ? 'WEAK_RISK'
            : 'CONSOLIDATING';

      allSkillsOverview.push({
        skillTag: sTag,
        isCurrentSkill: sTag === targetSkillTag,
        masteryScore: mScore,
        riskScore: rScore,
        solvedProblemsCount: solvedCount,
        totalProblemsCount: probIds.length,
        submissionsCount: subsCount,
        hasAttempted,
        status,
      });
    }

    allSkillsOverview.sort((a, b) => {
      if (a.isCurrentSkill && !b.isCurrentSkill) return -1;
      if (!a.isCurrentSkill && b.isCurrentSkill) return 1;
      if (a.hasAttempted && !b.hasAttempted) return -1;
      if (!a.hasAttempted && b.hasAttempted) return 1;
      return b.riskScore - a.riskScore;
    });

    const topRecurringIssues = Array.from(issueHistoryMap.values())
      .sort((a, b) => b.occurrences - a.occurrences)
      .slice(0, 5);

    return {
      kpiSummary: {
        currentMastery,
        initialMastery,
        masteryDeltaFromStart,
        masteryDeltaFromPrev,
        masteryTarget: 70,
        currentRisk,
        initialRisk,
        riskDeltaFromStart,
        riskDeltaFromPrev,
        riskTarget: 35,
        currentDurationSec,
        historicalAvgDurationSec,
        durationVsAvgPercent,
        totalStudyTimeSec,
        totalEvents,
        acEventsCount,
        passRatePercent,
        firstTimeErrorEventsCount,
        repeatedErrorEventsCount,
        resolvedTransitionsCount,
        resolutionRatePercent,
        latestEventIsRepeated: Boolean(latestEv?.comparativeAnalysis?.isRepeatedError),
        latestEventOccurrenceIndex: Number(latestEv?.comparativeAnalysis?.occurrenceIndex ?? 0),
      },
      timelineSeries,
      verdictDistribution,
      errorMemoryBreakdown: {
        firstTimeErrors: firstTimeErrorEventsCount,
        repeatedErrors: repeatedErrorEventsCount,
        acSubmissions: acEventsCount,
        topRecurringIssues,
      },
      allSkillsOverview,
    };
  }

  private buildSkillNavigationAndRecommendations(params: {
    currentEvent: any | null;
    livingMemory: LivingMemoryDto | null;
    targetProblem: any | null;
    targetSkillTag: string;
    problemsInGroup: any[];
    allGroupSubmissions: any[];
    allSkillsOverview: any[];
  }) {
    const {
      currentEvent,
      livingMemory,
      targetProblem,
      targetSkillTag,
      problemsInGroup,
      allGroupSubmissions,
      allSkillsOverview,
    } = params;

    const currentMastery = Number(livingMemory?.skillMastery?.masteryAfter ?? 0);
    const currentRisk = Number(livingMemory?.skillMastery?.riskAfter ?? 50);
    const isCurrentAc = Boolean(
      currentEvent &&
        (currentEvent.verdict === 'AC' || currentEvent.verdict === 'ACCEPTED' || currentEvent.score === 100),
    );

    const solvedProblemIds = new Set<string>();
    for (const sub of allGroupSubmissions) {
      const v = (sub.result?.verdict || sub.status || '').toUpperCase();
      if (v === 'AC' || v === 'ACCEPTED' || sub.result?.success === true || sub.result?.score === 100) {
        if (sub.problemId) solvedProblemIds.add(sub.problemId);
      }
    }
    if (isCurrentAc && targetProblem?.id) {
      solvedProblemIds.add(targetProblem.id);
    }

    let currentPhase: 'FIXING_ERRORS' | 'CONSOLIDATING_MASTERY' | 'SKILL_MASTERED' = 'FIXING_ERRORS';
    let phaseHeadline = '';
    let phaseExplanation = '';

    const masteryGapToTarget = Math.max(0, Math.round((70 - currentMastery) * 10) / 10);
    const riskExcessAboveTarget = Math.max(0, Math.round((currentRisk - 35) * 10) / 10);

    if (!isCurrentAc) {
      currentPhase = 'FIXING_ERRORS';
      phaseHeadline = 'Mục tiêu Giai đoạn 1: Khắc phục lỗi để chuyển từ "Sai" ➔ "Đúng (AC)"';
      phaseExplanation = `Bài tập "${targetProblem?.title || 'Hiện tại'}" chưa vượt qua toàn bộ kiểm thử (${currentEvent?.verdict || 'Chưa nộp'}). Hãy áp dụng chẩn đoán dòng code và hoàn thành các hoạt động hỗ trợ để đạt AC trước, sau đó Hệ thống sẽ mở lộ trình bài tập tương đồng nâng cao Độ thành thạo (M ≥ 70%).`;
    } else if (currentMastery < 70 || currentRisk >= 35) {
      currentPhase = 'CONSOLIDATING_MASTERY';
      phaseHeadline = `Mục tiêu Giai đoạn 2: Đã Đúng (AC) ➔ Cần nâng Thành thạo lên ≥ 70% (thiếu +${masteryGapToTarget}%) & hạ Rủi ro < 35%`;
      phaseExplanation = `Bạn đã giải đúng bài "${targetProblem?.title || 'Hiện tại'}" (AC), nhưng do có các lần sai trước đó nên Độ thành thạo kỹ năng "${targetSkillTag}" mới đạt ${currentMastery}% và Rủi ro lặp lỗi vẫn ở mức ${currentRisk}%. Hệ thống đã phân tích đề bài để lọc ra các bài tập CHƯA LÀM có cùng nền tảng tư duy thuật toán giúp bạn củng cố vững chắc kỹ năng này.`;
    } else {
      currentPhase = 'SKILL_MASTERED';
      phaseHeadline = `Đã làm chủ kỹ năng "${targetSkillTag}" (Thành thạo M = ${currentMastery}% ≥ 70%, Rủi ro R = ${currentRisk}% < 35%)`;
      phaseExplanation = `Bạn vừa giải đúng bài tập đồng thời đạt chuẩn Thành thạo cao và Rủi ro thấp ở kỹ năng "${targetSkillTag}". Bạn có thể luyện thêm các bài tương đồng mở rộng bên dưới hoặc tự tin chuyển sang chủ đề kỹ năng mới.`;
    }

    const sameSkillProblems = problemsInGroup.filter((p) => {
      const pSkill = (p.subtopic && p.subtopic.trim()) || (p.category && p.category.trim()) || 'Kỹ năng lập trình';
      return pSkill.toLowerCase() === (targetSkillTag || '').toLowerCase();
    });

    const unsolvedSameSkillProblems = sameSkillProblems.filter(
      (p) => p.id !== targetProblem?.id && !solvedProblemIds.has(p.id),
    );

    const baseTags = this.extractAlgorithmicConceptTags(
      targetProblem?.title || '',
      targetProblem?.description || '',
      targetSkillTag,
    );
    const basePoints = Number(targetProblem?.points || 100);
    const baseTokens = this.tokenizeProblemText(
      `${targetProblem?.title || ''} ${targetProblem?.description || ''}`,
    );

    const recommendedProblems: Array<{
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
    }> = [];

    for (const cand of unsolvedSameSkillProblems) {
      const candTags = this.extractAlgorithmicConceptTags(
        cand.title || '',
        cand.description || '',
        cand.subtopic || cand.category || targetSkillTag,
      );
      const candPoints = Number(cand.points || 100);
      const pointsDiff = candPoints - basePoints;

      if (currentMastery < 60 && pointsDiff > 100) {
        continue;
      }

      const advancedParadigms = ['Quy hoạch động (DP)', 'Đồ thị (BFS/DFS)', 'Đệ quy & Quay lui'];
      const candHasUnrelatedAdvanced = candTags.some(
        (t) => advancedParadigms.includes(t) && !baseTags.includes(t),
      );
      if (candHasUnrelatedAdvanced && currentMastery < 70) {
        continue;
      }

      const sharedTags = candTags.filter((t) => baseTags.includes(t));
      const hasSameSubtopic =
        cand.subtopic &&
        targetProblem?.subtopic &&
        cand.subtopic.trim().toLowerCase() === targetProblem.subtopic.trim().toLowerCase();

      if (sharedTags.length === 0 && !hasSameSubtopic) {
        continue;
      }

      const effectiveShared = sharedTags.length > 0 ? sharedTags : [targetSkillTag];
      const foundationCoverage = sharedTags.length / Math.max(1, baseTags.length);
      const newConceptsCount = candTags.filter((t) => !baseTags.includes(t)).length;
      const progressionBonus =
        sharedTags.length > 0 && newConceptsCount === 1
          ? 5
          : sharedTags.length > 0 && newConceptsCount === 0
            ? 3
            : 0;

      const candTokens = this.tokenizeProblemText(`${cand.title || ''} ${cand.description || ''}`);
      let sharedTokenCount = 0;
      for (const tk of candTokens) {
        if (baseTokens.has(tk)) sharedTokenCount++;
      }
      const tokenDice =
        baseTokens.size + candTokens.size > 0
          ? (2 * sharedTokenCount) / (baseTokens.size + candTokens.size)
          : 0;

      const cleanTitleLen = (cand.title || '').trim().length;
      const cleanDescLen = (cand.description || '').replace(/<[^>]+>/g, '').trim().length;
      const contentQualityAdjust =
        cleanTitleLen >= 6 && cleanDescLen >= 25
          ? 3
          : cleanTitleLen < 5 || cleanDescLen < 10
            ? -12
            : 0;

      const difficultyPenalty = Math.min(18, Math.round(Math.abs(pointsDiff) / 8));
      const rawSim =
        64 +
        foundationCoverage * 18 +
        progressionBonus +
        tokenDice * 10 +
        (hasSameSubtopic ? 4 : 0) +
        contentQualityAdjust -
        difficultyPenalty;
      const similarityScore = Math.min(96, Math.max(60, Math.round(rawSim)));

      const relationshipLabel =
        pointsDiff <= 0
          ? 'Tương đồng trực tiếp · Củng cố nền tảng'
          : pointsDiff <= 50
            ? 'Bài trước là nền móng (Base) · Nâng cấp tư duy nhẹ'
            : 'Mở rộng ứng dụng trên cùng dạng thuật toán';

      const foundationLinkReason = `Cùng thuộc kỹ năng "${targetSkillTag}" và chia sẻ nền tảng tư duy [${effectiveShared.join(', ')}]. Bài "${targetProblem?.title || 'hiện tại'}" đóng vai trò là nền móng (base) về cấu trúc xử lý để bạn áp dụng trực tiếp sang giải bài "${cand.title}".`;

      const difficultyFactor = Math.max(0.8, Math.min(1.35, candPoints / Math.max(1, basePoints)));
      const remainingMasteryHeadroom = Math.max(5, 100 - currentMastery);
      const minGain = Math.max(
        3,
        Math.round(remainingMasteryHeadroom * 0.1 * difficultyFactor * (similarityScore / 90)),
      );
      const maxGain = Math.max(minGain + 3, Math.min(22, Math.round(minGain * 1.55)));

      const minRiskDrop =
        currentRisk > 15
          ? Math.max(4, Math.round(currentRisk * 0.14 * (similarityScore / 90)))
          : Math.max(2, Math.round(currentRisk * 0.2));
      const maxRiskDrop = Math.max(minRiskDrop + 3, Math.min(25, Math.round(minRiskDrop * 1.5)));

      recommendedProblems.push({
        id: cand.id,
        title: cand.title,
        subtopic: cand.subtopic || targetSkillTag,
        category: cand.category || targetSkillTag,
        points: candPoints,
        similarityScore,
        sharedAlgorithmicTags: effectiveShared,
        relationshipLabel,
        foundationLinkReason,
        expectedMasteryGain: `+${minGain}% đến +${maxGain}% Độ thành thạo (M)`,
        expectedRiskReduction: `-${minRiskDrop}% đến -${maxRiskDrop}% Rủi ro lặp lỗi (R)`,
      });
    }

    recommendedProblems.sort((a, b) => b.similarityScore - a.similarityScore);
    const finalRecommendations = recommendedProblems.slice(0, 3);

    let recommendationStatus: 'AVAILABLE' | 'ALL_SOLVED_IN_SKILL' | 'NO_SIMILAR_FOUNDATION_PROBLEM' = 'AVAILABLE';
    let recommendationStatusMessage = '';

    if (finalRecommendations.length > 0) {
      recommendationStatus = 'AVAILABLE';
      recommendationStatusMessage = `Tìm thấy ${finalRecommendations.length} bài tập chưa hoàn thành có cùng nền tảng tư duy thuật toán trong kỹ năng "${targetSkillTag}".`;
    } else if (unsolvedSameSkillProblems.length === 0) {
      recommendationStatus = 'ALL_SOLVED_IN_SKILL';
      recommendationStatusMessage = `Bạn đã hoàn thành toàn bộ (${sameSkillProblems.length}/${sameSkillProblems.length}) bài tập thuộc chủ đề kỹ năng "${targetSkillTag}" trong nhóm. Không còn bài trống chưa làm để đề xuất.`;
    } else {
      recommendationStatus = 'NO_SIMILAR_FOUNDATION_PROBLEM';
      recommendationStatusMessage = `Các bài tập chưa làm còn lại trong chủ đề này thuộc nhánh thuật toán khác hoặc có độ khó chênh lệch lớn. Hệ thống tuân thủ nguyên tắc sư phạm: Không đề xuất bài tập lệch nền tảng tư duy.`;
    }

    const weakSkillReminders: Array<{
      skillTag: string;
      masteryScore: number;
      riskScore: number;
      unsolvedCount: number;
      recommendedProblemId: string;
      recommendedProblemTitle: string;
      reminderMessage: string;
    }> = [];

    for (const sk of allSkillsOverview) {
      if (sk.isCurrentSkill || !sk.hasAttempted) continue;
      if (sk.masteryScore < 50 || sk.riskScore >= 55) {
        const candidateProb = problemsInGroup.find((p) => {
          const pSkill = (p.subtopic && p.subtopic.trim()) || (p.category && p.category.trim()) || 'Kỹ năng lập trình';
          return pSkill === sk.skillTag && !solvedProblemIds.has(p.id);
        }) || problemsInGroup.find((p) => {
          const pSkill = (p.subtopic && p.subtopic.trim()) || (p.category && p.category.trim()) || 'Kỹ năng lập trình';
          return pSkill === sk.skillTag;
        });

        if (candidateProb) {
          const unsolvedInWeakSkill = Math.max(0, sk.totalProblemsCount - sk.solvedProblemsCount);
          weakSkillReminders.push({
            skillTag: sk.skillTag,
            masteryScore: sk.masteryScore,
            riskScore: sk.riskScore,
            unsolvedCount: unsolvedInWeakSkill,
            recommendedProblemId: candidateProb.id,
            recommendedProblemTitle: candidateProb.title,
            reminderMessage: `Kỹ năng trước của bạn là "${sk.skillTag}" hiện đang có Độ thành thạo thấp (M = ${sk.masteryScore}%) và Rủi ro lặp lỗi cao (R = ${sk.riskScore}%). Bạn vẫn có thể làm bài hiện tại, nhưng Hệ thống nhắc nhở bạn nên quay lại luyện tập củng cố kỹ năng "${sk.skillTag}" (gợi ý bài: "${candidateProb.title}") để làm vững nền tảng.`,
          });
        }
      }
    }

    return {
      currentPhase,
      phaseHeadline,
      phaseExplanation,
      masteryGapToTarget,
      riskExcessAboveTarget,
      sameSkillSolvedCount: sameSkillProblems.length - unsolvedSameSkillProblems.length,
      sameSkillTotalCount: sameSkillProblems.length,
      recommendationStatus,
      recommendationStatusMessage,
      recommendedProblems: finalRecommendations,
      weakSkillReminders,
    };
  }

  private tokenizeProblemText(text: string): Set<string> {
    const stopWords = new Set([
      'cho', 'hãy', 'viết', 'chương', 'trình', 'nhập', 'vào', 'xuất', 'ra', 'in',
      'một', 'các', 'của', 'và', 'hoặc', 'là', 'có', 'trong', 'với', 'đến', 'từ',
      'trên', 'dòng', 'đầu', 'tiên', 'kết', 'quả', 'bài', 'toán', 'dữ', 'liệu',
      'input', 'output', 'the', 'and', 'for', 'with',
    ]);
    const words = (text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_]+/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !stopWords.has(w));
    return new Set(words);
  }

  private extractAlgorithmicConceptTags(title: string, description: string, skillTag: string): string[] {
    const text = `${title || ''} ${description || ''} ${skillTag || ''}`.toLowerCase();
    const tags: string[] = [];

    const rules: Array<{ label: string; keywords: string[] }> = [
      {
        label: 'Nhập xuất & Biểu thức số học',
        keywords: ['tính tổng', 'hai số', 'nhập vào', 'in ra', 'cú pháp', 'biểu thức', 'trung bình cộng', 'phép cộng', 'phép nhân'],
      },
      {
        label: 'Chuyển đổi đơn vị & Công thức toán',
        keywords: ['celsius', 'fahrenheit', 'nhiệt độ', 'đổi đơn vị', 'giờ phút giây', 'vận tốc', 'quãng đường', 'công thức'],
      },
      {
        label: 'Hình học phẳng (Chu vi / Diện tích)',
        keywords: ['chu vi', 'diện tích', 'hình chữ nhật', 'hình tròn', 'tam giác', 'bán kính', 'chiều dài', 'chiều rộng', 'cạnh'],
      },
      {
        label: 'Cấu trúc Rẽ nhánh & Điều kiện',
        keywords: ['nếu', 'điều kiện', 'chẵn lẻ', 'lớn nhất', 'nhỏ nhất', 'so sánh', 'if', 'phân loại', 'năm nhuận'],
      },
      {
        label: 'Vòng lặp & Duyệt dãy số',
        keywords: ['vòng lặp', 'for', 'while', 'từ 1 đến n', 'dãy số', 'giai thừa', 'tổng dãy', 'đếm số', 'in số chẵn', 'in số lẻ'],
      },
      {
        label: 'Lập trình Hướng đối tượng (OOP - Class/Object)',
        keywords: ['oop', 'hướng đối tượng', 'lớp', 'class', 'object', 'đối tượng', 'thuộc tính', 'phương thức', 'constructor', 'đóng gói'],
      },
      {
        label: 'Kế thừa & Đa hình (OOP)',
        keywords: ['kế thừa', 'đa hình', 'inheritance', 'polymorphism', 'virtual', 'override', 'lớp cơ sở', 'lớp dẫn xuất'],
      },
      {
        label: 'Mảng 1 chiều & Duyệt tuyến tính',
        keywords: ['mảng', 'dãy a', 'phần tử', 'a[i]', 'tần suất', 'đánh dấu'],
      },
      {
        label: 'Ma trận & Mảng 2 chiều',
        keywords: ['ma trận', 'mảng 2 chiều', 'bảng kích thước', 'hàng và cột', 'a[i][j]', 'lưới ô vuông'],
      },
      {
        label: 'Xử lý Xâu ký tự (String)',
        keywords: ['xâu', 'chuỗi', 'ký tự', 'string', 'đối xứng', 'palindrome', 'từ trong xâu'],
      },
      {
        label: 'Sắp xếp & Tìm kiếm nhị phân / Hai con trỏ',
        keywords: ['sắp xếp', 'tăng dần', 'giảm dần', 'nhị phân', 'hai con trỏ', 'two pointers', 'binary search'],
      },
      {
        label: 'Mảng cộng dồn & Truy vấn đoạn',
        keywords: ['cộng dồn', 'prefix sum', 'truy vấn đoạn', 'tổng đoạn [l, r]', 'cập nhật đoạn'],
      },
      {
        label: 'Số học & Đồng dư (Modulo / Số nguyên tố)',
        keywords: ['số nguyên tố', 'ước chung', 'gcd', 'lcm', 'chia hết', 'modulo', '10^9 + 7', 'sàng'],
      },
      {
        label: 'Hàm & Chia nhỏ chương trình',
        keywords: ['viết hàm', 'hàm kiểm tra', 'chương trình con', 'tham số'],
      },
      {
        label: 'Cấu trúc Struct & Con trỏ',
        keywords: ['struct', 'cấu trúc', 'con trỏ', 'pointer', 'danh sách liên kết'],
      },
      {
        label: 'Đệ quy & Quay lui',
        keywords: ['đệ quy', 'quay lui', 'backtracking', 'sinh hoán vị', 'sinh nhị phân', 'tổ hợp'],
      },
      {
        label: 'Quy hoạch động (DP)',
        keywords: ['quy hoạch động', 'dynamic programming', 'dãy con tăng', 'cái túi', 'knapsack'],
      },
      {
        label: 'Chiến lược Tham lam (Greedy)',
        keywords: ['tham lam', 'greedy', 'lựa chọn tối ưu'],
      },
      {
        label: 'Đồ thị (BFS/DFS)',
        keywords: ['đồ thị', 'đỉnh', 'cạnh', 'đường đi ngắn nhất', 'bfs', 'dfs', 'liên thông'],
      },
    ];

    for (const r of rules) {
      if (r.keywords.some((kw) => text.includes(kw))) {
        tags.push(r.label);
      }
    }

    if (tags.length === 0 && skillTag) {
      tags.push(skillTag);
    }

    return tags.slice(0, 4);
  }

  private evaluateChallengeAnswer(answerText: string): string {
    const trimmed = (answerText || '').trim();
    if (trimmed.length < 15) {
      return 'Câu trả lời của bạn còn khá ngắn. Hãy bổ sung thêm phân tích về độ phức tạp thời gian O(...), kiểu dữ liệu cần dùng (ví dụ `long long` khi dữ liệu lớn) và các trường hợp biên (N = 0, số âm, giá trị cực đại).';
    }

    const lower = trimmed.toLowerCase();
    const mentionsComplexity = /o\s*\([^)]+\)|độ phức tạp|vòng lặp|tuyến tính|nhị phân|hằng số/.test(lower);
    const mentionsDataTypeOrOverflow = /long\s*long|int64|tràn số|overflow|kiểu dữ liệu|64-bit|10\^9|10\^18/.test(lower);
    const mentionsEdgeCase = /biên|edge|bằng 0|số âm|rỗng|nhỏ nhất|lớn nhất|chia cho 0/.test(lower);

    const strengths: string[] = [];
    const suggestions: string[] = [];

    if (mentionsComplexity) {
      strengths.push('đánh giá độ phức tạp thuật toán');
    } else {
      suggestions.push('ước lượng độ phức tạp thời gian/không gian (ví dụ O(1), O(N), O(N log N))');
    }

    if (mentionsDataTypeOrOverflow) {
      strengths.push('kiểm soát giới hạn kiểu dữ liệu / chống tràn số');
    } else {
      suggestions.push('kiểm tra miền giá trị dữ liệu để chọn kiểu `int` hay `long long`');
    }

    if (mentionsEdgeCase) {
      strengths.push('nhận diện trường hợp biên (Edge Cases)');
    } else {
      suggestions.push('xét thêm các test biên như giá trị 0, số âm hoặc giới hạn tối đa');
    }

    if (strengths.length >= 2) {
      return `Phân tích rất chặt chẽ! Bạn đã đề cập tốt tới ${strengths.join(' và ')}.${
        suggestions.length > 0 ? ` Để hoàn thiện hơn nữa, bạn có thể lưu ý thêm việc ${suggestions.join(', ')}.` : ''
      }`;
    }
    if (strengths.length === 1) {
      return `Hệ thống ghi nhận bạn đã chú ý tới ${strengths[0]}. Gợi ý mở rộng: Hãy kết hợp ${suggestions.join(' và ')} để lời giải vững vàng trước mọi bộ test ẩn.`;
    }
    return `Hệ thống đã ghi nhận lập luận của bạn (${trimmed.length} ký tự). Gợi ý chuyên sâu: Khi phân tích mở rộng, hãy nêu rõ ${suggestions.join(', ')} để tối ưu hóa toàn diện.`;
  }

  async updateActivityLifecycle(
    interventionId: string,
    studentId: string,
    dto: {
      lifecycleStatus?: 'pending' | 'in_progress' | 'answered' | 'completed' | 'skipped';
      currentStepIndex?: number;
      draftResponse?: any;
      challengeAnswer?: string;
    },
  ) {
    if (interventionId && interventionId.startsWith('decision_')) {
      const decisionId = interventionId.replace(/^decision_/, '');
      const decision = await (this.prisma.pedagogicalDecision as any).findUnique({
        where: { id: decisionId },
        select: { id: true, studentId: true },
      });
      if (!decision) {
        throw new NotFoundException('Quyết định sư phạm không tồn tại.');
      }
      if (decision.studentId !== studentId) {
        throw new ForbiddenException('Bạn không có quyền truy cập quyết định sư phạm này.');
      }
      return {
        success: true,
        id: interventionId,
        lifecycleStatus: dto.lifecycleStatus || 'completed',
        response: dto.challengeAnswer
          ? {
              challengeAnswer: dto.challengeAnswer,
              challengeFeedback: this.evaluateChallengeAnswer(dto.challengeAnswer),
            }
          : undefined,
      };
    }

    const intervention = await (this.prisma as any).groupAgentIntervention.findUnique({
      where: { id: interventionId },
    });

    if (!intervention) {
      throw new NotFoundException('Hoạt động học tập không tồn tại.');
    }

    if (intervention.studentId !== studentId) {
      throw new ForbiddenException('Bạn không có quyền truy cập hoạt động này.');
    }

    let prevResponse: any = {};
    if (intervention.responseJson) {
      try {
        prevResponse =
          typeof intervention.responseJson === 'string'
            ? JSON.parse(intervention.responseJson)
            : intervention.responseJson;
      } catch { }
    }

    if (dto.lifecycleStatus) {
      prevResponse.lifecycleStatus = dto.lifecycleStatus;
    }
    if (typeof dto.currentStepIndex === 'number') {
      prevResponse.currentStepIndex = dto.currentStepIndex;
    }
    if (dto.draftResponse !== undefined) {
      prevResponse.draftResponse = dto.draftResponse;
    }
    if (dto.challengeAnswer !== undefined) {
      prevResponse.challengeAnswer = dto.challengeAnswer;
      prevResponse.challengeFeedback = this.evaluateChallengeAnswer(dto.challengeAnswer);
      prevResponse.lifecycleStatus = 'completed';
    }
    prevResponse.updatedAt = new Date().toISOString();

    const dbStatus =
      prevResponse.lifecycleStatus === 'completed'
        ? 'ANSWERED'
        : intervention.status === 'DELIVERED'
          ? 'VIEWED'
          : intervention.status;

    await (this.prisma as any).groupAgentIntervention.update({
      where: { id: interventionId },
      data: {
        status: dbStatus,
        viewedAt: intervention.viewedAt || new Date(),
        responseJson: JSON.stringify(prevResponse),
      },
    });

    return {
      success: true,
      id: interventionId,
      lifecycleStatus: prevResponse.lifecycleStatus,
      currentStepIndex: prevResponse.currentStepIndex,
      response: prevResponse,
    };
  }

  async getStudentInterventions(studentId: string, groupId: string, skillTag?: string, problemId?: string) {
    const where: any = {
      studentId,
      groupId,
      status: { notIn: ['REJECTED', 'PENDING_APPROVAL'] },
    };
    if (problemId) {
      where.decision = { problemId };
    } else if (skillTag) {
      where.skillTag = skillTag;
    }

    const items = await (this.prisma as any).groupAgentIntervention.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        decision: {
          select: {
            id: true,
            problemId: true,
            status: true,
            diagnosis: true,
            rationale: true,
            goal: true,
            reassessCriteria: true,
            planSummary: true,
            evidenceJson: true,
            signalProfile: true,
            level: true,
            strategyLevel: true,
            diagnosisJson: true,
            issueKeysJson: true,
            decidedBy: true,
            createdAt: true,
          },
        },
      },
    });

    const mappedInterventions = items.map((i: any) => {
      const parsedContent = i.contentJson
        ? typeof i.contentJson === 'string'
          ? JSON.parse(i.contentJson)
          : i.contentJson
        : {};

      let parsedEvidence = null;
      if (i.decision?.evidenceJson) {
        try {
          parsedEvidence =
            typeof i.decision.evidenceJson === 'string'
              ? JSON.parse(i.decision.evidenceJson)
              : i.decision.evidenceJson;
        } catch { }
      }

      let parsedDiagnosisJson = null;
      if (i.decision?.diagnosisJson) {
        try {
          parsedDiagnosisJson =
            typeof i.decision.diagnosisJson === 'string'
              ? JSON.parse(i.decision.diagnosisJson)
              : i.decision.diagnosisJson;
        } catch { }
      }

      let parsedResponse: any = null;
      if (i.responseJson) {
        try {
          parsedResponse = typeof i.responseJson === 'string' ? JSON.parse(i.responseJson) : i.responseJson;
        } catch { }
      }

      if ((i.quizScore !== null || i.status === 'ANSWERED') && i.quizAnswerKeyJson) {
        try {
          const answerKeyData = JSON.parse(i.quizAnswerKeyJson);
          const keyItems: Array<{ questionId: string; answerIndex: number; explanation: string }> =
            answerKeyData.items || [];
          const keyMap = new Map<string, { answerIndex: number; explanation: string }>();
          for (const k of keyItems) {
            keyMap.set(k.questionId, { answerIndex: k.answerIndex, explanation: k.explanation });
          }

          if (!parsedResponse) {
            parsedResponse = { quizScore: i.quizScore, answers: [], feedback: [] };
          }

          if (!parsedResponse.feedback && parsedResponse.answers) {
            parsedResponse.feedback = parsedResponse.answers.map((a: any) => {
              const k = keyMap.get(a.questionId);
              return {
                questionId: a.questionId,
                userAnswerIndex: a.answerIndex,
                correctAnswerIndex: k?.answerIndex,
                isCorrect: k ? a.answerIndex === k.answerIndex : false,
                explanation: k?.explanation || '',
              };
            });
          } else if (Array.isArray(parsedResponse.feedback)) {
            parsedResponse.feedback = parsedResponse.feedback.map((fb: any) => {
              const k = keyMap.get(fb.questionId);
              const userAns = parsedResponse.answers?.find((a: any) => a.questionId === fb.questionId);
              return {
                ...fb,
                userAnswerIndex: fb.userAnswerIndex ?? userAns?.answerIndex,
                correctAnswerIndex: fb.correctAnswerIndex ?? k?.answerIndex,
                explanation: fb.explanation || k?.explanation || '',
              };
            });
          }
        } catch { }
      }

      return {
        id: i.id,
        decisionId: i.decisionId,
        problemId: i.decision?.problemId,
        decisionStatus: i.decision?.status,
        skillTag: i.skillTag,
        actionCode: i.actionCode,
        status: i.status,
        content: parsedContent,
        contentJson: parsedContent,
        responseJson: parsedResponse,
        quizScore: i.quizScore,
        diagnosis: i.decision?.diagnosis,
        rationale: i.decision?.rationale,
        goal: i.decision?.goal,
        reassessCriteria: i.decision?.reassessCriteria,
        planSummary: i.decision?.planSummary,
        evidence: parsedEvidence,
        diagnosisReport: parsedDiagnosisJson,
        strategyLevel: i.decision?.strategyLevel ?? i.decision?.level,
        signalProfile: i.decision?.signalProfile,
        level: i.decision?.strategyLevel ?? i.decision?.level,
        decidedBy: i.decision?.decidedBy,
        createdAt: i.createdAt,
      };
    });

    const existingDecisionIds = new Set(mappedInterventions.map((item) => item.decisionId).filter(Boolean));
    const decisionWhere: any = {
      studentId,
      groupId,
      status: { notIn: ['REJECTED'] },
    };
    if (problemId) {
      decisionWhere.problemId = problemId;
    } else if (skillTag) {
      decisionWhere.skillTag = skillTag;
    }

    const zeroActionDecisions = await (this.prisma.pedagogicalDecision as any).findMany({
      where: decisionWhere,
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    const l0Items: any[] = [];
    for (const d of zeroActionDecisions) {
      if (!existingDecisionIds.has(d.id)) {
        let parsedEvidence = null;
        if (d.evidenceJson) {
          try {
            parsedEvidence = typeof d.evidenceJson === 'string' ? JSON.parse(d.evidenceJson) : d.evidenceJson;
          } catch { }
        }
        let parsedDiagnosisJson = null;
        if (d.diagnosisJson) {
          try {
            parsedDiagnosisJson =
              typeof d.diagnosisJson === 'string' ? JSON.parse(d.diagnosisJson) : d.diagnosisJson;
          } catch { }
        }

        l0Items.push({
          id: `decision_${d.id}`,
          decisionId: d.id,
          problemId: d.problemId,
          decisionStatus: d.status,
          skillTag: d.skillTag,
          actionCode: 'L0_EVALUATION',
          status: 'DELIVERED',
          content: {},
          contentJson: {},
          responseJson: null,
          quizScore: null,
          diagnosis: d.diagnosis,
          rationale: d.rationale,
          goal: d.goal,
          reassessCriteria: d.reassessCriteria,
          planSummary: d.planSummary,
          evidence: parsedEvidence,
          diagnosisReport: parsedDiagnosisJson,
          strategyLevel: d.strategyLevel ?? d.level ?? 0,
          signalProfile: d.signalProfile,
          level: d.strategyLevel ?? d.level ?? 0,
          decidedBy: d.decidedBy,
          createdAt: d.createdAt,
        });
      }
    }

    const allItems = [...mappedInterventions, ...l0Items].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return allItems;
  }

  async markInterventionViewed(interventionId: string, studentId: string) {
    if (interventionId && interventionId.startsWith('decision_')) {
      const decisionId = interventionId.replace(/^decision_/, '');
      const decision = await (this.prisma.pedagogicalDecision as any).findUnique({
        where: { id: decisionId },
        select: { id: true, studentId: true },
      });
      if (!decision) {
        throw new NotFoundException('Quyết định sư phạm không tồn tại.');
      }
      if (decision.studentId !== studentId) {
        throw new ForbiddenException('Bạn không có quyền truy cập quyết định sư phạm này.');
      }
      return { id: interventionId, status: 'VIEWED' };
    }

    const intervention = await (this.prisma as any).groupAgentIntervention.findUnique({
      where: { id: interventionId },
    });

    if (!intervention) {
      throw new NotFoundException('Can thiệp không tồn tại.');
    }

    if (intervention.studentId !== studentId) {
      throw new ForbiddenException('Bạn không có quyền truy cập can thiệp này.');
    }

    if (intervention.status === 'DELIVERED') {
      return (this.prisma as any).groupAgentIntervention.update({
        where: { id: interventionId },
        data: {
          status: 'VIEWED',
          viewedAt: new Date(),
        },
      });
    }

    return intervention;
  }

  async submitQuizAnswer(interventionId: string, studentId: string, dto: SubmitQuizAnswerDto) {
    const intervention = await (this.prisma as any).groupAgentIntervention.findUnique({
      where: { id: interventionId },
    });

    if (!intervention) {
      throw new NotFoundException('Can thiệp không tồn tại.');
    }

    if (intervention.studentId !== studentId) {
      throw new ForbiddenException('Bạn không có quyền truy cập can thiệp này.');
    }

    if (intervention.actionCode !== 'A4') {
      throw new BadRequestException('Can thiệp này không phải là bài trắc nghiệm A4.');
    }

    if (!intervention.quizAnswerKeyJson) {
      throw new BadRequestException('Không tìm thấy bộ đáp án chấm điểm server.');
    }

    const answerKeyData = JSON.parse(intervention.quizAnswerKeyJson);
    const keyItems: Array<{ questionId: string; answerIndex: number; explanation: string }> =
      answerKeyData.items || [];

    const keyMap = new Map<string, { answerIndex: number; explanation: string }>();
    for (const k of keyItems) {
      keyMap.set(k.questionId, { answerIndex: k.answerIndex, explanation: k.explanation });
    }

    let correctCount = 0;
    const feedbackList: Array<{
      questionId: string;
      userAnswerIndex: number;
      correctAnswerIndex: number;
      isCorrect: boolean;
      explanation: string;
    }> = [];

    for (const ans of dto.answers) {
      const correctKey = keyMap.get(ans.questionId);
      if (correctKey) {
        const isMatch = ans.answerIndex === correctKey.answerIndex;
        if (isMatch) correctCount++;
        feedbackList.push({
          questionId: ans.questionId,
          userAnswerIndex: ans.answerIndex,
          correctAnswerIndex: correctKey.answerIndex,
          isCorrect: isMatch,
          explanation: correctKey.explanation,
        });
      }
    }

    const totalQuestions = keyItems.length || 1;
    const quizScore = Math.round((correctCount / totalQuestions) * 100);

    let prevResponse: any = {};
    if (intervention.responseJson) {
      try {
        prevResponse =
          typeof intervention.responseJson === 'string'
            ? JSON.parse(intervention.responseJson)
            : intervention.responseJson;
      } catch { }
    }

    const attemptsCount = Number(prevResponse.attemptsCount || 0) + 1;

    await (this.prisma as any).groupAgentIntervention.update({
      where: { id: interventionId },
      data: {
        status: 'ANSWERED',
        quizScore,
        responseJson: JSON.stringify({
          ...prevResponse,
          lifecycleStatus: 'completed',
          attemptsCount,
          answers: dto.answers,
          feedback: feedbackList,
          quizScore,
          totalQuestions,
          correctCount,
          updatedAt: new Date().toISOString(),
        }),
      },
    });

    this.logger.log(`Student ${studentId} completed quiz ${interventionId} with score ${quizScore}% (attempt #${attemptsCount})`);

    return {
      success: true,
      quizScore,
      totalQuestions,
      correctCount,
      attemptsCount,
      passed: quizScore >= 70,
      answers: dto.answers,
      feedback: feedbackList,
    };
  }

  async submitSocraticAnswer(interventionId: string, studentId: string, dto: SubmitSocraticAnswerDto) {
    const intervention = await (this.prisma as any).groupAgentIntervention.findUnique({
      where: { id: interventionId },
      include: {
        decision: true,
      },
    });

    if (!intervention) {
      throw new NotFoundException('Can thiệp không tồn tại.');
    }

    if (intervention.studentId !== studentId) {
      throw new ForbiddenException('Bạn không có quyền truy cập can thiệp này.');
    }

    if (intervention.actionCode !== 'A3') {
      throw new BadRequestException('Can thiệp này không phải là câu hỏi gợi mở A3.');
    }

    const diagnosis = intervention.decision?.diagnosis || '';
    const planSummary = intervention.decision?.planSummary || dto.planSummary || '';

    const systemPrompt = `Bạn là Hệ thống AI Agent Sư phạm hỗ trợ học lập trình C++.
QUY TẮC XƯNG HÔ BẮT BUỘC:
- Tự xưng là: "Hệ thống"
- Gọi người học là: "Bạn"
- TUYỆT ĐỐI KHÔNG dùng: "thầy", "cô", "mình", "tôi", "em", "học sinh", "học viên".
- Phản hồi súc tích (2-4 câu), khích lệ tư duy, phân tích đúng sai rõ ràng.

NHIỆM VỤ:
Đánh giá câu trả lời của người học đối với câu hỏi gợi mở sư phạm (Socratic Hint).
- Câu hỏi gợi mở: "${dto.question}"
- Câu trả lời của người học: "${dto.answer}"
- Ngữ cảnh chẩn đoán sự kiện: ${diagnosis}
- Chiến lược sư phạm hiện tại: ${planSummary}

BẮT BUỘC TRẢ VỀ DUY NHẤT ĐỊNH DẠNG JSON HỢP LỆ:
{
  "verdict": "CORRECT" | "PARTIALLY_CORRECT" | "INCORRECT",
  "isCorrect": boolean,
  "feedback": "...",
  "guidance": "..."
}`;

    const userPrompt = `Đánh giá câu trả lời của người học:\nCâu hỏi gợi mở: "${dto.question}"\nCâu trả lời của người học: "${dto.answer}"`;

    let evalResult = {
      verdict: 'CORRECT',
      isCorrect: true,
      feedback:
        'Hệ thống ghi nhận câu trả lời của bạn. Bạn đã nắm được điểm mấu chốt để xử lý yêu cầu của bài toán.',
      guidance: 'Hãy áp dụng nhận định này vào mã nguồn hoặc tiếp tục câu hỏi gợi mở kế tiếp nhé.',
    };

    const socraticCandidateModels = ['gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite-preview'];

    try {
      const combinedPrompt = `${systemPrompt}\n\n=========================================\n${userPrompt}\n\nLƯU Ý: Phản hồi DUY NHẤT một đối tượng JSON hợp lệ.`;

      const payload = {
        contents: [{ role: 'user', parts: [{ text: combinedPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 800,
          responseMimeType: 'application/json',
        },
      };

      const { data } = await this.geminiOrchestrator.callGeminiWithRotation(payload, {
        callerContext: 'GroupAgent:SocraticEvaluation',
        timeoutMs: 15000,
        models: socraticCandidateModels,
      });

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) {
        let cleaned = rawText.trim();
        cleaned = cleaned.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/, '').trim();
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        const jsonToParse = jsonMatch ? jsonMatch[0] : cleaned;

        const parsed = JSON.parse(jsonToParse);
        if (parsed && typeof parsed === 'object') {
          evalResult = {
            verdict: parsed.verdict || (parsed.isCorrect ? 'CORRECT' : 'PARTIALLY_CORRECT'),
            isCorrect: typeof parsed.isCorrect === 'boolean' ? parsed.isCorrect : parsed.verdict === 'CORRECT',
            feedback: parsed.feedback || evalResult.feedback,
            guidance: parsed.guidance || evalResult.guidance,
          };
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed to call LLM for Socratic evaluation, using default message: ${err?.message || err}`);
    }

    let prevResponse: any = {};
    if (intervention.responseJson) {
      try {
        prevResponse =
          typeof intervention.responseJson === 'string'
            ? JSON.parse(intervention.responseJson)
            : intervention.responseJson;
      } catch { }
    }

    let totalQuestions = 1;
    try {
      const parsedContent = JSON.parse(intervention.contentJson || '{}');
      if (Array.isArray(parsedContent.questions)) {
        totalQuestions = parsedContent.questions.length;
      }
    } catch { }

    const socraticAnswers = prevResponse.socraticAnswers || {};
    socraticAnswers[dto.questionKey] = {
      question: dto.question,
      answer: dto.answer,
      verdict: evalResult.verdict,
      isCorrect: evalResult.isCorrect,
      feedback: evalResult.feedback,
      guidance: evalResult.guidance,
      answeredAt: new Date().toISOString(),
    };
    prevResponse.socraticAnswers = socraticAnswers;

    const answeredCount = Object.keys(socraticAnswers).length;
    prevResponse.lifecycleStatus = answeredCount >= totalQuestions ? 'completed' : 'in_progress';
    prevResponse.currentStepIndex = Math.min(totalQuestions - 1, answeredCount);
    prevResponse.attemptsCount = Number(prevResponse.attemptsCount || 0) + 1;
    prevResponse.updatedAt = new Date().toISOString();

    await (this.prisma as any).groupAgentIntervention.update({
      where: { id: interventionId },
      data: {
        status: 'ANSWERED',
        responseJson: JSON.stringify(prevResponse),
      },
    });

    return {
      success: true,
      questionKey: dto.questionKey,
      verdict: evalResult.verdict,
      isCorrect: evalResult.isCorrect,
      feedback: evalResult.feedback,
      guidance: evalResult.guidance,
      answeredAt: new Date().toISOString(),
      lifecycleStatus: prevResponse.lifecycleStatus,
      currentStepIndex: prevResponse.currentStepIndex,
      allAnswers: socraticAnswers,
    };
  }

  async updateInterventionApproval(
    groupId: string,
    interventionId: string,
    action: 'APPROVE' | 'REJECT' | 'REVOKE',
    teacherId: string,
    editedContent?: any,
  ) {
    const intervention = await (this.prisma as any).groupAgentIntervention.findUnique({
      where: { id: interventionId },
    });

    if (!intervention || intervention.groupId !== groupId) {
      throw new NotFoundException('Can thiệp không tồn tại trong nhóm này.');
    }

    let newStatus = 'DELIVERED';
    if (action === 'REJECT') newStatus = 'REJECTED';
    if (action === 'REVOKE') newStatus = 'REVOKED';

    const updateData: any = { status: newStatus };
    if (editedContent && typeof editedContent === 'object') {
      updateData.contentJson = JSON.stringify(editedContent);
    }

    return (this.prisma as any).groupAgentIntervention.update({
      where: { id: interventionId },
      data: updateData,
    });
  }
}
