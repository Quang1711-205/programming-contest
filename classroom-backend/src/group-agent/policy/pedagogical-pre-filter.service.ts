import { Injectable, Logger } from '@nestjs/common';

export type ActionCode = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6';

export interface PreFilterPolicyConfig {
  enabled: boolean;
  allowA1: boolean;
  allowA2: boolean;
  allowA3: boolean;
  allowA4: boolean;
  allowA5?: boolean;
  allowA6?: boolean;
  maxActionsPerEvent: number;
  triggerOn: 'FAILED_ONLY' | 'ALL';
}

export interface PreFilterInput {
  skillTag: string;
  masteryPercent: number;
  dropoutRiskPercent?: number;
  isCorrect: boolean;
  consecutiveFailures: number;
  recentScoreTrend?: 'RISING' | 'STABLE' | 'FALLING';
  lastInterventionStatus?: 'ACTIVE' | 'EFFECTIVE' | 'INEFFECTIVE' | 'NONE';
  lastActionCodes?: ActionCode[];
  policy: PreFilterPolicyConfig;
}

export interface PreFilterDecision {
  shouldTriggerAgent: boolean;
  skipReason?: string;
  allowedActions: ActionCode[];
  suggestedActions: ActionCode[];
  priorityHint: string;
  rationale: string;
}

@Injectable()
export class PedagogicalPreFilterService {
  private readonly logger = new Logger(PedagogicalPreFilterService.name);

  public evaluate(input: PreFilterInput): PreFilterDecision {
    const { policy, masteryPercent, isCorrect, consecutiveFailures, lastInterventionStatus } = input;

    if (!policy.enabled) {
      return {
        shouldTriggerAgent: false,
        skipReason: 'POLICY_DISABLED',
        allowedActions: [],
        suggestedActions: [],
        priorityHint: 'Agent đã bị tắt bởi Giảng viên trong nhóm này.',
        rationale: 'Group policy disabled.',
      };
    }

    const teacherAllowed: ActionCode[] = [];
    if (policy.allowA1) teacherAllowed.push('A1');
    if (policy.allowA2) teacherAllowed.push('A2');
    if (policy.allowA3) teacherAllowed.push('A3');
    if (policy.allowA4) teacherAllowed.push('A4');
    if (policy.allowA5 !== false) teacherAllowed.push('A5');

    if (teacherAllowed.length === 0) {
      return {
        shouldTriggerAgent: false,
        skipReason: 'ALL_ACTIONS_DISABLED',
        allowedActions: [],
        suggestedActions: [],
        priorityHint: 'Toàn bộ hành động A1–A4 đã bị tắt bởi Giảng viên.',
        rationale: 'No pedagogical action allowed in policy.',
      };
    }

    const hasPendingActiveIntervention = lastInterventionStatus === 'ACTIVE';
    if (policy.triggerOn === 'FAILED_ONLY' && isCorrect && !hasPendingActiveIntervention) {
      return {
        shouldTriggerAgent: false,
        skipReason: 'TRIGGER_FAILED_ONLY_ON_AC',
        allowedActions: teacherAllowed,
        suggestedActions: [],
        priorityHint: 'Bài làm đúng và nhóm cấu hình chỉ can thiệp khi làm sai.',
        rationale: 'Skipped AC submission because triggerOn is FAILED_ONLY.',
      };
    }

    let candidateActions: ActionCode[] = [];
    let priorityHint = '';
    let rationale = '';

    const isSevere = masteryPercent < 30 || consecutiveFailures >= 3;
    const isModerate = (masteryPercent >= 30 && masteryPercent < 70) || (consecutiveFailures >= 1 && consecutiveFailures <= 2);
    const wasIneffective = lastInterventionStatus === 'INEFFECTIVE';

    if (!isCorrect) {
      if (wasIneffective) {
        candidateActions = ['A1', 'A2', 'A3'];
        priorityHint = 'Can thiệp trước chưa đạt hiệu quả. BẮT BUỘC cung cấp lý thuyết trọng tâm (A2) kết hợp giải thích lỗi (A1).';
        rationale = 'Prior intervention was ineffective. Pivoting to theory review (A2) + error explanation (A1).';
      } else if (isSevere) {
        candidateActions = ['A1', 'A2', 'A3'];
        priorityHint = 'Học viên hổng kiến thức nặng hoặc gặp bế tắc liên tiếp. Ưu tiên nhận xét A1 + ôn lý thuyết ngắn A2 + câu hỏi gợi mở A3.';
        rationale = `Severe deficit (mastery=${masteryPercent}%, consecutiveFailures=${consecutiveFailures}). Prioritize A1, A2, A3.`;
      } else if (isModerate) {
        candidateActions = ['A1', 'A3'];
        priorityHint = 'Học viên nắm được nền tảng nhưng vướng lỗi logic/biên. Ưu tiên câu hỏi gợi mở A3 để tự tư duy.';
        rationale = `Moderate performance (mastery=${masteryPercent}%, consecutiveFailures=${consecutiveFailures}). Focus on Socratic question (A3).`;
      } else {
        candidateActions = ['A1', 'A3'];
        priorityHint = 'Học viên có nền tảng tốt. Chỉ cần chỉ ra vị trí nghi vấn bằng gợi mở A3 và nhận xét A1.';
        rationale = `High mastery (${masteryPercent}%) with isolated failure. Subtle hint via A1 + A3.`;
      }
    } else {
      if (hasPendingActiveIntervention || consecutiveFailures > 0) {
        candidateActions = ['A1', 'A4'];
        priorityHint = 'Học viên vừa hoàn thành bài tập sau khó khăn. Ghi nhận nỗ lực (A1) và đưa câu hỏi quiz (A4) để củng cố.';
        rationale = 'Correct submission after previous difficulties. Reinforce with A1 progress note and A4 check quiz.';
      } else if (masteryPercent < 70) {
        candidateActions = ['A1', 'A4'];
        priorityHint = 'Làm bài chính xác. Nhận xét và kiểm tra nhanh mức độ hiểu sâu bằng quiz A4.';
        rationale = 'Correct submission with moderate mastery. Recommend A1 + A4.';
      } else {
        candidateActions = ['A1'];
        priorityHint = 'Học viên đã thành thạo tốt kỹ năng này. Đưa lời khuyên tối ưu ngắn gọn (A1).';
        rationale = `Mastery is high (${masteryPercent}%). Brief A1 encouraging/optimizing feedback.`;
      }
    }

    const maxActions = Math.max(1, Math.min(policy.maxActionsPerEvent || 4, 4));
    const finalSuggested = candidateActions
      .filter((act) => teacherAllowed.includes(act))
      .slice(0, maxActions);

    if (finalSuggested.length === 0 && teacherAllowed.length > 0) {
      finalSuggested.push(teacherAllowed[0]);
    }

    return {
      shouldTriggerAgent: true,
      allowedActions: teacherAllowed,
      suggestedActions: finalSuggested,
      priorityHint,
      rationale,
    };
  }
}
