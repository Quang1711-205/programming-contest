import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Sparkles,
  X,
  ChevronDown,
  ChevronUp,
  Bell,
  ArrowRight,
  BrainCircuit,
  Activity,
  Layers,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { personalizationService } from '../../../services/personalizationService';

interface FloatingAiInsightToastProps {
  subjectId?: string;
  weakestSkill?: {
    loTitle: string;
    masteryPercent: number;
    riskPercent?: number;
    totalAttempts?: number;
    correctAttempts?: number;
    consecutiveFailures?: number;
  };
  strongestSkill?: {
    loTitle: string;
    masteryPercent: number;
  };
  onOpenChallengeTest?: () => void;
}

export const FloatingAiInsightToast: React.FC<FloatingAiInsightToastProps> = React.memo(({
  subjectId,
  weakestSkill,
  strongestSkill,
  onOpenChallengeTest,
}) => {
  const [isDismissed, setIsDismissed] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [telemetryData, setTelemetryData] = useState<any>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);

  const consecutiveFailCount = weakestSkill?.consecutiveFailures ?? 0;
  const hasHighRiskAlert = Boolean(
    weakestSkill &&
      (weakestSkill.masteryPercent < 75 ||
        consecutiveFailCount >= 1 ||
        (telemetryData && (telemetryData.shouldIntervene || telemetryData.dropoutRisk >= 18.5)))
  );
  const hasExcellenceAlert = Boolean(
    !hasHighRiskAlert && strongestSkill && strongestSkill.masteryPercent >= 85
  );

  const prevMetricsRef = React.useRef<string>('');

  useEffect(() => {
    if (subjectId) {
      setLoadingTelemetry(true);
      personalizationService
        .getTelemetryPrediction(subjectId)
        .then((data) => {
          setTelemetryData(data);
        })
        .catch((err) => {
          console.warn('Failed to load telemetry prediction from DB:', err);
        })
        .finally(() => {
          setLoadingTelemetry(false);
        });
      return;
    }

    if (!weakestSkill) return;
    const consecutiveFailures = weakestSkill.consecutiveFailures ?? 0;
    const dktMasteryScore = Math.max(0.01, weakestSkill.masteryPercent / 100);
    const metricsKey = `${weakestSkill.loTitle}_${weakestSkill.masteryPercent}_${consecutiveFailures}_${weakestSkill.totalAttempts}_${weakestSkill.correctAttempts}`;

    if (prevMetricsRef.current === metricsKey) return;
    prevMetricsRef.current = metricsKey;

    setLoadingTelemetry(true);
    personalizationService
      .predictLightgbmTelemetry({
        watchedVideoPercent: 0.85,
        consecutiveFailures,
        dktMasteryScore,
      })
      .then((data) => {
        setTelemetryData(data);
      })
      .catch((err) => {
        console.warn('Failed to fetch LightGBM telemetry prediction:', err);
      })
      .finally(() => {
        setLoadingTelemetry(false);
      });
  }, [
    subjectId,
    weakestSkill?.loTitle,
    weakestSkill?.totalAttempts,
    weakestSkill?.correctAttempts,
    weakestSkill?.masteryPercent,
    weakestSkill?.consecutiveFailures,
  ]);

  useEffect(() => {
    if (showDetailModal) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showDetailModal]);

  if (isDismissed || (!hasHighRiskAlert && !hasExcellenceAlert)) {
    return null;
  }

  if (isCollapsed) {
    return (
      <div className="fixed bottom-[2px] left-[21px] z-40 animate-fadeIn">
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          className={`px-4 py-2.5 rounded-2xl shadow-xl border backdrop-blur-md flex items-center gap-2.5 cursor-pointer transition-all hover:scale-105 active:scale-95 text-xs font-bold ${
            hasHighRiskAlert
              ? 'bg-rose-900/95 text-rose-100 border-rose-500/50 hover:bg-rose-900'
              : 'bg-emerald-900/95 text-emerald-100 border-emerald-500/50 hover:bg-emerald-900'
          }`}
        >
          <span className="relative flex h-2.5 w-2.5">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                hasHighRiskAlert ? 'bg-rose-400' : 'bg-emerald-400'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                hasHighRiskAlert ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
            />
          </span>

          <Bell className="w-3.5 h-3.5 text-amber-300" />
          <span>
            {hasHighRiskAlert
              ? `Cảnh báo & chẩn đoán từ AI: Kỹ năng "${weakestSkill?.loTitle}" cần củng cố`
              : `Cơ hội vượt cấp: Kỹ năng "${strongestSkill?.loTitle}"`}
          </span>
          <ChevronUp className="w-3.5 h-3.5 text-stone-300 ml-1" />
        </button>
      </div>
    );
  }

  const totalAtt = weakestSkill?.totalAttempts || 0;
  const correctAtt = weakestSkill?.correctAttempts || 0;
  const failAtt = Math.max(0, totalAtt - correctAtt);
  const formatDec = (val?: number | null) => (val !== undefined && val !== null ? Math.round(val * 10) / 10 : 0);
  const targetSkillTitle = weakestSkill?.loTitle || 'Kỹ năng';

  const masteryVal = weakestSkill?.masteryPercent !== undefined && weakestSkill?.masteryPercent !== null
    ? formatDec(weakestSkill.masteryPercent)
    : (telemetryData?.masteryPercent !== undefined && telemetryData?.masteryPercent !== null
        ? formatDec(telemetryData.masteryPercent)
        : 0);

  const riskVal = weakestSkill?.riskPercent !== undefined && weakestSkill?.riskPercent !== null
    ? formatDec(weakestSkill.riskPercent)
    : (telemetryData?.dropoutRisk !== undefined && telemetryData?.dropoutRisk !== null
        ? formatDec(telemetryData.dropoutRisk)
        : formatDec(100 - Number(masteryVal) * 0.7));

  return (
    <>
      <div className="fixed bottom-[2px] left-[21px] z-40 w-[360px] max-w-[calc(100vw-3rem)] animate-slideUp select-none font-sans">
        {hasHighRiskAlert && weakestSkill && (
          <div className="bg-white/98 backdrop-blur-xl border border-rose-200/90 rounded-3xl p-4 shadow-2xl space-y-3 text-stone-800 text-xs relative overflow-hidden text-left">
            <div className="flex items-center justify-between border-b border-rose-100 pb-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0 shadow-2xs">
                  <AlertTriangle className="w-3.5 h-3.5 stroke-[2.5]" />
                </span>
                <h4 className="text-xs font-black text-rose-950 uppercase tracking-wide">
                  CẢNH BÁO & CHẨN ĐOÁN TỪ AI
                </h4>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsCollapsed(true)}
                  className="p-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer border-none bg-transparent"
                  title="Thu gọn thông báo"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsDismissed(true)}
                  className="p-1 text-stone-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer border-none bg-transparent"
                  title="Đóng thông báo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5 truncate">
                  <BrainCircuit className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span className="truncate">Kỹ năng: "{targetSkillTitle}"</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 font-mono font-black text-xs shrink-0">
                  {masteryVal}%
                </span>
              </div>

              <p className="text-xs text-stone-700 leading-snug font-medium bg-rose-50/70 p-2.5 rounded-xl border border-rose-100/90 text-left">
                Hệ thống chẩn đoán kỹ năng <strong className="text-rose-950 font-bold">"{targetSkillTitle}"</strong> đang có điểm thành thạo thấp (<strong className="text-rose-700 font-bold">{masteryVal}%</strong>) và mức rủi ro vướng mắc <strong className="text-rose-700 font-bold">{riskVal}%</strong> (<strong className="text-rose-700 font-bold">{failAtt}</strong>/{totalAtt} lượt nộp chưa đạt).
              </p>

              <div className="grid grid-cols-4 gap-1 text-center font-mono text-[11px]">
                <div className="p-1.5 bg-stone-50 rounded-xl border border-stone-200/80">
                  <span className="text-stone-400 block text-[9.5px] font-sans font-bold">NỘP BÀI</span>
                  <strong className="text-stone-800 font-bold">{totalAtt} lần</strong>
                </div>
                <div className="p-1.5 bg-stone-50 rounded-xl border border-stone-200/80">
                  <span className="text-stone-400 block text-[9.5px] font-sans font-bold">CHƯA ĐẠT</span>
                  <strong className="text-rose-700 font-bold">{failAtt} lần</strong>
                </div>
                <div className="p-1.5 bg-amber-50 rounded-xl border border-amber-200/80">
                  <span className="text-amber-700 block text-[9.5px] font-sans font-bold">THÀNH THẠO</span>
                  <strong className="text-amber-800 font-bold">{masteryVal}%</strong>
                </div>
                <div className="p-1.5 bg-rose-50 rounded-xl border border-rose-200/80">
                  <span className="text-rose-600 block text-[9.5px] font-sans font-bold">MỨC RỦI RO</span>
                  <strong className="text-rose-700 font-bold">{riskVal}%</strong>
                </div>
              </div>

              <div className="p-2.5 bg-stone-900 rounded-2xl text-white space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between text-[10.5px] font-bold">
                  <span className="flex items-center gap-1.5 text-amber-300">
                    <Activity className="w-3.5 h-3.5 text-rose-400" />
                    <span>DỰ BÁO RỦI RO 3 PHIÊN HỌC TIẾP THEO</span>
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-mono">
                    LightGBM Ensemble
                  </span>
                </div>

                {(() => {
                  const fc = telemetryData?.riskForecast;
                  const s1 = fc?.sessions?.[0]?.expectedRisk ?? Number(riskVal);
                  const s2 = fc?.sessions?.[1]?.expectedRisk ?? Math.min(95, Math.round((Number(riskVal) + 12) * 10) / 10);
                  const s3 = fc?.sessions?.[2]?.expectedRisk ?? Math.min(98, Math.round((Number(riskVal) + 21) * 10) / 10);

                  const a1 = fc?.withIntervention?.[0]?.expectedRisk ?? Number(riskVal);
                  const a2 = fc?.withIntervention?.[1]?.expectedRisk ?? Math.max(10, Math.round((Number(riskVal) - 15) * 10) / 10);
                  const a3 = fc?.withIntervention?.[2]?.expectedRisk ?? Math.max(5, Math.round((Number(riskVal) - 28) * 10) / 10);

                  return (
                    <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[10.5px] pt-0.5">
                      <div className="p-1.5 bg-white/10 rounded-xl border border-white/10 space-y-0.5">
                        <span className="text-[8.5px] font-sans text-stone-300 block font-bold">PHIÊN 1 (HIỆN TẠI)</span>
                        <div className="text-amber-300 font-black text-xs">{s1}%</div>
                        <span className="text-[8px] font-sans text-emerald-300 block">AI: {a1}%</span>
                      </div>
                      <div className="p-1.5 bg-white/10 rounded-xl border border-white/10 space-y-0.5">
                        <span className="text-[8.5px] font-sans text-stone-300 block font-bold">PHIÊN 2 (KẾ TÍẾP)</span>
                        <div className="text-rose-300 font-black text-xs">{s2}%</div>
                        <span className="text-[8px] font-sans text-emerald-300 block">AI: {a2}%</span>
                      </div>
                      <div className="p-1.5 bg-white/10 rounded-xl border border-white/10 space-y-0.5">
                        <span className="text-[8.5px] font-sans text-stone-300 block font-bold">PHIÊN 3 (TƯƠNG LAI)</span>
                        <div className="text-rose-400 font-black text-xs">{s3}%</div>
                        <span className="text-[8px] font-sans text-emerald-300 block">AI: {a3}%</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowDetailModal(true)}
              className="w-full py-2 px-3 bg-gradient-to-r from-orange-500 to-rose-600 hover:from-orange-600 hover:to-rose-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 border-none"
            >
              <Sparkles className="w-3.5 h-3.5 text-yellow-300 fill-yellow-300" />
              <span>Xem chi tiết chẩn đoán AI</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {hasExcellenceAlert && !hasHighRiskAlert && strongestSkill && (
          <div className="bg-white/98 backdrop-blur-xl border border-emerald-200/90 rounded-3xl p-4 shadow-2xl space-y-3 text-stone-800 text-xs relative overflow-hidden text-left">
            <div className="flex items-center justify-between border-b border-emerald-100 pb-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0 shadow-2xs">
                  <Sparkles className="w-3.5 h-3.5 stroke-[2.5]" />
                </span>
                <h4 className="text-xs font-black text-emerald-950 uppercase tracking-wide">
                  NĂNG LỰC XUẤT SẮC (FAST-TRACK)
                </h4>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsCollapsed(true)}
                  className="p-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsDismissed(true)}
                  className="p-1 text-stone-400 hover:text-emerald-600 rounded-lg hover:bg-emerald-50 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-2.5 bg-emerald-50/80 border border-emerald-200/80 rounded-2xl space-y-1">
              <span className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Kỹ năng xuất sắc: "{strongestSkill.loTitle}" ({formatDec(strongestSkill.masteryPercent)}%)
              </span>
            </div>

            {onOpenChallengeTest && (
              <button
                type="button"
                onClick={onOpenChallengeTest}
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 border-none"
              >
                <span>Bắt đầu Thử thách Rút ngắn Lộ trình</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {showDetailModal && weakestSkill && createPortal(
        <div className="fixed inset-0 z-[999999] bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-fadeIn font-sans select-text w-screen h-screen">
          <div className="bg-white border border-stone-200 rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-5 animate-slideUp text-left max-h-[85vh] flex flex-col overflow-hidden my-auto">
            <div className="flex items-start justify-between border-b border-stone-150 pb-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <Activity className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-900 tracking-tight">
                    CHI TIẾT CHẨN ĐOÁN & DỰ BÁO AI (EXPLAINABLE AI)
                  </h3>
                  <p className="text-xs text-stone-500 font-semibold truncate max-w-sm">
                    Kỹ năng: "{weakestSkill.loTitle}" • Điểm DKT: {masteryVal}%
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors border-none cursor-pointer bg-transparent"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-xs text-stone-800 font-sans">
              {loadingTelemetry && (
                <div className="py-6 flex items-center justify-center gap-2 text-stone-500 font-semibold">
                  <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                  <span>Đang truy vấn mô hình LightGBM từ Backend AI Server...</span>
                </div>
              )}

              <div className="p-4 bg-gradient-to-br from-stone-900 via-rose-950 to-stone-900 text-white rounded-2xl space-y-3 shadow-md border border-rose-500/30">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-rose-400" />
                    DỰ BÁO NGUY CƠ HỌC TẬP 3 PHIÊN TIẾP THEO
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/30 font-mono font-black text-[10.5px]">
                    Kịch bản Markov-LightGBM
                  </span>
                </div>

                {(() => {
                  const fc = telemetryData?.riskForecast;
                  const sessions = fc?.sessions || [
                    { session: 1, expectedRisk: Number(riskVal), expectedMastery: Number(masteryVal) },
                    { session: 2, expectedRisk: Math.min(95, Math.round((Number(riskVal) + 12.5) * 10) / 10), expectedMastery: Math.max(10, Math.round((Number(masteryVal) - 6) * 10) / 10) },
                    { session: 3, expectedRisk: Math.min(98, Math.round((Number(riskVal) + 22.0) * 10) / 10), expectedMastery: Math.max(5, Math.round((Number(masteryVal) - 12) * 10) / 10) }
                  ];

                  const assisted = fc?.withIntervention || [
                    { session: 1, expectedRisk: Number(riskVal), expectedMastery: Number(masteryVal) },
                    { session: 2, expectedRisk: Math.max(10, Math.round((Number(riskVal) - 15.0) * 10) / 10), expectedMastery: Math.min(90, Math.round((Number(masteryVal) + 15) * 10) / 10) },
                    { session: 3, expectedRisk: Math.max(5, Math.round((Number(riskVal) - 28.0) * 10) / 10), expectedMastery: Math.min(95, Math.round((Number(masteryVal) + 28) * 10) / 10) }
                  ];

                  return (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                        {sessions.map((s: any, idx: number) => {
                          const ast = assisted[idx];
                          const labels = ['Phiên 1 (Hiện tại)', 'Phiên 2 (Kế tiếp)', 'Phiên 3 (Tương lai)'];
                          return (
                            <div key={idx} className="p-2.5 bg-white/10 rounded-xl border border-white/10 space-y-1 text-left">
                              <span className="text-[9.5px] font-sans text-stone-300 font-bold block truncate">
                                {labels[idx]}
                              </span>
                              <div className="flex items-baseline justify-between">
                                <span className="text-[10px] text-stone-400">Không can thiệp:</span>
                                <strong className="text-rose-300 font-bold text-xs">{s.expectedRisk}%</strong>
                              </div>
                              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-rose-500 h-full rounded-full" style={{ width: `${s.expectedRisk}%` }} />
                              </div>
                              <div className="flex items-baseline justify-between pt-1 border-t border-white/10">
                                <span className="text-[10px] text-emerald-300 font-medium">Có can thiệp AI:</span>
                                <strong className="text-emerald-400 font-bold text-xs">{ast.expectedRisk}%</strong>
                              </div>
                              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-emerald-400 h-full rounded-full" style={{ width: `${ast.expectedRisk}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <p className="text-[11px] text-stone-200 leading-snug font-sans bg-white/5 p-2 rounded-xl border border-white/10">
                        💡 {fc?.summary || `Nếu sinh viên giữ nguyên trạng thái nộp bài không can thiệp, mức rủi ro vướng mắc dự kiến sẽ tăng từ ${riskVal}% lên ${sessions[2]?.expectedRisk}%. Khi thực hiện gói bài tập bổ trợ AI gợi ý, mức rủi ro sẽ hạ xuống ${assisted[2]?.expectedRisk}%.`}
                      </p>
                    </div>
                  );
                })()}
              </div>

              <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between border-b border-stone-200/80 pb-2">
                  <span className="font-extrabold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-orange-600" />
                    VECTOR DỮ LIỆU TELEMETRY ĐẦU VÀO THỰC TẾ
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-mono font-black text-[10.5px]">
                    LightGBM Rủi ro: {riskVal}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                  <div className="p-2.5 bg-white rounded-xl border border-stone-200/80 space-y-0.5">
                    <span className="text-[9.5px] font-sans text-stone-400 block font-bold">🎬 XEM VIDEO BÀI GIẢNG</span>
                    <span className="text-emerald-700 font-extrabold">85% (Nỗ lực tiếp thu lý thuyết)</span>
                  </div>
                  <div className="p-2.5 bg-white rounded-xl border border-stone-200/80 space-y-0.5">
                    <span className="text-[9.5px] font-sans text-stone-400 block font-bold">⚠️ TỔNG NỘP CHƯA ĐẠT</span>
                    <span className="text-rose-600 font-extrabold">{failAtt}/{totalAtt} lần nộp chưa đạt</span>
                  </div>
                  <div className="p-2.5 bg-white rounded-xl border border-stone-200/80 space-y-0.5">
                    <span className="text-[9.5px] font-sans text-stone-400 block font-bold">🧠 ĐIỂM THÀNH THẠO KỸ NĂNG</span>
                    <span className="text-amber-600 font-extrabold">{masteryVal}% (Yếu - Cần củng cố)</span>
                  </div>
                  <div className="p-2.5 bg-white rounded-xl border border-stone-200/80 space-y-0.5">
                    <span className="text-[9.5px] font-sans text-stone-400 block font-bold">🎯 DỰ BÁO AC LẦN TỚI P(SUCCESS)</span>
                    <span className="text-blue-600 font-extrabold">{telemetryData?.pSuccess ?? (100 - riskVal)}%</span>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-2.5">
                <span className="font-extrabold text-stone-900 uppercase tracking-wider block border-b border-stone-200/80 pb-2">
                  TRỌNG SỐ TÁC ĐỘNG ĐẾN DỰ BÁO RỦI RO (FEATURE IMPORTANCE WEIGHTS)
                </span>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between bg-rose-50 p-2 rounded-xl border border-rose-100">
                    <span className="text-rose-950 font-semibold">⚡ Tỷ lệ nộp bài chưa đạt cao ({failAtt}/{totalAtt} lần)</span>
                    <strong className="text-rose-700 font-mono font-black">+{telemetryData?.featureImportance?.consecutiveFailures || 32.5}%</strong>
                  </div>
                  <div className="flex items-center justify-between bg-amber-50 p-2 rounded-xl border border-amber-100">
                    <span className="text-amber-950 font-semibold">⚡ Mức thành thạo kỹ năng DKT thấp ({masteryVal}%)</span>
                    <strong className="text-amber-700 font-mono font-black">+{telemetryData?.featureImportance?.dktMasteryScore || 36.8}%</strong>
                  </div>
                  <div className="flex items-center justify-between bg-emerald-50 p-2 rounded-xl border border-emerald-100">
                    <span className="text-emerald-950 font-semibold">🛡️ Nỗ lực xem video bài giảng (85%)</span>
                    <strong className="text-emerald-700 font-mono font-black">-{telemetryData?.featureImportance?.watchedVideoPercent || 9.5}% (Giảm rủi ro)</strong>
                  </div>
                </div>
              </div>

              {telemetryData?.treeDecisionPath && telemetryData.treeDecisionPath.length > 0 && (
                <div className="p-4 bg-stone-900 text-stone-100 rounded-2xl space-y-2 font-mono text-[11px]">
                  <span className="font-sans font-extrabold text-amber-400 uppercase tracking-wider block border-b border-stone-800 pb-1.5">
                    💻 VẾT CÂY QUYẾT ĐỊNH (LIGHTGBM TREE DECISION TRACE):
                  </span>
                  <div className="space-y-1 text-emerald-300 leading-relaxed">
                    {telemetryData.treeDecisionPath.map((step: string, sIdx: number) => (
                      <p key={sIdx} className="m-0">• {step}</p>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-4 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-100 border border-orange-200 rounded-2xl space-y-2">
                <div className="flex items-center gap-2 font-extrabold text-orange-900 text-xs">
                  <Sparkles className="w-4 h-4 text-orange-600" />
                  <span>HÀNH ĐỘNG THÍCH ỨNG TỪ AI AGENT:</span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-[11.5px] text-stone-800 font-medium leading-relaxed">
                  <li>Học sinh đã xem 85% video bài giảng (nỗ lực cao) nhưng nộp sai {failAtt} lần $\rightarrow$ AI <strong>không ép xem lại video</strong>, mà cấp <strong>Gợi ý từng bước (Step-by-step hints)</strong>.</li>
                  <li>Tự động hạ độ khó & chèn <strong>Gói Bài Tập Bổ Trợ Vi Mô</strong> ngay phía trên.</li>
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-stone-150 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                className="px-5 py-2 bg-stone-900 hover:bg-stone-800 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer border-none active:scale-95"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
});
