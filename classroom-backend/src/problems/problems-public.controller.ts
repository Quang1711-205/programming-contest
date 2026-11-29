import { Controller, Get, Param, Query, Req, UseGuards, Logger, NotFoundException, Post, Body, BadRequestException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../database/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import type { Request } from 'express';
import { TopicConfig, TopicRecommendation, RecommendedProblem, NextTopic, RecommendationResponse, TopicFailure, KnowledgeNode, KnowledgeEdge } from './interfaces/recommendation.interface';
import { TOPIC_CONFIG } from './config/topics.config';
import { TARGET_GOALS } from './config/roadmap.goals';
import { generateLayoutCoordinates, getGraphDimensions } from './config/layout';
import { getTopicIdsForProblem } from './config/topic-matcher';

import { ProblemsService } from './problems.service';

@Controller('problems')
export class ProblemsPublicController {
  private readonly logger = new Logger(ProblemsPublicController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly problemsService: ProblemsService,
  ) {}

  @Get()
  async getPublicProblems(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('points_start') pointsStart?: string,
    @Query('points_end') pointsEnd?: string,
    @Query('groupId') groupId?: string,
    @Query('subjectId') subjectId?: string,
    @Query('problemType') problemType?: string,
    @Query('includeLessonProblems') includeLessonProblems?: string,
    @Req() req?: Request,
  ) {
    this.logger.log('Fetching public problems list.');

    if (groupId) {
      let activeUserId: string | null = null;
      let activeUserRole: string | null = null;
      if (req) {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
          const token = authHeader.split(' ')[1];
          try {
            const secret = this.configService.get<string>('JWT_SECRET');
            const payload = await this.jwtService.verifyAsync(token, { secret });
            if (payload) {
              activeUserId = payload.sub;
              activeUserRole = payload.role;
            }
          } catch (err) {
          }
        }
      }

      if (!activeUserId) {
        throw new BadRequestException('Bạn cần đăng nhập để truy cập bài tập của nhóm.');
      }

      const group = await this.prisma.group.findUnique({
        where: { id: groupId },
      });
      if (!group) {
        throw new NotFoundException('Nhóm/tổ chức không tồn tại.');
      }

      if (activeUserRole === 'STUDENT') {
        const membership = await this.prisma.groupMember.findUnique({
          where: {
            groupId_studentId: {
              groupId,
              studentId: activeUserId,
            },
          },
        });
        if (!membership) {
          throw new ForbiddenException('Bạn không phải là thành viên của nhóm/tổ chức này.');
        }
      } else if (activeUserRole === 'TEACHER') {
        if (group.createdById !== activeUserId) {
          throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
        }
      }
    }

    const defaultSubj = await this.prisma.subject.findFirst({
      where: { OR: [{ isDefault: true }, { code: 'DSA' }] },
    });
    const defaultSubjId = defaultSubj?.id || null;

    const where: any = {
      contestId: null,
      groupId: groupId || null,
    };

    if (includeLessonProblems !== 'true' && (!subjectId || subjectId === '' || subjectId === defaultSubjId)) {
      where.lessonId = null;
    }

    if (problemType && problemType !== '') {
      where.problemType = problemType;
    }

    if (subjectId && subjectId !== '') {
      const targetSubj = await this.prisma.subject.findUnique({ where: { id: subjectId } });
      if (targetSubj?.isDefault || targetSubj?.code === 'DSA') {
        where.OR = [
          { subjectId: subjectId },
          { subjectId: null },
        ];
      } else {
        where.subjectId = subjectId;
      }
    } else {
      if (defaultSubjId) {
        where.OR = [
          { subjectId: defaultSubjId },
          { subjectId: null },
        ];
      }
    }

    if (search) {
      if (where.OR) {
        where.AND = [
          { OR: where.OR },
          { OR: [{ id: { contains: search } }, { title: { contains: search } }] }
        ];
        delete where.OR;
      } else {
        where.OR = [
          { id: { contains: search } },
          { title: { contains: search } },
        ];
      }
    }

    if (category && category !== '') {
      where.category = category;
    }

    if (pointsStart || pointsEnd) {
      where.points = {};
      if (pointsStart) {
        where.points.gte = parseFloat(pointsStart);
      }
      if (pointsEnd) {
        where.points.lte = parseFloat(pointsEnd);
      }
    }

    const problems = await this.prisma.contestProblem.findMany({
      where,
    });

    const topicKeys = Object.keys(TOPIC_CONFIG);
    const getTopicInfo = (categoryStr: string | null | undefined, titleStr: string) => {
      const matched = getTopicIdsForProblem(categoryStr, titleStr);
      const primaryTopic = matched[0] || 'programming_cpp';
      const config = TOPIC_CONFIG[primaryTopic];
      const level = config ? config.level : 0;
      const topicIndex = topicKeys.indexOf(primaryTopic);
      return { level, topicIndex };
    };

    const enrichedProblems = problems.map(p => {
      const { level, topicIndex } = getTopicInfo(p.category, p.title);
      return {
        p,
        level,
        topicIndex,
      };
    });

    enrichedProblems.sort((a, b) => {
      if (a.level !== b.level) {
        return a.level - b.level;
      }
      if (a.topicIndex !== b.topicIndex) {
        return a.topicIndex - b.topicIndex;
      }
      const pointsA = a.p.points !== null && a.p.points !== undefined ? a.p.points : 1.0;
      const pointsB = b.p.points !== null && b.p.points !== undefined ? b.p.points : 1.0;
      if (pointsA !== pointsB) {
        return pointsA - pointsB;
      }
      const timeA = a.p.createdAt ? a.p.createdAt.getTime() : 0;
      const timeB = b.p.createdAt ? b.p.createdAt.getTime() : 0;
      return timeB - timeA;
    });

    const sortedProblems = enrichedProblems.map(item => item.p);

    let studentId: string | null = null;
    if (req) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        try {
          const secret = this.configService.get<string>('JWT_SECRET');
          const payload = await this.jwtService.verifyAsync(token, { secret });
          if (payload && payload.role === 'STUDENT') {
            studentId = payload.sub;
          }
        } catch (err) {
        }
      }
    }

    const solvedProblemIds = new Set<string>();
    const attemptedProblemIds = new Set<string>();
    if (studentId) {
      const [solvedSubmissions, solvedSessions, solvedScoreboards, solvedAiExercises] = await Promise.all([
        this.prisma.contestSubmission.findMany({
          where: {
            studentId,
            result: {
              OR: [
                { verdict: { in: ['AC', 'ACCEPTED', 'PASSED', 'ac', 'accepted'] } },
                { score: { gte: 80 } },
                { success: true },
              ],
            },
          },
          select: { problemId: true },
        }),
        this.prisma.studentProblemSession.findMany({
          where: {
            studentId,
            OR: [
              { isSolved: true },
              { verdict: { in: ['AC', 'ACCEPTED', 'PASSED', 'ac', 'accepted'] } },
              { score: { gte: 80 } },
            ],
          },
          select: { problemId: true },
        }),
        this.prisma.contestScoreboard.findMany({
          where: { studentId, isSolved: true },
          select: { problemId: true },
        }),
        this.prisma.aiInsertedExercise.findMany({
          where: { studentId, isCompleted: true },
          select: { id: true },
        }),
      ]);

      solvedSubmissions.forEach((sub) => solvedProblemIds.add(sub.problemId));
      solvedSessions.forEach((ses) => solvedProblemIds.add(ses.problemId));
      solvedScoreboards.forEach((sc) => solvedProblemIds.add(sc.problemId));
      solvedAiExercises.forEach((ai) => solvedProblemIds.add(ai.id));

      const allStudentSubmissions = await this.prisma.contestSubmission.findMany({
        where: { studentId },
        select: { problemId: true },
      });
      allStudentSubmissions.forEach((sub) => attemptedProblemIds.add(sub.problemId));
    }

    const uniqueAcScores = await this.prisma.contestSubmission.groupBy({
      by: ['problemId'],
      where: {
        contestId: null,
        problem: {
          groupId: groupId || null,
        },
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
      where: {
        contestId: null,
        problem: {
          groupId: groupId || null,
        },
      },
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

    return sortedProblems.map(p => {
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
        problemType: p.problemType,
        subjectId: p.subjectId,
        sqlInitScript: p.sqlInitScript,
        expectedOutputJson: p.expectedOutputJson,
        sqlSolutionQuery: p.expectedOutputJson,
        webTemplateCode: p.webTemplateCode,
        isSolved: solvedProblemIds.has(p.id),
        isAttempted: attemptedProblemIds.has(p.id),
        acCount: uniqueAcCount,
        acRate: `${acRate}%`,
        totalSubmissions: totalCount,
        hasEditorial: false,
      };
    });
  }

  @Get(':id/submissions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async getProblemSubmissions(
    @GetUser() user: any,
    @Param('id') problemId: string,
    @Query('studentId') targetStudentId?: string,
  ) {
    const studentId =
      (user.role === 'TEACHER' || user.role === 'ADMIN') && targetStudentId
        ? targetStudentId
        : user.sub;
    const submissions = await this.prisma.contestSubmission.findMany({
      where: { problemId, studentId },
      orderBy: { createdAt: 'desc' },
      include: { result: true },
    });
    return submissions;
  }

  @Post(':id/session/start')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async startProblemSession(
    @GetUser() user: any,
    @Param('id') problemId: string,
    @Body() body: { lessonId?: string },
  ) {
    const studentId = user.sub;
    const session = await this.problemsService.startOrResumeProblemSession(
      studentId,
      problemId,
      body.lessonId,
    );
    return { success: true, session };
  }

  @Post(':id/session/heartbeat')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async sendProblemSessionHeartbeat(
    @GetUser() user: any,
    @Param('id') problemId: string,
    @Body() body: { sessionId: string; durationSeconds: number },
  ) {
    const studentId = user.sub;
    const session = await this.problemsService.updateProblemSessionHeartbeat(
      studentId,
      body.sessionId,
      body.durationSeconds,
    );
    return { success: true, session };
  }

  @Post(':id/session/end')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async endProblemSession(
    @GetUser() user: any,
    @Param('id') problemId: string,
    @Body() body: { sessionId: string },
  ) {
    const studentId = user.sub;
    const session = await this.problemsService.endProblemSession(
      studentId,
      body.sessionId,
    );
    return { success: true, session };
  }

  @Get('teacher-sessions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('TEACHER', 'ADMIN')
  async getTeacherProblemSessions(
    @Query('subjectId') subjectId?: string,
    @Query('lessonId') lessonId?: string,
    @Query('problemId') problemId?: string,
  ) {
    const sessions = await this.problemsService.getTeacherProblemSessions(
      subjectId,
      lessonId,
      problemId,
    );
    return { success: true, sessions };
  }

  @Get('roadmap/config')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async getRoadmapConfig() {
    return {
      success: true,
      topics: Object.values(TOPIC_CONFIG).map(t => ({
        id: t.id,
        name: t.name,
        level: t.level,
        description: t.description,
        coreIdea: t.coreIdea,
        prerequisites: t.prerequisites,
        requiredPoints: t.requiredPoints,
        aliases: t.aliases,
        fallbackKeywords: t.fallbackKeywords,
        subtopics: t.subtopics || [],
      })),
      goals: TARGET_GOALS,
      coordinates: generateLayoutCoordinates(),
      dimensions: getGraphDimensions(),
    };
  }

  @Get('recommendations')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async getRecommendations(
    @GetUser() user: any,
    @Query('groupId') groupId?: string,
  ): Promise<RecommendationResponse> {
    const studentId = user.sub;
    this.logger.log(`Fetching personalized problem recommendations for Student ID: ${studentId} (GroupId: ${groupId})`);

    if (groupId) {
      const membership = await this.prisma.groupMember.findUnique({
        where: {
          groupId_studentId: {
            groupId,
            studentId,
          },
        },
      });
      if (!membership) {
        throw new ForbiddenException('Bạn không thuộc nhóm/tổ chức này.');
      }
    }

    const rawPublicProblems = await this.prisma.contestProblem.findMany({
      where: { 
        contestId: null,
        groupId: groupId || null,
        lessonId: null,
        problemType: 'ALGORITHM',
      },
    });

    const publicProblems = rawPublicProblems.filter(prob => {
      const cat = (prob.category || '').toLowerCase();
      const title = (prob.title || '').toLowerCase();
      if (cat.includes('web_fe') || cat.includes('html') || cat.includes('css') || cat.includes('sql') || cat.includes('web_frontend')) return false;
      if (title.includes('html') || title.includes('css') || title.includes('web frontend')) return false;
      return true;
    });

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        contestId: null,
        problem: {
          groupId: groupId || null,
          lessonId: null,
          problemType: 'ALGORITHM',
        },
      },
      include: {
        result: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    const problemsByTopic: Record<string, typeof publicProblems> = {};
    for (const topicId of Object.keys(TOPIC_CONFIG)) {
      problemsByTopic[topicId] = [];
    }

    for (const prob of publicProblems) {
      const topicIds = this.getTopicIdsForProblem(prob.category, prob.title);
      for (const topicId of topicIds) {
        if (problemsByTopic[topicId]) {
          problemsByTopic[topicId].push(prob);
        }
      }
    }

    const problemToTopics = new Map<string, string[]>();
    for (const [topicId, probs] of Object.entries(problemsByTopic)) {
      for (const prob of probs) {
        if (!problemToTopics.has(prob.id)) {
          problemToTopics.set(prob.id, []);
        }
        problemToTopics.get(prob.id)!.push(topicId);
      }
    }

    let isLatestSuccess = false;
    let latestTopicId: string | null = null;

    if (submissions.length > 0) {
      let lastValidSub: any = null;
      for (let i = submissions.length - 1; i >= 0; i--) {
        const sub = submissions[i];
        const verdict = sub.result?.verdict || '';
        if (verdict !== 'CE') {
          lastValidSub = sub;
          break;
        }
      }

      if (lastValidSub) {
        const verdict = lastValidSub.result?.verdict || '';
        isLatestSuccess = lastValidSub.result?.success === true || ['AC', 'ACCEPTED'].includes(verdict);
        const topicsForProblem = problemToTopics.get(lastValidSub.problemId) || [];
        latestTopicId = topicsForProblem[0] || null;
      }
    }

    const topicSubmissionsCount = new Map<string, number>();
    const topicWrongSubmissionsCount = new Map<string, number>();
    const topicFailuresMap = new Map<string, Map<string, { count: number; lastAttempt: Date }>>();
    const topicLastSubmission = new Map<string, { isAC: boolean; verdict: string; date: Date }>();

    for (const topicId of Object.keys(TOPIC_CONFIG)) {
      topicFailuresMap.set(topicId, new Map());
    }

    const problemStats = new Map<string, { isSolved: boolean; wrongAttemptsBeforeAC: number; lastSolvedAt: Date | null; lastAttemptAt: Date }>();

    for (const sub of submissions) {
      const pId = sub.problemId;
      if (!problemStats.has(pId)) {
        problemStats.set(pId, { isSolved: false, wrongAttemptsBeforeAC: 0, lastSolvedAt: null, lastAttemptAt: sub.createdAt });
      }
      const stats = problemStats.get(pId)!;
      stats.lastAttemptAt = sub.createdAt;

      const verdict = sub.result?.verdict || '';
      const isAC = sub.result?.success === true || ['AC', 'ACCEPTED'].includes(verdict);

      const topicsForProblem = problemToTopics.get(pId) || [];
      for (const topicId of topicsForProblem) {
        topicSubmissionsCount.set(topicId, (topicSubmissionsCount.get(topicId) || 0) + 1);
        
        if (verdict && verdict !== 'CE') {
          topicLastSubmission.set(topicId, { isAC, verdict, date: sub.createdAt });
        }

        if (!isAC && verdict && verdict !== 'CE') {
          topicWrongSubmissionsCount.set(topicId, (topicWrongSubmissionsCount.get(topicId) || 0) + 1);
          
          const innerMap = topicFailuresMap.get(topicId);
          if (innerMap) {
            const current = innerMap.get(verdict) || { count: 0, lastAttempt: sub.createdAt };
            current.count += 1;
            current.lastAttempt = sub.createdAt;
            innerMap.set(verdict, current);
          }
        }
      }

      if (stats.isSolved) {
        continue;
      }

      if (isAC) {
        stats.isSolved = true;
        stats.lastSolvedAt = sub.createdAt;
      } else {
        if (verdict && verdict !== 'CE') {
          stats.wrongAttemptsBeforeAC += 1;
        }
      }
    }

    const topicRecommendations: Record<string, TopicRecommendation & { 
      rawEngagementScore?: number; 
      decayedEngagementScore?: number; 
      solvedCount?: number; 
      attemptedCount?: number;
      totalSubmissions?: number;
      wrongSubmissions?: number;
      coverage?: number;
      competency?: number;
      readiness?: number;
      gap?: number;
      interest?: number;
      rootCauseTopics?: { id: string; name: string; mastery: number }[];
    }> = {};
    const memoLevels: Record<string, number> = {};

    const topicInterest: Record<string, number> = {};
    const topicReadiness: Record<string, number> = {};
    const topicPropagatedFrom: Record<string, string> = {};
    const topicPropagatedReasonType: Record<string, 'foundation_gap' | 'standard'> = {};

    for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
      const probs = problemsByTopic[topicId] || [];
      const hasProblems = probs.length > 0;
      const level = this.getTopicLevel(topicId, memoLevels);

      const innerMap = topicFailuresMap.get(topicId);
      const failureHistory: TopicFailure[] = [];
      if (innerMap) {
        for (const [verdict, val] of innerMap.entries()) {
          failureHistory.push({
            verdict,
            count: val.count,
            lastAttempt: val.lastAttempt,
          });
        }
      }

      if (!hasProblems) {
        topicRecommendations[topicId] = {
          id: topicId,
          name: config.name,
          level,
          mastery: 0.0,
          confidence: 0.0,
          unlocked: false,
          hasProblems: false,
          prerequisites: config.prerequisites,
          reason: 'Chưa có bài tập cho chủ đề này trong hệ thống.',
          lastSolvedAt: null,
          unlockSource: 'curriculum',
          coverage: 0.0,
          competency: 0.0,
          gap: 1.0,
          interest: 0.0,
          readiness: 0.0,
          rootCauseTopics: [],
          evidence: [],
          failureHistory,
          recommendationPriority: 0,
        };
        topicInterest[topicId] = 0;
        topicReadiness[topicId] = 0;
        continue;
      }

      let solvedCountInTopic = 0;
      let attemptedCountInTopic = 0;
      let decayedSolvedSum = 0;
      let decayedAttemptedSum = 0;
      let lastSolvedAt: Date | null = null;

      const subtopicPointsMap = new Map<string, number>();
      const configSubtopics = config.subtopics || [];
      const fallbackSubName = 'khác';
      configSubtopics.forEach(sub => subtopicPointsMap.set(sub.toLowerCase().trim(), 0));
      subtopicPointsMap.set(fallbackSubName, 0);

      const activeSubtopics = new Set<string>();
      for (const prob of probs) {
        const pSub = (prob.subtopic || '').toLowerCase().trim();
        let found = false;
        for (const subName of configSubtopics) {
          if (subName.toLowerCase().trim() === pSub) {
            activeSubtopics.add(subName.toLowerCase().trim());
            found = true;
            break;
          }
        }
        if (!found) {
          activeSubtopics.add(fallbackSubName);
        }
      }
      const activeCount = activeSubtopics.size;
      const capPerSubtopic = activeCount > 0 ? (config.requiredPoints / activeCount) : 0;

      for (const prob of probs) {
        const stats = problemStats.get(prob.id);
        if (stats) {
          attemptedCountInTopic += 1;
          const daysSinceAttempt = (Date.now() - stats.lastAttemptAt.getTime()) / (1000 * 60 * 60 * 24);
          decayedAttemptedSum += Math.exp(-daysSinceAttempt / 30.0);

          if (stats.isSolved) {
            solvedCountInTopic += 1;
            if (stats.lastSolvedAt) {
              const daysSinceSolve = (Date.now() - stats.lastSolvedAt.getTime()) / (1000 * 60 * 60 * 24);
              decayedSolvedSum += Math.exp(-daysSinceSolve / 30.0);
            }

            const successWeight = Math.max(0.3, 1.0 - stats.wrongAttemptsBeforeAC * 0.05);
            const diffWeight = prob.points !== undefined ? prob.points : 1.0;
            const contribution = diffWeight * successWeight;

            const pSub = (prob.subtopic || '').toLowerCase().trim();
            let matchedSubName = fallbackSubName;
            for (const subName of configSubtopics) {
              if (subName.toLowerCase().trim() === pSub) {
                matchedSubName = subName.toLowerCase().trim();
                break;
              }
            }
            subtopicPointsMap.set(matchedSubName, (subtopicPointsMap.get(matchedSubName) || 0) + contribution);

            if (!lastSolvedAt || (stats.lastSolvedAt && stats.lastSolvedAt > lastSolvedAt)) {
              lastSolvedAt = stats.lastSolvedAt;
            }
          }
        }
      }

      let totalScoreEarned = 0;
      for (const [subName, score] of subtopicPointsMap.entries()) {
        if (activeSubtopics.has(subName)) {
          totalScoreEarned += Math.min(score, capPerSubtopic);
        }
      }

      const coverage = config.requiredPoints > 0 ? Math.min(1.0, totalScoreEarned / config.requiredPoints) : 0.0;
      const competency = attemptedCountInTopic > 0 ? (solvedCountInTopic / attemptedCountInTopic) : 0.0;
      const mastery = attemptedCountInTopic > 0 ? (0.5 * coverage + 0.5 * competency) : 0.0;
      
      const submissionConfidence = 1.0 - Math.exp(-attemptedCountInTopic / 10.0);
      const coverageConfidence = coverage >= 1.0 ? 0.85 : (coverage >= 0.7 ? 0.70 : coverage * 0.65);
      const confidence = Math.max(submissionConfidence, coverageConfidence);

      const rawEngagementScore = solvedCountInTopic * 3 + (attemptedCountInTopic - solvedCountInTopic);
      const decayedEngagementScore = decayedSolvedSum * 3 + (decayedAttemptedSum - decayedSolvedSum);
      const finalEngagementScore = Math.max(0, decayedEngagementScore);

      const logNormalize = (score: number): number => {
        return Math.min(1.0, Math.log1p(score) / Math.log1p(10));
      };

      const interest = logNormalize(finalEngagementScore);
      const gap = 1.0 - (mastery * confidence);

      topicInterest[topicId] = interest;

      const evidence: string[] = [];
      if (solvedCountInTopic > 0) {
        evidence.push('direct_practice');
      }

      topicRecommendations[topicId] = {
        id: topicId,
        name: config.name,
        level,
        mastery,
        confidence,
        unlocked: false,
        hasProblems: true,
        prerequisites: config.prerequisites,
        reason: '',
        lastSolvedAt,
        unlockSource: 'curriculum',
        rawEngagementScore,
        decayedEngagementScore,
        solvedCount: solvedCountInTopic,
        attemptedCount: attemptedCountInTopic,
        totalSubmissions: topicSubmissionsCount.get(topicId) || 0,
        wrongSubmissions: topicWrongSubmissionsCount.get(topicId) || 0,
        coverage,
        competency,
        gap,
        interest,
        readiness: 0.0,
        rootCauseTopics: [],
        evidence,
        failureHistory,
        recommendationPriority: 0,
      };
    }

    const propagateEvidence = (topicId: string, distance: number, visited = new Set<string>()) => {
      if (visited.has(topicId)) return;
      visited.add(topicId);

      const config = TOPIC_CONFIG[topicId];
      if (!config) return;

      for (const pre of config.prerequisites) {
        const preRec = topicRecommendations[pre.topicId];
        if (preRec) {
          if (!preRec.evidence.includes('descendant_inference')) {
            preRec.evidence.push('descendant_inference');
          }
          const confidenceBoost = Math.max(0.3, 0.85 - (distance - 1) * 0.10);
          if (confidenceBoost > preRec.confidence) {
            preRec.confidence = confidenceBoost;
          }
          propagateEvidence(pre.topicId, distance + 1, visited);
        }
      }
    };

    const sortedTopicIdsForInference = Object.keys(TOPIC_CONFIG).sort((a, b) => {
      const levelA = topicRecommendations[a]?.level || 0;
      const levelB = topicRecommendations[b]?.level || 0;
      return levelB - levelA;
    });

    for (const topicId of sortedTopicIdsForInference) {
      const rec = topicRecommendations[topicId];
      const effectiveMastery = rec.mastery * rec.confidence;
      if (effectiveMastery >= 0.70) {
        propagateEvidence(topicId, 1);
      }
    }

    for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
      const rec = topicRecommendations[topicId];
      if (!rec || !rec.hasProblems) continue;

      if (config.prerequisites.length === 0) {
        topicReadiness[topicId] = 1.0;
        rec.readiness = 1.0;
        continue;
      }

      let sumPrereqMastery = 0;
      for (const pre of config.prerequisites) {
        const preRec = topicRecommendations[pre.topicId];
        const hasDescendantInference = preRec?.evidence.includes('descendant_inference');
        const effectiveMastery = hasDescendantInference ? 1.0 : (preRec ? preRec.mastery * preRec.confidence : 0.0);
        sumPrereqMastery += effectiveMastery;
      }
      const avgPrereqMastery = sumPrereqMastery / config.prerequisites.length;
      topicReadiness[topicId] = avgPrereqMastery;
      rec.readiness = avgPrereqMastery;
    }

    for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
      const rec = topicRecommendations[topicId];
      if (!rec || !rec.hasProblems) continue;

      if (config.prerequisites.length === 0) {
        rec.unlocked = true;
        rec.reason = 'Chủ đề cơ sở, đã sẵn sàng để học.';
        continue;
      }

      let allPrereqsMet = true;
      const unmetPrereqs: string[] = [];
      const metPrereqsDetails: string[] = [];

      for (const pre of config.prerequisites) {
        const preRec = topicRecommendations[pre.topicId];
        const preConfig = TOPIC_CONFIG[pre.topicId];
        const hasDescendantInference = preRec.evidence.includes('descendant_inference');
        const effectiveMastery = hasDescendantInference ? 1.0 : (preRec.mastery * preRec.confidence);
        
        if (preRec.hasProblems && !hasDescendantInference && effectiveMastery < pre.minMastery) {
          allPrereqsMet = false;
          unmetPrereqs.push(`${preConfig.name} (hiệu dụng hiện tại: ${Math.round(effectiveMastery * 100)}% / yêu cầu: ${Math.round(pre.minMastery * 100)}%)`);
        } else if (preRec.hasProblems) {
          metPrereqsDetails.push(`${preConfig.name} (hiệu dụng: ${Math.round(effectiveMastery * 100)}%)`);
        }
      }

      const isInterested = (rec.attemptedCount || 0) > 0;

      if (allPrereqsMet) {
        rec.unlocked = true;
        rec.unlockSource = 'curriculum';
        if (metPrereqsDetails.length > 0) {
          rec.reason = `Bạn đã mở khóa chủ đề này vì đạt độ thành thạo hiệu dụng yêu cầu ở các chủ đề tiên quyết: ${metPrereqsDetails.join(', ')}.`;
        } else {
          rec.reason = 'Sẵn sàng học tập.';
        }
      } else if (isInterested) {
        rec.unlocked = true;
        rec.unlockSource = 'adaptive';
        rec.reason = (rec.solvedCount || 0) > 0
          ? `Chủ đề này đã được mở khóa thích ứng vì bạn đã hoàn thành bài tập trong chủ đề.`
          : `Chủ đề này đã được mở khóa thích ứng vì bạn đang luyện tập tích cực trong chủ đề.`;
      } else {
        rec.unlocked = false;
        rec.unlockSource = 'curriculum';
        rec.reason = `Cần đạt độ thành thạo hiệu dụng yêu cầu ở các chủ đề tiên quyết: ${unmetPrereqs.join(', ')}.`;
      }
    }

    const unlockPrerequisites = (topicId: string, visited = new Set<string>()) => {
      if (visited.has(topicId)) return;
      visited.add(topicId);

      const config = TOPIC_CONFIG[topicId];
      if (!config) return;
      for (const pre of config.prerequisites) {
        const preRec = topicRecommendations[pre.topicId];
        if (preRec) {
          if (!preRec.unlocked) {
            preRec.unlocked = true;
            preRec.unlockSource = 'adaptive';
            preRec.reason = `Chủ đề này đã được mở khóa thích ứng để hỗ trợ chủ đề "${config.name}" mà bạn đang học.`;
          }
          unlockPrerequisites(pre.topicId, visited);
        }
      }
    };

    for (const [topicId, rec] of Object.entries(topicRecommendations)) {
      if (rec.unlocked && rec.unlockSource === 'adaptive') {
        unlockPrerequisites(topicId);
      }
    }

    const propagateNeedAndInterest = (
      topicId: string, 
      parentInterest: number, 
      parentGap: number, 
      sourceTopicName: string, 
      visited = new Set<string>()
    ) => {
      if (visited.has(topicId)) return;
      visited.add(topicId);

      const config = TOPIC_CONFIG[topicId];
      if (!config) return;

      for (const pre of config.prerequisites) {
        const preRec = topicRecommendations[pre.topicId];
        if (!preRec) continue;

        const propagationStrength = 1.0 - preRec.mastery;

        if (propagationStrength > 0.05) {
          const propagatedInterest = parentInterest * propagationStrength * 0.85;

          if (propagatedInterest > (topicInterest[pre.topicId] ?? 0)) {
            topicInterest[pre.topicId] = propagatedInterest;
            topicPropagatedFrom[pre.topicId] = sourceTopicName;
            topicPropagatedReasonType[pre.topicId] = 'foundation_gap';
          }

          propagateNeedAndInterest(pre.topicId, propagatedInterest, preRec.gap || 1.0, sourceTopicName, visited);
        }
      }
    };

    for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
      const rec = topicRecommendations[topicId];
      if (!rec || !rec.hasProblems) continue;

      if ((rec.attemptedCount || 0) > 0 && rec.mastery < 0.4) {
        propagateNeedAndInterest(topicId, Math.max(rec.interest || 0.0, 0.8), rec.gap || 1.0, config.name);
      }
    }

    for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
      const rec = topicRecommendations[topicId];
      if (!rec || !rec.hasProblems) continue;

      if ((rec.attemptedCount || 0) > 0 && rec.mastery < 0.4) {
        const weakPrereqs: { id: string; name: string; mastery: number }[] = [];

        for (const pre of config.prerequisites) {
          const preRec = topicRecommendations[pre.topicId];
          const hasDescendantInference = preRec?.evidence.includes('descendant_inference');
          const effectiveMastery = hasDescendantInference ? 1.0 : (preRec ? preRec.mastery * preRec.confidence : 0.0);
          if (preRec && effectiveMastery < 0.7) {
            weakPrereqs.push({
              id: pre.topicId,
              name: preRec.name,
              mastery: Math.round(preRec.mastery * 100),
            });
          }
        }

        weakPrereqs.sort((a, b) => a.mastery - b.mastery);
        rec.rootCauseTopics = weakPrereqs;
      } else {
        rec.rootCauseTopics = [];
      }
    }

    const backtrackBoost = new Map<string, number>();
    
    const applyBacktrack = (topicId: string, boostAmount: number, visited = new Set<string>()) => {
      if (visited.has(topicId)) return;
      visited.add(topicId);
      
      const config = TOPIC_CONFIG[topicId];
      if (!config) return;
      
      const uncompletedPrereqs = config.prerequisites.filter(pre => {
        const preRec = topicRecommendations[pre.topicId];
        const hasDescendantInference = preRec?.evidence.includes('descendant_inference');
        const effectiveMastery = hasDescendantInference ? 1.0 : (preRec ? preRec.mastery * preRec.confidence : 0.0);
        return effectiveMastery < 0.70;
      });
      
      if (uncompletedPrereqs.length > 0) {
        const share = boostAmount / uncompletedPrereqs.length;
        for (const pre of uncompletedPrereqs) {
          backtrackBoost.set(pre.topicId, (backtrackBoost.get(pre.topicId) || 0) + share);
          
          const lastSub = topicLastSubmission.get(pre.topicId);
          const preRec = topicRecommendations[pre.topicId];
          const isPreFailed = lastSub && !lastSub.isAC && preRec && preRec.mastery < 0.70;
          if (isPreFailed) {
            applyBacktrack(pre.topicId, share, visited);
          }
        }
      } else {
        backtrackBoost.set('arrays', (backtrackBoost.get('arrays') || 0) + boostAmount);
      }
    };
    
    for (const [topicId, rec] of Object.entries(topicRecommendations)) {
      const lastSub = topicLastSubmission.get(topicId);
      const isFailed = lastSub && !lastSub.isAC && rec.mastery < 0.70;
      if (isFailed && rec.unlocked) {
        applyBacktrack(topicId, 10.0);
      }
    }

    for (const [topicId, rec] of Object.entries(topicRecommendations)) {
      if (!rec.hasProblems) {
        rec.recommendationPriority = -100;
        continue;
      }
      if (!rec.unlocked) {
        rec.recommendationPriority = -50;
        continue;
      }

      const hasDescendantInference = rec.evidence.includes('descendant_inference');
      const effectiveMastery = hasDescendantInference ? 1.0 : (rec.mastery * rec.confidence);
      
      const readiness = topicReadiness[topicId] ?? 0.0;
      const interest = topicInterest[topicId] ?? 0.0;
      
      let priority = (1.0 - effectiveMastery) * 0.5 + readiness * 0.3 + interest * 0.2;
      
      priority += backtrackBoost.get(topicId) || 0.0;
      
      const lastSub = topicLastSubmission.get(topicId);
      const isFailed = lastSub && !lastSub.isAC && rec.mastery < 0.70;
      if (isFailed) {
        priority -= 3.0;
      }

      if (latestTopicId) {
        if (isLatestSuccess) {
          if (topicId === latestTopicId) {
            priority += 25.0;
          }
        } else {
          if (topicId === latestTopicId) {
            const wrongCount = topicWrongSubmissionsCount.get(latestTopicId) || 0;
            if (wrongCount > 5) {
              priority -= 50.0;
            } else {
              priority += 10.0;
            }
          }
          
          const failedConfig = TOPIC_CONFIG[latestTopicId];
          if (failedConfig && failedConfig.prerequisites.some(pre => pre.topicId === topicId)) {
            const wrongCount = topicWrongSubmissionsCount.get(latestTopicId) || 0;
            if (wrongCount > 5) {
              priority += 25.0;
            } else {
              priority += 15.0;
            }
          }
        }
      }
      
      rec.recommendationPriority = priority;
    }

    let maxSolvedPoints = 0.0;
    for (const [probId, stats] of problemStats.entries()) {
      if (stats.isSolved) {
        const prob = publicProblems.find(p => p.id === probId);
        if (prob && prob.points !== undefined) {
          maxSolvedPoints = Math.max(maxSolvedPoints, prob.points);
        }
      }
    }

    const candidateProblems: RecommendedProblem[] = [];

    for (const [topicId, rec] of Object.entries(topicRecommendations)) {
      if (!rec.unlocked || !rec.hasProblems) {
        continue;
      }

      const probs = problemsByTopic[topicId] || [];
      for (const prob of probs) {
        const stats = problemStats.get(prob.id);
        const isSolved = stats?.isSolved || false;
        
        if (isSolved) {
          continue;
        }

        const isAttempted = stats !== undefined;
        const diffWeight = prob.points !== undefined ? prob.points : 1.0;
        let targetDiff = 1.0;
        if (rec.mastery >= 0.7) {
          targetDiff = 2.0;
        } else if (rec.mastery >= 0.3) {
          targetDiff = 1.5;
        }

        if (latestTopicId && latestTopicId === topicId && !isLatestSuccess) {
          targetDiff = 1.0;
        }

        let diffPenalty = Math.abs(diffWeight - targetDiff);
        if (prob.points !== undefined && prob.points <= maxSolvedPoints) {
          diffPenalty = 0.0;
        }

        let priorityScore = 15.0 * rec.recommendationPriority - 3.0 * diffPenalty;

        if (isAttempted) {
          priorityScore += 5.0;
        }

        const propagatedFrom = topicPropagatedFrom[topicId];
        const reasonType = topicPropagatedReasonType[topicId];
        let reason = '';
        if (isAttempted) {
          reason = `Bài tập bạn đã thử sức nhưng chưa thành công. Hãy thử giải lại sau khi đã ôn tập.`;
        } else if (reasonType === 'foundation_gap' && propagatedFrom) {
          reason = `Chủ đề này là nền tảng của "${propagatedFrom}", cần củng cố vì bạn đang gặp khó khăn với tỷ lệ giải thành công thấp ở "${propagatedFrom}".`;
        } else if (rec.mastery < 0.05) {
          reason = `Chủ đề mới "${rec.name}" vừa được mở khóa thích ứng. Hãy làm thử bài tập giới thiệu này.`;
        } else if (rec.mastery < 0.3) {
          reason = `Bài tập cơ bản chủ đề "${rec.name}" để rèn luyện lại sau nhiều lần chưa tối ưu thành công.`;
        } else if (rec.mastery < 0.7) {
          reason = `Bài tập trung bình để nâng cao độ thành thạo chủ đề "${rec.name}".`;
        } else {
          reason = `Bài tập nâng cao giúp bạn làm chủ hoàn toàn chủ đề "${rec.name}".`;
        }

        candidateProblems.push({
          id: prob.id,
          title: prob.title,
          category: prob.category || 'Chưa phân loại',
          points: prob.points,
          acCount: 0,
          totalSubmissions: 0,
          isAttempted,
          priorityScore,
          reason,
        });
      }
    }

    candidateProblems.sort((a, b) => b.priorityScore - a.priorityScore);
    const selectedRecs = candidateProblems.slice(0, 5);

    if (selectedRecs.length > 0) {
      const recIds = selectedRecs.map(r => r.id);
      
      const uniqueAcScores = await this.prisma.contestSubmission.groupBy({
        by: ['problemId'],
        where: {
          problemId: { in: recIds },
          contestId: null,
          result: {
            verdict: { in: ['AC', 'ACCEPTED'] },
          },
        },
        _count: {
          studentId: true,
        },
      });

      const totalSubmissions = await this.prisma.contestSubmission.groupBy({
        by: ['problemId'],
        where: {
          problemId: { in: recIds },
          contestId: null,
        },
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

      selectedRecs.forEach(r => {
        r.acCount = acCountMap.get(r.id) || 0;
        r.totalSubmissions = totalSubMap.get(r.id) || 0;
      });
    }

    let currentTopic: NextTopic | null = null;
    let recommendedTopic: NextTopic | null = null;
    let nextUnlockTopic: NextTopic | null = null;

    const allUnlockedCandidates = Object.values(topicRecommendations)
      .filter(rec => rec.unlocked && rec.hasProblems);

    const inProgressCandidates = allUnlockedCandidates
      .filter(rec => rec.mastery < 0.80)
      .sort((a, b) => {
        if (a.level !== b.level) return a.level - b.level;
        return b.recommendationPriority - a.recommendationPriority;
      });

    const topCandidate = inProgressCandidates.length > 0
      ? inProgressCandidates[0]
      : (allUnlockedCandidates.sort((a, b) => b.level - a.level)[0] || null);

    if (topCandidate) {
      const hasDescendantInference = topCandidate.evidence.includes('descendant_inference');
      const progress = hasDescendantInference ? 100 : Math.round(topCandidate.mastery * topCandidate.confidence * 100);
      
      const lastSub = topicLastSubmission.get(topCandidate.id);
      const isFailed = lastSub && !lastSub.isAC && topCandidate.mastery < 0.70;
      
      let reason = `Đề xuất tiêu điểm dựa trên độ sẵn sàng học tập và mối quan tâm của bạn (Độ thành thạo: ${progress}%).`;
      if (isFailed) {
        reason = `Bạn vừa gặp thử thách (lỗi ${lastSub.verdict}) ở chủ đề này. Hãy củng cố kiến thức nền tảng của nó để vượt qua.`;
      } else if (backtrackBoost.has(topCandidate.id)) {
        reason = `Được đề xuất củng cố nền tảng để hỗ trợ chủ đề nâng cao mà bạn vừa thử sức chưa thành công.`;
      } else if (progress === 0) {
        reason = `Bắt đầu học chủ đề này để mở rộng kiến thức thuật toán của bạn.`;
      }
      
      currentTopic = {
        id: topCandidate.id,
        name: topCandidate.name,
        reason,
      };
    }

    if (selectedRecs.length > 0) {
      const topProb = selectedRecs[0];
      const matchedTopicId = this.getTopicIdsForProblem(topProb.category, topProb.title)[0];
      const recTopic = topicRecommendations[matchedTopicId];
      if (recTopic) {
        recommendedTopic = {
          id: recTopic.id,
          name: recTopic.name,
          reason: `Bài tập của chủ đề này đang có điểm ưu tiên cao nhất cho bạn.`,
        };
      }
    }

    let closestLocked: { id: string; name: string; distance: number; unmetName: string } | null = null;

    for (const [topicId, rec] of Object.entries(topicRecommendations)) {
      if (!rec.unlocked && rec.hasProblems) {
        const config = TOPIC_CONFIG[topicId];
        let totalDist = 0;
        let count = 0;
        let firstUnmetName = '';

        for (const pre of config.prerequisites) {
          const preRec = topicRecommendations[pre.topicId];
          const preConfig = TOPIC_CONFIG[pre.topicId];
          const hasDescendantInference = preRec.evidence.includes('descendant_inference');
          const effectiveMastery = hasDescendantInference ? 1.0 : preRec.mastery * preRec.confidence;
          if (effectiveMastery < pre.minMastery) {
            totalDist += (pre.minMastery - effectiveMastery);
            if (!firstUnmetName) {
              firstUnmetName = preConfig ? preConfig.name : '';
            }
          }
          count += 1;
        }

        const avgDist = count > 0 ? totalDist / count : 1.0;
        if (!closestLocked || avgDist < closestLocked.distance) {
          closestLocked = { id: topicId, name: rec.name, distance: avgDist, unmetName: firstUnmetName };
        }
      }
    }

    if (closestLocked) {
      nextUnlockTopic = {
        id: closestLocked.id,
        name: closestLocked.name,
        reason: `Cần tập trung nâng cao độ thành thạo ở chủ đề "${closestLocked.unmetName}" để mở khóa chủ đề này.`,
      };
    }

    const insights: any[] = [];
    let hasGapInsight = false;

    for (const [topicId, rec] of Object.entries(topicRecommendations)) {
      const config = TOPIC_CONFIG[topicId];
      if (!config || !rec.hasProblems) continue;

      const readiness = topicReadiness[topicId] ?? 0;
      const interest = topicInterest[topicId] ?? 0;
      const mastery = rec.mastery;

      if (interest > 0.7 && readiness < 0.5 && rec.rootCauseTopics && rec.rootCauseTopics.length > 0) {
        const rootCausesStr = rec.rootCauseTopics.map(p => `${p.name} (${p.mastery}%)`).join(', ');
        insights.push({
          type: 'foundation_gap',
          priority: 100,
          title: `Bạn đang học vượt lộ trình (${config.name})`,
          message: `Bạn đang rất quan tâm chủ đề "${config.name}", tuy nhiên các nền tảng tiên quyết hiện còn yếu, cụ thể là: ${rootCausesStr}. Tập trung củng cố lại các nền tảng này sẽ giúp bạn giải toán vững chắc hơn.`,
          relatedTopics: rec.rootCauseTopics.map(p => p.id),
          missingPrerequisites: rec.rootCauseTopics.map(p => ({
            topicId: p.id,
            name: p.name,
            mastery: p.mastery,
          })),
        });
        hasGapInsight = true;
      }

      const wrongSubmissions = rec.wrongSubmissions ?? 0;
      const lastSub = topicLastSubmission.get(topicId);
      const isCurrentlyFailed = !lastSub || !lastSub.isAC;
      const hasSolvedProblemsInTopic = (rec.solvedCount || 0) > 0;

      if (wrongSubmissions >= 3 && mastery < 0.50 && isCurrentlyFailed && !hasSolvedProblemsInTopic) {
        const missingPrereqsList = (rec.rootCauseTopics || []).map(p => ({
          topicId: p.id,
          name: p.name,
          mastery: p.mastery,
        }));
        
        let message = `Bạn đã thử sức nhiều lần ở chủ đề "${config.name}" nhưng kết quả chưa như mong muốn. Hãy thử ôn tập hoặc tập trung giải quyết các bài tập cấp độ Dễ của chủ đề này nhé!`;
        if (missingPrereqsList.length > 0) {
          const prereqNames = missingPrereqsList.map(p => p.name).join(', ');
          message = `Bạn đang gặp khó khăn ở chủ đề nâng cao "${config.name}". Hãy củng cố lại kiến thức về "${prereqNames}" trước khi tiếp tục làm bài ở chủ đề này.`;
        }

        insights.push({
          type: 'struggling',
          priority: 90,
          title: `Cảnh báo học tập ở ${config.name}`,
          message,
          relatedTopics: [topicId, ...missingPrereqsList.map(p => p.topicId)],
        });
      }

      if (mastery >= 0.8) {
        insights.push({
          type: 'milestone',
          priority: 50,
          title: `Đã chinh phục ${config.name}!`,
          message: `Chúc mừng bạn đã hoàn thành xuất sắc mục tiêu của chủ đề "${config.name}" với độ thành thạo đạt ${Math.round(mastery * 100)}%! Sẵn sàng thử sức với các chủ đề cao hơn.`,
          relatedTopics: [topicId],
        });
      }
    }

    if (!hasGapInsight) {
      for (const [topicId, rec] of Object.entries(topicRecommendations)) {
        const config = TOPIC_CONFIG[topicId];
        const readiness = topicReadiness[topicId] ?? 0;
        const interest = topicInterest[topicId] ?? 0;
        if (interest > 0.7 && readiness >= 0.5 && rec.mastery < 0.8) {
          insights.push({
            type: 'interest',
            priority: 30,
            title: `Mối quan tâm nổi bật: ${config.name}`,
            message: `Hệ thống ghi nhận bạn đang tập trung cao độ vào chủ đề "${config.name}". Chúng tôi sẽ ưu tiên đề xuất thêm các bài toán thuộc chủ đề này để giúp bạn bứt phá.`,
            relatedTopics: [topicId],
          });
          break;
        }
      }
    }

    if (insights.length === 0) {
      insights.push({
        type: 'milestone',
        priority: 50,
        title: 'Tiến độ học tập ổn định',
        message: 'Bạn đang đi đúng lộ trình học tập được đề xuất. Hãy tiếp tục giải quyết các bài tập gợi ý tiếp theo để mở khóa các đỉnh cao mới!',
        relatedTopics: ['arrays'],
      });
    }

    insights.sort((a, b) => b.priority - a.priority);
    const selectedInsights = insights.slice(0, 3);

    const cleanedTopics = Object.values(topicRecommendations).map(t => {
      const { rawEngagementScore, decayedEngagementScore, ...rest } = t;
      return rest;
    });

    const graphNodes: KnowledgeNode[] = Object.keys(TOPIC_CONFIG).map(topicId => {
      const config = TOPIC_CONFIG[topicId];
      const level = topicRecommendations[topicId]?.level || 1;
      return {
        id: topicId,
        name: config.name,
        level,
      };
    });

    const graphEdges: KnowledgeEdge[] = [];
    for (const [topicId, config] of Object.entries(TOPIC_CONFIG)) {
      for (const pre of config.prerequisites) {
        graphEdges.push({
          from: pre.topicId,
          to: topicId,
          type: 'prerequisite',
        });
      }
      
      if (topicId === 'deque_monotonic') {
        graphEdges.push({
          from: 'stack_queue',
          to: 'deque_monotonic',
          type: 'related',
        });
      }
      if (topicId === 'segment_tree') {
        graphEdges.push({
          from: 'fenwick_tree',
          to: 'segment_tree',
          type: 'frequently_confused',
        });
      }
    }

    return {
      success: true,
      topics: cleanedTopics,
      recommendations: selectedRecs,
      currentTopic,
      recommendedTopic,
      nextUnlockTopic,
      insights: selectedInsights,
      graph: {
        nodes: graphNodes,
        edges: graphEdges,
      },
    };
  }

  @Get('leaderboard')
  async getPracticeLeaderboard() {
    this.logger.log('Fetching practice leaderboard.');

    const students = await this.prisma.student.findMany({
      select: {
        id: true,
        name: true,
        sbd: true,
        class: true,
        school: true,
      },
    });

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        contestId: null,
      },
      select: {
        studentId: true,
        problemId: true,
        status: true,
        createdAt: true,
        result: {
          select: {
            verdict: true,
            runtimeMs: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    const studentStats = new Map<string, {
      solvedProblems: Set<string>;
      problemBestRuntime: Map<string, number>;
      totalAttempts: number;
      lastSolvedAt: Date | null;
    }>();

    for (const student of students) {
      studentStats.set(student.id, {
        solvedProblems: new Set<string>(),
        problemBestRuntime: new Map<string, number>(),
        totalAttempts: 0,
        lastSolvedAt: null,
      });
    }

    for (const sub of submissions) {
      let stats = studentStats.get(sub.studentId);
      if (!stats) {
        stats = {
          solvedProblems: new Set<string>(),
          problemBestRuntime: new Map<string, number>(),
          totalAttempts: 0,
          lastSolvedAt: null,
        };
        studentStats.set(sub.studentId, stats);
      }

      stats.totalAttempts++;

      const isAC = sub.result?.verdict === 'ACCEPTED';
      if (isAC) {
        stats.solvedProblems.add(sub.problemId);
        stats.lastSolvedAt = sub.createdAt;

        if (sub.result && typeof sub.result.runtimeMs === 'number') {
          const currentBest = stats.problemBestRuntime.get(sub.problemId);
          if (currentBest === undefined || sub.result.runtimeMs < currentBest) {
            stats.problemBestRuntime.set(sub.problemId, sub.result.runtimeMs);
          }
        }
      }
    }

    const leaderboard = students
      .map(student => {
        const stats = studentStats.get(student.id)!;
        
        let totalRuntimeMs = 0;
        stats.problemBestRuntime.forEach(runtime => {
          totalRuntimeMs += runtime;
        });

        const solvedCount = stats.solvedProblems.size;
        const avgRuntimeMs = solvedCount > 0 ? Math.round(totalRuntimeMs / solvedCount) : 0;

        return {
          id: student.id,
          name: student.name,
          sbd: student.sbd,
          solvedCount,
          totalAttempts: stats.totalAttempts,
          avgRuntimeMs,
          lastSolvedAt: stats.lastSolvedAt,
        };
      })
      .filter(item => item.totalAttempts > 0);

    leaderboard.sort((a, b) => {
      if (a.solvedCount !== b.solvedCount) {
        return b.solvedCount - a.solvedCount;
      }

      if (a.lastSolvedAt && b.lastSolvedAt) {
        const timeA = a.lastSolvedAt.getTime();
        const timeB = b.lastSolvedAt.getTime();
        if (timeA !== timeB) return timeA - timeB;
      } else if (a.lastSolvedAt) {
        return -1;
      } else if (b.lastSolvedAt) {
        return 1;
      }

      if (a.avgRuntimeMs !== b.avgRuntimeMs) {
        return a.avgRuntimeMs - b.avgRuntimeMs;
      }

      return a.totalAttempts - b.totalAttempts;
    });

    return {
      success: true,
      leaderboard: leaderboard.map((item, idx) => ({
        rank: idx + 1,
        ...item,
      })),
    };
  }

  @Get(':id')
  async getPublicProblemDetail(@Param('id') id: string) {
    this.logger.log(`Fetching details for public problem ID: ${id}`);

    const problem = await this.prisma.contestProblem.findFirst({
      where: { id, contestId: null },
      include: {
        testCases: {
          where: { isSample: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!problem) {
      const aiExercise = await this.prisma.aiInsertedExercise.findUnique({
        where: { id },
      });

      if (aiExercise) {
        const sampleInput = aiExercise.sampleInput || '';
        const sampleOutput = aiExercise.sampleOutput || '';
        return {
          success: true,
          problem: {
            id: aiExercise.id,
            title: aiExercise.title,
            description: aiExercise.description || 'Bài tập bổ trợ cá nhân hóa do AI Agent khởi tạo.',
            category: aiExercise.knowledgeTag || 'Bài tập bổ trợ AI',
            difficulty: aiExercise.difficulty || 'EASY',
            timeLimitMs: 1000,
            memoryLimitMb: 256,
            points: 1.0,
            isAiInserted: true,
            isSolved: aiExercise.isCompleted,
            testCases: sampleInput || sampleOutput ? [
              {
                id: `tc_${aiExercise.id}`,
                input: sampleInput,
                expectedOutput: sampleOutput,
                isSample: true,
              }
            ] : []
          },
        };
      }

      const bankProblem = await this.prisma.remedialProblemBank.findUnique({
        where: { id },
      });

      if (bankProblem) {
        let sampleTestCases: any[] = [];
        if (bankProblem.testCasesJson) {
          try {
            const parsed = JSON.parse(bankProblem.testCasesJson);
            if (Array.isArray(parsed)) {
              sampleTestCases = parsed.slice(0, 3).map((tc: any, idx: number) => ({
                id: `tc_bank_${bankProblem.id}_${idx}`,
                input: tc.input || '',
                expectedOutput: tc.expectedOutput || tc.output || '',
                isSample: true,
              }));
            }
          } catch {}
        }

        if (sampleTestCases.length === 0 && (bankProblem.sampleInput || bankProblem.sampleOutput)) {
          sampleTestCases = [
            {
              id: `tc_bank_${bankProblem.id}`,
              input: bankProblem.sampleInput || '',
              expectedOutput: bankProblem.sampleOutput || '',
              isSample: true,
            },
          ];
        }

        return {
          success: true,
          problem: {
            id: bankProblem.id,
            title: bankProblem.title,
            description: bankProblem.description || 'Bài tập bổ trợ củng cố kỹ năng từ Kho Bổ Sung.',
            category: bankProblem.skillTag,
            subtopic: bankProblem.skillTag,
            difficulty: bankProblem.difficulty || 'EASY',
            timeLimitMs: bankProblem.timeLimitMs || 1000,
            memoryLimitMb: bankProblem.memoryLimitMb || 256,
            points: 100,
            isRemedialBank: true,
            testCases: sampleTestCases,
          },
        };
      }

      throw new NotFoundException('Bài toán không tồn tại hoặc không phải là bài tập công khai.');
    }

    return {
      success: true,
      problem,
    };
  }

  @Get(':id/submissions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async getStudentSubmissions(@GetUser() user: any, @Param('id') problemId: string) {
    const studentId = user.sub;
    this.logger.log(`Student ID: ${studentId} fetching submissions for public problem ID: ${problemId}`);

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        problemId,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        result: true,
      },
    });

    return submissions;
  }

  private getTopicLevel(topicId: string, memoLevels: Record<string, number> = {}): number {
    if (memoLevels[topicId]) return memoLevels[topicId];
    const config = TOPIC_CONFIG[topicId];
    if (!config || config.prerequisites.length === 0) {
      memoLevels[topicId] = 1;
      return 1;
    }
    const maxPrereqLevel = Math.max(...config.prerequisites.map(p => this.getTopicLevel(p.topicId, memoLevels)));
    memoLevels[topicId] = 1 + maxPrereqLevel;
    return 1 + maxPrereqLevel;
  }

  private getTopicIdsForProblem(category: string | null | undefined, title: string): string[] {
    return getTopicIdsForProblem(category, title);
  }

  @Get('submissions/history')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async getStudentSubmissionsHistory(@GetUser() user: any) {
    const studentId = user.sub;
    this.logger.log(`Fetching practice submissions history for Student ID: ${studentId}`);

    const submissions = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        contestId: null,
      },
      include: {
        result: true,
        problem: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return {
      success: true,
      submissions: submissions.map(s => ({
        id: s.id,
        problemId: s.problemId,
        problemTitle: s.problem?.title || 'Bài tập công khai',
        problemCategory: s.problem?.category || 'Chưa phân loại',
        problemPoints: s.problem?.points || 1.0,
        code: s.code,
        language: s.language,
        status: s.status,
        createdAt: s.createdAt,
        result: s.result ? {
          success: s.result.success,
          verdict: s.result.verdict,
          score: s.result.score,
          passedCases: s.result.passedCases,
          totalCases: s.result.totalCases,
          runtimeMs: s.result.runtimeMs,
          detailedLogs: s.result.detailedLogs,
        } : null,
      })),
    };
  }

  @Get('profile/stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async getStudentProfileStats(@GetUser() user: any) {
    const studentId = user.sub;
    this.logger.log(`Fetching profile contest stats for Student ID: ${studentId}`);

    const sessions = await this.prisma.contestSession.findMany({
      where: { studentId },
      include: {
        contest: {
          select: {
            id: true,
            title: true,
            scoringMode: true,
          }
        }
      }
    });

    const contestCount = sessions.length;
    let peakRank: number | null = null;
    let totalScoreSum = 0;
    let scoreCount = 0;

    for (const session of sessions) {
      const contestId = session.contestId;
      const contest = session.contest;
      if (!contest) continue;

      const scoreboards = await this.prisma.contestScoreboard.findMany({
        where: { contestId },
      });

      const studentScores: Record<string, { studentId: string; solvedCount: number; totalBestScore: number; totalPenalty: number }> = {};
      for (const sb of scoreboards) {
        const sId = sb.studentId;
        if (!studentScores[sId]) {
          studentScores[sId] = { studentId: sId, solvedCount: 0, totalBestScore: 0, totalPenalty: 0 };
        }
        if (sb.isSolved) {
          studentScores[sId].solvedCount += 1;
        }
        studentScores[sId].totalBestScore += sb.bestScore;
        studentScores[sId].totalPenalty += sb.penaltyMinutes;
      }

      if (!studentScores[studentId]) {
        studentScores[studentId] = { studentId, solvedCount: 0, totalBestScore: 0, totalPenalty: 0 };
      }

      const participants = Object.values(studentScores);
      if (contest.scoringMode === 'ICPC') {
        participants.sort((a, b) => {
          if (b.solvedCount !== a.solvedCount) {
            return b.solvedCount - a.solvedCount;
          }
          return a.totalPenalty - b.totalPenalty;
        });
      } else {
        participants.sort((a, b) => b.totalBestScore - a.totalBestScore);
      }

      const rankIdx = participants.findIndex(p => p.studentId === studentId);
      const rank = rankIdx !== -1 ? rankIdx + 1 : participants.length + 1;

      if (peakRank === null || rank < peakRank) {
        peakRank = rank;
      }

      const myScore = studentScores[studentId];
      if (contest.scoringMode === 'ICPC') {
        totalScoreSum += myScore.solvedCount;
      } else {
        totalScoreSum += myScore.totalBestScore;
      }
      scoreCount += 1;
    }

    const averageScore = scoreCount > 0 ? (totalScoreSum / scoreCount).toFixed(1) : '0.0';

    return {
      success: true,
      contestCount,
      peakRank,
      averageScore,
    };
  }

  @Post('profile/change-password')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STUDENT')
  async changePassword(@GetUser() user: any, @Body() body: any) {
    const studentId = user.sub;
    const { oldPassword, newPassword } = body;
    this.logger.log(`Changing password for Student ID: ${studentId}`);

    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
    });

    if (!student || !student.password) {
      throw new BadRequestException('Học sinh không tồn tại.');
    }

    const isMatch = await bcrypt.compare(oldPassword, student.password);
    if (!isMatch) {
      throw new BadRequestException('Mật khẩu cũ không chính xác.');
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    await this.prisma.student.update({
      where: { id: studentId },
      data: { password: hashedPassword },
    });

    return {
      success: true,
      message: 'Đổi mật khẩu thành công.',
    };
  }
}

