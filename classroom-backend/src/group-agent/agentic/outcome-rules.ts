import {
  MAX_STRATEGY_LEVEL,
  MicroUnderstanding,
  OutcomeEvaluationInput,
  OutcomeEvaluationResult,
  StrategyLevel,
} from './agentic.types';
import { isSameError, verdictSeverity } from './error-signature.util';

export function evaluateInterventionOutcome(input: OutcomeEvaluationInput): OutcomeEvaluationResult {
  const { previous, current, previousStrategyLevel, micro } = input;
  const reasons: string[] = [];

  const sameProblem = previous.problemId === current.problemId;
  const sameError = sameProblem
    ? isSameError(previous.errorSignature, current.errorSignature)
    : isSameErrorAcrossProblems(previous.errorSignature, current.errorSignature);
  const passedDelta = sameProblem ? current.passedCases - previous.passedCases : null;
  const masteryDelta =
    previous.mastery !== null && current.mastery !== null
      ? Math.round((current.mastery - previous.mastery) * 10) / 10
      : null;
  const verdictSeverityDelta = verdictSeverity(current.verdict) - verdictSeverity(previous.verdict);

  let outcome: OutcomeEvaluationResult['outcome'];

  if (current.isAc) {
    outcome = 'RESOLVED';
    reasons.push(
      sameProblem
        ? `Lần nộp kế tiếp đã đạt AC (${current.passedCases}/${current.totalCases} test).`
        : 'Bài tập kế tiếp cùng kỹ năng đã đạt AC.',
    );
  } else if (sameProblem && passedDelta !== null && passedDelta < 0) {
    outcome = 'REGRESSED';
    reasons.push(`Số test vượt qua giảm từ ${previous.passedCases} xuống ${current.passedCases}.`);
  } else if (verdictSeverityDelta > 0) {
    outcome = 'REGRESSED';
    reasons.push(`Kết quả chấm nặng hơn: ${previous.verdict} → ${current.verdict}.`);
  } else if (sameError) {
    if (sameProblem && passedDelta !== null && passedDelta > 0) {
      outcome = 'IMPROVING';
      reasons.push(`Vẫn còn cùng loại lỗi nhưng số test vượt qua tăng ${previous.passedCases} → ${current.passedCases}.`);
    } else {
      outcome = 'NO_CHANGE';
      reasons.push('Lỗi cũ vẫn lặp lại với cùng chữ ký lỗi, kết quả không tốt hơn.');
    }
  } else if (verdictSeverityDelta < 0) {
    outcome = 'IMPROVING';
    reasons.push(`Kết quả chấm nhẹ hơn: ${previous.verdict} → ${current.verdict} (lỗi biên dịch/thực thi cũ đã được khắc phục).`);
  } else if (sameProblem && passedDelta !== null && passedDelta > 0) {
    outcome = 'IMPROVING';
    reasons.push(`Số test vượt qua tăng ${previous.passedCases} → ${current.passedCases}.`);
  } else if (previous.isAc && !current.isAc) {
    outcome = 'REGRESSED';
    reasons.push(`Phiên trước đã đạt AC nhưng phiên hiện tại gặp lỗi ${current.verdict} (${current.passedCases}/${current.totalCases} test).`);
  } else {
    outcome = 'NO_CHANGE';
    reasons.push(
      sameError
        ? 'Lỗi cũ vẫn lặp lại với cùng chữ ký lỗi, số test vượt qua chưa cải thiện.'
        : `Kết quả vẫn chưa đạt (${current.verdict} · ${current.passedCases}/${current.totalCases} test), số test đúng chưa tăng so với phiên trước.`,
    );
  }

  if (masteryDelta !== null && masteryDelta !== 0) {
    reasons.push(`Điểm thành thạo kỹ năng ${masteryDelta > 0 ? 'tăng' : 'giảm'} ${Math.abs(masteryDelta)} điểm.`);
  }

  const microNote = describeMicro(micro);
  if (microNote) reasons.push(microNote);

  let recommendedLevel: StrategyLevel = previousStrategyLevel;
  if (outcome === 'RESOLVED') {
    recommendedLevel = 0;
  } else if (outcome === 'IMPROVING') {
    recommendedLevel = micro === 'NOT_UNDERSTOOD' ? clampLevel(previousStrategyLevel + 1) : clampLevel(Math.max(previousStrategyLevel, 1));
  } else {
    recommendedLevel = clampLevel(previousStrategyLevel + 1);
  }

  const escalateToTeacher = (outcome === 'NO_CHANGE' || outcome === 'REGRESSED') && previousStrategyLevel >= MAX_STRATEGY_LEVEL;
  if (escalateToTeacher) {
    reasons.push('Đã áp dụng mức hỗ trợ cao nhất nhưng chưa hiệu quả — cần giáo viên hỗ trợ trực tiếp.');
  }

  return {
    outcome,
    sameProblem,
    sameError,
    passedDelta,
    masteryDelta,
    verdictSeverityDelta,
    micro,
    recommendedLevel,
    escalateToTeacher,
    reasons,
  };
}

export function clampLevel(level: number): StrategyLevel {
  return Math.max(0, Math.min(MAX_STRATEGY_LEVEL, Math.round(level))) as StrategyLevel;
}

export function isSameErrorAcrossProblems(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const [va] = a.split('|');
  const [vb] = b.split('|');
  if (va === 'COMPILATION_ERROR' && vb === 'COMPILATION_ERROR') return a === b;
  return va === vb;
}

export function summarizeMicroUnderstanding(params: {
  quizScores: number[];
  socraticVerdicts: string[];
}): MicroUnderstanding {
  const { quizScores, socraticVerdicts } = params;
  if (quizScores.length === 0 && socraticVerdicts.length === 0) return 'UNKNOWN';

  const points: number[] = [];
  for (const s of quizScores) points.push(Math.max(0, Math.min(100, s)) / 100);
  for (const v of socraticVerdicts) {
    const up = String(v || '').toUpperCase();
    points.push(up === 'CORRECT' ? 1 : up === 'PARTIALLY_CORRECT' ? 0.5 : 0);
  }
  const avg = points.reduce((a, b) => a + b, 0) / points.length;
  if (avg >= 0.75) return 'UNDERSTOOD';
  if (avg >= 0.45) return 'PARTIAL';
  return 'NOT_UNDERSTOOD';
}

export function inferLegacyStrategyLevel(actions: string[]): StrategyLevel {
  const set = new Set(actions.map((a) => String(a).toUpperCase()));
  if (set.has('A5')) return 4;
  if (set.has('A2')) return 3;
  if (set.has('A3')) return 2;
  if (set.size > 0) return 1;
  return 0;
}

function describeMicro(micro: MicroUnderstanding): string | null {
  switch (micro) {
    case 'UNDERSTOOD':
      return 'Ở phiên trước, bạn trả lời đúng phần lớn câu hỏi gợi mở/kiểm tra.';
    case 'PARTIAL':
      return 'Ở phiên trước, bạn trả lời đúng một phần câu hỏi gợi mở/kiểm tra.';
    case 'NOT_UNDERSTOOD':
      return 'Ở phiên trước, bạn trả lời chưa đúng phần lớn câu hỏi gợi mở/kiểm tra.';
    default:
      return null;
  }
}
