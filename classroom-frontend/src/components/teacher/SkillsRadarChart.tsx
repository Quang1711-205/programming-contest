import React, { useState, useId } from 'react';
import { Target, TrendingUp, TrendingDown, ChevronDown } from 'lucide-react';

export interface SkillRadarItem {
  skillTag: string;
  latestMastery: number;
  latestRisk: number;
  level?: number;
  trend?: string;
}

export interface SkillsRadarChartProps {
  skills: SkillRadarItem[];
  title?: string;
  subtitle?: string;
  initialMode?: 'both' | 'mastery' | 'risk';
  className?: string;
}

export const SkillsRadarChart: React.FC<SkillsRadarChartProps> = ({
  skills,
  title = 'Biểu Đồ Radar Năng Lực & Rủi Ro Theo Kỹ Năng',
  subtitle = 'So sánh tương quan giữa Điểm thành thạo DKT Mastery và Mức độ rủi ro bỏ học LightGBM trên từng kỹ năng',
  initialMode = 'both',
  className = '',
}) => {
  const [activeMode, setActiveMode] = useState<'both' | 'mastery' | 'risk'>(initialMode);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const chartId = useId();

  const validSkills: SkillRadarItem[] = skills.length >= 3 ? skills : skills.length > 0 ? [
    ...skills,
    ...Array.from({ length: 3 - skills.length }, (_, i) => ({
      skillTag: `Kỹ năng dự phòng ${i + 1}`,
      latestMastery: 50,
      latestRisk: 20,
    })),
  ] : [];

  const n = validSkills.length;
  if (n === 0) {
    return (
      <div
        className="p-8 text-center text-slate-400 bg-white border border-slate-200 rounded-2xl text-xs"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        Chưa có đủ dữ liệu kỹ năng để hiển thị biểu đồ Radar.
      </div>
    );
  }

  const size = 460;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 120;
  const levels = [20, 40, 60, 80, 100];

  const getPoint = (index: number, val: number) => {
    const angle = (2 * Math.PI * index) / n - Math.PI / 2;
    const clampedVal = Math.max(0, Math.min(100, val));
    const r = (clampedVal / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const getPolygonPoints = (getValue: (item: SkillRadarItem) => number) => {
    return validSkills
      .map((item, i) => {
        const pt = getPoint(i, getValue(item));
        return `${pt.x},${pt.y}`;
      })
      .join(' ');
  };

  const masteryPoints = getPolygonPoints((s) => s.latestMastery);
  const riskPoints = getPolygonPoints((s) => s.latestRisk);

  const benchmarkPoints = validSkills
    .map((_, i) => {
      const pt = getPoint(i, 70);
      return `${pt.x},${pt.y}`;
    })
    .join(' ');

  const hoveredSkill = hoveredIdx !== null ? validSkills[hoveredIdx] : null;

  return (
    <div
      className={`bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4 ${className}`}
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h5 className="font-extrabold text-xs text-slate-900 flex items-center gap-2 uppercase tracking-wider">
            <Target className="w-4 h-4 text-indigo-600" />
            <span>{title}</span>
          </h5>
          <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="relative flex items-center gap-1.5 self-start sm:self-auto shrink-0">
          <label className="text-[11px] font-bold text-slate-500 whitespace-nowrap hidden sm:inline">Chỉ số:</label>
          <div className="relative">
            <select
              value={activeMode}
              onChange={(e) => setActiveMode(e.target.value as any)}
              className="appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold text-[11px] rounded-xl pl-3 pr-8 py-1.5 transition-all shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              <option value="both">📊 Đa chiều (Cả hai)</option>
              <option value="mastery">🔵 DKT Mastery</option>
              <option value="risk">🔴 Rủi ro LightGBM</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      <div className="relative flex flex-col items-center justify-center flex-1 min-h-[300px]">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-full max-w-[440px] h-auto select-none overflow-visible"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          <defs>
            <linearGradient id={`${chartId}-masteryGrad`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.15" />
            </linearGradient>
            <linearGradient id={`${chartId}-riskGrad`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#e11d48" stopOpacity="0.15" />
            </linearGradient>
            <filter id={`${chartId}-glow`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {levels.map((lvl) => {
            const pts = validSkills
              .map((_, i) => {
                const pt = getPoint(i, lvl);
                return `${pt.x},${pt.y}`;
              })
              .join(' ');

            return (
              <g key={lvl}>
                <polygon
                  points={pts}
                  fill={lvl === 100 ? '#f8fafc' : 'none'}
                  stroke="#e2e8f0"
                  strokeWidth={lvl === 100 ? '1.5' : '1'}
                  strokeDasharray={lvl === 100 ? undefined : '2 2'}
                />
                <text
                  x={cx + 3}
                  y={cy - (lvl / 100) * maxR - 2}
                  fontSize="9"
                  fill="#94a3b8"
                  fontWeight="600"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {lvl}%
                </text>
              </g>
            );
          })}

          <polygon
            points={benchmarkPoints}
            fill="none"
            stroke="#10b981"
            strokeWidth="1.5"
            strokeDasharray="4 3"
            opacity="0.75"
          />

          {validSkills.map((sk, i) => {
            const outerPt = getPoint(i, 100);
            const isHovered = hoveredIdx === i;

            return (
              <g key={i}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={outerPt.x}
                  y2={outerPt.y}
                  stroke={isHovered ? '#334155' : '#cbd5e1'}
                  strokeWidth={isHovered ? '2.5' : '1'}
                  className="transition-all duration-200"
                />
                <line
                  x1={cx}
                  y1={cy}
                  x2={outerPt.x}
                  y2={outerPt.y}
                  stroke="transparent"
                  strokeWidth="32"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              </g>
            );
          })}

          {(activeMode === 'both' || activeMode === 'mastery') && (
            <g>
              <polygon
                points={masteryPoints}
                fill={`url(#${chartId}-masteryGrad)`}
                stroke="#2563eb"
                strokeWidth="2.5"
                strokeLinejoin="round"
                className="transition-all duration-300"
              />
              {validSkills.map((sk, i) => {
                const pt = getPoint(i, sk.latestMastery);
                const isHovered = hoveredIdx === i;

                return (
                  <g key={`mastery-pt-${i}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 6.5 : 4}
                      fill="#2563eb"
                      stroke="#ffffff"
                      strokeWidth={isHovered ? 3 : 1.5}
                      className="transition-all duration-200 pointer-events-none"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={18}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {(activeMode === 'both' || activeMode === 'risk') && (
            <g>
              <polygon
                points={riskPoints}
                fill={`url(#${chartId}-riskGrad)`}
                stroke="#e11d48"
                strokeWidth="2.5"
                strokeLinejoin="round"
                className="transition-all duration-300"
              />
              {validSkills.map((sk, i) => {
                const pt = getPoint(i, sk.latestRisk);
                const isHovered = hoveredIdx === i;

                return (
                  <g key={`risk-pt-${i}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 6.5 : 4}
                      fill="#e11d48"
                      stroke="#ffffff"
                      strokeWidth={isHovered ? 3 : 1.5}
                      className="transition-all duration-200 pointer-events-none"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={18}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  </g>
                );
              })}
            </g>
          )}

          <circle cx={cx} cy={cy} r="3" fill="#64748b" />

          {validSkills.map((sk, i) => {
            const angle = (2 * Math.PI * i) / n - Math.PI / 2;
            const labelDist = maxR + 24;
            const lx = cx + labelDist * Math.cos(angle);
            const ly = cy + labelDist * Math.sin(angle);
            const cos = Math.cos(angle);
            const textAnchor = cos > 0.25 ? 'start' : cos < -0.25 ? 'end' : 'middle';
            const isHovered = hoveredIdx === i;

            return (
              <g
                key={`label-${i}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <rect
                  x={textAnchor === 'start' ? lx - 4 : textAnchor === 'end' ? lx - 110 : lx - 55}
                  y={ly - 14}
                  width="114"
                  height="34"
                  fill="transparent"
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor={textAnchor}
                  fontSize="11"
                  fontWeight={isHovered ? '800' : '600'}
                  fill={isHovered ? '#0f172a' : '#334155'}
                  style={{ fontFamily: "'Inter', sans-serif" }}
                  className="transition-all duration-150"
                >
                  {sk.skillTag}
                </text>
                <text
                  x={lx}
                  y={ly + 13}
                  textAnchor={textAnchor}
                  fontSize="9.5"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                  fill="#64748b"
                >
                  <tspan fill="#2563eb" fontWeight="700">M: {sk.latestMastery}%</tspan>
                  <tspan fill="#cbd5e1"> • </tspan>
                  <tspan fill={sk.latestRisk >= 70 ? '#e11d48' : '#059669'} fontWeight="700">
                    R: {sk.latestRisk}%
                  </tspan>
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredSkill && (
          <div
            className="absolute bottom-2 bg-slate-900/95 backdrop-blur-xs text-white p-3 rounded-2xl shadow-xl border border-slate-700 text-xs space-y-1.5 z-20 pointer-events-none min-w-[230px] animate-in fade-in zoom-in-95 duration-150"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <div className="flex items-center justify-between border-b border-slate-700 pb-1.5">
              <span className="font-extrabold text-sm text-white">{hoveredSkill.skillTag}</span>
              {hoveredSkill.trend === 'RISING' ? (
                <span className="text-[10.5px] text-emerald-400 font-semibold flex items-center gap-0.5">
                  <TrendingUp className="w-3 h-3" /> Đang tiến bộ
                </span>
              ) : hoveredSkill.trend === 'FALLING' ? (
                <span className="text-[10.5px] text-rose-400 font-semibold flex items-center gap-0.5">
                  <TrendingDown className="w-3 h-3" /> Đang giảm
                </span>
              ) : null}
            </div>

            <div className="space-y-1.5 text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-slate-300">Điểm thành thạo DKT:</span>
                <strong className={`font-bold ${hoveredSkill.latestMastery >= 70 ? 'text-emerald-400' : 'text-blue-400'}`}>
                  {hoveredSkill.latestMastery}%
                </strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-300">Rủi ro LightGBM:</span>
                <strong className={`font-bold ${hoveredSkill.latestRisk >= 70 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  {hoveredSkill.latestRisk}% {hoveredSkill.latestRisk >= 70 && '⚠️'}
                </strong>
              </div>
            </div>
          </div>
        )}
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-[11px]"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        <div className="flex flex-wrap items-center gap-4 font-semibold">
          <div className="flex items-center gap-1.5 text-blue-700">
            <span className="w-3 h-3 rounded-md bg-blue-600 shadow-2xs" />
            <span>DKT Mastery</span>
          </div>
          <div className="flex items-center gap-1.5 text-rose-700">
            <span className="w-3 h-3 rounded-md bg-rose-600 shadow-2xs" />
            <span>Rủi ro LightGBM</span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-700">
            <span className="w-4 h-0.5 border-t-2 border-emerald-500 border-dashed" />
            <span>Ngưỡng chuẩn (70%)</span>
          </div>
        </div>

        <span className="text-[10.5px] text-slate-400 italic">
          Rê chuột vào đỉnh hoặc trục để xem dữ liệu
        </span>
      </div>
    </div>
  );
};

export default SkillsRadarChart;
