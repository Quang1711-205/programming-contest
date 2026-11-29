import { Injectable, Logger } from '@nestjs/common';

export interface RuleDecision {
  shouldGenerate: boolean;
  reason: string;
  quizCount: number;
  exerciseCount: number;
  weakRatio: number;
}

@Injectable()
export class RuleEngineService {
  private readonly logger = new Logger(RuleEngineService.name);

  evaluateWeakness(weakTags: string[], totalLOs: number): RuleDecision {
    const safeTotal = Math.max(1, totalLOs);
    const uniqueWeak = Array.from(new Set(weakTags));
    const weakCount = uniqueWeak.length;
    const weakRatio = weakCount / safeTotal;

    this.logger.log(
      `RuleEngine: weakTags=${weakCount}/${safeTotal} (${(weakRatio * 100).toFixed(1)}%)`,
    );

    if (weakRatio <= 0.1) {
      return {
        shouldGenerate: false,
        reason: 'Tỉ lệ kiến thức yếu rất nhỏ (<= 10%). Học viên chỉ cần đọc lại gợi ý ôn tập.',
        quizCount: 0,
        exerciseCount: 0,
        weakRatio,
      };
    }

    if (weakRatio <= 0.3) {
      return {
        shouldGenerate: true,
        reason: 'Học viên yếu một số kiến thức cơ bản (11-30%). Sinh gói bài tập nhỏ.',
        quizCount: 3,
        exerciseCount: 1,
        weakRatio,
      };
    }

    if (weakRatio <= 0.6) {
      return {
        shouldGenerate: true,
        reason: 'Học viên hổng kiến thức mức trung bình (31-60%). Sinh gói bài tập vừa.',
        quizCount: 5,
        exerciseCount: 2,
        weakRatio,
      };
    }

    return {
      shouldGenerate: true,
      reason: 'Học viên chưa nắm vững phần lớn bài học (61-100%). Sinh gói bài tập đầy đủ.',
      quizCount: 7,
      exerciseCount: 3,
      weakRatio,
    };
  }

  buildCacheKey(lessonId: string, weakTags: string[]): string {
    const sorted = Array.from(new Set(weakTags)).sort().join('_');
    return `cache_${lessonId}_${sorted || 'all_weak'}`;
  }
}
