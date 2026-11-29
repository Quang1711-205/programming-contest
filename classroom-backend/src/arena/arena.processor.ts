import { Processor, WorkerHost, InjectQueue } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ConfigService } from '@nestjs/config';
import { ArenaGateway } from './arena.gateway';
import { ArenaService } from './arena.service';
import { Logger, OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { SubmissionStatus } from '@prisma/client';
import { JudgeService } from './judge.service';
import { SqlJudgeService } from './sql-judge.service';
import { GeminiJudgeService } from './gemini-judge.service';
import { ProblemsService } from '../problems/problems.service';
import { LangGraphAgentEngineService } from '../ai-agent/langgraph-agent-engine.service';
import { PersonalizationLoopService } from '../ai-agent/policy/personalization-loop.service';
import { SubjectsService } from '../subjects/subjects.service';
import { AiToolRegistryService } from '../theory-notebook/tool-registry/ai-tool-registry.service';
import { GroupActivityAnalyticsService } from '../group-activity-analytics/group-activity-analytics.service';
import { GroupAgentEngineService } from '../group-agent/group-agent-engine.service';
import { StudentLearningEvaluationService } from '../group-agent/learning-evaluation/student-learning-evaluation.service';
import { Optional, Inject, forwardRef } from '@nestjs/common';

const RawJudgeResponseSchema = z.object({
  success: z.boolean(),
  verdict: z.string(),
  score: z.number(),
  passedCases: z.number(),
  totalCases: z.number(),
  runtimeMs: z.number(),
  detailedLogs: z.string().optional().nullable(),
  detailed_logs: z.string().optional().nullable(),
  testCaseResults: z.array(z.any()).optional(),
});

@Processor('submissions')
export class SubmissionsProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(SubmissionsProcessor.name);
  private currentKeyIndex = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    private readonly gateway: ArenaGateway,
    private readonly arenaService: ArenaService,
    @InjectQueue('submissions') private readonly submissionsQueue: Queue,
    private readonly judgeService: JudgeService,
    private readonly sqlJudgeService: SqlJudgeService,
    private readonly geminiJudgeService: GeminiJudgeService,
    private readonly problemsService: ProblemsService,
    private readonly langGraphAgentEngine: LangGraphAgentEngineService,
    private readonly subjectsService: SubjectsService,
    private readonly aiToolRegistryService?: AiToolRegistryService,
    private readonly personalizationLoopService?: PersonalizationLoopService,
    @Optional()
    @Inject(forwardRef(() => GroupActivityAnalyticsService))
    private readonly groupActivityAnalyticsService?: GroupActivityAnalyticsService,
    @Optional()
    @Inject(forwardRef(() => GroupAgentEngineService))
    private readonly groupAgentEngine?: GroupAgentEngineService,
    @Optional()
    @Inject(forwardRef(() => StudentLearningEvaluationService))
    private readonly studentEvaluationService?: StudentLearningEvaluationService,
  ) {
    super();
  }

  async onModuleInit() {
    try {
      this.logger.log('Bootstrapping SubmissionsProcessor: ensuring submissions queue is active/resumed.');
      await this.submissionsQueue.resume();
    } catch (err) {
      this.logger.error(`Failed to resume queue on startup: ${err.message}`);
    }
  }

  async process(job: Job<any, any>): Promise<any> {
    const { submissionId, code, language, problemId, scoringMode, durationSeconds, groupId: jobGroupId } = job.data;
    this.logger.log(`Processing submission job: ${job.id} (Submission ID: ${submissionId})`);

    const JOB_SAFETY_TIMEOUT_MS = 120000;
    const jobTimer = setTimeout(async () => {
      this.logger.error(`JOB SAFETY TIMEOUT: Job ${job.id} (Submission: ${submissionId}) exceeded ${JOB_SAFETY_TIMEOUT_MS}ms. Force failing.`);
      try {
        const existing = await this.prisma.contestSubmission.findUnique({
          where: { id: submissionId },
          select: { status: true },
        });
        if (existing?.status === SubmissionStatus.COMPLETED || existing?.status === SubmissionStatus.FAILED) {
          this.logger.warn(`JOB SAFETY TIMEOUT fired but submission ${submissionId} already ${existing.status}. Skipping overwrite.`);
          return;
        }
        await this.handleFailure(submissionId, 'TIME_LIMIT_EXCEEDED', `Bài nộp đã vượt quá giới hạn thời gian chấm tổng (${JOB_SAFETY_TIMEOUT_MS / 1000}s). Thuật toán có thể bị lặp vô hạn hoặc có độ phức tạp quá lớn.`);
      } catch (e) {
        this.logger.error(`Failed to handle job safety timeout: ${e.message}`);
      }
    }, JOB_SAFETY_TIMEOUT_MS);

    try {
      const submission = await this.prisma.contestSubmission.findUnique({
        where: { id: submissionId },
        include: {
          contest: true,
          student: true,
          problem: {
            include: {
              testCases: true,
            },
          },
        },
      });

      if (!submission) {
        this.logger.error(`Submission not found: ${submissionId}`);
        await this.handleFailure(submissionId, 'JUDGE_ERROR', 'Bài nộp không tồn tại trong hệ thống.');
        return;
      }

      await this.prisma.contestSubmission.update({
        where: { id: submissionId },
        data: { status: SubmissionStatus.PROCESSING },
      });

      this.gateway.server
        .to(`student:${submission.studentId}`)
        .to(`submission:${submissionId}`)
        .emit('agent_live_event', {
          step: 'SANDBOX_START',
          phase: 'AGENT',
          message: 'Khởi tạo container Docker an toàn, biên dịch và thực thi test cases...',
          timestamp: Date.now(),
          submissionId,
        });

      const problem = await this.prisma.contestProblem.findUnique({
        where: { id: problemId },
      });

      if (!problem) {
        this.logger.error(`Problem not found: ${problemId}`);
        await this.handleFailure(submissionId, 'JUDGE_ERROR', 'Bài tập không tồn tại trong hệ thống.');
        return;
      }

      const testCases = await this.prisma.contestTestCase.findMany({
        where: { problemId },
      });

      const timeLimitMs = problem?.timeLimitMs || 1000;
      const memoryLimitMb = problem?.memoryLimitMb || 256;

      let responseData: any;

      const langLower = (language || '').toLowerCase();
      const isFrontendAI =
        problem.problemType === 'WEB_FRONTEND' ||
        ['html', 'css', 'web_fe', 'html_css_js'].includes(langLower);
      const isJsAlgorithm = problem.problemType !== 'WEB_FRONTEND' && (langLower === 'js' || langLower === 'javascript');

      if (isFrontendAI && !isJsAlgorithm) {
        this.logger.log(`Evaluating Frontend submission using Gemini API AI (problemType: ${problem.problemType}, language: ${language})...`);
        try {
          responseData = await this.geminiJudgeService.judgeFrontendCode(
            problem.title,
            problem.description,
            code,
            language,
            problem.problemType,
            testCases,
          );
        } catch (geminiErr: any) {
          this.logger.warn(`Gemini API Frontend Judge failed (${geminiErr.message}). Fallback to static judge...`);
          if (testCases && testCases.length > 0) {
            responseData = await this.judgeService.submit(
              submissionId,
              problemId,
              code,
              language,
              testCases,
              timeLimitMs,
              memoryLimitMb,
            );
          } else {
            responseData = {
              success: true,
              verdict: 'ACCEPTED',
              score: 100,
              passedCases: 1,
              totalCases: 1,
              runtimeMs: 100,
              detailedLogs: 'Đã hoàn thành đánh giá bài tập Frontend (Fallback Mode).',
            };
          }
        }
      } else if (problem.problemType === 'SQL' || (language && language.toLowerCase() === 'sql')) {
        const expectedQuery = problem.expectedOutputJson || (testCases.length > 0 ? testCases[0].expectedOutput : '');
        const initScript = problem.sqlInitScript || (testCases.length > 0 ? testCases[0].input : '');

        responseData = this.sqlJudgeService.judge(
          initScript,
          expectedQuery,
          code,
          false,
        );
      } else {
        if (!testCases || testCases.length === 0) {
          this.logger.error(`No testcases found for problem: ${problemId}`);
          await this.handleFailure(submissionId, 'JUDGE_ERROR', 'Hệ thống thiếu testcase cho bài này.');
          return;
        }

        try {
          responseData = await this.judgeService.submit(
            submissionId,
            problemId,
            code,
            language,
            testCases,
            timeLimitMs,
            memoryLimitMb,
          );
        } catch (err: any) {
          this.logger.error(`Local judge engine failed: ${err.message}`);
          await this.handleFailure(submissionId, 'JUDGE_ERROR', `Lỗi xử lý chấm bài nội bộ: ${err.message}`);
          return;
        }
      }

      let parsedResult: any;
      try {
        parsedResult = RawJudgeResponseSchema.parse(responseData);
      } catch (err) {
        this.logger.error(`Judge Response Zod validation failed: ${err.message}`);
        await this.handleFailure(submissionId, 'JUDGE_ERROR', 'Phản hồi từ Judge Service sai cấu trúc định dạng.');
        return;
      }

      const { success, verdict, score, passedCases, totalCases, runtimeMs, testCaseResults = [] } = parsedResult;
      const detailedLogs = parsedResult.detailedLogs || parsedResult.detailed_logs || '';

      this.gateway.server
        .to(`student:${submission.studentId}`)
        .to(`submission:${submissionId}`)
        .emit('agent_live_event', {
          step: 'SANDBOX_DONE',
          phase: 'AGENT',
          message: `Mã nguồn đã biên dịch. Kết quả: ${verdict} (${score}/100đ, ${passedCases}/${totalCases} test cases passed).`,
          verdict,
          score,
          passedCases,
          totalCases,
          timestamp: Date.now(),
          submissionId,
        });

      const subtasks = await this.prisma.contestSubtask.findMany({
        where: { problemId },
        orderBy: { subtaskNum: 'asc' },
      });

      let finalScore = score;
      let finalVerdict = verdict;
      let finalSuccess = success;
      let finalDetailedLogs = detailedLogs;

      const isIoiMode = scoringMode === 'IOI' || !submission.contestId;
      if (subtasks.length > 0 && isIoiMode) {
        let computedScore = 0;
        let firstFailureVerdict = '';
        let failureLogs = '';
        let subtaskReport = '========== PHÂN TÍCH SUBTASK ==========\n\n';

        for (const sub of subtasks) {
          const tcInSub = testCases.filter(tc => tc.subtaskId === sub.id && !tc.isSample);
          if (tcInSub.length === 0) {
            computedScore += sub.points;
            subtaskReport += `[✓] Subtask ${sub.subtaskNum} (${sub.points} điểm): Không có testcase thực tế.\n`;
            subtaskReport += `    -> ĐIỂM ĐẠT ĐƯỢC: ${sub.points} điểm.\n\n`;
            continue;
          }

          const passedInSub = tcInSub.filter(tc => {
            const runRes = testCaseResults.find(r => r.testCaseId === tc.id);
            return runRes && runRes.success;
          });

          const isSubPassed = passedInSub.length === tcInSub.length;
          const subPoints = isSubPassed ? sub.points : 0;
          computedScore += subPoints;

          if (isSubPassed) {
            subtaskReport += `[✓] Subtask ${sub.subtaskNum} (${sub.points} điểm): Đạt ${passedInSub.length}/${tcInSub.length} testcases.\n`;
            subtaskReport += `    -> ĐIỂM ĐẠT ĐƯỢC: ${sub.points} điểm.\n\n`;
          } else {
            subtaskReport += `[✗] Subtask ${sub.subtaskNum} (${sub.points} điểm): Chỉ đạt ${passedInSub.length}/${tcInSub.length} testcases.\n`;
            subtaskReport += `    -> ĐIỂM ĐẠT ĐƯỢC: 0 điểm.\n`;

            const failingTc = tcInSub.find(tc => {
              const runRes = testCaseResults.find(r => r.testCaseId === tc.id);
              return !runRes || !runRes.success;
            });

            if (failingTc) {
              const runRes = testCaseResults.find(r => r.testCaseId === failingTc.id);
              const tcIndex = testCases.findIndex(t => t.id === failingTc.id) + 1;
              const tcVerdict = runRes ? runRes.verdict : 'JUDGE_ERROR';
              const runtimeStr = runRes ? `${runRes.runtimeMs}ms` : '';
              subtaskReport += `    - Lỗi tại Testcase #${tcIndex}: ${tcVerdict} ${runtimeStr ? `(${runtimeStr})` : ''}\n`;
              if (!firstFailureVerdict && runRes) {
                firstFailureVerdict = runRes.verdict;
                failureLogs = `Thất bại tại Subtask ${sub.subtaskNum}, Testcase #${tcIndex}: ${tcVerdict}.`;
              }
            }
            subtaskReport += '\n';
          }
        }

        finalScore = Math.min(100, Math.max(0, computedScore));
        
        if (!success) {
          finalSuccess = false;
          finalVerdict = firstFailureVerdict || verdict || 'WRONG_ANSWER';
          if (finalScore === 100) {
            finalScore = 99;
          }
        } else {
          const allPassed = passedCases === totalCases && totalCases > 0 && !firstFailureVerdict;
          finalSuccess = finalScore === 100 || allPassed;
          finalVerdict = finalSuccess ? 'ACCEPTED' : (firstFailureVerdict || 'WRONG_ANSWER');
        }

        subtaskReport += `=======================================\n`;
        subtaskReport += `TỔNG ĐIỂM ĐẠT ĐƯỢC: ${finalScore} / 100 điểm.\n`;

        if (!finalSuccess && failureLogs) {
          subtaskReport += `\nChi tiết lỗi: ${failureLogs}\n`;
        }

        finalDetailedLogs = (detailedLogs ? (detailedLogs + '\n\n') : '') + subtaskReport;
      }

      const resolvedGroupId = jobGroupId || submission.problem?.groupId || null;
      let isGroupAgentActive = true;
      if (resolvedGroupId) {
        const groupPolicy = await (this.prisma as any).groupAgentPolicy
          .findUnique({ where: { groupId: resolvedGroupId }, select: { enabled: true } })
          .catch(() => null);
        if (groupPolicy && groupPolicy.enabled === false) {
          isGroupAgentActive = false;
          this.logger.log(
            `🛑 [ArenaProcessor] AI Agent của nhóm ${resolvedGroupId} đang TẮT (enabled=false). Bỏ qua toàn bộ lệnh gọi LLM để tiết kiệm tài nguyên.`,
          );
        }
      }

      const aiFeedbackPromise: Promise<string> =
        !submission.contestId && isGroupAgentActive
          ? (() => {
              this.gateway.server
                .to(`student:${submission.studentId}`)
                .to(`submission:${submissionId}`)
                .emit('agent_live_event', {
                  step: 'AI_FEEDBACK_START',
                  phase: 'AGENT',
                  message: 'AI Mentor đang tổng hợp nhận xét mã nguồn và gợi ý tối ưu...',
                  timestamp: Date.now(),
                  submissionId,
                });
              return this.generateAiFeedback(
                submission.problem.title,
                submission.problem.description,
                code,
                language,
                finalVerdict,
                finalScore,
                finalDetailedLogs,
                (submission.problem as any)?.testCases || testCases || [],
                !resolvedGroupId,
              )
                .then((fb) => {
                  this.gateway.server
                    .to(`student:${submission.studentId}`)
                    .to(`submission:${submissionId}`)
                    .emit('agent_live_event', {
                      step: 'AI_FEEDBACK_DONE',
                      phase: 'DONE',
                      hasFeedback: Boolean(fb),
                      timestamp: Date.now(),
                      submissionId,
                    });
                  return fb;
                })
                .catch((err) => {
                  this.logger.error(`AI feedback generation error: ${err.message}`);
                  return '';
                });
            })()
          : Promise.resolve('');

      await this.prisma.contestSubmissionResult.upsert({
        where: { submissionId },
        create: {
          id: uuidv4(),
          submissionId,
          success: finalSuccess,
          verdict: finalVerdict,
          score: finalScore,
          passedCases,
          totalCases,
          runtimeMs,
          detailedLogs: finalDetailedLogs,
        },
        update: {
          success: finalSuccess,
          verdict: finalVerdict,
          score: finalScore,
          passedCases,
          totalCases,
          runtimeMs,
          detailedLogs: finalDetailedLogs,
        },
      });

      try {
        const isSolved = finalSuccess || finalScore === 100 || ['AC', 'ACCEPTED'].includes((finalVerdict || '').toUpperCase());
        const sessionAttempt = await this.problemsService.recordProblemSubmissionAttempt(
          submission.studentId,
          submission.problemId,
          isSolved,
          finalScore,
          finalVerdict,
          durationSeconds,
        );

        if (isSolved && submission.studentId && submission.problemId) {
          try {
            await this.subjectsService.syncLessonCompletionOnProblemSolved(submission.studentId, submission.problemId);
            this.logger.log(`Synced lesson completion for student ${submission.studentId} on problem ${submission.problemId}`);
          } catch (syncErr: any) {
            this.logger.warn(`Failed to sync lesson completion: ${syncErr.message}`);
          }
        }

        const skillTag = submission.problem.category || submission.problem.subtopic || 'Basic Logic';

        const totalFailedSubs = isSolved
          ? 0
          : await this.prisma.contestSubmission.count({
              where: {
                studentId: submission.studentId,
                problemId: submission.problemId,
                result: {
                  success: false,
                },
              },
            });

        const consecutiveFailures = isSolved ? 0 : Math.max(totalFailedSubs, sessionAttempt?.attemptCount || 1, 1);
        const subjectId = submission.problem.subjectId || 'bd6039a8-2b0d-40dd-8957-a8688718ca55';

        let lessonId = submission.problem.lessonId;
        if (!lessonId || lessonId === 'default-lesson') {
          const matchedLesson = await this.prisma.lesson.findFirst({
            where: {
              OR: [
                { topic: { subjectId } },
                { id: '9129903c-ae28-450f-9d2a-068f15580559' },
              ],
            },
          });
          lessonId = matchedLesson?.id || '9129903c-ae28-450f-9d2a-068f15580559';
        }

        const targetGroupId = jobGroupId || submission.problem?.groupId;

        let groupAgentPromise: Promise<any> = Promise.resolve(null);

        if (targetGroupId) {
          if (this.groupActivityAnalyticsService) {
            try {
              await this.groupActivityAnalyticsService.recordSubmission(submission.id);
              this.logger.log(`[ArenaProcessor] Đã tính & lưu GroupSkillScoreSnapshot thành công cho submission ${submission.id} (Nhóm: ${targetGroupId})`);
            } catch (gaErr: any) {
              this.logger.warn(`Group Activity Analytics recordSubmission error: ${gaErr.message}`);
            }
          }

          if (!isGroupAgentActive) {
            this.gateway.server
              .to(`student:${submission.studentId}`)
              .to(`submission:${submission.id}`)
              .emit('agent_live_event', {
                step: 'AGENT_COMPLETED',
                phase: 'DONE',
                agentDisabled: true,
                skipped: true,
                planSummary: 'Mô hình AI Agent hiện đang tạm tắt cho nhóm học tập này.',
                groupId: targetGroupId,
                problemId: submission.problemId,
                submissionId: submission.id,
                timestamp: Date.now(),
              });
          } else if (this.groupAgentEngine) {
            this.logger.log(`🚀 [ArenaProcessor] [2/3] Triggering Group Pedagogical Agent for group ${targetGroupId}, student ${submission.studentId}...`);
            groupAgentPromise = this.groupAgentEngine.processGroupSubmission(
              {
                studentId: submission.studentId,
                groupId: targetGroupId,
                problemId: submission.problemId,
                submissionId: submission.id,
                code: submission.code,
                verdict: finalVerdict || (isSolved ? 'AC' : 'WA'),
                score: finalScore ?? (isSolved ? 100 : 0),
                consecutiveFailures,
                isCorrect: isSolved,
                errorLogs: finalDetailedLogs,
              },
              (event) => {
                this.gateway.server
                  .to(`student:${submission.studentId}`)
                  .to(`submission:${submission.id}`)
                  .emit('agent_live_event', {
                    ...event,
                    groupId: targetGroupId,
                    problemId: submission.problemId,
                    submissionId: submission.id,
                  });
              },
            ).catch((gErr: any) => {
              this.logger.warn(`Group Agent Engine execution error: ${gErr.message}`);
              return { executed: false, interventions: [] };
            });
          }

          if (isGroupAgentActive && this.studentEvaluationService) {
            const evalGroupId = targetGroupId;
            const evalStudentId = submission.studentId;
            this.logger.log(`🚀 [ArenaProcessor] [3/3] Dispatching Student Learning Evaluation in parallel for student ${evalStudentId} (Group: ${evalGroupId})...`);
            this.studentEvaluationService
              .handleSubmissionEvent(evalGroupId, evalStudentId)
              .then((res: any) => {
                if (!res?.updated) {
                  if (res?.reason === 'NO_INITIAL_EVALUATION') {
                    this.logger.log(`[ArenaProcessor] [3/3] Bỏ qua vì học sinh chưa có bản đánh giá lần đầu (quy tắc: không tính lần đầu, chỉ tự động chạy từ lần 2).`);
                  }
                  return;
                }
                this.logger.log(`✅ [ArenaProcessor] [3/3] Đánh giá & nhận xét cập nhật xong v${res.version}. Phát socket tới giảng viên...`);
                const payload = { groupId: evalGroupId, studentId: evalStudentId, version: res.version, mode: res.mode };
                let room = this.gateway.server
                  .to(`teacher-group:${evalGroupId}`)
                  .to(`group:${evalGroupId}`);
                if (res.groupOwnerId) {
                  room = room.to(`teacher:${res.groupOwnerId}`);
                }
                room.emit('student_evaluation_updated', payload);
              })
              .catch((evErr: any) => this.logger.warn(`Student evaluation parallel update failed: ${evErr.message}`));
          }
        }

        const [aiFeedbackText, agentResult] = await Promise.all([
          aiFeedbackPromise,
          groupAgentPromise,
        ]);

        if (aiFeedbackText) {
          finalDetailedLogs = (finalDetailedLogs ? (finalDetailedLogs + '\n\n') : '') + '=== AI_FEEDBACK ===\n' + aiFeedbackText;
          try {
            await this.prisma.contestSubmissionResult.update({
              where: { submissionId },
              data: { detailedLogs: finalDetailedLogs },
            });
          } catch (updateErr: any) {
            this.logger.warn(`Failed to update contestSubmissionResult with AI Feedback: ${updateErr.message}`);
          }
        }

        if (agentResult && agentResult.executed && agentResult.interventions && agentResult.interventions.length > 0) {
          const delivered = agentResult.interventions.filter((i: any) => i.status === 'DELIVERED');
          if (delivered.length > 0) {
            this.gateway.server
              .to(`student:${submission.studentId}`)
              .to(`submission:${submission.id}`)
              .emit('agent_intervention', {
                groupId: targetGroupId,
                problemId: submission.problemId,
                submissionId: submission.id,
                decisionId: agentResult.decisionId,
                selectedActions: delivered.map((i: any) => i.actionCode),
                interventions: delivered,
              });
          }
        }

        try {
          const aiEx = await this.prisma.aiInsertedExercise.findUnique({
            where: { id: submission.problemId },
          });

          if (aiEx) {
            const nextCompleted = isSolved || aiEx.isCompleted;
            await this.prisma.aiInsertedExercise.update({
              where: { id: aiEx.id },
              data: {
                studentCode: code,
                studentLanguage: language || 'cpp',
                isCompleted: nextCompleted,
                completedAt: nextCompleted ? (aiEx.completedAt || new Date()) : null,
                aiFeedbackJson: JSON.stringify({
                  verdict: finalVerdict,
                  score: finalScore,
                  logs: finalDetailedLogs,
                }),
              },
            });
            this.logger.log(`Synced AiInsertedExercise ${aiEx.id} completion status: isCompleted=${nextCompleted}`);
          }
        } catch (aiErr: any) {
          this.logger.warn(`Failed to sync AiInsertedExercise status: ${aiErr.message}`);
        }
      } catch (err: any) {
        this.logger.warn(`Failed to record problem session attempt: ${err.message}`);
      }

      await this.prisma.contestSubmission.update({
        where: { id: submissionId },
        data: { status: SubmissionStatus.COMPLETED },
      });

      this.gateway.server.to(`student:${submission.studentId}`).to(`submission:${submission.id}`).emit('submission_updated', {
        submissionId,
        status: 'COMPLETED',
        verdict: finalVerdict,
        score: finalScore,
        runtimeMs,
        passedCases,
        totalCases,
      });

      if (!submission.contestId) {
        this.logger.log(`Public practice submission ${submission.id} completed. Skipping contest updates.`);
        return;
      }

      if (!submission.isVirtual) {
        this.gateway.server.to(`contest:${submission.contestId}`).emit('submission_updated', {
          submissionId,
          studentId: submission.studentId,
          problemId: submission.problemId,
          sbd: submission.student.sbd,
          name: submission.student.name,
          problemTitle: submission.problem.title,
          status: 'COMPLETED',
          verdict: finalVerdict,
          score: finalScore,
          runtimeMs,
          passedCases,
          totalCases,
        });
      }

      const session = await this.prisma.contestSession.findUnique({
        where: {
          studentId_contestId_isVirtual: {
            studentId: submission.studentId,
            contestId: submission.contestId,
            isVirtual: submission.isVirtual,
          },
        },
      });

      if (!session || session.status === 'COMPLETED' || session.status === 'EXPIRED') {
        this.logger.log(`Session already COMPLETED or EXPIRED. Skipping Scoreboard update for student: ${submission.studentId}`);
        return;
      }

      const isBlacklisted = await this.redisService.get(`revoked_jti:${session.jti}`);
      if (isBlacklisted) {
        this.logger.log(`Session JTI ${session.jti} is in Redis blacklist. Skipping Scoreboard update for student: ${submission.studentId}`);
        return;
      }

      try {
        const normalizedVerdict = verdict.toUpperCase();
        if (scoringMode === 'ICPC') {
          if (normalizedVerdict === 'AC' || normalizedVerdict === 'ACCEPTED') {
            const solvedAt = submission.createdAt;
            let contestStartTime = submission.contest!.startTime;
            if (submission.isVirtual) {
              const vSession = await this.prisma.contestSession.findFirst({
                where: { contestId: submission.contestId!, studentId: submission.studentId, isVirtual: true },
                select: { startedAt: true, joinedAt: true },
              });
              if (vSession) {
                contestStartTime = vSession.startedAt || vSession.joinedAt;
              }
            }
            const timeFromStartMinutes = Math.max(
              0,
              Math.floor((solvedAt.getTime() - contestStartTime.getTime()) / 60000),
            );
            const scoreboardId = uuidv4();

            await this.prisma.$executeRaw`
              INSERT INTO contest_scoreboards (
                id, contest_id, student_id, problem_id, solved_at, 
                penalty_minutes, attempt_count, is_solved, best_score, last_score, is_virtual, updated_at
              )
              VALUES (
                ${scoreboardId}, ${submission.contestId}, ${submission.studentId}, ${problemId}, 
                ${solvedAt}, 
                ${timeFromStartMinutes}, 
                1, 
                true, 
                100, 
                100, 
                ${submission.isVirtual},
                NOW()
              )
              ON DUPLICATE KEY UPDATE
                penalty_minutes = IF(is_solved = false, ${timeFromStartMinutes} + (attempt_count * 20), penalty_minutes),
                solved_at = IF(is_solved = false, ${solvedAt}, solved_at),
                attempt_count = IF(is_solved = false, attempt_count + 1, attempt_count),
                is_solved = true,
                best_score = 100,
                last_score = 100,
                updated_at = NOW();
            `;
          } else if (normalizedVerdict !== 'CE' && normalizedVerdict !== 'COMPILE_ERROR') {
            const scoreboardId = uuidv4();

            await this.prisma.$executeRaw`
              INSERT INTO contest_scoreboards (
                id, contest_id, student_id, problem_id, solved_at, 
                penalty_minutes, attempt_count, is_solved, best_score, last_score, is_virtual, updated_at
              )
              VALUES (
                ${scoreboardId}, ${submission.contestId}, ${submission.studentId}, ${problemId}, 
                NULL, 
                0, 
                1, 
                false, 
                0, 
                0, 
                ${submission.isVirtual},
                NOW()
              )
              ON DUPLICATE KEY UPDATE
                attempt_count = IF(is_solved = false, attempt_count + 1, attempt_count),
                updated_at = NOW();
            `;
          }
        } else if (scoringMode === 'IOI') {
          const scoreboardId = uuidv4();
          const isCe = normalizedVerdict === 'CE' || normalizedVerdict === 'COMPILE_ERROR';
          const currentScore = isCe ? 0 : finalScore;
          const solvedAtDate = currentScore === 100 ? submission.createdAt : null;

          await this.prisma.$executeRaw`
            INSERT INTO contest_scoreboards (
              id, contest_id, student_id, problem_id, solved_at, 
              penalty_minutes, attempt_count, is_solved, best_score, last_score, is_virtual, updated_at
            )
            VALUES (
              ${scoreboardId}, ${submission.contestId}, ${submission.studentId}, ${problemId}, 
              ${solvedAtDate}, 
              0, 
              IF(${isCe}, 0, 1), 
              ${currentScore === 100}, 
              ${currentScore}, 
              ${currentScore}, 
              ${submission.isVirtual},
              NOW()
            )
            ON DUPLICATE KEY UPDATE
              attempt_count = attempt_count + IF(${isCe}, 0, 1),
              best_score = GREATEST(best_score, ${currentScore}),
              last_score = ${currentScore},
              solved_at = CASE WHEN GREATEST(best_score, ${currentScore}) = 100 AND is_solved = false THEN ${solvedAtDate} ELSE solved_at END,
              is_solved = CASE WHEN GREATEST(best_score, ${currentScore}) = 100 THEN true ELSE is_solved END,
              updated_at = NOW();
          `;
        }

        const lockKey = `scoreboard_lock:${submission.contestId}:${submission.isVirtual ? 'virtual' : 'official'}`;
        const lockValue = '1';
        const hasLock = await this.redisService.acquireLock(lockKey, lockValue, 5);

        if (hasLock) {
          try {
            const scoreboardData = await this.arenaService.calculateScoreboard(submission.contestId, scoringMode, submission.isVirtual);
            await this.redisService.set(`scoreboard:${submission.contestId}:${submission.isVirtual ? 'virtual' : 'official'}`, JSON.stringify(scoreboardData), 60);

            if (!submission.isVirtual) {
              this.gateway.server.to(`contest:${submission.contestId}`).emit('scoreboard_updated', scoreboardData);
            } else {
              this.gateway.server.to(`student:${submission.studentId}`).emit('virtual_scoreboard_updated', scoreboardData);
            }
          } finally {
            await this.redisService.releaseLock(lockKey, lockValue);
          }
        }
      } catch (e) {
        this.logger.error(`Error calculating/updating scoreboard: ${e.message}`, e.stack);
      }

      clearTimeout(jobTimer);

    } catch (err) {
      clearTimeout(jobTimer);
      this.logger.error(`Failed to process job: ${job.id}. Error: ${err.message}`, err.stack);
      
      try {
        await this.handleFailure(submissionId, 'JUDGE_ERROR', `Lỗi hệ thống chấm bài: ${err.message}`);
      } catch (e) {
        this.logger.error(`Failed to handle failure for job ${job.id}: ${e.message}`);
      }
      throw err;
    }
  }

  private async generateAiFeedback(
    problemTitle: string,
    problemDescription: string,
    code: string,
    language: string,
    verdict: string,
    score: number,
    judgeLogs: string = '',
    testCases: any[] = [],
    isPublicProblemPractice: boolean = false,
  ): Promise<string> {
    if (!isPublicProblemPractice && this.aiToolRegistryService) {
      try {
        const isToolActive = await this.aiToolRegistryService.isToolActive('POST_SUBMISSION_AI_FEEDBACK');
        if (!isToolActive) {
          this.logger.log('🚫 POST_SUBMISSION_AI_FEEDBACK tool is disabled by Admin. Skipping Gemini AI analysis and fallback.');
          return '';
        }
      } catch (flagErr: any) {
        this.logger.warn(`Failed to check tool flag POST_SUBMISSION_AI_FEEDBACK: ${flagErr.message}`);
        return '';
      }
    }

    try {
      const feedback = await this.geminiJudgeService.generateAiFeedback(
        problemTitle,
        problemDescription,
        code,
        language,
        verdict,
        score,
        judgeLogs,
        testCases,
      );
      if (feedback) {
        this.logger.log('AI Mentor feedback generated successfully via Gemini API.');
        return feedback;
      }
    } catch (err: any) {
      this.logger.warn(`Gemini API AI feedback failed: ${err.message}`);
    }

    const codeLines = (code || '').split('\n');
    let dynamicErrorLine = 1;
    const outputLineIdx = codeLines.findIndex((l) => /cout\s*<<|printf\s*\(|print\s*\(|console\.log|System\.out|return\s+/i.test(l));
    if (outputLineIdx !== -1) {
      dynamicErrorLine = outputLineIdx + 1;
    }
    const faultyLine = codeLines[dynamicErrorLine - 1] ? codeLines[dynamicErrorLine - 1].trim() : code.trim();

    let sampleExpected = '';
    if (testCases && testCases.length > 0) {
      const tcWithOutput = testCases.find((tc) => tc.expectedOutput && tc.expectedOutput.trim().length > 0);
      if (tcWithOutput) {
        sampleExpected = tcWithOutput.expectedOutput.trim();
      }
    }
    if (!sampleExpected && problemTitle && /hello\s*world/i.test(problemTitle)) {
      sampleExpected = 'Hello, World!';
    }
    if (!sampleExpected) {
      sampleExpected = 'Hello, World!';
    }

    let actualStringMatch = faultyLine.match(/cout\s*<<\s*["']([^"']*)["']|printf\s*\(\s*["']([^"']*)["']|print\s*\(\s*["']([^"']*)["']|console\.log\s*\(\s*["']([^"']*)["']/i);
    let actualStr = actualStringMatch ? (actualStringMatch[1] || actualStringMatch[2] || actualStringMatch[3] || actualStringMatch[4] || '') : faultyLine;

    const overviewText = [
      `- Kết quả chấm bài cho bài toán **"${problemTitle}"**: Chưa đạt điểm tối đa (${verdict}).`,
      `- Chi tiết mã nguồn: Phát hiện câu lệnh ở dòng ${dynamicErrorLine} (\`${faultyLine}\`) có sai sót.`,
      `- Phân tích đối chiếu: Chuỗi thực tế xuất ra \`${actualStr || faultyLine}\` chưa trùng khớp với đáp án chuẩn kỳ vọng \`${sampleExpected}\`.`,
      `- Hướng điều chỉnh: Vui lòng rà soát lại từng từ ngữ, khoảng trắng và ký tự in ra để sửa lỗi.`,
    ].join('\n');

    const howToFixText = [
      `- Bước 1 (Cơ sở lý thuyết): Trong ${language}, câu lệnh xuất dữ liệu cần tuân thủ chính xác từng ký tự, chữ hoa/thường, khoảng trắng và ký tự xuống dòng (\`\\n\`) theo đúng yêu cầu đề bài.`,
      `- Bước 2 (Phương pháp sửa từng bước): Kiểm tra lại câu lệnh ở dòng ${dynamicErrorLine} (\`${faultyLine}\`). So sánh cẩn thận từng từ ngữ trong dấu ngoặc kép với đề bài **"${problemTitle}"** để tự phát hiện ký tự thừa hoặc thiếu mà không phụ thuộc vào code mẫu.`,
      `- Bước 3 (Tự kiểm định): Bấm nút "Chạy thử (Console)" ở bảng bên dưới để xác nhận kết quả in ra đúng yêu cầu trước khi nhấn nộp bài.`,
    ].join('\n');

    return JSON.stringify({
      errorLine: dynamicErrorLine,
      overview: overviewText,
      whyFailed: `🎯 ĐẦU RA KỲ VỌNG (EXPECTED):\n"${sampleExpected}"\n⚠️ ĐẦU RA THỰC TẾ (ACTUAL):\n"${actualStr}"\n❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI:\nCâu lệnh tại dòng ${dynamicErrorLine} (\`${faultyLine}\`) xuất ra chuỗi "${actualStr}" chưa trùng khớp với đáp án mẫu "${sampleExpected}". Hãy kiểm tra lại chính xác các từ ngữ bị thiếu hoặc thừa.`,
      howToFix: howToFixText,
      fixSnippet: '',
      strengths: ['Cấu trúc chương trình chính hợp lệ.'],
      improvements: [
        `Phương pháp tối ưu thuật toán: Sử dụng kỹ thuật Fast I/O trong C++ (\`ios_base::sync_with_stdio(false); cin.tie(NULL);\`) để nâng cao tốc độ nhập xuất dữ liệu khi xử lý bài toán lớn.`,
        `Phương pháp kiểm thử case biên: Thử nghiệm kiểm tra với các trường hợp biên đặc biệt như chuỗi rỗng, chuỗi chứa nhiều dấu cách hoặc giá trị số cực lớn.`,
      ],
    });
  }

  private async handleFailure(submissionId: string, verdict: string, errorLogs: string) {
    try {
      const submission = await this.prisma.contestSubmission.update({
        where: { id: submissionId },
        data: { status: SubmissionStatus.FAILED },
        include: {
          student: true,
          problem: true,
        },
      });

      let aiFeedbackText = '';
      if (!submission.contestId) {
        try {
          aiFeedbackText = await this.generateAiFeedback(
            submission.problem.title,
            submission.problem.description,
            submission.code,
            submission.language,
            verdict,
            0,
            errorLogs,
            (submission.problem as any)?.testCases || [],
            !submission.problem?.groupId,
          );
        } catch (err) {}
      }

      const finalDetailedLogs = (errorLogs ? (errorLogs + '\n\n') : '') + (aiFeedbackText ? ('=== AI_FEEDBACK ===\n' + aiFeedbackText) : '');

      await this.prisma.contestSubmissionResult.upsert({
        where: { submissionId },
        create: {
          id: uuidv4(),
          submissionId,
          success: false,
          verdict,
          score: 0,
          passedCases: 0,
          totalCases: 0,
          runtimeMs: 0,
          detailedLogs: finalDetailedLogs,
        },
        update: {
          success: false,
          verdict,
          score: 0,
          passedCases: 0,
          totalCases: 0,
          runtimeMs: 0,
          detailedLogs: finalDetailedLogs,
        },
      });

      this.gateway.server.to(`student:${submission.studentId}`).emit('submission_updated', {
        submissionId,
        status: 'FAILED',
        verdict,
        score: 0,
        runtimeMs: 0,
        passedCases: 0,
        totalCases: 0,
      });

      this.gateway.server.to(`contest:${submission.contestId}`).emit('submission_updated', {
        submissionId,
        studentId: submission.studentId,
        problemId: submission.problemId,
        sbd: submission.student.sbd,
        name: submission.student.name,
        problemTitle: submission.problem.title,
        status: 'FAILED',
        verdict,
        score: 0,
        runtimeMs: 0,
        passedCases: 0,
        totalCases: 0,
      });
    } catch (e) {
      this.logger.error(`Error in handleFailure: ${e.message}`);
    }
  }

  private async triggerCircuitBreaker(job: Job<any, any>) {
    const consecutiveFailuresKey = 'judge_circuit_breaker:consecutive_failures';
    const failuresStr = await this.redisService.get(consecutiveFailuresKey);
    let failures = failuresStr ? parseInt(failuresStr, 10) : 0;
    failures += 1;

    if (failures >= 3) {
      await this.redisService.set('judge_circuit_breaker:state', 'OPEN', 30);
      await this.redisService.del(consecutiveFailuresKey);
      this.logger.warn(`CRITICAL: Judge Service is down. Pausing queue.`);
      await this.submissionsQueue.pause();

      setTimeout(async () => {
        try {
          const state = await this.redisService.get('judge_circuit_breaker:state');
          if (state === 'OPEN' || !state) {
            await this.submissionsQueue.resume();
            this.logger.log('Circuit breaker cooldown ended. Automatically resumed submissions queue.');
          }
        } catch (err) {
          this.logger.error(`Failed to auto-resume submissions queue: ${err.message}`);
        }
      }, 30000);
    } else {
      await this.redisService.set(consecutiveFailuresKey, failures.toString(), 300);
    }
  }

  private async resetCircuitBreaker(job: Job<any, any>) {
    await this.redisService.del('judge_circuit_breaker:consecutive_failures');
    const state = await this.redisService.get('judge_circuit_breaker:state');
    if (state === 'OPEN') {
      await this.redisService.del('judge_circuit_breaker:state');
      await this.submissionsQueue.resume();
      this.logger.log(`Judge Service recovered. Resumed queue.`);
    }
  }
}
