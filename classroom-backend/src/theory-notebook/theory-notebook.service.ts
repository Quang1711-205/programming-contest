import { Injectable, Logger, NotFoundException, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { TheoryInputCollectorService } from './theory-input.collector';
import { TheoryPromptBuilder } from './llm/theory-prompt.builder';
import { TheoryGeminiClient } from './llm/theory-gemini.client';
import { TheoryOutputValidator, ValidatedTheoryPayload } from './llm/theory-output.validator';
import { VietnamRateLimiterService } from './llm/vietnam-rate-limiter.service';

export interface GenerateNotebookResult {
  status: 'SUCCESS' | 'NO_DATA' | 'EMPTY';
  message: string;
  note?: any;
  rateLimitInfo?: any;
}

@Injectable()
export class TheoryNotebookService {
  private readonly logger = new Logger(TheoryNotebookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inputCollector: TheoryInputCollectorService,
    private readonly geminiClient: TheoryGeminiClient,
    private readonly validator: TheoryOutputValidator,
    private readonly rateLimiter: VietnamRateLimiterService,
  ) {}

  async getLatestNote(studentId: string, groupId: string, problemId?: string) {
    const whereClause: any = {
      studentId,
      groupId,
      isLatest: true,
    };
    if (problemId) {
      whereClause.problemId = problemId;
    }

    const note = await this.prisma.theoryNote.findFirst({
      where: whereClause,
      include: {
        items: {
          orderBy: { orderIndex: 'asc' },
          include: {
            responses: {
              where: { studentId },
            },
          },
        },
        feedbacks: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const rateLimitInfo = await this.rateLimiter.checkRateLimit(studentId, groupId, problemId);

    if (!note) {
      return {
        status: 'EMPTY',
        message: 'Bạn chưa có cuốn sổ tay lý thuyết nào.',
        rateLimitInfo,
      };
    }

    return {
      status: 'SUCCESS',
      note: this.formatStudentNote(note),
      rateLimitInfo,
    };
  }

  async generateNotebook(
    studentId: string,
    groupId: string,
    problemId?: string,
    isManualRegenerate: boolean = false,
  ): Promise<GenerateNotebookResult> {
    try {
      const rateLimitCheck = await this.rateLimiter.assertRateLimit(studentId, groupId, problemId);

      const context = await this.inputCollector.collect(studentId, groupId, problemId);

      if (context.isStreakAllAc) {
        this.logger.log(`Student ${studentId} has a streak of AC submissions in group ${groupId}. Returning NO_DATA.`);
        return {
          status: 'NO_DATA',
          message: 'Không có dữ liệu - bạn đã hoàn thành chính xác các bài nộp gần đây!',
          rateLimitInfo: rateLimitCheck,
        };
      }

      if (context.representativeErrors.length === 0) {
        return {
          status: 'EMPTY',
          message: 'Chưa có lịch sử làm bài bị lỗi trong nhóm để tạo sổ tay lý thuyết.',
          rateLimitInfo: rateLimitCheck,
        };
      }

      const systemPrompt = TheoryPromptBuilder.buildSystemPrompt();
      const userPrompt = TheoryPromptBuilder.buildUserPrompt(context);
      const forbiddenTitles = context.representativeErrors.map((e) => e.problemTitle);

      const geminiResult = await this.geminiClient.generateContent(systemPrompt, userPrompt);

      const validated: ValidatedTheoryPayload = this.validator.validate(geminiResult.parsedJson, forbiddenTitles);

      const savedNote = await this.prisma.$transaction(async (tx) => {
        await tx.theoryNote.updateMany({
          where: {
            studentId,
            groupId,
            problemId: problemId || null,
            isLatest: true,
          },
          data: { isLatest: false },
        });

        const prevCount = await tx.theoryNote.count({
          where: { studentId, groupId, problemId: problemId || null },
        });

        const newVersion = prevCount + 1;

        const note = await tx.theoryNote.create({
          data: {
            studentId,
            groupId,
            problemId: problemId || null,
            version: newVersion,
            isLatest: true,
            title: validated.title,
            summary: validated.summary,
            errorSignaturesJson: JSON.stringify(validated.errorSignatures),
            sourceSubmissionIdsJson: JSON.stringify(context.representativeErrors.map((e) => e.submissionId)),
            inputSnapshotJson: JSON.stringify({
              skillsSummary: context.skillsSummary,
              representativeErrorsCount: context.representativeErrors.length,
            }),
            theoryJson: JSON.stringify(validated.theorySections),
            llmModel: geminiResult.modelUsed,
            keyIndex: geminiResult.keyIndex,
            tokensUsed: geminiResult.tokensUsed,
            latencyMs: geminiResult.latencyMs,
          },
        });

        let itemOrder = 1;
        for (const q of validated.practiceQuiz) {
          await tx.theoryItem.create({
            data: {
              noteId: note.id,
              type: 'MCQ',
              orderIndex: itemOrder++,
              question: q.question,
              optionsJson: JSON.stringify(q.options),
              correctIndex: q.correctIndex,
              explanation: q.explanation,
            },
          });
        }

        for (const sq of validated.socraticQuestions) {
          await tx.theoryItem.create({
            data: {
              noteId: note.id,
              type: 'SOCRATIC',
              orderIndex: itemOrder++,
              question: sq.question,
              purpose: sq.purpose,
            },
          });
        }

        return note;
      });

      const refreshed = await this.prisma.theoryNote.findUnique({
        where: { id: savedNote.id },
        include: {
          items: {
            orderBy: { orderIndex: 'asc' },
            include: {
              responses: {
                where: { studentId },
              },
            },
          },
          feedbacks: {
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      const refreshedRateLimit = await this.rateLimiter.checkRateLimit(studentId, groupId, problemId);

      return {
        status: 'SUCCESS',
        message: 'Sổ tay lý thuyết cá nhân hóa đã được khởi tạo thành công.',
        note: this.formatStudentNote(refreshed),
        rateLimitInfo: refreshedRateLimit,
      };
    } catch (err: any) {
      this.logger.error(
        `Error generating theory notebook (student=${studentId}, group=${groupId}, problem=${problemId}): ${err.message}`,
        err.stack,
      );
      if (err instanceof HttpException) {
        throw err;
      }
      throw new HttpException(
        err.message || 'Không thể tạo sổ tay lý thuyết lúc này. Vui lòng thử lại sau ít phút.',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async getNoteHistory(studentId: string, groupId: string, problemId?: string) {
    const whereClause: any = { studentId, groupId };
    if (problemId) {
      whereClause.problemId = problemId;
    }

    const notes = await this.prisma.theoryNote.findMany({
      where: whereClause,
      include: {
        items: {
          select: {
            id: true,
            type: true,
            correctIndex: true,
            responses: {
              where: { studentId },
              select: {
                id: true,
                selectedIndex: true,
                isCorrect: true,
                answerText: true,
                status: true,
              },
            },
          },
        },
      },
      orderBy: { version: 'desc' },
    });

    return notes.map((n) => {
      const totalItems = n.items.length;
      const answeredItems = n.items.filter((it) => it.responses && it.responses.length > 0);
      const answeredCount = answeredItems.length;
      const correctMcqCount = n.items.filter(
        (it) => it.type === 'MCQ' && it.responses?.[0]?.isCorrect === true,
      ).length;

      return {
        id: n.id,
        version: n.version,
        title: n.title,
        summary: n.summary,
        createdAt: n.createdAt,
        isLatest: n.isLatest,
        totalItems,
        answeredCount,
        correctMcqCount,
      };
    });
  }

  async getNoteById(studentId: string, groupId: string, noteId: string) {
    const note = await this.prisma.theoryNote.findFirst({
      where: {
        id: noteId,
        studentId,
        groupId,
      },
      include: {
        items: {
          orderBy: { orderIndex: 'asc' },
          include: {
            responses: {
              where: { studentId },
            },
          },
        },
        feedbacks: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!note) {
      throw new NotFoundException('Phiên sổ tay lý thuyết không tồn tại hoặc bạn không có quyền truy cập.');
    }

    const rateLimitInfo = await this.rateLimiter.checkRateLimit(studentId, groupId, note.problemId || undefined);

    return {
      status: 'SUCCESS',
      note: this.formatStudentNote(note),
      rateLimitInfo,
    };
  }

  private formatStudentNote(note: any) {
    if (!note) return null;

    const theorySections = note.theoryJson ? JSON.parse(note.theoryJson) : [];
    const errorSignatures = note.errorSignaturesJson ? JSON.parse(note.errorSignaturesJson) : [];

    const formattedItems = (note.items || []).map((item: any) => {
      const resp = item.responses?.[0];
      const hasAnswered = Boolean(resp);

      return {
        id: item.id,
        type: item.type,
        orderIndex: item.orderIndex,
        question: item.question,
        options: item.optionsJson ? JSON.parse(item.optionsJson) : null,
        purpose: item.purpose,
        correctIndex: hasAnswered ? item.correctIndex : undefined,
        explanation: hasAnswered ? item.explanation : undefined,
        userResponse: resp
          ? {
              id: resp.id,
              selectedIndex: resp.selectedIndex,
              isCorrect: resp.isCorrect,
              answerText: resp.answerText,
              status: resp.status,
              updatedAt: resp.updatedAt,
            }
          : null,
      };
    });

    return {
      id: note.id,
      studentId: note.studentId,
      groupId: note.groupId,
      problemId: note.problemId,
      version: note.version,
      isLatest: note.isLatest,
      title: note.title,
      summary: note.summary,
      errorSignatures,
      theorySections,
      items: formattedItems,
      feedbacks: (note.feedbacks || []).map((f: any) => ({
        id: f.id,
        responseId: f.responseId,
        content: f.content,
        createdAt: f.createdAt,
      })),
      createdAt: note.createdAt,
    };
  }
}
