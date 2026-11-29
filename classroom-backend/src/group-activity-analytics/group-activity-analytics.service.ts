import { Injectable, Logger, NotFoundException, ForbiddenException, BadRequestException, Optional, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ArenaGateway } from '../arena/arena.gateway';
import { GroupsService } from '../groups/groups.service';
import {
  computeSkillScores,
  RawSkillSubmission,
  isSubmissionAc,
} from './skill-score.calculator';

@Injectable()
export class GroupActivityAnalyticsService {
  private readonly logger = new Logger(GroupActivityAnalyticsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => GroupsService))
    private readonly groupsService: GroupsService,
    @Optional()
    @Inject(forwardRef(() => ArenaGateway))
    private readonly arenaGateway?: ArenaGateway,
  ) {}

  async assertTeacherManageGroup(teacherId: string, teacherRole: string, groupId: string) {
    if (teacherRole === 'ADMIN') return;
    const isOwner = await this.prisma.group.findFirst({
      where: { id: groupId, createdById: teacherId },
    });
    if (!isOwner) {
      const hasPerm = await this.prisma.userGroupPermission.findFirst({
        where: { groupId, userId: teacherId },
      });
      if (!hasPerm) {
        throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
      }
    }
  }

  private getSkillTag(problem: { subtopic?: string | null; category?: string | null }): string {
    return (problem.subtopic && problem.subtopic.trim()) || problem.category || 'Kỹ năng tổng hợp';
  }

  async recordSubmission(submissionId: string, isBackfill: boolean = false) {
    try {
      const submission = await this.prisma.contestSubmission.findUnique({
        where: { id: submissionId },
        include: {
          problem: {
            select: { id: true, title: true, category: true, subtopic: true, points: true, groupId: true },
          },
          student: {
            select: { id: true, name: true, sbd: true },
          },
          result: true,
        },
      });

      if (!submission || !submission.problem?.groupId) {
        return null;
      }

      const groupId = submission.problem.groupId;
      const studentId = submission.studentId;
      const skillTag = this.getSkillTag(submission.problem);

      const allSubmissions = await this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          problem: {
            groupId,
            OR: [
              { subtopic: skillTag },
              { category: skillTag },
            ],
          },
          createdAt: { lte: submission.createdAt },
        },
        include: {
          result: true,
          problem: { select: { points: true } },
        },
        orderBy: { createdAt: 'asc' },
      });

      const rawItems: RawSkillSubmission[] = allSubmissions.map((s) => ({
        id: s.id,
        createdAt: s.createdAt,
        problemId: s.problemId,
        points: s.problem?.points,
        score: s.result?.score,
        verdict: s.result?.verdict || s.status,
        success: s.result?.success,
      }));

      const nowMs = new Date(submission.createdAt).getTime();
      const scoreResult = computeSkillScores(rawItems, nowMs);

      const isAc = isSubmissionAc({
        verdict: submission.result?.verdict || submission.status,
        score: submission.result?.score,
        success: submission.result?.success,
      });

      const snapshot = await this.prisma.groupSkillScoreSnapshot.upsert({
        where: {
          submissionId_skillTag: {
            submissionId: submission.id,
            skillTag,
          },
        },
        update: {
          masteryScore: scoreResult.masteryScore,
          riskScore: scoreResult.riskScore,
          componentsJson: JSON.stringify(scoreResult.components),
          isAc,
          verdict: submission.result?.verdict || submission.status || 'PENDING',
          createdAt: submission.createdAt,
        },
        create: {
          groupId,
          studentId,
          submissionId: submission.id,
          problemId: submission.problemId,
          skillTag,
          masteryScore: scoreResult.masteryScore,
          riskScore: scoreResult.riskScore,
          componentsJson: JSON.stringify(scoreResult.components),
          isAc,
          verdict: submission.result?.verdict || submission.status || 'PENDING',
          createdAt: submission.createdAt,
        },
      });

      let alertLevel: 'HIGH' | 'MEDIUM_HIGH' | null = null;
      const reasons: Array<{ type: 'RISK' | 'MASTERY'; value: number; threshold: number }> = [];

      if (scoreResult.riskScore >= 70 || scoreResult.masteryScore < 20) {
        alertLevel = 'HIGH';
        if (scoreResult.riskScore >= 70) {
          reasons.push({ type: 'RISK', value: scoreResult.riskScore, threshold: 70 });
        }
        if (scoreResult.masteryScore < 20) {
          reasons.push({ type: 'MASTERY', value: scoreResult.masteryScore, threshold: 20 });
        }
      } else if (scoreResult.riskScore > 50 || scoreResult.masteryScore < 30) {
        alertLevel = 'MEDIUM_HIGH';
        if (scoreResult.riskScore > 50) {
          reasons.push({ type: 'RISK', value: scoreResult.riskScore, threshold: 50 });
        }
        if (scoreResult.masteryScore < 30) {
          reasons.push({ type: 'MASTERY', value: scoreResult.masteryScore, threshold: 30 });
        }
      }

      if (alertLevel && !isBackfill) {
        const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
        const existingAlert = await this.prisma.groupSkillAlert.findFirst({
          where: {
            groupId,
            studentId,
            skillTag,
            alertLevel,
            createdAt: { gte: thirtyMinsAgo },
          },
        });

        if (!existingAlert) {
          const newAlert = await this.prisma.groupSkillAlert.create({
            data: {
              groupId,
              studentId,
              submissionId: submission.id,
              problemId: submission.problemId,
              skillTag,
              alertLevel,
              reasonsJson: JSON.stringify(reasons),
              masteryScore: scoreResult.masteryScore,
              riskScore: scoreResult.riskScore,
              status: 'NEW',
            },
          });

          if (this.arenaGateway?.server) {
            const eventPayload = {
              alertId: newAlert.id,
              groupId,
              studentId,
              studentName: submission.student.name,
              sbd: submission.student.sbd,
              problemTitle: submission.problem.title,
              skillTag,
              alertLevel,
              reasons,
              masteryScore: scoreResult.masteryScore,
              riskScore: scoreResult.riskScore,
              createdAt: newAlert.createdAt,
            };

            this.arenaGateway.server.to(`teacher-group:${groupId}`).emit('group_activity_alert', eventPayload);
            this.arenaGateway.server.to(`group:${groupId}`).emit('group_activity_alert', eventPayload);
          }
        }
      }

      return snapshot;
    } catch (err: any) {
      this.logger.error(`Error in recordSubmission: ${err.message}`, err.stack);
      return null;
    }
  }

  async backfillGroupSnapshots(groupId: string) {
    this.logger.log(`Starting backfill for Group ${groupId}...`);
    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        problem: { groupId },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });

    const existingSnapshots = await this.prisma.groupSkillScoreSnapshot.findMany({
      where: { groupId },
      select: { submissionId: true },
    });
    const existingSubIds = new Set(existingSnapshots.map((s) => s.submissionId));
    const missingSubs = submissions.filter((s) => !existingSubIds.has(s.id));

    let count = 0;
    for (const sub of missingSubs) {
      await this.recordSubmission(sub.id, true);
      count++;
    }
    this.logger.log(`Backfill finished for Group ${groupId}: ${count} missing submissions processed (total: ${submissions.length}).`);
    return { success: true, count, total: submissions.length };
  }

  async getClassOverview(
    groupId: string,
    days: number = 30,
    startDateStr?: string,
    endDateStr?: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          include: {
            student: { select: { id: true, name: true, sbd: true } },
          },
        },
        problems: {
          select: { id: true, title: true, category: true, subtopic: true, points: true },
        },
      },
    });

    if (!group) throw new NotFoundException('Nhóm không tồn tại.');

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        problem: { groupId },
      },
      include: {
        result: true,
        problem: {
          select: { id: true, title: true, category: true, subtopic: true, points: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const snapshotCount = await this.prisma.groupSkillScoreSnapshot.count({
      where: { groupId },
    });
    if (submissions.length > 0 && snapshotCount < submissions.length) {
      await this.backfillGroupSnapshots(groupId);
    }

    const snapshots = await this.prisma.groupSkillScoreSnapshot.findMany({
      where: { groupId },
      orderBy: { createdAt: 'asc' },
    });

    const skillMap = new Map<string, {
      skillTag: string;
      studentScores: Map<string, { mastery: number; risk: number; count: number }>;
      totalSubmissions: number;
      correctSubmissions: number;
    }>();

    group.problems.forEach((p) => {
      const tag = this.getSkillTag(p);
      if (!skillMap.has(tag)) {
        skillMap.set(tag, {
          skillTag: tag,
          studentScores: new Map(),
          totalSubmissions: 0,
          correctSubmissions: 0,
        });
      }
    });

    const studentSkillLatest = new Map<string, { mastery: number; risk: number; count: number; studentId: string; skillTag: string }>();
    snapshots.forEach((snap) => {
      const key = `${snap.studentId}___${snap.skillTag}`;
      const prev = studentSkillLatest.get(key);
      const count = (prev?.count || 0) + 1;
      studentSkillLatest.set(key, {
        mastery: snap.masteryScore,
        risk: snap.riskScore,
        count,
        studentId: snap.studentId,
        skillTag: snap.skillTag,
      });

      if (skillMap.has(snap.skillTag)) {
        const item = skillMap.get(snap.skillTag)!;
        item.totalSubmissions++;
        if (snap.isAc) item.correctSubmissions++;
        item.studentScores.set(snap.studentId, {
          mastery: snap.masteryScore,
          risk: snap.riskScore,
          count,
        });
      }
    });

    const skillsList = Array.from(skillMap.values()).map((s) => {
      const studentVals = Array.from(s.studentScores.values());
      const studentCount = studentVals.length;
      const avgM = studentCount > 0
        ? Number((studentVals.reduce((acc, v) => acc + v.mastery, 0) / studentCount).toFixed(1))
        : 0;
      const avgR = studentCount > 0
        ? Math.round(studentVals.reduce((acc, v) => acc + v.risk, 0) / studentCount)
        : 50;
      const highRiskStudents = studentVals.filter((v) => v.risk >= 70 || v.mastery < 20).length;

      return {
        skillTag: s.skillTag,
        averageMastery: avgM,
        averageRisk: avgR,
        studentCount,
        totalSubmissions: s.totalSubmissions,
        correctSubmissions: s.correctSubmissions,
        highRiskStudents,
      };
    });

    const topMasteredSkills = [...skillsList]
      .filter((s) => s.totalSubmissions > 0)
      .sort((a, b) => b.averageMastery - a.averageMastery)
      .slice(0, 5);

    const topRiskSkills = [...skillsList]
      .filter((s) => s.totalSubmissions > 0)
      .sort((a, b) => b.averageRisk - a.averageRisk)
      .slice(0, 5);

    const activeStudentIds = new Set(snapshots.map((s) => s.studentId));
    let totalMasterySum = 0;
    let totalRiskSum = 0;
    let studentWithScoresCount = 0;
    let atRiskStudentCount = 0;

    group.members.forEach((m) => {
      const studentSkills = Array.from(studentSkillLatest.values()).filter((item) => item.studentId === m.student.id);
      if (studentSkills.length > 0) {
        studentWithScoresCount++;
        const sM = studentSkills.reduce((a, b) => a + b.mastery, 0) / studentSkills.length;
        const sR = studentSkills.reduce((a, b) => a + b.risk, 0) / studentSkills.length;
        totalMasterySum += sM;
        totalRiskSum += sR;

        const hasRisk = studentSkills.some((s) => s.risk > 50 || s.mastery < 30);
        if (hasRisk) atRiskStudentCount++;
      }
    });

    const classAverageMastery = studentWithScoresCount > 0
      ? Number((totalMasterySum / studentWithScoresCount).toFixed(1))
      : 0;
    const classAverageRisk = studentWithScoresCount > 0
      ? Math.round(totalRiskSum / studentWithScoresCount)
      : 0;

    const totalSubmissionsCount = submissions.length;
    const acSubmissionsCount = submissions.filter((s) => isSubmissionAc({
      verdict: s.result?.verdict || s.status,
      score: s.result?.score,
      success: s.result?.success,
    })).length;
    const classAcRate = totalSubmissionsCount > 0
      ? Number(((acSubmissionsCount / totalSubmissionsCount) * 100).toFixed(1))
      : 0;
    const totalDurationSeconds = submissions.reduce((acc, s) => acc + (s.durationSeconds || 0), 0);

    const strongestSkill = topMasteredSkills.length > 0 ? topMasteredSkills[0] : null;
    const weakestSkill = topRiskSkills.length > 0 ? topRiskSkills[0] : null;

    interface ProgressionBucket {
      date: string;
      label: string;
      fullDateLabel: string;
      startMs: number;
      endMs: number;
      masteryValues: number[];
      riskValues: number[];
      totalSubmissions: number;
      acSubmissions: number;
      failedSubmissions: number;
    }

    const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
    const toVnDate = (ms: number) => new Date(ms + VN_OFFSET_MS);

    let filteredSubmissions = [...submissions];
    let filteredSnapshots = [...snapshots];
    if (startDateStr) {
      const sDate = new Date(`${startDateStr}T00:00:00+07:00`);
      filteredSubmissions = filteredSubmissions.filter((s) => new Date(s.createdAt) >= sDate);
      filteredSnapshots = filteredSnapshots.filter((s) => new Date(s.createdAt) >= sDate);
    }
    if (endDateStr) {
      const eDate = new Date(`${endDateStr}T23:59:59.999+07:00`);
      filteredSubmissions = filteredSubmissions.filter((s) => new Date(s.createdAt) <= eDate);
      filteredSnapshots = filteredSnapshots.filter((s) => new Date(s.createdAt) <= eDate);
    }

    const buckets: ProgressionBucket[] = [];

    if (startDateStr || endDateStr) {
      let start = startDateStr ? new Date(`${startDateStr}T00:00:00+07:00`) : new Date(Date.now() - 30 * 86400000);
      let end = endDateStr ? new Date(`${endDateStr}T23:59:59.999+07:00`) : new Date();
      if (start > end) {
        const tmp = start;
        start = end;
        end = tmp;
      }

      const diffDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));
      const startVn = toVnDate(start.getTime());
      const endVn = toVnDate(end.getTime());

      if (diffDays <= 31) {
        let curUtcMs = Date.UTC(startVn.getUTCFullYear(), startVn.getUTCMonth(), startVn.getUTCDate());
        const endUtcMs = Date.UTC(endVn.getUTCFullYear(), endVn.getUTCMonth(), endVn.getUTCDate());

        while (curUtcMs <= endUtcMs) {
          const curVn = new Date(curUtcMs);
          const yr = curVn.getUTCFullYear();
          const moNum = curVn.getUTCMonth() + 1;
          const dNum = curVn.getUTCDate();
          const mo = String(moNum).padStart(2, '0');
          const d = String(dNum).padStart(2, '0');
          const dateKey = `${yr}-${mo}-${d}`;
          const label = `${d}-${mo}`;
          const fullDateLabel = `Ngày ${dNum}/${moNum}/${yr}`;
          const dayStartMs = curUtcMs - VN_OFFSET_MS;
          const dayEndMs = dayStartMs + 86400000 - 1;

          buckets.push({
            date: dateKey,
            label,
            fullDateLabel,
            startMs: dayStartMs,
            endMs: dayEndMs,
            masteryValues: [],
            riskValues: [],
            totalSubmissions: 0,
            acSubmissions: 0,
            failedSubmissions: 0,
          });

          curUtcMs += 86400000;
        }
      } else {
        let curYear = startVn.getUTCFullYear();
        let curMonth = startVn.getUTCMonth();
        const endYear = endVn.getUTCFullYear();
        const endMonth = endVn.getUTCMonth();

        while (curYear < endYear || (curYear === endYear && curMonth <= endMonth)) {
          const monthNum = curMonth + 1;
          const moStr = String(monthNum).padStart(2, '0');
          const mLabel = `Tháng ${moStr}`;
          const mFullLabel = `Tháng ${moStr}/${curYear}`;
          const dateKey = `${curYear}-${moStr}`;
          const mStartMs = Date.UTC(curYear, curMonth, 1, 0, 0, 0, 0) - VN_OFFSET_MS;
          const mEndMs = Date.UTC(curYear, curMonth + 1, 0, 23, 59, 59, 999) - VN_OFFSET_MS;

          buckets.push({
            date: dateKey,
            label: mLabel,
            fullDateLabel: mFullLabel,
            startMs: mStartMs,
            endMs: mEndMs,
            masteryValues: [],
            riskValues: [],
            totalSubmissions: 0,
            acSubmissions: 0,
            failedSubmissions: 0,
          });

          curMonth++;
          if (curMonth > 11) {
            curMonth = 0;
            curYear++;
          }
        }
      }
    } else {
      const nowVn = toVnDate(Date.now());
      const nowYr = nowVn.getUTCFullYear();
      const nowMo = nowVn.getUTCMonth();
      const nowDay = nowVn.getUTCDate();

      let effectiveDays = days;
      if (!effectiveDays || effectiveDays <= 0) {
        if (submissions.length > 0) {
          const oldestVn = toVnDate(new Date(submissions[0].createdAt).getTime());
          const oldestUtc = Date.UTC(oldestVn.getUTCFullYear(), oldestVn.getUTCMonth(), oldestVn.getUTCDate());
          const nowUtc = Date.UTC(nowYr, nowMo, nowDay);
          const diff = Math.ceil((nowUtc - oldestUtc) / 86400000) + 1;
          effectiveDays = Math.max(7, diff);
        } else {
          effectiveDays = 30;
        }
      }

      const isDaily = effectiveDays <= 14;
      const pointCount = isDaily ? effectiveDays : 7;
      const intervalDays = isDaily ? 1 : Math.round(effectiveDays / 6);

      for (let i = pointCount - 1; i >= 0; i--) {
        const dayStartMs = Date.UTC(nowYr, nowMo, nowDay - i * intervalDays, 0, 0, 0, 0) - VN_OFFSET_MS;
        const dayEndMs = dayStartMs + intervalDays * 86400000 - 1;
        const vnD = toVnDate(dayStartMs);
        const yr = vnD.getUTCFullYear();
        const moNum = vnD.getUTCMonth() + 1;
        const dNum = vnD.getUTCDate();
        const mo = String(moNum).padStart(2, '0');
        const d = String(dNum).padStart(2, '0');
        const dateKey = `${yr}-${mo}-${d}`;
        const label = `${d}-${mo}`;
        const fullDateLabel = `Ngày ${dNum}/${moNum}/${yr}`;

        buckets.push({
          date: dateKey,
          label,
          fullDateLabel,
          startMs: dayStartMs,
          endMs: dayEndMs,
          masteryValues: [],
          riskValues: [],
          totalSubmissions: 0,
          acSubmissions: 0,
          failedSubmissions: 0,
        });
      }
    }

    const findMatchingBucket = (targetMs: number): ProgressionBucket | undefined => {
      let matchedIdx = -1;
      for (let i = 0; i < buckets.length; i++) {
        if (targetMs >= buckets[i].startMs && targetMs <= buckets[i].endMs) {
          matchedIdx = i;
          break;
        }
      }
      if (matchedIdx === -1 && buckets.length > 0) {
        let minDiff = Infinity;
        buckets.forEach((b, idx) => {
          const midMs = (b.startMs + b.endMs) / 2;
          const diff = Math.abs(targetMs - midMs);
          if (diff < minDiff) {
            minDiff = diff;
            matchedIdx = idx;
          }
        });
      }
      return matchedIdx !== -1 ? buckets[matchedIdx] : undefined;
    };

    filteredSubmissions.forEach((sub) => {
      const subMs = new Date(sub.createdAt).getTime();
      const bucket = findMatchingBucket(subMs);
      if (bucket) {
        bucket.totalSubmissions++;
        const isAc = isSubmissionAc({
          verdict: sub.result?.verdict || sub.status,
          score: sub.result?.score,
          success: sub.result?.success,
        });
        if (isAc) {
          bucket.acSubmissions++;
        } else {
          bucket.failedSubmissions++;
        }
      }
    });

    filteredSnapshots.forEach((snap) => {
      const snapMs = new Date(snap.createdAt).getTime();
      const bucket = findMatchingBucket(snapMs);
      if (bucket) {
        bucket.masteryValues.push(snap.masteryScore);
        bucket.riskValues.push(snap.riskScore);
      }
    });

    const progressionTimeline = buckets.map((b) => {
      const avgM = b.masteryValues.length > 0
        ? Number((b.masteryValues.reduce((a, c) => a + c, 0) / b.masteryValues.length).toFixed(1))
        : null;
      const avgR = b.riskValues.length > 0
        ? Math.round(b.riskValues.reduce((a, c) => a + c, 0) / b.riskValues.length)
        : null;

      return {
        date: b.date,
        label: b.label,
        fullDateLabel: b.fullDateLabel,
        averageMastery: avgM,
        averageRisk: avgR,
        totalSubmissions: b.totalSubmissions,
        acSubmissions: b.acSubmissions,
        failedSubmissions: b.failedSubmissions,
      };
    });

    let masteredCount = 0;
    let moderateRiskCount = 0;
    let moderateHighRiskCount = 0;
    let highRiskCount = 0;
    let insufficientDataCount = 0;

    studentSkillLatest.forEach((val) => {
      if (val.count < 3) {
        insufficientDataCount++;
      } else if (val.risk >= 70 || val.mastery < 20) {
        highRiskCount++;
      } else if (val.risk > 50 || val.mastery < 30) {
        moderateHighRiskCount++;
      } else if (val.risk > 30) {
        moderateRiskCount++;
      } else {
        masteredCount++;
      }
    });

    const levelDistribution = [
      { key: 'MASTERED', label: 'Thành thạo (R ≤ 30%)', count: masteredCount, color: '#10b981' },
      { key: 'MODERATE_RISK', label: 'Rủi ro vừa (30% - 50%)', count: moderateRiskCount, color: '#f59e0b' },
      { key: 'MODERATE_HIGH_RISK', label: 'Rủi ro TB-Cao (>50% hoặc M<30%)', count: moderateHighRiskCount, color: '#f97316' },
      { key: 'HIGH_RISK', label: 'Rủi ro cao (≥70% hoặc M<20%)', count: highRiskCount, color: '#ef4444' },
      { key: 'INSUFFICIENT_DATA', label: 'Chưa đủ dữ liệu (< 3 bài)', count: insufficientDataCount, color: '#94a3b8' },
    ];

    let classHighRiskCount = 0;
    let classMediumRiskCount = 0;
    let classLowRiskCount = 0;

    group.members.forEach((m) => {
      const studentSkills = Array.from(studentSkillLatest.values()).filter((item) => item.studentId === m.student.id);
      if (studentSkills.length > 0) {
        const avgR = studentSkills.reduce((a, b) => a + b.risk, 0) / studentSkills.length;
        if (avgR >= 70) {
          classHighRiskCount++;
        } else if (avgR >= 50) {
          classMediumRiskCount++;
        } else {
          classLowRiskCount++;
        }
      } else {
        classLowRiskCount++;
      }
    });

    const heatmapSkills = skillsList.map((s) => s.skillTag);
    const heatmapRows = group.members.map((m) => {
      const cells = heatmapSkills.map((tag) => {
        const val = studentSkillLatest.get(`${m.student.id}___${tag}`);
        if (!val) {
          return { skillTag: tag, mastery: 0, risk: 0, count: 0, status: 'UNATTEMPTED' };
        }
        let status = 'MASTERED';
        if (val.count < 3) status = 'INSUFFICIENT_DATA';
        else if (val.risk >= 70 || val.mastery < 20) status = 'HIGH_RISK';
        else if (val.risk > 50 || val.mastery < 30) status = 'MODERATE_HIGH_RISK';
        else if (val.risk > 30) status = 'MODERATE_RISK';

        return {
          skillTag: tag,
          mastery: val.mastery,
          risk: val.risk,
          count: val.count,
          status,
        };
      });

      return {
        student: m.student,
        cells,
      };
    });

    const recentAlerts = await this.prisma.groupSkillAlert.findMany({
      where: { groupId, status: { in: ['NEW', 'SEEN'] } },
      take: 6,
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { id: true, name: true, sbd: true } },
      },
    });

    const unreadAlertsCount = await this.prisma.groupSkillAlert.count({
      where: { groupId, status: 'NEW' },
    });

    let verdictAcCount = 0;
    let verdictWaCount = 0;
    let verdictCeCount = 0;
    let verdictTleReCount = 0;

    submissions.forEach((sub) => {
      const rawV = String(sub.result?.verdict || sub.status || 'UNKNOWN').toUpperCase();
      const isAc = isSubmissionAc({
        verdict: rawV,
        score: sub.result?.score,
        success: sub.result?.success,
      });
      if (isAc) {
        verdictAcCount++;
      } else if (rawV === 'CE' || rawV === 'COMPILATION_ERROR') {
        verdictCeCount++;
      } else if (rawV === 'WA' || rawV === 'WRONG_ANSWER') {
        verdictWaCount++;
      } else {
        verdictTleReCount++;
      }
    });

    const verdictBreakdown = {
      total: totalSubmissionsCount,
      acCount: verdictAcCount,
      waCount: verdictWaCount,
      ceCount: verdictCeCount,
      tleReCount: verdictTleReCount,
    };

    const memberMap = new Map<string, { id: string; name: string; sbd?: string | null }>();
    group.members.forEach((m) => {
      memberMap.set(m.student.id, m.student);
    });

    const problemStatsMap = new Map<
      string,
      {
        problemId: string;
        title: string;
        skillTag: string;
        totalSubmissions: number;
        acSubmissions: number;
        failedSubmissions: number;
        byStudent: Map<
          string,
          {
            attempts: number;
            failedAttempts: number;
            hasAc: boolean;
            hadFailBeforeAc: boolean;
            consecutiveFailsAtEnd: number;
            lastVerdict: string;
          }
        >;
      }
    >();

    group.problems.forEach((p) => {
      problemStatsMap.set(p.id, {
        problemId: p.id,
        title: p.title,
        skillTag: this.getSkillTag(p),
        totalSubmissions: 0,
        acSubmissions: 0,
        failedSubmissions: 0,
        byStudent: new Map(),
      });
    });

    submissions.forEach((sub) => {
      if (!sub.problemId) return;
      let pStat = problemStatsMap.get(sub.problemId);
      if (!pStat) {
        pStat = {
          problemId: sub.problemId,
          title: sub.problem?.title || 'Bài tập',
          skillTag: sub.problem ? this.getSkillTag(sub.problem) : 'Kỹ năng tổng hợp',
          totalSubmissions: 0,
          acSubmissions: 0,
          failedSubmissions: 0,
          byStudent: new Map(),
        };
        problemStatsMap.set(sub.problemId, pStat);
      }

      const rawV = String(sub.result?.verdict || sub.status || 'UNKNOWN').toUpperCase();
      const isAc = isSubmissionAc({
        verdict: rawV,
        score: sub.result?.score,
        success: sub.result?.success,
      });

      pStat.totalSubmissions++;
      if (isAc) pStat.acSubmissions++;
      else pStat.failedSubmissions++;

      let st = pStat.byStudent.get(sub.studentId);
      if (!st) {
        st = {
          attempts: 0,
          failedAttempts: 0,
          hasAc: false,
          hadFailBeforeAc: false,
          consecutiveFailsAtEnd: 0,
          lastVerdict: rawV,
        };
        pStat.byStudent.set(sub.studentId, st);
      }

      st.attempts++;
      st.lastVerdict = isAc ? 'AC' : rawV;
      if (isAc) {
        if (st.failedAttempts > 0) {
          st.hadFailBeforeAc = true;
        }
        st.hasAc = true;
        st.consecutiveFailsAtEnd = 0;
      } else {
        st.failedAttempts++;
        st.consecutiveFailsAtEnd++;
      }
    });

    const bottleneckProblems = Array.from(problemStatsMap.values())
      .filter((p) => p.totalSubmissions > 0)
      .map((p) => {
        const studentEntries = Array.from(p.byStudent.entries());
        const attemptedStudentsCount = studentEntries.length;
        const solvedStudentsCount = studentEntries.filter(([, st]) => st.hasAc).length;
        const stuckEntries = studentEntries.filter(([, st]) => !st.hasAc && st.failedAttempts > 0);
        const stuckStudents = stuckEntries
          .map(([studentId, st]) => {
            const stu = memberMap.get(studentId);
            return {
              id: studentId,
              name: stu?.name || 'Học sinh',
              sbd: stu?.sbd || undefined,
              attempts: st.attempts,
              consecutiveFailures: st.consecutiveFailsAtEnd,
              lastVerdict: st.lastVerdict,
            };
          })
          .sort((a, b) => b.consecutiveFailures - a.consecutiveFailures || b.attempts - a.attempts);

        const acRate = p.totalSubmissions > 0 ? Math.round((p.acSubmissions / p.totalSubmissions) * 100) : 0;

        return {
          problemId: p.problemId,
          title: p.title,
          skillTag: p.skillTag,
          totalSubmissions: p.totalSubmissions,
          acSubmissions: p.acSubmissions,
          failedSubmissions: p.failedSubmissions,
          acRate,
          attemptedStudentsCount,
          solvedStudentsCount,
          stuckStudentsCount: stuckStudents.length,
          stuckStudents,
        };
      })
      .sort((a, b) => {
        if (b.stuckStudentsCount !== a.stuckStudentsCount) {
          return b.stuckStudentsCount - a.stuckStudentsCount;
        }
        if (b.failedSubmissions !== a.failedSubmissions) {
          return b.failedSubmissions - a.failedSubmissions;
        }
        return a.acRate - b.acRate;
      });

    const [agentDecisions, learnerIssues] = await Promise.all([
      (this.prisma as any).pedagogicalDecision
        ? (this.prisma as any).pedagogicalDecision.findMany({
            where: { groupId },
            select: {
              id: true,
              studentId: true,
              problemId: true,
              skillTag: true,
              strategyLevel: true,
              level: true,
              outcomeJson: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      (this.prisma as any).learnerIssue
        ? (this.prisma as any).learnerIssue.findMany({
            where: { groupId },
            select: {
              studentId: true,
              skillTag: true,
              issueKey: true,
              status: true,
              strategyLevel: true,
              occurrences: true,
            },
          })
        : Promise.resolve([]),
    ]);

    let resolvedByAiCount = 0;
    let unresolvedCount = 0;
    let needsTeacherCount = 0;

    const aiBySkillMap = new Map<
      string,
      {
        skillTag: string;
        resolvedByAiCount: number;
        unresolvedCount: number;
        needsTeacherCount: number;
        totalCases: number;
      }
    >();

    const escalatedCases: Array<{
      studentId: string;
      studentName: string;
      sbd?: string;
      skillTag: string;
      problemId: string;
      problemTitle: string;
      consecutiveFailures: number;
      riskScore: number;
      masteryScore: number;
      strategyLevel: number;
      lastVerdict: string;
      reason: string;
    }> = [];

    Array.from(problemStatsMap.values()).forEach((p) => {
      p.byStudent.forEach((st, studentId) => {
        if (st.failedAttempts === 0) return;

        let skillBucket = aiBySkillMap.get(p.skillTag);
        if (!skillBucket) {
          skillBucket = {
            skillTag: p.skillTag,
            resolvedByAiCount: 0,
            unresolvedCount: 0,
            needsTeacherCount: 0,
            totalCases: 0,
          };
          aiBySkillMap.set(p.skillTag, skillBucket);
        }

        const skillSnap = studentSkillLatest.get(`${studentId}___${p.skillTag}`);
        const riskScore = skillSnap ? Math.round(skillSnap.risk) : 50;
        const masteryScore = skillSnap ? Math.round(skillSnap.mastery) : 0;

        const latestDec = (agentDecisions || []).find(
          (d: any) => d.studentId === studentId && (d.problemId === p.problemId || d.skillTag === p.skillTag),
        );
        const strategyLevel = Number(latestDec?.strategyLevel ?? latestDec?.level ?? (st.consecutiveFailsAtEnd >= 4 ? 3 : st.consecutiveFailsAtEnd >= 2 ? 2 : 1));

        if (st.hasAc && st.hadFailBeforeAc) {
          resolvedByAiCount++;
          skillBucket.resolvedByAiCount++;
          skillBucket.totalCases++;
        } else if (!st.hasAc) {
          const isEscalated =
            st.consecutiveFailsAtEnd >= 3 ||
            riskScore >= 70 ||
            strategyLevel >= 3;

          if (isEscalated) {
            needsTeacherCount++;
            skillBucket.needsTeacherCount++;
            skillBucket.totalCases++;
            const stu = memberMap.get(studentId);
            escalatedCases.push({
              studentId,
              studentName: stu?.name || 'Học sinh',
              sbd: stu?.sbd || undefined,
              skillTag: p.skillTag,
              problemId: p.problemId,
              problemTitle: p.title,
              consecutiveFailures: st.consecutiveFailsAtEnd,
              riskScore,
              masteryScore,
              strategyLevel,
              lastVerdict: st.lastVerdict,
              reason:
                st.consecutiveFailsAtEnd >= 3
                  ? `Lặp lỗi ${st.consecutiveFailsAtEnd} lần liên tiếp (${st.lastVerdict}) chưa khắc phục được`
                  : riskScore >= 70
                    ? `Điểm rủi ro kỹ năng ở mức báo động (${riskScore}%)`
                    : `AI Agent đã hỗ trợ tới bậc L${strategyLevel} nhưng chưa vượt qua`,
            });
          } else {
            unresolvedCount++;
            skillBucket.unresolvedCount++;
            skillBucket.totalCases++;
          }
        }
      });
    });

    if (resolvedByAiCount === 0 && Array.isArray(agentDecisions)) {
      agentDecisions.forEach((d: any) => {
        try {
          const parsed = d.outcomeJson ? JSON.parse(d.outcomeJson) : null;
          if (parsed?.outcome === 'RESOLVED' || parsed?.outcome === 'IMPROVING') {
            resolvedByAiCount++;
          }
        } catch {}
      });
    }

    escalatedCases.sort((a, b) => b.riskScore - a.riskScore || b.consecutiveFailures - a.consecutiveFailures);

    const bySkill = Array.from(aiBySkillMap.values())
      .filter((s) => s.totalCases > 0)
      .sort((a, b) => b.needsTeacherCount - a.needsTeacherCount || b.totalCases - a.totalCases);

    const totalAiTrackedCases = resolvedByAiCount + unresolvedCount + needsTeacherCount;
    const aiResolutionRate =
      totalAiTrackedCases > 0 ? Math.round((resolvedByAiCount / totalAiTrackedCases) * 100) : 0;

    const aiAgentImpact = {
      totalTrackedCases: totalAiTrackedCases,
      resolvedByAiCount,
      unresolvedCount,
      needsTeacherCount,
      aiResolutionRate,
      totalAgentInterventions: Array.isArray(agentDecisions) ? agentDecisions.length : 0,
      escalatedCases: escalatedCases.slice(0, 100),
      bySkill,
    };

    const radarData = skillsList
      .filter((s) => s.totalSubmissions > 0)
      .sort((a, b) => {
        if (b.totalSubmissions !== a.totalSubmissions) {
          return b.totalSubmissions - a.totalSubmissions;
        }
        return b.averageMastery - a.averageMastery;
      })
      .slice(0, 8)
      .map((s) => ({
        label: s.skillTag,
        mastery: s.averageMastery,
        risk: s.averageRisk,
        subCount: s.totalSubmissions,
        highRiskCount: s.highRiskStudents,
      }));

    return {
      kpis: {
        totalStudents: group.members.length,
        classAverageMastery,
        classAverageRisk,
        highRiskCount: classHighRiskCount,
        mediumRiskCount: classMediumRiskCount,
        lowRiskCount: classLowRiskCount,
        atRiskStudentCount,
        totalMembersCount: group.members.length,
        acRate: classAcRate,
        classAcRate,
        totalSubmissions: totalSubmissionsCount,
        totalSubmissionsCount,
        acSubmissionsCount,
        totalDurationSeconds,
        strongestSkill: strongestSkill
          ? { skill: strongestSkill.skillTag, score: strongestSkill.averageMastery, ...strongestSkill }
          : null,
        weakestSkill: weakestSkill
          ? { skill: weakestSkill.skillTag, score: weakestSkill.averageRisk, ...weakestSkill }
          : null,
        unreadAlertsCount,
      },
      radarData,
      dailyTrend: progressionTimeline,
      skills: skillsList,
      topMasteredSkills,
      topRiskSkills,
      progressionTimeline,
      levelDistribution,
      heatmap: {
        skills: heatmapSkills,
        rows: heatmapRows,
      },
      verdictBreakdown,
      bottleneckProblems,
      aiAgentImpact,
      recentAlerts,
      unreadAlertsCount,
    };
  }

  async getHeatmap(groupId: string) {
    const overview = await this.getClassOverview(groupId);
    return overview.heatmap;
  }

  async getStudentList(groupId: string, query: { search?: string; status?: string; sortBy?: string; sortOrder?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(50, query.limit || 10));

    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          include: {
            student: { select: { id: true, name: true, sbd: true } },
          },
        },
        problems: { select: { id: true } },
      },
    });

    if (!group) throw new NotFoundException('Nhóm không tồn tại.');
    const totalGroupProblems = group.problems.length;

    const snapshots = await this.prisma.groupSkillScoreSnapshot.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
    });

    const submissions = await this.prisma.contestSubmission.findMany({
      where: { problem: { groupId } },
      include: {
        result: true,
        problem: { select: { id: true, title: true, category: true, subtopic: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const unresolvedAlertStudents = new Set(
      (
        await this.prisma.groupSkillAlert.findMany({
          where: { groupId, status: 'NEW' },
          select: { studentId: true },
        })
      ).map((a) => a.studentId)
    );

    const rows = group.members.map((m) => {
      const studentSubmissions = submissions.filter((s) => s.studentId === m.student.id);
      const studentSnapshots = snapshots.filter((s) => s.studentId === m.student.id);

      const solvedProblemIds = new Set<string>();
      studentSubmissions.forEach((s) => {
        if (isSubmissionAc({ verdict: s.result?.verdict || s.status, score: s.result?.score, success: s.result?.success })) {
          solvedProblemIds.add(s.problemId);
        }
      });
      const progressPercent = totalGroupProblems > 0
        ? Math.round((solvedProblemIds.size / totalGroupProblems) * 100)
        : 0;

      const latestSub = studentSubmissions[0] || null;
      const latestScore = latestSub ? (latestSub.result?.score ?? (isSubmissionAc({ verdict: latestSub.result?.verdict, score: latestSub.result?.score, success: latestSub.result?.success }) ? 100 : 0)) : null;

      const skillMap = new Map<string, { mastery: number; risk: number; consecutiveFailures: number; count: number }>();
      studentSnapshots.forEach((snap) => {
        if (!skillMap.has(snap.skillTag)) {
          let consecutiveFailures = 0;
          try {
            const comps = snap.componentsJson ? JSON.parse(snap.componentsJson) : {};
            consecutiveFailures = comps.consecutiveFailures || 0;
          } catch (e) {}
          skillMap.set(snap.skillTag, {
            mastery: snap.masteryScore,
            risk: snap.riskScore,
            consecutiveFailures,
            count: 1,
          });
        }
      });

      const skillItems = Array.from(skillMap.entries()).map(([tag, val]) => ({
        skillTag: tag,
        ...val,
      }));

      const sortedByRisk = [...skillItems].sort((a, b) => b.risk - a.risk);
      const focusSkill = sortedByRisk.length > 0 ? sortedByRisk[0] : null;

      const sortedByMastery = [...skillItems].sort((a, b) => b.mastery - a.mastery);
      const strongestSkill = sortedByMastery.length > 0 ? sortedByMastery[0] : null;

      let status: 'HIGH_RISK' | 'MODERATE_HIGH_RISK' | 'MODERATE_RISK' | 'STABLE' | 'INSUFFICIENT_DATA' = 'STABLE';
      if (skillItems.length === 0) {
        status = 'INSUFFICIENT_DATA';
      } else if (skillItems.some((s) => s.risk >= 70 || s.mastery < 20)) {
        status = 'HIGH_RISK';
      } else if (skillItems.some((s) => s.risk > 50 || s.mastery < 30)) {
        status = 'MODERATE_HIGH_RISK';
      } else if (skillItems.some((s) => s.risk > 30)) {
        status = 'MODERATE_RISK';
      }

      let interventionStatus: 'INTERVENTION_NEEDED' | 'MONITORING' | 'NORMAL' = 'NORMAL';
      if (status === 'HIGH_RISK') {
        interventionStatus = 'INTERVENTION_NEEDED';
      } else if (status === 'MODERATE_HIGH_RISK' || status === 'MODERATE_RISK') {
        interventionStatus = 'MONITORING';
      }

      const hasAlert = unresolvedAlertStudents.has(m.student.id);

      return {
        student: m.student,
        progressPct: progressPercent,
        progressPercent,
        attemptedCount: studentSubmissions.length,
        solvedCount: solvedProblemIds.size,
        totalProblems: totalGroupProblems,
        totalGroupProblems,
        latestScore,
        latestVerdict: latestSub?.result?.verdict || latestSub?.status || null,
        latestDate: latestSub?.createdAt || null,
        latestSubmission: latestSub
          ? {
              id: latestSub.id,
              score: latestScore,
              verdict: latestSub.result?.verdict || latestSub.status,
              problemTitle: latestSub.problem?.title,
              createdAt: latestSub.createdAt,
            }
          : null,
        focusSkill: focusSkill
          ? {
              name: focusSkill.skillTag,
              skillTag: focusSkill.skillTag,
              consecutiveFailures: focusSkill.consecutiveFailures,
              mastery: focusSkill.mastery,
              risk: focusSkill.risk,
            }
          : null,
        strongestSkill,
        masteryScore: focusSkill?.mastery ?? 0,
        riskScore: focusSkill?.risk ?? 0,
        interventionStatus,
        status,
        hasAlert,
      };
    });

    let filtered = rows.filter((r) => r.attemptedCount > 0 || r.focusSkill !== null);

    if (query.search && query.search.trim()) {
      const q = query.search.toLowerCase().trim();
      filtered = filtered.filter(
        (r) =>
          r.student.name.toLowerCase().includes(q) ||
          (r.student.sbd && r.student.sbd.toLowerCase().includes(q))
      );
    }

    if (query.status && query.status !== 'ALL') {
      if (query.status === 'HIGH_RISK') {
        filtered = filtered.filter((r) => r.status === 'HIGH_RISK' || r.interventionStatus === 'INTERVENTION_NEEDED');
      } else if (query.status === 'NEEDS_TEACHER') {
        filtered = filtered.filter(
          (r) =>
            r.status === 'HIGH_RISK' ||
            r.interventionStatus === 'INTERVENTION_NEEDED' ||
            (r.focusSkill?.consecutiveFailures ?? 0) >= 3,
        );
      } else if (query.status === 'MEDIUM_RISK' || query.status === 'MODERATE_RISK') {
        filtered = filtered.filter((r) => r.status === 'MODERATE_HIGH_RISK' || r.status === 'MODERATE_RISK' || r.interventionStatus === 'MONITORING');
      } else if (query.status === 'NORMAL') {
        filtered = filtered.filter((r) => r.interventionStatus === 'NORMAL');
      } else {
        filtered = filtered.filter((r) => r.status === query.status);
      }
    }

    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
    if (query.sortBy === 'name') {
      filtered.sort((a, b) => {
        const cmp = a.student.name.localeCompare(b.student.name, 'vi', { sensitivity: 'base' });
        return sortOrder === 'asc' ? cmp : -cmp;
      });
    } else if (query.sortBy === 'risk') {
      filtered.sort((a, b) => {
        return sortOrder === 'asc' ? (a.riskScore || 0) - (b.riskScore || 0) : (b.riskScore || 0) - (a.riskScore || 0);
      });
    } else if (query.sortBy === 'mastery') {
      filtered.sort((a, b) => {
        return sortOrder === 'asc' ? (a.masteryScore || 0) - (b.masteryScore || 0) : (b.masteryScore || 0) - (a.masteryScore || 0);
      });
    } else if (query.sortBy === 'progress') {
      filtered.sort((a, b) => {
        return sortOrder === 'asc' ? (a.progressPercent || 0) - (b.progressPercent || 0) : (b.progressPercent || 0) - (a.progressPercent || 0);
      });
    } else {
      filtered.sort((a, b) => {
        const rank = { HIGH_RISK: 4, MODERATE_HIGH_RISK: 3, MODERATE_RISK: 2, INSUFFICIENT_DATA: 1, STABLE: 0 };
        if (rank[b.status] !== rank[a.status]) {
          return rank[b.status] - rank[a.status];
        }
        return (b.riskScore || 0) - (a.riskScore || 0);
      });
    }

    const total = filtered.length;
    const paginated = filtered.slice((page - 1) * limit, page * limit);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      students: paginated,
    };
  }

  async getStudentOverview(
    groupId: string,
    studentId: string,
    days: number = 14,
    teacherId?: string,
    teacherRole?: string,
  ) {
    const group = await this.prisma.group.findUnique({ where: { id: groupId } });
    const effectiveTeacherId = teacherId || group?.createdById || studentId;
    const effectiveRole = teacherRole === 'ADMIN' ? 'ADMIN' : 'TEACHER';

    const studentStats = await this.groupsService.getStudentGroupStats(
      groupId,
      studentId,
      effectiveTeacherId,
      effectiveRole,
    );
    const skillsData = await this.groupsService.getStudentGroupSkills(
      groupId,
      studentId,
      effectiveTeacherId,
      effectiveRole,
    );

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        problem: { groupId },
      },
      include: {
        result: true,
        problem: { select: { id: true, title: true, category: true, subtopic: true, points: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const solvedProblemIds = new Set<string>();
    let acCount = 0;
    let totalDurationSeconds = 0;

    submissions.forEach((s) => {
      totalDurationSeconds += Math.max(0, s.durationSeconds || 0);
      if (isSubmissionAc({ verdict: s.result?.verdict || s.status, score: s.result?.score, success: s.result?.success })) {
        solvedProblemIds.add(s.problemId);
        acCount++;
      }
    });

    const totalSubmissions = submissions.length;
    const acRate = totalSubmissions > 0 ? Number(((acCount / totalSubmissions) * 100).toFixed(1)) : 0;
    const averageMastery = skillsData?.summary?.averageMastery || 0;
    const averageRisk = skillsData?.summary?.averageRisk || 0;

    const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
    const toVnDate = (ms: number) => new Date(ms + VN_OFFSET_MS);
    const toVnDateKey = (ms: number) => {
      const vn = toVnDate(ms);
      const y = vn.getUTCFullYear();
      const m = String(vn.getUTCMonth() + 1).padStart(2, '0');
      const d = String(vn.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };

    const nowVn = toVnDate(Date.now());
    const endUtc = Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate());

    let effectiveDays = days;
    if (!effectiveDays || effectiveDays <= 0) {
      if (submissions.length > 0) {
        const oldestVn = toVnDate(new Date(submissions[0].createdAt).getTime());
        const oldestUtc = Date.UTC(oldestVn.getUTCFullYear(), oldestVn.getUTCMonth(), oldestVn.getUTCDate());
        const diffDays = Math.ceil((endUtc - oldestUtc) / (24 * 60 * 60 * 1000)) + 1;
        effectiveDays = Math.max(7, Math.min(365, diffDays));
      } else {
        effectiveDays = 14;
      }
    }

    const startUtc = endUtc - (effectiveDays - 1) * 86400000;

    const dailyMap = new Map<string, { date: string; total: number; acCount: number; failedCount: number }>();
    for (let i = 0; i < effectiveDays; i++) {
      const curDate = new Date(startUtc + i * 86400000);
      const key = `${curDate.getUTCFullYear()}-${String(curDate.getUTCMonth() + 1).padStart(2, '0')}-${String(curDate.getUTCDate()).padStart(2, '0')}`;
      dailyMap.set(key, { date: key, total: 0, acCount: 0, failedCount: 0 });
    }

    submissions.forEach((s) => {
      const key = toVnDateKey(new Date(s.createdAt).getTime());
      if (dailyMap.has(key)) {
        const item = dailyMap.get(key)!;
        item.total++;
        if (isSubmissionAc({ verdict: s.result?.verdict || s.status, score: s.result?.score, success: s.result?.success })) {
          item.acCount++;
        } else {
          item.failedCount++;
        }
      }
    });

    const timeline = Array.from(dailyMap.values());

    const verdictCounts: Record<string, number> = {};
    submissions.forEach((s) => {
      const v = (s.result?.verdict || s.status || 'OTHER').toUpperCase();
      verdictCounts[v] = (verdictCounts[v] || 0) + 1;
    });
    const verdictDistribution = Object.entries(verdictCounts).map(([verdict, count]) => ({
      name: verdict,
      value: count,
      percent: Number(((count / (totalSubmissions || 1)) * 100).toFixed(1)),
    }));

    const langCounts: Record<string, number> = {};
    submissions.forEach((s) => {
      const l = (s.language || 'cpp').toUpperCase();
      langCounts[l] = (langCounts[l] || 0) + 1;
    });
    const languageDistribution = Object.entries(langCounts).map(([lang, count]) => ({
      name: lang,
      value: count,
      percent: Number(((count / (totalSubmissions || 1)) * 100).toFixed(1)),
    }));

    const topicCounts: Record<string, number> = {};
    submissions.forEach((s) => {
      const t = this.getSkillTag(s.problem);
      topicCounts[t] = (topicCounts[t] || 0) + 1;
    });
    const topicDistribution = Object.entries(topicCounts).map(([topic, count]) => ({
      name: topic,
      value: count,
      percent: Number(((count / (totalSubmissions || 1)) * 100).toFixed(1)),
    }));

    return {
      kpis: {
        solvedProblems: solvedProblemIds.size,
        totalSubmissions,
        acSubmissions: acCount,
        acRate,
        totalDurationSeconds,
        averageMastery,
        averageRisk,
      },
      timeline,
      donuts: {
        verdictDistribution,
        languageDistribution,
        topicDistribution,
      },
    };
  }

  async getStudentSkills(
    groupId: string,
    studentId: string,
    teacherId?: string,
    teacherRole?: string,
  ) {
    const group = await this.prisma.group.findUnique({ where: { id: groupId } });
    const effectiveTeacherId = teacherId || group?.createdById || studentId;
    const effectiveRole = teacherRole === 'ADMIN' ? 'ADMIN' : 'TEACHER';

    return this.groupsService.getStudentGroupSkills(
      groupId,
      studentId,
      effectiveTeacherId,
      effectiveRole,
    );
  }

  async getStudentSubmissions(
    groupId: string,
    studentId: string,
    query: { page?: number; limit?: number; search?: string; verdict?: string; skillTag?: string },
  ) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(50, query.limit || 10));

    const where: any = {
      studentId,
      problem: { groupId },
    };

    if (query.verdict && query.verdict !== 'ALL') {
      const v = query.verdict.toUpperCase();
      if (v === 'CE' || v === 'COMPILATION_ERROR') {
        where.result = { verdict: { in: ['CE', 'COMPILATION_ERROR', 'COMPILE_ERROR'] } };
      } else if (v === 'AC' || v === 'ACCEPTED') {
        where.result = { verdict: { in: ['AC', 'ACCEPTED', 'PASSED'] } };
      } else if (v === 'WA' || v === 'WRONG_ANSWER') {
        where.result = { verdict: { in: ['WA', 'WRONG_ANSWER', 'WRONG ANSWER'] } };
      } else if (v === 'TLE' || v === 'TIME_LIMIT_EXCEEDED') {
        where.result = { verdict: { in: ['TLE', 'TIME_LIMIT_EXCEEDED', 'TIME LIMIT EXCEEDED'] } };
      } else if (v === 'RTE' || v === 'RUNTIME_ERROR') {
        where.result = { verdict: { in: ['RTE', 'RUNTIME_ERROR', 'RUNTIME ERROR'] } };
      } else if (v === 'MLE' || v === 'MEMORY_LIMIT_EXCEEDED') {
        where.result = { verdict: { in: ['MLE', 'MEMORY_LIMIT_EXCEEDED', 'MEMORY LIMIT EXCEEDED'] } };
      } else {
        where.result = { verdict: query.verdict };
      }
    }

    if (query.search && query.search.trim()) {
      where.problem = {
        ...where.problem,
        title: { contains: query.search.trim() },
      };
    }

    const [total, submissions] = await Promise.all([
      this.prisma.contestSubmission.count({ where }),
      this.prisma.contestSubmission.findMany({
        where,
        include: {
          result: true,
          problem: { select: { id: true, title: true, category: true, subtopic: true, points: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const submissionIds = submissions.map((s) => s.id);
    const snapshots = await this.prisma.groupSkillScoreSnapshot.findMany({
      where: { submissionId: { in: submissionIds } },
    });

    const snapshotMap = new Map(snapshots.map((s) => [s.submissionId, s]));

    const enriched = submissions.map((s) => {
      const snap = snapshotMap.get(s.id);
      return {
        id: s.id,
        problemId: s.problemId,
        problemTitle: s.problem?.title,
        skillTag: this.getSkillTag(s.problem),
        score: s.result?.score ?? (isSubmissionAc({ verdict: s.result?.verdict, score: s.result?.score, success: s.result?.success }) ? 100 : 0),
        verdict: s.result?.verdict || s.status,
        language: s.language,
        runtimeMs: s.result?.runtimeMs || 0,
        durationSeconds: s.durationSeconds || 0,
        createdAt: s.createdAt,
        masteryScore: snap?.masteryScore ?? null,
        riskScore: snap?.riskScore ?? null,
      };
    });

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      submissions: enriched,
    };
  }

  async getSubmissionDetail(groupId: string, submissionId: string) {
    const submission = await this.prisma.contestSubmission.findUnique({
      where: { id: submissionId },
      include: {
        problem: {
          select: { id: true, title: true, category: true, subtopic: true, points: true, groupId: true },
        },
        student: {
          select: { id: true, name: true, sbd: true },
        },
        result: true,
      },
    });

    if (!submission || submission.problem?.groupId !== groupId) {
      throw new NotFoundException('Bài nộp không tồn tại trong nhóm này.');
    }

    const snapshot = await this.prisma.groupSkillScoreSnapshot.findFirst({
      where: { submissionId },
    });

    let aiComment: string | null = null;
    let cleanLogs = submission.result?.detailedLogs || '';

    if (cleanLogs) {
      if (cleanLogs.includes('=== AI_REVIEW ===') || cleanLogs.includes('=== AI_FEEDBACK ===')) {
        try {
          const marker = cleanLogs.includes('=== AI_REVIEW ===') ? '=== AI_REVIEW ===' : '=== AI_FEEDBACK ===';
          const parts = cleanLogs.split(marker);
          cleanLogs = parts[0]?.trim() || '';
          let commentPart = parts[1] || '';
          if (commentPart.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
            commentPart = commentPart.split('=== GROUP_SKILL_SNAPSHOT ===')[0];
          }
          aiComment = commentPart.trim() || null;
        } catch (e) {}
      }

      if (cleanLogs.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
        cleanLogs = cleanLogs.split('=== GROUP_SKILL_SNAPSHOT ===')[0].trim();
      }
    }

    if (!aiComment && submission.problemId) {
      try {
        const problemAi = await this.prisma.groupProblemAiAnalysis.findUnique({
          where: {
            groupId_problemId: { groupId, problemId: submission.problemId },
          },
        });
        if (problemAi?.analysisJson) {
          const parsed = JSON.parse(problemAi.analysisJson);
          aiComment = parsed.overview || parsed.summary || parsed.feedback || null;
        }
      } catch (e) {}
    }

    return {
      submission: {
        id: submission.id,
        student: submission.student,
        problem: submission.problem,
        skillTag: this.getSkillTag(submission.problem),
        code: submission.code,
        language: submission.language,
        verdict: submission.result?.verdict || submission.status,
        score: submission.result?.score ?? 0,
        runtimeMs: submission.result?.runtimeMs || 0,
        durationSeconds: submission.durationSeconds || 0,
        passedCases: submission.result?.passedCases || 0,
        totalCases: submission.result?.totalCases || 0,
        detailedLogs: cleanLogs || null,
        createdAt: submission.createdAt,
      },
      snapshot: snapshot
        ? {
            masteryScore: snapshot.masteryScore,
            riskScore: snapshot.riskScore,
            components: snapshot.componentsJson ? JSON.parse(snapshot.componentsJson) : null,
          }
        : null,
      aiComment,
    };
  }

  async getAlerts(groupId: string, query: { status?: string; studentId?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 50));

    const where: any = { groupId };
    if (query.status && query.status !== 'ALL') {
      if (query.status === 'UNREAD') {
        where.status = 'NEW';
      } else {
        where.status = query.status;
      }
    }
    if (query.studentId) where.studentId = query.studentId;

    const [total, unreadCount, alerts] = await Promise.all([
      this.prisma.groupSkillAlert.count({ where }),
      this.prisma.groupSkillAlert.count({ where: { groupId, status: 'NEW' } }),
      this.prisma.groupSkillAlert.findMany({
        where,
        include: {
          student: { select: { id: true, name: true, sbd: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const problemIds = Array.from(new Set(alerts.map((a) => a.problemId)));
    const problems = await this.prisma.contestProblem.findMany({
      where: { id: { in: problemIds } },
      select: { id: true, title: true },
    });
    const problemMap = new Map(problems.map((p) => [p.id, p.title]));

    const enrichedAlerts = alerts.map((a) => {
      const message = a.alertLevel === 'HIGH'
        ? `Nguy cơ cao: Điểm rủi ro đạt ${Math.round(a.riskScore)}% ở kỹ năng ${a.skillTag}.`
        : `Cần theo dõi: Kỹ năng ${a.skillTag} có rủi ro ${Math.round(a.riskScore)}%.`;

      return {
        id: a.id,
        groupId: a.groupId,
        studentId: a.studentId,
        student: a.student,
        problemId: a.problemId,
        problemTitle: problemMap.get(a.problemId) || 'Bài tập',
        submissionId: a.submissionId,
        skillTag: a.skillTag,
        alertLevel: a.alertLevel,
        alertType: a.alertLevel === 'HIGH' ? 'HIGH_RISK' : 'MEDIUM_RISK',
        message,
        reasons: a.reasonsJson ? JSON.parse(a.reasonsJson) : [],
        masteryScore: a.masteryScore,
        riskScore: a.riskScore,
        status: a.status,
        teacherNotes: a.teacherNotesJson ? JSON.parse(a.teacherNotesJson) : [],
        createdAt: a.createdAt,
      };
    });

    return {
      total,
      unreadCount,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      alerts: enrichedAlerts,
    };
  }

  async addTeacherAlertNote(
    groupId: string,
    alertId: string,
    teacherId: string,
    teacherName: string,
    text: string,
  ) {
    if (!text || !text.trim()) {
      throw new BadRequestException('Nội dung ghi chú không được để trống.');
    }

    const alert = await this.prisma.groupSkillAlert.findUnique({
      where: { id: alertId },
      include: {
        student: { select: { id: true, name: true } },
      },
    });

    if (!alert || alert.groupId !== groupId) {
      throw new NotFoundException('Cảnh báo không tồn tại.');
    }

    const notes = alert.teacherNotesJson ? JSON.parse(alert.teacherNotesJson) : [];
    const newNote = {
      id: Math.random().toString(36).substring(2, 9),
      teacherId,
      teacherName: teacherName || 'Giảng viên',
      text: text.trim(),
      createdAt: new Date().toISOString(),
    };
    notes.push(newNote);

    await this.prisma.groupSkillAlert.update({
      where: { id: alertId },
      data: {
        teacherNotesJson: JSON.stringify(notes),
        status: 'NOTED',
      },
    });

    await this.prisma.studentNotification.create({
      data: {
        studentId: alert.studentId,
        groupId,
        type: 'TEACHER_ACTIVITY_NOTE',
        refId: alertId,
        title: `Nhận xét từ Giảng viên về kỹ năng: ${alert.skillTag}`,
        body: text.trim(),
        isRead: false,
      },
    });

    return { success: true, note: newNote };
  }

  async updateAlertStatus(groupId: string, alertId: string, status: 'SEEN' | 'RESOLVED') {
    const alert = await this.prisma.groupSkillAlert.findUnique({
      where: { id: alertId },
    });
    if (!alert || alert.groupId !== groupId) {
      throw new NotFoundException('Cảnh báo không tồn tại.');
    }

    const updated = await this.prisma.groupSkillAlert.update({
      where: { id: alertId },
      data: { status },
    });

    return { success: true, alert: updated };
  }
}
