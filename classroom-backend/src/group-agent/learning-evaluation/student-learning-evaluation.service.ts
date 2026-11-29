import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { GeminiOrchestratorService } from '../../ai-agent/gemini-orchestrator.service';
import { isSubmissionAc } from '../../group-activity-analytics/skill-score.calculator';

export type EvaluationMode = 'INITIAL' | 'INCREMENTAL' | 'REBUILD';

export interface LearningEvent {
  submissionId: string;
  at: Date;
  problemTitle: string;
  skillTag: string;
  verdict: string;
  isAc: boolean;
  durationSeconds: number;
  mastery: number | null;
  risk: number | null;
  masteryDelta: number | null;
  planSummary?: string | null;
}

export interface CurrentCompetencyModel {
  summary: string;
  masteryLevel: 'XUAT_SAC' | 'KHA' | 'TRUNG_BINH' | 'CAN_CO_GANG' | 'NGUY_CO_CAO';
  masteryLevelLabel: string;
  averageMastery: number;
  averageRisk: number;
  strongestSkill: string;
  highestRiskSkill: string;
  analysis: string;
}

export interface LearningStyleModel {
  styleName: string;
  styleDescription: string;
  submissionHabit: string;
  debuggingBehavior: string;
}

export interface BehaviorAndPaceModel {
  learningPace: 'NHANH' | 'ON_DINH' | 'CHAM' | 'KHONG_DEU';
  learningPaceLabel: string;
  timeAllocationAnalysis: string;
  avgTimePerSubmissionFormatted: string;
  practiceRhythm: string;
  frequentErrorsAnalysis: string;
}

export interface LearnerModeling {
  currentCompetency: CurrentCompetencyModel;
  learningStyle: LearningStyleModel;
  behaviorAndPace: BehaviorAndPaceModel;
}

export interface SkillChartMetric {
  skillTag: string;
  submissionCount: number;
  acCount: number;
  acRate: number;
  mastery: number;
  risk: number;
}

export interface VerdictChartMetric {
  verdict: string;
  count: number;
  percentage: number;
}

export interface DurationBucketMetric {
  bucket: string;
  label: string;
  count: number;
  percentage: number;
}

export interface ProgressAttemptMetric {
  index: number;
  problemTitle: string;
  skillTag: string;
  verdict: string;
  isAc: boolean;
  durationSeconds: number;
  durationMinutes: number;
  mastery: number | null;
  risk: number | null;
}

export interface EvaluationChartEvidence {
  skillsMetrics: SkillChartMetric[];
  verdictDistribution: VerdictChartMetric[];
  durationBuckets: DurationBucketMetric[];
  recentProgression: ProgressAttemptMetric[];
  avgDurationMinutes: number;
  totalSubmissions: number;
  quickSubmitCount: number;
  quickSubmitRate: number;
}

export interface StudentEvaluationContent {
  overallSummary: string;
  learnerProfile?: string;
  learnerModeling: LearnerModeling;
  trend: 'IMPROVING' | 'STABLE' | 'DECLINING' | 'INSUFFICIENT_DATA';
  trendExplanation: string;
  strengths: string[];
  weaknesses: string[];
  skillInsights: Array<{
    skillTag: string;
    status: 'MASTERED' | 'PROGRESSING' | 'STRUGGLING' | 'REGRESSING';
    comment: string;
  }>;
  timeManagement: string;
  errorPatterns: string;
  latestChange: string;
  recommendations: string[];
}

const EVALUATION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    overallSummary: { type: 'STRING' },
    learnerProfile: { type: 'STRING' },
    learnerModeling: {
      type: 'OBJECT',
      properties: {
        currentCompetency: {
          type: 'OBJECT',
          properties: {
            summary: { type: 'STRING' },
            masteryLevel: { type: 'STRING', enum: ['XUAT_SAC', 'KHA', 'TRUNG_BINH', 'CAN_CO_GANG', 'NGUY_CO_CAO'] },
            masteryLevelLabel: { type: 'STRING' },
            averageMastery: { type: 'NUMBER' },
            averageRisk: { type: 'NUMBER' },
            strongestSkill: { type: 'STRING' },
            highestRiskSkill: { type: 'STRING' },
            analysis: { type: 'STRING' },
          },
          required: ['summary', 'masteryLevel', 'masteryLevelLabel', 'averageMastery', 'averageRisk', 'strongestSkill', 'highestRiskSkill', 'analysis'],
        },
        learningStyle: {
          type: 'OBJECT',
          properties: {
            styleName: { type: 'STRING' },
            styleDescription: { type: 'STRING' },
            submissionHabit: { type: 'STRING' },
            debuggingBehavior: { type: 'STRING' },
          },
          required: ['styleName', 'styleDescription', 'submissionHabit', 'debuggingBehavior'],
        },
        behaviorAndPace: {
          type: 'OBJECT',
          properties: {
            learningPace: { type: 'STRING', enum: ['NHANH', 'ON_DINH', 'CHAM', 'KHONG_DEU'] },
            learningPaceLabel: { type: 'STRING' },
            timeAllocationAnalysis: { type: 'STRING' },
            avgTimePerSubmissionFormatted: { type: 'STRING' },
            practiceRhythm: { type: 'STRING' },
            frequentErrorsAnalysis: { type: 'STRING' },
          },
          required: ['learningPace', 'learningPaceLabel', 'timeAllocationAnalysis', 'avgTimePerSubmissionFormatted', 'practiceRhythm', 'frequentErrorsAnalysis'],
        },
      },
      required: ['currentCompetency', 'learningStyle', 'behaviorAndPace'],
    },
    trend: { type: 'STRING', enum: ['IMPROVING', 'STABLE', 'DECLINING', 'INSUFFICIENT_DATA'] },
    trendExplanation: { type: 'STRING' },
    strengths: { type: 'ARRAY', items: { type: 'STRING' } },
    weaknesses: { type: 'ARRAY', items: { type: 'STRING' } },
    skillInsights: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          skillTag: { type: 'STRING' },
          status: { type: 'STRING', enum: ['MASTERED', 'PROGRESSING', 'STRUGGLING', 'REGRESSING'] },
          comment: { type: 'STRING' },
        },
        required: ['skillTag', 'status', 'comment'],
      },
    },
    timeManagement: { type: 'STRING' },
    errorPatterns: { type: 'STRING' },
    latestChange: { type: 'STRING' },
    recommendations: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: [
    'overallSummary',
    'learnerModeling',
    'trend',
    'trendExplanation',
    'strengths',
    'weaknesses',
    'skillInsights',
    'timeManagement',
    'errorPatterns',
    'latestChange',
    'recommendations',
  ],
};

const SYSTEM_INSTRUCTION = `Bạn là AI Agent Sư phạm (chuyên gia đánh giá năng lực lập trình thi đấu) viết báo cáo cho GIẢNG VIÊN.
Nhiệm vụ: đánh giá & nhận xét quá trình học tập của MỘT học sinh dựa trên dữ liệu nộp bài thực tế.

DỮ LIỆU MỖI BÀI NỘP CHỈ GỒM 4 TRƯỜNG: (1) kết quả chấm/biên dịch (AC, WA, TLE, MLE, RTE, CE), (2) kỹ năng của bài,
(3) điểm thành thạo M (0-100, kèm điểm rủi ro R và mức tăng/giảm ΔM so với lần nộp trước cùng kỹ năng), (4) thời gian làm bài (tính chính xác theo giây/phút/giờ).
Có thể kèm tóm tắt kế hoạch sư phạm (plan) mà Agent đã áp dụng sau bài nộp đó.

QUY TẮC CỐT LÕI - MÔ HÌNH HÓA NGƯỜI HỌC (3 TRỤ CỘT):
1. Năng lực hiện tại (currentCompetency):
   - Đánh giá dựa trên "Điểm thành thạo M" và "Điểm rủi ro R" theo từng kỹ năng.
   - Nêu rõ averageMastery, averageRisk, kỹ năng vững vàng nhất, kỹ năng có rủi ro cao nhất cần củng cố.
   - masteryLevel: XUAT_SAC (M>=80, R<30), KHA (M>=65, R<45), TRUNG_BINH (M>=50, R<60), CAN_CO_GANG (M>=30), NGUY_CO_CAO (R>=70 hoặc M<30).

2. Phong cách học tập (learningStyle):
   - Đánh giá dựa trên lịch sử làm bài và kết quả biên dịch (tần suất nộp, chuỗi lỗi, phản xạ sau khi thất bại).
   - Xác định styleName rõ ràng: e.g. "Thử - Sai liên tục (Trial & Error)" (nộp liên tiếp nhiều lần với lỗi CE/WA ngắn), "Cẩn trọng & Phân tích sâu (Reflective)" (ít nộp nhưng AC ngay, thời gian dài), "Kiên trì gỡ lỗi (Persistent Debugger)", "Vội vã nộp bài (Impulsive Submitter)".
   - Mô tả submissionHabit (thói quen nộp bài) và debuggingBehavior (cách học sinh phản ứng khi gặp lỗi CE, WA, TLE).

3. Hành vi và tiến độ học tập (behaviorAndPace):
   - Tốc độ học (learningPace): NHANH, ON_DINH, CHAM, KHONG_DEU.
   - Thời gian dành cho bài học (timeAllocationAnalysis): Hệ thống luôn ghi nhận thời gian làm bài chính xác ở phút/giờ qua durationSeconds. Phân tích rõ thời gian trung bình, học sinh có dành đủ thời gian suy nghĩ không hay nộp quá nhanh (<15s) thể hiện thói quen nộp vội; nhận diện bài làm sâu (>5-10 phút).
   - practiceRhythm: Nhịp độ luyện tập qua các ngày.
   - frequentErrorsAnalysis: Các lỗi sai hay gặp (CE, WA, TLE, MLE, RTE) gắn liền với thói quen làm bài.

QUY TẮC BỔ SUNG:
- Viết tiếng Việt, khách quan, súc tích, mang tính chuyên môn; xưng hô "học sinh".
- Mọi nhận định PHẢI dựa trên số liệu được cung cấp (trích dẫn con số: M, R, tỉ lệ AC, số lần nộp, thời gian). TUYỆT ĐỐI không bịa dữ liệu.
- skillInsights: liệt kê các kỹ năng học sinh đã luyện (ưu tiên kỹ năng có rủi ro cao hoặc thay đổi rõ), mỗi comment 1-2 câu.
- strengths/weaknesses/recommendations: 2-5 ý mỗi mục, mỗi ý 1 câu. recommendations là hành động cụ thể cho giảng viên.
- latestChange: mô tả cụ thể sự thay đổi mà (các) sự kiện nộp bài GẦN NHẤT gây ra so với trạng thái trước đó.`;

const MAX_HISTORY_LINES = 400;
const MAX_INCREMENTAL_EVENTS = 40;
const MAX_PLANS_IN_INITIAL = 15;
const STALE_GENERATING_MS = 3 * 60 * 1000;

@Injectable()
export class StudentLearningEvaluationService {
  private readonly logger = new Logger(StudentLearningEvaluationService.name);
  private readonly queues = new Map<string, Promise<any>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiOrchestratorService,
  ) {}

  private get db(): any {
    return this.prisma as any;
  }

  async assertTeacherManageGroup(teacherId: string, teacherRole: string, groupId: string) {
    if (teacherRole === 'ADMIN') return;
    const isOwner = await this.prisma.group.findFirst({ where: { id: groupId, createdById: teacherId } });
    if (isOwner) return;
    const hasPerm = await this.prisma.userGroupPermission.findFirst({ where: { groupId, userId: teacherId } });
    if (!hasPerm) throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
  }

  async getEvaluation(groupId: string, studentId: string) {
    const record = await this.db.groupStudentEvaluation.findUnique({
      where: { groupId_studentId: { groupId, studentId } },
    });

    const totalSubmissions = await this.prisma.contestSubmission.count({
      where: { studentId, problem: { groupId }, result: { isNot: null } },
    });

    if (!record) {
      return {
        exists: false,
        status: 'IDLE',
        version: 0,
        processedSubmissions: 0,
        totalSubmissions,
        pendingEvents: totalSubmissions,
        evaluation: null,
      };
    }

    let status: string = record.status;
    if (status === 'GENERATING' && Date.now() - new Date(record.updatedAt).getTime() > STALE_GENERATING_MS && !this.queues.has(this.key(groupId, studentId))) {
      status = record.evaluationJson ? 'IDLE' : 'FAILED';
    }

    const pendingEvents = record.lastSubmissionAt
      ? await this.prisma.contestSubmission.count({
          where: { studentId, problem: { groupId }, result: { isNot: null }, createdAt: { gt: record.lastSubmissionAt } },
        })
      : totalSubmissions;

    const chartEvidence = record.evaluationJson ? await this.buildEvaluationChartEvidence(groupId, studentId) : null;

    return {
      exists: !!record.evaluationJson,
      status,
      version: record.version,
      processedSubmissions: record.processedSubmissions,
      totalSubmissions,
      pendingEvents,
      lastUpdateMode: record.lastUpdateMode,
      lastEvent: this.safeParse(record.lastEventJson),
      evaluation: this.safeParse(record.evaluationJson),
      chartEvidence,
      errorMessage: status === 'FAILED' ? record.errorMessage : null,
      llmModel: record.llmModel,
      updatedAt: record.updatedAt,
      createdAt: record.createdAt,
    };
  }

  async buildEvaluationChartEvidence(groupId: string, studentId: string): Promise<EvaluationChartEvidence | null> {
    try {
      const events = await this.loadLearningEvents(groupId, studentId);
      if (!events || events.length === 0) return null;

      const totalSubmissions = events.length;

      const bySkill = new Map<string, LearningEvent[]>();
      events.forEach((e) => {
        if (!bySkill.has(e.skillTag)) bySkill.set(e.skillTag, []);
        bySkill.get(e.skillTag)!.push(e);
      });

      const skillsMetrics: SkillChartMetric[] = [];
      bySkill.forEach((list, skillTag) => {
        const acCount = list.filter((e) => e.isAc).length;
        const acRate = list.length > 0 ? Math.round((acCount / list.length) * 100) : 0;
        const last = list[list.length - 1];
        skillsMetrics.push({
          skillTag,
          submissionCount: list.length,
          acCount,
          acRate,
          mastery: last.mastery !== null ? last.mastery : 50,
          risk: last.risk !== null ? last.risk : 50,
        });
      });

      skillsMetrics.sort((a, b) => b.submissionCount - a.submissionCount);

      const verdicts: Record<string, number> = {};
      events.forEach((e) => {
        verdicts[e.verdict] = (verdicts[e.verdict] || 0) + 1;
      });
      const verdictDistribution: VerdictChartMetric[] = Object.entries(verdicts)
        .sort((a, b) => b[1] - a[1])
        .map(([verdict, count]) => ({
          verdict,
          count,
          percentage: totalSubmissions > 0 ? Math.round((count / totalSubmissions) * 100) : 0,
        }));

      let bQuick = 0;
      let bFast = 0;
      let bMedium = 0;
      let bDeep = 0;
      events.forEach((e) => {
        const s = e.durationSeconds;
        if (s < 15) bQuick++;
        else if (s <= 120) bFast++;
        else if (s <= 600) bMedium++;
        else bDeep++;
      });

      const durationBuckets: DurationBucketMetric[] = [
        { bucket: 'QUICK', label: '< 15s (Nộp vội/thử)', count: bQuick, percentage: Math.round((bQuick / totalSubmissions) * 100) },
        { bucket: 'FAST', label: '15s - 2m (Nhanh)', count: bFast, percentage: Math.round((bFast / totalSubmissions) * 100) },
        { bucket: 'MEDIUM', label: '2m - 10m (Vừa)', count: bMedium, percentage: Math.round((bMedium / totalSubmissions) * 100) },
        { bucket: 'DEEP', label: '> 10m (Sâu)', count: bDeep, percentage: Math.round((bDeep / totalSubmissions) * 100) },
      ];

      const recentSlice = events.slice(-20);
      const recentProgression: ProgressAttemptMetric[] = recentSlice.map((e, idx) => ({
        index: events.length - recentSlice.length + idx + 1,
        problemTitle: e.problemTitle,
        skillTag: e.skillTag,
        verdict: e.verdict,
        isAc: e.isAc,
        durationSeconds: e.durationSeconds,
        durationMinutes: Math.round((e.durationSeconds / 60) * 10) / 10,
        mastery: e.mastery,
        risk: e.risk,
      }));

      const totalSeconds = events.reduce((acc, e) => acc + e.durationSeconds, 0);
      const avgDurationMinutes = totalSubmissions > 0 ? Math.round((totalSeconds / totalSubmissions / 60) * 10) / 10 : 0;

      return {
        skillsMetrics,
        verdictDistribution,
        durationBuckets,
        recentProgression,
        avgDurationMinutes,
        totalSubmissions,
        quickSubmitCount: bQuick,
        quickSubmitRate: Math.round((bQuick / totalSubmissions) * 100),
      };
    } catch (err: any) {
      this.logger.warn(`Failed to build evaluation chart evidence: ${err?.message || err}`);
      return null;
    }
  }

  async triggerManual(groupId: string, studentId: string, mode: 'AUTO' | 'REBUILD' = 'AUTO') {
    const member = await this.prisma.groupMember.findFirst({ where: { groupId, studentId } });
    if (!member) throw new ForbiddenException('Học sinh không thuộc nhóm này.');

    this.enqueue(groupId, studentId, mode === 'REBUILD').catch((e) =>
      this.logger.warn(`[Evaluation] manual trigger failed: ${e.message}`),
    );
    await new Promise((r) => setTimeout(r, 150));
    return this.getEvaluation(groupId, studentId);
  }

  async handleSubmissionEvent(groupId: string, studentId: string) {
    const policy = await this.db.groupAgentPolicy.findUnique({ where: { groupId } }).catch(() => null);
    if (policy && policy.enabled === false) {
      return { updated: false, reason: 'AGENT_DISABLED' };
    }

    const record = await this.db.groupStudentEvaluation.findUnique({
      where: { groupId_studentId: { groupId, studentId } },
    });

    if (!record || !record.evaluationJson) {
      this.logger.log(`[Evaluation] Bỏ qua tự động cho student=${studentId}: Chưa có bản đánh giá ban đầu (chờ giảng viên khởi tạo lần đầu từ UI).`);
      return { updated: false, reason: 'NO_INITIAL_EVALUATION' };
    }

    const result = await this.enqueue(groupId, studentId, false);
    const group = await this.prisma.group.findUnique({ where: { id: groupId }, select: { createdById: true } });
    return { ...result, groupOwnerId: group?.createdById };
  }

  private key(groupId: string, studentId: string) {
    return `${groupId}:${studentId}`;
  }

  private enqueue(groupId: string, studentId: string, forceRebuild: boolean) {
    const k = this.key(groupId, studentId);
    const prev = this.queues.get(k) || Promise.resolve();
    const next = prev
      .catch(() => undefined)
      .then(() => this.runUpdate(groupId, studentId, forceRebuild));
    this.queues.set(k, next);
    next
      .catch(() => undefined)
      .finally(() => {
        if (this.queues.get(k) === next) this.queues.delete(k);
      });
    return next;
  }

  private async runUpdate(
    groupId: string,
    studentId: string,
    forceRebuild: boolean,
  ): Promise<{ updated: boolean; mode?: EvaluationMode; version?: number; reason?: string }> {
    const record = await this.db.groupStudentEvaluation.findUnique({
      where: { groupId_studentId: { groupId, studentId } },
    });

    const previousEvaluation: StudentEvaluationContent | null = this.safeParse(record?.evaluationJson);
    const allEvents = await this.loadLearningEvents(groupId, studentId);
    if (allEvents.length === 0) {
      return { updated: false, reason: 'NO_SUBMISSIONS' };
    }

    const lastAt: Date | null = record?.lastSubmissionAt ? new Date(record.lastSubmissionAt) : null;
    const newEvents = lastAt ? allEvents.filter((e) => e.at.getTime() > lastAt.getTime()) : allEvents;

    let mode: EvaluationMode;
    if (forceRebuild) {
      mode = 'REBUILD';
    } else if (!previousEvaluation) {
      mode = 'INITIAL';
    } else if (newEvents.length === 0) {
      return { updated: false, reason: 'UP_TO_DATE' };
    } else if (newEvents.length > MAX_INCREMENTAL_EVENTS) {
      mode = 'REBUILD';
    } else {
      mode = 'INCREMENTAL';
    }

    await this.db.groupStudentEvaluation.upsert({
      where: { groupId_studentId: { groupId, studentId } },
      update: { status: 'GENERATING', errorMessage: null },
      create: { groupId, studentId, status: 'GENERATING' },
    });

    try {
      const student = await this.prisma.student.findUnique({ where: { id: studentId }, select: { name: true } });
      const prompt =
        mode === 'INCREMENTAL'
          ? this.buildIncrementalPrompt(student?.name || 'Học sinh', previousEvaluation!, newEvents, allEvents)
          : this.buildFullHistoryPrompt(student?.name || 'Học sinh', allEvents);

      this.logger.log(
        `[Evaluation] ${mode} for student=${studentId} group=${groupId} (events: total=${allEvents.length}, new=${newEvents.length}, promptChars=${prompt.length})`,
      );

      const { json, model } = await this.gemini.generateJson<StudentEvaluationContent>(prompt, {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseSchema: EVALUATION_RESPONSE_SCHEMA,
        temperature: 0.3,
        thinkingLevel: 'low',
        maxOutputTokens: 6144,
        timeoutMs: mode === 'INCREMENTAL' ? 40000 : 70000,
        callerContext: `StudentEvaluation:${mode}`,
      });

      const evaluation = this.normalizeEvaluation(json);
      const latest = allEvents[allEvents.length - 1];
      const eventsForMeta = mode === 'INCREMENTAL' ? newEvents : [latest];

      const saved = await this.db.groupStudentEvaluation.update({
        where: { groupId_studentId: { groupId, studentId } },
        data: {
          evaluationJson: JSON.stringify(evaluation),
          version: { increment: 1 },
          processedSubmissions: allEvents.length,
          lastSubmissionId: latest.submissionId,
          lastSubmissionAt: latest.at,
          lastUpdateMode: mode,
          lastEventJson: JSON.stringify({
            mode,
            newEventCount: mode === 'INCREMENTAL' ? newEvents.length : allEvents.length,
            events: eventsForMeta.slice(-5).map((e) => ({
              submissionId: e.submissionId,
              at: e.at,
              problemTitle: e.problemTitle,
              skillTag: e.skillTag,
              verdict: e.verdict,
              durationSeconds: e.durationSeconds,
              mastery: e.mastery,
              risk: e.risk,
              masteryDelta: e.masteryDelta,
            })),
          }),
          status: 'IDLE',
          errorMessage: null,
          llmModel: model,
        },
      });

      this.logger.log(`✅ [Evaluation] Saved v${saved.version} (${mode}) for student=${studentId}`);
      return { updated: true, mode, version: saved.version };
    } catch (err: any) {
      this.logger.warn(`[Evaluation] ${mode} failed for student=${studentId}: ${err.message}`);
      await this.db.groupStudentEvaluation
        .update({
          where: { groupId_studentId: { groupId, studentId } },
          data: { status: 'FAILED', errorMessage: String(err.message || err).slice(0, 1000) },
        })
        .catch(() => undefined);
      throw err;
    }
  }

  private getSkillTag(problem?: { subtopic?: string | null; category?: string | null } | null): string {
    return (problem?.subtopic && problem.subtopic.trim()) || problem?.category || 'Kỹ năng tổng hợp';
  }

  private shortVerdict(verdict?: string | null, score?: number | null, success?: boolean | null): string {
    if (isSubmissionAc({ verdict, score, success })) return 'AC';
    const v = (verdict || '').toUpperCase();
    if (v.includes('CE') || v.includes('COMPIL')) return 'CE';
    if (v.includes('TLE') || v.includes('TIME')) return 'TLE';
    if (v.includes('MLE') || v.includes('MEMORY')) return 'MLE';
    if (v.includes('RTE') || v.includes('RUNTIME')) return 'RTE';
    return 'WA';
  }

  private async loadLearningEvents(groupId: string, studentId: string): Promise<LearningEvent[]> {
    const submissions = await this.prisma.contestSubmission.findMany({
      where: { studentId, problem: { groupId }, result: { isNot: null } },
      select: {
        id: true,
        createdAt: true,
        durationSeconds: true,
        problemId: true,
        problem: { select: { title: true, category: true, subtopic: true } },
        result: { select: { verdict: true, score: true, success: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    if (submissions.length === 0) return [];

    const snapshots = await this.db.groupSkillScoreSnapshot.findMany({
      where: { groupId, studentId },
      select: { submissionId: true, skillTag: true, masteryScore: true, riskScore: true },
    });
    const snapMap = new Map<string, { masteryScore: number; riskScore: number }>(
      snapshots.map((s: any) => [s.submissionId, s]),
    );

    const decisions = await this.prisma.pedagogicalDecision.findMany({
      where: { groupId, studentId },
      select: { id: true, problemId: true, planSummary: true, diagnosis: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    const usedDecisionIds = new Set<string>();

    const lastMasteryBySkill = new Map<string, number>();
    return submissions.map((s) => {
      const skillTag = this.getSkillTag(s.problem);
      const snap = snapMap.get(s.id);
      const mastery = snap ? Math.round(snap.masteryScore * 10) / 10 : null;
      const risk = snap ? Math.round(snap.riskScore * 10) / 10 : null;
      let masteryDelta: number | null = null;
      if (mastery !== null) {
        const prev = lastMasteryBySkill.get(skillTag);
        masteryDelta = prev !== undefined ? Math.round((mastery - prev) * 10) / 10 : null;
        lastMasteryBySkill.set(skillTag, mastery);
      }

      const subAt = new Date(s.createdAt).getTime();
      const decision = decisions.find(
        (d) =>
          !usedDecisionIds.has(d.id) &&
          d.problemId === s.problemId &&
          new Date(d.createdAt).getTime() >= subAt &&
          new Date(d.createdAt).getTime() - subAt <= 10 * 60 * 1000,
      );
      if (decision) usedDecisionIds.add(decision.id);

      return {
        submissionId: s.id,
        at: new Date(s.createdAt),
        problemTitle: s.problem?.title || 'Bài tập',
        skillTag,
        verdict: this.shortVerdict(s.result?.verdict, s.result?.score, s.result?.success),
        isAc: isSubmissionAc({ verdict: s.result?.verdict, score: s.result?.score, success: s.result?.success }),
        durationSeconds: Math.max(0, s.durationSeconds || 0),
        mastery,
        risk,
        masteryDelta,
        planSummary: decision?.planSummary || decision?.diagnosis || null,
      };
    });
  }

  private fmtDuration(sec: number): string {
    if (!sec) return '0s';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    if (m >= 60) return `${Math.floor(m / 60)}h${m % 60}m`;
    return m > 0 ? `${m}m${s}s` : `${s}s`;
  }

  private fmtDate(d: Date): string {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }

  private eventLine(e: LearningEvent, idx: number): string {
    const m = e.mastery !== null ? `M=${e.mastery}` : 'M=?';
    const delta = e.masteryDelta !== null ? `(${e.masteryDelta >= 0 ? '+' : ''}${e.masteryDelta})` : '';
    const r = e.risk !== null ? `R=${e.risk}` : 'R=?';
    return `#${idx} | ${this.fmtDate(e.at)} | ${e.problemTitle} | ${e.skillTag} | ${e.verdict} | ${this.fmtDuration(e.durationSeconds)} | ${m}${delta} ${r}`;
  }

  private computeLearnerStatistics(events: LearningEvent[]) {
    const totalSubmissions = events.length;
    const acCount = events.filter((e) => e.isAc).length;
    const acRate = totalSubmissions > 0 ? Math.round((acCount / totalSubmissions) * 100) : 0;
    const totalDurationSeconds = events.reduce((sum, e) => sum + e.durationSeconds, 0);
    const avgDurationSeconds = totalSubmissions > 0 ? Math.round(totalDurationSeconds / totalSubmissions) : 0;

    let quickCount = 0;
    let mediumCount = 0;
    let deepCount = 0;
    events.forEach((e) => {
      if (e.durationSeconds < 15) quickCount++;
      else if (e.durationSeconds <= 300) mediumCount++;
      else deepCount++;
    });

    const verdictDistribution: Record<string, number> = {};
    events.forEach((e) => {
      verdictDistribution[e.verdict] = (verdictDistribution[e.verdict] || 0) + 1;
    });

    const latestBySkill = new Map<string, LearningEvent>();
    events.forEach((e) => latestBySkill.set(e.skillTag, e));

    const skillList = Array.from(latestBySkill.values()).filter((e) => e.mastery !== null);
    const avgMastery = skillList.length
      ? Math.round((skillList.reduce((acc, e) => acc + (e.mastery || 0), 0) / skillList.length) * 10) / 10
      : 0;
    const avgRisk = skillList.length
      ? Math.round((skillList.reduce((acc, e) => acc + (e.risk || 0), 0) / skillList.length) * 10) / 10
      : 0;

    const sortedByMastery = [...skillList].sort((a, b) => (b.mastery || 0) - (a.mastery || 0));
    const sortedByRisk = [...skillList].sort((a, b) => (b.risk || 0) - (a.risk || 0));

    const strongestSkill = sortedByMastery[0] ? `${sortedByMastery[0].skillTag} (M=${sortedByMastery[0].mastery}%, R=${sortedByMastery[0].risk}%)` : 'Chưa xác định';
    const highestRiskSkill = sortedByRisk[0] ? `${sortedByRisk[0].skillTag} (M=${sortedByRisk[0].mastery}%, R=${sortedByRisk[0].risk}%)` : 'Chưa xác định';

    return {
      totalSubmissions,
      acCount,
      acRate,
      totalDurationSeconds,
      totalDurationFormatted: this.fmtDuration(totalDurationSeconds),
      avgDurationSeconds,
      avgDurationFormatted: this.fmtDuration(avgDurationSeconds),
      quickCount,
      mediumCount,
      deepCount,
      verdictDistribution,
      avgMastery,
      avgRisk,
      strongestSkill,
      highestRiskSkill,
    };
  }

  private buildSkillTable(events: LearningEvent[]): string {
    const bySkill = new Map<string, LearningEvent[]>();
    events.forEach((e) => {
      if (!bySkill.has(e.skillTag)) bySkill.set(e.skillTag, []);
      bySkill.get(e.skillTag)!.push(e);
    });

    const rows: string[] = [];
    bySkill.forEach((list, skill) => {
      const ac = list.filter((e) => e.isAc).length;
      const problems = new Set(list.map((e) => e.problemTitle)).size;
      const solved = new Set(list.filter((e) => e.isAc).map((e) => e.problemTitle)).size;
      const totalTime = list.reduce((acc, e) => acc + e.durationSeconds, 0);
      const ms = list.map((e) => e.mastery).filter((v): v is number => v !== null);
      const last = list[list.length - 1];
      const verdicts: Record<string, number> = {};
      list.forEach((e) => (verdicts[e.verdict] = (verdicts[e.verdict] || 0) + 1));
      const verdictStr = Object.entries(verdicts)
        .sort((a, b) => b[1] - a[1])
        .map(([v, c]) => `${v}:${c}`)
        .join(',');
      rows.push(
        `- ${skill}: ${list.length} lượt nộp, ${solved}/${problems} bài AC, tỉ lệ AC ${Math.round((ac / list.length) * 100)}% [${verdictStr}]; ` +
          `M đầu=${ms[0] ?? '?'} → cao nhất=${ms.length ? Math.max(...ms) : '?'} → thấp nhất=${ms.length ? Math.min(...ms) : '?'} → hiện tại=${last.mastery ?? '?'}; R hiện tại=${last.risk ?? '?'}; ` +
          `tổng thời gian ${this.fmtDuration(totalTime)}, TB ${this.fmtDuration(Math.round(totalTime / list.length))}/lượt`,
      );
    });
    return rows.join('\n');
  }

  private buildFullHistoryPrompt(studentName: string, events: LearningEvent[]): string {
    const stats = this.computeLearnerStatistics(events);
    const startIdx = Math.max(0, stats.totalSubmissions - MAX_HISTORY_LINES);
    const lines = events.slice(startIdx).map((e, i) => this.eventLine(e, startIdx + i + 1));
    const plans = events
      .map((e, i) => ({ e, i }))
      .filter((x) => x.e.planSummary)
      .slice(-MAX_PLANS_IN_INITIAL)
      .map((x) => `- Sau bài nộp #${x.i + 1} (${x.e.problemTitle}, ${x.e.verdict}): ${String(x.e.planSummary).slice(0, 240)}`);

    const verdictBreakdown = Object.entries(stats.verdictDistribution)
      .map(([v, c]) => `${v}: ${c} lượt (${Math.round((c / stats.totalSubmissions) * 100)}%)`)
      .join(', ');

    return `CHẾ ĐỘ: ĐÁNH GIÁ BAN ĐẦU TỪ TOÀN BỘ LỊCH SỬ
Học sinh: ${studentName}
Tổng quan: ${stats.totalSubmissions} lượt nộp, ${stats.acCount} lượt AC (${stats.acRate}%), tổng thời gian làm bài ${stats.totalDurationFormatted}.
Khoảng thời gian: ${this.fmtDate(events[0].at)} → ${this.fmtDate(events[stats.totalSubmissions - 1].at)}.

## 📊 THỐNG KÊ ĐỊNH LƯỢNG MÔ HÌNH HÓA NGƯỜI HỌC:
1. Năng lực hiện tại (M & R):
   - Điểm thành thạo trung bình: ${stats.avgMastery}% | Điểm rủi ro trung bình: ${stats.avgRisk}%
   - Kỹ năng vững vàng nhất: ${stats.strongestSkill}
   - Kỹ năng có rủi ro cao nhất: ${stats.highestRiskSkill}
2. Phong cách học tập từ kết quả biên dịch:
   - Phân bố kết quả biên dịch: ${verdictBreakdown}
3. Hành vi & tiến độ học tập:
   - Tổng thời gian làm bài: ${stats.totalDurationFormatted}
   - Thời gian làm bài trung bình mỗi lượt nộp: ${stats.avgDurationFormatted}
   - Phân bổ thời gian: Lượt nộp tức thì (< 15s): ${stats.quickCount} lượt (${Math.round((stats.quickCount / stats.totalSubmissions) * 100)}%); Lượt nộp vừa (15s - 5m): ${stats.mediumCount} lượt; Lượt nộp sâu (> 5m): ${stats.deepCount} lượt.

## TỔNG HỢP THEO KỸ NĂNG
${this.buildSkillTable(events)}

## LỊCH SỬ NỘP BÀI (theo thời gian)${startIdx > 0 ? ` — hiển thị ${MAX_HISTORY_LINES} lượt gần nhất, ${startIdx} lượt cũ hơn đã được gộp ở bảng tổng hợp` : ''}
Định dạng: #STT | thời điểm | bài tập | kỹ năng | kết quả | thời gian làm bài | M(ΔM) R
${lines.join('\n')}

## TÓM TẮT PLAN SƯ PHẠM AGENT ĐÃ ÁP DỤNG (gần nhất)
${plans.length ? plans.join('\n') : '- (chưa có plan nào)'}

Hãy viết bản ĐÁNH GIÁ & NHẬN XÉT đầy đủ, chú trọng MÔ HÌNH HÓA NGƯỜI HỌC theo 3 trụ cột (Năng lực hiện tại, Phong cách học tập, Hành vi và tiến độ học tập).`;
  }

  private buildIncrementalPrompt(
    studentName: string,
    previous: StudentEvaluationContent,
    newEvents: LearningEvent[],
    allEvents: LearningEvent[],
  ): string {
    const stats = this.computeLearnerStatistics(allEvents);
    const offset = allEvents.length - newEvents.length;
    const eventBlocks = newEvents.map((e, i) => {
      const line = this.eventLine(e, offset + i + 1);
      return e.planSummary ? `${line}\n   ↳ Plan Agent: ${String(e.planSummary).slice(0, 300)}` : line;
    });

    const latestBySkill = new Map<string, LearningEvent>();
    allEvents.forEach((e) => latestBySkill.set(e.skillTag, e));
    const touched = new Set(newEvents.map((e) => e.skillTag));
    const skillState = Array.from(latestBySkill.values())
      .map((e) => `- ${e.skillTag}: M=${e.mastery ?? '?'} R=${e.risk ?? '?'}${touched.has(e.skillTag) ? ' (vừa thay đổi)' : ''}`)
      .join('\n');

    return `CHẾ ĐỘ: CẬP NHẬT ĐÁNH GIÁ THEO SỰ KIỆN MỚI (vòng lặp khép kín)
Học sinh: ${studentName}
Lũy kế sau sự kiện mới: ${stats.totalSubmissions} lượt nộp, ${stats.acCount} lượt AC (${stats.acRate}%), tổng thời gian làm bài ${stats.totalDurationFormatted}.
Điểm M trung bình: ${stats.avgMastery}%, Điểm R trung bình: ${stats.avgRisk}%.

## BẢN ĐÁNH GIÁ & NHẬN XÉT HIỆN TẠI (trước sự kiện mới)
${JSON.stringify(previous)}

## SỰ KIỆN NỘP BÀI MỚI (${newEvents.length})
Định dạng: #STT | thời điểm | bài tập | kỹ năng | kết quả | thời gian làm bài | M(ΔM) R
${eventBlocks.join('\n')}

## TRẠNG THÁI KỸ NĂNG HIỆN TẠI
${skillState}

YÊU CẦU: Với sự kiện mới này, học sinh đã thay đổi như thế nào? Hãy CẬP NHẬT bản đánh giá:
- CẬP NHẬT learnerModeling theo 3 trụ cột: Năng lực hiện tại (M & R mới), Phong cách học tập, Hành vi và tiến độ học tập (thời gian làm bài, tốc độ học).
- Cập nhật skillInsights cho kỹ năng vừa thay đổi theo M/R mới.
- latestChange: nêu rõ sự kiện mới đã làm thay đổi gì (kết quả, ΔM, R, thời gian làm bài, so với xu hướng trước đó, phản hồi với plan trước nếu có).
Trả về bản đánh giá HOÀN CHỈNH mới (sẽ ghi đè bản cũ).`;
  }

  private normalizeEvaluation(raw: any): StudentEvaluationContent {
    const str = (v: any) => (typeof v === 'string' ? v.trim() : '');
    const num = (v: any, fallback = 0) => (typeof v === 'number' && !isNaN(v) ? Math.round(v * 10) / 10 : fallback);
    const arr = (v: any) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()) : []);
    const trends = ['IMPROVING', 'STABLE', 'DECLINING', 'INSUFFICIENT_DATA'];
    const statuses = ['MASTERED', 'PROGRESSING', 'STRUGGLING', 'REGRESSING'];
    const masteryLevels = ['XUAT_SAC', 'KHA', 'TRUNG_BINH', 'CAN_CO_GANG', 'NGUY_CO_CAO'];
    const paces = ['NHANH', 'ON_DINH', 'CHAM', 'KHONG_DEU'];

    const rawLm = raw?.learnerModeling;
    const rawCc = rawLm?.currentCompetency;
    const rawLs = rawLm?.learningStyle;
    const rawBp = rawLm?.behaviorAndPace;

    const fallbackProfile = str(raw?.learnerProfile);

    const currentCompetency: CurrentCompetencyModel = {
      summary: str(rawCc?.summary) || fallbackProfile || 'Đang cập nhật đánh giá năng lực hiện tại.',
      masteryLevel: masteryLevels.includes(rawCc?.masteryLevel) ? rawCc.masteryLevel : 'TRUNG_BINH',
      masteryLevelLabel: str(rawCc?.masteryLevelLabel) || 'Trung bình',
      averageMastery: num(rawCc?.averageMastery, 50),
      averageRisk: num(rawCc?.averageRisk, 50),
      strongestSkill: str(rawCc?.strongestSkill) || 'Đang phân tích',
      highestRiskSkill: str(rawCc?.highestRiskSkill) || 'Đang phân tích',
      analysis: str(rawCc?.analysis) || fallbackProfile || 'Chưa có phân tích chi tiết.',
    };

    const learningStyle: LearningStyleModel = {
      styleName: str(rawLs?.styleName) || 'Thử - Sai liên tục (Trial & Error)',
      styleDescription: str(rawLs?.styleDescription) || 'Học sinh có xu hướng nộp bài thử nghiệm nhiều lần để kiểm tra phản hồi từ hệ thống.',
      submissionHabit: str(rawLs?.submissionHabit) || 'Nộp bài sau khi viết xong mã nguồn mà chưa qua bước kiểm thử cẩn thận.',
      debuggingBehavior: str(rawLs?.debuggingBehavior) || 'Thường xuyên sửa trực tiếp cú pháp và nộp lại ngay lập tức.',
    };

    const behaviorAndPace: BehaviorAndPaceModel = {
      learningPace: paces.includes(rawBp?.learningPace) ? rawBp.learningPace : 'ON_DINH',
      learningPaceLabel: str(rawBp?.learningPaceLabel) || 'Ổn định',
      timeAllocationAnalysis: str(rawBp?.timeAllocationAnalysis) || str(raw?.timeManagement) || 'Thời gian làm bài tập phân bố đều đặn.',
      avgTimePerSubmissionFormatted: str(rawBp?.avgTimePerSubmissionFormatted) || 'Đang tính toán',
      practiceRhythm: str(rawBp?.practiceRhythm) || 'Luyện tập theo tiến độ bài giảng.',
      frequentErrorsAnalysis: str(rawBp?.frequentErrorsAnalysis) || str(raw?.errorPatterns) || 'Lỗi cú pháp và kết quả sai (WA).',
    };

    return {
      overallSummary: str(raw?.overallSummary),
      learnerProfile: fallbackProfile || `${learningStyle.styleName} - ${currentCompetency.summary}`,
      learnerModeling: {
        currentCompetency,
        learningStyle,
        behaviorAndPace,
      },
      trend: trends.includes(raw?.trend) ? raw.trend : 'STABLE',
      trendExplanation: str(raw?.trendExplanation),
      strengths: arr(raw?.strengths),
      weaknesses: arr(raw?.weaknesses),
      skillInsights: Array.isArray(raw?.skillInsights)
        ? raw.skillInsights
            .filter((s: any) => s && typeof s.skillTag === 'string')
            .map((s: any) => ({
              skillTag: s.skillTag.trim(),
              status: statuses.includes(s.status) ? s.status : 'PROGRESSING',
              comment: str(s.comment),
            }))
        : [],
      timeManagement: str(raw?.timeManagement) || behaviorAndPace.timeAllocationAnalysis,
      errorPatterns: str(raw?.errorPatterns) || behaviorAndPace.frequentErrorsAnalysis,
      latestChange: str(raw?.latestChange),
      recommendations: arr(raw?.recommendations),
    };
  }

  private safeParse(json?: string | null): any {
    if (!json) return null;
    try {
      return JSON.parse(json);
    } catch {
      return null;
    }
  }
}

