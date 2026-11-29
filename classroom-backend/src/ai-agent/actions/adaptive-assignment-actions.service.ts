import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RecommendationEngineService, RecommendedProblemItem } from '../recommendation-engine.service';
import { LightGbmPredictorService } from '../lightgbm-predictor.service';

export interface AssignExerciseActionParams {
  studentId: string;
  problemId: string;
  lessonId?: string;
  subjectId?: string;
  assignedReason: string;
  deadlineHours?: number;
}

export interface CreatePracticeSetActionParams {
  studentId: string;
  subjectId: string;
  focusSkillTags?: string[];
  totalProblems?: number;
  practiceTitle?: string;
}

@Injectable()
export class AdaptiveAssignmentActionsService {
  private readonly logger = new Logger(AdaptiveAssignmentActionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly recommendationEngine: RecommendationEngineService,
    private readonly lightgbmPredictor: LightGbmPredictorService,
  ) {}

  async assignExercise(params: AssignExerciseActionParams): Promise<{
    success: boolean;
    assignmentId: string;
    studentId: string;
    problemTitle: string;
    assignedAt: string;
  }> {
    const { studentId, problemId, lessonId, subjectId, assignedReason, deadlineHours = 24 } = params;

    const bankProblem = await this.prisma.remedialProblemBank.findUnique({ where: { id: problemId } });
    const contestProblem = !bankProblem ? await this.prisma.contestProblem.findUnique({ where: { id: problemId } }) : null;

    if (!bankProblem && !contestProblem) {
      throw new BadRequestException(`Không tìm thấy bài tập với ID: ${problemId}`);
    }

    const title = bankProblem?.title || contestProblem?.title || 'Bài tập rèn luyện';
    const desc = bankProblem?.description || contestProblem?.description || '';
    const skillTag = bankProblem?.skillTag || contestProblem?.category || 'Algorithm';
    const resolvedSubjectId = subjectId || bankProblem?.subjectId;

    let targetLessonId = lessonId;
    if (!targetLessonId) {
      const existingLesson = resolvedSubjectId
        ? await this.prisma.lesson.findFirst({
            where: { topic: { subjectId: resolvedSubjectId } },
          })
        : null;
      targetLessonId = existingLesson?.id;
      if (!targetLessonId) {
        const anyLesson = await this.prisma.lesson.findFirst();
        targetLessonId = anyLesson?.id;
      }
    }

    if (!targetLessonId) {
      throw new BadRequestException('Không tìm thấy bài học tương ứng để gán bài tập.');
    }

    let latestAttempt = await this.prisma.studentChallengeAttempt.findFirst({
      where: { studentId, lessonId: targetLessonId },
      orderBy: { createdAt: 'desc' },
    });

    if (!latestAttempt) {
      latestAttempt = await this.prisma.studentChallengeAttempt.create({
        data: {
          studentId,
          lessonId: targetLessonId,
          attemptNumber: 1,
          answersJson: '{}',
          score: 0,
        },
      });
    }

    const existing = await this.prisma.aiInsertedExercise.findFirst({
      where: {
        studentId,
        title: { contains: title },
      },
    });

    if (existing) {
      this.logger.log(`[assign_exercise] Problem '${title}' already assigned to student ${studentId}. Avoiding duplicate.`);
      return {
        success: true,
        assignmentId: existing.id,
        studentId,
        problemTitle: title,
        assignedAt: existing.createdAt.toISOString(),
      };
    }

    const assigned = await this.prisma.aiInsertedExercise.create({
      data: {
        studentId,
        lessonId: targetLessonId,
        attemptId: latestAttempt.id,
        title: `[Giao bài AI] ${title}`,
        description: `${desc}\n\n*Lý do giao bài: ${assignedReason}*`,
        knowledgeTag: skillTag,
        difficulty: bankProblem?.difficulty || 'EASY',
        hintsJson: JSON.stringify(['Tham khảo lý thuyết và ví dụ tương tự trước khi giải.']),
        isCompleted: false,
        needsReview: true,
      },
    });

    this.logger.log(`[assign_exercise] Assigned problem '${title}' to student ${studentId} (ID: ${assigned.id})`);

    return {
      success: true,
      assignmentId: assigned.id,
      studentId,
      problemTitle: title,
      assignedAt: assigned.createdAt.toISOString(),
    };
  }

  async recommendExercises(params: {
    studentId: string;
    subjectId: string;
    skillTag?: string;
    limit?: number;
  }): Promise<{
    skillTargeted: string;
    recommendations: RecommendedProblemItem[];
    studentId: string;
  }> {
    const { studentId, subjectId, skillTag, limit = 3 } = params;

    let targetSkill = skillTag;
    if (!targetSkill) {
      const weakest = await this.prisma.studentMasteryScore.findFirst({
        where: { studentId, subjectId },
        orderBy: { masteryPercent: 'asc' },
      });
      targetSkill = weakest?.learningObjectiveId || 'Basic Syntax';
    }

    const problems = await this.recommendationEngine.recommendPracticeProblems(
      studentId,
      subjectId,
      targetSkill,
      limit,
    );

    return {
      skillTargeted: targetSkill,
      recommendations: problems,
      studentId,
    };
  }

  async createPracticeSet(params: CreatePracticeSetActionParams): Promise<{
    practiceSetId: string;
    title: string;
    studentId: string;
    assignedProblemsCount: number;
    problemsList: Array<{ id: string; title: string; skillTag: string; difficulty: string }>;
    riskContext: { dropoutRisk: number; interventionTier: string };
  }> {
    const {
      studentId,
      subjectId,
      focusSkillTags,
      totalProblems = 3,
      practiceTitle = 'Bộ bài tập rèn luyện thích ứng AI',
    } = params;

    let skills = focusSkillTags;
    if (!skills || skills.length === 0) {
      const weakScores = await this.prisma.studentMasteryScore.findMany({
        where: { studentId, subjectId },
        orderBy: { masteryPercent: 'asc' },
        take: 2,
      });
      skills = weakScores.map((s) => s.learningObjectiveId);
    }
    if (skills.length === 0) skills = ['Vòng lặp (for/while)'];

    const telemetry = this.lightgbmPredictor.predict({
      watchedVideoPercent: 0.8,
      consecutiveFailures: 2,
      dktMasteryScore: 0.35,
      avgTimePerAttemptSec: 130,
      errorSeverity: 0.6,
    });

    let targetLessonId: string | undefined;
    const existingLesson = await this.prisma.lesson.findFirst({
      where: { topic: { subjectId } },
    });
    targetLessonId = existingLesson?.id;
    if (!targetLessonId) {
      const anyLesson = await this.prisma.lesson.findFirst();
      targetLessonId = anyLesson?.id;
    }

    let attemptId = 'set-' + Date.now();
    if (targetLessonId) {
      let latestAttempt = await this.prisma.studentChallengeAttempt.findFirst({
        where: { studentId, lessonId: targetLessonId },
        orderBy: { createdAt: 'desc' },
      });
      if (!latestAttempt) {
        latestAttempt = await this.prisma.studentChallengeAttempt.create({
          data: {
            studentId,
            lessonId: targetLessonId,
            attemptNumber: 1,
            answersJson: '{}',
            score: 0,
          },
        });
      }
      attemptId = latestAttempt.id;
    }

    const selectedProblems: Array<{ id: string; title: string; skillTag: string; difficulty: string }> = [];

    for (const skill of skills) {
      const candidates = await this.recommendationEngine.recommendPracticeProblems(
        studentId,
        subjectId,
        skill,
        Math.ceil(totalProblems / skills.length),
      );

      for (const c of candidates) {
        if (selectedProblems.length < totalProblems) {
          selectedProblems.push({
            id: c.id,
            title: c.title,
            skillTag: skill,
            difficulty: 'EASY',
          });

          if (targetLessonId) {
            await this.prisma.aiInsertedExercise.create({
              data: {
                studentId,
                lessonId: targetLessonId,
                attemptId,
                title: `[Bộ Luyện Tập] ${c.title}`,
                description: c.description,
                knowledgeTag: skill,
                difficulty: 'EASY',
                hintsJson: JSON.stringify(['Bài tập trong bộ luyện tập thích ứng cá nhân']),
                isCompleted: false,
                needsReview: false,
              },
            });
          }
        }
      }
    }

    const setId = `practice_set_${Date.now()}`;
    this.logger.log(`[create_practice_set] Created practice set '${practiceTitle}' for student ${studentId} with ${selectedProblems.length} problems`);

    return {
      practiceSetId: setId,
      title: practiceTitle,
      studentId,
      assignedProblemsCount: selectedProblems.length,
      problemsList: selectedProblems,
      riskContext: {
        dropoutRisk: telemetry.dropoutRisk,
        interventionTier: telemetry.interventionTier,
      },
    };
  }
}
