import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DktEngineService, DktEvaluationResult } from '../dkt-engine.service';

export interface UpdateLearnerStateParams {
  studentId: string;
  lessonId?: string;
  problemId?: string;
  isLessonCompleted?: boolean;
  watchedSeconds?: number;
  isProblemSolved?: boolean;
  problemScore?: number;
}

export interface RecordSkillEvidenceParams {
  studentId: string;
  subjectId: string;
  skillTag: string;
  isCorrect: boolean;
  attemptDurationSeconds?: number;
  evidenceContext?: string;
  eventId?: string;
}

export interface RecordErrorPatternParams {
  studentId: string;
  problemId: string;
  lessonId?: string;
  errorCategory: 'SYNTAX_ERROR' | 'LOGICAL_ERROR' | 'TIME_LIMIT_EXCEEDED' | 'MEMORY_LIMIT_EXCEEDED' | 'RUNTIME_ERROR' | 'CONCEPTUAL_MISCONCEPTION';
  errorMessage: string;
  codeSnippet?: string;
  detectedMisconception?: string;
}

export interface SaveSessionSummaryParams {
  studentId: string;
  lessonId?: string;
  summary: string;
  strugglingConcepts?: string[];
  keyTakeaways?: string[];
  recommendedNextSteps?: string[];
}

@Injectable()
export class LearnerStateUpdateToolsService {
  private readonly logger = new Logger(LearnerStateUpdateToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dktEngine: DktEngineService,
  ) {}

  async updateLearnerState(params: UpdateLearnerStateParams): Promise<{
    success: boolean;
    updatedEntities: string[];
    details: any;
  }> {
    const {
      studentId,
      lessonId,
      problemId,
      isLessonCompleted,
      watchedSeconds,
      isProblemSolved,
      problemScore,
    } = params;

    const updatedEntities: string[] = [];
    const details: any = {};

    if (lessonId) {
      const existing = await this.prisma.studentLessonProgress.findUnique({
        where: { studentId_lessonId: { studentId, lessonId } },
      });

      if (existing) {
        const updated = await this.prisma.studentLessonProgress.update({
          where: { id: existing.id },
          data: {
            ...(isLessonCompleted !== undefined ? { isCompleted: isLessonCompleted } : {}),
            ...(isLessonCompleted ? { completedAt: new Date() } : {}),
            ...(watchedSeconds !== undefined
              ? {
                  watchedSeconds: Math.max(existing.watchedSeconds, watchedSeconds),
                  maxPositionSeconds: Math.max(existing.maxPositionSeconds, watchedSeconds),
                  lastPositionSeconds: watchedSeconds,
                }
              : {}),
          },
        });
        updatedEntities.push('student_lesson_progress');
        details.lessonProgress = { id: updated.id, isCompleted: updated.isCompleted };
      } else {
        const created = await this.prisma.studentLessonProgress.create({
          data: {
            studentId,
            lessonId,
            isCompleted: Boolean(isLessonCompleted),
            watchedSeconds: watchedSeconds || 0,
            completedAt: isLessonCompleted ? new Date() : null,
          },
        });
        updatedEntities.push('student_lesson_progress');
        details.lessonProgress = { id: created.id, isCompleted: created.isCompleted };
      }
    }

    if (problemId) {
      const session = await this.prisma.studentProblemSession.findFirst({
        where: { studentId, problemId },
        orderBy: { lastActiveAt: 'desc' },
      });

      if (session) {
        const updatedSession = await this.prisma.studentProblemSession.update({
          where: { id: session.id },
          data: {
            ...(isProblemSolved !== undefined ? { isSolved: isProblemSolved } : {}),
            ...(problemScore !== undefined ? { score: problemScore } : {}),
            ...(isProblemSolved ? { verdict: 'AC' } : {}),
            endTime: isProblemSolved ? new Date() : session.endTime,
          },
        });
        updatedEntities.push('student_problem_sessions');
        details.problemSession = { id: updatedSession.id, isSolved: updatedSession.isSolved, score: updatedSession.score };
      }
    }

    this.logger.log(`[update_learner_state] Updated state for student ${studentId}: [${updatedEntities.join(', ')}]`);

    return {
      success: true,
      updatedEntities,
      details,
    };
  }

  async recordSkillEvidence(params: RecordSkillEvidenceParams): Promise<{
    success: boolean;
    dktEvaluation: DktEvaluationResult;
    evidenceLogged: string;
    isIdempotentReplay?: boolean;
  }> {
    const {
      studentId,
      subjectId,
      skillTag,
      isCorrect,
      evidenceContext = 'Bằng chứng thực thi code từ submission/bài tập',
      eventId,
    } = params;

    if (eventId) {
      const existingLog = await this.prisma.chatbotLog.findFirst({
        where: {
          studentId,
          userKey: `SKILL_EVIDENCE_${eventId}`,
        },
      });

      if (existingLog && existingLog.contextJson) {
        try {
          const cached = JSON.parse(existingLog.contextJson);
          this.logger.log(`[record_skill_evidence] Idempotent hit for eventId '${eventId}'. Skipping duplicate DKT update.`);
          return {
            success: true,
            dktEvaluation: cached.dktEvaluation,
            evidenceLogged: `[Idempotent Cached] Sự kiện '${eventId}' đã được xử lý trước đó. Giữ nguyên điểm thành thạo.`,
            isIdempotentReplay: true,
          };
        } catch {}
      }
    }

    const dktResult = await this.dktEngine.updateSkillMastery(
      studentId,
      subjectId,
      skillTag,
      isCorrect,
    );

    if (eventId) {
      await this.prisma.chatbotLog.create({
        data: {
          studentId,
          userKey: `SKILL_EVIDENCE_${eventId}`,
          message: `Idempotency checkpoint for ${eventId}`,
          reply: `Skill: ${skillTag}, isCorrect: ${isCorrect}`,
          contextJson: JSON.stringify({
            eventId,
            skillTag,
            isCorrect,
            dktEvaluation: dktResult,
            processedAt: new Date().toISOString(),
          }),
        },
      });
    }

    this.logger.log(
      `[record_skill_evidence] DKT Bayesian Update for Student ${studentId} on '${skillTag}': ${dktResult.previousMasteryPercent}% -> ${dktResult.updatedMasteryPercent}% (Outcome: ${isCorrect ? 'AC' : 'FAIL'})`,
    );

    return {
      success: true,
      dktEvaluation: dktResult,
      evidenceLogged: `Ghi nhận bằng chứng thực nghiệm: "${evidenceContext}". DKT update rule điều chỉnh điểm thành thạo kỹ năng "${skillTag}" ${dktResult.deltaPercent >= 0 ? '+' : ''}${dktResult.deltaPercent}%.`,
      isIdempotentReplay: false,
    };
  }

  async recordErrorPattern(params: RecordErrorPatternParams): Promise<{
    success: boolean;
    errorRecordId: string;
    analysisLogged: string;
  }> {
    const {
      studentId,
      problemId,
      lessonId,
      errorCategory,
      errorMessage,
      codeSnippet,
      detectedMisconception,
    } = params;

    const analysis = `Phân loại lỗi: [${errorCategory}] - Chi tiết: ${errorMessage}. Ngộ nhận khái niệm: ${detectedMisconception || 'Chưa xác định'}.`;

    const session = await this.prisma.studentProblemSession.findFirst({
      where: { studentId, problemId },
      orderBy: { lastActiveAt: 'desc' },
    });

    let sessionId = session?.id || 'session-created';

    if (session) {
      await this.prisma.studentProblemSession.update({
        where: { id: session.id },
        data: {
          verdict: errorCategory,
          attemptCount: session.attemptCount + 1,
        },
      });
    } else {
      const created = await this.prisma.studentProblemSession.create({
        data: {
          studentId,
          problemId,
          lessonId,
          attemptCount: 1,
          isSolved: false,
          verdict: errorCategory,
        },
      });
      sessionId = created.id;
    }

    await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'ERROR_PATTERN_TRACE',
        message: `Error Pattern Log for problem ${problemId}: ${errorCategory}`,
        reply: analysis,
        contextJson: JSON.stringify({
          problemId,
          lessonId,
          errorCategory,
          errorMessage,
          codeSnippet: codeSnippet ? codeSnippet.substring(0, 500) : null,
          detectedMisconception,
        }),
      },
    });

    this.logger.log(`[record_error_pattern] Error pattern '${errorCategory}' logged for student ${studentId}.`);

    return {
      success: true,
      errorRecordId: sessionId,
      analysisLogged: analysis,
    };
  }

  async saveSessionSummary(params: SaveSessionSummaryParams): Promise<{
    success: boolean;
    summaryLogId: string;
    savedAt: string;
  }> {
    const {
      studentId,
      lessonId,
      summary,
      strugglingConcepts = [],
      keyTakeaways = [],
      recommendedNextSteps = [],
    } = params;

    const sessionPayload = {
      summary,
      strugglingConcepts,
      keyTakeaways,
      recommendedNextSteps,
      savedAt: new Date().toISOString(),
    };

    const chatLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'SESSION_SUMMARY',
        message: `Tóm tắt phiên học${lessonId ? ` bài ${lessonId}` : ''}`,
        reply: summary,
        contextJson: JSON.stringify(sessionPayload),
      },
    });

    this.logger.log(`[save_session_summary] Session summary saved for student ${studentId} (Log ID: ${chatLog.id}).`);

    return {
      success: true,
      summaryLogId: chatLog.id,
      savedAt: chatLog.createdAt.toISOString(),
    };
  }
}
