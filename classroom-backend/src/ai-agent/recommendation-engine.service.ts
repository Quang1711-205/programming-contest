import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

import { matchCanonicalSkillTag, cleanProblemTitle } from './skill-tag-matcher.util';

export interface RecommendedProblemItem {
  id: string;
  title: string;
  description: string;
  category: string;
  points: number;
  timeLimitMs: number;
  memoryLimitMb: number;
  matchReason: string;
}

@Injectable()
export class RecommendationEngineService {
  private readonly logger = new Logger(RecommendationEngineService.name);

  constructor(private readonly prisma: PrismaService) {}

  async recommendPracticeProblems(
    studentId: string,
    subjectId: string,
    skillTag: string,
    limit: number = 3,
  ): Promise<RecommendedProblemItem[]> {
    const targetSkillTag = matchCanonicalSkillTag(skillTag);

    const [solvedSubmissions, existingAiExercises, existingContestProblems] = await Promise.all([
      this.prisma.contestSubmission.findMany({
        where: {
          studentId,
          result: { success: true },
        },
        select: { problemId: true },
      }),
      this.prisma.aiInsertedExercise.findMany({
        where: { studentId },
        select: { title: true },
      }),
      this.prisma.contestProblem.findMany({
        where: { subjectId },
        select: { title: true, id: true },
      }),
    ]);

    const usedTitles = new Set([
      ...existingAiExercises.map((e) => cleanProblemTitle(e.title)),
      ...existingContestProblems.map((p) => cleanProblemTitle(p.title)),
    ]);

    const solvedProblemIds = new Set(solvedSubmissions.map((s) => s.problemId));

    let bankCandidates = await this.prisma.remedialProblemBank.findMany({
      where: {
        subjectId,
        skillTag: targetSkillTag,
      },
      take: 30,
    });

    if (bankCandidates.length === 0) {
      bankCandidates = await this.prisma.remedialProblemBank.findMany({
        where: {
          skillTag: targetSkillTag,
        },
        take: 30,
      });
    }

    if (bankCandidates.length === 0) {
      this.logger.warn(
        `[Recommendation Engine] Kho 'remedial_problem_bank' hiện không có bài tập nào cho kỹ năng "${targetSkillTag}". Dừng đề xuất.`
      );
      return [];
    }

    const unSolvedCandidates = bankCandidates.filter(
      (p) => !usedTitles.has(cleanProblemTitle(p.title)) && !solvedProblemIds.has(p.id)
    );

    if (unSolvedCandidates.length === 0) {
      this.logger.log(
        `[Recommendation Engine] Học sinh ${studentId} đã được giao/giải toàn bộ ${bankCandidates.length} bài trong kho kỹ năng "${targetSkillTag}". Dừng giao thêm.`
      );
      return [];
    }

    const shuffledCandidates = [...unSolvedCandidates].sort(() => 0.5 - Math.random());
    const recommendations: RecommendedProblemItem[] = shuffledCandidates
      .slice(0, limit)
      .map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        category: p.skillTag || targetSkillTag,
        points: 100,
        timeLimitMs: p.timeLimitMs || 1000,
        memoryLimitMb: p.memoryLimitMb || 256,
        matchReason: `Bài tập từ Kho Bổ Sung (remedial_problem_bank) thuộc thẻ kỹ năng "${p.skillTag || targetSkillTag}" chưa giải, giúp củng cố lỗ hổng DKT.`,
      }));

    this.logger.log(
      `[Recommendation Engine] Chọn lọc thành công ${recommendations.length} bài tập bổ trợ từ 'remedial_problem_bank' cho kỹ năng "${targetSkillTag}" (Student: ${studentId}).`
    );

    return recommendations;
  }
}
