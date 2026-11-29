import { Injectable, Logger } from '@nestjs/common';

export type LearnerLevel = 1 | 2 | 3 | 4;
export type LearnerLevelLabel = 'EXCELLENT' | 'GOOD' | 'AVERAGE' | 'WEAK';

export type SignalProfile =
  | 'NORMAL'
  | 'CHECK_CAUSE'
  | 'UPWARD_TREND'
  | 'REPEATED_FAILURES'
  | 'INSUFFICIENT_DATA';

export interface LevelClassificationInput {
  assessmentScore: number;
  submissionVerdict?: string;
  consecutiveFailures?: number;
  dktMasteryPercent?: number;
  dktModelVersion?: string;
  lgbPSuccess?: number;
  lgbDropoutRisk?: number;
  lgbModelVersion?: string;
  recentScoreTrend?: 'RISING' | 'STABLE' | 'FALLING';
  totalHistoryAttempts?: number;
  hasModelError?: boolean;
}

export interface LevelPolicyDecision {
  level: LearnerLevel;
  levelLabel: LearnerLevelLabel;
  signalProfile: SignalProfile;
  trend: 'RISING' | 'STABLE' | 'FALLING';
  dataSufficiency: 'SUFFICIENT' | 'INSUFFICIENT_DATA';
  normalizedScore: number;
  pedagogicalGoal: string;
  suggestedHintLevel: 'M1_DIRECTIONAL' | 'M2_ALGORITHMIC' | 'M3_STRUCTURAL' | 'M4_ANALOGOUS_EXAMPLE';
  allowedActionTypes: string[];
  rationale: string;
  policyVersion: string;
}

@Injectable()
export class LearnerLevelPolicyService {
  private readonly logger = new Logger(LearnerLevelPolicyService.name);
  public static readonly POLICY_VERSION = 'v1.0';

  classifyLearner(input: LevelClassificationInput): LevelPolicyDecision {
    let score = Number(input.assessmentScore);
    if (isNaN(score)) score = 0;
    if (score > 10.0) {
      score = Math.round((score / 10.0) * 100) / 100;
    }
    score = Math.max(0, Math.min(10.0, score));

    const totalAttempts = input.totalHistoryAttempts ?? 1;
    const isInsufficient = input.hasModelError || totalAttempts < 1;
    const dataSufficiency = isInsufficient ? 'INSUFFICIENT_DATA' : 'SUFFICIENT';

    let level: LearnerLevel = 4;
    let levelLabel: LearnerLevelLabel = 'WEAK';

    if (score >= 8.0) {
      level = 1;
      levelLabel = 'EXCELLENT';
    } else if (score >= 6.5) {
      level = 2;
      levelLabel = 'GOOD';
    } else if (score >= 5.0) {
      level = 3;
      levelLabel = 'AVERAGE';
    } else {
      level = 4;
      levelLabel = 'WEAK';
    }

    const consecutiveFailures = input.consecutiveFailures ?? 0;
    const dropoutRisk = input.lgbDropoutRisk ?? 0;
    const dktMastery = input.dktMasteryPercent ?? null;
    const trend = input.recentScoreTrend ?? 'STABLE';

    let signalProfile: SignalProfile = 'NORMAL';
    let rationale = `Điểm thực tế ${score}/10 xếp vào Mức ${level} (${levelLabel}).`;

    if (isInsufficient) {
      signalProfile = 'INSUFFICIENT_DATA';
      rationale += ' Dữ liệu chưa đủ hoặc mô hình gặp lỗi -> áp dụng chính sách an toàn, không can thiệp sâu.';
    } else if (level === 1 && (dropoutRisk >= 0.65 || (dktMastery !== null && dktMastery < 45))) {
      signalProfile = 'CHECK_CAUSE';
      rationale += ` Điểm cao (${score}) nhưng rủi ro LightGBM ${Math.round(dropoutRisk * 100)}% hoặc DKT thấp (${dktMastery}%). Cần kiểm tra nguyên nhân (sao chép/học vẹt), KHÔNG hạ bài dễ.`;
    } else if ((level === 3 || level === 4) && trend === 'RISING') {
      signalProfile = 'UPWARD_TREND';
      rationale += ` Điểm thấp (${score}) nhưng xu hướng đang tăng (${trend}). Duy trì đà tiến bộ, không khóa người học ở mức thấp.`;
    } else if (level === 4 && consecutiveFailures >= 3) {
      signalProfile = 'REPEATED_FAILURES';
      rationale += ` Điểm kém (${score}) kèm ${consecutiveFailures} lần thất bại liên tiếp. Cần chia nhỏ bài toán, bù đắp tiên quyết và xem xét cảnh báo giảng viên.`;
    }

    const { allowedActionTypes, suggestedHintLevel, pedagogicalGoal } = this.getPolicyRulesForLevel(level, signalProfile);

    return {
      level,
      levelLabel,
      signalProfile,
      trend,
      dataSufficiency,
      normalizedScore: score,
      pedagogicalGoal,
      suggestedHintLevel,
      allowedActionTypes,
      rationale,
      policyVersion: LearnerLevelPolicyService.POLICY_VERSION,
    };
  }

  private getPolicyRulesForLevel(
    level: LearnerLevel,
    signalProfile: SignalProfile,
  ): {
    allowedActionTypes: string[];
    suggestedHintLevel: 'M1_DIRECTIONAL' | 'M2_ALGORITHMIC' | 'M3_STRUCTURAL' | 'M4_ANALOGOUS_EXAMPLE';
    pedagogicalGoal: string;
  } {
    if (signalProfile === 'INSUFFICIENT_DATA') {
      return {
        allowedActionTypes: [
          'deliver_hint',
          'recommend_exercises',
          'send_learning_message',
          'create_content',
        ],
        suggestedHintLevel: 'M1_DIRECTIONAL',
        pedagogicalGoal: 'Thu thập thêm dữ liệu đánh giá qua các bài tập chẩn đoán mức chuẩn an toàn.',
      };
    }

    switch (level) {
      case 1:
        return {
          allowedActionTypes: [
            'recommend_exercises',
            'clone_exercise',
            'deliver_hint',
            'create_content',
            'send_learning_message',
          ],
          suggestedHintLevel: 'M1_DIRECTIONAL',
          pedagogicalGoal:
            signalProfile === 'CHECK_CAUSE'
              ? 'Thử thách bài tập biến thể độc lập để kiểm chứng năng lực thực tế, không can thiệp hạ mức.'
              : 'Mở rộng, nâng cao, thử thách tối ưu hóa thuật toán (Time/Space Complexity). Không ngắt quãng tư duy.',
        };

      case 2:
        return {
          allowedActionTypes: [
            'recommend_exercises',
            'assign_exercise',
            'deliver_hint',
            'create_content',
            'send_learning_message',
            'create_practice_set',
          ],
          suggestedHintLevel: 'M2_ALGORITHMIC',
          pedagogicalGoal:
            'Củng cố kỹ năng chưa ổn định, lấp lỗ hổng nhỏ, nâng dần độ khó bằng gợi ý chiến lược giải thuật.',
        };

      case 3:
        return {
          allowedActionTypes: [
            'assign_exercise',
            'create_practice_set',
            'deliver_hint',
            'explain_error',
            'create_content',
            'send_learning_message',
            'create_intervention',
          ],
          suggestedHintLevel: 'M3_STRUCTURAL',
          pedagogicalGoal:
            'Bù đắp kiến thức hổng, hướng dẫn giàn giáo (Scaffolding), phân tích lỗi sai và chia nhỏ bài toán.',
        };

      case 4:
      default:
        return {
          allowedActionTypes: [
            'assign_exercise',
            'create_practice_set',
            'create_content',
            'deliver_hint',
            'explain_error',
            'create_teacher_alert',
            'create_intervention',
            'send_learning_message',
          ],
          suggestedHintLevel: 'M4_ANALOGOUS_EXAMPLE',
          pedagogicalGoal:
            signalProfile === 'REPEATED_FAILURES'
              ? 'Phục hồi tiên quyết khẩn cấp, hướng dẫn từng bước và kích hoạt cảnh báo giảng viên hỗ trợ trực tiếp.'
              : 'Phục hồi kiến thức nền tảng, bài tập cơ bản nhất của kỹ năng tiên quyết, tóm tắt lý thuyết trực quan.',
        };
    }
  }
}
