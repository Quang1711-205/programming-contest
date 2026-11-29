import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  ArrowRight,
  ShieldAlert,
  Award,
  CheckCircle2,
  AlertTriangle,
  Gauge,
} from 'lucide-react';
import type { LivingMemoryDto } from '../types/agentWorkspace.types';

interface SkillMasteryCardProps {
  data: LivingMemoryDto['skillMastery'];
}

export const SkillMasteryCard: React.FC<SkillMasteryCardProps> = ({ data }) => {
  const masteryBefore = Math.round((data.masteryBefore ?? 50) * 10) / 10;
  const masteryAfter = Math.round((data.masteryAfter ?? 50) * 10) / 10;
  const riskBefore = Math.round((data.riskBefore ?? 45) * 10) / 10;
  const riskAfter = Math.round((data.riskAfter ?? 45) * 10) / 10;
  const deltaM = Math.round((data.deltaMastery ?? masteryAfter - masteryBefore) * 10) / 10;
  const deltaR = Math.round((data.deltaRisk ?? riskAfter - riskBefore) * 10) / 10;

  const masteryTier =
    masteryAfter >= 70
      ? {
          label: 'Đã làm chủ kỹ năng',
          badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
          barClass: 'bg-gradient-to-r from-emerald-500 to-teal-500',
        }
      : masteryAfter >= 40
        ? {
            label: 'Đang phát triển',
            badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
            barClass: 'bg-gradient-to-r from-indigo-500 to-blue-500',
          }
        : {
            label: 'Đang xây nền tảng',
            badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
            barClass: 'bg-gradient-to-r from-amber-500 to-orange-500',
          };

  const riskTier =
    riskAfter >= 65
      ? {
          barClass: 'bg-gradient-to-r from-amber-500 to-rose-600',
        }
      : riskAfter >= 35
        ? {
            barClass: 'bg-gradient-to-r from-amber-400 to-orange-500',
          }
        : {
            barClass: 'bg-gradient-to-r from-emerald-400 to-teal-500',
          };

  const parseEventPerf = (raw?: string) => {
    if (!raw) return { verdict: 'Đã ghi nhận', detail: '' };
    const match = raw.match(/^([A-Z_]+)\s*\((.+)\)$/);
    if (match) {
      const v = match[1]
        .replace('TIME_LIMIT_EXCEEDED', 'Quá thời gian (TLE)')
        .replace('COMPILATION_ERROR', 'Lỗi biên dịch (CE)')
        .replace('WRONG_ANSWER', 'Sai kết quả (WA)')
        .replace('RUNTIME_ERROR', 'Lỗi thực thi (RE)')
        .replace('ACCEPTED', 'Đúng hoàn toàn (AC)');
      return { verdict: v, detail: match[2] };
    }
    return { verdict: raw, detail: '' };
  };

  const perf = parseEventPerf(data.eventPerformanceLabel);

  return (
    <div className="bg-white rounded-2xl border border-stone-200/90 p-4 shadow-2xs flex flex-col justify-between space-y-3.5">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                  Trụ cột 1 · Năng lực kiểm chứng
                </span>
              </div>
              <h4 className="text-xs sm:text-sm font-black text-stone-900 m-0 truncate" title={data.skillTag}>
                {data.skillTag}
              </h4>
            </div>
          </div>
          <span
            className={`text-[10px] font-black px-2 py-0.5 rounded-full border shrink-0 ${masteryTier.badgeClass}`}
          >
            {masteryTier.label}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-stone-50/90 border border-stone-200/80 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-[11px] font-black uppercase tracking-wide text-stone-700">
                Độ thành thạo (M)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono text-stone-500 font-semibold">
                {masteryBefore}%
              </span>
              <ArrowRight className="w-3 h-3 text-stone-400" />
              <span className="text-sm font-mono font-black text-indigo-950">
                {masteryAfter}%
              </span>
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md font-mono text-[10.5px] font-black border ${
                  deltaM > 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : deltaM < 0
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-stone-100 border-stone-200 text-stone-600'
                }`}
              >
                {deltaM > 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : deltaM < 0 ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <Minus className="w-3 h-3" />
                )}
                {deltaM > 0 ? `+${deltaM}%` : `${deltaM}%`}
              </span>
            </div>
          </div>

          <div className="relative w-full h-2.5 bg-stone-200/90 rounded-full overflow-hidden">
            <div
              className="absolute top-0 bottom-0 left-[40%] w-px bg-white/80 z-10"
              title="Ngưỡng Đang phát triển (40%)"
            />
            <div
              className="absolute top-0 bottom-0 left-[70%] w-px bg-white/80 z-10"
              title="Ngưỡng Làm chủ kỹ năng (70%)"
            />
            <div
              className={`h-full rounded-full transition-all duration-500 ${masteryTier.barClass}`}
              style={{ width: `${Math.min(100, Math.max(4, masteryAfter))}%` }}
            />
          </div>

          <div className="flex justify-between text-[9.5px] font-bold text-stone-400">
            <span>0% · Xây nền tảng</span>
            <span>40% · Phát triển</span>
            <span>70%+ · Làm chủ</span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-stone-50/90 border border-stone-200/80 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              <span className="text-[11px] font-black uppercase tracking-wide text-stone-700">
                Nguy cơ lặp lỗi (R)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono text-stone-500 font-semibold">
                {riskBefore}%
              </span>
              <ArrowRight className="w-3 h-3 text-stone-400" />
              <span className="text-sm font-mono font-black text-stone-900">
                {riskAfter}%
              </span>
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md font-mono text-[10.5px] font-black border ${
                  deltaR < 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : deltaR > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-stone-100 border-stone-200 text-stone-600'
                }`}
              >
                {deltaR > 0 ? `+${deltaR}%` : `${deltaR}%`}
              </span>
            </div>
          </div>

          <div className="relative w-full h-2.5 bg-stone-200/90 rounded-full overflow-hidden">
            <div className="absolute top-0 bottom-0 left-[35%] w-px bg-white/80 z-10" />
            <div className="absolute top-0 bottom-0 left-[65%] w-px bg-white/80 z-10" />
            <div
              className={`h-full rounded-full transition-all duration-500 ${riskTier.barClass}`}
              style={{ width: `${Math.min(100, Math.max(4, riskAfter))}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[9.5px] font-bold text-stone-400">
            <span>Ổn định (&lt;35%)</span>
            <span>Lưu ý (35–65%)</span>
            <span className="text-rose-600">Dễ lặp lỗi (&ge;65%)</span>
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {perf.verdict.includes('AC') ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span className="text-[11px] font-bold text-stone-600 truncate">
            Bằng chứng mới nhất:
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="px-2 py-0.5 rounded-lg bg-stone-100 border border-stone-200 text-[11px] font-extrabold text-stone-900">
            {perf.verdict}
          </span>
          {perf.detail && (
            <span className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 font-mono text-[10.5px] font-bold text-indigo-900">
              {perf.detail}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
