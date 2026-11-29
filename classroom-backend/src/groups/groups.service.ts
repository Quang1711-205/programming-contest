import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { JoinGroupDto } from './dto/join-group.dto';
import { Group, GroupMember } from '@prisma/client';

@Injectable()
export class GroupsService {
  private readonly logger = new Logger(GroupsService.name);

  public static get AI_ALGORITHM_COMPARE_KEYS(): string[] {
    const raw =
      process.env.GEMINI_API_KEYS ||
      process.env.THEORY_GEMINI_API_KEYS ||
      process.env.GEMINI_API_KEY ||
      '';
    return raw
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 10);
  }

  private localRrIndex = 0;
  private readonly userLastCompareTimestampMap = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) { }

  async createGroup(dto: CreateGroupDto, teacherId: string): Promise<Group> {
    let code = '';
    let isUnique = false;
    let attempts = 0;

    while (!isUnique && attempts < 100) {
      code = Math.floor(100000 + Math.random() * 900000).toString();
      const existing = await this.prisma.group.findUnique({
        where: { code },
      });
      if (!existing) {
        isUnique = true;
      }
      attempts++;
    }

    if (!isUnique) {
      throw new BadRequestException('Không thể tạo mã số nhóm độc nhất lúc này. Vui lòng thử lại.');
    }

    const group = await this.prisma.group.create({
      data: {
        name: dto.name,
        code,
        createdById: teacherId,
      },
    });

    this.logger.log(`Teacher ID: ${teacherId} created Group: "${group.name}" with Code: ${group.code}`);
    return group;
  }

  async canManageGroup(groupId: string, userId: string, role?: string, email?: string): Promise<boolean> {
    if (role === 'ADMIN') return true;
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });
    if (!group) return false;
    if (group.createdById === userId) return true;

    const perm = await this.prisma.userGroupPermission.findFirst({
      where: {
        groupId,
        OR: [
          { userId },
          { studentId: userId },
          ...(email ? [{ userEmail: email }] : []),
        ],
      },
    });
    return !!perm;
  }

  async updateGroup(groupId: string, dto: UpdateGroupDto, teacherId: string, role?: string, email?: string): Promise<Group> {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role, email))) {
      throw new ForbiddenException('Bạn không có quyền chỉnh sửa nhóm này.');
    }

    const updated = await this.prisma.group.update({
      where: { id: groupId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
      },
    });

    this.logger.log(`User ID: ${teacherId} (Role: ${role}) updated Group ID: ${groupId} name to "${updated.name}"`);
    return updated;
  }

  async deleteGroup(groupId: string, teacherId: string, role?: string, email?: string): Promise<{ success: boolean; message: string }> {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role, email))) {
      throw new ForbiddenException('Bạn không có quyền xóa nhóm này.');
    }

    await this.prisma.group.delete({
      where: { id: groupId },
    });

    this.logger.log(`User ID: ${teacherId} (Role: ${role}) deleted Group ID: ${groupId} ("${group.name}")`);
    return {
      success: true,
      message: 'Xóa nhóm học tập thành công.',
    };
  }

  async getGroupsByTeacher(teacherId: string, role?: string, email?: string) {
    if (role === 'ADMIN') {
      const groups = await this.prisma.group.findMany({
        include: {
          creator: {
            select: {
              name: true,
              email: true,
            },
          },
          _count: {
            select: {
              members: true,
              problems: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const decisionCounts = await this.prisma.pedagogicalDecision.groupBy({
        by: ['groupId'],
        _count: { _all: true },
      });
      const decisionMap = new Map<string, number>();
      for (const row of decisionCounts) {
        if (row.groupId) {
          decisionMap.set(row.groupId, row._count._all);
        }
      }

      return groups
        .map((g) => ({
          ...g,
          _count: {
            ...g._count,
            decisions: decisionMap.get(g.id) ?? 0,
          },
        }))
        .sort((a, b) => {
          const decDiff = (b._count?.decisions ?? 0) - (a._count?.decisions ?? 0);
          if (decDiff !== 0) return decDiff;
          return (b._count?.members ?? 0) - (a._count?.members ?? 0);
        });
    }

    const permitted = await this.prisma.userGroupPermission.findMany({
      where: {
        OR: [
          { userId: teacherId },
          { studentId: teacherId },
          ...(email ? [{ userEmail: email }] : []),
        ],
      },
      select: { groupId: true },
    });
    const permittedIds = permitted.map(p => p.groupId);

    return this.prisma.group.findMany({
      where: {
        OR: [
          { createdById: teacherId },
          { id: { in: permittedIds } },
        ],
      },
      include: {
        creator: {
          select: {
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            members: true,
            problems: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getGroupsByStudent(studentId: string) {
    return this.prisma.group.findMany({
      where: {
        members: {
          some: { studentId },
        },
      },
      include: {
        creator: {
          select: {
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            problems: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async joinGroup(dto: JoinGroupDto, studentId: string): Promise<GroupMember & { group: Group }> {
    const group = await this.prisma.group.findUnique({
      where: { code: dto.code },
    });

    if (!group) {
      throw new BadRequestException('Mã nhóm không chính xác hoặc nhóm đã bị xóa.');
    }

    const existingMember = await this.prisma.groupMember.findUnique({
      where: {
        groupId_studentId: {
          groupId: group.id,
          studentId,
        },
      },
      include: {
        group: true,
      },
    });

    if (existingMember) {
      return existingMember;
    }

    const member = await this.prisma.groupMember.create({
      data: {
        groupId: group.id,
        studentId,
      },
      include: {
        group: true,
      },
    });

    this.logger.log(`Student ID: ${studentId} joined Group ID: ${group.id}`);
    return member;
  }

  async getGroupMembers(groupId: string, teacherId: string, role?: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    return this.prisma.groupMember.findMany({
      where: { groupId },
      include: {
        student: {
          select: {
            id: true,
            sbd: true,
            name: true,
            email: true,
            class: true,
            school: true,
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });
  }

  async getGroupProblems(groupId: string, userId: string, role: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (role === 'STUDENT') {
      const isMember = await this.prisma.groupMember.findUnique({
        where: {
          groupId_studentId: {
            groupId,
            studentId: userId,
          },
        },
      });
      if (!isMember) {
        throw new ForbiddenException('Bạn phải tham gia nhóm này để xem các bài tập.');
      }
    } else {
      if (!(await this.canManageGroup(groupId, userId, role))) {
        throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
      }
    }

    const problems = await this.prisma.contestProblem.findMany({
      where: { groupId },
      orderBy: { orderIndex: 'asc' },
      include: {
        _count: {
          select: { testCases: true },
        },
      },
    });

    let studentId: string | null = null;
    if (role === 'STUDENT') {
      studentId = userId;
    }

    const solvedProblemIds = new Set<string>();
    const attemptedProblemIds = new Set<string>();

    if (studentId) {
      const solvedSubmissions = await this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          problem: { groupId },
          result: {
            OR: [
              { verdict: { in: ['AC', 'ACCEPTED', 'PASSED', 'ac', 'accepted'] } },
              { score: 100 },
              { success: true },
            ],
          },
        },
        select: { problemId: true },
      });
      solvedSubmissions.forEach(sub => solvedProblemIds.add(sub.problemId));

      const attemptedSubmissions = await this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          problem: { groupId },
        },
        select: { problemId: true },
      });
      attemptedSubmissions.forEach(sub => attemptedProblemIds.add(sub.problemId));
    }

    const uniqueAcScores = await this.prisma.contestSubmission.groupBy({
      by: ['problemId'],
      where: {
        problem: { groupId },
        result: {
          OR: [
            { verdict: { in: ['AC', 'ACCEPTED', 'PASSED', 'ac', 'accepted'] } },
            { score: 100 },
            { success: true },
          ],
        },
      },
      _count: {
        studentId: true,
      },
    });

    const totalSubmissions = await this.prisma.contestSubmission.groupBy({
      by: ['problemId'],
      where: { problem: { groupId } },
      _count: {
        id: true,
      },
    });

    const acCountMap = new Map<string, number>();
    uniqueAcScores.forEach(item => {
      acCountMap.set(item.problemId, item._count.studentId);
    });

    const totalSubMap = new Map<string, number>();
    totalSubmissions.forEach(item => {
      totalSubMap.set(item.problemId, item._count.id);
    });

    const visibleProblems = role === 'STUDENT'
      ? problems.filter(p => !p.isLocked || solvedProblemIds.has(p.id) || attemptedProblemIds.has(p.id))
      : problems;

    return visibleProblems.map(p => {
      const uniqueAcCount = acCountMap.get(p.id) || 0;
      const totalCount = totalSubMap.get(p.id) || 0;
      const acRate = totalCount > 0 ? Math.round((uniqueAcCount / totalCount) * 100) : 0;

      return {
        id: p.id,
        title: p.title,
        category: p.category || 'Chưa phân loại',
        subtopic: p.subtopic,
        description: p.description,
        points: p.points,
        timeLimitMs: p.timeLimitMs,
        memoryLimitMb: p.memoryLimitMb,
        session: p.session || 1,
        isLocked: p.isLocked || false,
        isSolved: studentId ? solvedProblemIds.has(p.id) : false,
        isAttempted: studentId ? attemptedProblemIds.has(p.id) : false,
        acCount: uniqueAcCount,
        acRate: `${acRate}%`,
        totalSubmissions: totalCount,
        testCaseCount: (p as any)._count?.testCases || 0,
      };
    });
  }

  async toggleGroupProblemLock(
    groupId: string,
    problemId: string,
    isLocked: boolean,
    teacherId: string,
    role?: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });
    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }
    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
    });
    if (!problem || problem.groupId !== groupId) {
      throw new NotFoundException('Bài tập không thuộc nhóm này.');
    }

    const updated = await this.prisma.contestProblem.update({
      where: { id: problemId },
      data: { isLocked },
    });

    this.logger.log(`Teacher ID: ${teacherId} set problem ID: ${problemId} isLocked=${isLocked}`);
    return updated;
  }

  async toggleSessionProblemsLock(
    groupId: string,
    session: number | undefined,
    isLocked: boolean,
    teacherId: string,
    role?: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });
    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }
    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    const where: any = { groupId };
    if (session !== undefined && session !== null) {
      where.session = Number(session);
    }

    const result = await this.prisma.contestProblem.updateMany({
      where,
      data: { isLocked },
    });

    this.logger.log(`Teacher ID: ${teacherId} updated ${result.count} problems in Group ID: ${groupId} (session=${session}) to isLocked=${isLocked}`);
    return {
      success: true,
      count: result.count,
      isLocked,
    };
  }

  async getGroupAnalytics(groupId: string, teacherId: string, role?: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    const problems = await this.prisma.contestProblem.findMany({
      where: { groupId },
      select: {
        id: true,
        title: true,
        category: true,
        points: true,
      },
    });
    const problemIds = problems.map(p => p.id);

    const members = await this.prisma.groupMember.findMany({
      where: { groupId },
      include: {
        student: {
          select: {
            id: true,
            sbd: true,
            name: true,
            email: true,
            class: true,
            school: true,
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        problemId: { in: problemIds },
      },
      include: {
        result: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalMembers = members.length;
    const totalProblems = problems.length;
    const totalSubmissions = submissions.length;

    const isSubmissionAc = (s: any) => {
      if (!s.result) return false;
      if (s.result.success === true || s.result.score === 100) return true;
      const v = (s.result.verdict || '').toUpperCase();
      return ['AC', 'ACCEPTED', 'PASSED'].includes(v);
    };

    const studentStats = members.map(m => {
      const studentSubs = submissions.filter(s => s.studentId === m.student.id);
      const solvedSubs = studentSubs.filter(isSubmissionAc);

      const solvedCount = new Set(solvedSubs.map(s => s.problemId)).size;
      const attemptedCount = new Set(studentSubs.map(s => s.problemId)).size;
      const totalSubs = studentSubs.length;

      const acCount = solvedSubs.length;
      const accuracy = totalSubs > 0 ? Math.round((acCount / totalSubs) * 100) : 0;

      const lastSubmittedAt = studentSubs.length > 0 ? studentSubs[0].createdAt : null;

      const totalAcRuntime = solvedSubs.reduce((sum, s) => sum + (s.result?.runtimeMs || 0), 0);
      const avgRuntime = solvedSubs.length > 0 ? Math.round(totalAcRuntime / solvedSubs.length) : 0;

      return {
        student: m.student,
        solvedCount,
        attemptedCount,
        totalSubmissions: totalSubs,
        accuracy,
        lastSubmittedAt,
        avgRuntime,
      };
    });

    const problemStats = problems.map(p => {
      const probSubs = submissions.filter(s => s.problemId === p.id);
      const totalSubs = probSubs.length;
      const acSubs = probSubs.filter(isSubmissionAc);
      const solvedCount = new Set(acSubs.map(s => s.studentId)).size;
      const successRate = totalSubs > 0 ? Math.round((acSubs.length / totalSubs) * 100) : 0;

      return {
        id: p.id,
        title: p.title,
        category: p.category || 'Chưa phân loại',
        points: p.points,
        totalSubmissions: totalSubs,
        solvedCount,
        successRate,
      };
    });

    const studentIds = Array.from(new Set(submissions.map(s => s.studentId)));
    const sessions = await this.prisma.studentProblemSession.findMany({
      where: {
        problemId: { in: problemIds },
        studentId: { in: studentIds },
      },
    });

    const sessionMap = new Map<string, any[]>();
    sessions.forEach(s => {
      const key = `${s.studentId}_${s.problemId}`;
      if (!sessionMap.has(key)) sessionMap.set(key, []);
      sessionMap.get(key)!.push(s);
    });

    const submissionBrief = submissions.map(s => {
      return {
        id: s.id,
        problemId: s.problemId,
        studentId: s.studentId,
        createdAt: s.createdAt,
        verdict: s.result?.verdict || 'PENDING',
        language: s.language,
        runtimeMs: s.result?.runtimeMs || 0,
        code: s.code,
        durationSeconds: s.durationSeconds || 0,
        result: s.result ? {
          success: s.result.success,
          verdict: s.result.verdict,
          score: s.result.score,
          passedCases: s.result.passedCases,
          totalCases: s.result.totalCases,
          runtimeMs: s.result.runtimeMs,
          detailedLogs: s.result.detailedLogs,
        } : null,
      };
    });

    return {
      totalMembers,
      totalProblems,
      totalSubmissions,
      studentStats,
      problemStats,
      submissions: submissionBrief,
    };
  }

  async getGroupMemberHistory(
    groupId: string,
    studentId: string,
    teacherId: string,
    role?: string,
    queryPage?: number,
    queryLimit?: number,
    search?: string,
    verdictFilter?: string,
    startDate?: string,
    endDate?: string,
  ) {
    const page = Math.max(1, Number(queryPage) || 1);
    const limit = Math.max(1, Math.min(100, Number(queryLimit) || 10));

    const dateFilter: any = {};
    if (startDate) {
      dateFilter.gte = new Date(`${startDate}T00:00:00.000Z`);
    }
    if (endDate) {
      dateFilter.lte = new Date(`${endDate}T23:59:59.999Z`);
    }
    const hasDateFilter = Object.keys(dateFilter).length > 0;

    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        sbd: true,
        name: true,
        email: true,
        class: true,
        school: true,
      },
    });

    if (!student) {
      throw new NotFoundException('Học sinh không tồn tại.');
    }

    const problems = await this.prisma.contestProblem.findMany({
      where: { groupId },
      select: {
        id: true,
        title: true,
        category: true,
        subtopic: true,
        points: true,
      },
    });
    const problemIds = problems.map(p => p.id);

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        problemId: { in: problemIds },
        ...(hasDateFilter ? { createdAt: dateFilter } : {}),
      },
      include: {
        problem: {
          select: { id: true, title: true, category: true, points: true },
        },
        result: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const sessions = await this.prisma.studentProblemSession.findMany({
      where: {
        studentId,
        problemId: { in: problemIds },
        ...(hasDateFilter ? { createdAt: dateFilter } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    const sessionMapByProblem = new Map<string, any[]>();
    sessions.forEach(sess => {
      if (!sessionMapByProblem.has(sess.problemId)) {
        sessionMapByProblem.set(sess.problemId, []);
      }
      sessionMapByProblem.get(sess.problemId)!.push(sess);
    });

    const enrichedSubmissions = submissions.map(sub => {
      return {
        id: sub.id,
        problemId: sub.problemId,
        problemTitle: sub.problem.title,
        category: sub.problem.category,
        points: sub.problem.points,
        code: sub.code,
        language: sub.language,
        status: sub.status,
        createdAt: sub.createdAt,
        durationSeconds: sub.durationSeconds || 0,
        result: sub.result ? {
          success: sub.result.success,
          verdict: sub.result.verdict,
          score: sub.result.score,
          passedCases: sub.result.passedCases,
          totalCases: sub.result.totalCases,
          runtimeMs: sub.result.runtimeMs,
          detailedLogs: sub.result.detailedLogs,
        } : null,
      };
    });

    const totalDurationSeconds = enrichedSubmissions.reduce((sum, sub) => sum + (sub.durationSeconds || 0), 0);

    const isAc = (sub: any) => sub.result && (sub.result.success || sub.result.score === 100 || ['AC', 'ACCEPTED', 'PASSED'].includes((sub.result.verdict || '').toUpperCase()));
    const solvedSubmissions = enrichedSubmissions.filter(isAc);
    const solvedProblemIds = new Set(solvedSubmissions.map(s => s.problemId));
    const attemptedProblemIds = new Set(enrichedSubmissions.map(s => s.problemId));

    const totalSubs = enrichedSubmissions.length;
    const acSubsCount = solvedSubmissions.length;
    const accuracy = totalSubs > 0 ? Math.round((acSubsCount / totalSubs) * 1000) / 10 : 0;

    const verdictCounts = { AC: 0, WA: 0, TLE: 0, CE: 0, OTHER: 0 };
    const langCounts: Record<string, number> = {};
    const dateMap = new Map<string, { attempted: number; ac: number }>();

    enrichedSubmissions.forEach(sub => {
      const subStatusStr = String(sub.status || '').toUpperCase();
      const v = (sub.result?.verdict || subStatusStr || 'PENDING').toUpperCase();
      if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || sub.result?.score === 100 || subStatusStr === 'ACCEPTED') {
        verdictCounts.AC++;
      } else if (v.includes('WA') || v.includes('WRONG')) {
        verdictCounts.WA++;
      } else if (v.includes('TLE') || v.includes('TIME')) {
        verdictCounts.TLE++;
      } else if (
        v.includes('CE') ||
        v.includes('COMPILE') ||
        v.includes('COMPILATION') ||
        v.includes('COMPILER') ||
        v.includes('SYNTAX') ||
        v === 'FAILED' ||
        v === 'ERROR'
      ) {
        verdictCounts.CE++;
      } else {
        verdictCounts.OTHER++;
      }

      const lang = (sub.language || 'cpp').toLowerCase();
      langCounts[lang] = (langCounts[lang] || 0) + 1;

      const d = new Date(sub.createdAt);
      const dateKey = d.toISOString().split('T')[0];
      if (!dateMap.has(dateKey)) {
        dateMap.set(dateKey, { attempted: 0, ac: 0 });
      }
      const dayRec = dateMap.get(dateKey)!;
      dayRec.attempted++;
      if (isAc(sub)) {
        dayRec.ac++;
      }
    });

    const dailyRhythm = Array.from(dateMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([dateStr, record]) => {
        const parts = dateStr.split('-');
        return {
          date: dateStr,
          formattedDate: `${parts[2]}-${parts[1]}`,
          attempted: record.attempted,
          ac: record.ac,
        };
      });

    const languageStats = Object.entries(langCounts)
      .map(([language, count]) => ({
        language,
        count,
        percentage: totalSubs > 0 ? Math.round((count / totalSubs) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const STANDARD_TOPIC_NAMES: Record<string, string> = {
      programming_cpp: 'Level 0: Lập trình cơ bản & Cú pháp',
      linear_data_structures: 'Level 1: Cấu trúc dữ liệu tuyến tính',
      array_string_techniques: 'Level 1: Kỹ thuật mảng & Chuỗi',
      divide_conquer_searching: 'Level 2: Chia để trị & Tìm kiếm',
      backtracking_state_search: 'Level 2: Duyệt & Tìm kiếm trạng thái',
      greedy_ternary_search: 'Level 2: Tham lam & Tìm cực trị',
      algorithmic_number_theory: 'Level 2: Số học thuật toán',
      nonlinear_data_structures: 'Level 3: Cấu trúc dữ liệu phi tuyến tính',
      modular_matrix_math: 'Level 3: Đồng dư & Nhân ma trận',
      dynamic_programming: 'Level 3: Quy hoạch động',
      advanced_data_structures: 'Level 3: Cấu trúc dữ liệu nâng cao',
      basic_graph_algorithms: 'Level 4: Giải thuật Đồ thị cơ bản',
      advanced_string_algorithms: 'Level 4: Xử lý chuỗi nâng cao',
      shortest_path_flow: 'Level 5: Đường đi ngắn nhất & Luồng mạng',
      tree_algorithms: 'Level 5: Giải thuật trên cấu trúc Cây',
      computational_geometry: 'Level 5: Hình học tính toán',
    };

    const categoryProblemMap = new Map<string, typeof problems>();
    problems.forEach(p => {
      let cat = (p.category || 'programming_cpp').toLowerCase().trim();
      if (!cat) cat = 'programming_cpp';
      if (!categoryProblemMap.has(cat)) {
        categoryProblemMap.set(cat, []);
      }
      categoryProblemMap.get(cat)!.push(p);
    });

    const topicAnalysis = Array.from(categoryProblemMap.entries()).map(([category, catProblems]) => {
      const catProbIds = new Set(catProblems.map(p => p.id));
      const catSubmissions = enrichedSubmissions.filter(s => catProbIds.has(s.problemId));
      const catSolvedIds = new Set(catSubmissions.filter(isAc).map(s => s.problemId));
      const catAttemptedIds = new Set(catSubmissions.map(s => s.problemId));

      const totalProbs = catProblems.length;
      const solvedProbs = catSolvedIds.size;
      const attemptedProbs = catAttemptedIds.size;
      const totalCatSubs = catSubmissions.length;
      const acCatSubs = catSubmissions.filter(isAc).length;

      const completionRate = totalProbs > 0 ? Math.round((solvedProbs / totalProbs) * 100) : 0;

      let sumBestScores = 0;
      const problemsList = catProblems.map(p => {
        const probSubs = catSubmissions.filter(s => s.problemId === p.id);
        const totalAttempts = probSubs.length;
        const isSolved = probSubs.some(isAc);

        let bestScore = 0;
        let bestVerdict = 'CHƯA_LÀM';
        let latestSubmission: any = null;

        if (probSubs.length > 0) {
          const sorted = [...probSubs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          latestSubmission = sorted[0];

          bestScore = Math.max(...probSubs.map(s => Number(s.result?.score || (isAc(s) ? 100 : 0))));
          bestScore = Math.min(100, Math.max(0, bestScore));

          if (isSolved || bestScore === 100) {
            bestVerdict = 'ACCEPTED';
          } else {
            const topV = (latestSubmission.result?.verdict || latestSubmission.status || '').toUpperCase();
            if (topV.includes('WA') || topV.includes('WRONG')) bestVerdict = 'WRONG_ANSWER';
            else if (topV.includes('TLE') || topV.includes('TIME')) bestVerdict = 'TIME_LIMIT_EXCEEDED';
            else if (topV.includes('CE') || topV.includes('COMPILE') || topV.includes('COMPILATION')) bestVerdict = 'COMPILE_ERROR';
            else bestVerdict = topV || 'ATTEMPTED';
          }
        }

        sumBestScores += bestScore;

        return {
          id: p.id,
          title: p.title,
          category: p.category,
          points: p.points || 1,
          totalAttempts,
          isSolved,
          bestScore,
          bestVerdict,
          lastSubmittedAt: latestSubmission ? latestSubmission.createdAt : null,
          latestSubmission,
        };
      });

      const masteryScore = totalProbs > 0 ? Math.min(100, Math.round(sumBestScores / totalProbs)) : 0;
      const mainTopicName = STANDARD_TOPIC_NAMES[category] || category;

      return {
        category,
        categoryName: mainTopicName,
        topicName: mainTopicName,
        totalProblems: totalProbs,
        solvedProblems: solvedProbs,
        attemptedProblems: attemptedProbs,
        totalSubmissions: totalCatSubs,
        acSubmissions: acCatSubs,
        completionRate,
        masteryScore,
        problems: problemsList,
        submissions: catSubmissions,
      };
    }).sort((a, b) => b.solvedProblems - a.solvedProblems || b.totalSubmissions - a.totalSubmissions || b.completionRate - a.completionRate);

    const difficultyStats = [1, 2, 3, 4, 5].map(level => {
      const diffProbs = problems.filter(p => Math.floor(p.points || 1) === level);
      const diffProbIds = new Set(diffProbs.map(p => p.id));
      const diffSubs = enrichedSubmissions.filter(s => diffProbIds.has(s.problemId));
      const diffSolved = new Set(diffSubs.filter(isAc).map(s => s.problemId)).size;
      const diffAttempted = new Set(diffSubs.map(s => s.problemId)).size;
      const diffAcSubs = diffSubs.filter(isAc).length;

      return {
        level,
        label: `${level} ★`,
        totalProblems: diffProbs.length,
        solvedCount: diffSolved,
        attemptedCount: diffAttempted,
        totalSubmissions: diffSubs.length,
        acSubmissions: diffAcSubs,
        acRate: diffSubs.length > 0 ? Math.round((diffAcSubs / diffSubs.length) * 100) : 0,
      };
    });

    let filteredSubmissions = enrichedSubmissions;
    if (search || verdictFilter) {
      const q = (search || '').toLowerCase().trim();
      const vFilter = (verdictFilter || '').toUpperCase().trim();
      filteredSubmissions = enrichedSubmissions.filter(sub => {
        const matchSearch = !q || sub.problemTitle.toLowerCase().includes(q);

        if (!vFilter) return matchSearch;

        const catVerdict = ((): 'AC' | 'WA' | 'TLE' | 'CE' | 'OTHER' => {
          const subStatusStr = String(sub.status || '').toUpperCase();
          const v = String(sub.result?.verdict || subStatusStr || '').toUpperCase();
          const score = Number(sub.result?.score ?? 0);

          if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || score === 100 || subStatusStr === 'ACCEPTED') {
            return 'AC';
          }
          if (v.includes('WA') || v.includes('WRONG')) {
            return 'WA';
          }
          if (v.includes('TLE') || v.includes('TIME')) {
            return 'TLE';
          }
          if (
            v.includes('CE') ||
            v.includes('COMPILE') ||
            v.includes('COMPILATION') ||
            v.includes('COMPILER') ||
            v.includes('SYNTAX') ||
            v === 'FAILED' ||
            v === 'ERROR'
          ) {
            return 'CE';
          }
          return 'OTHER';
        })();

        let matchVerdict = false;
        if (vFilter === 'AC' || vFilter === 'ACCEPTED') matchVerdict = catVerdict === 'AC';
        else if (vFilter === 'WA' || vFilter === 'WRONG') matchVerdict = catVerdict === 'WA';
        else if (vFilter === 'TLE' || vFilter === 'TIME') matchVerdict = catVerdict === 'TLE';
        else if (vFilter === 'CE' || vFilter === 'COMPILE') matchVerdict = catVerdict === 'CE';
        else if (vFilter === 'OTHER' || vFilter === 'KHAC') matchVerdict = catVerdict === 'OTHER';
        else {
          const v = String(sub.result?.verdict || sub.status || '').toUpperCase();
          matchVerdict = v.includes(vFilter);
        }

        return matchSearch && matchVerdict;
      });
    }

    const totalFiltered = filteredSubmissions.length;
    const totalPages = Math.ceil(totalFiltered / limit) || 1;
    const skip = (page - 1) * limit;
    const paginatedSubmissions = filteredSubmissions.slice(skip, skip + limit);

    return {
      group: { id: group.id, name: group.name, code: group.code },
      student,
      summary: {
        totalProblems: problems.length,
        solvedCount: solvedProblemIds.size,
        attemptedCount: attemptedProblemIds.size,
        totalSubmissions: totalSubs,
        accuracy,
        totalDurationSeconds,
      },
      analytics: {
        dailyRhythm,
        topicAnalysis,
        difficultyStats,
        languageStats,
        verdictCounts,
        allSubmissions: enrichedSubmissions,
      },
      pagination: {
        page,
        limit,
        totalItems: totalFiltered,
        totalPages,
      },
      submissions: paginatedSubmissions,
    };
  }

  async getGroupSubmissions(
    groupId: string,
    userId: string,
    role?: string,
    queryPage?: number,
    queryLimit?: number,
    search?: string,
    verdictFilter?: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });
    if (!group) throw new NotFoundException('Nhóm không tồn tại.');

    if (!(await this.canManageGroup(groupId, userId, role))) {
      const member = await this.prisma.groupMember.findFirst({
        where: { groupId, studentId: userId },
      });
      if (!member) throw new ForbiddenException('Bạn không có quyền xem bài nộp của nhóm này.');
    }

    const problems = await this.prisma.contestProblem.findMany({
      where: { groupId },
      select: { id: true, title: true, category: true, subtopic: true, points: true },
    });
    const problemIds = problems.map(p => p.id);

    const page = Math.max(1, Number(queryPage) || 1);
    const limit = Math.max(1, Math.min(100, Number(queryLimit) || 10));

    const whereClause: any = {
      problemId: { in: problemIds },
    };

    if (role === 'STUDENT') {
      whereClause.studentId = userId;
    }

    if (search && search.trim()) {
      const q = search.trim();
      whereClause.OR = [
        { student: { name: { contains: q } } },
        { student: { sbd: { contains: q } } },
        { problem: { title: { contains: q } } },
      ];
    }

    if (verdictFilter && verdictFilter.trim()) {
      const v = verdictFilter.trim().toUpperCase();
      if (v === 'AC' || v === 'ACCEPTED') {
        whereClause.result = {
          OR: [
            { verdict: { in: ['AC', 'ACCEPTED', 'PASSED'] } },
            { score: 100 }
          ]
        };
      } else if (v === 'WA' || v === 'WRONG') {
        whereClause.result = {
          OR: [
            { verdict: { in: ['WA', 'WRONG_ANSWER', 'WRONG ANSWER'] } },
            { verdict: { contains: 'WRONG' } }
          ]
        };
      } else if (v === 'TLE' || v === 'TIME') {
        whereClause.result = {
          OR: [
            { verdict: { in: ['TLE', 'TIME_LIMIT_EXCEEDED', 'TIME LIMIT EXCEEDED'] } },
            { verdict: { contains: 'TIME' } }
          ]
        };
      } else if (v === 'CE' || v === 'COMPILE') {
        whereClause.result = {
          OR: [
            { verdict: { in: ['CE', 'COMPILE_ERROR', 'COMPILATION_ERROR', 'COMPILATION ERROR'] } },
            { verdict: { contains: 'COMPILE' } },
            { verdict: { contains: 'COMPILATION' } }
          ]
        };
      } else {
        whereClause.result = {
          verdict: { contains: v }
        };
      }
    }

    const totalItems = await this.prisma.contestSubmission.count({
      where: whereClause,
    });

    const totalPages = Math.ceil(totalItems / limit) || 1;
    const skip = (page - 1) * limit;

    const submissions = await this.prisma.contestSubmission.findMany({
      where: whereClause,
      include: {
        student: {
          select: { id: true, name: true, sbd: true, email: true, class: true }
        },
        problem: {
          select: { id: true, title: true, category: true, subtopic: true, points: true }
        },
        result: true,
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    });

    const studentIds = Array.from(new Set(submissions.map(s => s.studentId)));
    const sessions = await this.prisma.studentProblemSession.findMany({
      where: {
        problemId: { in: problemIds },
        studentId: { in: studentIds }
      }
    });

    const sessionMap = new Map<string, any[]>();
    sessions.forEach(s => {
      const key = `${s.studentId}_${s.problemId}`;
      if (!sessionMap.has(key)) sessionMap.set(key, []);
      sessionMap.get(key)!.push(s);
    });

    const enrichedSubmissions = submissions.map(sub => {
      return {
        id: sub.id,
        studentId: sub.studentId,
        studentName: sub.student?.name || 'Học sinh',
        studentSbd: sub.student?.sbd || '',
        studentClass: sub.student?.class || '',
        problemId: sub.problemId,
        problemTitle: sub.problem?.title || 'Bài tập',
        category: sub.problem?.category,
        subtopic: sub.problem?.subtopic,
        code: sub.code,
        language: sub.language,
        status: sub.status,
        createdAt: sub.createdAt,
        durationSeconds: sub.durationSeconds || 0,
        result: sub.result ? {
          success: sub.result.success,
          verdict: sub.result.verdict,
          score: sub.result.score,
          passedCases: sub.result.passedCases,
          totalCases: sub.result.totalCases,
          runtimeMs: sub.result.runtimeMs,
          detailedLogs: sub.result.detailedLogs,
        } : null,
      };
    });

    return {
      group: { id: group.id, name: group.name, code: group.code },
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
      },
      submissions: enrichedSubmissions,
    };
  }

  async getStudentGroupStats(groupId: string, studentId: string, requestingUserId: string, role: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        creator: {
          select: { name: true, email: true },
        },
      },
    });
    if (!group) throw new NotFoundException('Nhóm không tồn tại.');

    const targetStudentId = (role === 'STUDENT') ? requestingUserId : (studentId || requestingUserId);

    if (role === 'STUDENT') {
      const isMember = await this.prisma.groupMember.findUnique({
        where: {
          groupId_studentId: { groupId, studentId: requestingUserId },
        },
      });
      if (!isMember) throw new ForbiddenException('Bạn chưa tham gia nhóm này.');
    } else {
      if (!(await this.canManageGroup(groupId, requestingUserId, role))) {
        throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
      }
    }

    const problems = await this.prisma.contestProblem.findMany({
      where: { groupId },
      select: {
        id: true,
        title: true,
        category: true,
        subtopic: true,
        points: true,
        session: true,
        isLocked: true,
      },
      orderBy: { orderIndex: 'asc' },
    });

    const problemIds = problems.map(p => p.id);

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        problemId: { in: problemIds },
        studentId: targetStudentId,
      },
      include: {
        result: true,
        problem: {
          select: { id: true, title: true, points: true, category: true, subtopic: true, session: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const solvedProblemIds = new Set<string>();
    const attemptedProblemIds = new Set<string>();
    let totalDurationSeconds = 0;
    let acSubmissionsCount = 0;

    submissions.forEach(sub => {
      attemptedProblemIds.add(sub.problemId);
      totalDurationSeconds += (sub.durationSeconds || 0);

      const isAc = sub.result && (
        ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
        sub.result.score === 100 ||
        sub.result.success === true
      );
      if (isAc) {
        solvedProblemIds.add(sub.problemId);
        acSubmissionsCount++;
      }
    });

    const difficultyStats = {
      easy: { total: 0, solved: 0 },
      medium: { total: 0, solved: 0 },
      hard: { total: 0, solved: 0 },
    };

    problems.forEach(p => {
      const pts = p.points || 1.0;
      let level: 'easy' | 'medium' | 'hard' = 'easy';
      if (pts <= 1.5) level = 'easy';
      else if (pts <= 3.0) level = 'medium';
      else level = 'hard';

      difficultyStats[level].total++;
      if (solvedProblemIds.has(p.id)) {
        difficultyStats[level].solved++;
      }
    });

    const sessionMap = new Map<number, { session: number; total: number; solved: number }>();
    problems.forEach(p => {
      const sess = p.session || 1;
      if (!sessionMap.has(sess)) {
        sessionMap.set(sess, { session: sess, total: 0, solved: 0 });
      }
      const entry = sessionMap.get(sess)!;
      entry.total++;
      if (solvedProblemIds.has(p.id)) {
        entry.solved++;
      }
    });

    const sessionStats = Array.from(sessionMap.values()).sort((a, b) => a.session - b.session);

    const recentActivity = submissions.slice(0, 10).map(sub => ({
      id: sub.id,
      problemId: sub.problemId,
      problemTitle: sub.problem?.title || 'Bài tập',
      subtopic: sub.problem?.subtopic,
      category: sub.problem?.category,
      language: sub.language,
      verdict: sub.result?.verdict || sub.status,
      score: sub.result?.score ?? (sub.result?.success ? 100 : 0),
      runtimeMs: sub.result?.runtimeMs || 0,
      createdAt: sub.createdAt,
    }));

    const totalProblems = problems.length;
    const solvedCount = solvedProblemIds.size;
    const attemptedCount = attemptedProblemIds.size;
    const totalSubmissions = submissions.length;
    const completionRate = totalProblems > 0 ? Math.round((solvedCount / totalProblems) * 100) : 0;
    const acRate = totalSubmissions > 0 ? Math.round((acSubmissionsCount / totalSubmissions) * 100) : 0;

    const dailyMap = new Map<string, { date: string; total: number; acCount: number; durationSeconds: number }>();
    submissions.forEach(sub => {
      try {
        const d = new Date(sub.createdAt);
        const dateStr = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
        if (!dailyMap.has(dateStr)) {
          dailyMap.set(dateStr, { date: dateStr, total: 0, acCount: 0, durationSeconds: 0 });
        }
        const item = dailyMap.get(dateStr)!;
        item.total++;
        item.durationSeconds += Math.max(0, sub.durationSeconds || 0);
        const isAc = sub.result && (
          ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
          sub.result.score === 100 ||
          sub.result.success === true
        );
        if (isAc) item.acCount++;
      } catch (e) {
      }
    });

    const timeline = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    return {
      group: {
        id: group.id,
        name: group.name,
        code: group.code,
        createdAt: group.createdAt,
        creator: group.creator,
      },
      summary: {
        totalProblems,
        solvedCount,
        attemptedCount,
        unsolvedCount: totalProblems - solvedCount,
        totalSubmissions,
        acSubmissionsCount,
        completionRate,
        acRate,
        totalDurationSeconds,
      },
      difficultyStats,
      sessionStats,
      timeline,
      submissions: submissions.map(sub => {
        const isAc = sub.result && (
          ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
          sub.result.score === 100 ||
          sub.result.success === true
        );
        return {
          id: sub.id,
          problemId: sub.problemId,
          problemTitle: sub.problem?.title || 'Bài tập',
          isAc: Boolean(isAc),
          verdict: sub.result?.verdict || sub.status,
          score: sub.result?.score ?? (isAc ? 100 : 0),
          durationSeconds: sub.durationSeconds || 0,
          createdAt: sub.createdAt,
        };
      }),
      recentActivity,
    };
  }

  async getStudentGroupSkills(
    groupId: string,
    studentId: string,
    requestingUserId: string,
    role: string,
    submissionId?: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });
    if (!group) throw new NotFoundException('Nhóm không tồn tại.');

    const targetStudentId = (role === 'STUDENT') ? requestingUserId : (studentId || requestingUserId);

    if (role === 'STUDENT') {
      const isMember = await this.prisma.groupMember.findUnique({
        where: {
          groupId_studentId: { groupId, studentId: requestingUserId },
        },
      });
      if (!isMember) throw new ForbiddenException('Bạn chưa tham gia nhóm này.');
    } else {
      if (!(await this.canManageGroup(groupId, requestingUserId, role))) {
        throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
      }
    }

    let targetSubmission: any = null;
    let snapshotTimestamp = Date.now();

    if (submissionId) {
      targetSubmission = await this.prisma.contestSubmission.findUnique({
        where: { id: submissionId },
        include: {
          result: true,
          problem: {
            select: { id: true, category: true, subtopic: true, points: true },
          },
        },
      });

      if (targetSubmission) {
        snapshotTimestamp = new Date(targetSubmission.createdAt).getTime();

        if (targetSubmission.result?.detailedLogs && targetSubmission.result.detailedLogs.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
          try {
            const parts = targetSubmission.result.detailedLogs.split('=== GROUP_SKILL_SNAPSHOT ===');
            const savedSnapshot = JSON.parse(parts[1]?.trim() || '{}');
            if (savedSnapshot && savedSnapshot.skills && savedSnapshot.skills.length > 0) {
              return savedSnapshot;
            }
          } catch (e) {
            this.logger.warn(`Failed to parse saved GROUP_SKILL_SNAPSHOT for submission ${submissionId}: ${e.message}`);
          }
        }
      }
    }

    const CATEGORY_NAMES: Record<string, string> = {
      programming_cpp: 'Cú pháp cơ bản',
      linear_data_structures: 'Cấu trúc dữ liệu tuyến tính',
      array_string_techniques: 'Kỹ thuật mảng & Chuỗi',
      divide_conquer_searching: 'Chia để trị & Tìm kiếm',
      backtracking_state_search: 'Duyệt & Tìm kiếm trạng thái',
      greedy_ternary_search: 'Tham lam & Tìm cực trị',
      algorithmic_number_theory: 'Số học thuật toán',
      nonlinear_data_structures: 'Cấu trúc dữ liệu phi tuyến tính',
      modular_matrix_math: 'Đồng dư & Nhân ma trận',
      dynamic_programming: 'Quy hoạch động',
      advanced_data_structures: 'Cấu trúc dữ liệu nâng cao',
      basic_graph_algorithms: 'Giải thuật Đồ thị cơ bản',
      advanced_string_algorithms: 'Xử lý chuỗi nâng cao',
      shortest_path_flow: 'Đường đi ngắn nhất & Luồng',
      tree_algorithms: 'Giải thuật cấu trúc Cây',
      computational_geometry: 'Hình học tính toán',
    };

    const problems = await this.prisma.contestProblem.findMany({
      where: { groupId },
      select: {
        id: true,
        title: true,
        category: true,
        subtopic: true,
        points: true,
        session: true,
      },
    });

    const problemIds = problems.map(p => p.id);
    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        problemId: { in: problemIds },
        studentId: targetStudentId,
        ...(targetSubmission ? {
          createdAt: { lte: targetSubmission.createdAt },
        } : {}),
      },
      include: {
        result: true,
        problem: {
          select: { id: true, category: true, subtopic: true, points: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    interface SkillBucket {
      subtopic: string;
      category: string;
      categoryLabel: string;
      problems: typeof problems;
      submissions: typeof submissions;
      solvedProblemIds: Set<string>;
    }

    const skillMap = new Map<string, SkillBucket>();

    problems.forEach(p => {
      const subKey = (p.subtopic && p.subtopic.trim()) || p.category || 'Kỹ năng tổng hợp';
      if (!skillMap.has(subKey)) {
        const cat = p.category || 'programming_cpp';
        skillMap.set(subKey, {
          subtopic: subKey,
          category: cat,
          categoryLabel: CATEGORY_NAMES[cat] || cat,
          problems: [],
          submissions: [],
          solvedProblemIds: new Set<string>(),
        });
      }
      skillMap.get(subKey)!.problems.push(p);
    });

    submissions.forEach(sub => {
      const subKey = (sub.problem?.subtopic && sub.problem.subtopic.trim()) || sub.problem?.category || 'Kỹ năng tổng hợp';
      if (skillMap.has(subKey)) {
        skillMap.get(subKey)!.submissions.push(sub);
        const isAc = sub.result && (
          ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
          sub.result.score === 100 ||
          sub.result.success === true
        );
        if (isAc) {
          skillMap.get(subKey)!.solvedProblemIds.add(sub.problemId);
        }
      }
    });

    const nowMs = snapshotTimestamp;
    const lambda = 0.05;
    const N_target = 5;

    const skillsOutput: any[] = [];
    let sumMastery = 0;
    let sumRisk = 0;
    let evaluatedCount = 0;
    let masteredCount = 0;
    let moderateRiskCount = 0;
    let highRiskCount = 0;
    let insufficientDataCount = 0;

    let totalAttemptsSum = 0;
    let correctAttemptsSum = 0;

    for (const bucket of skillMap.values()) {
      const n = bucket.submissions.length;
      totalAttemptsSum += n;
      let masteryScore = 0;
      let riskScore = 0;
      let U = 1.0;
      let F = 0.0;
      let D = 1.0;
      let isInsufficientData = true;

      const recentSubmissions = bucket.submissions.slice(-5);
      const recentHistoryMapped = recentSubmissions.map(sub => {
        const isAc = sub.result && (
          ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
          sub.result.score === 100 ||
          sub.result.success === true
        );
        return {
          id: sub.id,
          verdict: sub.result?.verdict || sub.status,
          score: sub.result?.score ?? (isAc ? 100 : 0),
          isAc: Boolean(isAc),
          createdAt: sub.createdAt,
        };
      });

      const acSubmissionsCount = bucket.submissions.filter(sub => {
        return sub.result && (
          ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
          sub.result.score === 100 ||
          sub.result.success === true
        );
      }).length;
      correctAttemptsSum += acSubmissionsCount;

      let consecutiveFailures = 0;
      for (let i = recentHistoryMapped.length - 1; i >= 0; i--) {
        if (!recentHistoryMapped[i].isAc) {
          consecutiveFailures++;
        } else {
          break;
        }
      }

      const accuracy = n > 0 ? Number(((acSubmissionsCount / n) * 100).toFixed(1)) : 0;

      if (n > 0) {
        evaluatedCount++;
        let sumWeightedScore = 0;
        let sumWeightDifficulty = 0;

        bucket.submissions.forEach(sub => {
          const dtDays = Math.max(0, (nowMs - new Date(sub.createdAt).getTime()) / (1000 * 60 * 60 * 24));
          const wi = Math.exp(-lambda * dtDays);

          const pts = sub.problem?.points || 1.0;
          let di = 1;
          if (pts <= 1.5) di = 1;
          else if (pts <= 3.0) di = 2;
          else if (pts <= 4.0) di = 3;
          else di = Math.min(5, Math.max(1, Math.round(pts)));

          const isAc = sub.result && (
            ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
            sub.result.score === 100 ||
            sub.result.success === true
          );
          const yi = isAc ? 1 : 0;

          sumWeightedScore += wi * di * yi;
          sumWeightDifficulty += wi * di;
        });

        if (sumWeightDifficulty > 0) {
          masteryScore = 100 * (sumWeightedScore / sumWeightDifficulty);
        } else {
          masteryScore = 0;
        }
        masteryScore = Math.min(100, Math.max(0, Number(masteryScore.toFixed(1))));

        U = Math.max(0, Math.min(1, Number((1 - (masteryScore / 100)).toFixed(3))));

        const recentCount = recentSubmissions.length;
        const recentWrongCount = recentHistoryMapped.filter(item => !item.isAc).length;
        F = recentCount > 0 ? Number((recentWrongCount / recentCount).toFixed(3)) : 0;

        D = Math.max(0, Number((1 - (n / N_target)).toFixed(3)));

        const rawRisk = 100 * (0.6 * U + 0.25 * F + 0.15 * D);
        riskScore = Math.min(100, Math.max(0, Math.round(rawRisk)));

        isInsufficientData = n < 3;

        sumMastery += masteryScore;
        sumRisk += riskScore;
      } else {
        masteryScore = 0;
        U = 1.0;
        F = 0.0;
        D = 1.0;
        riskScore = Math.round(100 * (0.6 * 1.0 + 0.25 * 0.0 + 0.15 * 1.0));
        isInsufficientData = true;
      }

      let status = 'UNATTEMPTED';
      if (n === 0) {
        status = 'UNATTEMPTED';
        insufficientDataCount++;
      } else if (isInsufficientData) {
        status = 'INSUFFICIENT_DATA';
        insufficientDataCount++;
      } else if (riskScore > 50) {
        status = 'HIGH_RISK';
        highRiskCount++;
      } else if (riskScore > 30) {
        status = 'MODERATE_RISK';
        moderateRiskCount++;
      } else {
        status = 'MASTERED';
        masteredCount++;
      }

      const progression = bucket.submissions.map((sub, idx) => {
        const subSlice = bucket.submissions.slice(0, idx + 1);
        let sliceWeightedScore = 0;
        let sliceWeightDiff = 0;
        const subNowMs = new Date(sub.createdAt).getTime();

        subSlice.forEach(s => {
          const dtDays = Math.max(0, (subNowMs - new Date(s.createdAt).getTime()) / (1000 * 60 * 60 * 24));
          const wi = Math.exp(-lambda * dtDays);
          const pts = s.problem?.points || 1.0;
          let di = 1;
          if (pts <= 1.5) di = 1;
          else if (pts <= 3.0) di = 2;
          else if (pts <= 4.0) di = 3;
          else di = Math.min(5, Math.max(1, Math.round(pts)));

          const isAcSub = s.result && (
            ['AC', 'ACCEPTED', 'PASSED'].includes(s.result.verdict?.toUpperCase() || '') ||
            s.result.score === 100 ||
            s.result.success === true
          );
          sliceWeightedScore += wi * di * (isAcSub ? 1 : 0);
          sliceWeightDiff += wi * di;
        });

        const stepMastery = sliceWeightDiff > 0
          ? Math.min(100, Math.max(0, Number((100 * (sliceWeightedScore / sliceWeightDiff)).toFixed(1))))
          : 0;
        const stepU = Math.max(0, Math.min(1, Number((1 - (stepMastery / 100)).toFixed(3))));
        const stepRecent = subSlice.slice(-5);
        const stepRecentWrong = stepRecent.filter(s => {
          const isAcS = s.result && (
            ['AC', 'ACCEPTED', 'PASSED'].includes(s.result.verdict?.toUpperCase() || '') ||
            s.result.score === 100 ||
            s.result.success === true
          );
          return !isAcS;
        }).length;
        const stepF = stepRecent.length > 0 ? Number((stepRecentWrong / stepRecent.length).toFixed(3)) : 0;
        const stepD = Math.max(0, Number((1 - (subSlice.length / N_target)).toFixed(3)));
        const stepRisk = Math.min(100, Math.max(0, Math.round(100 * (0.6 * stepU + 0.25 * stepF + 0.15 * stepD))));

        const isAc = sub.result && (
          ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
          sub.result.score === 100 ||
          sub.result.success === true
        );

        return {
          attempt: idx + 1,
          id: sub.id,
          verdict: sub.result?.verdict || sub.status || 'PENDING',
          isAc: Boolean(isAc),
          score: sub.result?.score ?? (isAc ? 100 : 0),
          masteryScore: stepMastery,
          riskScore: stepRisk,
          createdAt: sub.createdAt,
        };
      });

      skillsOutput.push({
        subtopic: bucket.subtopic,
        category: bucket.category,
        categoryLabel: bucket.categoryLabel,
        totalProblems: bucket.problems.length,
        solvedProblems: bucket.solvedProblemIds.size,
        totalSubmissions: n,
        correctSubmissions: acSubmissionsCount,
        consecutiveFailures,
        accuracy,
        masteryScore,
        riskScore,
        components: {
          U,
          F,
          D,
          recentCount: recentSubmissions.length,
          recentWrongCount: recentHistoryMapped.filter(h => !h.isAc).length,
        },
        isInsufficientData,
        status,
        recentSubmissions: recentHistoryMapped,
        progression,
        problemIds: bucket.problems.map(p => p.id),
      });
    }

    skillsOutput.sort((a, b) => {
      if (a.totalSubmissions > 0 && b.totalSubmissions === 0) return -1;
      if (a.totalSubmissions === 0 && b.totalSubmissions > 0) return 1;
      return b.riskScore - a.riskScore;
    });

    const averageMastery = evaluatedCount > 0 ? Number((sumMastery / evaluatedCount).toFixed(1)) : 0;
    const averageRisk = evaluatedCount > 0 ? Math.round(sumRisk / evaluatedCount) : 0;
    const overallAccuracy = totalAttemptsSum > 0 ? Number(((correctAttemptsSum / totalAttemptsSum) * 100).toFixed(1)) : 0;

    const resultPayload = {
      summary: {
        totalSkills: skillMap.size,
        evaluatedSkills: evaluatedCount,
        averageMastery,
        averageRisk,
        masteredCount,
        moderateRiskCount,
        highRiskCount,
        insufficientDataCount,
        totalAttempts: totalAttemptsSum,
        correctAttempts: correctAttemptsSum,
        overallAccuracy,
      },
      skills: skillsOutput,
      isSessionSnapshot: Boolean(targetSubmission),
      submissionId: targetSubmission?.id,
      snapshotAt: targetSubmission?.createdAt,
    };

    if (targetSubmission && targetSubmission.result?.id) {
      try {
        let currentLogs = targetSubmission.result.detailedLogs || '';
        if (!currentLogs.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
          currentLogs = (currentLogs ? currentLogs + '\n\n' : '') + '=== GROUP_SKILL_SNAPSHOT ===\n' + JSON.stringify(resultPayload);
          await this.prisma.contestSubmissionResult.update({
            where: { id: targetSubmission.result.id },
            data: { detailedLogs: currentLogs },
          });
          this.logger.log(`Persisted GROUP_SKILL_SNAPSHOT into DB for submission ${targetSubmission.id}`);
        }
      } catch (err: any) {
        this.logger.warn(`Failed to persist GROUP_SKILL_SNAPSHOT into submission result: ${err.message}`);
      }
    }

    return resultPayload;
  }

  private readonly aiCompareCache = new Map<string, { data: any; timestamp: number }>();

  private async ensureAiAnalysisTableExists() {
    try {
      await this.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS group_problem_ai_analyses (
          id VARCHAR(191) NOT NULL PRIMARY KEY,
          group_id VARCHAR(191) NOT NULL,
          problem_id VARCHAR(191) NOT NULL,
          analysis_json LONGTEXT NOT NULL,
          created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
          UNIQUE KEY uk_group_problem (group_id, problem_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    } catch (err: any) {
      this.logger.warn(`ensureAiAnalysisTableExists error: ${err.message}`);
    }
  }

  private async saveAiAnalysisToDb(groupId: string, problemId: string, data: any) {
    try {
      await this.ensureAiAnalysisTableExists();
      const id = uuidv4();
      const jsonStr = JSON.stringify(data);
      await this.prisma.$executeRawUnsafe(
        `INSERT INTO group_problem_ai_analyses (id, group_id, problem_id, analysis_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, NOW(), NOW())
         ON DUPLICATE KEY UPDATE analysis_json = VALUES(analysis_json), updated_at = NOW()`,
        id,
        groupId,
        problemId,
        jsonStr,
      );
      this.logger.log(`💾 Saved AI Algorithm Analysis to MySQL DB for Group: ${groupId}, Problem: ${problemId}`);
    } catch (err: any) {
      this.logger.error(`Failed to save AI analysis to DB: ${err.message}`);
    }
  }

  private async getAiAnalysisFromDb(groupId: string, problemId: string) {
    try {
      await this.ensureAiAnalysisTableExists();
      const rows: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT analysis_json FROM group_problem_ai_analyses WHERE group_id = ? AND problem_id = ? LIMIT 1`,
        groupId,
        problemId,
      );
      if (rows && rows.length > 0 && rows[0].analysis_json) {
        return JSON.parse(rows[0].analysis_json);
      }
    } catch (err: any) {
      this.logger.warn(`Failed to read AI analysis from DB: ${err.message}`);
    }
    return null;
  }

  async getSavedAiAnalysis(
    groupId: string,
    problemId: string,
    teacherId: string,
    role?: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    const cacheKey = `${groupId}_${problemId}`;
    if (this.aiCompareCache.has(cacheKey)) {
      const cached = this.aiCompareCache.get(cacheKey)!;
      if (Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
        return cached.data;
      }
    }

    const dbSavedData = await this.getAiAnalysisFromDb(groupId, problemId);
    if (dbSavedData) {
      this.aiCompareCache.set(cacheKey, { data: dbSavedData, timestamp: Date.now() });
      return dbSavedData;
    }

    return null;
  }

  async compareProblemAlgorithms(
    groupId: string,
    problemId: string,
    teacherId: string,
    role?: string,
    forceRefresh: boolean = false,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    const cacheKey = `${groupId}_${problemId}`;

    if (forceRefresh) {
      const lastTrigger = this.aiCompareLastTriggerMap.get(cacheKey);
      if (lastTrigger && Date.now() - lastTrigger < 60000) {
        const remainingSec = Math.ceil((60000 - (Date.now() - lastTrigger)) / 1000);
        throw new BadRequestException(`Vui lòng đợi ${remainingSec}s trước khi ấn phân tích lại bài tập này.`);
      }
      this.aiCompareLastTriggerMap.set(cacheKey, Date.now());
    }

    if (!forceRefresh) {
      if (this.aiCompareCache.has(cacheKey)) {
        const cached = this.aiCompareCache.get(cacheKey)!;
        if (Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
          this.logger.log(`⚡ Return memory cached AI Algorithm Comparison for problem: "${problemId}" (0 LLM tokens spent)`);
          return cached.data;
        }
      }

      const dbSavedData = await this.getAiAnalysisFromDb(groupId, problemId);
      if (dbSavedData) {
        this.logger.log(`⚡ Loaded saved AI Algorithm Analysis from MySQL DB for Problem: "${problemId}" (0 LLM tokens spent)`);
        this.aiCompareCache.set(cacheKey, { data: dbSavedData, timestamp: Date.now() });
        return dbSavedData;
      }
    }

    await this.checkAndRecordAiCompareUsage(teacherId, groupId, problemId);
    this.aiCompareLastTriggerMap.set(cacheKey, Date.now());

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
    });

    if (!problem) {
      throw new NotFoundException('Bài tập không tồn tại.');
    }

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        problemId,
      },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            sbd: true,
            class: true,
          },
        },
        result: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (submissions.length === 0) {
      return {
        problemTitle: problem.title,
        classOverview: 'Chưa có học sinh nào nộp bài cho bài tập này.',
        topAlgorithmHighlight: 'Chưa có dữ liệu bài nộp.',
        rankings: [],
      };
    }

    const studentAllSubsMap = new Map<string, {
      studentId: string;
      studentName: string;
      studentSbd: string;
      allSubmissions: Array<{
        subId: string;
        sub: any;
        code: string;
        isAc: boolean;
        score: number;
        runtimeMs: number;
      }>;
    }>();

    submissions.forEach(sub => {
      const sId = sub.studentId;
      if (!sId) return;

      const sName = sub.student?.name || 'Học sinh';
      const sSbd = sub.student?.sbd || 'N/A';
      const isAc: boolean = Boolean(sub.result && (sub.result.success || sub.result.score === 100 || ['AC', 'ACCEPTED', 'PASSED'].includes((sub.result.verdict || '').toUpperCase())));
      const score = sub.result?.score ?? (isAc ? 100 : 0);
      const runtimeMs = sub.result?.runtimeMs ?? 99999;
      const cleanCode = (sub.code || '').trim();

      if (!studentAllSubsMap.has(sId)) {
        studentAllSubsMap.set(sId, {
          studentId: sId,
          studentName: sName,
          studentSbd: sSbd,
          allSubmissions: [{ subId: sub.id, sub, code: cleanCode, isAc, score, runtimeMs }],
        });
      } else {
        const studentObj = studentAllSubsMap.get(sId)!;
        studentObj.allSubmissions.push({ subId: sub.id, sub, code: cleanCode, isAc, score, runtimeMs });
      }
    });

    const studentVariantsMap = new Map<string, {
      studentId: string;
      studentName: string;
      studentSbd: string;
      variants: Array<{
        subId: string;
        sub: any;
        code: string;
        isAc: boolean;
        score: number;
        runtimeMs: number;
      }>;
    }>();

    studentAllSubsMap.forEach((stObj, sId) => {
      const acSubs = stObj.allSubmissions.filter(s => s.isAc);
      const targetPool = acSubs.length > 0 ? acSubs : stObj.allSubmissions;

      const uniqueVariants: typeof stObj.allSubmissions = [];
      targetPool.forEach(v => {
        const isDuplicate = uniqueVariants.some(uv => uv.code === v.code);
        if (!isDuplicate && uniqueVariants.length < 5) {
          uniqueVariants.push(v);
        }
      });

      studentVariantsMap.set(sId, {
        studentId: stObj.studentId,
        studentName: stObj.studentName,
        studentSbd: stObj.studentSbd,
        variants: uniqueVariants,
      });
    });

    const studentsList = Array.from(studentVariantsMap.values());

    const cleanDescription = (problem.description || '').replace(/<[^>]*>/g, '').trim().substring(0, 1000);
    const studentsCodePrompt = studentsList.map((st, idx) => {
      const variantsText = st.variants.map((v, vIdx) => {
        const cleanSnippet = v.code.substring(0, 1200);
        return `   - Phương án #${vIdx + 1} (SubID: "${v.subId}", Kết quả: ${v.isAc ? 'AC' : 'NON-AC'}, Điểm: ${v.score}):\n\`\`\`\n${cleanSnippet}\n\`\`\``;
      }).join('\n');

      return `Học sinh #${idx + 1}: ID="${st.studentId}", Tên="${st.studentName}", SBD="${st.studentSbd}" (Có ${st.variants.length} phương án nộp bài khác nhau):\n${variantsText}`;
    }).join('\n\n----------------------------------------\n\n');

    const prompt = `Bạn là một Chuyên gia Đánh giá Giải thuật và Giảng viên Khoa học Máy tính hàng đầu (Google Gemini AI).
Hãy phân tích và đối sánh chất lượng thuật toán trong mã nguồn của các học sinh dưới đây đối với bài tập lập trình.

[BÀI TẬP]:
Tiêu đề: ${problem.title}
Mô tả: ${cleanDescription}

[DANH SÁCH BÀI NỘP CỦA CÁC HỌC SINH (CÓ THỂ CÓ NHIỀU PHƯƠNG ÁN MÃ NGUỒN KHÁC NHAU CHI TIẾT TỪNG LẦN NỘP BÀI)]:
${studentsCodePrompt}

[QUY TẮC ĐỐI SÁNH VÀ TỰ ĐỘNG CHỌN BÀI TỐI ƯU NHẤT CHO MỖI HỌC SINH]:
1. KHÔNG PHỤ THUỘC VÀO THỜI GIAN CHẠY (MS) CỦA MÁY CHỦ BỞI VÌ TẢI MÁY CHỦ CÓ THỂ BIẾN ĐỘNG.
2. Đối với mỗi học sinh có nhiều phương án nộp bài (Phương án #1, Phương án #2,...):
   - Hãy phân tích tĩnh mã nguồn (Static Code Analysis) từng phương án của học sinh đó.
   - TỰ ĐỘNG ĐÁNH GIÁ và CHỌN RA 1 PHƯƠNG ÁN CÓ GIẢI THUẬT TOÁN HỌC / BIG-O TỐI ƯU NHẤT (ưu tiên giải thuật O(1), O(log N) hơn O(N) hay O(N^2)) của học sinh đó để đại diện xếp hạng!
   - Trả về exact "selectedSubId" là SubID của phương án tốt nhất được chọn.
3. Xếp hạng tất cả học sinh trong lớp từ Hạng 1 đến Hạng N theo thứ tự GIẢI THUẬT TỐI ƯU NHẤT -> KÉM HƠN. Mỗi học sinh CHỈ XUẤT HIỆN ĐÚNG 1 LẦN trong danh sách xếp hạng.
4. Điểm giải thuật (score) từ 0 đến 100 dựa trên: Độ tối ưu Big-O + Cấu trúc dữ liệu + Mã nguồn sạch và tối ưu biên.

YÊU CẦU ĐẦU RA: BẮT BUỘC TRẢ VỀ DUY NHẤT 1 CHUỖI JSON HỢP LỆ (Không có markdown block \`\`\`json):
{
  "classOverview": "Nhận xét tổng quan 2-3 câu tiếng Việt về tư duy giải thuật chung của các học sinh trong lớp đối với bài tập này.",
  "topAlgorithmHighlight": "Mô tả điểm nổi bật của bài làm và học sinh có giải thuật toán học / Big-O tối ưu nhất trong lớp.",
  "rankings": [
    {
      "studentId": "ID học sinh khớp với ID đã truyền vào",
      "studentName": "Tên học sinh",
      "studentSbd": "SBD",
      "selectedSubId": "SubID của phương án mã nguồn tối ưu nhất được AI lựa chọn cho học sinh này",
      "rank": 1,
      "score": 95,
      "timeComplexity": "O(N)",
      "spaceComplexity": "O(1)",
      "algorithmType": "Hai con trỏ (Two Pointers)",
      "aiSummary": "Nhận xét 1-2 câu tiếng Việt giải thích lý do vì sao AI lựa chọn phương án này là giải thuật tối ưu nhất của học sinh.",
      "strengths": ["Mô tả điểm mạnh 1", "Mô tả điểm mạnh 2"],
      "weaknesses": ["Gợi ý tối ưu 1"]
    }
  ]
}`;

    const { apiKey: assignedKey, keyIndex: assignedKeyIdx } = await this.getNextAlgorithmCompareApiKey();
    this.logger.log(`🤖 Starting AI Algorithm Comparison for Problem "${problem.title}" using Key #${assignedKeyIdx + 1} (${assignedKey.substring(0, 14)}...)`);

    const candidateModels = [
      'gemini-3-flash-preview',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite-preview',
    ];

    let parsedResult: any = null;
    const totalKeys = GroupsService.AI_ALGORITHM_COMPARE_KEYS.length;

    for (let offset = 0; offset < totalKeys && !parsedResult; offset++) {
      const currentIdx = (assignedKeyIdx + offset) % totalKeys;
      const apiKey = GroupsService.AI_ALGORITHM_COMPARE_KEYS[currentIdx];

      for (const m of candidateModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
        try {
          this.logger.log(`🤖 Calling Gemini API (${m}) for Algorithm Comparison with Key #${currentIdx + 1}...`);
          const response = await axios.post(
            url,
            {
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.2,
                maxOutputTokens: 3000,
              },
            },
            { timeout: 35000 },
          );

          const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            let clean = text.trim();
            if (clean.startsWith('```')) {
              clean = clean.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
            }
            parsedResult = JSON.parse(clean);
            this.logger.log(`✅ Gemini Algorithm Comparison successful with Key #${currentIdx + 1} on model ${m}`);
            break;
          }
        } catch (err: any) {
          const status = err.response?.status || err.message;
          this.logger.warn(`Gemini API call failed for algorithm comparison (Key idx ${currentIdx + 1}, Model ${m}): ${status}`);
        }
      }

      if (parsedResult) break;
    }

    if (!parsedResult || !Array.isArray(parsedResult.rankings)) {
      this.logger.warn(`Fallback algorithm ranking triggered for problem ${problem.title}`);
      const fallbackRankings = studentsList.map((stObj, idx) => {
        const bestVar = stObj.variants.find(v => v.isAc) || stObj.variants[0];
        return {
          studentId: stObj.studentId,
          studentName: stObj.studentName,
          studentSbd: stObj.studentSbd,
          selectedSubId: bestVar.subId,
          rank: idx + 1,
          score: bestVar.isAc ? 90 - idx * 2 : 40 - idx * 2,
          timeComplexity: 'O(N)',
          spaceComplexity: 'O(1)',
          algorithmType: bestVar.isAc ? 'Giải thuật hợp lệ (AC)' : 'Giải thuật chưa tối ưu',
          aiSummary: bestVar.isAc ? 'Bài làm vượt qua các bộ testcase cơ bản.' : 'Bài làm gặp lỗi thực thi hoặc testcase.',
          strengths: ['Tổ chức mã nguồn rõ ràng.'],
          weaknesses: ['Cần rà soát các trường hợp biên.'],
        };
      });

      parsedResult = {
        classOverview: `Đã tổng hợp bài nộp của ${studentsList.length} học sinh trong lớp cho bài tập "${problem.title}".`,
        topAlgorithmHighlight: 'Các bài nộp đã được phân loại theo kết quả thực thi và độ tối ưu mã nguồn.',
        rankings: fallbackRankings,
      };
    }

    const enrichedRankings = (parsedResult.rankings || []).map((rankItem: any) => {
      const studentObj = studentVariantsMap.get(rankItem.studentId) || Array.from(studentVariantsMap.values()).find(s => s.studentName === rankItem.studentName);

      let selectedVariant = studentObj?.variants.find(v => v.subId === rankItem.selectedSubId);
      if (!selectedVariant && studentObj && studentObj.variants.length > 0) {
        selectedVariant = studentObj.variants.find(v => v.isAc) || studentObj.variants[0];
      }

      return {
        ...rankItem,
        code: selectedVariant?.code || '',
        runtimeMs: selectedVariant?.runtimeMs ?? 0,
        verdict: selectedVariant?.isAc ? 'ACCEPTED' : 'WRONG_ANSWER',
        createdAt: selectedVariant?.sub?.createdAt || new Date().toISOString(),
      };
    });

    const finalData = {
      problemTitle: problem.title,
      classOverview: parsedResult.classOverview || 'Đã phân tích đối sánh thuật toán cả lớp.',
      topAlgorithmHighlight: parsedResult.topAlgorithmHighlight || 'Phân tích hoàn tất.',
      rankings: enrichedRankings,
    };

    await this.saveAiAnalysisToDb(groupId, problemId, finalData);
    this.aiCompareCache.set(cacheKey, { data: finalData, timestamp: Date.now() });

    return finalData;
  }

  private async getNextAlgorithmCompareApiKey(): Promise<{ apiKey: string; keyIndex: number }> {
    const keys = GroupsService.AI_ALGORITHM_COMPARE_KEYS;
    let nextIdx = 0;
    try {
      if (this.redisService && this.redisService.getClient()) {
        const val = await this.redisService.getClient().incr('gemini_algo_compare_rr_idx');
        nextIdx = Math.abs(val - 1) % keys.length;
      } else {
        nextIdx = this.localRrIndex % keys.length;
        this.localRrIndex = (this.localRrIndex + 1) % keys.length;
      }
    } catch {
      nextIdx = this.localRrIndex % keys.length;
      this.localRrIndex = (this.localRrIndex + 1) % keys.length;
    }
    return {
      apiKey: keys[nextIdx],
      keyIndex: nextIdx,
    };
  }

  private async ensureAiSettingsAndUsageTablesExist() {
    try {
      await this.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS system_ai_settings (
          setting_key VARCHAR(191) NOT NULL PRIMARY KEY,
          setting_val LONGTEXT NOT NULL,
          updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      await this.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS ai_compare_usage_logs (
          id VARCHAR(191) NOT NULL PRIMARY KEY,
          user_id VARCHAR(191) NOT NULL,
          group_id VARCHAR(191) NOT NULL,
          problem_id VARCHAR(191) NOT NULL,
          action_type VARCHAR(64) NOT NULL DEFAULT 'ALGORITHM_COMPARE',
          used_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          INDEX idx_user_used_at (user_id, used_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    } catch (err: any) {
      this.logger.warn(`ensureAiSettingsAndUsageTablesExist error: ${err.message}`);
    }
  }

  async getAiCompareConfig(): Promise<{
    enabled: boolean;
    maxRequestsPerDay: number;
    resetMode: 'DAILY' | 'HOURLY';
    resetHours: number;
    cooldownSeconds: number;
  }> {
    const defaultConfig = {
      enabled: true,
      maxRequestsPerDay: 15,
      resetMode: 'DAILY' as const,
      resetHours: 5,
      cooldownSeconds: 60,
    };

    try {
      await this.ensureAiSettingsAndUsageTablesExist();
      const rows: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT setting_val FROM system_ai_settings WHERE setting_key = 'ai_compare_rate_limit_config' LIMIT 1`,
      );
      if (rows && rows.length > 0 && rows[0].setting_val) {
        return { ...defaultConfig, ...JSON.parse(rows[0].setting_val) };
      }
    } catch (err: any) {
      this.logger.warn(`Failed to read AI compare config from DB: ${err.message}`);
    }
    return defaultConfig;
  }

  async updateAiCompareConfig(dto: {
    enabled?: boolean;
    maxRequestsPerDay?: number;
    resetMode?: 'DAILY' | 'HOURLY';
    resetHours?: number;
    cooldownSeconds?: number;
  }) {
    await this.ensureAiSettingsAndUsageTablesExist();
    const current = await this.getAiCompareConfig();
    const updated = {
      ...current,
      ...(dto.enabled !== undefined && { enabled: Boolean(dto.enabled) }),
      ...(dto.maxRequestsPerDay !== undefined && { maxRequestsPerDay: Math.max(1, Number(dto.maxRequestsPerDay)) }),
      ...(dto.resetMode !== undefined && { resetMode: dto.resetMode === 'HOURLY' ? 'HOURLY' : 'DAILY' }),
      ...(dto.resetHours !== undefined && { resetHours: Math.max(1, Number(dto.resetHours)) }),
      ...(dto.cooldownSeconds !== undefined && { cooldownSeconds: Math.max(5, Number(dto.cooldownSeconds)) }),
    };

    await this.prisma.$executeRawUnsafe(
      `INSERT INTO system_ai_settings (setting_key, setting_val, updated_at)
       VALUES ('ai_compare_rate_limit_config', ?, NOW())
       ON DUPLICATE KEY UPDATE setting_val = VALUES(setting_val), updated_at = NOW()`,
      JSON.stringify(updated),
    );

    this.logger.log(`⚙️ Updated AI Compare Rate Limit Config: ${JSON.stringify(updated)}`);
    return updated;
  }

  async getAiCompareUsageStatus(userId: string) {
    const config = await this.getAiCompareConfig();
    await this.ensureAiSettingsAndUsageTablesExist();

    let usedCount = 0;
    let nextResetText = '00:00 ngày mai';

    try {
      let rows: any[];
      if (config.resetMode === 'HOURLY') {
        const hours = config.resetHours || 5;
        rows = await this.prisma.$queryRawUnsafe(
          `SELECT COUNT(*) as cnt FROM ai_compare_usage_logs WHERE user_id = ? AND used_at >= DATE_SUB(NOW(), INTERVAL ? HOUR)`,
          userId,
          hours,
        );
        nextResetText = `Sau ${hours} giờ kể từ lần dùng`;
      } else {
        rows = await this.prisma.$queryRawUnsafe(
          `SELECT COUNT(*) as cnt FROM ai_compare_usage_logs WHERE user_id = ? AND used_at >= CURDATE()`,
          userId,
        );
        nextResetText = '00:00 ngày mai';
      }
      if (rows && rows.length > 0) {
        usedCount = Number(rows[0].cnt || 0);
      }
    } catch (err: any) {
      this.logger.warn(`Error counting AI usage logs: ${err.message}`);
    }

    const lastTrigger = this.userLastCompareTimestampMap.get(userId) || 0;
    const elapsedSec = Math.floor((Date.now() - lastTrigger) / 1000);
    const cooldownRemainingSec = Math.max(0, config.cooldownSeconds - elapsedSec);

    const remaining = config.enabled ? Math.max(0, config.maxRequestsPerDay - usedCount) : 999999;

    return {
      enabled: config.enabled,
      maxRequestsPerDay: config.maxRequestsPerDay,
      usedToday: usedCount,
      remaining,
      isExceeded: config.enabled && remaining <= 0,
      resetMode: config.resetMode,
      resetHours: config.resetHours,
      cooldownSeconds: config.cooldownSeconds,
      cooldownRemainingSec,
      nextResetText,
      totalDedicatedKeys: GroupsService.AI_ALGORITHM_COMPARE_KEYS.length,
      primaryModel: 'gemini-3-flash-preview',
    };
  }

  async checkAndRecordAiCompareUsage(
    userId: string,
    groupId: string,
    problemId: string,
    actionType: string = 'ALGORITHM_COMPARE',
  ) {
    const config = await this.getAiCompareConfig();
    const status = await this.getAiCompareUsageStatus(userId);

    if (status.cooldownRemainingSec > 0) {
      throw new BadRequestException(
        `Thao tác quá nhanh. Vui lòng đợi ${status.cooldownRemainingSec} giây trước khi gửi yêu cầu phân tích tiếp theo.`,
      );
    }

    if (config.enabled && status.remaining <= 0) {
      if (config.resetMode === 'HOURLY') {
        throw new BadRequestException(
          `Bạn đã đạt giới hạn tối đa ${config.maxRequestsPerDay}/${config.maxRequestsPerDay} lượt phân tích AI. Chức năng sẽ được mở lại sau ${config.resetHours} giờ.`,
        );
      } else {
        throw new BadRequestException(
          `Bạn đã đạt giới hạn tối đa ${config.maxRequestsPerDay}/${config.maxRequestsPerDay} lượt phân tích AI hôm nay. Chức năng sẽ tự động mở lại vào 00:00 ngày mai.`,
        );
      }
    }

    try {
      const id = uuidv4();
      await this.prisma.$executeRawUnsafe(
        `INSERT INTO ai_compare_usage_logs (id, user_id, group_id, problem_id, action_type, used_at)
         VALUES (?, ?, ?, ?, ?, NOW())`,
        id,
        userId,
        groupId,
        problemId,
        actionType,
      );
      this.userLastCompareTimestampMap.set(userId, Date.now());
      this.logger.log(`📊 Recorded AI Compare usage [${actionType}] for user: ${userId} (Usage: ${status.usedToday + 1}/${config.maxRequestsPerDay})`);
    } catch (err: any) {
      this.logger.error(`Failed to record AI compare usage: ${err.message}`);
    }
  }

  private readonly aiCompareLastTriggerMap = new Map<string, number>();
  private readonly aiErrorCompareLastTriggerMap = new Map<string, number>();
  private readonly aiErrorCompareCache = new Map<string, { data: any; timestamp: number }>();

  private async ensureAiErrorAnalysisTableExists() {
    try {
      await this.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS group_problem_ai_error_analyses (
          id VARCHAR(191) NOT NULL PRIMARY KEY,
          group_id VARCHAR(191) NOT NULL,
          problem_id VARCHAR(191) NOT NULL,
          analysis_json LONGTEXT NOT NULL,
          created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
          UNIQUE KEY uk_group_problem_err (group_id, problem_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    } catch (err: any) {
      this.logger.warn(`ensureAiErrorAnalysisTableExists error: ${err.message}`);
    }
  }

  private async saveAiErrorAnalysisToDb(groupId: string, problemId: string, data: any) {
    try {
      await this.ensureAiErrorAnalysisTableExists();
      const id = uuidv4();
      const jsonStr = JSON.stringify(data);
      await this.prisma.$executeRawUnsafe(
        `INSERT INTO group_problem_ai_error_analyses (id, group_id, problem_id, analysis_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, NOW(), NOW())
         ON DUPLICATE KEY UPDATE analysis_json = VALUES(analysis_json), updated_at = NOW()`,
        id,
        groupId,
        problemId,
        jsonStr,
      );
      this.logger.log(`💾 Saved AI Error Analysis to MySQL DB for Group: ${groupId}, Problem: ${problemId}`);
    } catch (err: any) {
      this.logger.error(`Failed to save AI error analysis to DB: ${err.message}`);
    }
  }

  private async getAiErrorAnalysisFromDb(groupId: string, problemId: string) {
    try {
      await this.ensureAiErrorAnalysisTableExists();
      const rows: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT analysis_json FROM group_problem_ai_error_analyses WHERE group_id = ? AND problem_id = ? LIMIT 1`,
        groupId,
        problemId,
      );
      if (rows && rows.length > 0 && rows[0].analysis_json) {
        return JSON.parse(rows[0].analysis_json);
      }
    } catch (err: any) {
      this.logger.warn(`Failed to read AI error analysis from DB: ${err.message}`);
    }
    return null;
  }

  async getSavedAiErrorAnalysis(
    groupId: string,
    problemId: string,
    teacherId: string,
    role?: string,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    const cacheKey = `${groupId}_${problemId}`;
    if (this.aiErrorCompareCache.has(cacheKey)) {
      const cached = this.aiErrorCompareCache.get(cacheKey)!;
      if (Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
        return cached.data;
      }
    }

    const dbSavedData = await this.getAiErrorAnalysisFromDb(groupId, problemId);
    if (dbSavedData) {
      this.aiErrorCompareCache.set(cacheKey, { data: dbSavedData, timestamp: Date.now() });
      return dbSavedData;
    }

    return null;
  }

  async compareProblemErrors(
    groupId: string,
    problemId: string,
    teacherId: string,
    role?: string,
    forceRefresh: boolean = false,
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });

    if (!group) {
      throw new NotFoundException('Nhóm không tồn tại.');
    }

    if (!(await this.canManageGroup(groupId, teacherId, role))) {
      throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
    }

    const cacheKey = `${groupId}_${problemId}`;

    if (forceRefresh) {
      const lastTrigger = this.aiErrorCompareLastTriggerMap.get(cacheKey);
      if (lastTrigger && Date.now() - lastTrigger < 60000) {
        const remainingSec = Math.ceil((60000 - (Date.now() - lastTrigger)) / 1000);
        throw new BadRequestException(`Vui lòng đợi ${remainingSec}s trước khi ấn phân tích lại lỗi bài tập này.`);
      }
      this.aiErrorCompareLastTriggerMap.set(cacheKey, Date.now());
    }

    if (!forceRefresh) {
      if (this.aiErrorCompareCache.has(cacheKey)) {
        const cached = this.aiErrorCompareCache.get(cacheKey)!;
        if (Date.now() - cached.timestamp < 24 * 60 * 60 * 1000) {
          return cached.data;
        }
      }

      const dbSavedData = await this.getAiErrorAnalysisFromDb(groupId, problemId);
      if (dbSavedData) {
        this.aiErrorCompareCache.set(cacheKey, { data: dbSavedData, timestamp: Date.now() });
        return dbSavedData;
      }
    }

    await this.checkAndRecordAiCompareUsage(teacherId, groupId, problemId, 'ERROR_COMPARE');
    this.aiErrorCompareLastTriggerMap.set(cacheKey, Date.now());

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
    });

    if (!problem) {
      throw new NotFoundException('Bài tập không tồn tại.');
    }

    const submissions = await this.prisma.contestSubmission.findMany({
      where: { problemId },
      include: {
        student: {
          select: { id: true, name: true, sbd: true, class: true },
        },
        result: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (submissions.length === 0) {
      return {
        problemTitle: problem.title,
        commonMistakesSummary: 'Chưa có học sinh nào nộp bài cho bài tập này.',
        topMistakesList: [],
        studentErrorRankings: [],
      };
    }

    const studentErrorMap = new Map<string, {
      studentId: string;
      studentName: string;
      studentSbd: string;
      errorSubmissions: Array<{
        subId: string;
        sub: any;
        code: string;
        verdict: string;
        score: number;
      }>;
    }>();

    submissions.forEach(sub => {
      const sId = sub.studentId;
      if (!sId) return;

      const sName = sub.student?.name || 'Học sinh';
      const sSbd = sub.student?.sbd || 'N/A';
      const isAc: boolean = Boolean(sub.result && (sub.result.success || sub.result.score === 100 || ['AC', 'ACCEPTED', 'PASSED'].includes((sub.result.verdict || '').toUpperCase())));
      const verdict = sub.result?.verdict || (isAc ? 'AC' : 'WA');
      const score = sub.result?.score ?? 0;
      const cleanCode = (sub.code || '').trim();

      if (!studentErrorMap.has(sId)) {
        studentErrorMap.set(sId, {
          studentId: sId,
          studentName: sName,
          studentSbd: sSbd,
          errorSubmissions: [],
        });
      }

      const stObj = studentErrorMap.get(sId)!;
      if (!isAc) {
        const isDuplicate = stObj.errorSubmissions.some(e => e.code === cleanCode);
        if (!isDuplicate && stObj.errorSubmissions.length < 4) {
          stObj.errorSubmissions.push({ subId: sub.id, sub, code: cleanCode, verdict, score });
        }
      }
    });

    const studentsErrorList = Array.from(studentErrorMap.values());

    const cleanDescription = (problem.description || '').replace(/<[^>]*>/g, '').trim().substring(0, 1000);
    const studentsErrorCodePrompt = studentsErrorList.map((st, idx) => {
      if (st.errorSubmissions.length === 0) {
        return `Học sinh #${idx + 1}: ID="${st.studentId}", Tên="${st.studentName}", SBD="${st.studentSbd}" -> ĐÃ ĐẠT AC (Không mắc bài nộp bị lỗi).`;
      }
      const errSnippets = st.errorSubmissions.map((e, eIdx) => {
        return `   - Lỗi #${eIdx + 1} (SubID: "${e.subId}", Kết quả: ${e.verdict}, Điểm: ${e.score}/100):\n\`\`\`\n${e.code.substring(0, 1000)}\n\`\`\``;
      }).join('\n');

      return `Học sinh #${idx + 1}: ID="${st.studentId}", Tên="${st.studentName}", SBD="${st.studentSbd}" (Có ${st.errorSubmissions.length} bài nộp gặp lỗi):\n${errSnippets}`;
    }).join('\n\n----------------------------------------\n\n');

    const prompt = `Bạn là một Chuyên gia Đánh giá Mã nguồn và Giảng viên Lập trình hàng đầu (Google AI Gemini).
Nhiệm vụ của bạn là PHÂN TÍCH LỖI VÀ ĐIỂM CẦN CẢI THIỆN đối với các bài nộp KHÔNG ĐẠT (WA, TLE, CE, RTE, score < 100) của các học sinh trong lớp đối với bài tập dưới đây.

[BÀI TẬP]:
Tiêu đề: ${problem.title}
Mô tả: ${cleanDescription}

[DANH SÁCH BÀI NỘP CÓ LỖI HOẶC CHƯA TỐI ƯU CỦA HỌC SINH IN LỚP]:
${studentsErrorCodePrompt}

[YÊU CẦU PHÂN TÍCH LỖI VÀ ĐỐI SÁNH CẢI THIỆN]:
1. Phân tích nguyên nhân sâu xa dẫn đến kết quả sai (WA, TLE, CE...):
   - Tràn số (Integer Overflow): dùng int thay vì long long khi số liệu lớn.
   - Lỗi thời gian (TLE): dùng 2 vòng lặp lồng O(N^2) thay vì O(N) hay O(1).
   - Lỗi trường hợp biên (Edge Cases): chưa xử lý N=0, số âm, mảng rỗng.
   - Lỗi cú pháp/biên dịch (CE) hoặc truy cập ngoài bộ nhớ (RTE).
2. Tóm tắt các lỗi phổ biến mà các học sinh trong lớp hay gặp nhất (Common Mistakes).
3. Đưa ra hướng khắc phục và bí quyết ghi nhớ cụ thể cho từng lỗi.

YÊU CẦU ĐẦU RA: BẮT BUỘC TRẢ VỀ DUY NHẤT 1 CHUỖI JSON HỢP LỆ:
{
  "commonMistakesSummary": "Tóm tắt 2-3 câu tiếng Việt về những điểm sai phổ biến nhất mà học sinh trong lớp hay vấp phải ở bài tập này.",
  "topMistakesList": [
    {
      "mistakeTitle": "Tên loại lỗi phổ biến (Ví dụ: Tràn số nguyên Int 32-bit)",
      "frequencyText": "Ví dụ: 3/5 học sinh mắc phải",
      "description": "Mô tả ngắn gọn vì sao học sinh lại mắc phải lỗi này.",
      "howToFix": "Cách khắc phục và ghi nhớ để lần sau không tái phạm."
    }
  ],
  "studentErrorRankings": [
    {
      "studentId": "ID học sinh",
      "studentName": "Tên học sinh",
      "studentSbd": "SBD",
      "verdict": "WA",
      "errorType": "Tràn số nguyên / Lỗi trường hợp biên",
      "aiAnalysis": "Nhận xét chi tiết 1-2 câu về nguyên nhân bài nộp của học sinh này bị lỗi.",
      "howToFix": "Hướng dẫn cụ thể cách sửa code và ghi nhớ cho học sinh này.",
      "selectedSubId": "SubID của bài nộp bị lỗi tiêu biểu nhất"
    }
  ]
}`;

    const errorApiKeys = (
      process.env.GEMINI_API_KEYS ||
      process.env.THEORY_GEMINI_API_KEYS ||
      process.env.GEMINI_API_KEY ||
      ''
    )
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 10);

    const candidateModels = ['gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite-preview'];

    let parsedResult: any = null;
    let attemptKeyIdx = 0;

    while (attemptKeyIdx < errorApiKeys.length && !parsedResult) {
      const apiKey = errorApiKeys[attemptKeyIdx];
      for (const m of candidateModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
        try {
          this.logger.log(`🤖 Calling Gemini Error Analysis API (${m}) for Problem: "${problem.title}"...`);
          const response = await axios.post(
            url,
            {
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.2,
                maxOutputTokens: 3000,
              },
            },
            { timeout: 30000 },
          );

          const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            let clean = text.trim();
            if (clean.startsWith('```')) {
              clean = clean.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
            }
            parsedResult = JSON.parse(clean);
            break;
          }
        } catch (err: any) {
          const status = err.response?.status || err.message;
          this.logger.warn(`Gemini Error API call failed (Key idx ${attemptKeyIdx}, Model ${m}): ${status}`);
        }
      }
      attemptKeyIdx++;
    }

    if (!parsedResult || !Array.isArray(parsedResult.studentErrorRankings)) {
      this.logger.warn(`Fallback error analysis triggered for problem ${problem.title}`);
      const fallbackRankings = studentsErrorList.map(stObj => {
        const errSub = stObj.errorSubmissions[0];
        return {
          studentId: stObj.studentId,
          studentName: stObj.studentName,
          studentSbd: stObj.studentSbd,
          verdict: errSub?.verdict || (errSub ? 'WA' : 'AC'),
          errorType: errSub ? 'Lỗi trường hợp biên / Tràn số' : 'Không có lỗi (AC)',
          aiAnalysis: errSub ? 'Mã nguồn bị lỗi ở một số testcase đặc biệt.' : 'Học sinh đã nộp bài đạt AC.',
          howToFix: errSub ? 'Cần kiểm tra lại phạm vi kiểu dữ liệu và trường hợp N=0.' : 'Giữ vững phong độ giải thuật.',
          selectedSubId: errSub?.subId || '',
        };
      });

      parsedResult = {
        commonMistakesSummary: `Đã phân tích các lỗi bài nộp của học sinh trong lớp cho bài tập "${problem.title}".`,
        topMistakesList: [
          {
            mistakeTitle: 'Lỗi phạm vi kiểu dữ liệu (Int 32-bit vs Long Long)',
            frequencyText: 'Nhiều học sinh mắc phải',
            description: 'Khai báo kiểu int gây tràn số khi kết quả tính toán vượt quá 2*10^9.',
            howToFix: 'Sử dụng long long cho các phép nhân hoặc tổng lớn.',
          },
        ],
        studentErrorRankings: fallbackRankings,
      };
    }

    let acCount = 0;
    let totalErrorSubmissions = 0;
    let ceCount = 0;
    let waCount = 0;
    let tleCount = 0;
    let rteCount = 0;

    const studentErrorCountsMap = new Map<string, number>();

    submissions.forEach(sub => {
      const isAc: boolean = Boolean(sub.result && (sub.result.success || sub.result.score === 100 || ['AC', 'ACCEPTED', 'PASSED'].includes((sub.result.verdict || '').toUpperCase())));
      if (isAc) {
        acCount++;
      } else {
        totalErrorSubmissions++;
        const v = (sub.result?.verdict || 'WA').toUpperCase();
        if (v === 'CE' || v.includes('COMPILE') || v.includes('COMPILATION')) ceCount++;
        else if (v === 'TLE' || v.includes('TIME') || v.includes('LIMIT')) tleCount++;
        else if (v === 'RTE' || v.includes('RUNTIME') || v.includes('MEMORY')) rteCount++;
        else waCount++;

        if (sub.studentId) {
          studentErrorCountsMap.set(sub.studentId, (studentErrorCountsMap.get(sub.studentId) || 0) + 1);
        }
      }
    });

    const enrichedErrorRankings = (parsedResult.studentErrorRankings || []).map((errItem: any) => {
      const stObj = studentErrorMap.get(errItem.studentId) || Array.from(studentErrorMap.values()).find(s => s.studentName === errItem.studentName);
      let selectedSub = stObj?.errorSubmissions.find(e => e.subId === errItem.selectedSubId) || stObj?.errorSubmissions[0];

      if (!selectedSub) {
        const sub = submissions.find(s => s.studentId === errItem.studentId || s.student?.name === errItem.studentName);
        selectedSub = sub ? { subId: sub.id, sub, code: sub.code || '', verdict: sub.result?.verdict || 'AC', score: sub.result?.score || 100 } : undefined;
      }

      const totalErrorSubsForStudent = (errItem.studentId ? studentErrorCountsMap.get(errItem.studentId) : 0) || (selectedSub ? 1 : 0);

      return {
        ...errItem,
        code: selectedSub?.code || '',
        verdict: selectedSub?.verdict || errItem.verdict || 'WA',
        createdAt: selectedSub?.sub?.createdAt || new Date().toISOString(),
        errorCount: totalErrorSubsForStudent,
      };
    });

    const finalData = {
      problemTitle: problem.title,
      commonMistakesSummary: parsedResult.commonMistakesSummary || 'Đã phân tích các lỗi phổ biến của học sinh.',
      topMistakesList: parsedResult.topMistakesList || [],
      studentErrorRankings: enrichedErrorRankings,
      totalSubmissions: submissions.length,
      totalErrorSubmissions,
      acCount,
      verdictCounts: {
        CE: ceCount,
        WA: waCount,
        TLE: tleCount,
        RTE: rteCount,
      },
    };

    await this.saveAiErrorAnalysisToDb(groupId, problemId, finalData);
    this.aiErrorCompareCache.set(cacheKey, { data: finalData, timestamp: Date.now() });

    return finalData;
  }
}
