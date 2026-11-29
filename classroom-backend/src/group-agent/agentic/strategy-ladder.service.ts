import { Injectable, Logger } from '@nestjs/common';
import {
  ActionDecision,
  AgenticActionCode,
  LearnerModelSnapshot,
  MAX_STRATEGY_LEVEL,
  StrategyLevel,
} from './agentic.types';
import { clampLevel } from './outcome-rules';

export type CauseCategory =
  | 'MISSING_KNOWLEDGE'
  | 'MISCONCEPTION'
  | 'LOGIC_ERROR'
  | 'APPLICATION_SKILL'
  | 'CARELESS';

export interface StrategyLadderPolicyInput {
  allowA1: boolean;
  allowA2: boolean;
  allowA3: boolean;
  allowA4: boolean;
  allowA5: boolean;
  allowA6?: boolean;
  maxActionsPerEvent?: number;
}

export interface DetermineLadderRangeInput {
  isAc: boolean;
  isBlankOrTemplateCode?: boolean;
  isAnomalyQuickSubmit?: boolean;
  mastery?: number | null;
  risk?: number | null;
  causeCategory?: CauseCategory;
  recommendedLevelFromOutcome?: StrategyLevel | null;
  consecutiveFailuresOnProblem: number;
  occurrencesOfIssue?: number;
  learnerModel?: LearnerModelSnapshot;
  policy: StrategyLadderPolicyInput;
}

export interface StrategyLadderRecommendation {
  level: StrategyLevel;
  minLevel: StrategyLevel;
  maxLevel: StrategyLevel;
  candidateActions: AgenticActionCode[];
  allowedActions: AgenticActionCode[];
  suggestedActions: AgenticActionCode[];
  decisionsMatrix: ActionDecision[];
  rationale: string;
  whyStrategyChanged: string;
}

export const ACTION_TITLES: Record<AgenticActionCode, string> = {
  A1: 'Gợi ý định hướng vị trí lỗi',
  A2: 'Lý thuyết cốt lõi & Giải phẫu cú pháp',
  A3: 'Câu hỏi gợi mở Socratic (Tuần tự)',
  A4: 'Quiz phản tư kiểm tra bản chất',
  A5: 'Ví dụ giải mẫu bài tương tự',
  A6: 'Thử thách tối ưu hóa & Mở rộng nâng cao',
};

@Injectable()
export class StrategyLadderService {
  private readonly logger = new Logger(StrategyLadderService.name);

  public getActionsForLevel(level: StrategyLevel): AgenticActionCode[] {
    switch (level) {
      case 0:
        return [];
      case 1:
        return ['A1'];
      case 2:
        return ['A1', 'A3'];
      case 3:
        return ['A2', 'A4'];
      case 4:
        return ['A5', 'A2', 'A4'];
      default:
        return ['A1'];
    }
  }

  public recommend(input: DetermineLadderRangeInput): StrategyLadderRecommendation {
    const {
      isAc,
      isBlankOrTemplateCode = false,
      isAnomalyQuickSubmit = false,
      mastery = null,
      risk = null,
      causeCategory = 'LOGIC_ERROR',
      recommendedLevelFromOutcome,
      consecutiveFailuresOnProblem,
      occurrencesOfIssue = 1,
      learnerModel,
      policy,
    } = input;

    const teacherAllowed: AgenticActionCode[] = [];
    if (policy.allowA1) teacherAllowed.push('A1');
    if (policy.allowA2) teacherAllowed.push('A2');
    if (policy.allowA3) teacherAllowed.push('A3');
    if (policy.allowA4) teacherAllowed.push('A4');
    if (policy.allowA5) teacherAllowed.push('A5');
    if (policy.allowA6 !== false && policy.allowA6 !== undefined) {
      teacherAllowed.push('A6');
    }

    if (isAc) {
      const hasMultiDimensionalSignals =
        isAnomalyQuickSubmit || mastery !== null || risk !== null || consecutiveFailuresOnProblem > 0;

      if (!hasMultiDimensionalSignals) {
        const decisionsMatrix = this.buildDecisionMatrix({
          activeActions: [],
          deferredActions: {},
          notSelectedReasons: {
            A1: 'Bài nộp đã đạt kết quả chính xác (AC), không có lỗi cần khoanh vùng.',
            A2: 'Đã chứng minh nắm vững kiến thức qua kết quả kiểm thử.',
            A3: 'Không có dấu hiệu bất thường cần câu hỏi xác minh thêm.',
            A4: 'Không cần bài trắc nghiệm củng cố ở trạng thái hiện tại.',
            A5: 'Không cần ví dụ giải mẫu khi bài tập đã hoàn thành.',
            A6: 'Chưa kích hoạt thử thách nâng cao ở chế độ mặc định.',
          },
        });
        return {
          level: 0,
          minLevel: 0,
          maxLevel: 0,
          candidateActions: [],
          allowedActions: teacherAllowed,
          suggestedActions: [],
          decisionsMatrix,
          rationale: 'Bài nộp đạt AC, hoàn thành đúng yêu cầu — không cần can thiệp hành động sư phạm (L0).',
          whyStrategyChanged: 'Người học đã hoàn thành đúng toàn bộ bộ kiểm thử của bài toán.',
        };
      }

      const mVal = mastery ?? 75;
      const rVal = risk ?? 25;

      if (isAnomalyQuickSubmit || consecutiveFailuresOnProblem >= 2) {
        const active: AgenticActionCode[] = [];
        if (policy.allowA3) active.push('A3');
        if (rVal >= 50 && policy.allowA4) active.push('A4');

        const decisionsMatrix = this.buildDecisionMatrix({
          activeActions: active,
          activeReasons: {
            A3: isAnomalyQuickSubmit
              ? 'Bài nộp đạt AC trong thời gian rất ngắn so với trung bình lịch sử. Kích hoạt câu hỏi Socratic để xác minh mức độ hiểu bản chất giải pháp.'
              : 'Bài nộp đạt AC ngay sau chuỗi lỗi liên tiếp. Đặt câu hỏi để giúp bạn giải thích lại cơ chế đã giúp khắc phục lỗi.',
            A4: `Chỉ số rủi ro tái phạm vẫn ở mức cao (R = ${rVal}%). Sử dụng Quiz ngắn để củng cố độ vững kiến thức.`,
          },
          deferredActions: {
            A6: {
              reason: 'Tạm hoãn thử thách tối ưu hóa nâng cao cho đến khi hoàn thành bước xác minh tư duy hiện tại.',
              triggerConditions: ['Hoàn thành câu hỏi xác minh bản chất ở A3/A4'],
            },
          },
          notSelectedReasons: {
            A1: 'Mã nguồn hiện tại đã vượt qua toàn bộ test cases nên không cần gợi ý sửa lỗi.',
            A2: 'Chưa cần giảng lại lý thuyết nền tảng khi giải pháp đã chạy đúng.',
            A4: 'Ưu tiên dùng câu hỏi Socratic (A3) để kiểm tra tư duy trực tiếp trên đoạn code của bạn.',
            A5: 'Bài toán đã giải thành công, không cần bài giải mẫu tương tự.',
          },
        });

        return {
          level: 2,
          minLevel: 1,
          maxLevel: 2,
          candidateActions: active,
          allowedActions: teacherAllowed,
          suggestedActions: active,
          decisionsMatrix,
          rationale: `Áp dụng Nguyên tắc Xác minh năng lực thực chất: Mặc dù bài nộp đạt AC, hệ thống ghi nhận tín hiệu thời gian/lịch sử cần kiểm chứng lại độ hiểu sâu (M=${mVal}%, R=${rVal}%).`,
          whyStrategyChanged: 'Chuyển từ hỗ trợ sửa lỗi sang xác minh tư duy thực chất sau khi bài nộp đạt AC.',
        };
      }

      if (mVal < 45 || rVal >= 50) {
        const active: AgenticActionCode[] = [];
        if (policy.allowA2) active.push('A2');
        if (policy.allowA4) active.push('A4');

        const decisionsMatrix = this.buildDecisionMatrix({
          activeActions: active,
          activeReasons: {
            A2: `Mặc dù bài nộp hiện tại đạt AC, điểm thành thạo tích lũy ở kỹ năng này còn thấp (M = ${mVal}%) và rủi ro tái phạm R = ${rVal}%. Tóm tắt lại quy tắc cốt lõi vừa áp dụng để ghi nhớ bền vững.`,
            A4: `Kiểm tra khả năng nhận diện quy tắc chuẩn qua câu hỏi phản tư nhằm kéo giảm chỉ số rủi ro R = ${rVal}%.`,
          },
          deferredActions: {
            A6: {
              reason: `Chờ chỉ số thành thạo M vượt ngưỡng 70% (hiện tại M = ${mVal}%) trước khi mở thử thách tối ưu hóa.`,
              triggerConditions: ['Hoàn thành Quiz củng cố A4', 'Đạt M >= 70% và R <= 30%'],
            },
          },
          notSelectedReasons: {
            A1: 'Bài tập đã vượt qua các test cases kiểm thử.',
            A3: 'Đã sử dụng Quiz phản tư (A4) để kiểm tra mức độ vận dụng.',
            A5: 'Không cần bài mẫu tương tự khi bạn đã tự giải được bài hiện tại.',
          },
        });

        return {
          level: 2,
          minLevel: 1,
          maxLevel: 3,
          candidateActions: active,
          allowedActions: teacherAllowed,
          suggestedActions: active,
          decisionsMatrix,
          rationale: `Bài nộp đạt AC nhưng năng lực tích lũy M=${mVal}% còn thấp và rủi ro R=${rVal}% còn cao (Nguyên tắc 2 & 6: Không bỏ qua rủi ro học tập chỉ vì 1 lần AC đơn lẻ).`,
          whyStrategyChanged: 'Duy trì củng cố kiến thức cốt lõi (A2) và kiểm tra phản tư (A4) để đảm bảo năng lực thực sự bền vững.',
        };
      }

      const active: AgenticActionCode[] = ['A6'];
      if (policy.allowA3) active.push('A3');

      const decisionsMatrix = this.buildDecisionMatrix({
        activeActions: active,
        activeReasons: {
          A6: `Bạn đã làm chủ tốt kỹ năng hiện tại (M = ${mVal}%, R = ${rVal}%). Hệ thống mở thử thách tối ưu hóa độ phức tạp và xử lý biên nâng cao để phát triển tư duy thuật toán.`,
          A3: 'Đặt câu hỏi tư duy mức cao (Premium Socratic) xoay quanh bài toán vừa giải để mở rộng góc nhìn.',
        },
        deferredActions: {},
        notSelectedReasons: {
          A1: 'Bạn đã tự hoàn thành chính xác bài toán mà không cần gợi ý cơ bản.',
          A2: 'Không lặp lại lý thuyết cơ bản khi bạn đã thành thạo kỹ năng này (Nguyên tắc 5).',
          A4: 'Đã thay bằng thử thách nâng cao (A6) phù hợp hơn với trình độ hiện tại của bạn.',
          A5: 'Không cần ví dụ giải mẫu cơ bản ở mức thành thạo cao.',
        },
      });

      return {
        level: 0,
        minLevel: 0,
        maxLevel: 1,
        candidateActions: active,
        allowedActions: [...teacherAllowed, 'A6'],
        suggestedActions: active,
        decisionsMatrix,
        rationale: `Người học đạt AC vững vàng với năng lực tích lũy cao (M=${mVal}%, R=${rVal}%). Kích hoạt chế độ Thử thách nâng cao (A6) và Gợi mở chuyên sâu (A3) đúng ngữ cảnh bài toán.`,
        whyStrategyChanged: 'Nâng cấp từ hỗ trợ sửa lỗi sang thử thách tối ưu hóa thuật toán do bạn đã đạt ngưỡng thành thạo tốt.',
      };
    }

    if (isBlankOrTemplateCode) {
      const active: AgenticActionCode[] = [];
      if (policy.allowA1) active.push('A1');
      if (policy.allowA3) active.push('A3');

      const decisionsMatrix = this.buildDecisionMatrix({
        activeActions: active,
        activeReasons: {
          A1: 'Mã nguồn nộp lên đang trống hoặc chưa có thân chương trình. Cung cấp gợi ý khởi đầu ngắn gọn để bạn bắt tay viết khung chương trình.',
          A3: 'Đặt câu hỏi định hướng bước đầu tiên cần xác định cho bài toán này (Input/Output và công thức xử lý).',
        },
        deferredActions: {
          A2: {
            reason: 'Chờ bạn viết bản nháp code đầu tiên để xác định chính xác phần cú pháp/kiến thức nào bạn thực sự cần ôn tập.',
            triggerConditions: ['Nộp bản code có logic xử lý đầu tiên'],
          },
          A4: {
            reason: 'Chưa mở Quiz khi bạn chưa thực hiện viết mã nguồn cho bài tập.',
            triggerConditions: ['Hoàn thành bản nháp mã nguồn đầu tiên'],
          },
        },
        notSelectedReasons: {
          A5: 'Không cung cấp bài giải mẫu quá sớm khi bạn chưa bắt đầu thử sức (Nguyên tắc 4 & 5).',
          A6: 'Bài tập chưa hoàn thành nên chưa mở thử thách nâng cao.',
        },
      });

      return {
        level: 1,
        minLevel: 1,
        maxLevel: 2,
        candidateActions: active,
        allowedActions: teacherAllowed,
        suggestedActions: active,
        decisionsMatrix,
        rationale: 'Mã nguồn bài nộp hiện tại đang trống. Áp dụng nguyên tắc hỗ trợ tối thiểu (L1: A1 + A3) để hướng dẫn bạn bắt đầu viết chương trình thay vì tung toàn bộ lý thuyết và bài mẫu.',
        whyStrategyChanged: 'Giữ mức can thiệp nhẹ (L1) vì hệ thống cần quan sát mã nguồn thực tế của bạn trước khi chẩn đoán lỗ hổng kiến thức.',
      };
    }

    let baseLevel: StrategyLevel;
    switch (causeCategory) {
      case 'CARELESS':
      case 'APPLICATION_SKILL':
        baseLevel = 1;
        break;
      case 'LOGIC_ERROR':
        baseLevel = 2;
        break;
      case 'MISSING_KNOWLEDGE':
      case 'MISCONCEPTION':
        baseLevel = 3;
        break;
      default:
        baseLevel = 2;
    }

    let level: StrategyLevel =
      typeof recommendedLevelFromOutcome === 'number'
        ? clampLevel(Math.max(recommendedLevelFromOutcome, baseLevel > 2 ? baseLevel : 1))
        : baseLevel;

    if (consecutiveFailuresOnProblem >= 4 || occurrencesOfIssue >= 4) {
      level = clampLevel(Math.max(level, 4));
    } else if (consecutiveFailuresOnProblem >= 2 || occurrencesOfIssue >= 2) {
      level = clampLevel(Math.max(level, 3));
    }

    const minLevel = clampLevel(Math.max(1, level - 1));
    const maxLevel = clampLevel(Math.min(MAX_STRATEGY_LEVEL, level + 1));

    const candidates = [...this.getActionsForLevel(level)];

    const isImpulsive =
      isAnomalyQuickSubmit ||
      learnerModel?.learningStyle?.styleName?.toLowerCase().includes('vội vã') ||
      learnerModel?.learningStyle?.styleName?.toLowerCase().includes('thử - sai') ||
      learnerModel?.learningStyle?.styleName?.toLowerCase().includes('thử – sai') ||
      learnerModel?.learningStyle?.submissionHabit?.toLowerCase().includes('nhanh');

    if (isImpulsive && !candidates.includes('A4') && teacherAllowed.includes('A4')) {
      candidates.push('A4');
    }

    const maxActions = Math.max(1, Math.min(policy.maxActionsPerEvent || 3, 4));
    const allowed = candidates.filter((a) => teacherAllowed.includes(a));
    const suggested = allowed.slice(0, maxActions);

    const activeReasons: Partial<Record<AgenticActionCode, string>> = {};
    const deferredActions: Partial<Record<AgenticActionCode, { reason: string; triggerConditions: string[] }>> = {};
    const notSelectedReasons: Partial<Record<AgenticActionCode, string>> = {};

    for (const act of suggested) {
      if (act === 'A1') {
        activeReasons.A1 = 'Khoanh vùng dòng code và điều kiện đang gây sai lệch kết quả mà không tiết lộ đáp án trực tiếp.';
      } else if (act === 'A2') {
        activeReasons.A2 =
          consecutiveFailuresOnProblem >= 2
            ? `Lỗi đã lặp lại ${consecutiveFailuresOnProblem} lần liên tiếp — cần củng cố lại kiến thức cốt lõi và giải phẫu cú pháp chuẩn của kỹ năng này.`
            : 'Phát hiện dấu hiệu hổng quy tắc nền tảng — cung cấp kiến thức cốt lõi gắn trực tiếp với lỗi trong bài.';
      } else if (act === 'A3') {
        activeReasons.A3 = 'Sử dụng chuỗi câu hỏi Socratic tuần tự để dẫn dắt bạn tự phân tích nguyên nhân sai và trường hợp biên.';
      } else if (act === 'A4') {
        activeReasons.A4 = isImpulsive
          ? 'Ghi nhận nhịp độ nộp bài nhanh/lặp lại — kích hoạt Quiz phản tư để bạn dừng lại kiểm tra độ hiểu bản chất trước khi sửa code tiếp.'
          : 'Kiểm tra khả năng vận dụng quy tắc vừa ôn tập để tránh tái phạm lỗi tương tự.';
      } else if (act === 'A5') {
        activeReasons.A5 = `Bạn đã gặp trở ngại qua ${Math.max(consecutiveFailuresOnProblem, occurrencesOfIssue)} lần thử — cung cấp ví dụ giải mẫu trên một bài toán tương tự dễ hơn để bạn nắm rõ quy trình từng bước.`;
      }
    }

    if (!suggested.includes('A1')) {
      notSelectedReasons.A1 = 'Đã chuyển sang phân tích lý thuyết chuyên sâu (A2) và ví dụ minh họa cụ thể hơn.';
    }
    if (!suggested.includes('A2')) {
      if (level <= 2) {
        deferredActions.A2 = {
          reason: 'Chưa giảng lại lý thuyết ngay để ưu tiên bạn tự phát hiện lỗi qua Gợi ý (A1) và Câu hỏi gợi mở (A3).',
          triggerConditions: ['Nếu lần nộp tiếp theo vẫn gặp lỗi cùng nguyên nhân'],
        };
      } else {
        notSelectedReasons.A2 = 'Không nằm trong danh mục ưu tiên của lượt can thiệp hiện tại.';
      }
    }
    if (!suggested.includes('A3')) {
      if (level >= 3) {
        notSelectedReasons.A3 = 'Đã ưu tiên cung cấp kiến thức cốt lõi (A2) và Quiz phản tư (A4) do lỗi đã lặp lại nhiều lần.';
      } else {
        deferredActions.A3 = {
          reason: 'Chờ bạn kiểm tra vị trí lỗi qua gợi ý định hướng A1 trước.',
          triggerConditions: ['Khi cần phân tích sâu hơn về luồng logic'],
        };
      }
    }
    if (!suggested.includes('A4')) {
      deferredActions.A4 = {
        reason: 'Chờ bạn hoàn thành bước tự rà soát và sửa lỗi thông qua gợi ý/câu hỏi Socratic trước khi làm Quiz kiểm tra.',
        triggerConditions: ['Sau khi hoàn thành câu hỏi Socratic A3 hoặc ở lần nộp kế tiếp'],
      };
    }
    if (!suggested.includes('A5')) {
      if (level === 3) {
        deferredActions.A5 = {
          reason: 'Chờ xem bạn có thể tự khắc phục sau khi ôn tập Lý thuyết cốt lõi (A2) và làm Quiz (A4) hay không trước khi đưa bài giải mẫu.',
          triggerConditions: ['Nếu vẫn chưa khắc phục được lỗi sau khi hoàn thành A2 & A4'],
        };
      } else {
        notSelectedReasons.A5 = 'Chưa đủ bằng chứng bế tắc lặp lại (cần >= 3 lần thất bại cùng nguyên nhân) — bạn vẫn đủ khả năng tự khám phá lời giải.';
      }
    }
    notSelectedReasons.A6 = 'Bài tập hiện tại chưa đạt AC và kỹ năng chưa đạt ngưỡng mở thử thách tối ưu hóa nâng cao.';

    const decisionsMatrix = this.buildDecisionMatrix({
      activeActions: suggested,
      activeReasons,
      deferredActions,
      notSelectedReasons,
    });

    const rationale =
      `Chiến lược L${level} (khoảng L${minLevel}..L${maxLevel}) dựa trên nguyên nhân ${causeCategory}, ` +
      `chuỗi lỗi liên tiếp ${consecutiveFailuresOnProblem}, số lần lặp lại ${occurrencesOfIssue}.`;

    const whyStrategyChanged =
      typeof recommendedLevelFromOutcome === 'number'
        ? `Điều chỉnh lên mức L${level} dựa trên kết quả đánh giá can thiệp ở lần nộp trước (tiến trình chưa giải quyết triệt để lỗi gốc).`
        : consecutiveFailuresOnProblem >= 3
          ? `Tăng cường hỗ trợ lên mức L${level} do ghi nhận ${consecutiveFailuresOnProblem} lần nộp chưa đạt liên tiếp trên bài tập này.`
          : `Áp dụng mức hỗ trợ khởi điểm L${level} tương ứng với phân loại lỗi ${causeCategory} theo nguyên tắc hỗ trợ tăng dần.`;

    return {
      level,
      minLevel,
      maxLevel,
      candidateActions: candidates,
      allowedActions: teacherAllowed,
      suggestedActions: suggested,
      decisionsMatrix,
      rationale,
      whyStrategyChanged,
    };
  }

  public buildDecisionMatrix(params: {
    activeActions: AgenticActionCode[];
    activeReasons?: Partial<Record<AgenticActionCode, string>>;
    deferredActions?: Partial<Record<AgenticActionCode, { reason: string; triggerConditions: string[] }>>;
    notSelectedReasons?: Partial<Record<AgenticActionCode, string>>;
  }): ActionDecision[] {
    const allCodes: AgenticActionCode[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
    const nowIso = new Date().toISOString();

    return allCodes.map((code) => {
      const isActive = params.activeActions.includes(code);
      if (isActive) {
        return {
          actionId: code,
          title: ACTION_TITLES[code],
          status: 'active',
          reason:
            params.activeReasons?.[code] ||
            `Được kích hoạt để hỗ trợ bạn xử lý trực tiếp vấn đề trong sự kiện nộp bài hiện tại.`,
          triggerConditions: ['Thỏa mãn điều kiện chiến lược tại sự kiện hiện tại'],
          activatedAt: nowIso,
        };
      }

      const deferred = params.deferredActions?.[code];
      if (deferred) {
        return {
          actionId: code,
          title: ACTION_TITLES[code],
          status: 'deferred',
          reason: deferred.reason,
          triggerConditions: deferred.triggerConditions,
        };
      }

      return {
        actionId: code,
        title: ACTION_TITLES[code],
        status: 'not_selected',
        reason:
          params.notSelectedReasons?.[code] ||
          'Không phù hợp với trạng thái năng lực và mục tiêu sư phạm của sự kiện hiện tại.',
        triggerConditions: [],
      };
    });
  }
}
