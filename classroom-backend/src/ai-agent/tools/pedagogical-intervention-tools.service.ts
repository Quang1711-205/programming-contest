import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AiRoadmapToolsService, RoadmapToolExecutionResult } from '../ai-roadmap-tools.service';
import { InterventionTier } from '../lightgbm-predictor.service';

export interface InterventionHistoryItem {
  id: string;
  type: 'REMEDIAL_NODE' | 'INSERTED_EXERCISE' | 'INSERTED_QUIZ';
  lessonId: string;
  lessonTitle?: string;
  weakSkills: string[];
  mistakeAnalysis?: string | null;
  isCompleted: boolean;
  isPassed: boolean;
  createdAt: string;
  completedAt?: string | null;
}

export interface SaveAgentDecisionParams {
  studentId: string;
  lessonId?: string;
  subjectId?: string;
  interventionTier: InterventionTier;
  rationale: string;
  decisionAction: string;
  policyVersion?: string;
  evidenceSnapshot?: {
    dropoutRisk: number;
    pSuccess: number;
    consecutiveFailures: number;
    weakSkillTag?: string;
  };
}

export interface ScheduleRemedialActivityParams {
  studentId: string;
  lessonId: string;
  subjectId?: string;
  problemId?: string;
  skillTag: string;
  remediationType: 'AI_SCAFFOLDING_HINT' | 'REMEDIAL_EXERCISE' | 'REMEDIAL_QUIZ' | 'ROADMAP_NODE';
  instructions: string;
}

@Injectable()
export class PedagogicalInterventionToolsService {
  private readonly logger = new Logger(PedagogicalInterventionToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly roadmapTools: AiRoadmapToolsService,
  ) {}

  async getInterventionHistory(params: {
    studentId: string;
    lessonId?: string;
    limit?: number;
  }): Promise<InterventionHistoryItem[]> {
    const { studentId, lessonId, limit = 10 } = params;

    const [nodes, exercises] = await Promise.all([
      this.prisma.studentRemedialNode.findMany({
        where: {
          studentId,
          ...(lessonId ? { lessonId } : {}),
        },
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { lesson: { select: { title: true } } },
      }),
      this.prisma.aiInsertedExercise.findMany({
        where: {
          studentId,
          ...(lessonId ? { lessonId } : {}),
        },
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { lesson: { select: { title: true } } },
      }),
    ]);

    const history: InterventionHistoryItem[] = [];

    for (const node of nodes) {
      let weakSkills: string[] = [];
      if (node.weakLOsJson) {
        try {
          weakSkills = JSON.parse(node.weakLOsJson);
        } catch {
          weakSkills = [node.weakLOsJson];
        }
      }

      history.push({
        id: node.id,
        type: 'REMEDIAL_NODE',
        lessonId: node.lessonId,
        lessonTitle: node.lesson?.title,
        weakSkills: Array.isArray(weakSkills) ? weakSkills : [],
        mistakeAnalysis: node.mistakeAnalysis,
        isCompleted: node.isCompleted,
        isPassed: node.isPassed,
        createdAt: node.createdAt.toISOString(),
        completedAt: node.completedAt?.toISOString(),
      });
    }

    for (const ex of exercises) {
      history.push({
        id: ex.id,
        type: 'INSERTED_EXERCISE',
        lessonId: ex.lessonId,
        lessonTitle: ex.lesson?.title,
        weakSkills: ex.knowledgeTag ? [ex.knowledgeTag] : [],
        mistakeAnalysis: ex.description,
        isCompleted: ex.isCompleted,
        isPassed: ex.isCompleted,
        createdAt: ex.createdAt.toISOString(),
        completedAt: ex.completedAt?.toISOString(),
      });
    }

    return history
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }

  async saveAgentDecision(params: SaveAgentDecisionParams): Promise<{
    success: boolean;
    decisionLogId: string;
    savedAt: string;
  }> {
    const {
      studentId,
      lessonId,
      subjectId = 'default-subject',
      interventionTier,
      rationale,
      decisionAction,
      policyVersion = 'CodeAdapt-OODA-v2.5',
      evidenceSnapshot,
    } = params;

    const payload = {
      interventionTier,
      decisionAction,
      rationale,
      policyVersion,
      evidenceSnapshot,
      timestamp: new Date().toISOString(),
    };

    const chatLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'AGENT_DECISION_RECORD',
        message: `Quyết định sư phạm [${interventionTier}]: ${decisionAction}`,
        reply: rationale,
        contextJson: JSON.stringify(payload),
      },
    });

    if (evidenceSnapshot) {
      try {
        await this.prisma.studentTelemetryPrediction.upsert({
          where: { studentId_subjectId: { studentId, subjectId } },
          create: {
            studentId,
            subjectId,
            weakestSkillTitle: evidenceSnapshot.weakSkillTag || 'General Coding',
            dropoutRisk: evidenceSnapshot.dropoutRisk,
            pSuccess: evidenceSnapshot.pSuccess,
            shouldIntervene: interventionTier !== 'NONE',
          },
          update: {
            weakestSkillTitle: evidenceSnapshot.weakSkillTag,
            dropoutRisk: evidenceSnapshot.dropoutRisk,
            pSuccess: evidenceSnapshot.pSuccess,
            shouldIntervene: interventionTier !== 'NONE',
          },
        });
      } catch (e) {}
    }

    this.logger.log(
      `[save_agent_decision] Saved Pedagogical Decision for student ${studentId}: Tier ${interventionTier} - ${decisionAction}`,
    );

    return {
      success: true,
      decisionLogId: chatLog.id,
      savedAt: chatLog.createdAt.toISOString(),
    };
  }

  async recordInterventionResult(params: {
    interventionId: string;
    studentId: string;
    isPassed: boolean;
    score?: number;
    completionNotes?: string;
  }): Promise<{
    success: boolean;
    updatedType: string;
  }> {
    const { interventionId, isPassed, score = 100, completionNotes } = params;

    const remedialNode = await this.prisma.studentRemedialNode.findUnique({
      where: { id: interventionId },
    });

    if (remedialNode) {
      await this.prisma.studentRemedialNode.update({
        where: { id: interventionId },
        data: {
          isCompleted: true,
          isPassed,
          completedAt: new Date(),
        },
      });
      return { success: true, updatedType: 'StudentRemedialNode' };
    }

    const exercise = await this.prisma.aiInsertedExercise.findUnique({
      where: { id: interventionId },
    });

    if (exercise) {
      await this.prisma.aiInsertedExercise.update({
        where: { id: interventionId },
        data: {
          isCompleted: true,
          completedAt: new Date(),
          aiFeedbackJson: completionNotes ? JSON.stringify({ notes: completionNotes, score }) : undefined,
        },
      });
      return { success: true, updatedType: 'AiInsertedExercise' };
    }

    return { success: false, updatedType: 'NOT_FOUND' };
  }

  async scheduleRemedialActivity(
    params: ScheduleRemedialActivityParams,
  ): Promise<RoadmapToolExecutionResult> {
    const {
      studentId,
      lessonId,
      subjectId = 'default-subject',
      problemId,
      skillTag,
      remediationType,
      instructions,
    } = params;

    if (problemId) {
      return this.roadmapTools.addProblemToRoadmap({
        studentId,
        lessonId,
        problemId,
        skillTag,
        reason: instructions,
      });
    }

    return this.roadmapTools.insertRemedialNodeToRoadmap({
      studentId,
      lessonId,
      subjectId,
      weakSkillTag: skillTag,
      mistakeAnalysis: instructions,
    });
  }

  async markInterventionStatus(params: {
    interventionId: string;
    isCompleted: boolean;
    isPassed?: boolean;
  }): Promise<{ success: boolean; interventionId: string }> {
    const { interventionId, isCompleted, isPassed = false } = params;

    try {
      await this.prisma.studentRemedialNode.update({
        where: { id: interventionId },
        data: {
          isCompleted,
          isPassed,
          completedAt: isCompleted ? new Date() : null,
        },
      });
      return { success: true, interventionId };
    } catch {
      try {
        await this.prisma.aiInsertedExercise.update({
          where: { id: interventionId },
          data: {
            isCompleted,
            completedAt: isCompleted ? new Date() : null,
          },
        });
        return { success: true, interventionId };
      } catch (err: any) {
        return { success: false, interventionId };
      }
    }
  }
}
