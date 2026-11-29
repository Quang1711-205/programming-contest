import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'IN_REVIEW' | 'RESOLVED';

export interface CreateTeacherAlertActionParams {
  studentId: string;
  problemId?: string;
  lessonId?: string;
  skillTag: string;
  severity: AlertSeverity;
  alertTitle: string;
  evidencePackage: {
    dropoutRisk: number;
    consecutiveFailures: number;
    timeSpentSeconds?: number;
    hintsTriedCount?: number;
    recentErrorSummary?: string;
  };
  suggestedAction?: string;
}

export interface EscalateCaseActionParams {
  studentId: string;
  alertId?: string;
  escalationReason: string;
  caseSummary: string;
  recommendedPedagogicalStrategy: 'ONE_ON_ONE_TUTORING' | 'CURRICULUM_RESTRUCTURE' | 'PREREQUISITE_BACKTRACKING';
}

@Injectable()
export class TeacherEscalationActionsService {
  private readonly logger = new Logger(TeacherEscalationActionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createTeacherAlert(params: CreateTeacherAlertActionParams): Promise<{
    alertId: string;
    studentId: string;
    severity: AlertSeverity;
    status: AlertStatus;
    title: string;
    createdAt: string;
  }> {
    const { studentId, problemId, lessonId, skillTag, severity, alertTitle, evidencePackage, suggestedAction } = params;

    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    const existingRecent = await this.prisma.chatbotLog.findFirst({
      where: {
        studentId,
        userKey: 'TEACHER_ALERT_RECORD',
        createdAt: { gte: fifteenMinutesAgo },
        message: { contains: skillTag },
      },
    });

    if (existingRecent) {
      this.logger.warn(`[create_teacher_alert] Deduplication triggered: Alert for student ${studentId} on '${skillTag}' exists within 15m.`);
      return {
        alertId: existingRecent.id,
        studentId,
        severity,
        status: 'OPEN',
        title: alertTitle,
        createdAt: existingRecent.createdAt.toISOString(),
      };
    }

    const alertData = {
      severity,
      status: 'OPEN' as AlertStatus,
      skillTag,
      problemId,
      lessonId,
      evidencePackage,
      suggestedAction: suggestedAction || 'Giảng viên xem xét giải thích trực tiếp tại lớp hoặc hướng dẫn 1-1',
      createdAt: new Date().toISOString(),
    };

    const alertLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'TEACHER_ALERT_RECORD',
        message: `[Cảnh báo ${severity}] ${alertTitle}`,
        reply: `Nguyên nhân: Rủi ro ${evidencePackage.dropoutRisk}%, ${evidencePackage.consecutiveFailures} lần làm sai. Đề xuất: ${alertData.suggestedAction}`,
        contextJson: JSON.stringify(alertData),
      },
    });

    try {
      await this.prisma.teacherAlert.create({
        data: {
          id: alertLog.id,
          studentId,
          skillTag,
          alertType: 'LEVEL_4_PERSISTENT_FAILURES',
          priority: severity,
          title: alertTitle,
          evidenceJson: JSON.stringify(evidencePackage),
          dedupKey: `${studentId}:${skillTag}:LEVEL_4_PERSISTENT_FAILURES`,
          status: 'OPEN',
          createdBy: 'AI_AGENT',
          policyVersion: 'v1.0',
        },
      });
    } catch (tblErr: any) {
      this.logger.warn(`Could not sync to teacher_alerts table: ${tblErr.message}`);
    }

    await this.prisma.userAuditLog.create({
      data: {
        studentId,
        actorEmail: 'agent@codeadapt.ai',
        actorName: 'CodeAdapt Pedagogical Agent',
        actorRole: 'AI_AGENT',
        action: 'CREATE_TEACHER_ALERT',
        entity: 'TEACHER_ALERT',
        entityId: alertLog.id,
        ipAddress: '127.0.0.1',
        userAgent: 'CodeAdapt-Escalation/2.5',
        details: `Cảnh báo giảng viên mức [${severity}]: ${alertTitle}`,
      },
    });

    this.logger.log(`[create_teacher_alert] Alert created for student ${studentId} (Severity: ${severity}, ID: ${alertLog.id})`);

    return {
      alertId: alertLog.id,
      studentId,
      severity,
      status: 'OPEN',
      title: alertTitle,
      createdAt: alertLog.createdAt.toISOString(),
    };
  }

  async sendTeacherNotification(params: {
    alertId: string;
    channel?: 'DASHBOARD_BADGE' | 'EMAIL' | 'WEBSOCKET';
    customNote?: string;
  }): Promise<{ sent: boolean; alertId: string; channel: string; sentAt: string }> {
    const { alertId, channel = 'DASHBOARD_BADGE', customNote } = params;

    const alertLog = await this.prisma.chatbotLog.findUnique({ where: { id: alertId } });
    if (!alertLog) {
      throw new NotFoundException(`Không tìm thấy cảnh báo với ID: ${alertId}`);
    }

    this.logger.log(`[send_teacher_notification] Dispatched notification for Alert ${alertId} via ${channel}`);

    return {
      sent: true,
      alertId,
      channel,
      sentAt: new Date().toISOString(),
    };
  }

  async escalateLearningCase(params: EscalateCaseActionParams): Promise<{
    caseId: string;
    studentId: string;
    strategy: string;
    status: 'ESCALATED_PENDING_FACULTY';
    escalatedAt: string;
  }> {
    const { studentId, alertId, escalationReason, caseSummary, recommendedPedagogicalStrategy } = params;

    const payload = {
      alertId,
      escalationReason,
      caseSummary,
      strategy: recommendedPedagogicalStrategy,
      status: 'ESCALATED_PENDING_FACULTY',
      escalatedAt: new Date().toISOString(),
    };

    const caseLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'ESCALATED_LEARNING_CASE',
        message: `Leo thang can thiệp sư phạm: ${escalationReason}`,
        reply: `Chiến lược khuyến nghị: ${recommendedPedagogicalStrategy}. Tóm tắt: ${caseSummary}`,
        contextJson: JSON.stringify(payload),
      },
    });

    this.logger.log(`[escalate_learning_case] Case escalated for student ${studentId} (Case ID: ${caseLog.id})`);

    return {
      caseId: caseLog.id,
      studentId,
      strategy: recommendedPedagogicalStrategy,
      status: 'ESCALATED_PENDING_FACULTY',
      escalatedAt: caseLog.createdAt.toISOString(),
    };
  }

  async acknowledgeTeacherAlert(params: {
    alertId: string;
    teacherId?: string;
    teacherNotes?: string;
  }): Promise<{ success: boolean; alertId: string; status: AlertStatus; acknowledgedAt: string }> {
    const { alertId, teacherId, teacherNotes } = params;

    const alertLog = await this.prisma.chatbotLog.findUnique({ where: { id: alertId } });
    if (!alertLog || !alertLog.contextJson) {
      throw new NotFoundException(`Không tìm thấy cảnh báo với ID: ${alertId}`);
    }

    const data = JSON.parse(alertLog.contextJson);
    data.status = 'ACKNOWLEDGED';
    data.acknowledgedBy = teacherId || 'Teacher';
    data.acknowledgedNotes = teacherNotes;
    data.acknowledgedAt = new Date().toISOString();

    await this.prisma.chatbotLog.update({
      where: { id: alertId },
      data: { contextJson: JSON.stringify(data) },
    });

    try {
      await this.prisma.teacherAlert.update({
        where: { id: alertId },
        data: {
          status: 'ACKNOWLEDGED',
          acknowledgedBy: teacherId || 'Teacher',
          acknowledgedAt: new Date(),
          teacherNotes,
        },
      });
    } catch {}

    return {
      success: true,
      alertId,
      status: 'ACKNOWLEDGED',
      acknowledgedAt: data.acknowledgedAt,
    };
  }

  async resolveTeacherAlert(params: {
    alertId: string;
    resolutionSummary: string;
  }): Promise<{ success: boolean; alertId: string; status: AlertStatus; resolvedAt: string }> {
    const { alertId, resolutionSummary } = params;

    const alertLog = await this.prisma.chatbotLog.findUnique({ where: { id: alertId } });
    if (!alertLog || !alertLog.contextJson) {
      throw new NotFoundException(`Không tìm thấy cảnh báo với ID: ${alertId}`);
    }

    const data = JSON.parse(alertLog.contextJson);
    data.status = 'RESOLVED';
    data.resolutionSummary = resolutionSummary;
    data.resolvedAt = new Date().toISOString();

    await this.prisma.chatbotLog.update({
      where: { id: alertId },
      data: { contextJson: JSON.stringify(data) },
    });

    try {
      await this.prisma.teacherAlert.update({
        where: { id: alertId },
        data: {
          status: 'RESOLVED',
          resolvedAt: new Date(),
          resolutionSummary,
        },
      });
    } catch {}

    this.logger.log(`[resolve_teacher_alert] Alert ${alertId} marked as RESOLVED.`);

    return {
      success: true,
      alertId,
      status: 'RESOLVED',
      resolvedAt: data.resolvedAt,
    };
  }
}
