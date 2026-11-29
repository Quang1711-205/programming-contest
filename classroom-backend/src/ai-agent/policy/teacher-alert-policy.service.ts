import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';

export type AlertType =
  | 'LEVEL_4_PERSISTENT_FAILURES'
  | 'ANOMALOUS_RISK_HIGH_SCORE'
  | 'DROPOUT_WARNING'
  | 'INTERVENTION_INEFFECTIVE';

export type AlertPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface AlertTriggerContext {
  studentId: string;
  studentName?: string;
  subjectId?: string;
  groupId?: string;
  skillTag: string;
  problemId?: string;
  level: number;
  assessmentScore: number;
  consecutiveFailures: number;
  dropoutRisk?: number;
  dktMasteryPercent?: number;
  interventionsTried?: Array<{
    type: string;
    description: string;
    timestamp: string;
  }>;
  cycleCount?: number;
  reassessmentStatus?: 'IMPROVED' | 'NO_CHANGE' | 'WORSENED';
  correlationId?: string;
  decisionId?: string;
}

export interface AlertEvaluationResult {
  shouldAlert: boolean;
  alertType?: AlertType;
  priority?: AlertPriority;
  title?: string;
  evidence?: Record<string, any>;
  triggeredRule?: string;
  dedupKey?: string;
  isDuplicate?: boolean;
  aggregated?: boolean;
  alertId?: string;
  recurrenceCount?: number;
}

@Injectable()
export class TeacherAlertPolicyService {
  private readonly logger = new Logger(TeacherAlertPolicyService.name);
  public static readonly POLICY_VERSION = 'v1.0';

  private readonly inMemoryAlertCooldown = new Map<string, number>();

  private readonly failureThreshold = Number(process.env.ALERT_CONSECUTIVE_FAILURES_THRESHOLD) || 3;
  private readonly dropoutRiskThreshold = Number(process.env.ALERT_DROPOUT_RISK_THRESHOLD) || 0.75;
  private readonly dedupWindowMs = (Number(process.env.ALERT_DEDUP_WINDOW_MINUTES) || 15) * 60 * 1000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService?: RedisService,
  ) {}

  async evaluateAndTriggerAlert(context: AlertTriggerContext): Promise<AlertEvaluationResult> {
    const {
      studentId,
      skillTag,
      level,
      assessmentScore,
      consecutiveFailures,
      dropoutRisk = 0,
      dktMasteryPercent,
      reassessmentStatus,
      interventionsTried = [],
    } = context;

    let shouldAlert = false;
    let alertType: AlertType | undefined;
    let priority: AlertPriority = 'LOW';
    let title = '';
    let triggeredRule = '';
    const evidence: Record<string, any> = {
      assessmentScore,
      level,
      consecutiveFailures,
      dropoutRisk,
      dktMasteryPercent,
      evaluatedAt: new Date().toISOString(),
    };

    if (reassessmentStatus === 'WORSENED' || (reassessmentStatus === 'NO_CHANGE' && (context.cycleCount ?? 0) >= 2)) {
      shouldAlert = true;
      alertType = 'INTERVENTION_INEFFECTIVE';
      priority = 'CRITICAL';
      triggeredRule = `Can thiệp AI không cải thiện sau ${context.cycleCount || 2} chu kỳ (kết quả: ${reassessmentStatus})`;
      title = `Can thiệp sư phạm AI không hiệu quả trên kỹ năng "${skillTag}"`;
      evidence.reassessmentStatus = reassessmentStatus;
      evidence.cycleCount = context.cycleCount;
    }
    else if (level === 4 && consecutiveFailures >= this.failureThreshold) {
      shouldAlert = true;
      alertType = 'LEVEL_4_PERSISTENT_FAILURES';
      priority = 'HIGH';
      triggeredRule = `Học sinh Mức 4 thất bại ${consecutiveFailures} lần liên tiếp (ngưỡng >= ${this.failureThreshold})`;
      title = `Học sinh Mức 4 bế tắc liên tiếp ${consecutiveFailures} lần trên kỹ năng "${skillTag}"`;
      evidence.failureThreshold = this.failureThreshold;
    }
    else if (level === 1 && (dropoutRisk >= 0.70 || (dktMasteryPercent !== null && dktMasteryPercent !== undefined && dktMasteryPercent < 35))) {
      shouldAlert = true;
      alertType = 'ANOMALOUS_RISK_HIGH_SCORE';
      priority = 'MEDIUM';
      triggeredRule = `Điểm cao (${assessmentScore}) nhưng rủi ro bỏ cuộc ${Math.round(dropoutRisk * 100)}% (nghi vấn gian lận/học vẹt)`;
      title = `Tín hiệu bất thường: Điểm cao nhưng rủi ro cao trên kỹ năng "${skillTag}"`;
      evidence.anomalyType = 'HIGH_SCORE_HIGH_RISK';
    }
    else if (dropoutRisk >= this.dropoutRiskThreshold) {
      shouldAlert = true;
      alertType = 'DROPOUT_WARNING';
      priority = 'HIGH';
      triggeredRule = `Mô hình LightGBM dự đoán nguy cơ bỏ học ${Math.round(dropoutRisk * 100)}% (ngưỡng >= ${Math.round(this.dropoutRiskThreshold * 100)}%)`;
      title = `Cảnh báo nguy cơ bỏ cuộc cao (${Math.round(dropoutRisk * 100)}%) trên kỹ năng "${skillTag}"`;
      evidence.dropoutRiskThreshold = this.dropoutRiskThreshold;
    }

    if (!shouldAlert || !alertType) {
      return { shouldAlert: false };
    }

    const dedupKey = `${studentId}:${skillTag}:${alertType}`;

    let existingOpenAlert: any = null;
    try {
      existingOpenAlert = await this.prisma.teacherAlert.findFirst({
        where: {
          dedupKey,
          status: { in: ['OPEN', 'MONITORING', 'WAITING_TEACHER', 'ACKNOWLEDGED', 'IN_PROGRESS'] },
        },
        orderBy: { createdAt: 'desc' },
      });
    } catch (err: any) {
      this.logger.warn(`Không thể tìm kiếm cảnh báo mở trước đó: ${err.message}`);
    }

    const nowIso = new Date().toISOString();
    const eventItem = {
      eventId: `evt_${Date.now()}`,
      timestamp: nowIso,
      alertType,
      priority,
      triggeredRule,
      level,
      consecutiveFailures,
      dropoutRisk,
      dktMasteryPercent,
      reassessmentStatus,
      cycleCount: context.cycleCount,
      decisionId: context.decisionId,
      correlationId: context.correlationId,
      evidenceSummary: title,
    };

    if (existingOpenAlert) {
      try {
        let prevEvidence: any = {};
        if (existingOpenAlert.evidenceJson) {
          try {
            prevEvidence = JSON.parse(existingOpenAlert.evidenceJson);
          } catch (e) {
            prevEvidence = {};
          }
        }

        const recurrenceCount = (prevEvidence.recurrenceCount || 1) + 1;
        const firstDetectedAt = prevEvidence.firstDetectedAt || existingOpenAlert.createdAt.toISOString();
        const prevHistory = Array.isArray(prevEvidence.eventHistory) ? prevEvidence.eventHistory : [];
        const updatedHistory = [...prevHistory, eventItem].slice(-30);

        let effectivePriority = existingOpenAlert.priority || priority;
        if (recurrenceCount >= 5 && effectivePriority !== 'CRITICAL') {
          effectivePriority = 'CRITICAL';
        } else if (recurrenceCount >= 3 && effectivePriority === 'MEDIUM') {
          effectivePriority = 'HIGH';
        }

        const aggregatedEvidence = {
          ...prevEvidence,
          ...evidence,
          recurrenceCount,
          firstDetectedAt,
          lastDetectedAt: nowIso,
          eventHistory: updatedHistory,
        };

        const updatedAlert = await this.prisma.teacherAlert.update({
          where: { id: existingOpenAlert.id },
          data: {
            priority: effectivePriority,
            evidenceJson: JSON.stringify(aggregatedEvidence),
            interventionsTriedJson: JSON.stringify(interventionsTried),
            updatedAt: new Date(),
          },
        });

        await this.prisma.userAuditLog.create({
          data: {
            studentId,
            actorEmail: 'agent@codeadapt.ai',
            actorName: 'CodeAdapt Pedagogical Policy Engine',
            actorRole: 'AI_AGENT',
            action: 'AGGREGATE_TEACHER_ALERT_EVENT',
            entity: 'TEACHER_ALERT',
            entityId: existingOpenAlert.id,
            ipAddress: '127.0.0.1',
            userAgent: 'CodeAdapt-PersonalizationLoop/v1.0',
            details: `Gộp sự kiện lỗi tái diễn lần ${recurrenceCount} vào trường hợp cảnh báo [${alertType}] #${existingOpenAlert.id}`,
          },
        });

        await this.checkAndSetCooldown(dedupKey);

        this.logger.log(
          `🔄 [TeacherAlertPolicy] Gộp sự kiện vào cảnh báo mở #${existingOpenAlert.id} (Tái diễn ${recurrenceCount} lần, Priority: ${effectivePriority})`,
        );

        return {
          shouldAlert: true,
          alertType,
          priority: effectivePriority,
          title,
          evidence: aggregatedEvidence,
          triggeredRule,
          dedupKey,
          isDuplicate: true,
          aggregated: true,
          alertId: existingOpenAlert.id,
          recurrenceCount,
        };
      } catch (err: any) {
        this.logger.error(`Lỗi khi gộp sự kiện vào TeacherAlert: ${err.message}`, err.stack);
      }
    }

    const initialEvidence = {
      ...evidence,
      recurrenceCount: 1,
      firstDetectedAt: nowIso,
      lastDetectedAt: nowIso,
      eventHistory: [eventItem],
    };

    try {
      const student = await this.prisma.student.findUnique({
        where: { id: studentId },
        select: { name: true, sbd: true },
      });

      const alertRecord = await this.prisma.teacherAlert.create({
        data: {
          studentId,
          subjectId: context.subjectId,
          groupId: context.groupId,
          skillTag,
          alertType,
          priority,
          title: `[${priority}] ${student?.name || 'Học sinh'} - ${title}`,
          evidenceJson: JSON.stringify(initialEvidence),
          interventionsTriedJson: JSON.stringify(interventionsTried),
          triggeredRulesJson: JSON.stringify({
            rule: triggeredRule,
            threshold: this.failureThreshold,
            evaluatedAt: nowIso,
          }),
          dedupKey,
          status: 'OPEN',
          createdBy: 'AI_AGENT',
          decisionId: context.decisionId,
          policyVersion: TeacherAlertPolicyService.POLICY_VERSION,
          correlationId: context.correlationId,
        },
      });

      await this.prisma.userAuditLog.create({
        data: {
          studentId,
          actorEmail: 'agent@codeadapt.ai',
          actorName: 'CodeAdapt Pedagogical Policy Engine',
          actorRole: 'AI_AGENT',
          action: 'CREATE_STRUCTURED_TEACHER_ALERT',
          entity: 'TEACHER_ALERT',
          entityId: alertRecord.id,
          ipAddress: '127.0.0.1',
          userAgent: 'CodeAdapt-PersonalizationLoop/v1.0',
          details: `Khởi tạo trường hợp cảnh báo mới [${alertType}]: ${title}`,
        },
      });

      await this.checkAndSetCooldown(dedupKey);

      this.logger.log(`🚨 [TeacherAlertPolicy] Structured alert created: ${alertRecord.id} (${alertType}, Priority: ${priority})`);

      return {
        shouldAlert: true,
        alertType,
        priority,
        title,
        evidence: initialEvidence,
        triggeredRule,
        dedupKey,
        isDuplicate: false,
        aggregated: false,
        alertId: alertRecord.id,
        recurrenceCount: 1,
      };
    } catch (err: any) {
      this.logger.error(`Failed to persist TeacherAlert to database: ${err.message}`, err.stack);
      return {
        shouldAlert: true,
        alertType,
        priority,
        title,
        evidence: initialEvidence,
        triggeredRule,
        dedupKey,
        isDuplicate: false,
      };
    }
  }

  private async checkAndSetCooldown(dedupKey: string): Promise<boolean> {
    const redisKey = `alert_dedup:${dedupKey}`;
    const now = Date.now();

    const memoryExpiry = this.inMemoryAlertCooldown.get(dedupKey);
    if (memoryExpiry && memoryExpiry > now) {
      return true;
    }

    if (this.redisService) {
      try {
        const existing = await this.redisService.get(redisKey);
        if (existing) {
          this.inMemoryAlertCooldown.set(dedupKey, now + this.dedupWindowMs);
          return true;
        }
        await this.redisService.set(redisKey, '1', Math.round(this.dedupWindowMs / 1000));
      } catch (err: any) {
        this.logger.warn(`Redis cooldown check failed, fallback to in-memory: ${err.message}`);
      }
    }

    this.inMemoryAlertCooldown.set(dedupKey, now + this.dedupWindowMs);
    return false;
  }
}
