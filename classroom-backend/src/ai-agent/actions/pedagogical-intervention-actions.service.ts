import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { InterventionTier } from '../lightgbm-predictor.service';

export type InterventionPlanStatus = 'PENDING' | 'ACTIVE' | 'IN_PROGRESS' | 'RESOLVED' | 'CANCELLED';

export interface CreateInterventionPlanParams {
  studentId: string;
  lessonId: string;
  subjectId?: string;
  skillTag: string;
  interventionTier: InterventionTier;
  pedagogicalGoal: string;
  plannedSteps?: string[];
  triggerReason: string;
}

export interface ExecuteInterventionStepParams {
  interventionId: string;
  stepIndex: number;
  stepActionName: string;
  actionPayload?: any;
}

@Injectable()
export class PedagogicalInterventionActionsService {
  private readonly logger = new Logger(PedagogicalInterventionActionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createIntervention(params: CreateInterventionPlanParams): Promise<{
    interventionId: string;
    studentId: string;
    tier: InterventionTier;
    status: InterventionPlanStatus;
    totalSteps: number;
    goal: string;
    createdAt: string;
  }> {
    const {
      studentId,
      lessonId,
      subjectId = 'default-subject',
      skillTag,
      interventionTier,
      pedagogicalGoal,
      plannedSteps = ['Phát gợi ý M1/M2', 'Giao bài bổ trợ vi mô', 'Đánh giá lại điểm BKT'],
      triggerReason,
    } = params;

    const existingCount = await this.prisma.studentRemedialNode.count({
      where: { studentId, lessonId },
    });

    const remedialNode = await this.prisma.studentRemedialNode.create({
      data: {
        studentId,
        lessonId,
        subjectId,
        attemptNumber: existingCount + 1,
        weakLOsJson: JSON.stringify([skillTag]),
        mistakeAnalysis: `[Kế hoạch ${interventionTier}] ${pedagogicalGoal} (Lý do: ${triggerReason})`,
        isCompleted: false,
        isPassed: false,
      },
    });

    const planPayload = {
      interventionId: remedialNode.id,
      tier: interventionTier,
      skillTag,
      goal: pedagogicalGoal,
      steps: plannedSteps,
      currentStepIndex: 0,
      status: 'ACTIVE' as InterventionPlanStatus,
      triggerReason,
      createdAt: new Date().toISOString(),
    };

    await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: `INTERVENTION_PLAN_${remedialNode.id}`,
        message: `Khởi tạo kế hoạch can thiệp: ${pedagogicalGoal}`,
        reply: `Tầng can thiệp: ${interventionTier}. Các bước: ${plannedSteps.join(' -> ')}`,
        contextJson: JSON.stringify(planPayload),
      },
    });

    this.logger.log(`[create_intervention] Created plan ${remedialNode.id} (Tier: ${interventionTier}) for student ${studentId}`);

    return {
      interventionId: remedialNode.id,
      studentId,
      tier: interventionTier,
      status: 'ACTIVE',
      totalSteps: plannedSteps.length,
      goal: pedagogicalGoal,
      createdAt: remedialNode.createdAt.toISOString(),
    };
  }

  async executeIntervention(params: ExecuteInterventionStepParams): Promise<{
    interventionId: string;
    stepIndex: number;
    executedAction: string;
    status: 'STEP_COMPLETED';
    nextStepIndex: number;
  }> {
    const { interventionId, stepIndex, stepActionName, actionPayload } = params;

    const planLog = await this.prisma.chatbotLog.findFirst({
      where: { userKey: `INTERVENTION_PLAN_${interventionId}` },
      orderBy: { createdAt: 'desc' },
    });

    if (!planLog || !planLog.contextJson) {
      throw new NotFoundException(`Không tìm thấy kế hoạch can thiệp ID: ${interventionId}`);
    }

    const plan = JSON.parse(planLog.contextJson);
    const nextIdx = stepIndex + 1;

    plan.currentStepIndex = nextIdx;
    plan.lastExecutedStep = {
      stepIndex,
      action: stepActionName,
      executedAt: new Date().toISOString(),
      payload: actionPayload,
    };

    await this.prisma.chatbotLog.update({
      where: { id: planLog.id },
      data: {
        contextJson: JSON.stringify(plan),
      },
    });

    this.logger.log(`[execute_intervention] Executed step ${stepIndex} ('${stepActionName}') for intervention ${interventionId}`);

    return {
      interventionId,
      stepIndex,
      executedAction: stepActionName,
      status: 'STEP_COMPLETED',
      nextStepIndex: nextIdx,
    };
  }

  async updateInterventionStatus(params: {
    interventionId: string;
    status: InterventionPlanStatus;
    notes?: string;
  }): Promise<{ success: boolean; interventionId: string; newStatus: InterventionPlanStatus }> {
    const { interventionId, status, notes } = params;

    const planLog = await this.prisma.chatbotLog.findFirst({
      where: { userKey: `INTERVENTION_PLAN_${interventionId}` },
    });

    if (planLog && planLog.contextJson) {
      const plan = JSON.parse(planLog.contextJson);
      plan.status = status;
      plan.updatedNotes = notes;
      plan.lastUpdatedAt = new Date().toISOString();

      await this.prisma.chatbotLog.update({
        where: { id: planLog.id },
        data: { contextJson: JSON.stringify(plan) },
      });
    }

    return {
      success: true,
      interventionId,
      newStatus: status,
    };
  }

  async cancelIntervention(params: {
    interventionId: string;
    cancellationReason: string;
  }): Promise<{ success: boolean; interventionId: string; reason: string }> {
    const { interventionId, cancellationReason } = params;

    await this.updateInterventionStatus({
      interventionId,
      status: 'CANCELLED',
      notes: cancellationReason,
    });

    this.logger.log(`[cancel_intervention] Cancelled intervention ${interventionId}. Reason: ${cancellationReason}`);

    return {
      success: true,
      interventionId,
      reason: cancellationReason,
    };
  }

  async closeIntervention(params: {
    interventionId: string;
    isPassed: boolean;
    finalMasteryPercent?: number;
    completionSummary: string;
  }): Promise<{ success: boolean; interventionId: string; isPassed: boolean; closedAt: string }> {
    const { interventionId, isPassed, finalMasteryPercent, completionSummary } = params;

    try {
      await this.prisma.studentRemedialNode.update({
        where: { id: interventionId },
        data: {
          isCompleted: true,
          isPassed,
          completedAt: new Date(),
        },
      });
    } catch {}

    await this.updateInterventionStatus({
      interventionId,
      status: 'RESOLVED',
      notes: `${completionSummary} (Mastery đạt: ${finalMasteryPercent || 'N/A'}%)`,
    });

    this.logger.log(`[close_intervention] Successfully closed intervention ${interventionId} (isPassed: ${isPassed})`);

    return {
      success: true,
      interventionId,
      isPassed,
      closedAt: new Date().toISOString(),
    };
  }
}
