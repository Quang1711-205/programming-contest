import { Injectable, Logger, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { LightGbmPredictorService } from '../lightgbm-predictor.service';

@Injectable()
export class TeacherMonitorService {
  private readonly logger = new Logger(TeacherMonitorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lightgbmPredictor: LightGbmPredictorService,
  ) {}

  private extractSkillTagsForLesson(lessonTitle: string, loJson?: string | null): string[] {
    const tags: string[] = [];
    const lowerTitle = (lessonTitle || '').toLowerCase();

    if (loJson) {
      try {
        const parsed = JSON.parse(loJson);
        if (Array.isArray(parsed)) {
          for (const lo of parsed) {
            if (typeof lo === 'string') tags.push(lo);
            else if (lo?.title) tags.push(lo.title);
            else if (lo?.tag) tags.push(lo.tag);
            else if (lo?.skillTag) tags.push(lo.skillTag);
            else if (lo?.id) tags.push(lo.id);
          }
        }
      } catch (e) {}
    }

    if (lowerTitle.includes('nhập xuất') || lowerTitle.includes('cú pháp') || lowerTitle.includes('biến')) {
      tags.push('Input and Output', 'Syntax');
    }
    if (lowerTitle.includes('toán tử') || lowerTitle.includes('điều kiện') || lowerTitle.includes('if')) {
      tags.push('Operators', 'Decision');
    }
    if (lowerTitle.includes('vòng lặp') || lowerTitle.includes('for') || lowerTitle.includes('while')) {
      tags.push('Loop');
    }
    if (lowerTitle.includes('mảng')) {
      tags.push('Array');
    }
    if (lowerTitle.includes('hàm') || lowerTitle.includes('function')) {
      tags.push('Function');
    }
    if (lowerTitle.includes('xâu') || lowerTitle.includes('chuỗi') || lowerTitle.includes('string')) {
      tags.push('String');
    }
    if (lowerTitle.includes('con trỏ') || lowerTitle.includes('pointer')) {
      tags.push('Pointer');
    }
    if (lowerTitle.includes('đệ quy') || lowerTitle.includes('recursion')) {
      tags.push('Recursion');
    }

    return Array.from(new Set(tags));
  }

  private async resolveMonitoringContext(
    contextId: string,
    teacherId: string,
    role?: string,
  ): Promise<{
    type: 'GROUP' | 'SUBJECT';
    id: string;
    name: string;
    code: string;
    group: any;
    subject: any;
  }> {
    const group = await this.prisma.group.findUnique({
      where: { id: contextId },
      include: {
        members: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                sbd: true,
                email: true,
                class: true,
                school: true,
              },
            },
          },
        },
      },
    });

    if (group) {
      return {
        type: 'GROUP',
        id: group.id,
        name: group.name,
        code: group.code,
        group,
        subject: null,
      };
    }

    const subject = await this.prisma.subject.findUnique({
      where: { id: contextId },
      include: {
        topics: {
          include: {
            lessons: {
              include: {
                problems: { select: { id: true, title: true } },
              },
              orderBy: { orderIndex: 'asc' },
            },
          },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });

    if (subject) {
      return {
        type: 'SUBJECT',
        id: subject.id,
        name: subject.name,
        code: subject.code,
        group: null,
        subject,
      };
    }

    throw new NotFoundException(`Không tìm thấy Lớp học hoặc Môn học với ID "${contextId}".`);
  }

  private async verifyTeacherGroupAccess(groupId: string, teacherId: string, role?: string) {
    return this.resolveMonitoringContext(groupId, teacherId, role);
  }

  async getGroupLearnersLevel(contextId: string, teacherId: string, role?: string) {
    const ctx = await this.resolveMonitoringContext(contextId, teacherId, role);

    let members: Array<{ student: any; studentId: string }> = [];
    let studentIds: string[] = [];
    let totalProblemsCount = 0;
    let subjectLessons: any[] = [];
    let subjectLessonIds: string[] = [];
    let subjectProblemIds: string[] = [];

    if (ctx.type === 'GROUP') {
      members = (ctx.group!.members || []).map((m) => ({
        student: m.student,
        studentId: m.studentId,
      }));
      studentIds = members.map((m) => m.studentId);
      totalProblemsCount = await this.prisma.contestProblem.count({
        where: { groupId: ctx.id },
      });
    } else {
      const subject = ctx.subject!;
      subjectLessons = subject.topics.flatMap((t) => t.lessons);
      subjectLessonIds = subjectLessons.map((l) => l.id);
      const problems = subjectLessons.flatMap((l) => l.problems);
      subjectProblemIds = problems.map((p) => p.id);
      totalProblemsCount = subjectProblemIds.length;

      const [progresses, solvedScoreboards, solvedSubmissions, solvedSessions] = await Promise.all([
        subjectLessonIds.length > 0
          ? this.prisma.studentLessonProgress.findMany({
              where: { lessonId: { in: subjectLessonIds } },
              select: {
                studentId: true,
                lessonId: true,
                watchedSeconds: true,
                durationSeconds: true,
                isCompleted: true,
                lastWatchedAt: true,
                maxPositionSeconds: true,
              },
            })
          : [],
        subjectProblemIds.length > 0
          ? this.prisma.contestScoreboard.findMany({
              where: { problemId: { in: subjectProblemIds } },
              select: { studentId: true },
            })
          : [],
        subjectProblemIds.length > 0
          ? this.prisma.contestSubmission.findMany({
              where: { problemId: { in: subjectProblemIds } },
              select: { studentId: true },
            })
          : [],
        subjectProblemIds.length > 0
          ? this.prisma.studentProblemSession.findMany({
              where: { problemId: { in: subjectProblemIds } },
              select: { studentId: true },
            })
          : [],
      ]);

      const activeStudentIds = new Set<string>([
        ...progresses.map((p) => p.studentId),
        ...solvedScoreboards.map((s) => s.studentId),
        ...solvedSubmissions.map((s) => s.studentId),
        ...solvedSessions.map((s) => s.studentId),
      ]);

      let students = await this.prisma.student.findMany({
        where: {
          canAccessCourses: true,
          ...(activeStudentIds.size > 0 ? { id: { in: Array.from(activeStudentIds) } } : {}),
        },
        select: {
          id: true,
          name: true,
          sbd: true,
          email: true,
          class: true,
          school: true,
        },
        orderBy: { name: 'asc' },
      });

      if (students.length === 0) {
        students = await this.prisma.student.findMany({
          where: { canAccessCourses: true },
          select: {
            id: true,
            name: true,
            sbd: true,
            email: true,
            class: true,
            school: true,
          },
          orderBy: { name: 'asc' },
          take: 100,
        });
      }

      members = students.map((s) => ({ student: s, studentId: s.id }));
      studentIds = students.map((s) => s.id);
    }

    if (studentIds.length === 0) {
      return {
        group: { id: ctx.id, name: ctx.name, code: ctx.code },
        metrics: {
          totalLearners: 0,
          normalLearners: 0,
          monitoringLearners: 0,
          interventionLearners: 0,
          unresolvedAlertsCount: 0,
          completionRatePct: 0,
          attentionTodayCount: 0,
        },
        totalLearners: 0,
        levelDistribution: { level1: 0, level2: 0, level3: 0, level4: 0, unclassified: 0 },
        attentionToday: [],
        learners: [],
      };
    }

    const [
      assessments,
      activeAlerts,
      solvedSessions,
      latestSubmissions,
      telemetryList,
      lessonProgressList,
      masteryScoresList,
    ] = await Promise.all([
      this.prisma.learnerSkillAssessment.findMany({
        where: { studentId: { in: studentIds } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.teacherAlert.findMany({
        where: {
          studentId: { in: studentIds },
          status: { in: ['OPEN', 'MONITORING', 'WAITING_TEACHER', 'ACKNOWLEDGED', 'IN_PROGRESS'] },
          ...(ctx.type === 'SUBJECT' ? { OR: [{ subjectId: ctx.id }, { subjectId: null }] } : {}),
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studentProblemSession.findMany({
        where: {
          studentId: { in: studentIds },
          isSolved: true,
          ...(ctx.type === 'SUBJECT' && subjectProblemIds.length > 0
            ? { problemId: { in: subjectProblemIds } }
            : {}),
        },
        select: {
          studentId: true,
          problemId: true,
          lastActiveAt: true,
          score: true,
        },
      }),
      this.prisma.contestSubmission.findMany({
        where: {
          studentId: { in: studentIds },
          ...(ctx.type === 'SUBJECT' && subjectProblemIds.length > 0
            ? { problemId: { in: subjectProblemIds } }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        select: {
          studentId: true,
          createdAt: true,
          result: {
            select: {
              score: true,
              verdict: true,
              success: true,
            },
          },
        },
      }),
      this.prisma.studentTelemetryPrediction.findMany({
        where: {
          studentId: { in: studentIds },
          ...(ctx.type === 'SUBJECT' ? { subjectId: ctx.id } : {}),
        },
      }),
      ctx.type === 'SUBJECT' && subjectLessonIds.length > 0
        ? this.prisma.studentLessonProgress.findMany({
            where: {
              studentId: { in: studentIds },
              lessonId: { in: subjectLessonIds },
            },
          })
        : Promise.resolve([] as any[]),
      this.prisma.studentMasteryScore.findMany({
        where: {
          studentId: { in: studentIds },
          ...(ctx.type === 'SUBJECT' ? { subjectId: ctx.id } : {}),
        },
        orderBy: { masteryPercent: 'desc' },
      }),
    ]);

    const studentMasteryScoresMap = new Map<string, any[]>();
    for (const ms of masteryScoresList) {
      if (!studentMasteryScoresMap.has(ms.studentId)) {
        studentMasteryScoresMap.set(ms.studentId, []);
      }
      studentMasteryScoresMap.get(ms.studentId)!.push(ms);
    }

    const latestSubMap = new Map<string, any>();
    const studentRecentSubsMap = new Map<string, any[]>();
    for (const sub of latestSubmissions) {
      if (!latestSubMap.has(sub.studentId)) {
        latestSubMap.set(sub.studentId, sub);
      }
      if (!studentRecentSubsMap.has(sub.studentId)) {
        studentRecentSubsMap.set(sub.studentId, []);
      }
      studentRecentSubsMap.get(sub.studentId)!.push(sub);
    }

    const solvedProblemsMap = new Map<string, Set<string>>();
    const lastSessionActiveMap = new Map<string, Date>();
    for (const sess of solvedSessions) {
      if (!solvedProblemsMap.has(sess.studentId)) {
        solvedProblemsMap.set(sess.studentId, new Set());
      }
      solvedProblemsMap.get(sess.studentId)!.add(sess.problemId);

      if (sess.lastActiveAt) {
        const prev = lastSessionActiveMap.get(sess.studentId);
        if (!prev || sess.lastActiveAt > prev) {
          lastSessionActiveMap.set(sess.studentId, sess.lastActiveAt);
        }
      }
    }

    const studentAssessmentMap = new Map<string, Map<string, any>>();
    assessments.forEach((ass) => {
      if (!studentAssessmentMap.has(ass.studentId)) {
        studentAssessmentMap.set(ass.studentId, new Map());
      }
      const skillMap = studentAssessmentMap.get(ass.studentId)!;
      if (!skillMap.has(ass.skillTag)) {
        skillMap.set(ass.skillTag, ass);
      }
    });

    const telemetryMap = new Map<string, any>();
    telemetryList.forEach((t) => telemetryMap.set(t.studentId, t));

    const studentProgressMap = new Map<string, any[]>();
    lessonProgressList.forEach((p) => {
      if (!studentProgressMap.has(p.studentId)) {
        studentProgressMap.set(p.studentId, []);
      }
      studentProgressMap.get(p.studentId)!.push(p);
    });

    const alertsMap = new Map<string, any[]>();
    activeAlerts.forEach((alt) => {
      if (!alertsMap.has(alt.studentId)) {
        alertsMap.set(alt.studentId, []);
      }
      alertsMap.get(alt.studentId)!.push(alt);
    });

    const levelCounts = { level1: 0, level2: 0, level3: 0, level4: 0, unclassified: 0 };
    let totalProgressSum = 0;

    const newlyCreatedAlerts: any[] = [];

    const learnerSummaries = await Promise.all(
      members.map(async (m) => {
        const st = m.student;
        let studentAlerts = alertsMap.get(st.id) || [];
        const telemetry = telemetryMap.get(st.id);
        const stdScores = studentMasteryScoresMap.get(st.id) || [];

        let consecutiveFails = 0;
        const studentSubs = studentRecentSubsMap.get(st.id) || [];
        for (const sub of studentSubs) {
          const isOk = Boolean(
            sub.result?.success ||
            sub.result?.verdict === 'ACCEPTED' ||
            (sub.result?.score ?? 0) >= 100
          );
          if (isOk) break;
          consecutiveFails++;
        }

        let evaluatedSkills: any[] = [];
        if (stdScores.length > 0) {
          evaluatedSkills = await Promise.all(
            stdScores.map(async (s) => {
              const targetProblemIds: string[] = [];
              for (const l of subjectLessons) {
                const tags = this.extractSkillTagsForLesson(l.title, l.learningObjectivesJson);
                const tag = tags[0] || 'Basic Code';
                if (tag === s.learningObjectiveId) {
                  targetProblemIds.push(...l.problems.map((p: any) => p.id));
                }
              }

              let skillFailures = 0;
              if (targetProblemIds.length > 0) {
                const skillSubs = await this.prisma.contestSubmission.findMany({
                  where: { studentId: st.id, problemId: { in: targetProblemIds } },
                  include: { result: true },
                  orderBy: { createdAt: 'desc' },
                  take: 10,
                });
                for (const sub of skillSubs) {
                  const isOk = Boolean(
                    sub.result?.success ||
                    sub.result?.verdict === 'ACCEPTED' ||
                    (sub.result?.score ?? 0) >= 100
                  );
                  if (isOk) break;
                  skillFailures++;
                }
              }

              const dktScore = Math.max(0.01, s.masteryPercent / 100);
              const lightgbmResult = this.lightgbmPredictor.predict({
                watchedVideoPercent: 0.85,
                consecutiveFailures: skillFailures,
                dktMasteryScore: dktScore,
                avgTimePerAttemptSec: 120,
                errorSeverity: skillFailures > 0 ? 0.8 : 0.2,
              });

              const isPassing = s.masteryPercent >= 70;
              const isBorderline = s.masteryPercent >= 50;

              return {
                skillTag: s.learningObjectiveId,
                loId: s.learningObjectiveId,
                loTitle: s.loTitle || s.learningObjectiveId,
                assessmentScore: s.masteryPercent,
                dktMasteryPercent: Math.round(s.masteryPercent * 10) / 10,
                lgbDropoutRisk: lightgbmResult.dropoutRisk,
                consecutiveFailures: skillFailures,
                level: lightgbmResult.dropoutRisk >= 50 ? 4 : !isBorderline ? 3 : !isPassing ? 2 : 1,
                levelLabel:
                  lightgbmResult.dropoutRisk >= 50
                    ? 'CẦN_CAN_THIỆP'
                    : isPassing
                      ? 'THÀNH_THẠO'
                      : isBorderline
                        ? 'KHÁ'
                        : 'TRUNG_BÌNH',
                verdict: skillFailures === 0 ? 'ACCEPTED' : 'WRONG_ANSWER',
                signalProfile: skillFailures >= 2 ? 'REPEATED_FAILURES' : 'STABLE',
                trend: skillFailures === 0 ? 'RISING' : skillFailures >= 2 ? 'FALLING' : 'STABLE',
                createdAt: s.lastAssessedAt || new Date().toISOString(),
              };
            })
          );
        } else {
          const skillsMap = studentAssessmentMap.get(st.id);
          const rawSkillsList = skillsMap ? Array.from(skillsMap.values()) : [];
          evaluatedSkills = rawSkillsList.map((s) => ({
            skillTag: s.skillTag,
            loId: s.skillTag,
            loTitle: s.skillTag,
            assessmentScore: s.assessmentScore || 0,
            dktMasteryPercent: s.dktMasteryPercent || 50,
            lgbDropoutRisk: s.lgbDropoutRisk || 20,
            consecutiveFailures: s.consecutiveFailures || 0,
            level: s.level || 2,
            levelLabel: s.levelLabel || 'KHÁ',
            verdict: s.verdict || 'ACCEPTED',
            signalProfile: s.signalProfile || 'STABLE',
            trend: s.trend || 'STABLE',
            createdAt: s.createdAt || new Date().toISOString(),
          }));
        }

        let avgMastery = 50;
        let avgRisk = 20;

        if (evaluatedSkills.length > 0) {
          avgMastery =
            Math.round(
              (evaluatedSkills.reduce((acc, s) => acc + s.dktMasteryPercent, 0) / evaluatedSkills.length) * 10,
            ) / 10;
          avgRisk =
            Math.round(
              (evaluatedSkills.reduce((acc, s) => acc + s.lgbDropoutRisk, 0) / evaluatedSkills.length) * 10,
            ) / 10;
        } else if (telemetry) {
          avgMastery = Math.round((telemetry.masteryPercent ?? 50) * 10) / 10;
          const rRaw = telemetry.dropoutRisk ?? 0.2;
          avgRisk = Math.round(rRaw <= 1 ? rRaw * 100 : rRaw);
        }

        const dktMasteryPercent = avgMastery;
        const lgbDropoutRisk = Math.round(avgRisk);
        const skillsList = evaluatedSkills;

        const isHighRisk = lgbDropoutRisk >= 50 || dktMasteryPercent <= 45 || consecutiveFails >= 3;
        const hasExistingActiveAlert = studentAlerts.length > 0;

        if (isHighRisk && !hasExistingActiveAlert) {
          try {
            const priority = lgbDropoutRisk >= 70 || dktMasteryPercent <= 35 ? 'CRITICAL' : 'HIGH';
            const alertTitle =
              lgbDropoutRisk >= 50
                ? `Cảnh báo rủi ro cao: ${st.name} có nguy cơ tụt hậu (${lgbDropoutRisk}%)`
                : `Điểm thành thạo thấp: ${st.name} đạt ${dktMasteryPercent}% kỹ năng`;

            const autoAlert = await this.prisma.teacherAlert.create({
              data: {
                studentId: st.id,
                subjectId: ctx.type === 'SUBJECT' ? ctx.id : null,
                groupId: ctx.type === 'GROUP' ? ctx.id : null,
                skillTag: telemetry?.weakestSkillTitle || 'Toán & Kỹ thuật lập trình',
                alertType: lgbDropoutRisk >= 50 ? 'DROPOUT_WARNING' : 'LEVEL_4_PERSISTENT_FAILURES',
                priority,
                title: alertTitle,
                evidenceJson: JSON.stringify({
                  dropoutRisk: lgbDropoutRisk / 100,
                  masteryPercent: dktMasteryPercent,
                  consecutiveFailures: consecutiveFails,
                  weakestSkillTitle: telemetry?.weakestSkillTitle,
                  firstDetectedAt: new Date().toISOString(),
                  recurrenceCount: 1,
                  autoGenerated: true,
                }),
                dedupKey: `${ctx.id}_${st.id}_AUTO_RISK`,
                status: 'OPEN',
                createdBy: 'AI_AGENT',
                policyVersion: 'v1.0',
              },
            });

            studentAlerts.push(autoAlert);
            newlyCreatedAlerts.push(autoAlert);
          } catch (e) {
          }
        }

        let primaryLevel = 1;
        let primaryLevelLabel = 'THÀNH_THẠO';

        if (skillsList.length > 0) {
          const hasLevel4 = skillsList.some((s) => s.level === 4);
          const hasLevel3 = skillsList.some((s) => s.level === 3);
          const hasLevel2 = skillsList.some((s) => s.level === 2);

          if (hasLevel4 || lgbDropoutRisk >= 70) {
            primaryLevel = 4;
            primaryLevelLabel = 'YẾU_KÉM';
            levelCounts.level4++;
          } else if (hasLevel3 || lgbDropoutRisk >= 45 || dktMasteryPercent < 55) {
            primaryLevel = 3;
            primaryLevelLabel = 'TRUNG_BÌNH';
            levelCounts.level3++;
          } else if (hasLevel2 || dktMasteryPercent < 80) {
            primaryLevel = 2;
            primaryLevelLabel = 'KHÁ';
            levelCounts.level2++;
          } else {
            levelCounts.level1++;
          }
        } else {
          if (lgbDropoutRisk >= 70) {
            primaryLevel = 4;
            primaryLevelLabel = 'YẾU_KÉM';
            levelCounts.level4++;
          } else if (lgbDropoutRisk >= 45 || dktMasteryPercent < 55) {
            primaryLevel = 3;
            primaryLevelLabel = 'TRUNG_BÌNH';
            levelCounts.level3++;
          } else if (dktMasteryPercent < 80) {
            primaryLevel = 2;
            primaryLevelLabel = 'KHÁ';
            levelCounts.level2++;
          } else {
            levelCounts.level1++;
          }
        }

        let progressPct = 0;
        if (ctx.type === 'SUBJECT') {
          const stdProgresses = studentProgressMap.get(st.id) || [];
          const completedLessonsCount = stdProgresses.filter(
            (p) =>
              p.isCompleted ||
              (p.durationSeconds > 0 && (p.watchedSeconds || p.maxPositionSeconds || 0) / p.durationSeconds >= 0.8),
          ).length;
          const userSolvedCount = solvedProblemsMap.get(st.id)?.size || 0;
          const totalLessons = subjectLessons.length;

          if (totalLessons > 0) {
            const lessonPct = (completedLessonsCount / totalLessons) * 100;
            const probPct = totalProblemsCount > 0 ? (userSolvedCount / totalProblemsCount) * 100 : 0;
            progressPct = Math.min(100, Math.round(lessonPct * 0.5 + probPct * 0.5));
          } else if (totalProblemsCount > 0) {
            progressPct = Math.min(100, Math.round((userSolvedCount / totalProblemsCount) * 100));
          }
        } else {
          const userSolvedCount = solvedProblemsMap.get(st.id)?.size || 0;
          progressPct =
            totalProblemsCount > 0 ? Math.min(100, Math.round((userSolvedCount / totalProblemsCount) * 100)) : 0;
        }

        totalProgressSum += progressPct;

        const latestSub = latestSubMap.get(st.id);
        const recentScore =
          latestSub?.result?.score ??
          (skillsList[0]?.assessmentScore ?? (primaryLevel === 1 ? 95 : primaryLevel === 2 ? 75 : 45));

        const weakSkills = stdScores.length > 0
          ? stdScores.filter((s) => s.masteryPercent < 50).map((s) => s.learningObjectiveId)
          : skillsList
              .filter((s) => s.level >= 3 || (typeof s.dktMasteryPercent === 'number' && s.dktMasteryPercent < 50))
              .map((s) => s.skillTag);

        const primarySkillTag =
          telemetry?.weakestSkillTitle ||
          (stdScores.find((s) => s.masteryPercent < 50)?.learningObjectiveId) ||
          stdScores[stdScores.length - 1]?.learningObjectiveId ||
          skillsList[0]?.skillTag ||
          (ctx.type === 'SUBJECT' ? 'Kỹ thuật Lập trình Cơ bản' : 'Kỹ năng nền tảng');

        const lastSubAt = latestSub?.createdAt;
        const lastSessAt = lastSessionActiveMap.get(st.id);
        const stdProgs = studentProgressMap.get(st.id) || [];
        const lastProgAt = stdProgs
          .map((p) => p.lastWatchedAt || p.completedAt)
          .filter(Boolean)
          .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
        const lastAssAt = skillsList[0]?.createdAt;

        const candidates = [lastSubAt, lastSessAt, lastProgAt, lastAssAt].filter(Boolean) as Date[];
        candidates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
        const lastActiveAt = candidates.length > 0 ? candidates[0] : null;

        let interventionState:
          | 'NORMAL'
          | 'MONITORING'
          | 'IN_PROGRESS'
          | 'WAITING_TEACHER'
          | 'NEEDS_INTERVENTION' = 'NORMAL';

        if (
          studentAlerts.some(
            (a) => a.priority === 'CRITICAL' || a.priority === 'HIGH' || a.status === 'WAITING_TEACHER',
          ) ||
          primaryLevel === 4 ||
          lgbDropoutRisk >= 70
        ) {
          interventionState = 'NEEDS_INTERVENTION';
        } else if (studentAlerts.some((a) => a.status === 'IN_PROGRESS' || a.status === 'ACKNOWLEDGED')) {
          interventionState = 'IN_PROGRESS';
        } else if (studentAlerts.some((a) => a.status === 'MONITORING') || primaryLevel === 3 || lgbDropoutRisk >= 45) {
          interventionState = 'MONITORING';
        }

        return {
          studentId: st.id,
          name: st.name,
          studentName: st.name,
          sbd: st.sbd,
          studentSbd: st.sbd,
          email: st.email,
          class: st.class,
          school: st.school,
          primaryLevel,
          primaryLevelLabel,
          progressPct,
          recentScore,
          weakSkills: weakSkills.length > 0 ? weakSkills : [primarySkillTag],
          primarySkillTag,
          dktMasteryPercent,
          lgbDropoutRisk,
          consecutiveFails,
          signalProfile: skillsList[0]?.signalProfile || (isHighRisk ? 'REPEATED_FAILURES' : 'STABLE'),
          lastActiveAt,
          interventionState,
          openAlertsCount: studentAlerts.length,
          hasCriticalAlert: studentAlerts.some((a) => a.priority === 'CRITICAL' || a.priority === 'HIGH'),
          skills: skillsList.map((s) => ({
            skillTag: s.skillTag,
            level: s.level,
            levelLabel: s.levelLabel,
            assessmentScore: s.assessmentScore,
            verdict: s.verdict,
            signalProfile: s.signalProfile,
            trend: s.trend,
            dktMasteryPercent: s.dktMasteryPercent,
            lgbDropoutRisk: s.lgbDropoutRisk,
            updatedAt: s.createdAt,
          })),
        };
      }),
    );

    const totalLearners = learnerSummaries.length;
    const normalLearners = learnerSummaries.filter((l) => l.interventionState === 'NORMAL').length;
    const monitoringLearners = learnerSummaries.filter((l) => l.interventionState === 'MONITORING').length;
    const interventionLearners = learnerSummaries.filter((l) => l.interventionState === 'NEEDS_INTERVENTION').length;
    const allActiveAlertsCount = activeAlerts.length + newlyCreatedAlerts.length;
    const completionRatePct = totalLearners > 0 ? Math.round(totalProgressSum / totalLearners) : 0;

    const attentionToday = learnerSummaries
      .filter((l) => l.hasCriticalAlert || l.primaryLevel === 4 || l.lgbDropoutRisk >= 60)
      .slice(0, 6)
      .map((l) => ({
        studentId: l.studentId,
        name: l.name,
        sbd: l.sbd,
        primaryLevel: l.primaryLevel,
        lgbDropoutRisk: l.lgbDropoutRisk,
        dktMasteryPercent: l.dktMasteryPercent,
        weakSkill: l.weakSkills[0] || l.primarySkillTag,
        openAlertsCount: l.openAlertsCount,
        reason: l.hasCriticalAlert
          ? 'Có cảnh báo nghiêm trọng (CRITICAL/HIGH)'
          : l.primaryLevel === 4
          ? 'Học sinh Mức 4: Bế tắc nhiều lần'
          : `Nguy cơ rủi ro cao (${l.lgbDropoutRisk}%) & độ thành thạo thấp (${l.dktMasteryPercent}%)`,
      }));

    let totalSubmissions = 0;
    let acCount = 0;
    let waCount = 0;
    let ceCount = 0;
    let tleCount = 0;
    let otherCount = 0;

    const dailyMap = new Map<string, { total: number; ac: number; scoreSum: number }>();

    const sortedSubs = [...latestSubmissions].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );

    for (const sub of sortedSubs) {
      totalSubmissions++;
      const verdict = (sub.result?.verdict || '').toUpperCase();
      const isAc = verdict === 'ACCEPTED' || verdict === 'AC' || sub.result?.success || sub.result?.score === 100;
      if (isAc) {
        acCount++;
      } else if (verdict === 'WRONG_ANSWER' || verdict === 'WA') {
        waCount++;
      } else if (verdict === 'COMPILATION_ERROR' || verdict === 'CE') {
        ceCount++;
      } else if (verdict === 'TIME_LIMIT_EXCEEDED' || verdict === 'TLE') {
        tleCount++;
      } else {
        otherCount++;
      }

      if (sub.createdAt) {
        const d = new Date(sub.createdAt).toLocaleDateString('vi-VN', { month: '2-digit', day: '2-digit' });
        if (!dailyMap.has(d)) {
          dailyMap.set(d, { total: 0, ac: 0, scoreSum: 0 });
        }
        const dm = dailyMap.get(d)!;
        dm.total++;
        if (isAc) dm.ac++;
        dm.scoreSum += sub.result?.score || 0;
      }
    }

    const acRatePct = totalSubmissions > 0 ? Math.round((acCount / totalSubmissions) * 100) : 0;

    const timeline = Array.from(dailyMap.entries())
      .map(([date, val]) => ({
        date,
        total: val.total,
        acCount: val.ac,
        acRate: Math.round((val.ac / (val.total || 1)) * 100),
        avgScore: Math.round(val.scoreSum / (val.total || 1)),
      }))
      .slice(-10);

    return {
      group: { id: ctx.id, name: ctx.name, code: ctx.code },
      metrics: {
        totalLearners,
        normalLearners,
        monitoringLearners,
        interventionLearners,
        unresolvedAlertsCount: allActiveAlertsCount,
        completionRatePct,
        attentionTodayCount: attentionToday.length,
      },
      totalLearners,
      levelDistribution: levelCounts,
      attentionToday,
      learners: learnerSummaries,
      submissionStats: {
        totalSubmissions,
        acCount,
        waCount,
        ceCount,
        tleCount,
        otherCount,
        acRatePct,
        timeline,
      },
    };
  }

  async getLearnerSkillDetail(contextId: string, studentId: string, teacherId: string, role?: string) {
    const ctx = await this.resolveMonitoringContext(contextId, teacherId, role);

    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, name: true, sbd: true, email: true, class: true, school: true },
    });
    if (!student) throw new NotFoundException('Học sinh không tồn tại.');

    let subjectLessons: any[] = [];
    let subjectProblemIds: string[] = [];
    let lessonProgresses: any[] = [];

    if (ctx.type === 'SUBJECT') {
      subjectLessons = await this.prisma.lesson.findMany({
        where: { topic: { subjectId: ctx.id } },
        include: {
          topic: { select: { id: true, name: true, orderIndex: true } },
          problems: { select: { id: true, title: true } },
        },
        orderBy: [{ topic: { orderIndex: 'asc' } }, { orderIndex: 'asc' }],
      });

      const lessonIds = subjectLessons.map((l) => l.id);
      subjectProblemIds = subjectLessons.flatMap((l) => l.problems.map((p) => p.id));

      const [progs, solvedScoreboards, solvedSubmissions, solvedSessions, studentAiExercises] = await Promise.all([
        this.prisma.studentLessonProgress.findMany({
          where: { studentId, lessonId: { in: lessonIds } },
        }),
        subjectProblemIds.length > 0
          ? this.prisma.contestScoreboard.findMany({
              where: {
                studentId,
                problemId: { in: subjectProblemIds },
                OR: [{ isSolved: true }, { bestScore: { gte: 80 } }],
              },
              select: { problemId: true },
            })
          : [],
        subjectProblemIds.length > 0
          ? this.prisma.contestSubmission.findMany({
              where: {
                studentId,
                problemId: { in: subjectProblemIds },
                OR: [
                  { result: { verdict: { in: ['AC', 'ACCEPTED', 'PASSED'] } } },
                  { result: { success: true } },
                  { result: { score: { gte: 80 } } },
                ],
              },
              select: { problemId: true },
            })
          : [],
        subjectProblemIds.length > 0
          ? this.prisma.studentProblemSession.findMany({
              where: {
                studentId,
                problemId: { in: subjectProblemIds },
                OR: [{ isSolved: true }, { score: { gte: 80 } }],
              },
              select: { problemId: true },
            })
          : [],
        this.prisma.aiInsertedExercise.findMany({
          where: { studentId, lessonId: { in: lessonIds } },
          orderBy: { createdAt: 'asc' },
        }),
      ]);

      const solvedProblemSet = new Set<string>([
        ...solvedScoreboards.map((s) => s.problemId),
        ...solvedSubmissions.map((s) => s.problemId),
        ...solvedSessions.map((s) => s.problemId),
      ]);

      const progMap = new Map(progs.map((p) => [p.lessonId, p]));

      lessonProgresses = subjectLessons.map((les) => {
        const p = progMap.get(les.id);
        const hasVideo = Boolean(les.videoUrl && les.videoUrl.trim().length > 0);
        const durSec = p?.durationSeconds || 0;
        
        const effectiveWatchedSec = p?.lastPositionSeconds || p?.maxPositionSeconds || p?.watchedSeconds || 0;
        const highestPos = Math.max(p?.maxPositionSeconds || 0, effectiveWatchedSec);
        const pct = durSec > 0 ? Math.min(100, Math.round((highestPos / durSec) * 100)) : 0;
        const isPlacementExempted = Boolean(p?.completedVia === 'PLACEMENT' || p?.completedVia === 'CHALLENGE');
        const isVideoDone = hasVideo && (pct >= 80 || isPlacementExempted);

        let videoStatus: 'NO_VIDEO' | 'EXEMPTED' | 'COMPLETED' | 'WATCHING' | 'NOT_STARTED' = 'NOT_STARTED';
        if (!hasVideo) {
          videoStatus = 'NO_VIDEO';
        } else if (isPlacementExempted) {
          videoStatus = 'EXEMPTED';
        } else if (pct >= 80) {
          videoStatus = 'COMPLETED';
        } else if (pct > 0) {
          videoStatus = 'WATCHING';
        } else {
          videoStatus = 'NOT_STARTED';
        }

        const allProblems = les.problems || [];
        const isRemedialTitle = (t: string) =>
          t.includes('[Bài Bổ Trợ') ||
          t.includes('[Bài Bổ Trợ AI]') ||
          t.includes('[Bài Bổ Trợ DKT]') ||
          t.includes('[Bài Bổ Trợ Agent]');

        const standardProblems = allProblems.filter((pr: any) => !isRemedialTitle(pr.title || ''));
        const standardSolvedCount = standardProblems.filter((pr: any) => solvedProblemSet.has(pr.id)).length;

        const lessonAiExercises = (studentAiExercises || []).filter((ex) => ex.lessonId === les.id);
        let remedialTotalCount = 0;
        let remedialSolvedCount = 0;

        if (lessonAiExercises.length > 0) {
          const safeExercises: any[] = [];
          const seenIds = new Set<string>();
          const seenTitles = new Set<string>();
          for (const ex of lessonAiExercises) {
            const cleanT = (ex.title || '').replace(/^\[Bài Bổ Trợ (AI|DKT)?\]\s*/i, '').trim();
            if (!seenIds.has(ex.id) && !seenTitles.has(cleanT)) {
              seenIds.add(ex.id);
              seenTitles.add(cleanT);
              safeExercises.push(ex);
            }
          }
          remedialTotalCount = safeExercises.length;
          remedialSolvedCount = safeExercises.filter((ex) => ex.isCompleted).length;
        }

        const totalSolvedCount = standardSolvedCount + remedialSolvedCount;
        const totalProblemsCount = standardProblems.length + remedialTotalCount;

        const isStandardDone = standardProblems.length === 0 || standardSolvedCount >= standardProblems.length;
        const isLessonDone = Boolean(p?.isCompleted || isPlacementExempted || (isVideoDone && isStandardDone));

        return {
          lessonId: les.id,
          lessonTitle: les.title,
          topicTitle: les.topic?.name || 'Chuyên đề',
          videoUrl: les.videoUrl,
          hasVideo,
          watchedSeconds: effectiveWatchedSec,
          durationSeconds: durSec,
          videoProgressPct: pct,
          isVideoCompleted: isVideoDone,
          videoStatus,
          isCompleted: isLessonDone,
          lastWatchedAt: p?.lastWatchedAt || p?.completedAt || null,
          standardTotalProblems: standardProblems.length,
          standardSolvedProblems: standardSolvedCount,
          remedialTotalProblems: remedialTotalCount,
          remedialSolvedProblems: remedialSolvedCount,
          totalProblems: totalProblemsCount,
          solvedProblems: totalSolvedCount,
        };
      });
    }

    const assessments = await this.prisma.learnerSkillAssessment.findMany({
      where: { studentId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const decisions = await this.prisma.pedagogicalDecision.findMany({
      where: { studentId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const alerts = await this.prisma.teacherAlert.findMany({
      where: {
        studentId,
        ...(ctx.type === 'SUBJECT' ? { OR: [{ subjectId: ctx.id }, { subjectId: null }] } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        ...(ctx.type === 'SUBJECT' && subjectProblemIds.length > 0
          ? { problemId: { in: subjectProblemIds } }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        problem: {
          select: { id: true, title: true, timeLimitMs: true, memoryLimitMb: true, session: true },
        },
        result: true,
      },
    });

    const remedialSessions = await this.prisma.studentProblemSession.findMany({
      where: { studentId },
      orderBy: { lastActiveAt: 'desc' },
      take: 30,
      include: {
        problem: { select: { id: true, title: true } },
      },
    });

    const subjectId = ctx.type === 'SUBJECT' ? ctx.id : null;
    const masteryScores = await this.prisma.studentMasteryScore.findMany({
      where: {
        studentId,
        ...(subjectId ? { subjectId } : {}),
      },
      orderBy: { masteryPercent: 'desc' },
    });

    const evaluatedSkills = await Promise.all(
      masteryScores.map(async (s) => {
        const targetProblemIds: string[] = [];
        for (const l of subjectLessons) {
          const tags = this.extractSkillTagsForLesson(l.title, l.learningObjectivesJson);
          const tag = tags[0] || 'Basic Code';
          if (tag === s.learningObjectiveId) {
            targetProblemIds.push(...l.problems.map((p: any) => p.id));
          }
        }

        let skillSubs: any[] = [];
        let consecutiveFailures = 0;
        if (targetProblemIds.length > 0) {
          skillSubs = await this.prisma.contestSubmission.findMany({
            where: { studentId, problemId: { in: targetProblemIds } },
            include: { result: true },
            orderBy: { createdAt: 'desc' },
            take: 10,
          });

          for (const sub of skillSubs) {
            const isOk = Boolean(
              sub.result?.success ||
              sub.result?.verdict === 'ACCEPTED' ||
              (sub.result?.score ?? 0) >= 100
            );
            if (isOk) break;
            consecutiveFailures++;
          }
        }

        const dktScore = Math.max(0.01, s.masteryPercent / 100);
        const lightgbmResult = this.lightgbmPredictor.predict({
          watchedVideoPercent: 0.85,
          consecutiveFailures,
          dktMasteryScore: dktScore,
          avgTimePerAttemptSec: 120,
          errorSeverity: consecutiveFailures > 0 ? 0.8 : 0.2,
        });

        const chronoSorted = [...skillSubs].reverse();
        const history = chronoSorted.map((sub, idx) => ({
          id: sub.id,
          createdAt: sub.createdAt,
          date: sub.createdAt
            ? new Date(sub.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : `Lần ${idx + 1}`,
          mastery: Math.min(100, Math.max(5, Math.round(s.masteryPercent + (idx - chronoSorted.length + 1) * 3))),
          risk: lightgbmResult.dropoutRisk,
          verdict: sub.result?.verdict || 'WRONG_ANSWER',
          score: sub.result?.score || 0,
        }));

        const isPassing = s.masteryPercent >= 70;
        const isBorderline = s.masteryPercent >= 50;

        return {
          skillTag: s.learningObjectiveId,
          loId: s.learningObjectiveId,
          loTitle: s.loTitle || s.learningObjectiveId,
          latestMastery: Math.round(s.masteryPercent * 10) / 10,
          masteryPercent: Math.round(s.masteryPercent * 10) / 10,
          latestRisk: lightgbmResult.dropoutRisk,
          riskPercent: lightgbmResult.dropoutRisk,
          totalAttempts: s.totalAttempts,
          correctAttempts: s.correctAttempts,
          consecutiveFailures,
          trend: consecutiveFailures === 0 ? 'RISING' : consecutiveFailures >= 2 ? 'FALLING' : 'STABLE',
          level: lightgbmResult.dropoutRisk >= 50 ? 4 : !isBorderline ? 3 : !isPassing ? 2 : 1,
          levelLabel:
            lightgbmResult.dropoutRisk >= 50
              ? 'CẦN_CAN_THIỆP'
              : isPassing
                ? 'THÀNH_THẠO'
                : isBorderline
                  ? 'KHÁ'
                  : 'TRUNG_BÌNH',
          attemptCount: s.totalAttempts,
          lastAssessedAt: s.lastAssessedAt || new Date().toISOString(),
          latestVerdict:
            consecutiveFailures === 0 ? 'ACCEPTED' : (skillSubs[0]?.result?.verdict || 'WRONG_ANSWER'),
          history,
        };
      })
    );

    const sortedByRisk = [...evaluatedSkills].sort((a, b) => b.latestRisk - a.latestRisk || a.latestMastery - b.latestMastery);
    const weakest = sortedByRisk[0];
    const strongest = [...evaluatedSkills].sort((a, b) => b.latestMastery - a.latestMastery)[0];

    const avgMastery = evaluatedSkills.length > 0
      ? Math.round((evaluatedSkills.reduce((acc, s) => acc + s.latestMastery, 0) / evaluatedSkills.length) * 10) / 10
      : 50;

    const avgRisk = evaluatedSkills.length > 0
      ? Math.round((evaluatedSkills.reduce((acc, s) => acc + s.latestRisk, 0) / evaluatedSkills.length) * 10) / 10
      : 20;

    const telemetry = await this.prisma.studentTelemetryPrediction.findFirst({
      where: {
        studentId,
        ...(subjectId ? { subjectId } : {}),
      },
    });

    const auditLogs = await this.prisma.userAuditLog.findMany({
      where: { studentId },
      orderBy: { timestamp: 'desc' },
      take: 30,
    });
    const decProblemIds = Array.from(
      new Set(decisions.map((d) => d.problemId).filter(Boolean)),
    ) as string[];

    const [decProblems, decAiExercises, decSubmissions, decChatLogs, toolConfig, studentOverride] = await Promise.all([
      decProblemIds.length > 0
        ? this.prisma.contestProblem.findMany({
            where: { id: { in: decProblemIds } },
            select: {
              id: true,
              title: true,
              lessonId: true,
              lesson: { select: { id: true, title: true } },
              category: true,
              subtopic: true,
            },
          })
        : [],
      this.prisma.aiInsertedExercise.findMany({
        where: { studentId },
        select: {
          id: true,
          title: true,
          lessonId: true,
          lesson: { select: { id: true, title: true } },
          knowledgeTag: true,
          isCompleted: true,
          difficulty: true,
          createdAt: true,
        },
      }),
      this.prisma.contestSubmission.findMany({
        where: { studentId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { result: true },
      }),
      this.prisma.chatbotLog.findMany({
        where: { studentId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      subjectId
        ? (this.prisma as any).subjectToolConfig.findUnique({
            where: { subjectId },
          })
        : null,
      subjectId && studentId
        ? (this.prisma as any).subjectStudentToolOverride.findUnique({
            where: {
              subjectId_studentId: { subjectId, studentId },
            },
          })
        : null,
    ]);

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
    const isDossierAllowed = effectiveTools.diagnosticDossier;
    const isChatbotAllowed = effectiveTools.aiChatbot;
    const allToolsDisabled =
      !isHintAllowed &&
      !isRemedialAllowed &&
      !isContentGenAllowed &&
      !isDossierAllowed &&
      !isChatbotAllowed;

    const probMap = new Map<string, any>();
    (decProblems as any[]).forEach((p) => probMap.set(p.id, p));

    const aiExMap = new Map<string, any>();
    (decAiExercises as any[]).forEach((e) => aiExMap.set(e.id, e));

    const subMapById = new Map<string, any>();
    (decSubmissions as any[]).forEach((s) => subMapById.set(s.id, s));

    const subMapByProblem = new Map<string, any>();
    for (const s of decSubmissions as any[]) {
      if (!subMapByProblem.has(s.problemId)) {
        subMapByProblem.set(s.problemId, s);
      }
    }
    const hintMap = new Map<string, string>();
    (decChatLogs as any[])
      .filter((c) => c.userKey === 'DELIVERED_HINT')
      .forEach((c) => {
        let text = c.reply;
        if (!text && c.contextJson) {
          try {
            const ctx = JSON.parse(c.contextJson);
            text = ctx.content || ctx.hintContent;
          } catch (e) {}
        }
        if (text) hintMap.set(c.id, text);
      });

    const lessonTitleMap = new Map<string, string>();
    (subjectLessons as any[]).forEach((l) => lessonTitleMap.set(l.id, l.title));

    const enrichedDecisions = decisions.map((d) => {
      let ev: any = null;
      try {
        ev = d.evidenceJson ? JSON.parse(d.evidenceJson) : null;
      } catch (e) {}

      let acts: any = null;
      try {
        acts = d.actionsJson ? JSON.parse(d.actionsJson) : null;
      } catch (e) {}

      let outcome: any = null;
      try {
        outcome = d.outcomeJson ? JSON.parse(d.outcomeJson) : null;
      } catch (e) {}

      let allowed: any = null;
      try {
        allowed = d.allowedActionsJson ? JSON.parse(d.allowedActionsJson) : null;
      } catch (e) {}

      let review: any = null;
      try {
        review = d.teacherReviewJson ? JSON.parse(d.teacherReviewJson) : null;
      } catch (e) {}

      const matchedProb: any = d.problemId ? probMap.get(d.problemId) : null;
      const matchedAiEx: any = d.problemId ? aiExMap.get(d.problemId) : null;

      const problemTitle =
        matchedProb?.title ||
        matchedAiEx?.title ||
        ev?.observed?.problemTitle ||
        (d.problemId ? 'Bài tập thực hành' : 'Bài tập tổng hợp');

      const targetLessonId =
        matchedProb?.lessonId ||
        matchedAiEx?.lessonId ||
        ev?.observed?.lessonId ||
        subjectLessons[0]?.id;

      const lessonTitle =
        (targetLessonId ? lessonTitleMap.get(targetLessonId) : null) ||
        matchedProb?.lesson?.title ||
        matchedAiEx?.lesson?.title ||
        subjectLessons[0]?.title ||
        'Bài 1: Cú pháp và Biến cơ bản';

      const sub =
        (ev?.observed?.submissionId ? subMapById.get(ev.observed.submissionId) : null) ||
        (d.problemId ? subMapByProblem.get(d.problemId) : null);

      const verdict = sub?.result?.verdict || ev?.observed?.verdict || 'COMPILATION_ERROR';
      const score = sub?.result?.score ?? ev?.observed?.rawScore ?? 0;
      const consecutiveFailures = ev?.observed?.consecutiveFailures ?? (verdict !== 'ACCEPTED' ? 3 : 0);
      const submittedCode = sub?.code || ev?.observed?.codeSnippet || null;
      const errorLog = sub?.result?.detailedLogs || ev?.observed?.errorExcerpt || null;

      let parsedAiFeedback: any = null;
      if (errorLog && typeof errorLog === 'string' && errorLog.includes('=== AI_FEEDBACK ===')) {
        try {
          const jsonPart = errorLog.split('=== AI_FEEDBACK ===')[1]?.trim();
          if (jsonPart) {
            parsedAiFeedback = JSON.parse(jsonPart);
          }
        } catch (e) {}
      }

      const dktMastery =
        ev?.modelOutputs?.dkt?.masteryPercent ??
        (avgMastery || telemetry?.masteryPercent || 29.7);
      const lgbRisk =
        ev?.modelOutputs?.lightgbm?.dropoutRisk ??
        (avgRisk || telemetry?.dropoutRisk || 75);

      const toolsUsed: any[] = [];
      let deliveredHintText: string | null = null;
      let assignedRemedialInfo: any = null;

      if (Array.isArray(acts)) {
        for (const act of acts) {
          const aName = act.actionName || act.name;
          if (aName === 'deliver_hint' && isHintAllowed) {
            const hLevel = act.result?.data?.hintLevel || act.payload?.hintLevel || `M${d.level ?? 4}`;
            const hText =
              (parsedAiFeedback?.overview ? parsedAiFeedback.overview : null) ||
              (act.result?.data?.deliveryId ? hintMap.get(act.result.data.deliveryId) : null) ||
              act.payload?.content ||
              act.payload?.hintContent ||
              parsedAiFeedback?.howToFix ||
              `Gợi ý & Nhận xét sư phạm M${d.level ?? 4}: Phân tích lỗi ${verdict} và chỉ dẫn khắc phục mã nguồn bài tập "${problemTitle}".`;

            deliveredHintText = hText;
            toolsUsed.push({
              toolKey: 'deliver_hint',
              toolName: 'Gợi Ý & Nhận Xét Sư Phạm Sau Lần Nộp',
              toolType: 'SCAFFOLDING_HINT',
              status: act.status || 'EXECUTED',
              hintLevel: hLevel,
              hintText: hText,
              aiFeedbackDetails: parsedAiFeedback || null,
            });
          } else if (aName === 'assign_exercise' && isRemedialAllowed) {
            const exTitle = act.result?.problemTitle || act.payload?.title || matchedAiEx?.title;
            const reason = act.payload?.assignedReason || 'Củng cố kỹ năng sau lần làm bài chưa đạt';
            if (exTitle) {
              toolsUsed.push({
                toolKey: 'assign_exercise',
                toolName: 'Bài Tập Bổ Trợ Cá Nhân Hóa (Remedial Problem Bank)',
                toolType: 'ADAPTIVE_ASSIGNMENT',
                status: act.status || 'EXECUTED',
                exerciseTitle: exTitle,
                assignedReason: reason,
              });
            }
          } else if (aName === 'create_content' && isContentGenAllowed) {
            toolsUsed.push({
              toolKey: 'create_content',
              toolName: 'Tạo Học Liệu Bổ Sung Tự Động (AI Micro-Lesson)',
              toolType: 'CONTENT_GENERATION',
              status: act.status || 'EXECUTED',
            });
          }
        }
      }

      if (isHintAllowed && !toolsUsed.some((t) => t.toolKey === 'deliver_hint') && parsedAiFeedback) {
        deliveredHintText = parsedAiFeedback.overview || parsedAiFeedback.howToFix || `Gợi ý & Nhận xét sư phạm M${d.level ?? 4}: Phân tích kết quả bài nộp "${problemTitle}".`;
        toolsUsed.push({
          toolKey: 'deliver_hint',
          toolName: 'Gợi Ý & Nhận Xét Sư Phạm Sau Lần Nộp',
          toolType: 'SCAFFOLDING_HINT',
          status: 'EXECUTED',
          hintLevel: `M${d.level ?? 4}`,
          hintText: deliveredHintText,
          aiFeedbackDetails: parsedAiFeedback,
        });
      }

      if (isRemedialAllowed && !assignedRemedialInfo) {
        const decTime = new Date(d.createdAt).getTime();
        const matchedRemedial = (decAiExercises as any[]).find((ex) => {
          const exTime = new Date(ex.createdAt).getTime();
          return Math.abs(decTime - exTime) < 120000 && (ex.lessonId === targetLessonId || ex.knowledgeTag === d.skillTag);
        });
        if (matchedRemedial) {
          assignedRemedialInfo = {
            id: matchedRemedial.id,
            title: matchedRemedial.title,
            knowledgeTag: matchedRemedial.knowledgeTag,
            difficulty: matchedRemedial.difficulty,
            isCompleted: matchedRemedial.isCompleted,
            status: matchedRemedial.isCompleted ? 'Đã hoàn thành' : 'Đang làm',
            source: 'Kho bài tập bổ trợ cá nhân hóa (Remedial Problem Bank)',
            assignedReason: `Tự động bổ trợ sau lần nộp chưa đạt kỹ năng "${d.skillTag}".`,
          };
          if (!toolsUsed.some((t) => t.toolKey === 'assign_exercise')) {
            toolsUsed.push({
              toolKey: 'assign_exercise',
              toolName: 'Bài Tập Bổ Trợ Cá Nhân Hóa (Remedial Problem Bank)',
              toolType: 'ADAPTIVE_ASSIGNMENT',
              status: 'EXECUTED',
              exerciseTitle: matchedRemedial.title,
              assignedReason: assignedRemedialInfo.assignedReason,
            });
          }
        }
      }

      if (isDossierAllowed && outcome?.dossierReport) {
        toolsUsed.push({
          toolKey: 'generate_comprehensive_dossier',
          toolName: 'Hồ Sơ Bằng Chứng & Báo Cáo Chẩn Đoán Toàn Bộ Lần Nộp',
          toolType: 'DOSSIER_REPORT',
          status: 'EXECUTED',
          analysisText: outcome.dossierReport.analysis,
        });
      }

      if (isChatbotAllowed) {
        const decTime = new Date(d.createdAt).getTime();
        const matchedChat = (decChatLogs as any[]).find((c) => {
          const cTime = new Date(c.createdAt).getTime();
          return Math.abs(decTime - cTime) < 600000 && c.userKey !== 'DELIVERED_HINT';
        });
        if (matchedChat) {
          toolsUsed.push({
            toolKey: 'chatbot',
            toolName: 'Trợ Lý AI Chatbot Đồng Hành (Floating Chatbot)',
            toolType: 'CHATBOT_INTERACTION',
            status: 'EXECUTED',
            querySnippet: matchedChat.query,
            replySnippet: matchedChat.reply,
          });
        }
      }

      let teacherAlertNotice: any = null;
      if (lgbRisk >= 50 || dktMastery <= 40 || (d.level ?? 4) >= 4) {
        teacherAlertNotice = {
          isTriggered: true,
          priority: lgbRisk >= 75 ? 'CRITICAL' : 'HIGH',
          title: `Cảnh báo nguy cơ học tập: Rủi ro cao (${Math.round(lgbRisk)}%) & Thành thạo thấp (${Math.round(dktMastery)}%)`,
          reason: `Người học có ${consecutiveFailures} lần nộp lỗi liên tiếp trên kỹ năng "${d.skillTag}". Mô hình LightGBM dự báo nguy cơ tụt hậu cao.`,
          recommendation: allToolsDisabled
            ? 'Lưu ý: Các công cụ can thiệp AI tự động cho người học hiện đang bị TẮT trong "Quản lý công cụ". Giảng viên cần chủ động can thiệp trực tiếp 1-1 và theo dõi mã nguồn của học sinh.'
            : 'Giảng viên cần chủ động can thiệp trực tiếp 1-1, kiểm tra lỗi cú pháp trong mã nguồn và theo dõi bài tập bổ trợ.',
          isToolsDisabled: allToolsDisabled,
        };
        if (!toolsUsed.some((t) => t.toolKey === 'create_teacher_alert')) {
          toolsUsed.push({
            toolKey: 'create_teacher_alert',
            toolName: 'Cảnh Báo Nguy Cơ Tụt Hậu Tới Giảng Viên (Teacher Alert Policy)',
            toolType: 'TEACHER_ALERT',
            status: 'EXECUTED',
          });
        }
      }

      return {
        ...d,
        evidence: ev,
        allowedActions: allowed,
        actions: acts,
        outcome,
        teacherReview: review,
        lessonId: targetLessonId,
        lessonTitle,
        problemTitle,
        submission: {
          submissionId: sub?.id || ev?.observed?.submissionId || null,
          verdict,
          score,
          consecutiveFailures,
          code: submittedCode,
          errorLog,
          submittedAt: sub?.createdAt || d.createdAt,
        },
        dktMasteryPercent: Math.round(dktMastery * 10) / 10,
        lgbDropoutRisk: Math.round(lgbRisk * 10) / 10,
        levelLabel:
          (d.level ?? 4) === 4
            ? 'CẦN_CAN_THIỆP'
            : d.level === 3
              ? 'TRUNG_BÌNH'
              : d.level === 2
                ? 'KHÁ'
                : 'THÀNH_THẠO',
        toolsUsed,
        hintDelivered: deliveredHintText,
        remedialAssigned: assignedRemedialInfo,
        teacherAlertNotice,
        toolConfigs: effectiveTools,
        allToolsDisabled,
      };
    });

    return {
      group: { id: ctx.id, name: ctx.name },
      student,
      telemetry: {
        masteryPercent: avgMastery,
        dropoutRisk: avgRisk,
        avgMasteryPercent: avgMastery,
        avgDropoutRisk: avgRisk,
        pSuccess: Math.round((100 - avgRisk) * 10) / 10,
        shouldIntervene: (weakest?.latestRisk ?? 0) >= 50 || avgRisk >= 40,
        weakestSkillTitle: weakest?.skillTag || telemetry?.weakestSkillTitle || 'Basic Code',
        weakestSkillMastery: weakest?.latestMastery ?? 29.7,
        weakestSkillRisk: weakest?.latestRisk ?? 55,
        strongestSkillTitle: strongest?.skillTag || telemetry?.strongestSkillTitle || 'Decision',
        strongestSkillMastery: strongest?.latestMastery ?? 75.9,
        strongestSkillRisk: strongest?.latestRisk ?? 4.3,
        featureImportance: telemetry?.featureImportanceJson
          ? JSON.parse(telemetry.featureImportanceJson)
          : null,
        treeDecisionPath: telemetry?.treeDecisionPathJson
          ? JSON.parse(telemetry.treeDecisionPathJson)
          : [],
        updatedAt: telemetry?.updatedAt || new Date().toISOString(),
      },
      skills: evaluatedSkills,
      lessonProgresses,
      assessments: assessments.map((a) => ({
        ...a,
        signals: a.signalsJson ? JSON.parse(a.signalsJson) : null,
      })),
      decisions: enrichedDecisions,
      alerts: alerts.map((alt) => {
        let ev: any = null;
        try {
          ev = alt.evidenceJson ? JSON.parse(alt.evidenceJson) : null;
        } catch (e) {}
        let intTried: any = null;
        try {
          intTried = alt.interventionsTriedJson ? JSON.parse(alt.interventionsTriedJson) : null;
        } catch (e) {}
        let trig: any = null;
        try {
          trig = alt.triggeredRulesJson ? JSON.parse(alt.triggeredRulesJson) : null;
        } catch (e) {}

        return {
          ...alt,
          evidence: ev,
          recurrenceCount: ev?.recurrenceCount || 1,
          firstDetectedAt: ev?.firstDetectedAt || alt.createdAt,
          lastDetectedAt: ev?.lastDetectedAt || alt.updatedAt || alt.createdAt,
          eventHistory: Array.isArray(ev?.eventHistory) ? ev.eventHistory : [],
          interventionsTried: intTried,
          triggeredRules: trig,
        };
      }),
      submissions: submissions.map((sub) => ({
        id: sub.id,
        problemId: sub.problemId,
        problemTitle: sub.problem?.title || 'Bài tập thực hành',
        session: sub.problem?.session || 1,
        language: sub.language,
        code: sub.code,
        verdict: sub.result?.verdict || 'PENDING',
        score: sub.result?.score || 0,
        runtimeMs: sub.result?.runtimeMs || 0,
        passedCases: sub.result?.passedCases || 0,
        totalCases: sub.result?.totalCases || 0,
        detailedLogs: sub.result?.detailedLogs || null,
        createdAt: sub.createdAt,
      })),
      remedialSessions: remedialSessions.map((sess) => ({
        id: sess.id,
        problemId: sess.problemId,
        problemTitle: sess.problem?.title || 'Bài tập thực hành',
        isSolved: sess.isSolved,
        score: sess.score || 0,
        attemptCount: sess.attemptCount || 1,
        durationSeconds: sess.durationSeconds || 0,
        lastActiveAt: sess.lastActiveAt,
      })),
      auditLogs: auditLogs.map((log) => ({
        id: log.id,
        action: log.action,
        actorRole: log.actorRole,
        actorName: log.actorName,
        details: log.details,
        createdAt: log.timestamp,
      })),
      subjectToolConfigs: effectiveTools,
      allToolsDisabled,
    };
  }

  async getGroupAlerts(
    contextId: string,
    query: { status?: string; priority?: string; page?: number; limit?: number },
    teacherId: string,
    role?: string,
  ) {
    const ctx = await this.resolveMonitoringContext(contextId, teacherId, role);

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    let memberStudentIds: string[] = [];
    if (ctx.type === 'GROUP') {
      const members = await this.prisma.groupMember.findMany({
        where: { groupId: ctx.id },
        select: { studentId: true },
      });
      memberStudentIds = members.map((m) => m.studentId);
    } else {
      const subjectLessons = ctx.subject!.topics.flatMap((t) => t.lessons);
      const lessonIds = subjectLessons.map((l) => l.id);
      const problemIds = subjectLessons.flatMap((l) => l.problems.map((p) => p.id));

      const [progresses, solvedSubmissions] = await Promise.all([
        lessonIds.length > 0
          ? this.prisma.studentLessonProgress.findMany({
              where: { lessonId: { in: lessonIds } },
              select: { studentId: true },
            })
          : [],
        problemIds.length > 0
          ? this.prisma.contestSubmission.findMany({
              where: { problemId: { in: problemIds } },
              select: { studentId: true },
            })
          : [],
      ]);

      const activeIds = new Set<string>([
        ...progresses.map((p) => p.studentId),
        ...solvedSubmissions.map((s) => s.studentId),
      ]);

      const students = await this.prisma.student.findMany({
        where: {
          canAccessCourses: true,
          ...(activeIds.size > 0 ? { id: { in: Array.from(activeIds) } } : {}),
        },
        select: { id: true },
      });
      memberStudentIds = students.map((s) => s.id);
    }

    const filterAnd: any[] = [
      {
        OR: [
          { groupId: ctx.id },
          { subjectId: ctx.id },
          ...(memberStudentIds.length > 0 ? [{ studentId: { in: memberStudentIds } }] : []),
        ],
      },
    ];

    if (query.status && query.status.trim() && query.status !== 'ALL') {
      if (query.status === 'UNRESOLVED') {
        filterAnd.push({
          status: { in: ['OPEN', 'MONITORING', 'WAITING_TEACHER', 'ACKNOWLEDGED', 'IN_PROGRESS'] },
        });
      } else {
        filterAnd.push({ status: query.status.trim() });
      }
    }

    if (query.priority && query.priority.trim() && query.priority !== 'ALL') {
      filterAnd.push({ priority: query.priority.trim() });
    }

    const whereClause: any = { AND: filterAnd };

    const [totalItems, alerts] = await Promise.all([
      this.prisma.teacherAlert.count({ where: whereClause }),
      this.prisma.teacherAlert.findMany({
        where: whereClause,
        include: {
          student: {
            select: { id: true, name: true, sbd: true, class: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      totalItems,
      page,
      limit,
      totalPages: Math.ceil(totalItems / limit) || 1,
      alerts: alerts.map((a) => {
        let ev: any = null;
        try {
          ev = a.evidenceJson ? JSON.parse(a.evidenceJson) : null;
        } catch (e) {}
        let intTried: any = null;
        try {
          intTried = a.interventionsTriedJson ? JSON.parse(a.interventionsTriedJson) : null;
        } catch (e) {}
        let trig: any = null;
        try {
          trig = a.triggeredRulesJson ? JSON.parse(a.triggeredRulesJson) : null;
        } catch (e) {}

        return {
          ...a,
          evidence: ev,
          recurrenceCount: ev?.recurrenceCount || 1,
          firstDetectedAt: ev?.firstDetectedAt || a.createdAt,
          lastDetectedAt: ev?.lastDetectedAt || a.updatedAt || a.createdAt,
          eventHistory: Array.isArray(ev?.eventHistory) ? ev.eventHistory : [],
          interventionsTried: intTried,
          triggeredRules: trig,
        };
      }),
    };
  }

  async getAlertDetail(alertId: string, teacherId: string, role?: string) {
    const alert = await this.prisma.teacherAlert.findUnique({
      where: { id: alertId },
      include: {
        student: {
          select: { id: true, name: true, sbd: true, class: true, email: true },
        },
      },
    });
    if (!alert) throw new NotFoundException('Cảnh báo không tồn tại.');

    if (alert.groupId) {
      await this.verifyTeacherGroupAccess(alert.groupId, teacherId, role);
    }

    let decision: any = null;
    if (alert.decisionId) {
      decision = await this.prisma.pedagogicalDecision.findUnique({
        where: { id: alert.decisionId },
      });
    }

    let ev: any = null;
    try { ev = alert.evidenceJson ? JSON.parse(alert.evidenceJson) : null; } catch (e) {}
    let intTried: any = null;
    try { intTried = alert.interventionsTriedJson ? JSON.parse(alert.interventionsTriedJson) : null; } catch (e) {}
    let trig: any = null;
    try { trig = alert.triggeredRulesJson ? JSON.parse(alert.triggeredRulesJson) : null; } catch (e) {}

    return {
      alert: {
        ...alert,
        evidence: ev,
        recurrenceCount: ev?.recurrenceCount || 1,
        firstDetectedAt: ev?.firstDetectedAt || alert.createdAt,
        lastDetectedAt: ev?.lastDetectedAt || alert.updatedAt || alert.createdAt,
        eventHistory: Array.isArray(ev?.eventHistory) ? ev.eventHistory : [],
        interventionsTried: intTried,
        triggeredRules: trig,
      },
      decision: decision
        ? {
            ...decision,
            evidence: decision.evidenceJson ? JSON.parse(decision.evidenceJson) : null,
            actions: decision.actionsJson ? JSON.parse(decision.actionsJson) : null,
            outcome: decision.outcomeJson ? JSON.parse(decision.outcomeJson) : null,
          }
        : null,
    };
  }

  async acknowledgeAlert(alertId: string, teacherId: string, teacherNotes?: string) {
    const alert = await this.prisma.teacherAlert.findUnique({ where: { id: alertId } });
    if (!alert) throw new NotFoundException('Cảnh báo không tồn tại.');

    const updated = await this.prisma.teacherAlert.update({
      where: { id: alertId },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedBy: teacherId,
        acknowledgedAt: new Date(),
        teacherNotes: teacherNotes || alert.teacherNotes,
      },
    });

    await this.prisma.userAuditLog.create({
      data: {
        studentId: alert.studentId,
        actorEmail: 'teacher@codeadapt.ai',
        actorName: 'Teacher',
        actorRole: 'TEACHER',
        action: 'ACKNOWLEDGE_TEACHER_ALERT',
        entity: 'TEACHER_ALERT',
        entityId: alertId,
        ipAddress: '127.0.0.1',
        userAgent: 'CodeAdapt-TeacherMonitor/1.0',
        details: `Giảng viên đã tiếp nhận cảnh báo: ${alert.title}`,
      },
    });

    return updated;
  }

  async markMonitoringAlert(alertId: string, teacherId: string, teacherNotes?: string) {
    const alert = await this.prisma.teacherAlert.findUnique({ where: { id: alertId } });
    if (!alert) throw new NotFoundException('Cảnh báo không tồn tại.');

    const updated = await this.prisma.teacherAlert.update({
      where: { id: alertId },
      data: {
        status: 'MONITORING',
        teacherNotes: teacherNotes || alert.teacherNotes,
        updatedAt: new Date(),
      },
    });

    await this.prisma.userAuditLog.create({
      data: {
        studentId: alert.studentId,
        actorEmail: 'teacher@codeadapt.ai',
        actorName: 'Teacher',
        actorRole: 'TEACHER',
        action: 'MARK_MONITORING_TEACHER_ALERT',
        entity: 'TEACHER_ALERT',
        entityId: alertId,
        ipAddress: '127.0.0.1',
        userAgent: 'CodeAdapt-TeacherMonitor/1.0',
        details: `Giảng viên đưa cảnh báo #${alertId} vào chế độ theo dõi chuyên sâu: ${alert.title}`,
      },
    });

    return updated;
  }

  async resolveAlert(alertId: string, teacherId: string, resolutionSummary: string, teacherNotes?: string) {
    const alert = await this.prisma.teacherAlert.findUnique({ where: { id: alertId } });
    if (!alert) throw new NotFoundException('Cảnh báo không tồn tại.');

    const updated = await this.prisma.teacherAlert.update({
      where: { id: alertId },
      data: {
        status: 'RESOLVED',
        resolvedBy: teacherId,
        resolvedAt: new Date(),
        resolutionSummary,
        teacherNotes: teacherNotes || alert.teacherNotes,
      },
    });

    await this.prisma.userAuditLog.create({
      data: {
        studentId: alert.studentId,
        actorEmail: 'teacher@codeadapt.ai',
        actorName: 'Teacher',
        actorRole: 'TEACHER',
        action: 'RESOLVE_TEACHER_ALERT',
        entity: 'TEACHER_ALERT',
        entityId: alertId,
        ipAddress: '127.0.0.1',
        userAgent: 'CodeAdapt-TeacherMonitor/1.0',
        details: `Giảng viên đã giải quyết cảnh báo: ${resolutionSummary}`,
      },
    });

    return updated;
  }

  async dismissAlert(alertId: string, teacherId: string, reason: string, teacherNotes?: string) {
    const alert = await this.prisma.teacherAlert.findUnique({ where: { id: alertId } });
    if (!alert) throw new NotFoundException('Cảnh báo không tồn tại.');

    const updated = await this.prisma.teacherAlert.update({
      where: { id: alertId },
      data: {
        status: 'DISMISSED',
        resolutionSummary: reason || 'Giảng viên xác định cảnh báo không cần can thiệp.',
        teacherNotes: teacherNotes || alert.teacherNotes,
        updatedAt: new Date(),
      },
    });

    await this.prisma.userAuditLog.create({
      data: {
        studentId: alert.studentId,
        actorEmail: 'teacher@codeadapt.ai',
        actorName: 'Teacher',
        actorRole: 'TEACHER',
        action: 'DISMISS_TEACHER_ALERT',
        entity: 'TEACHER_ALERT',
        entityId: alertId,
        ipAddress: '127.0.0.1',
        userAgent: 'CodeAdapt-TeacherMonitor/1.0',
        details: `Giảng viên đóng cảnh báo không cần can thiệp: ${reason}`,
      },
    });

    return updated;
  }

  async addTeacherNote(alertId: string, teacherId: string, noteText: string) {
    const alert = await this.prisma.teacherAlert.findUnique({ where: { id: alertId } });
    if (!alert) throw new NotFoundException('Cảnh báo không tồn tại.');

    const timestamp = new Date().toLocaleString('vi-VN');
    const newEntry = `[${timestamp}] ${noteText.trim()}`;
    const combinedNotes = alert.teacherNotes ? `${alert.teacherNotes}\n${newEntry}` : newEntry;

    const updated = await this.prisma.teacherAlert.update({
      where: { id: alertId },
      data: {
        teacherNotes: combinedNotes,
        updatedAt: new Date(),
      },
    });

    await this.prisma.userAuditLog.create({
      data: {
        studentId: alert.studentId,
        actorEmail: 'teacher@codeadapt.ai',
        actorName: 'Teacher',
        actorRole: 'TEACHER',
        action: 'ADD_TEACHER_NOTE',
        entity: 'TEACHER_ALERT',
        entityId: alertId,
        ipAddress: '127.0.0.1',
        userAgent: 'CodeAdapt-TeacherMonitor/1.0',
        details: `Ghi chú chuyên môn: ${noteText.trim()}`,
      },
    });

    return updated;
  }

  async reviewPedagogicalDecision(
    decisionId: string,
    teacherId: string,
    reviewData: { approved: boolean; teacherNotes?: string; overrideActions?: any },
  ) {
    const decision = await this.prisma.pedagogicalDecision.findUnique({ where: { id: decisionId } });
    if (!decision) throw new NotFoundException('Quyết định sư phạm không tồn tại.');

    const reviewPayload = {
      approved: reviewData.approved,
      teacherNotes: reviewData.teacherNotes,
      overrideActions: reviewData.overrideActions,
      reviewedAt: new Date().toISOString(),
    };

    const updated = await this.prisma.pedagogicalDecision.update({
      where: { id: decisionId },
      data: {
        reviewedBy: teacherId,
        reviewedAt: new Date(),
        teacherReviewJson: JSON.stringify(reviewPayload),
        status: reviewData.approved ? decision.status : 'TEACHER_OVERRIDDEN',
      },
    });

    await this.prisma.userAuditLog.create({
      data: {
        studentId: decision.studentId,
        actorEmail: 'teacher@codeadapt.ai',
        actorName: 'Teacher',
        actorRole: 'TEACHER',
        action: 'REVIEW_PEDAGOGICAL_DECISION',
        entity: 'PEDAGOGICAL_DECISION',
        entityId: decisionId,
        ipAddress: '127.0.0.1',
        userAgent: 'CodeAdapt-TeacherMonitor/1.0',
        details: `Giảng viên đã ${reviewData.approved ? 'phê duyệt' : 'điều chỉnh'} quyết định sư phạm ${decisionId}`,
      },
    });

    return updated;
  }
}
