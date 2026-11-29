import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { LearnerLevelPolicyService } from '../policy/learner-level-policy.service';
import { TeacherAlertPolicyService } from '../policy/teacher-alert-policy.service';

export interface LearnerProfileResult {
  studentId: string;
  name: string;
  sbd?: string | null;
  email?: string | null;
  school?: string | null;
  class?: string | null;
  placementTest?: {
    subjectId: string;
    testScore: number;
    skippedLessonIds: string[];
    isCompleted: boolean;
  } | null;
  totalSubmissions: number;
  solvedProblemsCount: number;
  activeSubjects: string[];
}

export interface LearningHistoryItem {
  submissionId: string;
  problemId: string;
  problemTitle: string;
  verdict: string;
  score: number;
  passedCases: number;
  totalCases: number;
  runtimeMs: number;
  language: string;
  submittedAt: string;
  contestTitle?: string;
}

export interface InteractionLogItem {
  type: 'ACTIVITY' | 'PROBLEM_SESSION' | 'CHATBOT';
  timestamp: string;
  summary: string;
  details?: any;
}

export interface CurrentSessionResult {
  sessionId: string;
  problemId: string;
  problemTitle: string;
  lessonId?: string | null;
  startTime: string;
  lastActiveAt: string;
  durationSeconds: number;
  attemptCount: number;
  isSolved: boolean;
  score: number;
  verdict?: string | null;
}

@Injectable()
export class LearnerProfileToolsService {
  private readonly logger = new Logger(LearnerProfileToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly learnerLevelPolicy?: LearnerLevelPolicyService,
    private readonly teacherAlertPolicy?: TeacherAlertPolicyService,
  ) {}

  async getLearnerProfile(studentId: string, subjectId?: string): Promise<LearnerProfileResult | null> {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: {
        placementResults: subjectId ? { where: { subjectId } } : { take: 1, orderBy: { createdAt: 'desc' } },
        _count: {
          select: {
            submissions: true,
            problemSessions: { where: { isSolved: true } },
          },
        },
      },
    });

    if (!student) {
      this.logger.warn(`[get_learner_profile] Student not found: ${studentId}`);
      return null;
    }

    const latestPlacement = student.placementResults?.[0] || null;
    let skippedLessons: string[] = [];
    if (latestPlacement?.skippedLessonIds) {
      try {
        skippedLessons = JSON.parse(latestPlacement.skippedLessonIds);
      } catch {
        skippedLessons = latestPlacement.skippedLessonIds.split(',').filter(Boolean);
      }
    }

    const distinctSubjects = await this.prisma.studentMasteryScore.findMany({
      where: { studentId },
      select: { subjectId: true },
      distinct: ['subjectId'],
    });

    return {
      studentId: student.id,
      name: student.name,
      sbd: student.sbd,
      email: student.email,
      school: student.school,
      class: student.class,
      placementTest: latestPlacement
        ? {
            subjectId: latestPlacement.subjectId,
            testScore: latestPlacement.testScore,
            skippedLessonIds: skippedLessons,
            isCompleted: latestPlacement.isCompleted,
          }
        : null,
      totalSubmissions: student._count.submissions,
      solvedProblemsCount: student._count.problemSessions,
      activeSubjects: distinctSubjects.map((s) => s.subjectId),
    };
  }

  async getLearningHistory(params: {
    studentId: string;
    limit?: number;
    subjectId?: string;
  }): Promise<LearningHistoryItem[]> {
    const { studentId, limit = 10, subjectId } = params;

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        ...(subjectId ? { problem: { subjectId } } : {}),
      },
      take: Math.min(limit, 50),
      orderBy: { createdAt: 'desc' },
      include: {
        problem: { select: { id: true, title: true } },
        contest: { select: { title: true } },
        result: true,
      },
    });

    return submissions.map((sub) => ({
      submissionId: sub.id,
      problemId: sub.problemId,
      problemTitle: sub.problem?.title || 'Unknown Problem',
      verdict: sub.result?.verdict || sub.status,
      score: sub.result?.score || 0,
      passedCases: sub.result?.passedCases || 0,
      totalCases: sub.result?.totalCases || 0,
      runtimeMs: sub.result?.runtimeMs || 0,
      language: sub.language,
      submittedAt: sub.createdAt.toISOString(),
      contestTitle: sub.contest?.title,
    }));
  }

  async getRecentInteractions(params: {
    studentId: string;
    limit?: number;
  }): Promise<InteractionLogItem[]> {
    const { studentId, limit = 15 } = params;

    const [activityLogs, problemSessions, chatLogs] = await Promise.all([
      this.prisma.contestActivityLog.findMany({
        where: { session: { studentId } },
        take: limit,
        orderBy: { timestamp: 'desc' },
      }),
      this.prisma.studentProblemSession.findMany({
        where: { studentId },
        take: limit,
        orderBy: { lastActiveAt: 'desc' },
        include: { problem: { select: { title: true } } },
      }),
      this.prisma.chatbotLog.findMany({
        where: { studentId },
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const interactions: InteractionLogItem[] = [];

    for (const act of activityLogs) {
      interactions.push({
        type: 'ACTIVITY',
        timestamp: act.timestamp.toISOString(),
        summary: `Hành động: ${act.action}`,
        details: act.payload ? act.payload.substring(0, 200) : null,
      });
    }

    for (const ps of problemSessions) {
      interactions.push({
        type: 'PROBLEM_SESSION',
        timestamp: ps.lastActiveAt.toISOString(),
        summary: `Làm bài "${ps.problem?.title}": ${ps.attemptCount} lần nộp, solved=${ps.isSolved}, verdict=${ps.verdict || 'N/A'}`,
        details: { durationSeconds: ps.durationSeconds, score: ps.score },
      });
    }

    for (const cl of chatLogs) {
      interactions.push({
        type: 'CHATBOT',
        timestamp: cl.createdAt.toISOString(),
        summary: `Hỏi trợ giảng AI: "${cl.message.substring(0, 80)}..."`,
        details: { replyPreview: cl.reply ? cl.reply.substring(0, 100) : null },
      });
    }

    return interactions
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  async getCurrentSession(studentId: string, lessonId?: string): Promise<CurrentSessionResult | null> {
    const session = await this.prisma.studentProblemSession.findFirst({
      where: {
        studentId,
        ...(lessonId ? { lessonId } : {}),
      },
      orderBy: { lastActiveAt: 'desc' },
      include: {
        problem: { select: { id: true, title: true } },
      },
    });

    if (!session) {
      return null;
    }

    return {
      sessionId: session.id,
      problemId: session.problemId,
      problemTitle: session.problem?.title || 'Unknown Problem',
      lessonId: session.lessonId,
      startTime: session.startTime.toISOString(),
      lastActiveAt: session.lastActiveAt.toISOString(),
      durationSeconds: session.durationSeconds,
      attemptCount: session.attemptCount,
      isSolved: session.isSolved,
      score: session.score,
      verdict: session.verdict,
    };
  }

  async getLearnerLevel(params: {
    studentId: string;
    skillTag?: string;
    subjectId?: string;
  }): Promise<any> {
    const { studentId, skillTag, subjectId } = params;

    const assessment = await this.prisma.learnerSkillAssessment.findFirst({
      where: {
        studentId,
        ...(skillTag ? { skillTag } : {}),
        ...(subjectId ? { subjectId } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    if (assessment) {
      return {
        studentId,
        skillTag: assessment.skillTag,
        level: assessment.level,
        levelLabel: assessment.levelLabel,
        assessmentScore: assessment.assessmentScore,
        signalProfile: assessment.signalProfile,
        trend: assessment.trend,
        dataSufficiency: assessment.dataSufficiency,
        dktMasteryPercent: assessment.dktMasteryPercent,
        lgbDropoutRisk: assessment.lgbDropoutRisk,
        evaluatedAt: assessment.createdAt.toISOString(),
      };
    }

    if (this.learnerLevelPolicy) {
      const dkt = await this.prisma.studentMasteryScore.findFirst({
        where: {
          studentId,
          ...(skillTag ? { OR: [{ learningObjectiveId: skillTag }, { loTitle: { contains: skillTag } }] } : {}),
        },
        orderBy: { lastAssessedAt: 'desc' },
      });
      const lgb = subjectId
        ? await this.prisma.studentTelemetryPrediction.findFirst({
            where: { studentId, subjectId },
          })
        : null;

      const policy = this.learnerLevelPolicy.classifyLearner({
        assessmentScore: 5.0,
        dktMasteryPercent: dkt?.masteryPercent ?? undefined,
        lgbDropoutRisk: lgb?.dropoutRisk ?? undefined,
        totalHistoryAttempts: 0,
      });

      return {
        studentId,
        skillTag: skillTag || 'algorithmic_logic',
        level: policy.level,
        levelLabel: policy.levelLabel,
        assessmentScore: 5.0,
        signalProfile: policy.signalProfile,
        trend: policy.trend,
        dataSufficiency: policy.dataSufficiency,
        dktMasteryPercent: dkt?.masteryPercent ?? null,
        lgbDropoutRisk: lgb?.dropoutRisk ?? null,
        evaluatedAt: new Date().toISOString(),
      };
    }

    return null;
  }

  async getTeacherAlertPolicyStatus(params: {
    studentId: string;
    skillTag: string;
    subjectId?: string;
  }): Promise<any> {
    const { studentId, skillTag, subjectId } = params;

    const latestAssessment = await this.prisma.learnerSkillAssessment.findFirst({
      where: {
        studentId,
        skillTag,
        ...(subjectId ? { subjectId } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    const openAlerts = await this.prisma.teacherAlert.findMany({
      where: {
        studentId,
        skillTag,
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
      },
    });

    const consecutiveFailures = latestAssessment?.consecutiveFailures ?? 0;
    const level = latestAssessment?.level ?? 4;
    const dropoutRisk = latestAssessment?.lgbDropoutRisk ?? 0;

    const qualifiesForAlert =
      (level === 4 && consecutiveFailures >= 3) ||
      (dropoutRisk >= 0.75) ||
      (level === 1 && dropoutRisk >= 0.70);

    return {
      studentId,
      skillTag,
      currentLevel: level,
      consecutiveFailures,
      dropoutRisk,
      qualifiesForAlert,
      openAlertsCount: openAlerts.length,
      latestAlert: openAlerts[0] || null,
      recommendation: qualifiesForAlert
        ? 'Đủ điều kiện kích hoạt cảnh báo giảng viên theo quy định chính sách.'
        : 'Chưa chạm ngưỡng kích hoạt cảnh báo.',
    };
  }
}
