import { Controller, Post, Get, Body, Req, UseGuards, Query, Param, ForbiddenException, BadRequestException, HttpCode, HttpStatus } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LangGraphAgentEngineService } from './langgraph-agent-engine.service';
import { AiAgentToolCallingService, AiAgentSubmissionEvaluationPayload } from './ai-agent-tool-calling.service';
import { LightGbmPredictorService, LightGbmFeatureVector } from './lightgbm-predictor.service';
import { AgentToolsDispatcherService } from './tools';
import { AgentActionDispatcherService } from './actions';
import { GeminiOrchestratorService } from './gemini-orchestrator.service';
import { GeminiHealthRegistry } from './gemini-health.registry';
import { PrismaService } from '../database/prisma.service';
import { LearnerLevelPolicyService } from './policy/learner-level-policy.service';
import { PedagogicalAgentService } from './pedagogical-agent.service';
import { matchCanonicalSkillTag, cleanProblemTitle } from './skill-tag-matcher.util';

@Controller('ai-agent')
export class AiAgentController {
  private readonly minuteRateLimitMap = new Map<string, number[]>();
  private readonly dailyQuotaMap = new Map<string, { dateKey: string; count: number }>();
  private cachedRateLimitPolicy: {
    fetchedAt: number;
    rateLimitMode: 'UNLIMITED' | 'LIMITED';
    maxRequestsPerMinute: number;
    dailyQuotaPerStudent: number;
  } | null = null;

  constructor(
    private readonly langGraphAgentEngine: LangGraphAgentEngineService,
    private readonly aiAgentToolCallingService: AiAgentToolCallingService,
    private readonly lightgbmPredictorService: LightGbmPredictorService,
    private readonly agentToolsDispatcher: AgentToolsDispatcherService,
    private readonly agentActionDispatcher: AgentActionDispatcherService,
    private readonly geminiOrchestrator: GeminiOrchestratorService,
    private readonly prisma: PrismaService,
    private readonly learnerLevelPolicy: LearnerLevelPolicyService,
    private readonly pedagogicalAgent: PedagogicalAgentService,
  ) {}

  private async assertTeacherCanAccessStudent(
    teacherId: string,
    studentId: string,
    teacherEmail?: string,
  ): Promise<void> {
    if (!studentId || studentId === teacherId) return;

    const [inManagedGroup, inManagedSubject, inManagedContest] = await Promise.all([
      this.prisma.groupMember.findFirst({
        where: {
          studentId,
          group: {
            OR: [
              { createdById: teacherId },
              {
                permissions: {
                  some: {
                    OR: [
                      { userId: teacherId },
                      ...(teacherEmail ? [{ userEmail: teacherEmail }] : []),
                    ],
                  },
                },
              },
            ],
          },
        },
        select: { studentId: true },
      }),
      this.prisma.userSubjectPermission.findFirst({
        where: {
          studentId,
          subject: {
            OR: [
              { createdById: teacherId },
              {
                permissions: {
                  some: {
                    OR: [
                      { userId: teacherId },
                      ...(teacherEmail ? [{ userEmail: teacherEmail }] : []),
                    ],
                  },
                },
              },
            ],
          },
        },
        select: { id: true },
      }),
      this.prisma.contestSession.findFirst({
        where: {
          studentId,
          contest: {
            OR: [
              { createdBy: teacherId },
              {
                permissions: {
                  some: {
                    OR: [
                      { userId: teacherId },
                      ...(teacherEmail ? [{ userEmail: teacherEmail }] : []),
                    ],
                  },
                },
              },
            ],
          },
        },
        select: { id: true },
      }),
    ]);

    if (!inManagedGroup && !inManagedSubject && !inManagedContest) {
      throw new ForbiddenException(
        'Giảng viên chỉ được phép truy cập hoặc tác động lên học viên thuộc nhóm, môn học hoặc kỳ thi do mình quản lý.',
      );
    }
  }

  private async enforceDynamicRateLimitAndQuota(
    userId: string,
    userRole: string,
    groupId?: string,
  ): Promise<void> {
    if (userRole === 'ADMIN' || userRole === 'TEACHER') {
      return;
    }

    const now = Date.now();
    let rateLimitMode: 'UNLIMITED' | 'LIMITED' = 'UNLIMITED';
    let maxRequestsPerMinute = 0;
    let dailyQuotaPerStudent = 0;

    try {
      if (
        !groupId &&
        this.cachedRateLimitPolicy &&
        now - this.cachedRateLimitPolicy.fetchedAt < 3_000
      ) {
        rateLimitMode = this.cachedRateLimitPolicy.rateLimitMode;
        maxRequestsPerMinute = this.cachedRateLimitPolicy.maxRequestsPerMinute;
        dailyQuotaPerStudent = this.cachedRateLimitPolicy.dailyQuotaPerStudent;
      } else {
        const policyRecord = groupId
          ? await (this.prisma as any).groupAgentPolicy.findUnique({
              where: { groupId },
              select: { actionApprovalFlagsJson: true, updatedAt: true },
            })
          : await (this.prisma as any).groupAgentPolicy.findFirst({
              orderBy: { updatedAt: 'desc' },
              select: { actionApprovalFlagsJson: true, updatedAt: true },
            });

        if (policyRecord?.actionApprovalFlagsJson) {
          const parsed = JSON.parse(policyRecord.actionApprovalFlagsJson);
          if (parsed.rateLimitMode === 'LIMITED' || parsed.rateLimitMode === 'UNLIMITED') {
            rateLimitMode = parsed.rateLimitMode;
          }
          if (typeof parsed.maxRequestsPerMinute === 'number') {
            maxRequestsPerMinute = Math.max(0, parsed.maxRequestsPerMinute);
          }
          if (typeof parsed.dailyQuotaPerStudent === 'number') {
            dailyQuotaPerStudent = Math.max(0, parsed.dailyQuotaPerStudent);
          }
        }

        if (!groupId) {
          this.cachedRateLimitPolicy = {
            fetchedAt: now,
            rateLimitMode,
            maxRequestsPerMinute,
            dailyQuotaPerStudent,
          };
        }
      }
    } catch {
      rateLimitMode = 'UNLIMITED';
    }

    if (rateLimitMode === 'UNLIMITED') {
      return;
    }

    const key = userId || 'anonymous';

    if (maxRequestsPerMinute > 0) {
      const windowMs = 60_000;
      const timestamps = (this.minuteRateLimitMap.get(key) || []).filter(
        (t) => now - t < windowMs,
      );
      if (timestamps.length >= maxRequestsPerMinute) {
        throw new ForbiddenException(
          `Bạn đã đạt giới hạn tần suất gọi AI Agent (${maxRequestsPerMinute} yêu cầu/phút theo cấu hình Quản trị). Vui lòng đợi ít giây rồi tiếp tục.`,
        );
      }
      timestamps.push(now);
      this.minuteRateLimitMap.set(key, timestamps);
    }

    if (dailyQuotaPerStudent > 0) {
      const todayKey = new Date(now).toISOString().slice(0, 10);
      const currentDaily = this.dailyQuotaMap.get(key);
      const usedToday =
        currentDaily && currentDaily.dateKey === todayKey ? currentDaily.count : 0;

      if (usedToday >= dailyQuotaPerStudent) {
        throw new ForbiddenException(
          `Bạn đã sử dụng hết hạn mức AI Agent trong ngày hôm nay (${dailyQuotaPerStudent} lượt/ngày theo cấu hình Quản trị).`,
        );
      }
      this.dailyQuotaMap.set(key, {
        dateKey: todayKey,
        count: usedToday + 1,
      });
    }
  }

  @Get('tools/declarations')
  @UseGuards(JwtAuthGuard)
  getToolDeclarations(@Query('group') group?: string) {
    return {
      total: this.agentToolsDispatcher.getGeminiToolDeclarations(group).length,
      tools: this.agentToolsDispatcher.getGeminiToolDeclarations(group),
    };
  }

  @Post('tools/execute')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async executeAgentTool(
    @Req() req: any,
    @Body() body: { toolName: string; args: any },
  ) {
    if (!body || typeof body.toolName !== 'string' || !body.toolName.trim()) {
      throw new BadRequestException('Tên công cụ (toolName) không hợp lệ hoặc bị để trống.');
    }

    if (body.toolName.length > 100) {
      throw new BadRequestException('Tên công cụ (toolName) vượt quá độ dài tối đa cho phép.');
    }

    if (!body.args || typeof body.args !== 'object' || Array.isArray(body.args)) {
      throw new BadRequestException('Tham số (args) phải là một đối tượng JSON hợp lệ.');
    }

    const user = req.user;
    const currentUserId = user?.sub;
    const currentUserRole = user?.role;
    const args = { ...body.args };

    if (currentUserRole !== 'ADMIN' && currentUserRole !== 'TEACHER') {
      if (args.studentId && args.studentId !== currentUserId) {
        throw new ForbiddenException('Bạn không có quyền truy cập hoặc thao tác trên dữ liệu của người học khác.');
      }
      args.studentId = currentUserId;
    } else if (currentUserRole === 'TEACHER') {
      if (args.studentId && args.studentId !== currentUserId) {
        await this.assertTeacherCanAccessStudent(currentUserId, args.studentId, user?.email);
      } else if (!args.studentId) {
        args.studentId = currentUserId;
      }
    }

    return this.agentToolsDispatcher.executeTool(body.toolName, args);
  }

  @Get('actions/declarations')
  @UseGuards(JwtAuthGuard)
  getActionDeclarations(@Query('group') group?: string) {
    return {
      total: this.agentActionDispatcher.getGeminiActionDeclarations(group).length,
      actions: this.agentActionDispatcher.getGeminiActionDeclarations(group),
    };
  }

  @Post('actions/execute')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async executeAgentAction(
    @Req() req: any,
    @Body() body: { actionName: string; args: any },
  ) {
    if (!body || typeof body.actionName !== 'string' || !body.actionName.trim()) {
      throw new BadRequestException('Tên tác động (actionName) không hợp lệ hoặc bị để trống.');
    }

    if (body.actionName.length > 100) {
      throw new BadRequestException('Tên tác động (actionName) vượt quá độ dài tối đa cho phép.');
    }

    if (!body.args || typeof body.args !== 'object' || Array.isArray(body.args)) {
      throw new BadRequestException('Tham số (args) phải là một đối tượng JSON hợp lệ.');
    }

    const user = req.user;
    const currentUserId = user?.sub;
    const currentUserRole = user?.role || 'STUDENT';
    const args = { ...body.args };

    if (currentUserRole !== 'ADMIN' && currentUserRole !== 'TEACHER') {
      if (args.studentId && args.studentId !== currentUserId) {
        throw new ForbiddenException('Bạn không có quyền kích hoạt hành động tác động lên người học khác.');
      }
      args.studentId = currentUserId;
    } else if (currentUserRole === 'TEACHER') {
      if (args.studentId && args.studentId !== currentUserId) {
        await this.assertTeacherCanAccessStudent(currentUserId, args.studentId, user?.email);
      } else if (!args.studentId) {
        args.studentId = currentUserId;
      }
    }

    if (body.actionName === 'acknowledge_teacher_alert' || body.actionName === 'resolve_teacher_alert') {
      if (currentUserRole !== 'TEACHER' && currentUserRole !== 'ADMIN') {
        throw new ForbiddenException('Chỉ giảng viên (TEACHER) hoặc quản trị viên (ADMIN) mới có quyền xử lý cảnh báo.');
      }
    }

    return this.agentActionDispatcher.executeAction(body.actionName, args, currentUserRole);
  }

  @Post('langgraph-loop')
  @UseGuards(JwtAuthGuard)
  async runLangGraphLoop(
    @Req() req: any,
    @Body()
    body: {
      subjectId: string;
      lessonId: string;
      problemId: string;
      code: string;
      isCorrect: boolean;
      consecutiveFailures: number;
      watchedVideoPercent: number;
      skillTag?: string;
    },
  ) {
    const studentId = req.user?.sub;
    return this.langGraphAgentEngine.runAgentStateGraphLoop({
      ...body,
      studentId,
    });
  }

  @Post('evaluate-submission')
  @UseGuards(JwtAuthGuard)
  async evaluateSubmission(
    @Req() req: any,
    @Body() body: Omit<AiAgentSubmissionEvaluationPayload, 'studentId'>,
  ) {
    const studentId = req.user?.sub;
    return this.aiAgentToolCallingService.evaluateSubmissionAndExecuteTools({
      ...body,
      studentId,
    });
  }

  @Get('predict-telemetry')
  @UseGuards(JwtAuthGuard)
  async predictTelemetry(@Req() req: any, @Query() query: any) {
    const studentId = req.user?.sub;

    let defaultConsecutiveFailures = 0;
    let defaultMasteryScore = 0;
    let defaultAvgTimeSec = 0;
    let defaultErrorSeverity = 0;
    let defaultWatchedVideo = 0;

    if (studentId) {
      const [recentSubs, latestSnap, lessonProgress] = await Promise.all([
        this.prisma.contestSubmission.findMany({
          where: { studentId },
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            durationSeconds: true,
            status: true,
            result: { select: { verdict: true, score: true } },
          },
        }),
        this.prisma.groupSkillScoreSnapshot.findFirst({
          where: { studentId },
          orderBy: { createdAt: 'desc' },
          select: { masteryScore: true },
        }),
        this.prisma.studentLessonProgress.findMany({
          where: { studentId },
          take: 20,
          select: { watchedSeconds: true, durationSeconds: true, isCompleted: true },
        }),
      ]);

      for (const s of recentSubs) {
        const v = (s.result?.verdict || s.status || '').toUpperCase();
        if (v === 'AC' || v === 'ACCEPTED' || s.result?.score === 100) break;
        defaultConsecutiveFailures++;
      }

      const validDurations = recentSubs.map((s) => Number(s.durationSeconds || 0)).filter((d) => d > 0);
      if (validDurations.length > 0) {
        defaultAvgTimeSec = Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length);
      }

      if (latestSnap?.masteryScore !== undefined) {
        defaultMasteryScore = Math.max(0, Math.min(1, Number(latestSnap.masteryScore) / 100));
      }

      if (lessonProgress.length > 0) {
        const ratios = lessonProgress.map((l) => {
          if (l.isCompleted) return 1;
          const dur = Number(l.durationSeconds || 0);
          const watched = Number(l.watchedSeconds || 0);
          return dur > 0 ? Math.min(1, watched / dur) : 0;
        });
        defaultWatchedVideo = Math.max(
          0,
          Math.min(1, ratios.reduce((a, b) => a + b, 0) / ratios.length),
        );
      }

      const latestVerdict = (recentSubs[0]?.result?.verdict || recentSubs[0]?.status || '').toUpperCase();
      defaultErrorSeverity =
        latestVerdict === 'AC' || latestVerdict === 'ACCEPTED'
          ? 0.1
          : latestVerdict === 'CE' || latestVerdict === 'COMPILATION_ERROR'
            ? 0.85
            : latestVerdict === 'RE' || latestVerdict === 'RUNTIME_ERROR'
              ? 0.75
              : recentSubs.length > 0
                ? 0.55
                : 0;
    }

    const features: LightGbmFeatureVector = {
      watchedVideoPercent:
        query.watchedVideoPercent !== undefined ? parseFloat(query.watchedVideoPercent) : defaultWatchedVideo,
      consecutiveFailures:
        query.consecutiveFailures !== undefined ? parseInt(query.consecutiveFailures, 10) : defaultConsecutiveFailures,
      dktMasteryScore:
        query.dktMasteryScore !== undefined ? parseFloat(query.dktMasteryScore) : defaultMasteryScore,
      avgTimePerAttemptSec:
        query.avgTimePerAttemptSec !== undefined ? parseInt(query.avgTimePerAttemptSec, 10) : defaultAvgTimeSec,
      errorSeverity:
        query.errorSeverity !== undefined ? parseFloat(query.errorSeverity) : defaultErrorSeverity,
    };

    const prediction = this.lightgbmPredictorService.predict(features);
    const riskForecast = this.lightgbmPredictorService.forecastNextSessions(features, { horizon: 3 });

    return {
      ...prediction,
      riskForecast,
      observedFeatures: features,
    };
  }

  @Post('orchestrate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async orchestrate(@Req() req: any, @Body() body: {
    prompt: string;
    studentId?: string;
    subjectId?: string;
    groupId?: string;
    maxIterations?: number;
  }) {
    if (!body?.prompt || !body.prompt.trim()) {
      throw new BadRequestException('Prompt không được để trống.');
    }

    const user = req.user;
    const currentUserId = user?.sub;
    const currentUserRole = user?.role || 'STUDENT';

    await this.enforceDynamicRateLimitAndQuota(currentUserId, currentUserRole, body.groupId);

    let studentId = body.studentId;
    if (currentUserRole !== 'ADMIN' && currentUserRole !== 'TEACHER') {
      if (studentId && studentId !== currentUserId) {
        throw new ForbiddenException('Bạn không có quyền điều phối dữ liệu của người học khác.');
      }
      studentId = currentUserId;
    } else if (currentUserRole === 'TEACHER') {
      if (studentId && studentId !== currentUserId) {
        await this.assertTeacherCanAccessStudent(currentUserId, studentId, user?.email);
      } else if (!studentId) {
        studentId = currentUserId;
      }
    }

    return this.geminiOrchestrator.orchestrate({
      prompt: body.prompt,
      studentId,
      subjectId: body.subjectId,
      callerRole: currentUserRole,
      maxIterations: Math.min(8, Math.max(1, Number(body.maxIterations || 5))),
    });
  }

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async chatWithAgent(
    @Req() req: any,
    @Body() body: { prompt: string; systemInstruction?: string; groupId?: string },
  ) {
    if (!body?.prompt || !body.prompt.trim()) {
      throw new BadRequestException('Prompt không được để trống.');
    }

    const user = req.user;
    const currentUserId = user?.sub || 'anonymous';
    const currentUserRole = user?.role || 'STUDENT';

    await this.enforceDynamicRateLimitAndQuota(currentUserId, currentUserRole, body.groupId);

    const safeSystemInstruction =
      currentUserRole === 'ADMIN' || currentUserRole === 'TEACHER'
        ? body.systemInstruction
        : 'Bạn là Trợ lý Sư phạm AI chuyên hướng dẫn tư duy thuật toán và lập trình. Chỉ giải thích khái niệm, gợi mở từng bước Socratic và phân tích lỗi, tuyệt đối không viết sẵn toàn bộ lời giải hoàn chỉnh.';

    return this.geminiOrchestrator.generateText(body.prompt, {
      systemInstruction: safeSystemInstruction,
    });
  }

  @Get('student/scaffolding/:problemId')
  @UseGuards(JwtAuthGuard)
  async getStudentScaffolding(
    @Req() req: any,
    @Param('problemId') problemId: string,
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId) {
      throw new BadRequestException('Không tìm thấy thông tin định danh học sinh.');
    }

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      select: {
        id: true,
        title: true,
        category: true,
        subtopic: true,
        description: true,
        points: true,
        lessonId: true,
      },
    });

    if (!problem) {
      throw new BadRequestException('Không tìm thấy bài tập được chỉ định.');
    }

    const skillTag = problem.category || problem.subtopic || 'algorithmic_logic';

    const evidence = await this.pedagogicalAgent.computeEvidence(studentId, problem);
    const classification = this.pedagogicalAgent.classify(evidence);
    const level = classification.level;
    const levelLabel = classification.levelLabel;
    const signalProfile = classification.signalProfile;

    let session = await this.pedagogicalAgent.getLatestSession(studentId, problemId);
    if (!session) {
      try {
        session = await this.pedagogicalAgent.generateNextAction(studentId, problemId);
      } catch (err: any) {
        session = {
          id: `fallback-${Date.now()}`,
          createdAt: new Date().toISOString(),
          llmModel: 'rule-based-fallback',
          latencyMs: 0,
          submissionsAnalyzed: evidence.judgedAttempts,
          lastSubmissionId: evidence.lastSubmissionId,
          level,
          actionType: level === 4 ? 'DECOMPOSITION' : level === 3 ? 'SKELETON' : level === 2 ? 'ALGORITHMIC' : 'SOCRATIC',
          actionTitle: classification.pedagogicalGoal,
          decisionId: null,
          selectedAction: {
            actionName: 'deliver_hint',
            actionType: level === 4 ? 'DECOMPOSITION' : level === 3 ? 'SKELETON' : level === 2 ? 'ALGORITHMIC' : 'SOCRATIC',
            actionTitle: classification.pedagogicalGoal,
            rationale: classification.rationale,
            learningGoal: classification.pedagogicalGoal,
            rootCauseDiagnosis: `Người học ở ${PedagogicalAgentService.levelNameOf(level)} với ${evidence.consecutiveFailures} lần lỗi liên tiếp trên kỹ năng "${skillTag}".`,
            errorPattern: evidence.lastVerdict || '',
            confidence: 0.85,
            currentHintLevel: classification.suggestedHintLevel,
            contentPayload: {
              hints: [
                'Đọc kỹ lại đề bài và kiểm tra các ca kiểm thử mẫu.',
                'Xác định loại dữ liệu của các biến để tránh tràn số hoặc lệch chỉ số.',
              ],
            },
          },
          evidenceSummary: null,
        };
      }
    }

    const sessionsList = await this.pedagogicalAgent.listSessions(studentId, problemId, 10);

    const activeAlert = await this.prisma.teacherAlert.findFirst({
      where: {
        studentId,
        skillTag,
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
      },
      orderBy: { createdAt: 'desc' },
    });

    const priorDecisionsCount = await this.prisma.pedagogicalDecision.count({
      where: { studentId, skillTag },
    });
    const latestDecision = await this.prisma.pedagogicalDecision.findFirst({
      where: { studentId, problemId },
      orderBy: { createdAt: 'desc' },
    });

    let parsedOutcome: any = null;
    if (latestDecision?.outcomeJson) {
      try {
        parsedOutcome = JSON.parse(latestDecision.outcomeJson);
      } catch {}
    }

    const dist = evidence.verdictDistribution;
    const dominantVerdict = Object.entries(dist).sort((a, b) => b[1] - a[1])[0]?.[0] || evidence.lastVerdictNormalized || null;
    const recurringErrorSynthesis = {
      hasRecurringErrors: evidence.consecutiveFailures >= 2,
      totalAttempts: evidence.totalAttempts,
      dominantVerdict,
      patternName: session.selectedAction.errorPattern || (dominantVerdict ? `Mẫu lỗi ${dominantVerdict} lặp lại` : 'Chưa phát hiện lỗi lặp lại'),
      symptom: session.selectedAction.rootCauseDiagnosis || `Gặp lỗi ${evidence.consecutiveFailures} lần liên tiếp`,
      rootCause: session.selectedAction.rootCauseDiagnosis,
      badExample: '',
      goodExample: '',
      explanation: session.selectedAction.rationale,
      recentVerdicts: evidence.history.slice(0, 10).map((h) => ({
        verdict: h.verdict,
        score: h.score,
        createdAt: h.createdAt,
      })),
    };

    const levelName = PedagogicalAgentService.levelNameOf(level);

    return {
      problemId,
      studentId,
      problemTitle: problem.title,
      skillTag,

      evidence: {
        measuredData: {
          skillTag,
          lastScore: evidence.lastScore,
          lastVerdict: evidence.lastVerdict,
          errorExcerpt: evidence.errorExcerpt,
          consecutiveFailures: evidence.consecutiveFailures,
          totalAttempts: evidence.totalAttempts,
          dktMasteryPercent: evidence.dkt.masteryPercent,
          dktLastAssessedAt: evidence.dkt.assessedAt,
          lgbDropoutRiskPercent: evidence.lgb.dropoutRiskPercent,
          lgbUpdatedAt: evidence.lgb.computedAt,
          lastSubmissionAt: evidence.lastSubmissionAt,
          hasHistoricalData: evidence.totalAttempts > 0,
        },
        aiInferences: {
          level,
          levelLabel,
          levelName,
          signalProfile,
          confidence: session.selectedAction.confidence,
          confidencePercent: Math.round(session.selectedAction.confidence * 100),
          rootCauseDiagnosis: session.selectedAction.rootCauseDiagnosis,
          pedagogicalGoal: session.selectedAction.learningGoal || classification.pedagogicalGoal,
          trend: classification.trend,
        },
      },

      selectedAction: session.selectedAction,
      llmMetadata: {
        sessionId: session.id,
        model: session.llmModel,
        latencyMs: session.latencyMs,
        createdAt: session.createdAt,
        submissionsAnalyzed: session.submissionsAnalyzed,
      },

      sessionHistory: sessionsList.sessions,
      totalSessions: sessionsList.total,

      adaptationCycle: {
        status: (latestDecision?.status as any) || 'ACTIVE',
        activeDecisionId: latestDecision?.id || session.decisionId,
        cycleCount: priorDecisionsCount + 1,
        reassessedAt: latestDecision?.reassessedAt?.toISOString() || null,
        lastOutcome: parsedOutcome,
      },

      recurringErrorSynthesis,

      teacherAlert: activeAlert
        ? {
            id: activeAlert.id,
            status: activeAlert.status,
            priority: activeAlert.priority,
            message: 'Agent đã thông báo cho Giảng viên về khó khăn của bạn để được hỗ trợ kịp thời.',
          }
        : null,

      level,
      levelLabel,
      levelName,
      masteryScore: evidence.dkt.masteryPercent / 100,
      masteryPercent: evidence.dkt.masteryPercent,
      consecutiveFailures: evidence.consecutiveFailures,
      dropoutRisk: evidence.lgb.dropoutRiskPercent / 100,
      dropoutRiskPercent: evidence.lgb.dropoutRiskPercent,
      signalProfile,
      pedagogicalGoal: session.selectedAction.learningGoal || classification.pedagogicalGoal,
      scaffolding: {
        tier: classification.suggestedHintLevel,
        tierName: levelName,
        headline: session.selectedAction.actionTitle,
        summary: session.selectedAction.rationale,
        hints: session.selectedAction.contentPayload?.hints,
        subProblemDecomposition: session.selectedAction.contentPayload?.subProblemDecomposition,
        codeSkeleton: session.selectedAction.contentPayload?.codeSkeleton,
        pseudocode: session.selectedAction.contentPayload?.pseudocode,
        theoryRemedial: session.selectedAction.contentPayload?.theoryRemedial,
      },
      latestDecisionId: latestDecision?.id || session.decisionId,
    };
  }

  @Post('student/generate-next-action/:problemId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async generateNextAction(
    @Req() req: any,
    @Param('problemId') problemId: string,
    @Body() body?: { code?: string; language?: string },
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId) {
      throw new BadRequestException('Không tìm thấy thông tin định danh học sinh.');
    }

    const session = await this.pedagogicalAgent.generateNextAction(studentId, problemId, {
      editorCode: body?.code,
      language: body?.language,
    });

    const sessionsList = await this.pedagogicalAgent.listSessions(studentId, problemId, 10);

    return {
      success: true,
      session,
      sessionHistory: sessionsList.sessions,
      totalSessions: sessionsList.total,
    };
  }

  @Get('student/action-sessions/:problemId')
  @UseGuards(JwtAuthGuard)
  async getStudentActionSessions(
    @Req() req: any,
    @Param('problemId') problemId: string,
    @Query('take') take?: string,
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId) {
      throw new BadRequestException('Không tìm thấy thông tin định danh học sinh.');
    }

    const limit = take ? parseInt(take, 10) : 20;
    return this.pedagogicalAgent.listSessions(studentId, problemId, limit);
  }

  @Get('student/adaptive-lesson/:problemId')
  @UseGuards(JwtAuthGuard)
  async getStudentAdaptiveLesson(
    @Req() req: any,
    @Param('problemId') problemId: string,
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId) {
      throw new BadRequestException('Không tìm thấy thông tin định danh học sinh.');
    }

    return this.pedagogicalAgent.getAdaptiveLesson(studentId, problemId);
  }

  @Post('student/adaptive-lesson/:problemId/regenerate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async regenerateStudentAdaptiveLesson(
    @Req() req: any,
    @Param('problemId') problemId: string,
    @Body() body?: { code?: string; language?: string },
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId) {
      throw new BadRequestException('Không tìm thấy thông tin định danh học sinh.');
    }

    return this.pedagogicalAgent.generateAdaptiveLesson(studentId, problemId, {
      editorCode: body?.code,
      language: body?.language,
    });
  }

  @Get('student/remedial-exercises/:problemId')
  @UseGuards(JwtAuthGuard)
  async getStudentRemedialExercises(
    @Req() req: any,
    @Param('problemId') problemId: string,
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId) {
      throw new BadRequestException('Không tìm thấy thông tin định danh học sinh.');
    }

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      select: {
        id: true,
        title: true,
        category: true,
        subtopic: true,
        subjectId: true,
        lessonId: true,
      },
    });

    if (!problem) {
      throw new BadRequestException('Không tìm thấy bài tập.');
    }

    const rawSkill = problem.category || problem.subtopic || 'Basic Code';
    const canonicalSkill = matchCanonicalSkillTag(rawSkill);

    let aiExercises = await this.prisma.aiInsertedExercise.findMany({
      where: {
        studentId,
        OR: [
          { knowledgeTag: canonicalSkill },
          { knowledgeTag: { contains: canonicalSkill } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });

    if (aiExercises.length === 0) {
      const recentSubmission = await this.prisma.contestSubmission.findFirst({
        where: { studentId, problemId },
        orderBy: { createdAt: 'desc' },
        include: { result: true },
      });

      const isFailedOrUnaccepted =
        recentSubmission &&
        (!recentSubmission.result?.success ||
          recentSubmission.result?.score < 100 ||
          !['AC', 'ACCEPTED', 'PASSED'].includes(recentSubmission.result?.verdict || ''));

      if (isFailedOrUnaccepted) {
        let bankCandidates = await this.prisma.remedialProblemBank.findMany({
          where: {
            subjectId: problem.subjectId || undefined,
            skillTag: canonicalSkill,
          },
        });

        if (bankCandidates.length === 0) {
          bankCandidates = await this.prisma.remedialProblemBank.findMany({
            where: {
              skillTag: canonicalSkill,
            },
          });
        }

        const allStudentExercises = await this.prisma.aiInsertedExercise.findMany({
          where: { studentId },
          select: { title: true },
        });
        const usedTitles = new Set(allStudentExercises.map((e) => cleanProblemTitle(e.title)));

        const unassigned = bankCandidates.filter((c) => !usedTitles.has(cleanProblemTitle(c.title)));

        if (unassigned.length > 0) {
          const randomCandidate = unassigned[Math.floor(Math.random() * unassigned.length)];
          const assignedReason = `Hệ thống tự động kích hoạt 01 bài tập bổ trợ ngẫu nhiên củng cố kỹ năng "${canonicalSkill}" sau lần làm bài chưa đạt.`;

          await this.agentActionDispatcher.executeAction('assign_exercise', {
            studentId,
            problemId: randomCandidate.id,
            assignedReason,
            subjectId: problem.subjectId || undefined,
            lessonId: problem.lessonId || undefined,
          });

          aiExercises = await this.prisma.aiInsertedExercise.findMany({
            where: {
              studentId,
              OR: [
                { knowledgeTag: canonicalSkill },
                { knowledgeTag: { contains: canonicalSkill } },
              ],
            },
            orderBy: { createdAt: 'desc' },
          });
        }
      }
    }

    const solvedSubmissions = await this.prisma.contestSubmission.findMany({
      where: {
        studentId,
        result: { success: true },
      },
      select: { problemId: true },
    });
    const solvedProblemIds = new Set(solvedSubmissions.map((s) => s.problemId));

    const exercises: Array<{
      id: string;
      title: string;
      description: string;
      skillTag: string;
      difficulty: string;
      source: 'AI_INSERTED';
      isCompleted: boolean;
      link: string;
    }> = [];

    const seenTitles = new Set<string>();

    for (const ex of aiExercises) {
      const clean = cleanProblemTitle(ex.title);
      if (!seenTitles.has(clean)) {
        seenTitles.add(clean);
        const isDone = Boolean(ex.isCompleted) || solvedProblemIds.has(ex.id);
        exercises.push({
          id: ex.id,
          title: ex.title,
          description: ex.description || '',
          skillTag: canonicalSkill,
          difficulty: ex.difficulty || 'EASY',
          source: 'AI_INSERTED',
          isCompleted: isDone,
          link: `/subject-practice/${ex.id}`,
        });
      }
    }

    return {
      success: true,
      skillTag: canonicalSkill,
      total: exercises.length,
      exercises,
    };
  }

  @Post('student/execute-action')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async executeStudentAction(
    @Req() req: any,
    @Body()
    body: {
      problemId: string;
      actionType: 'DELIVER_NEXT_HINT' | 'REQUEST_REMEDIAL' | 'SUBMIT_FEEDBACK' | 'EXPLAIN_ERROR' | 'ALERT_INSTRUCTOR';
      currentHintLevel?: string;
      feedbackText?: string;
      studentCode?: string;
      errorLog?: string;
    },
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId || !body?.problemId) {
      throw new BadRequestException('Thông tin người học và problemId là bắt buộc.');
    }

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: body.problemId },
    });
    if (!problem) {
      throw new BadRequestException('Không tìm thấy bài tập.');
    }

    const skillTag = problem.category || problem.subtopic || 'Basic Code';

    if (body.actionType === 'DELIVER_NEXT_HINT') {
      const hintLevels = ['M1_DIRECTIONAL', 'M2_LEADING_APPROACH', 'M3_STEP_BY_STEP', 'M4_ANALOGOUS_EXAMPLE'];
      const nextEval = await this.agentActionDispatcher.executeAction('get_next_hint_level', {
        studentId,
        problemId: body.problemId,
      });

      const nextLevel = nextEval?.data?.nextLevel || body.currentHintLevel || 'M1_DIRECTIONAL';

      const genRes = await this.agentActionDispatcher.executeAction('generate_hint', {
        studentId,
        problemId: body.problemId,
        currentLevel: nextLevel,
        studentCode: body.studentCode || '',
        errorLog: body.errorLog || '',
      });

      const hintText = genRes?.data?.hintText || `Gợi ý cấp độ ${nextLevel} cho bài "${problem.title}".`;

      const deliverRes = await this.agentActionDispatcher.executeAction('deliver_hint', {
        studentId,
        problemId: body.problemId,
        hintLevel: nextLevel,
        hintContent: hintText,
        channel: 'IDE_POPUP',
      });

      const latestDecision = await this.prisma.pedagogicalDecision.findFirst({
        where: { studentId, problemId: body.problemId },
        orderBy: { createdAt: 'desc' },
      });
      if (latestDecision) {
        let existingActions: any[] = [];
        try {
          existingActions = JSON.parse(latestDecision.actionsJson || '[]');
        } catch {}
        existingActions.push({
          actionName: 'deliver_hint',
          hintLevel: nextLevel,
          deliveredAt: new Date().toISOString(),
        });
        await this.prisma.pedagogicalDecision.update({
          where: { id: latestDecision.id },
          data: {
            actionsJson: JSON.stringify(existingActions),
          },
        });
      }

      return {
        success: true,
        actionType: 'DELIVER_NEXT_HINT',
        hintLevel: nextLevel,
        hintLevelName:
          nextLevel === 'M1_DIRECTIONAL'
            ? 'Mức 1: Định hướng Khái niệm'
            : nextLevel === 'M2_LEADING_APPROACH'
            ? 'Mức 2: Gợi mở Tiếp cận'
            : nextLevel === 'M3_STEP_BY_STEP'
            ? 'Mức 3: Hướng dẫn Từng bước'
            : 'Mức 4: Ví dụ Tương tự',
        hintContent: hintText,
        pedagogicalIntent: genRes?.data?.pedagogicalIntent,
        deliveredAt: deliverRes?.data?.deliveredAt || new Date().toISOString(),
        deliveryId: deliverRes?.data?.deliveryId,
      };
    }

    if (body.actionType === 'REQUEST_REMEDIAL') {
      const canonicalSkill = matchCanonicalSkillTag(problem.category || problem.subtopic || skillTag);

      const existingAiExercises = await this.prisma.aiInsertedExercise.findMany({
        where: { studentId },
        select: { title: true },
      });
      const usedTitles = new Set(existingAiExercises.map((e) => cleanProblemTitle(e.title)));

      let bankCandidates = await this.prisma.remedialProblemBank.findMany({
        where: {
          subjectId: problem.subjectId || undefined,
          skillTag: canonicalSkill,
        },
      });

      if (bankCandidates.length === 0) {
        bankCandidates = await this.prisma.remedialProblemBank.findMany({
          where: {
            skillTag: canonicalSkill,
          },
        });
      }

      if (bankCandidates.length === 0) {
        throw new BadRequestException(`Kho bài tập bổ trợ hiện chưa có bài cho kỹ năng "${canonicalSkill}".`);
      }

      const unassigned = bankCandidates.filter((c) => !usedTitles.has(cleanProblemTitle(c.title)));

      if (unassigned.length === 0) {
        return {
          success: true,
          actionType: 'REQUEST_REMEDIAL',
          isExhausted: true,
          message: `Toàn bộ ${bankCandidates.length} bài tập bổ trợ trong kho cho kỹ năng "${canonicalSkill}" đã được giao đầy đủ.`,
        };
      }

      const candidate = unassigned[Math.floor(Math.random() * unassigned.length)];
      const assignedReason = `Bài tập bổ trợ củng cố kỹ năng "${canonicalSkill}" được Agent trích xuất từ Kho Bài Tập Bổ Sung (remedial_problem_bank).`;

      const assignRes = await this.agentActionDispatcher.executeAction('assign_exercise', {
        studentId,
        problemId: candidate.id,
        assignedReason,
        subjectId: problem.subjectId || undefined,
        lessonId: problem.lessonId || undefined,
      });

      const latestDecision = await this.prisma.pedagogicalDecision.findFirst({
        where: { studentId, problemId: body.problemId },
        orderBy: { createdAt: 'desc' },
      });
      if (latestDecision) {
        let existingActions: any[] = [];
        try {
          existingActions = JSON.parse(latestDecision.actionsJson || '[]');
        } catch {}
        existingActions.push({
          actionName: 'assign_exercise',
          assignedProblemId: candidate.id,
          assignedTitle: candidate.title,
          assignedAt: new Date().toISOString(),
        });
        await this.prisma.pedagogicalDecision.update({
          where: { id: latestDecision.id },
          data: {
            actionsJson: JSON.stringify(existingActions),
          },
        });
      }

      return {
        success: true,
        actionType: 'REQUEST_REMEDIAL',
        remedialProblem: {
          id: candidate.id,
          title: candidate.title,
          skillTag: candidate.skillTag || canonicalSkill,
          description: candidate.description,
          points: 100,
          isContestProblem: false,
          link: `/subject-practice/${candidate.id}`,
        },
        assignmentId: assignRes?.data?.assignmentId,
        message: `Đã giao thêm bài tập bổ trợ: "${candidate.title}" thuộc kỹ năng "${canonicalSkill}".`,
      };
    }

    if (body.actionType === 'SUBMIT_FEEDBACK') {
      const feedbackText = body.feedbackText || 'Người học phản hồi chưa hiểu hướng dẫn hiện tại, yêu cầu đổi phương pháp hỗ trợ.';

      const latestDecision = await this.prisma.pedagogicalDecision.findFirst({
        where: { studentId, problemId: body.problemId },
        orderBy: { createdAt: 'desc' },
      });

      if (latestDecision) {
        let currentOutcome: any = {};
        try {
          currentOutcome = JSON.parse(latestDecision.outcomeJson || '{}');
        } catch {}

        currentOutcome.learnerFeedback = feedbackText;
        currentOutcome.adaptedAt = new Date().toISOString();
        currentOutcome.adaptedStrategy = 'CHUYỂN_SANG_CHIA_NHỎ_BÀI_TOÁN_VÀ_HƯỚNG_DẪN_TRỰC_QUAN';

        await this.prisma.pedagogicalDecision.update({
          where: { id: latestDecision.id },
          data: {
            status: 'ADAPTING',
            outcomeJson: JSON.stringify(currentOutcome),
          },
        });
      }

      await this.prisma.chatbotLog.create({
        data: {
          studentId,
          userKey: 'LEARNER_FEEDBACK_ADAPTATION',
          message: `Phản hồi chưa hiểu bài ${body.problemId}: ${feedbackText}`,
          reply: 'Agent đã ghi nhận phản hồi và chuyển hướng can thiệp sư phạm sang phân rã bài toán con.',
          contextJson: JSON.stringify({ problemId: body.problemId, feedbackText }),
        },
      });

      return {
        success: true,
        actionType: 'SUBMIT_FEEDBACK',
        adaptationState: 'ADAPTING',
        message: 'Agent đã ghi nhận phản hồi và điều chỉnh chiến lược hỗ trợ sư phạm.',
        adaptedPlan: {
          strategy: 'Phục hồi kiến thức tiên quyết & chia nhỏ bài toán con',
          guidance:
            'Do bạn chưa nắm rõ gợi ý trước đó, Agent chuyển từ gợi ý code sang hướng dẫn từng bước nhỏ và phân tích lỗi trực quan. Hãy kiểm tra lại từng ca kiểm thử mẫu!',
        },
      };
    }

    if (body.actionType === 'EXPLAIN_ERROR') {
      const res = await this.agentActionDispatcher.executeAction('explain_error', {
        studentId,
        problemId: body.problemId,
        codeSnippet: body.studentCode || '',
        errorLog: body.errorLog || '',
      });

      return {
        success: true,
        actionType: 'EXPLAIN_ERROR',
        data: res?.data,
      };
    }

    if (body.actionType === 'ALERT_INSTRUCTOR') {
      const alertRes = await this.agentActionDispatcher.executeAction('create_teacher_alert', {
        studentId,
        skillTag,
        severity: 'HIGH',
        alertTitle: `Người học gặp khó khăn trên bài ${problem.title}`,
        evidencePackage: {
          dropoutRisk: 60,
          consecutiveFailures: 4,
        },
      });

      return {
        success: true,
        actionType: 'ALERT_INSTRUCTOR',
        message: 'Đã gửi hồ sơ chẩn đoán tới Giảng viên phụ trách để theo dõi và hỗ trợ bạn.',
        alertData: alertRes?.data,
      };
    }

    throw new BadRequestException(`Loại hành động '${body.actionType}' không được hỗ trợ.`);
  }

  @Post('student/request-scaffolding')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async requestStudentScaffolding(
    @Req() req: any,
    @Body() body: {
      problemId: string;
      code: string;
      language?: string;
      errorLogs?: string;
    },
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId || !body?.problemId) {
      throw new BadRequestException('problemId và thông tin người học là bắt buộc.');
    }

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: body.problemId },
    });

    if (!problem) {
      throw new BadRequestException('Không tìm thấy bài tập.');
    }

    const scaffoldingContext = await this.getStudentScaffolding(req, body.problemId);
    const recurring = scaffoldingContext.recurringErrorSynthesis;

    const systemPrompt = `Bạn là CodeAdapt AI Agent - Chuyên gia Sư phạm Lập trình Thích ứng.
Người học đang ở: ${scaffoldingContext.levelName} trên chủ đề "${scaffoldingContext.skillTag}".
Mục tiêu sư phạm: "${scaffoldingContext.pedagogicalGoal}".

NHIỆM VỤ ĐẶC BIỆT CỦA BẠN:
1. Phân tích đối chiếu lịch sử nộp bài: Nhận diện xem người học có đang lặp lại cùng một lỗi tư duy hay ngộ nhận khái niệm từ các lần nộp trước không.
2. Tổng hợp ngắn gọn các lỗi sai đã xuất hiện nhiều lần (Ví dụ: tràn số int, TLE do vòng lặp O(N^2), lệch chỉ số mảng, quên reset mảng).
3. Đưa ra VÍ DỤ MINH HỌA TRỰC QUAN:
   - Đoạn mã lỗi (Anti-Pattern / Cách viết sai điển hình).
   - Đoạn mã sửa đúng (Fixed Pattern / Cách viết chuẩn).
4. Tuân thủ rào chắn theo cấp độ:
   - Mức 1 (Giỏi): Không giải hộ, chỉ thách thức tối ưu hóa độ phức tạp và bẫy testcase biên.
   - Mức 2 (Khá): Đưa ra mã giả chiến lược thuật toán.
   - Mức 3 (Trung bình): Chỉ ra lỗi logic và cung cấp khung sườn code skeleton kèm TODOs.
   - Mức 4 (Yếu): Chia nhỏ thành 3 bài toán con và nhắc lại lý thuyết nền tảng.

Định dạng phản hồi: Markdown chuẩn, có tiêu đề rõ ràng, các khối mã nguồn ngắn gọn, giọng văn sư phạm truyền cảm hứng.`;

    const userPrompt = `Đề bài: ${problem.title}
Mô tả tóm tắt: ${(problem.description || '').substring(0, 400)}
Ngôn ngữ: ${body.language || 'cpp'}

Lịch sử nộp bài gần đây:
- Số lần thử: ${recurring?.totalAttempts || 0} lần
- Các kết quả gần nhất: ${recurring?.recentVerdicts?.map((v: any) => v.verdict).join(' -> ') || 'Chưa có'}
- Mẫu lỗi lặp lại nhận diện: ${recurring?.patternName || 'Không có'}
- Triệu chứng: ${recurring?.symptom || 'N/A'}

Đoạn code hiện tại trong editor của tôi:
\`\`\`${body.language || 'cpp'}
${body.code || '// chưa có code'}
\`\`\`

Thông báo lỗi gần nhất: ${body.errorLogs || 'Chưa vượt qua bộ testcases'}

Hãy tổng hợp lại các lỗi sai tôi đã lặp lại (nếu có), phân tích đoạn code trên, và đưa ra ví dụ minh họa cụ thể về lỗi sai đó cùng cách khắc phục theo đúng cấp độ ${scaffoldingContext.levelName}!`;

    const aiResponse = await this.geminiOrchestrator.generateText(userPrompt, {
      systemInstruction: systemPrompt,
    });

    return {
      success: true,
      level: scaffoldingContext.level,
      levelName: scaffoldingContext.levelName,
      tier: scaffoldingContext.scaffolding.tier,
      recurringErrorSynthesis: recurring,
      agentAnalysis: aiResponse.text,
      baseScaffolding: scaffoldingContext.scaffolding,
    };
  }

  @Get('student/submissions-dossier/:problemId')
  @UseGuards(JwtAuthGuard)
  async getStudentSubmissionsDossier(
    @Req() req: any,
    @Param('problemId') problemId: string,
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId) {
      throw new BadRequestException('Không tìm thấy định danh học sinh.');
    }

    let problem: any = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      select: { id: true, title: true, category: true, subtopic: true, description: true },
    });
    if (!problem) {
      const bankProblem = await this.prisma.remedialProblemBank.findUnique({ where: { id: problemId } });
      if (bankProblem) {
        problem = {
          id: bankProblem.id,
          title: bankProblem.title,
          category: bankProblem.skillTag,
          subtopic: bankProblem.skillTag,
          description: bankProblem.description,
        };
      }
    }
    if (!problem) {
      const aiEx = await this.prisma.aiInsertedExercise.findUnique({ where: { id: problemId } });
      if (aiEx) {
        problem = {
          id: aiEx.id,
          title: aiEx.title,
          category: aiEx.knowledgeTag,
          subtopic: aiEx.knowledgeTag,
          description: aiEx.description,
        };
      }
    }
    if (!problem) {
      throw new BadRequestException('Không tìm thấy bài tập.');
    }

    const submissions = await this.prisma.contestSubmission.findMany({
      where: { studentId, problemId },
      orderBy: { createdAt: 'desc' },
      take: 15,
      include: {
        result: true,
      },
    });

    const latestDecision = await this.prisma.pedagogicalDecision.findFirst({
      where: { studentId, problemId },
      orderBy: { createdAt: 'desc' },
    });

    let cachedDossier: any = null;
    if (latestDecision?.outcomeJson) {
      try {
        const parsed = JSON.parse(latestDecision.outcomeJson);
        if (parsed?.dossierReport) {
          cachedDossier = {
            ...parsed.dossierReport,
            cachedAt: latestDecision.updatedAt || latestDecision.createdAt,
            persistedInDb: true,
            decisionId: latestDecision.id,
          };
        }
      } catch (err) {
      }
    }

    let consecutiveFailures = 0;
    for (const sub of submissions) {
      const isAc = sub.result?.verdict === 'AC' || sub.result?.score === 100;
      if (isAc) break;
      consecutiveFailures++;
    }

    return {
      problemId,
      problemTitle: problem.title,
      totalSubmissions: submissions.length,
      consecutiveFailures,
      submissions: submissions.map((sub, idx) => ({
        id: sub.id,
        attemptNumber: submissions.length - idx,
        createdAt: sub.createdAt.toISOString(),
        verdict: sub.result?.verdict || sub.status || 'PENDING',
        score: sub.result?.score ?? 0,
        passedCases: sub.result?.passedCases ?? 0,
        totalCases: sub.result?.totalCases ?? 0,
        runtimeMs: sub.result?.runtimeMs ?? 0,
        language: sub.language || 'cpp',
        code: sub.code,
        detailedLogs: sub.result?.detailedLogs || null,
      })),
      cachedDossier,
    };
  }

  @Post('student/generate-dossier/:problemId')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async generateStudentDossier(
    @Req() req: any,
    @Param('problemId') problemId: string,
  ) {
    const studentId = req.user?.sub || req.user?.id;
    if (!studentId) {
      throw new BadRequestException('Không tìm thấy định danh học sinh.');
    }

    let problem: any = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
    });
    if (!problem) {
      const bankProblem = await this.prisma.remedialProblemBank.findUnique({ where: { id: problemId } });
      if (bankProblem) {
        problem = {
          id: bankProblem.id,
          title: bankProblem.title,
          category: bankProblem.skillTag,
          subtopic: bankProblem.skillTag,
          description: bankProblem.description,
        };
      }
    }
    if (!problem) {
      const aiEx = await this.prisma.aiInsertedExercise.findUnique({ where: { id: problemId } });
      if (aiEx) {
        problem = {
          id: aiEx.id,
          title: aiEx.title,
          category: aiEx.knowledgeTag,
          subtopic: aiEx.knowledgeTag,
          description: aiEx.description,
        };
      }
    }
    if (!problem) {
      throw new BadRequestException('Không tìm thấy bài tập.');
    }

    const submissions = await this.prisma.contestSubmission.findMany({
      where: { studentId, problemId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        result: true,
      },
    });

    if (submissions.length === 0) {
      throw new BadRequestException('Bạn chưa có lần nộp bài nào trên bài tập này để phân tích.');
    }

    const compressedSubmissions = submissions.map((s, idx) => {
      const lines = (s.code || '').split('\n');
      const compressedCode =
        lines.length > 25
          ? lines.slice(0, 20).join('\n') + `\n// ... [đã nén ${lines.length - 20} dòng boilerplate]`
          : s.code;

      const log = (s.result?.detailedLogs || '').trim();
      const compressedLog = log.length > 300 ? log.substring(0, 300) + '... [đã rút gọn]' : log;

      return {
        attempt: submissions.length - idx,
        verdict: s.result?.verdict || 'FAIL',
        score: s.result?.score ?? 0,
        time: s.createdAt.toLocaleTimeString('vi-VN'),
        codeSnippet: compressedCode,
        errorExcerpt: compressedLog || 'Không có log chi tiết',
      };
    });

    const skillTag = problem.category || problem.subtopic || 'Basic Code';

    const systemPrompt = `Bạn là CodeAdapt AI Agent - Chuyên gia Đánh giá Sư phạm Lập trình.
Nhiệm vụ của bạn là nhận dữ liệu NÉN từ chuỗi các lần nộp bài của học sinh trên bài tập "${problem.title}".
Hãy tổng hợp và tạo ra BÁO CÁO CHẨN ĐOÁN TOÀN DIỆN (Comprehensive Diagnostic Dossier):
1. TIẾN TRÌNH THAY ĐỔI QUA TỪNG LẦN NỘP: Chỉ ra học sinh đã thử làm gì, mắc lỗi gì, có cải thiện hay lặp lại lỗi cũ qua từng lần.
2. NGUYÊN NHÂN GỐC RỄ & MẪU NGỘ NHẬN XUYÊN SUỐT (Core Misconception).
3. HƯỚNG DẪN 3 BƯỚC KHẮC PHỤC DỨT ĐIỂM (Kèm gợi ý tư duy giải thuật không giải hộ).

Định dạng phản hồi: Markdown chuẩn, có tiêu đề rõ ràng, icon sinh động, lời văn mang tính khích lệ sư phạm.`;

    const userPrompt = `ĐỀ BÀI: ${problem.title}
Chủ đề: ${skillTag}
Mô tả tóm tắt: ${(problem.description || '').substring(0, 300)}

DỮ LIỆU NÉN TỪ ${compressedSubmissions.length} LẦN NỘP BÀI GẦN NHẤT CỦA TÔI:
${compressedSubmissions
  .map(
    (cs) =>
      `[Lần ${cs.attempt} lúc ${cs.time}]
- Kết quả: ${cs.verdict} (Điểm: ${cs.score})
- Trích xuất lỗi: ${cs.errorExcerpt}
- Mã nguồn:
\`\`\`cpp
${cs.codeSnippet}
\`\`\``,
  )
  .join('\n\n')}

Hãy tổng hợp toàn diện nguyên nhân vì sao tôi bị lỗi ${submissions.length} lần liên tiếp và lập kế hoạch sửa lỗi cho tôi!`;

    const aiResponse = await this.geminiOrchestrator.generateText(userPrompt, {
      systemInstruction: systemPrompt,
    });

    const dossierReport = {
      analysis: aiResponse.text,
      compressedTelemetry: {
        totalAttemptsAnalyzed: compressedSubmissions.length,
        verdictsSummary: compressedSubmissions.map((c) => `#${c.attempt}: ${c.verdict}`).join(', '),
        compressedAt: new Date().toISOString(),
      },
      generatedAt: new Date().toISOString(),
      persistedInDb: true,
    };

    const existingDecision = await this.prisma.pedagogicalDecision.findFirst({
      where: { studentId, problemId },
      orderBy: { createdAt: 'desc' },
    });

    if (existingDecision) {
      await this.prisma.pedagogicalDecision.update({
        where: { id: existingDecision.id },
        data: {
          outcomeJson: JSON.stringify({ dossierReport }),
          evidenceJson: JSON.stringify(compressedSubmissions),
          status: 'ACTIVE',
        },
      });
    } else {
      await this.prisma.pedagogicalDecision.create({
        data: {
          studentId,
          problemId,
          skillTag,
          signalProfile: 'REPEATED_FAILURES',
          decidedBy: 'GEMINI_ORCHESTRATOR',
          policyVersion: 'v2.0',
          correlationId: `dossier-${Date.now()}`,
          outcomeJson: JSON.stringify({ dossierReport }),
          evidenceJson: JSON.stringify(compressedSubmissions),
          status: 'ACTIVE',
        },
      });
    }

    return {
      success: true,
      dossierReport,
      submissionsCount: submissions.length,
    };
  }

  @Get('keys/status')
  @UseGuards(JwtAuthGuard)
  getKeysStatus() {
    const keys = this.geminiOrchestrator.getApiKeys();
    const candidateModels = this.geminiOrchestrator.getCandidateModels();

    return {
      totalKeys: keys.length,
      primaryModel: candidateModels[0] || 'gemini-3.1-flash-lite',
      candidateModels,
      keys: keys.map((k, idx) => ({
        index: idx + 1,
        masked: `${k.substring(0, 8)}...${k.substring(k.length - 6)}`,
      })),
      strategy: 'SEQUENTIAL_ROUND_ROBIN',
      health: GeminiHealthRegistry.getHealthSnapshot(keys, candidateModels),
    };
  }
}

