import { Injectable, Logger, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../database/prisma.service';

export class CreateTeacherFeedbackDto {
  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  feedbackText?: string;

  @IsOptional()
  @IsString()
  socraticFollowUp?: string;

  @IsOptional()
  @IsString()
  responseId?: string;
}

@Injectable()
export class TheoryFeedbackService {
  private readonly logger = new Logger(TheoryFeedbackService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createFeedback(
    noteId: string,
    teacherId: string,
    teacherRole: string,
    dto: CreateTeacherFeedbackDto,
  ) {
    const note = await this.prisma.theoryNote.findUnique({
      where: { id: noteId },
      include: {
        student: { select: { id: true, name: true } },
      },
    });

    if (!note) {
      throw new NotFoundException('Sổ tay lý thuyết không tồn tại.');
    }

    const isOwner = await this.prisma.group.findFirst({
      where: {
        id: note.groupId,
        createdById: teacherId,
      },
    });

    if (teacherRole !== 'ADMIN' && !isOwner) {
      const hasPerm = await this.prisma.userGroupPermission.findFirst({
        where: { groupId: note.groupId, userId: teacherId },
      });
      if (!hasPerm) {
        throw new ForbiddenException('Bạn không có quyền quản lý nhóm này.');
      }
    }

    const rawContent = (dto.content || dto.feedbackText || '').trim();
    if (!rawContent) {
      throw new BadRequestException('Nội dung phản hồi không được để trống.');
    }

    const content = dto.socraticFollowUp?.trim()
      ? `${rawContent}\n\n[Câu hỏi gợi mở tiếp theo]: ${dto.socraticFollowUp.trim()}`
      : rawContent;

    const feedback = await this.prisma.theoryFeedback.create({
      data: {
        noteId,
        responseId: dto.responseId || null,
        teacherId,
        content,
      },
    });

    if (dto.responseId) {
      await this.prisma.theoryResponse.update({
        where: { id: dto.responseId },
        data: { status: 'REVIEWED' },
      });
    }

    await this.prisma.studentNotification.create({
      data: {
        studentId: note.studentId,
        groupId: note.groupId,
        type: 'THEORY_FEEDBACK',
        refId: feedback.id,
        title: `Phản hồi mới từ Giảng viên về Sổ tay lý thuyết`,
        body: content.length > 120 ? `${content.substring(0, 120)}...` : content,
        isRead: false,
      },
    });

    this.logger.log(`Created feedback from teacher ${teacherId} for student ${note.studentId} on note ${noteId}`);

    return {
      success: true,
      feedback,
    };
  }

  async getStudentNotifications(studentId: string, groupId: string) {
    const notifications = await this.prisma.studentNotification.findMany({
      where: {
        studentId,
        groupId,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const alertIds = notifications
      .filter((n) => n.type === 'TEACHER_ACTIVITY_NOTE')
      .map((n) => n.refId);

    const feedbackIds = notifications
      .filter((n) => n.type === 'THEORY_FEEDBACK')
      .map((n) => n.refId);

    const alerts =
      alertIds.length > 0
        ? await this.prisma.groupSkillAlert.findMany({
            where: { id: { in: alertIds } },
          })
        : [];

    const problemIds = [...new Set(alerts.map((a) => a.problemId).filter(Boolean))];
    const problems =
      problemIds.length > 0
        ? await this.prisma.contestProblem.findMany({
            where: { id: { in: problemIds } },
            select: { id: true, title: true },
          })
        : [];

    const submissionIds = [...new Set(alerts.map((a) => a.submissionId).filter(Boolean))];
    const submissions =
      submissionIds.length > 0
        ? await this.prisma.contestSubmission.findMany({
            where: { id: { in: submissionIds } },
            include: { result: true },
          })
        : [];

    const problemAiAnalyses =
      problemIds.length > 0
        ? await this.prisma.groupProblemAiAnalysis.findMany({
            where: {
              groupId,
              problemId: { in: problemIds },
            },
          })
        : [];

    const problemMap = new Map(problems.map((p) => [p.id, p]));
    const alertMap = new Map(alerts.map((a) => [a.id, a]));
    const submissionMap = new Map(submissions.map((s) => [s.id, s]));
    const problemAiMap = new Map(problemAiAnalyses.map((pa) => [pa.problemId, pa]));

    const feedbacks =
      feedbackIds.length > 0
        ? await this.prisma.theoryFeedback.findMany({
            where: { id: { in: feedbackIds } },
            include: {
              note: {
                select: { id: true, title: true, problemId: true },
              },
              response: {
                include: {
                  item: {
                    select: { id: true, question: true, type: true },
                  },
                },
              },
            },
          })
        : [];

    const feedbackMap = new Map(feedbacks.map((f) => [f.id, f]));

    const enrichedNotifications = notifications.map((n) => {
      let category = 'GENERAL';
      let meta: any = null;

      if (n.type === 'TEACHER_ACTIVITY_NOTE') {
        category = 'SKILL_ALERT';
        const alert = alertMap.get(n.refId);
        if (alert) {
          const problem = alert.problemId ? problemMap.get(alert.problemId) : null;
          const sub = alert.submissionId ? submissionMap.get(alert.submissionId) : null;

          let reasons: Array<{ type: string; value: number; threshold: number; text: string }> = [];
          try {
            if (alert.reasonsJson) {
              const parsed = JSON.parse(alert.reasonsJson);
              if (Array.isArray(parsed)) {
                reasons = parsed.map((r: any) => {
                  if (typeof r === 'string') {
                    return { type: 'INFO', value: 0, threshold: 0, text: r };
                  }
                  const isRisk = r.type === 'RISK';
                  const text = isRisk
                    ? `Rủi ro: ${r.value}% (Ngưỡng: ${r.threshold}%)`
                    : `Thành thạo: ${r.value}% (Dưới ngưỡng: ${r.threshold}%)`;
                  return {
                    type: r.type || 'INFO',
                    value: r.value || 0,
                    threshold: r.threshold || 0,
                    text,
                  };
                });
              }
            }
          } catch {
            reasons = [];
          }

          let teacherNotes: any[] = [];
          try {
            if (alert.teacherNotesJson) teacherNotes = JSON.parse(alert.teacherNotesJson);
          } catch {
            teacherNotes = [];
          }

          let aiComment: string | null = null;
          let detailedLogs = sub?.result?.detailedLogs || '';
          if (detailedLogs) {
            if (detailedLogs.includes('=== AI_REVIEW ===') || detailedLogs.includes('=== AI_FEEDBACK ===')) {
              try {
                const marker = detailedLogs.includes('=== AI_REVIEW ===') ? '=== AI_REVIEW ===' : '=== AI_FEEDBACK ===';
                const parts = detailedLogs.split(marker);
                let commentPart = parts[1] || '';
                if (commentPart.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
                  commentPart = commentPart.split('=== GROUP_SKILL_SNAPSHOT ===')[0];
                }
                aiComment = commentPart.trim() || null;
              } catch (e) {}
            }
          }

          if (!aiComment && alert.problemId) {
            try {
              const pa = problemAiMap.get(alert.problemId);
              if (pa?.analysisJson) {
                const parsed = JSON.parse(pa.analysisJson);
                aiComment = parsed.overview || parsed.summary || parsed.feedback || null;
              }
            } catch (e) {}
          }

          meta = {
            skillTag: alert.skillTag,
            alertLevel: alert.alertLevel,
            riskScore: alert.riskScore,
            masteryScore: alert.masteryScore,
            problemId: alert.problemId,
            problemTitle: problem ? problem.title : null,
            submissionId: alert.submissionId,
            reasons,
            teacherNotes,
            submission: sub
              ? {
                  id: sub.id,
                  code: sub.code,
                  language: sub.language,
                  verdict: sub.result?.verdict || sub.status || 'PENDING',
                  score: sub.result?.score ?? null,
                  passedCases: sub.result?.passedCases ?? null,
                  totalCases: sub.result?.totalCases ?? null,
                  runtimeMs: sub.result?.runtimeMs ?? null,
                  aiComment,
                }
              : null,
          };
        }
      } else if (n.type === 'THEORY_FEEDBACK') {
        category = 'THEORY_FEEDBACK';
        const feedback = feedbackMap.get(n.refId);
        if (feedback) {
          meta = {
            noteId: feedback.noteId,
            noteTitle: feedback.note?.title || null,
            problemId: feedback.note?.problemId || null,
            isSocratic: !!feedback.responseId,
            questionText: feedback.response?.item?.question || null,
            questionType: feedback.response?.item?.type || null,
            studentAnswer: feedback.response?.answerText || null,
            fullFeedback: feedback.content,
          };
        }
      }

      return {
        ...n,
        category,
        meta,
      };
    });

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return {
      success: true,
      notifications: enrichedNotifications,
      unreadCount,
    };
  }

  async markNotificationAsRead(notificationId: string, studentId: string) {
    const notification = await this.prisma.studentNotification.findUnique({
      where: { id: notificationId },
    });

    if (!notification || notification.studentId !== studentId) {
      throw new NotFoundException('Thông báo không tồn tại.');
    }

    const updated = await this.prisma.studentNotification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });

    return {
      success: true,
      notification: updated,
    };
  }
}
