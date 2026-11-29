import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { matchCanonicalSkillTag, cleanProblemTitle } from './skill-tag-matcher.util';

export interface RoadmapToolExecutionResult {
  toolCalled: string;
  affectedLessonId: string;
  addedProblemId?: string;
  remedialNodeId?: string;
  executionLog: string;
  success: boolean;
}

@Injectable()
export class AiRoadmapToolsService {
  private readonly logger = new Logger(AiRoadmapToolsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async addProblemToRoadmap(params: {
    studentId: string;
    lessonId: string;
    problemId: string;
    skillTag: string;
    reason: string;
  }): Promise<RoadmapToolExecutionResult> {
    const { studentId, lessonId, problemId, skillTag, reason } = params;

    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: true },
    });

    if (!lesson) {
      return {
        toolCalled: 'add_problem_to_roadmap',
        affectedLessonId: lessonId,
        executionLog: `Lỗi: Bài học ${lessonId} không tồn tại.`,
        success: false,
      };
    }

    const bankProblem = await this.prisma.remedialProblemBank.findUnique({
      where: { id: problemId },
    });

    let targetProblemId = problemId;

    if (bankProblem) {
      const existingProblem = await this.prisma.contestProblem.findFirst({
        where: {
          lessonId,
          title: { contains: bankProblem.title },
        },
      });

      if (existingProblem) {
        this.logger.log(`Problem "${bankProblem.title}" already exists in lesson ${lessonId}. Skipping creation.`);
        return {
          toolCalled: 'add_problem_to_roadmap',
          affectedLessonId: lessonId,
          addedProblemId: existingProblem.id,
          executionLog: `Bài tập bổ trợ "${bankProblem.title}" đã có sẵn trong lộ trình bài học này (Tránh trùng lặp).`,
          success: true,
        };
      }

      const createdProblem = await this.prisma.contestProblem.create({
        data: {
          title: `[Bài Bổ Trợ AI] ${bankProblem.title}`,
          description: bankProblem.description,
          category: bankProblem.skillTag || skillTag,
          subtopic: skillTag,
          problemType: (bankProblem.problemType as any) || 'ALGORITHM',
          timeLimitMs: bankProblem.timeLimitMs || 1000,
          memoryLimitMb: bankProblem.memoryLimitMb || 256,
          lessonId,
          topicId: lesson.topicId,
          subjectId: lesson.topic.subjectId,
        },
      });

      targetProblemId = createdProblem.id;

      let testCaseList: Array<{ input?: string; output?: string; expectedOutput?: string; isSample?: boolean }> = [];
      if (bankProblem.testCasesJson) {
        try {
          testCaseList = JSON.parse(bankProblem.testCasesJson);
        } catch (e) {}
      }

      if (testCaseList.length === 0 && (bankProblem.sampleInput || bankProblem.sampleOutput)) {
        testCaseList = [
          {
            input: bankProblem.sampleInput || '',
            expectedOutput: bankProblem.sampleOutput || '',
            isSample: true,
          },
        ];
      }

      for (let i = 0; i < testCaseList.length; i++) {
        const tc = testCaseList[i];
        const outStr = tc.expectedOutput !== undefined ? tc.expectedOutput : (tc.output !== undefined ? tc.output : '');
        await this.prisma.contestTestCase.create({
          data: {
            problemId: createdProblem.id,
            input: tc.input || '',
            expectedOutput: outStr,
            isSample: i === 0 || Boolean(tc.isSample),
          },
        });
      }

      let latestAttempt = await this.prisma.studentChallengeAttempt.findFirst({
        where: { studentId, lessonId },
        orderBy: { createdAt: 'desc' },
      });

      if (!latestAttempt) {
        latestAttempt = await this.prisma.studentChallengeAttempt.create({
          data: {
            studentId,
            lessonId,
            attemptNumber: 1,
            answersJson: JSON.stringify({}),
            score: 0,
            totalQuestions: 0,
            correctCount: 0,
            isPassed: false,
          },
        });
      }

      await this.prisma.aiInsertedExercise.create({
        data: {
          studentId,
          lessonId,
          attemptId: latestAttempt.id,
          title: `[Bài Bổ Trợ DKT] ${bankProblem.title}`,
          description: bankProblem.description,
          knowledgeTag: bankProblem.skillTag || skillTag,
          difficulty: bankProblem.difficulty || 'EASY',
          sampleInput: bankProblem.sampleInput,
          sampleOutput: bankProblem.sampleOutput,
          hintsJson: JSON.stringify(['Tham khảo lý thuyết và cấu trúc cơ bản của bài học.']),
          studentCode: `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Code giải bài tập bổ trợ tại đây\n    return 0;\n}`,
          studentLanguage: 'cpp',
          isCompleted: false,
          needsReview: false,
        },
      });
    } else {
      const existingProb = await this.prisma.contestProblem.findUnique({ where: { id: problemId } });
      await this.prisma.contestProblem.update({
        where: { id: problemId },
        data: {
          lessonId,
          topicId: lesson.topicId,
          subjectId: lesson.topic.subjectId,
        },
      });

      if (existingProb) {
        let latestAttempt = await this.prisma.studentChallengeAttempt.findFirst({
          where: { studentId, lessonId },
          orderBy: { createdAt: 'desc' },
        });

        if (!latestAttempt) {
          latestAttempt = await this.prisma.studentChallengeAttempt.create({
            data: {
              studentId,
              lessonId,
              attemptNumber: 1,
              answersJson: JSON.stringify({}),
              score: 0,
              totalQuestions: 0,
              correctCount: 0,
              isPassed: false,
            },
          });
        }

        await this.prisma.aiInsertedExercise.create({
          data: {
            studentId,
            lessonId,
            attemptId: latestAttempt.id,
            title: `[Bài Bổ Trợ DKT] ${existingProb.title}`,
            description: existingProb.description,
            knowledgeTag: existingProb.category || skillTag,
            difficulty: 'EASY',
            hintsJson: JSON.stringify(['Tham khảo lại cú pháp cơ bản trong bài học.']),
            studentCode: existingProb.webTemplateCode || `#include <iostream>\nusing namespace std;\n\nint main() {\n    return 0;\n}`,
            studentLanguage: 'cpp',
            isCompleted: false,
            needsReview: false,
          },
        });
      }
    }

    try {
      const existingCount = await this.prisma.studentRemedialNode.count({
        where: { studentId, lessonId },
      });
      await this.prisma.studentRemedialNode.create({
        data: {
          studentId,
          lessonId,
          subjectId: lesson.topic.subjectId,
          attemptNumber: existingCount + 1,
          weakLOsJson: JSON.stringify([skillTag]),
          mistakeAnalysis: reason,
          isCompleted: false,
          isPassed: false,
        },
      });
    } catch (e) {}

    this.logger.log(
      `[Tool Calling CRUD] Function 'add_problem_to_roadmap' executed: Problem from bank ${problemId} inserted into Lesson ${lessonId} for Student ${studentId}. Reason: ${reason}`
    );

    return {
      toolCalled: 'add_problem_to_roadmap',
      affectedLessonId: lessonId,
      addedProblemId: targetProblemId,
      executionLog: `Đã thực thi truy vấn CSDL: Trích xuất bài tập từ Kho Bổ Sung (remedial_problem_bank) và thêm vào Lộ trình Bài "${lesson.title}" cho học sinh. Lý do: ${reason}`,
      success: true,
    };
  }

  async insertRemedialNodeToRoadmap(params: {
    studentId: string;
    lessonId: string;
    subjectId: string;
    weakSkillTag: string;
    mistakeAnalysis: string;
  }): Promise<RoadmapToolExecutionResult> {
    const { studentId, lessonId, subjectId, weakSkillTag, mistakeAnalysis } = params;

    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
    });

    if (!lesson) {
      this.logger.warn(`Lesson ${lessonId} not found when inserting remedial node.`);
      return {
        toolCalled: 'insert_remedial_node_to_roadmap',
        affectedLessonId: lessonId,
        executionLog: `Lỗi: Bài học ${lessonId} không tồn tại trong hệ thống.`,
        success: false,
      };
    }

    const existingCount = await this.prisma.studentRemedialNode.count({
      where: { studentId, lessonId },
    });

    let remedialNode: any;
    try {
      remedialNode = await this.prisma.studentRemedialNode.create({
        data: {
          studentId,
          lessonId,
          subjectId,
          attemptNumber: existingCount + 1,
          weakLOsJson: JSON.stringify([weakSkillTag]),
          mistakeAnalysis,
          isCompleted: false,
          isPassed: false,
        },
      });
    } catch (e) {
      remedialNode = await this.prisma.studentRemedialNode.findFirst({
        where: { studentId, lessonId },
        orderBy: { attemptNumber: 'desc' },
      });
    }

    let latestAttempt = await this.prisma.studentChallengeAttempt.findFirst({
      where: { studentId, lessonId },
      orderBy: { createdAt: 'desc' },
    });

    if (!latestAttempt) {
      latestAttempt = await this.prisma.studentChallengeAttempt.create({
        data: {
          studentId,
          lessonId,
          attemptNumber: 1,
          answersJson: JSON.stringify({}),
          score: 0,
          totalQuestions: 0,
          correctCount: 0,
          isPassed: false,
        },
      });
    }

    const targetSkillTag = matchCanonicalSkillTag(weakSkillTag);
    const existingExercises = await this.prisma.aiInsertedExercise.findMany({
      where: { studentId },
      select: { title: true },
    });

    const usedTitles = new Set(existingExercises.map((e) => cleanProblemTitle(e.title)));

    let bankCandidates = await this.prisma.remedialProblemBank.findMany({
      where: {
        subjectId,
        skillTag: targetSkillTag,
      },
    });

    if (bankCandidates.length === 0) {
      bankCandidates = await this.prisma.remedialProblemBank.findMany({
        where: {
          skillTag: targetSkillTag,
        },
      });
    }

    const selectedBankProblem = bankCandidates.find((p) => !usedTitles.has(cleanProblemTitle(p.title)));

    if (selectedBankProblem) {
      await this.prisma.aiInsertedExercise.create({
        data: {
          studentId,
          lessonId,
          attemptId: latestAttempt.id,
          title: `[Bài Bổ Trợ Agent] ${selectedBankProblem.title}`,
          description: selectedBankProblem.description,
          knowledgeTag: selectedBankProblem.skillTag || targetSkillTag,
          difficulty: selectedBankProblem.difficulty || 'EASY',
          sampleInput: selectedBankProblem.sampleInput || '',
          sampleOutput: selectedBankProblem.sampleOutput || '',
          hintsJson: JSON.stringify(['Tham khảo lý thuyết và ví dụ mẫu trong bài học.']),
          studentCode: `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Code giải bài tập bổ trợ tại đây\n    return 0;\n}`,
          studentLanguage: 'cpp',
          isCompleted: false,
          needsReview: true,
        },
      });
    } else {
      this.logger.log(
        `[Tool Calling] Toàn bộ bài tập bổ trợ cho kỹ năng "${targetSkillTag}" đã được giao cho học sinh ${studentId} (hoặc kho đã hết bài chưa giao). Không chèn bài ngoài phạm vi.`
      );
    }

    this.logger.log(
      `[Tool Calling CRUD] Function 'insert_remedial_node_to_roadmap' executed: Remedial Node ${remedialNode.id} created for Student ${studentId}.`
    );

    return {
      toolCalled: 'insert_remedial_node_to_roadmap',
      affectedLessonId: lessonId,
      remedialNodeId: remedialNode.id,
      executionLog: `Đã thực thi truy vấn CSDL: Tạo Thẻ Bổ Trợ Vi Mô (Remedial Node) cho bài học ${lessonId}.`,
      success: true,
    };
  }
}
