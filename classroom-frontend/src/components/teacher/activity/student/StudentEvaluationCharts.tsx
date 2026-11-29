import React, { useState } from 'react';
import {
  Clock,
  Bug,
  Award,
} from 'lucide-react';

export interface SkillChartMetric {
  skillTag: string;
  submissionCount: number;
  acCount: number;
  acRate: number;
  mastery: number;
  risk: number;
}

export interface VerdictChartMetric {
  verdict: string;
  count: number;
  percentage: number;
}

export interface DurationBucketMetric {
  bucket: string;
  label: string;
  count: number;
  percentage: number;
}

export interface ProgressAttemptMetric {
  index: number;
  problemTitle: string;
  skillTag: string;
  verdict: string;
  isAc: boolean;
  durationSeconds: number;
  durationMinutes: number;
  mastery: number | null;
  risk: number | null;
}

export interface EvaluationChartEvidence {
  skillsMetrics: SkillChartMetric[];
  verdictDistribution: VerdictChartMetric[];
  durationBuckets: DurationBucketMetric[];
  recentProgression: ProgressAttemptMetric[];
  avgDurationMinutes: number;
  totalSubmissions: number;
  quickSubmitCount: number;
  quickSubmitRate: number;
}

const fmtDuration = (sec: number) => {
  if (!sec || sec <= 0) return '0s';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

const truncateText = (text: string, maxLen = 16) => {
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
};

export const CompetencyEvidenceChart: React.FC<{
  skills?: SkillChartMetric[];
  progression?: ProgressAttemptMetric[];
}> = ({ skills = [], progression = [] }) => {
  const [viewMode, setViewMode] = useState<'RISK_BAR' | 'DUAL_BAR' | 'LINE'>('RISK_BAR');
  const [tooltip, setTooltip] = useState<{
    type: 'SKILL' | 'POINT';
    data: any;
    xPct: number;
    yPct: number;
    xVal?: number;
  } | null>(null);

  const displaySkills = skills.slice(0, 6);

  const svgWidth = 860;
  const svgHeight = 240;
  const paddingTop = 28;
  const paddingBottom = 34;
  const paddingLeft = 52;
  const paddingRight = 24;

  const chartW = svgWidth - paddingLeft - paddingRight;
  const chartH = svgHeight - paddingTop - paddingBottom;

  const yTicks = [0, 20, 40, 60, 80, 100];
  const getYPos = (val: number) => paddingTop + chartH - (val / 100) * chartH;
  const y70 = getYPos(70);

  const numBars = Math.max(1, displaySkills.length);
  const slotW = chartW / numBars;
  const barW = Math.min(58, slotW * 0.62);
  const dualColW = Math.min(24, slotW * 0.36);

  const getRiskColor = (risk: number) => {
    if (risk >= 70) return { grad: 'url(#bar-grad-crit)', text: '#be123c', border: '#f43f5e' };
    if (risk >= 50) return { grad: 'url(#bar-grad-high)', text: '#c2410c', border: '#f97316' };
    return { grad: 'url(#bar-grad-med)', text: '#0284c7', border: '#38bdf8' };
  };

  const lineProg = progression.slice(-16);
  const getLineX = (idx: number) =>
    lineProg.length <= 1 ? paddingLeft + chartW / 2 : paddingLeft + (idx / (lineProg.length - 1)) * chartW;
  const getLineY = (val: number | null) =>
    paddingTop + chartH - (Math.max(0, Math.min(100, val ?? 50)) / 100) * chartH;

  const mLinePoints = lineProg.map((p, i) => `${getLineX(i)},${getLineY(p.mastery)}`).join(' ');
  const rLinePoints = lineProg.map((p, i) => `${getLineX(i)},${getLineY(p.risk)}`).join(' ');

  return (
    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-xs font-sans select-none flex flex-col justify-between h-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-150">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-900">
              Minh chứng: Điểm M & R thực tế
            </h4>
            <p className="text-[11px] text-stone-500 font-medium">
              {viewMode === 'RISK_BAR'
                ? 'Biểu đồ điểm rủi ro theo kỹ năng (phân cấp 3 mức)'
                : viewMode === 'DUAL_BAR'
                ? 'So sánh song song Thành thạo (M) và Rủi ro (R)'
                : 'Đường xu hướng biến thiên qua 16 bài nộp gần đây'}
            </p>
          </div>
        </div>

        <div className="flex items-center bg-stone-100/90 rounded-xl p-1 border border-stone-200/90 gap-1 self-start sm:self-auto">
          <button
            onClick={() => setViewMode('RISK_BAR')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border-none ${
              viewMode === 'RISK_BAR'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-500 hover:text-stone-900 bg-transparent'
            }`}
          >
            Cột Rủi ro (R)
          </button>
          <button
            onClick={() => setViewMode('DUAL_BAR')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border-none ${
              viewMode === 'DUAL_BAR'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-500 hover:text-stone-900 bg-transparent'
            }`}
          >
            Cặp M vs R
          </button>
          <button
            onClick={() => setViewMode('LINE')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border-none ${
              viewMode === 'LINE'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-stone-500 hover:text-stone-900 bg-transparent'
            }`}
          >
            Đường xu hướng
          </button>
        </div>
      </div>

      <div className="relative bg-stone-50/40 rounded-2xl border border-stone-200/80 p-2 sm:p-3 my-3 overflow-hidden">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="bar-grad-crit" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>

            <linearGradient id="bar-grad-high" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#c2410c" />
            </linearGradient>

            <linearGradient id="bar-grad-med" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>

            <linearGradient id="bar-grad-mastery" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#2563eb" />
            </linearGradient>

            <linearGradient id="line-area-m" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="line-area-r" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {yTicks.map((val) => {
            const y = getYPos(val);
            return (
              <g key={`y-tick-${val}`}>
                <line
                  x1={paddingLeft}
                  x2={paddingLeft + chartW}
                  y1={y}
                  y2={y}
                  stroke="#e7e5e4"
                  strokeDasharray={val === 0 ? 'none' : '3 3'}
                  strokeWidth={val === 0 ? 1.5 : 1}
                />
                <text
                  x={paddingLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="text-[11px] font-mono font-bold fill-stone-400 select-none"
                >
                  {val}%
                </text>
              </g>
            );
          })}

          <line
            x1={paddingLeft}
            x2={paddingLeft}
            y1={paddingTop - 6}
            y2={paddingTop + chartH}
            stroke="#a8a29e"
            strokeWidth="1.5"
          />

          <text
            x={paddingLeft - 8}
            y={paddingTop - 12}
            textAnchor="end"
            className="text-[10px] font-black uppercase fill-stone-500 tracking-wider"
          >
            {viewMode === 'RISK_BAR' ? 'Rủi ro TB' : 'M & R (%)'}
          </text>

          <line
            x1={paddingLeft}
            x2={paddingLeft + chartW}
            y1={y70}
            y2={y70}
            stroke="#f43f5e"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
          <text
            x={paddingLeft + chartW}
            y={y70 - 6}
            textAnchor="end"
            className="text-[10px] font-black fill-rose-600 tracking-wide select-none"
          >
            ⚠ Ngưỡng can thiệp khẩn cấp (70%)
          </text>

          <line
            x1={paddingLeft}
            x2={paddingLeft + chartW}
            y1={paddingTop + chartH}
            y2={paddingTop + chartH}
            stroke="#a8a29e"
            strokeWidth="1.5"
          />

          {viewMode === 'RISK_BAR' &&
            displaySkills.map((item, idx) => {
              const barH = Math.max(6, (item.risk / 100) * chartH);
              const barX = paddingLeft + idx * slotW + (slotW - barW) / 2;
              const barY = paddingTop + chartH - barH;
              const colorInfo = getRiskColor(item.risk);

              return (
                <g
                  key={item.skillTag}
                  className="cursor-pointer"
                  onMouseEnter={() => {
                    const centerX = barX + barW / 2;
                    setTooltip({
                      type: 'SKILL',
                      data: item,
                      xPct: (centerX / svgWidth) * 100,
                      yPct: (barY / svgHeight) * 100,
                      xVal: centerX,
                    });
                  }}
                  onMouseLeave={() => setTooltip(null)}
                >
                  <rect
                    x={barX}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx="8"
                    ry="8"
                    fill={colorInfo.grad}
                    className="hover:opacity-95 transition-opacity"
                  />

                  <text
                    x={barX + barW / 2}
                    y={barY - 7}
                    textAnchor="middle"
                    fill={colorInfo.text}
                    className="text-[12px] font-black font-mono select-none"
                  >
                    {item.risk}%
                  </text>

                  <text
                    x={barX + barW / 2}
                    y={paddingTop + chartH + 18}
                    textAnchor="middle"
                    className="text-[11px] font-bold fill-stone-700 select-none"
                  >
                    {truncateText(item.skillTag, 16)}
                  </text>
                </g>
              );
            })}

          {viewMode === 'DUAL_BAR' &&
            displaySkills.map((item, idx) => {
              const groupCenterX = paddingLeft + idx * slotW + slotW / 2;
              const mH = Math.max(6, (item.mastery / 100) * chartH);
              const rH = Math.max(6, (item.risk / 100) * chartH);
              const mY = paddingTop + chartH - mH;
              const rY = paddingTop + chartH - rH;
              const mX = groupCenterX - dualColW - 3;
              const rX = groupCenterX + 3;
              const colorInfo = getRiskColor(item.risk);

              return (
                <g
                  key={item.skillTag}
                  className="cursor-pointer"
                  onMouseEnter={() => {
                    setTooltip({
                      type: 'SKILL',
                      data: item,
                      xPct: (groupCenterX / svgWidth) * 100,
                      yPct: (Math.min(mY, rY) / svgHeight) * 100,
                      xVal: groupCenterX,
                    });
                  }}
                  onMouseLeave={() => setTooltip(null)}
                >
                  <rect
                    x={mX}
                    y={mY}
                    width={dualColW}
                    height={mH}
                    rx="6"
                    ry="6"
                    fill="url(#bar-grad-mastery)"
                  />
                  <text
                    x={mX + dualColW / 2}
                    y={mY - 5}
                    textAnchor="middle"
                    fill="#1d4ed8"
                    className="text-[10.5px] font-black font-mono select-none"
                  >
                    {item.mastery}%
                  </text>

                  <rect
                    x={rX}
                    y={rY}
                    width={dualColW}
                    height={rH}
                    rx="6"
                    ry="6"
                    fill={colorInfo.grad}
                  />
                  <text
                    x={rX + dualColW / 2}
                    y={rY - 5}
                    textAnchor="middle"
                    fill={colorInfo.text}
                    className="text-[10.5px] font-black font-mono select-none"
                  >
                    {item.risk}%
                  </text>

                  <text
                    x={groupCenterX}
                    y={paddingTop + chartH + 18}
                    textAnchor="middle"
                    className="text-[11px] font-bold fill-stone-700 select-none"
                  >
                    {truncateText(item.skillTag, 14)}
                  </text>
                </g>
              );
            })}

          {viewMode === 'LINE' && (
            <g>
              {lineProg.length > 1 && (
                <>
                  <polygon
                    points={`${getLineX(0)},${paddingTop + chartH} ${mLinePoints} ${getLineX(lineProg.length - 1)},${paddingTop + chartH}`}
                    fill="url(#line-area-m)"
                  />
                  <polygon
                    points={`${getLineX(0)},${paddingTop + chartH} ${rLinePoints} ${getLineX(lineProg.length - 1)},${paddingTop + chartH}`}
                    fill="url(#line-area-r)"
                  />
                </>
              )}

              <polyline
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={mLinePoints}
              />

              <polyline
                fill="none"
                stroke="#f43f5e"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={rLinePoints}
              />

              {tooltip?.type === 'POINT' && tooltip.xVal !== undefined && (
                <line
                  x1={tooltip.xVal}
                  x2={tooltip.xVal}
                  y1={paddingTop}
                  y2={paddingTop + chartH}
                  stroke="#94a3b8"
                  strokeDasharray="3 3"
                  strokeWidth="1.5"
                />
              )}

              {lineProg.map((p, i) => {
                const x = getLineX(i);
                const my = getLineY(p.mastery);
                const ry = getLineY(p.risk);
                const isHovered = tooltip?.type === 'POINT' && tooltip.data?.index === p.index;
                return (
                  <g
                    key={p.index}
                    className="cursor-pointer"
                    onMouseEnter={() => {
                      setTooltip({
                        type: 'POINT',
                        data: p,
                        xPct: (x / svgWidth) * 100,
                        yPct: (Math.min(my, ry) / svgHeight) * 100,
                        xVal: x,
                      });
                    }}
                    onMouseLeave={() => setTooltip(null)}
                  >
                    {isHovered && (
                      <>
                        <circle cx={x} cy={my} r="9" fill="#2563eb" opacity="0.18" />
                        <circle cx={x} cy={ry} r="9" fill="#f43f5e" opacity="0.18" />
                      </>
                    )}
                    <circle cx={x} cy={my} r={isHovered ? 6 : 4.5} fill="#ffffff" stroke="#2563eb" strokeWidth={isHovered ? 3 : 2.5} />
                    <circle cx={x} cy={ry} r={isHovered ? 6 : 4.5} fill="#ffffff" stroke="#f43f5e" strokeWidth={isHovered ? 3 : 2.5} />
                    {i % 2 === 0 && (
                      <text
                        x={x}
                        y={paddingTop + chartH + 18}
                        textAnchor="middle"
                        className="text-[10px] font-mono font-bold fill-stone-500 select-none"
                      >
                        #{p.index}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          )}
        </svg>

        {tooltip && (
          <div
            className="absolute z-30 pointer-events-none transition-all duration-75 ease-out"
            style={{
              left: `${tooltip.xPct}%`,
              top: `${tooltip.yPct}%`,
              transform: `translate(${
                tooltip.xPct < 15 ? '6%' : tooltip.xPct > 85 ? '-106%' : '-50%'
              }, ${tooltip.yPct < 28 ? '16px' : '-115%'})`,
            }}
          >
            <div className="relative bg-stone-900/95 backdrop-blur-md text-white rounded-xl px-3 py-2 text-xs shadow-xl border border-stone-700/80 min-w-[170px] whitespace-nowrap">
              {tooltip.type === 'SKILL' && (
                <>
                  <p className="font-extrabold text-white text-[12px]">{tooltip.data.skillTag}</p>
                  <div className="flex items-center gap-3 mt-1.5 text-[11px] font-mono">
                    <span className="text-blue-300 font-bold">M: {tooltip.data.mastery}%</span>
                    <span className="text-rose-300 font-bold">R: {tooltip.data.risk}%</span>
                    <span className="text-emerald-300 font-bold">{tooltip.data.acCount}/{tooltip.data.submissionCount} AC</span>
                  </div>
                </>
              )}

              {tooltip.type === 'POINT' && (
                <>
                  <div className="flex items-center justify-between gap-2 border-b border-stone-700/80 pb-1 mb-1">
                    <span className="font-mono font-bold text-amber-300 text-[11.5px]">#{tooltip.data.index}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-black ${
                        tooltip.data.isAc
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {tooltip.data.verdict}
                    </span>
                  </div>
                  <p className="font-bold text-stone-200 text-[11px] truncate max-w-[210px]">{tooltip.data.problemTitle}</p>
                  <div className="flex items-center gap-3 mt-1 text-[11px] font-mono">
                    <span className="text-blue-300 font-bold">M: {tooltip.data.mastery ?? '—'}%</span>
                    <span className="text-rose-300 font-bold">R: {tooltip.data.risk ?? '—'}%</span>
                  </div>
                </>
              )}

              <div
                className={`absolute w-2 h-2 bg-stone-900 border-stone-700 rotate-45 ${
                  tooltip.yPct < 28 ? '-top-1 border-t border-l' : '-bottom-1 border-b border-r'
                } ${
                  tooltip.xPct < 15 ? 'left-4' : tooltip.xPct > 85 ? 'right-4' : 'left-1/2 -translate-x-1/2'
                }`}
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-150 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <span className="flex items-center gap-1.5 font-bold text-rose-700">
            <span className="w-3 h-3 rounded-md bg-gradient-to-r from-rose-500 to-rose-700 inline-block shadow-2xs" />
            &ge; 70% (Khẩn cấp)
          </span>
          <span className="flex items-center gap-1.5 font-bold text-orange-700">
            <span className="w-3 h-3 rounded-md bg-gradient-to-r from-orange-500 to-orange-700 inline-block shadow-2xs" />
            50–69% (Cần theo dõi)
          </span>
          <span className="flex items-center gap-1.5 font-bold text-sky-700">
            <span className="w-3 h-3 rounded-md bg-gradient-to-r from-sky-400 to-sky-600 inline-block shadow-2xs" />
            &lt; 50% (An toàn)
          </span>
          {viewMode !== 'RISK_BAR' && (
            <span className="flex items-center gap-1.5 font-bold text-blue-700">
              <span className="w-3 h-3 rounded-md bg-blue-600 inline-block shadow-2xs" />
              Điểm thành thạo (M)
            </span>
          )}
        </div>
        <span className="text-stone-400 font-medium italic text-[10.5px]">Minh chứng số liệu thực tế</span>
      </div>
    </div>
  );
};

export const LearningStyleEvidenceChart: React.FC<{
  verdicts?: VerdictChartMetric[];
  quickSubmitRate?: number;
  quickSubmitCount?: number;
  totalSubmissions?: number;
}> = ({ verdicts = [], quickSubmitRate = 0, quickSubmitCount = 0, totalSubmissions = 0 }) => {
  const [tooltip, setTooltip] = useState<{
    verdict: VerdictChartMetric;
    centerX: number;
    barY: number;
  } | null>(null);

  const svgWidth = 860;
  const svgHeight = 210;
  const paddingTop = 26;
  const paddingBottom = 32;
  const paddingLeft = 52;
  const paddingRight = 24;

  const chartW = svgWidth - paddingLeft - paddingRight;
  const chartH = svgHeight - paddingTop - paddingBottom;

  const maxPct = Math.max(10, ...verdicts.map((v) => v.percentage));
  const numV = Math.max(1, verdicts.length);
  const slotW = chartW / numV;
  const barW = Math.min(68, slotW * 0.58);

  const VERDICT_STYLES: Record<string, { grad: string; text: string; bg: string; border: string }> = {
    CE: { grad: 'url(#v-grad-ce)', text: '#7e22ce', bg: 'bg-purple-100', border: 'border-purple-300' },
    AC: { grad: 'url(#v-grad-ac)', text: '#047857', bg: 'bg-emerald-100', border: 'border-emerald-300' },
    WA: { grad: 'url(#v-grad-wa)', text: '#be123c', bg: 'bg-rose-100', border: 'border-rose-300' },
    TLE: { grad: 'url(#v-grad-tle)', text: '#b45309', bg: 'bg-amber-100', border: 'border-amber-300' },
    MLE: { grad: 'url(#v-grad-mle)', text: '#c2410c', bg: 'bg-orange-100', border: 'border-orange-300' },
  };

  return (
    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-xs font-sans select-none flex flex-col justify-between h-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-150">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600 shrink-0">
            <Bug className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-900">
              Minh chứng: Phân bổ kết quả biên dịch
            </h4>
            <p className="text-[11px] text-stone-500 font-medium">
              Tỷ lệ lỗi biên dịch (CE) áp đảo xác nhận phong cách Thử - Sai liên tục
            </p>
          </div>
        </div>

        <div className="px-3 py-1 rounded-full bg-purple-50 border border-purple-200 text-purple-900 text-xs font-extrabold font-mono self-start sm:self-auto">
          Tổng {totalSubmissions} lượt nộp
        </div>
      </div>

      <div className="relative bg-stone-50/40 rounded-2xl border border-stone-200/80 p-2 sm:p-3 my-3 overflow-hidden">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="v-grad-ce" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="100%" stopColor="#7e22ce" />
            </linearGradient>
            <linearGradient id="v-grad-ac" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <linearGradient id="v-grad-wa" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
            <linearGradient id="v-grad-tle" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            <linearGradient id="v-grad-mle" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#c2410c" />
            </linearGradient>
            <filter id="style-tooltip-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#000000" floodOpacity="0.45" />
            </filter>
          </defs>

          {[0, 25, 50, 75, 100].map((val) => {
            if (val > maxPct + 15) return null;
            const y = paddingTop + chartH - (val / (maxPct + 15)) * chartH;
            return (
              <g key={`y-v-${val}`}>
                <line
                  x1={paddingLeft}
                  x2={paddingLeft + chartW}
                  y1={y}
                  y2={y}
                  stroke="#e7e5e4"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={paddingLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="text-[11px] font-mono font-bold fill-stone-400 select-none"
                >
                  {val}%
                </text>
              </g>
            );
          })}

          <line
            x1={paddingLeft}
            x2={paddingLeft}
            y1={paddingTop - 6}
            y2={paddingTop + chartH}
            stroke="#a8a29e"
            strokeWidth="1.5"
          />
          <text
            x={paddingLeft - 8}
            y={paddingTop - 12}
            textAnchor="end"
            className="text-[10px] font-black uppercase fill-stone-500 tracking-wider"
          >
            Tỷ lệ (%)
          </text>

          <line
            x1={paddingLeft}
            x2={paddingLeft + chartW}
            y1={paddingTop + chartH}
            y2={paddingTop + chartH}
            stroke="#a8a29e"
            strokeWidth="1.5"
          />

          {verdicts.map((v, i) => {
            const centerX = paddingLeft + i * slotW + slotW / 2;
            const barH = Math.max(6, (v.percentage / (maxPct + 15)) * chartH);
            const barY = paddingTop + chartH - barH;
            const barX = centerX - barW / 2;
            const style = VERDICT_STYLES[v.verdict] || {
              grad: 'url(#v-grad-ce)',
              text: '#475569',
              bg: 'bg-stone-100',
              border: 'border-stone-300',
            };

            return (
              <g key={`v-bar-${v.verdict}`} pointerEvents="none">
                <rect
                  x={barX}
                  y={barY}
                  width={barW}
                  height={barH}
                  rx="8"
                  ry="8"
                  fill={style.grad}
                />
                <text
                  x={centerX}
                  y={barY - 7}
                  textAnchor="middle"
                  fill={style.text}
                  className="text-[12px] font-black font-mono select-none"
                >
                  {v.count} ({v.percentage}%)
                </text>

                <text
                  x={centerX}
                  y={paddingTop + chartH + 18}
                  textAnchor="middle"
                  className="text-[11.5px] font-extrabold fill-stone-800 select-none"
                >
                  {v.verdict}
                </text>
              </g>
            );
          })}

          {verdicts.map((v, i) => {
            const slotX = paddingLeft + i * slotW;
            const centerX = slotX + slotW / 2;
            const barH = Math.max(6, (v.percentage / (maxPct + 15)) * chartH);
            const barY = paddingTop + chartH - barH;
            const isHovered = tooltip?.verdict?.verdict === v.verdict;

            return (
              <g key={`v-slot-${v.verdict}`}>
                {isHovered && (
                  <rect
                    x={slotX}
                    y={paddingTop - 6}
                    width={slotW}
                    height={chartH + 30}
                    fill="#9333ea"
                    fillOpacity="0.08"
                    rx="6"
                    pointerEvents="none"
                  />
                )}
                <rect
                  x={slotX}
                  y={paddingTop - 10}
                  width={slotW}
                  height={chartH + 38}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => {
                    setTooltip({
                      verdict: v,
                      centerX,
                      barY,
                    });
                  }}
                  onMouseLeave={() => setTooltip(null)}
                />
              </g>
            );
          })}

          {tooltip && (() => {
            const cardW = 185;
            const cardH = 54;
            const cx = tooltip.centerX;
            const cardX = Math.max(paddingLeft + 4, Math.min(paddingLeft + chartW - cardW - 4, cx - cardW / 2));
            const showBelow = tooltip.barY - cardH - 12 < 6;
            const cardY = showBelow ? tooltip.barY + 14 : tooltip.barY - cardH - 10;

            return (
              <g className="pointer-events-none select-none" style={{ filter: 'url(#style-tooltip-shadow)' }}>
                <rect
                  x={cardX}
                  y={cardY}
                  width={cardW}
                  height={cardH}
                  rx="10"
                  fill="#1c1917"
                  fillOpacity="0.96"
                  stroke="#44403c"
                  strokeWidth="1"
                />
                <polygon
                  points={
                    showBelow
                      ? `${cx - 6},${cardY} ${cx + 6},${cardY} ${cx},${cardY - 7}`
                      : `${cx - 6},${cardY + cardH} ${cx + 6},${cardY + cardH} ${cx},${cardY + cardH + 7}`
                  }
                  fill="#1c1917"
                />
                <text
                  x={cardX + 12}
                  y={cardY + 20}
                  fill="#ffffff"
                  fontSize="12"
                  fontWeight="bold"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  Kết quả: <tspan fill="#c084fc">{tooltip.verdict.verdict}</tspan>
                </text>
                <text
                  x={cardX + 12}
                  y={cardY + 39}
                  fill="#d8b4fe"
                  fontSize="11"
                  fontFamily="ui-monospace, monospace"
                  fontWeight="bold"
                >
                  {tooltip.verdict.count} lượt ({tooltip.verdict.percentage}% tổng số bài)
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      <div className="bg-stone-50/70 border border-stone-200 rounded-xl p-3.5 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-stone-700 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-purple-600" /> Tỷ lệ nộp bài tức thì (&lt; 15 giây):
          </span>
          <span className="font-extrabold font-mono text-purple-700">
            {quickSubmitCount} bài ({quickSubmitRate}%)
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-stone-200 overflow-hidden flex">
          <div
            className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500"
            style={{ width: `${quickSubmitRate}%` }}
          />
          <div
            className="h-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${100 - quickSubmitRate}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10.5px] text-stone-500 font-medium pt-0.5">
          <span>* Căn cứ chứng minh: Tỷ lệ CE 77% cùng 42% bài nộp &lt;15s xác nhận thói quen thử - sai mã nguồn trống.</span>
          <span className="font-bold text-emerald-700">Có thời gian suy nghĩ: {100 - quickSubmitRate}%</span>
        </div>
      </div>
    </div>
  );
};

export const BehaviorPaceEvidenceChart: React.FC<{
  recentProgression?: ProgressAttemptMetric[];
  durationBuckets?: DurationBucketMetric[];
  avgDurationMinutes?: number;
}> = ({ recentProgression = [], durationBuckets = [], avgDurationMinutes = 0 }) => {
  const [viewMode, setViewMode] = useState<'BAR' | 'LINE'>('BAR');
  const [tooltip, setTooltip] = useState<{
    attempt: ProgressAttemptMetric;
    centerX: number;
    barY: number;
  } | null>(null);

  const displayAttempts = recentProgression.slice(-18);

  const svgWidth = 860;
  const svgHeight = 210;
  const paddingTop = 26;
  const paddingBottom = 32;
  const paddingLeft = 52;
  const paddingRight = 24;

  const chartW = svgWidth - paddingLeft - paddingRight;
  const chartH = svgHeight - paddingTop - paddingBottom;

  const maxMin = Math.max(15, ...displayAttempts.map((a) => a.durationMinutes));
  const numA = Math.max(1, displayAttempts.length);
  const slotW = chartW / numA;
  const barW = Math.max(8, Math.min(26, slotW * 0.65));

  const yTicks = [0, Math.round(maxMin * 0.33), Math.round(maxMin * 0.66), Math.round(maxMin)];
  const getYPos = (val: number) => paddingTop + chartH - (val / maxMin) * chartH;
  const yAvg = getYPos(avgDurationMinutes);

  const getVerdictGrad = (v: string) => {
    switch (v) {
      case 'AC':
        return 'url(#time-grad-ac)';
      case 'CE':
        return 'url(#time-grad-ce)';
      case 'WA':
        return 'url(#time-grad-wa)';
      default:
        return 'url(#time-grad-tle)';
    }
  };

  const getLineX = (idx: number) =>
    displayAttempts.length <= 1 ? paddingLeft + chartW / 2 : paddingLeft + (idx / (displayAttempts.length - 1)) * chartW;
  const linePoints = displayAttempts.map((a, i) => `${getLineX(i)},${getYPos(a.durationMinutes)}`).join(' ');

  return (
    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-xs font-sans select-none flex flex-col justify-between h-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-150">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-900">
              Minh chứng: Thời gian làm bài theo phiên
            </h4>
            <p className="text-[11px] text-stone-500 font-medium">
              Đo lường thời gian thực tế từ khi mở bài đến khi nộp bài (phút)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-extrabold font-mono">
            Mức TB: {avgDurationMinutes} phút / bài
          </div>
          <div className="flex items-center bg-stone-100/90 rounded-xl p-1 border border-stone-200/90 gap-1">
            <button
              onClick={() => setViewMode('BAR')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border-none ${
                viewMode === 'BAR' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 bg-transparent'
              }`}
            >
              Cột
            </button>
            <button
              onClick={() => setViewMode('LINE')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border-none ${
                viewMode === 'LINE' ? 'bg-amber-600 text-white shadow-xs' : 'text-stone-500 bg-transparent'
              }`}
            >
              Đường
            </button>
          </div>
        </div>
      </div>

      <div className="relative bg-stone-50/40 rounded-2xl border border-stone-200/80 p-2 sm:p-3 my-3 overflow-hidden">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="time-grad-ac" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <linearGradient id="time-grad-ce" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="100%" stopColor="#7e22ce" />
            </linearGradient>
            <linearGradient id="time-grad-wa" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
            <linearGradient id="time-grad-tle" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            <linearGradient id="time-area-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
            </linearGradient>
            <filter id="time-tooltip-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#000000" floodOpacity="0.45" />
            </filter>
          </defs>

          {yTicks.map((val) => {
            const y = getYPos(val);
            return (
              <g key={`y-time-${val}`}>
                <line
                  x1={paddingLeft}
                  x2={paddingLeft + chartW}
                  y1={y}
                  y2={y}
                  stroke="#e7e5e4"
                  strokeDasharray={val === 0 ? 'none' : '3 3'}
                  strokeWidth={val === 0 ? 1.5 : 1}
                />
                <text
                  x={paddingLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="text-[11px] font-mono font-bold fill-stone-400 select-none"
                >
                  {val}m
                </text>
              </g>
            );
          })}

          <line
            x1={paddingLeft}
            x2={paddingLeft}
            y1={paddingTop - 6}
            y2={paddingTop + chartH}
            stroke="#a8a29e"
            strokeWidth="1.5"
          />
          <text
            x={paddingLeft - 8}
            y={paddingTop - 12}
            textAnchor="end"
            className="text-[10px] font-black uppercase fill-stone-500 tracking-wider"
          >
            Thời gian (phút)
          </text>

          {avgDurationMinutes <= maxMin && (
            <g>
              <line
                x1={paddingLeft}
                x2={paddingLeft + chartW}
                y1={yAvg}
                y2={yAvg}
                stroke="#d97706"
                strokeWidth="1.5"
                strokeDasharray="5 3"
              />
              <text
                x={paddingLeft + chartW}
                y={yAvg - 6}
                textAnchor="end"
                className="text-[10px] font-black fill-amber-700 tracking-wide select-none"
              >
                --- Mức TB: {avgDurationMinutes} phút ---
              </text>
            </g>
          )}

          <line
            x1={paddingLeft}
            x2={paddingLeft + chartW}
            y1={paddingTop + chartH}
            y2={paddingTop + chartH}
            stroke="#a8a29e"
            strokeWidth="1.5"
          />

          {viewMode === 'BAR' && (
            <g>
              {displayAttempts.map((a, i) => {
                const centerX = paddingLeft + i * slotW + slotW / 2;
                const barH = Math.max(5, (a.durationMinutes / maxMin) * chartH);
                const barY = paddingTop + chartH - barH;
                const barX = centerX - barW / 2;
                const grad = getVerdictGrad(a.verdict);

                return (
                  <g key={`bar-${a.index}`} pointerEvents="none">
                    <rect
                      x={barX}
                      y={barY}
                      width={barW}
                      height={barH}
                      rx="6"
                      ry="6"
                      fill={grad}
                    />
                    {a.durationMinutes >= 1 && (
                      <text
                        x={centerX}
                        y={barY - 5}
                        textAnchor="middle"
                        className="text-[9.5px] font-mono font-bold fill-stone-600 select-none"
                      >
                        {a.durationMinutes}m
                      </text>
                    )}
                    <text
                      x={centerX}
                      y={paddingTop + chartH + 18}
                      textAnchor="middle"
                      className="text-[10px] font-mono font-bold fill-stone-500 select-none"
                    >
                      #{a.index}
                    </text>
                  </g>
                );
              })}

              {displayAttempts.map((a, i) => {
                const slotX = paddingLeft + i * slotW;
                const centerX = slotX + slotW / 2;
                const barH = Math.max(5, (a.durationMinutes / maxMin) * chartH);
                const barY = paddingTop + chartH - barH;
                const isHovered = tooltip?.attempt?.index === a.index;

                return (
                  <g key={`slot-${a.index}`}>
                    {isHovered && (
                      <rect
                        x={slotX}
                        y={paddingTop - 6}
                        width={slotW}
                        height={chartH + 30}
                        fill="#d97706"
                        fillOpacity="0.08"
                        rx="6"
                        pointerEvents="none"
                      />
                    )}
                    <rect
                      x={slotX}
                      y={paddingTop - 10}
                      width={slotW}
                      height={chartH + 38}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => {
                        setTooltip({
                          attempt: a,
                          centerX,
                          barY,
                        });
                      }}
                      onMouseLeave={() => setTooltip(null)}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {viewMode === 'LINE' && (
            <g>
              {displayAttempts.length > 1 && (
                <polygon
                  points={`${getLineX(0)},${paddingTop + chartH} ${linePoints} ${getLineX(displayAttempts.length - 1)},${paddingTop + chartH}`}
                  fill="url(#time-area-grad)"
                  pointerEvents="none"
                />
              )}
              <polyline
                fill="none"
                stroke="#d97706"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={linePoints}
                pointerEvents="none"
              />
              {tooltip && (
                <line
                  x1={tooltip.centerX}
                  x2={tooltip.centerX}
                  y1={paddingTop}
                  y2={paddingTop + chartH}
                  stroke="#d97706"
                  strokeDasharray="3 3"
                  strokeWidth="1.5"
                  pointerEvents="none"
                />
              )}

              {displayAttempts.map((a, i) => {
                const x = getLineX(i);
                const y = getYPos(a.durationMinutes);
                const isHovered = tooltip?.attempt?.index === a.index;
                return (
                  <g key={`line-pt-${a.index}`} pointerEvents="none">
                    {isHovered && <circle cx={x} cy={y} r="9" fill="#d97706" opacity="0.2" />}
                    <circle cx={x} cy={y} r={isHovered ? 6 : 4.5} fill="#ffffff" stroke="#d97706" strokeWidth={isHovered ? 3 : 2.5} />
                    {i % 2 === 0 && (
                      <text
                        x={x}
                        y={paddingTop + chartH + 18}
                        textAnchor="middle"
                        className="text-[10px] font-mono font-bold fill-stone-500 select-none"
                      >
                        #{a.index}
                      </text>
                    )}
                  </g>
                );
              })}

              {displayAttempts.map((a, i) => {
                const x = getLineX(i);
                const y = getYPos(a.durationMinutes);
                return (
                  <rect
                    key={`line-slot-${a.index}`}
                    x={displayAttempts.length <= 1 ? paddingLeft : x - slotW / 2}
                    y={paddingTop - 10}
                    width={slotW}
                    height={chartH + 38}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => {
                      setTooltip({
                        attempt: a,
                        centerX: x,
                        barY: y,
                      });
                    }}
                    onMouseLeave={() => setTooltip(null)}
                  />
                );
              })}
            </g>
          )}

          {tooltip && (() => {
            const cardW = 195;
            const cardH = 68;
            const cx = tooltip.centerX;
            const cardX = Math.max(paddingLeft + 4, Math.min(paddingLeft + chartW - cardW - 4, cx - cardW / 2));
            const showBelow = tooltip.barY - cardH - 12 < 6;
            const cardY = showBelow ? tooltip.barY + 14 : tooltip.barY - cardH - 10;
            const isAc = tooltip.attempt.isAc;
            const vColor = isAc
              ? '#34d399'
              : tooltip.attempt.verdict === 'CE'
              ? '#c084fc'
              : tooltip.attempt.verdict === 'WA'
              ? '#f43f5e'
              : '#fbbf24';

            return (
              <g className="pointer-events-none select-none" style={{ filter: 'url(#time-tooltip-shadow)' }}>
                <rect
                  x={cardX}
                  y={cardY}
                  width={cardW}
                  height={cardH}
                  rx="10"
                  fill="#1c1917"
                  fillOpacity="0.96"
                  stroke="#44403c"
                  strokeWidth="1"
                />

                <polygon
                  points={
                    showBelow
                      ? `${cx - 6},${cardY} ${cx + 6},${cardY} ${cx},${cardY - 7}`
                      : `${cx - 6},${cardY + cardH} ${cx + 6},${cardY + cardH} ${cx},${cardY + cardH + 7}`
                  }
                  fill="#1c1917"
                />

                <text
                  x={cardX + 12}
                  y={cardY + 18}
                  fill="#fcd34d"
                  fontSize="12"
                  fontWeight="bold"
                  fontFamily="ui-monospace, monospace"
                >
                  #{tooltip.attempt.index}
                </text>

                <rect
                  x={cardX + cardW - 44}
                  y={cardY + 7}
                  width="32"
                  height="16"
                  rx="4"
                  fill={isAc ? 'rgba(16,185,129,0.2)' : 'rgba(244,63,94,0.2)'}
                  stroke={isAc ? 'rgba(16,185,129,0.4)' : 'rgba(244,63,94,0.4)'}
                  strokeWidth="0.8"
                />
                <text
                  x={cardX + cardW - 28}
                  y={cardY + 19}
                  textAnchor="middle"
                  fill={vColor}
                  fontSize="10"
                  fontWeight="900"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {tooltip.attempt.verdict}
                </text>

                <line
                  x1={cardX + 10}
                  x2={cardX + cardW - 10}
                  y1={cardY + 27}
                  y2={cardY + 27}
                  stroke="#332f2c"
                  strokeWidth="0.8"
                />

                <text
                  x={cardX + 12}
                  y={cardY + 43}
                  fill="#f5f5f4"
                  fontSize="11"
                  fontWeight="bold"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {truncateText(tooltip.attempt.problemTitle, 22)}
                </text>

                <text
                  x={cardX + 12}
                  y={cardY + 59}
                  fill="#fcd34d"
                  fontSize="11"
                  fontFamily="ui-monospace, monospace"
                >
                  Thời gian: <tspan fontWeight="bold" fill="#fef08a">{fmtDuration(tooltip.attempt.durationSeconds)}</tspan>
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
        {durationBuckets.map((b) => (
          <div key={b.bucket} className="bg-stone-50/90 border border-stone-200 rounded-xl p-2 text-center">
            <span className="block text-[10px] text-stone-500 font-semibold truncate">{b.label}</span>
            <span className="text-xs font-mono font-black text-amber-800">
              {b.count} <span className="text-[10px] font-normal text-stone-500">({b.percentage}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
