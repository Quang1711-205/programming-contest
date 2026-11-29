import { Injectable, Logger } from '@nestjs/common';
import { AgentSession } from './agent-session-store.service';

export interface SufficiencyEvaluationResult {
  canInvestigateFurther: boolean;
  mustFinalizeNow: boolean;
  stopReason:
    | 'S1_SUFFICIENT'
    | 'S2_BUDGET_EXCEEDED'
    | 'S3_NO_NEW_INFO'
    | 'S5_AC_SUBMISSION'
    | 'CONTINUE_INVESTIGATION';
  message: string;
}

@Injectable()
export class SufficiencyGateService {
  private readonly logger = new Logger(SufficiencyGateService.name);

  public evaluate(session: AgentSession, currentTurn: number): SufficiencyEvaluationResult {
    const elapsedMs = Date.now() - session.startedAt;

    if (session.snapshot.submission.isAc && session.snapshot.openIssues.length === 0) {
      session.sufficiency = 'SUFFICIENT';
      session.stopReason = 'S5_AC_SUBMISSION';
      return {
        canInvestigateFurther: false,
        mustFinalizeNow: true,
        stopReason: 'S5_AC_SUBMISSION',
        message: 'Bài nộp đã đạt AC hoàn hảo. Không cần điều tra thêm — ban hành khối đánh giá kết quả (L0).',
      };
    }

    const isBudgetExceeded =
      currentTurn >= session.budget.maxTurns ||
      session.budget.toolCallsCount >= session.budget.maxToolCalls ||
      elapsedMs >= session.budget.deadlineMs;

    if (isBudgetExceeded) {
      session.sufficiency = 'FORCED';
      session.stopReason = 'S2_BUDGET_EXCEEDED';
      return {
        canInvestigateFurther: false,
        mustFinalizeNow: true,
        stopReason: 'S2_BUDGET_EXCEEDED',
        message: `Đã chạm giới hạn ngân sách (Lượt ${currentTurn}/${session.budget.maxTurns}, ` +
          `Tools ${session.budget.toolCallsCount}/${session.budget.maxToolCalls}, ${Math.round(elapsedMs / 1000)}s). ` +
          `BẮT BUỘC DỪNG ĐIỀU TRA và ban hành kế hoạch sư phạm ngay bây giờ.`,
      };
    }

    if (session.turns.length >= 2) {
      const lastTurn = session.turns[session.turns.length - 1];
      const prevTurn = session.turns[session.turns.length - 2];
      const lastHadNew = lastTurn.toolCalls.some((tc) => tc.newEvidence);
      const prevHadNew = prevTurn.toolCalls.some((tc) => tc.newEvidence);

      if (!lastHadNew && !prevHadNew) {
        session.sufficiency = 'FORCED';
        session.stopReason = 'S3_NO_NEW_INFO';
        return {
          canInvestigateFurther: false,
          mustFinalizeNow: true,
          stopReason: 'S3_NO_NEW_INFO',
          message: 'Hai lượt liên tiếp công cụ không mang lại dữ kiện mới. Bắt buộc chuyển sang kết luận và lập kế hoạch.',
        };
      }
    }

    const isSufficient =
      session.evidence.E1_submissionFacts &&
      session.evidence.E5_primaryIssueLocated &&
      session.evidence.E6_causeCategorized;

    if (isSufficient && currentTurn >= 2) {
      session.sufficiency = 'SUFFICIENT';
      session.stopReason = 'S1_SUFFICIENT';
      return {
        canInvestigateFurther: false,
        mustFinalizeNow: true,
        stopReason: 'S1_SUFFICIENT',
        message: 'Dữ liệu đã thu thập đầy đủ: đã định vị lỗi chính và xác định nguyên nhân. BẮT BUỘC ban hành kế hoạch sư phạm.',
      };
    }

    session.sufficiency = 'INSUFFICIENT';
    return {
      canInvestigateFurther: true,
      mustFinalizeNow: false,
      stopReason: 'CONTINUE_INVESTIGATION',
      message: `Còn ${session.budget.maxTurns - currentTurn} lượt điều tra. Bạn có thể gọi thêm công cụ kiểm chứng hoặc hoàn tất kế hoạch nếu đã tự tin.`,
    };
  }
}
