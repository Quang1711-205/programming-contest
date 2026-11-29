import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RecommendationEngineService, RecommendedProblemItem } from '../recommendation-engine.service';

export interface ProblemDetailsResult {
  id: string;
  source: 'CONTEST_PROBLEM' | 'REMEDIAL_BANK';
  title: string;
  description: string;
  category?: string | null;
  subtopic?: string | null;
  difficulty?: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  points?: number;
  sampleTestCases: Array<{
    input: string;
    expectedOutput: string;
  }>;
}

export interface LearningResourceItem {
  id: string;
  title: string;
  lessonType: string;
  videoUrl?: string | null;
  contentSnippet: string;
  topicTitle: string;
  subjectName: string;
  learningObjectives: string[];
  attachmentsCount: number;
}

export interface PrerequisiteSkillItem {
  skillTag: string;
  description?: string;
  requiredFor: string;
  isCompletedByStudent?: boolean;
}

@Injectable()
export class LearningContentToolsService {
  private readonly logger = new Logger(LearningContentToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly recommendationEngine: RecommendationEngineService,
  ) {}

  async getProblemDetails(problemId: string): Promise<ProblemDetailsResult | null> {
    const cp = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      include: {
        testCases: { where: { isSample: true } },
      },
    });

    if (cp) {
      return {
        id: cp.id,
        source: 'CONTEST_PROBLEM',
        title: cp.title,
        description: cp.description,
        category: cp.category,
        subtopic: cp.subtopic,
        difficulty: cp.points >= 3 ? 'HARD' : cp.points >= 2 ? 'MEDIUM' : 'EASY',
        timeLimitMs: cp.timeLimitMs,
        memoryLimitMb: cp.memoryLimitMb,
        points: cp.points,
        sampleTestCases: cp.testCases.map((tc) => ({
          input: tc.input,
          expectedOutput: tc.expectedOutput,
        })),
      };
    }

    const rb = await this.prisma.remedialProblemBank.findUnique({
      where: { id: problemId },
    });

    if (rb) {
      let samples: Array<{ input: string; expectedOutput: string }> = [];
      if (rb.sampleInput || rb.sampleOutput) {
        samples.push({
          input: rb.sampleInput || '',
          expectedOutput: rb.sampleOutput || '',
        });
      } else if (rb.testCasesJson) {
        try {
          const parsed = JSON.parse(rb.testCasesJson);
          if (Array.isArray(parsed)) {
            samples = parsed.slice(0, 2).map((item) => ({
              input: item.input || '',
              expectedOutput: item.expectedOutput || item.output || '',
            }));
          }
        } catch {}
      }

      return {
        id: rb.id,
        source: 'REMEDIAL_BANK',
        title: rb.title,
        description: rb.description,
        category: rb.skillTag,
        subtopic: rb.skillTag,
        difficulty: rb.difficulty,
        timeLimitMs: rb.timeLimitMs,
        memoryLimitMb: rb.memoryLimitMb,
        points: 100,
        sampleTestCases: samples,
      };
    }

    return null;
  }

  async getAvailableLearningResources(params: {
    subjectId?: string;
    topicId?: string;
    skillTag?: string;
    keyword?: string;
    limit?: number;
  }): Promise<LearningResourceItem[]> {
    const { subjectId, topicId, skillTag, keyword, limit = 5 } = params;

    const searchTerm = skillTag || keyword;

    const lessons = await this.prisma.lesson.findMany({
      where: {
        ...(topicId ? { topicId } : {}),
        ...(subjectId ? { topic: { subjectId } } : {}),
        ...(searchTerm
          ? {
              OR: [
                { title: { contains: searchTerm } },
                { content: { contains: searchTerm } },
                { learningObjectivesJson: { contains: searchTerm } },
              ],
            }
          : {}),
      },
      take: limit,
      include: {
        topic: { include: { subject: true } },
      },
      orderBy: { orderIndex: 'asc' },
    });

    return lessons.map((l) => {
      let loList: string[] = [];
      if (l.learningObjectivesJson) {
        try {
          loList = JSON.parse(l.learningObjectivesJson);
        } catch {
          loList = [l.learningObjectivesJson];
        }
      }

      return {
        id: l.id,
        title: l.title,
        lessonType: l.lessonType,
        videoUrl: l.videoUrl,
        contentSnippet: l.content ? l.content.substring(0, 250) + '...' : '',
        topicTitle: l.topic?.name || 'Unknown Topic',
        subjectName: l.topic?.subject?.name || 'Unknown Subject',
        learningObjectives: Array.isArray(loList) ? loList : [],
        attachmentsCount: l.attachmentFileId ? 1 : 0,
      };
    });
  }

  async getRemedialCandidates(params: {
    studentId: string;
    subjectId?: string;
    skillTag: string;
    limit?: number;
  }): Promise<RecommendedProblemItem[]> {
    const { studentId, subjectId = 'default-subject', skillTag, limit = 3 } = params;

    return this.recommendationEngine.recommendPracticeProblems(
      studentId,
      subjectId,
      skillTag,
      limit,
    );
  }

  async getPrerequisiteSkills(params: {
    lessonId?: string;
    skillTag?: string;
    studentId?: string;
  }): Promise<PrerequisiteSkillItem[]> {
    const { lessonId, skillTag, studentId } = params;

    let prereqs: string[] = [];
    let targetTitle = skillTag || 'Mục tiêu học tập';

    if (lessonId) {
      const lesson = await this.prisma.lesson.findUnique({
        where: { id: lessonId },
        include: { topic: true },
      });

      if (lesson) {
        targetTitle = lesson.title;
        if (lesson.prerequisitesJson) {
          try {
            prereqs = JSON.parse(lesson.prerequisitesJson);
          } catch {
            prereqs = lesson.prerequisitesJson.split(',').map((s) => s.trim());
          }
        }

        if (prereqs.length === 0 && lesson.orderIndex > 0) {
          const prevLessons = await this.prisma.lesson.findMany({
            where: {
              topicId: lesson.topicId,
              orderIndex: { lt: lesson.orderIndex },
            },
            select: { title: true },
            take: 3,
          });
          prereqs = prevLessons.map((p) => p.title);
        }
      }
    }

    if (prereqs.length === 0 && skillTag) {
      if (skillTag.toLowerCase().includes('mảng') || skillTag.toLowerCase().includes('array')) {
        prereqs = ['Biến và Kiểu dữ liệu', 'Vòng lặp (for, while)'];
      } else if (skillTag.toLowerCase().includes('đệ quy') || skillTag.toLowerCase().includes('recursion')) {
        prereqs = ['Hàm và Tham số', 'Cấu trúc điều kiện (if/else)'];
      } else if (skillTag.toLowerCase().includes('chuỗi') || skillTag.toLowerCase().includes('string')) {
        prereqs = ['Mảng 1 chiều', 'Ký tự Char'];
      } else if (skillTag.toLowerCase().includes('quy hoạch động') || skillTag.toLowerCase().includes('dp')) {
        prereqs = ['Đệ quy có nhớ', 'Mảng 2 chiều'];
      } else {
        prereqs = ['Cú pháp cơ bản', 'Cấu trúc điều khiển'];
      }
    }

    const result: PrerequisiteSkillItem[] = [];
    for (const p of prereqs) {
      let isCompleted = false;
      if (studentId) {
        const mastery = await this.prisma.studentMasteryScore.findFirst({
          where: {
            studentId,
            OR: [
              { learningObjectiveId: { contains: p } },
              { loTitle: { contains: p } },
            ],
          },
        });
        if (mastery && mastery.masteryPercent >= 70) {
          isCompleted = true;
        }
      }

      result.push({
        skillTag: p,
        requiredFor: targetTitle,
        isCompletedByStudent: studentId ? isCompleted : undefined,
      });
    }

    return result;
  }
}
