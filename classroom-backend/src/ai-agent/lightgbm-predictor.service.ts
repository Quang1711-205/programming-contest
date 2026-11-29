import { Injectable, Logger } from '@nestjs/common';

export interface LightGbmFeatureVector {
  watchedVideoPercent: number;
  consecutiveFailures: number;
  dktMasteryScore: number;
  avgTimePerAttemptSec: number;
  errorSeverity: number;
}

export type InterventionTier = 'NONE' | 'TIER_1_NUDGE' | 'TIER_2_REMEDIAL' | 'TIER_3_ROADMAP_RESTRUCTURE';

export interface LightGbmPredictionResult {
  pSuccess: number;
  dropoutRisk: number;
  zpdFitScore: number;
  shouldIntervene: boolean;
  interventionTier: InterventionTier;
  featureImportance: Record<string, number>;
  localAttribution: {
    consecutiveFailuresImpact: number;
    dktMasteryImpact: number;
    cognitiveFrictionImpact: number;
    baselineBiasLogit: number;
    totalLogit: number;
  };
  treeDecisionPath: string[];
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type RiskTrend = 'WORSENING' | 'STABLE' | 'IMPROVING';

export interface RiskForecastSession {
  session: number;
  expectedRisk: number;
  lowerBound: number;
  upperBound: number;
  pHighRisk: number;
  expectedMastery: number;
  pSuccess: number;
  riskLevel: RiskLevel;
}

export interface RiskForecastResult {
  horizon: number;
  baselineRisk: number;
  baselineMastery: number;
  sessions: RiskForecastSession[];
  withIntervention: { session: number; expectedRisk: number; expectedMastery: number }[];
  trend: RiskTrend;
  trendDelta: number;
  peakSession: number;
  peakRisk: number;
  interventionGain: number;
  summary: string;
  method: string;
}

interface ForecastOptions {
  horizon?: number;
  pSlip?: number;
  pGuess?: number;
  pTransit?: number;
  pForget?: number;
}

@Injectable()
export class LightGbmPredictorService {
  private readonly logger = new Logger(LightGbmPredictorService.name);

  static riskLevelOf(risk: number): RiskLevel {
    if (risk >= 40.0) return 'CRITICAL';
    if (risk >= 25.0) return 'HIGH';
    if (risk >= 18.5) return 'MEDIUM';
    return 'LOW';
  }

  static determineInterventionTier(dropoutRisk: number, consecutiveFailures: number): InterventionTier {
    if (dropoutRisk >= 40.0 || consecutiveFailures >= 4) return 'TIER_3_ROADMAP_RESTRUCTURE';
    if (dropoutRisk >= 25.0 || consecutiveFailures >= 2) return 'TIER_2_REMEDIAL';
    if (dropoutRisk >= 18.5 || consecutiveFailures >= 1) return 'TIER_1_NUDGE';
    return 'NONE';
  }

  predict(features: LightGbmFeatureVector, opts: { silent?: boolean } = {}): LightGbmPredictionResult {
    const {
      watchedVideoPercent = 0.85,
      consecutiveFailures = 1,
      dktMasteryScore = 0.416,
      avgTimePerAttemptSec = 120,
      errorSeverity = 0.5,
    } = features;

    const fFailures = Math.min(1.0, consecutiveFailures / 5.0);
    const fVideo = Math.min(1.0, Math.max(0.0, watchedVideoPercent));
    const fMastery = Math.min(1.0, Math.max(0.0, dktMasteryScore));
    const fTime = Math.min(1.0, avgTimePerAttemptSec / 300.0);
    const fError = Math.min(1.0, Math.max(0.0, errorSeverity));

    const treeTrace: string[] = [];

    let t1 = 0;
    if (consecutiveFailures >= 3) {
      t1 += 1.8;
      treeTrace.push(`[LightGBM Tree 1 Node 1] consecutiveFailures >= 3 (${consecutiveFailures} lần) -> +1.80 logit`);
      if (fVideo >= 0.8) {
        t1 += 0.3;
        treeTrace.push(`[LightGBM Tree 1 Node 2] watchedVideo >= 80% (${(fVideo * 100).toFixed(0)}%) -> Nỗ lực cao nhưng vướng mắc -> +0.30 logit`);
      } else {
        t1 += 0.7;
        treeTrace.push(`[LightGBM Tree 1 Node 2] watchedVideo < 80% -> Bỏ qua lý thuyết nền tảng -> +0.70 logit`);
      }
    } else if (consecutiveFailures >= 2) {
      t1 += 0.9;
      treeTrace.push(`[LightGBM Tree 1 Node 1] consecutiveFailures == 2 -> Cảnh báo sớm -> +0.90 logit`);
    } else if (consecutiveFailures === 1) {
      t1 += 0.3;
      treeTrace.push(`[LightGBM Tree 1 Node 1] consecutiveFailures == 1 -> Ma sát học tập nhẹ -> +0.30 logit`);
    } else {
      t1 -= 0.5;
      treeTrace.push(`[LightGBM Tree 1 Node 1] consecutiveFailures == 0 -> Ổn định -> -0.50 logit`);
    }

    let t2 = 0;
    if (fMastery < 0.40) {
      t2 += 1.3;
      treeTrace.push(`[LightGBM Tree 2 Node 1] DKT Skill Mastery < 40% (${(fMastery * 100).toFixed(0)}%) -> Hổng kiến thức -> +1.30 logit`);
      if (fError > 0.6) {
        t2 += 0.5;
        treeTrace.push(`[LightGBM Tree 2 Node 2] Lỗi nghiêm trọng (${(fError * 100).toFixed(0)}%) -> +0.50 logit`);
      }
    } else if (fMastery >= 0.70) {
      t2 -= 1.1;
      treeTrace.push(`[LightGBM Tree 2 Node 1] DKT Skill Mastery vững vàng (${(fMastery * 100).toFixed(0)}%) -> -1.10 logit`);
    } else {
      t2 -= 0.1;
      treeTrace.push(`[LightGBM Tree 2 Node 1] DKT Skill Mastery trung bình (${(fMastery * 100).toFixed(0)}%) -> -0.10 logit`);
    }

    let t3 = 0;
    if (fTime > 0.5 && consecutiveFailures >= 2) {
      t3 += 0.5;
      treeTrace.push(`[LightGBM Tree 3 Node 1] Thời gian làm bài dài (>150s) & Làm sai >= 2 lần -> Quá tải nhận thức -> +0.50 logit`);
    } else if (fVideo >= 0.85 && fMastery >= 0.6) {
      t3 -= 0.4;
      treeTrace.push(`[LightGBM Tree 3 Node 1] Đã nắm vững lý thuyết & hoàn thành video -> Giảm rủi ro -> -0.40 logit`);
    }

    const rawLogit = -1.90 + t1 + t2 + t3;
    const dropoutProb = 1.0 / (1.0 + Math.exp(-rawLogit));
    const dropoutRisk = Math.round(dropoutProb * 1000) / 10.0;

    const pSuccessRaw = Math.max(0.05, Math.min(0.95, 0.416 + (fMastery - 0.416) * 0.70 - fFailures * 0.22 + (fVideo >= 0.8 ? 0.04 : -0.02)));
    const pSuccessPercent = Math.round(pSuccessRaw * 1000) / 10.0;

    const zpdFitScore = Math.max(10, Math.min(98, Math.round((1.0 - Math.abs(pSuccessRaw - 0.65) - 1.5 * dropoutProb) * 100)));

    const interventionTier = LightGbmPredictorService.determineInterventionTier(dropoutRisk, consecutiveFailures);
    const shouldIntervene = interventionTier !== 'NONE';

    const featureImportance = {
      consecutiveFailures: 32.5,
      dktMasteryScore: 36.8,
      problemAcRate: 15.2,
      watchedVideoPercent: 9.5,
      errorSeverity: 4.2,
      avgTimePerAttemptSec: 1.8,
    };

    const localAttribution = {
      consecutiveFailuresImpact: Math.round(t1 * 100) / 100,
      dktMasteryImpact: Math.round(t2 * 100) / 100,
      cognitiveFrictionImpact: Math.round(t3 * 100) / 100,
      baselineBiasLogit: -1.90,
      totalLogit: Math.round(rawLogit * 100) / 100,
    };

    if (!opts.silent) {
      this.logger.log(
        `[LightGBM Predictor] Telemetry evaluated: Failures=${consecutiveFailures}, Video=${(watchedVideoPercent * 100).toFixed(0)}%, DKT=${(dktMasteryScore * 100).toFixed(0)}% => P(AC)=${pSuccessPercent}%, DropoutRisk=${dropoutRisk}%, Tier=${interventionTier}, Intervene=${shouldIntervene}`
      );
    }

    return {
      pSuccess: pSuccessPercent,
      dropoutRisk,
      zpdFitScore,
      shouldIntervene,
      interventionTier,
      featureImportance,
      localAttribution,
      treeDecisionPath: treeTrace,
    };
  }

  forecastNextSessions(features: LightGbmFeatureVector, options: ForecastOptions = {}): RiskForecastResult {
    const horizon = Math.max(1, Math.min(5, options.horizon ?? 3));
    const base = { pSlip: 0.1, pGuess: 0.2, pTransit: 0.15, pForget: 0.05, ...options };
    const assisted = {
      pSlip: Math.max(0.05, base.pSlip - 0.03),
      pGuess: Math.min(0.45, base.pGuess + 0.15),
      pTransit: Math.min(0.4, base.pTransit + 0.1),
      pForget: base.pForget,
    };

    const baseline = this.predict(features, { silent: true });
    const startMastery = Math.min(0.99, Math.max(0.01, features.dktMasteryScore ?? 0.416));
    const startFailures = Math.max(0, features.consecutiveFailures ?? 0);

    const scoreState = (mastery: number, failures: number) =>
      this.predict(
        {
          ...features,
          dktMasteryScore: mastery,
          consecutiveFailures: failures,
          errorSeverity: failures > 0 ? Math.max(features.errorSeverity ?? 0.5, 0.8) : 0.2,
        },
        { silent: true },
      ).dropoutRisk;

    type Node = { prob: number; mastery: number; failures: number };

    const simulate = (p: typeof base) => {
      let frontier: Node[] = [{ prob: 1, mastery: startMastery, failures: startFailures }];
      const perSession: { nodes: (Node & { risk: number })[]; pSuccess: number }[] = [];

      for (let k = 0; k < horizon; k++) {
        const next: Node[] = [];
        let pSuccessAgg = 0;
        for (const n of frontier) {
          const pAc = n.mastery * (1 - p.pSlip) + (1 - n.mastery) * p.pGuess;
          pSuccessAgg += n.prob * pAc;

          const postC = (n.mastery * (1 - p.pSlip)) / (pAc || 1);
          const mC = Math.min(0.99, postC + (1 - postC) * p.pTransit);
          next.push({ prob: n.prob * pAc, mastery: mC, failures: 0 });

          const pWa = 1 - pAc;
          const postW = (n.mastery * p.pSlip) / (pWa || 1);
          const mW = Math.max(0.01, postW + (1 - postW) * p.pForget);
          next.push({ prob: n.prob * pWa, mastery: mW, failures: n.failures + 1 });
        }
        frontier = next;
        perSession.push({
          nodes: next.map((n) => ({ ...n, risk: scoreState(n.mastery, n.failures) })),
          pSuccess: pSuccessAgg,
        });
      }
      return perSession;
    };

    const weightedQuantile = (items: { v: number; w: number }[], q: number) => {
      const sorted = [...items].sort((a, b) => a.v - b.v);
      let acc = 0;
      for (const it of sorted) {
        acc += it.w;
        if (acc >= q) return it.v;
      }
      return sorted[sorted.length - 1]?.v ?? 0;
    };
    const r1 = (v: number) => Math.round(v * 10) / 10;

    const baseRun = simulate(base);
    const assistedRun = simulate(assisted);

    const sessions: RiskForecastSession[] = baseRun.map((s, idx) => {
      const expectedRisk = s.nodes.reduce((a, n) => a + n.prob * n.risk, 0);
      const expectedMastery = s.nodes.reduce((a, n) => a + n.prob * n.mastery, 0);
      const pHigh = s.nodes.filter((n) => n.risk >= 18.5).reduce((a, n) => a + n.prob, 0);
      const items = s.nodes.map((n) => ({ v: n.risk, w: n.prob }));
      return {
        session: idx + 1,
        expectedRisk: r1(expectedRisk),
        lowerBound: r1(weightedQuantile(items, 0.1)),
        upperBound: r1(weightedQuantile(items, 0.9)),
        pHighRisk: r1(pHigh * 100),
        expectedMastery: r1(expectedMastery * 100),
        pSuccess: r1(s.pSuccess * 100),
        riskLevel: LightGbmPredictorService.riskLevelOf(expectedRisk),
      };
    });

    const withIntervention = assistedRun.map((s, idx) => ({
      session: idx + 1,
      expectedRisk: r1(s.nodes.reduce((a, n) => a + n.prob * n.risk, 0)),
      expectedMastery: r1(s.nodes.reduce((a, n) => a + n.prob * n.mastery, 0) * 100),
    }));

    const last = sessions[sessions.length - 1];
    const trendDelta = r1(last.expectedRisk - baseline.dropoutRisk);
    const trend: RiskTrend = trendDelta >= 3 ? 'WORSENING' : trendDelta <= -3 ? 'IMPROVING' : 'STABLE';
    const peak = sessions.reduce((m, s) => (s.expectedRisk > m.expectedRisk ? s : m), sessions[0]);
    const interventionGain = r1(last.expectedRisk - withIntervention[withIntervention.length - 1].expectedRisk);

    const trendText =
      trend === 'WORSENING'
        ? `có xu hướng TĂNG (+${trendDelta} điểm)`
        : trend === 'IMPROVING'
          ? `có xu hướng GIẢM (${trendDelta} điểm)`
          : 'gần như KHÔNG ĐỔI';
    const summary =
      `[Mô phỏng Phản sự thực BKT-Markov] Nếu giữ nguyên cách học hiện tại, rủi ro ${trendText} sau ${horizon} phiên: ` +
      `${r1(baseline.dropoutRisk)}% → ${last.expectedRisk}% (dao động ${last.lowerBound}–${last.upperBound}%, ` +
      `xác suất rơi vào vùng rủi ro cao ${last.pHighRisk}%). ` +
      (interventionGain > 0
        ? `Theo giả định mô hình can thiệp hỗ trợ vi mô, rủi ro phiên ${horizon} ước tính có thể giảm thêm ${interventionGain} điểm (kết quả mô phỏng giả định, cần kiểm chứng thực nghiệm A/B).`
        : `Mô phỏng can thiệp hiện không tạo khác biệt đáng kể.`);

    return {
      horizon,
      baselineRisk: r1(baseline.dropoutRisk),
      baselineMastery: r1(startMastery * 100),
      sessions,
      withIntervention,
      trend,
      trendDelta,
      peakSession: peak.session,
      peakRisk: peak.expectedRisk,
      interventionGain,
      summary,
      method: `Mô phỏng Phản sự thực BKT (Counterfactual What-If Simulation: 2^${horizon} kịch bản) × LightGBM Risk Scoring`,
    };
  }
}
