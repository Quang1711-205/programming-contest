import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export interface SendLearningMessageParams {
  studentId: string;
  messageType: 'ENCOURAGEMENT' | 'CONCEPT_NUDGE' | 'MILESTONE_CONGRATS' | 'STUDY_STRATEGY';
  title: string;
  content: string;
  displayLocation?: 'TOAST' | 'CHAT_BOT' | 'BANNER';
}

export interface SendPracticeReminderParams {
  studentId: string;
  pendingProblemsCount: number;
  targetLessonTitle?: string;
  reminderTone?: 'GENTLE' | 'URGENT' | 'MOTIVATIONAL';
}

export interface SendProgressFeedbackParams {
  studentId: string;
  subjectId: string;
  masteryDelta: number;
  masteredSkills: string[];
  feedbackCommentary: string;
}

export interface ScheduleNotificationParams {
  studentId: string;
  notificationType: string;
  title: string;
  body: string;
  scheduledFor: string;
}

@Injectable()
export class LearnerCommunicationActionsService {
  private readonly logger = new Logger(LearnerCommunicationActionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async sendLearningMessage(params: SendLearningMessageParams): Promise<{
    messageId: string;
    studentId: string;
    messageType: string;
    deliveredAt: string;
  }> {
    const { studentId, messageType, title, content, displayLocation = 'TOAST' } = params;

    const payload = {
      messageType,
      title,
      content,
      displayLocation,
      sentAt: new Date().toISOString(),
    };

    const chatLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'LEARNER_MESSAGE_COMMUNICATION',
        message: `[${messageType}] ${title}`,
        reply: content,
        contextJson: JSON.stringify(payload),
      },
    });

    this.logger.log(`[send_learning_message] Sent message '${title}' to student ${studentId} (ID: ${chatLog.id})`);

    return {
      messageId: chatLog.id,
      studentId,
      messageType,
      deliveredAt: chatLog.createdAt.toISOString(),
    };
  }

  async sendPracticeReminder(params: SendPracticeReminderParams): Promise<{
    reminderId: string;
    studentId: string;
    reminderText: string;
    sentAt: string;
  }> {
    const { studentId, pendingProblemsCount, targetLessonTitle = 'bài học hiện tại', reminderTone = 'GENTLE' } = params;

    let reminderText = `Bạn có ${pendingProblemsCount} bài tập bổ trợ đang chờ hoàn thành trong ${targetLessonTitle}. Hãy dành 15 phút luyện tập để củng cố kỹ năng nhé!`;
    if (reminderTone === 'MOTIVATIONAL') {
      reminderText = `🔥 Bạn đang tiến bộ rất tốt! Chỉ còn ${pendingProblemsCount} bài tập nữa để hoàn tất mục tiêu làm chủ ${targetLessonTitle}. Tiếp tục phát huy nào!`;
    } else if (reminderTone === 'URGENT') {
      reminderText = `⚠️ Bài tập bổ trợ (${pendingProblemsCount} bài) cần được hoàn thành sớm để tránh bị hổng kiến thức trước khi bước sang chủ đề tiếp theo.`;
    }

    const chatLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'PRACTICE_REMINDER',
        message: `Nhắc nhở luyện tập (${pendingProblemsCount} bài)`,
        reply: reminderText,
        contextJson: JSON.stringify({ pendingProblemsCount, reminderTone, targetLessonTitle }),
      },
    });

    this.logger.log(`[send_practice_reminder] Sent reminder to student ${studentId} (Tone: ${reminderTone})`);

    return {
      reminderId: chatLog.id,
      studentId,
      reminderText,
      sentAt: chatLog.createdAt.toISOString(),
    };
  }

  async sendProgressFeedback(params: SendProgressFeedbackParams): Promise<{
    feedbackId: string;
    studentId: string;
    summary: string;
    sentAt: string;
  }> {
    const { studentId, subjectId, masteryDelta, masteredSkills, feedbackCommentary } = params;

    const summary = `Điểm thành thạo kỹ năng của bạn đã tăng ${masteryDelta >= 0 ? '+' : ''}${masteryDelta.toFixed(1)}%. Các kỹ năng tiến bộ: [${masteredSkills.join(', ')}]. ${feedbackCommentary}`;

    const chatLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'PROGRESS_FEEDBACK',
        message: 'Phản hồi tiến độ học tập thích ứng',
        reply: summary,
        contextJson: JSON.stringify({ subjectId, masteryDelta, masteredSkills, feedbackCommentary }),
      },
    });

    return {
      feedbackId: chatLog.id,
      studentId,
      summary,
      sentAt: chatLog.createdAt.toISOString(),
    };
  }

  async scheduleLearningNotification(params: ScheduleNotificationParams): Promise<{
    scheduledId: string;
    studentId: string;
    scheduledFor: string;
    status: 'SCHEDULED';
  }> {
    const { studentId, notificationType, title, body, scheduledFor } = params;

    const payload = {
      notificationType,
      title,
      body,
      scheduledFor,
      status: 'SCHEDULED',
      createdAt: new Date().toISOString(),
    };

    const chatLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'SCHEDULED_NOTIFICATION',
        message: `[Lên lịch ${notificationType}] ${title}`,
        reply: body,
        contextJson: JSON.stringify(payload),
      },
    });

    this.logger.log(`[schedule_learning_notification] Scheduled notification for student ${studentId} at ${scheduledFor} (ID: ${chatLog.id})`);

    return {
      scheduledId: chatLog.id,
      studentId,
      scheduledFor,
      status: 'SCHEDULED',
    };
  }

  async cancelScheduledNotification(params: {
    scheduledId: string;
    cancellationReason?: string;
  }): Promise<{ success: boolean; scheduledId: string; status: 'CANCELLED' }> {
    const { scheduledId, cancellationReason = 'Người học đã hoàn thành bài tập sớm' } = params;

    const log = await this.prisma.chatbotLog.findUnique({ where: { id: scheduledId } });
    if (!log || !log.contextJson) {
      throw new NotFoundException(`Không tìm thấy thông báo đã lên lịch với ID: ${scheduledId}`);
    }

    const payload = JSON.parse(log.contextJson);
    payload.status = 'CANCELLED';
    payload.cancelledAt = new Date().toISOString();
    payload.cancellationReason = cancellationReason;

    await this.prisma.chatbotLog.update({
      where: { id: scheduledId },
      data: { contextJson: JSON.stringify(payload) },
    });

    this.logger.log(`[cancel_scheduled_notification] Cancelled scheduled notification ${scheduledId}`);

    return {
      success: true,
      scheduledId,
      status: 'CANCELLED',
    };
  }
}
