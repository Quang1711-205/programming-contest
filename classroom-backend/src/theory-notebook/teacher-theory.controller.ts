import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { RequireAiTool } from './tool-registry/require-ai-tool.decorator';
import { AiToolGuard } from './tool-registry/ai-tool.guard';
import { TheoryFeedbackService, CreateTeacherFeedbackDto } from './theory-feedback.service';
import { PrismaService } from '../database/prisma.service';

@Controller('groups/:groupId/teacher/theory-notes')
@UseGuards(JwtAuthGuard, RolesGuard, AiToolGuard)
@RequireAiTool('GROUP_THEORY_NOTEBOOK')
export class TeacherTheoryController {
  constructor(
    private readonly feedbackService: TheoryFeedbackService,
    private readonly prisma: PrismaService,
  ) {}

  private async assertTeacherManageGroup(teacherId: string, teacherRole: string, groupId: string) {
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

  @Get()
  @Roles('TEACHER', 'ADMIN')
  async listGroupTheoryNotes(
    @Param('groupId') groupId: string,
    @Query('studentId') studentId?: string,
    @Query('problemId') problemId?: string,
    @Query('pendingOnly') pendingOnly?: string,
    @GetUser() user?: any,
  ) {
    await this.assertTeacherManageGroup(user.sub, user.role, groupId);

    const whereClause: any = { groupId };
    if (studentId) whereClause.studentId = studentId;
    if (problemId) whereClause.problemId = problemId;

    const notes = await this.prisma.theoryNote.findMany({
      where: whereClause,
      include: {
        student: {
          select: { id: true, name: true, sbd: true, class: true },
        },
        items: {
          orderBy: { orderIndex: 'asc' },
          include: {
            responses: {
              include: {
                feedbacks: {
                  orderBy: { createdAt: 'desc' },
                },
              },
            },
          },
        },
        feedbacks: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const formatted = notes.map((n) => {
      const theorySections = n.theoryJson ? JSON.parse(n.theoryJson) : [];
      const errorSignatures = n.errorSignaturesJson ? JSON.parse(n.errorSignaturesJson) : [];
      const socraticItems = n.items.filter((i) => i.type === 'SOCRATIC');
      const pendingSocraticCount = socraticItems.filter((i) =>
        i.responses.some((r) => r.status === 'PENDING_REVIEW' || r.status === 'SUBMITTED'),
      ).length;

      const mcqItems = n.items.filter((i) => i.type === 'MCQ');
      const mcqAnswered = mcqItems.filter((i) => i.responses.length > 0).length;
      const mcqCorrect = mcqItems.filter((i) => i.responses.some((r) => r.isCorrect)).length;

      return {
        id: n.id,
        version: n.version,
        isLatest: n.isLatest,
        title: n.title,
        summary: n.summary,
        student: n.student,
        problemId: n.problemId,
        createdAt: n.createdAt,
        errorSignatures,
        theorySections,
        items: n.items.map((item) => {
          const resp = item.responses[0] || null;
          return {
            id: item.id,
            type: item.type,
            orderIndex: item.orderIndex,
            question: item.question,
            options: item.optionsJson ? JSON.parse(item.optionsJson) : null,
            correctIndex: item.correctIndex,
            explanation: item.explanation,
            purpose: item.purpose,
            userResponse: resp
              ? {
                  id: resp.id,
                  selectedIndex: resp.selectedIndex,
                  isCorrect: resp.isCorrect,
                  answerText: resp.answerText,
                  status: resp.status,
                  updatedAt: resp.updatedAt,
                  feedbacks: resp.feedbacks || [],
                }
              : null,
          };
        }),
        feedbacks: n.feedbacks,
        pendingSocraticCount,
        hasPendingReview: pendingSocraticCount > 0,
        mcqStats: {
          total: mcqItems.length,
          answered: mcqAnswered,
          correct: mcqCorrect,
        },
        feedbackCount: n.feedbacks.length,
      };
    });

    const result = pendingOnly === 'true' ? formatted.filter((f) => f.hasPendingReview) : formatted;

    return {
      success: true,
      notes: result,
    };
  }

  @Get(':noteId')
  @Roles('TEACHER', 'ADMIN')
  async getNoteDetails(
    @Param('groupId') groupId: string,
    @Param('noteId') noteId: string,
    @Query('view') view: 'summary' | 'full' = 'full',
    @GetUser() user?: any,
  ) {
    await this.assertTeacherManageGroup(user.sub, user.role, groupId);

    const note = await this.prisma.theoryNote.findUnique({
      where: { id: noteId },
      include: {
        student: {
          select: { id: true, name: true, sbd: true, class: true },
        },
        items: {
          orderBy: { orderIndex: 'asc' },
          include: {
            responses: true,
          },
        },
        feedbacks: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!note || note.groupId !== groupId) {
      throw new ForbiddenException('Không tìm thấy sổ tay lý thuyết trong nhóm này.');
    }

    const theorySections = note.theoryJson ? JSON.parse(note.theoryJson) : [];
    const errorSignatures = note.errorSignaturesJson ? JSON.parse(note.errorSignaturesJson) : [];

    if (view === 'summary') {
      return {
        success: true,
        view: 'summary',
        note: {
          id: note.id,
          title: note.title,
          summary: note.summary,
          student: note.student,
          version: note.version,
          createdAt: note.createdAt,
          errorSignatures,
          theorySections,
        },
      };
    }

    return {
      success: true,
      view: 'full',
      note: {
        id: note.id,
        title: note.title,
        summary: note.summary,
        student: note.student,
        version: note.version,
        isLatest: note.isLatest,
        createdAt: note.createdAt,
        errorSignatures,
        theorySections,
        items: note.items.map((item) => ({
          id: item.id,
          type: item.type,
          orderIndex: item.orderIndex,
          question: item.question,
          options: item.optionsJson ? JSON.parse(item.optionsJson) : null,
          correctIndex: item.correctIndex,
          explanation: item.explanation,
          purpose: item.purpose,
          studentResponse: item.responses[0] || null,
        })),
        feedbacks: note.feedbacks,
      },
    };
  }

  @Post(':noteId/feedback')
  @Roles('TEACHER', 'ADMIN')
  async createFeedback(
    @Param('groupId') groupId: string,
    @Param('noteId') noteId: string,
    @Body() dto: CreateTeacherFeedbackDto,
    @GetUser() user: any,
  ) {
    await this.assertTeacherManageGroup(user.sub, user.role, groupId);
    return this.feedbackService.createFeedback(noteId, user.sub, user.role, dto);
  }
}
