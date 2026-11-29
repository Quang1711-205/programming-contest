
export interface RawSkillSubmission {
  id: string;
  createdAt: Date | string;
  problemId: string;
  points?: number | null;
  score?: number | null;
  verdict?: string | null;
  success?: boolean | null;
}

export interface SkillScoreResult {
  masteryScore: number;
  riskScore: number;
  components: {
    U: number;
    F: number;
    D: number;
    recentCount: number;
    recentWrongCount: number;
    consecutiveFailures: number;
  };
  totalSubmissions: number;
  correctSubmissions: number;
  accuracy: number;
  isInsufficientData: boolean;
  status: 'UNATTEMPTED' | 'INSUFFICIENT_DATA' | 'MASTERED' | 'MODERATE_RISK' | 'MODERATE_HIGH_RISK' | 'HIGH_RISK';
}

export function isSubmissionAc(sub: { verdict?: string | null; score?: number | null; success?: boolean | null }): boolean {
  const v = (sub.verdict || '').toUpperCase();
  return (
    ['AC', 'ACCEPTED', 'PASSED'].includes(v) ||
    sub.score === 100 ||
    sub.success === true
  );
}

export function computeSkillScores(
  submissions: RawSkillSubmission[],
  nowMs: number = Date.now(),
): SkillScoreResult {
  const n = submissions.length;
  const lambda = 0.05;
  const N_target = 5;

  if (n === 0) {
    return {
      masteryScore: 0,
      riskScore: 75,
      components: {
        U: 1.0,
        F: 0.0,
        D: 1.0,
        recentCount: 0,
        recentWrongCount: 0,
        consecutiveFailures: 0,
      },
      totalSubmissions: 0,
      correctSubmissions: 0,
      accuracy: 0,
      isInsufficientData: true,
      status: 'UNATTEMPTED',
    };
  }

  const sorted = [...submissions].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  let sumWeightedScore = 0;
  let sumWeightDifficulty = 0;
  let correctCount = 0;

  sorted.forEach((sub) => {
    const subTime = new Date(sub.createdAt).getTime();
    const dtDays = Math.max(0, (nowMs - subTime) / (1000 * 60 * 60 * 24));
    const wi = Math.exp(-lambda * dtDays);

    const pts = sub.points || 1.0;
    let di = 1;
    if (pts <= 1.5) di = 1;
    else if (pts <= 3.0) di = 2;
    else if (pts <= 4.0) di = 3;
    else di = Math.min(5, Math.max(1, Math.round(pts)));

    const isAc = isSubmissionAc(sub);
    if (isAc) correctCount++;

    const yi = isAc ? 1 : 0;
    sumWeightedScore += wi * di * yi;
    sumWeightDifficulty += wi * di;
  });

  const masteryScore = sumWeightDifficulty > 0
    ? Math.min(100, Math.max(0, Number(((sumWeightedScore / sumWeightDifficulty) * 100).toFixed(1))))
    : 0;

  const U = Math.max(0, Math.min(1, Number((1 - (masteryScore / 100)).toFixed(3))));

  const recentSubmissions = sorted.slice(-5);
  const recentCount = recentSubmissions.length;
  const recentWrongCount = recentSubmissions.filter((s) => !isSubmissionAc(s)).length;
  const F = recentCount > 0 ? Number((recentWrongCount / recentCount).toFixed(3)) : 0;

  let consecutiveFailures = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (!isSubmissionAc(sorted[i])) {
      consecutiveFailures++;
    } else {
      break;
    }
  }

  const D = Math.max(0, Number((1 - (n / N_target)).toFixed(3)));

  const rawRisk = 100 * (0.6 * U + 0.25 * F + 0.15 * D);
  const riskScore = Math.min(100, Math.max(0, Math.round(rawRisk)));

  const isInsufficientData = n < 3;
  const accuracy = Number(((correctCount / n) * 100).toFixed(1));

  let status: SkillScoreResult['status'];
  if (riskScore >= 70 || masteryScore < 20) {
    status = 'HIGH_RISK';
  } else if (riskScore > 50 || masteryScore < 30) {
    status = 'MODERATE_HIGH_RISK';
  } else if (riskScore > 30) {
    status = 'MODERATE_RISK';
  } else {
    status = 'MASTERED';
  }

  return {
    masteryScore,
    riskScore,
    components: {
      U,
      F,
      D,
      recentCount,
      recentWrongCount,
      consecutiveFailures,
    },
    totalSubmissions: n,
    correctSubmissions: correctCount,
    accuracy,
    isInsufficientData,
    status,
  };
}
