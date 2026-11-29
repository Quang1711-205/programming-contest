import React, { useState, useEffect } from 'react';
import { Filter } from 'lucide-react';

export interface ComboLinePoint {
  date: string;
  label?: string;
  fullDateLabel?: string;
  averageMastery: number | null;
  averageRisk: number | null;
  totalSubmissions: number;
  acSubmissions: number;
  failedSubmissions: number;
}

interface Props {
  data: ComboLinePoint[];
  days: number;
  onDaysChange: (d: number) => void;
  startDate?: string;
  endDate?: string;
  onDateRangeChange?: (startDate: string, endDate: string) => void;
  onClearDateRange?: () => void;
  className?: string;
  title?: string;
  subtitle?: string;
}

export const ComboLineChart: React.FC<Props> = ({
  data,
  days,
  onDaysChange,
  startDate = '',
  endDate = '',
  onDateRangeChange,
  onClearDateRange,
  className = '',
  title = 'TIẾN ĐỘ LUYỆN TẬP',
  subtitle = 'Rê chuột (hover) vào từng mốc thời gian để xem chi tiết số lượt đã giải và số lượt AC.',
}) => {
  const [activeTab, setActiveTab] = useState<'submissions' | 'scores'>('submissions');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const [inputStart, setInputStart] = useState(startDate);
  const [inputEnd, setInputEnd] = useState(endDate);

  useEffect(() => {
    setInputStart(startDate);
  }, [startDate]);

  useEffect(() => {
    setInputEnd(endDate);
  }, [endDate]);

  const isCustomRange = Boolean(startDate || endDate);

  const handleApplyFilter = () => {
    if (onDateRangeChange) {
      onDateRangeChange(inputStart, inputEnd);
    }
  };

  const handleClear = () => {
    setInputStart('');
    setInputEnd('');
    if (onClearDateRange) {
      onClearDateRange();
    }
  };

  const width = 1000;
  const height = 290;
  const paddingLeft = 38;
  const paddingRight = 20;
  const paddingTop = 16;
  const paddingBottom = 28;

  const chartW = width - paddingLeft - paddingRight;
  const chartH = height - paddingTop - paddingBottom;

  const hasData = Boolean(data && data.length > 0);
  const safeData = data || [];

  const rawMaxSubs = Math.max(
    1,
    ...safeData.map((d) => Math.max(d.totalSubmissions, d.acSubmissions, d.failedSubmissions))
  );
  const niceStep = (val: number) => {
    if (val <= 5) return 5;
    if (val <= 10) return 10;
    if (val <= 25) return 25;
    if (val <= 50) return 50;
    if (val <= 100) return 100;
    const mag = Math.pow(10, Math.floor(Math.log10(val)));
    return Math.ceil(val / mag) * mag;
  };
  const maxSubs = niceStep(rawMaxSubs);

  const getX = (index: number) => {
    if (safeData.length <= 1) return paddingLeft + chartW / 2;
    return paddingLeft + (index / (safeData.length - 1)) * chartW;
  };

  const getYSubs = (count: number) => {
    const clamped = Math.max(0, count);
    return paddingTop + chartH - (clamped / maxSubs) * chartH;
  };

  const getYScore = (score: number | null) => {
    if (score === null || isNaN(score)) return null;
    const clamped = Math.max(0, Math.min(100, score));
    return paddingTop + chartH - (clamped / 100) * chartH;
  };

  const buildPathStr = (points: { x: number; y: number }[]) => {
    if (points.length === 0) return '';
    return `M ${points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')}`;
  };

  const buildAreaPathStr = (points: { x: number; y: number }[]) => {
    if (points.length === 0) return '';
    const firstX = points[0].x;
    const lastX = points[points.length - 1].x;
    const bottomY = paddingTop + chartH;
    const lineStr = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ');
    return `M ${firstX.toFixed(1)},${bottomY} L ${lineStr} L ${lastX.toFixed(1)},${bottomY} Z`;
  };

  const acPoints = safeData.map((d, i) => ({ x: getX(i), y: getYSubs(d.acSubmissions) }));
  const acPathStr = buildPathStr(acPoints);
  const acAreaStr = buildAreaPathStr(acPoints);

  const masteryPoints: { x: number; y: number }[] = [];
  const riskPoints: { x: number; y: number }[] = [];
  safeData.forEach((d, i) => {
    const x = getX(i);
    const mY = getYScore(d.averageMastery);
    const rY = getYScore(d.averageRisk);
    if (mY !== null) masteryPoints.push({ x, y: mY });
    if (rY !== null) riskPoints.push({ x, y: rY });
  });

  const masteryPathStr = buildPathStr(masteryPoints);
  const masteryAreaStr = buildAreaPathStr(masteryPoints);
  const riskPathStr = buildPathStr(riskPoints);

  const isMonthly = safeData.some((d) => d.label?.startsWith('Tháng') || d.date?.startsWith('Tháng'));
  const labelStride = isMonthly
    ? (safeData.length > 24 ? 3 : safeData.length > 12 ? 2 : 1)
    : (safeData.length > 90 ? 10 : safeData.length > 50 ? 5 : safeData.length > 24 ? 3 : safeData.length > 15 ? 2 : 1);

  const formatDateLabel = (dateStr: string) => {
    if (dateStr.startsWith('Tháng')) return dateStr;
    if (dateStr.length >= 10) {
      return `${dateStr.slice(8, 10)}-${dateStr.slice(5, 7)}`;
    }
    return dateStr;
  };

  return (
    <div className={`bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between ${className}`}>
      <div className="space-y-3 border-b border-stone-150 pb-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider text-stone-900">
              {title}
            </h4>
            <p className="text-[11px] sm:text-xs text-stone-500 font-medium mt-0.5">
              {activeTab === 'submissions'
                ? subtitle
                : 'Rê chuột (hover) vào từng mốc thời gian để xem chi tiết điểm Thành thạo (M) và Rủi ro (R).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold text-stone-500 font-sans">
              <div className="flex items-center gap-1.5 bg-stone-50 px-2.5 py-1 rounded-xl border border-stone-200 shadow-2xs">
                <span className="text-stone-400 font-black">TỪ</span>
                <input
                  type="date"
                  value={inputStart}
                  onChange={(e) => setInputStart(e.target.value)}
                  className="bg-transparent text-[10.5px] font-bold outline-none text-stone-800 cursor-pointer"
                />
              </div>
              <div className="flex items-center gap-1.5 bg-stone-50 px-2.5 py-1 rounded-xl border border-stone-200 shadow-2xs">
                <span className="text-stone-400 font-black">ĐẾN</span>
                <input
                  type="date"
                  value={inputEnd}
                  onChange={(e) => setInputEnd(e.target.value)}
                  className="bg-transparent text-[10.5px] font-bold outline-none text-stone-800 cursor-pointer"
                />
              </div>
              {(inputStart || inputEnd || isCustomRange) && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-xl text-[10.5px] font-bold transition-all cursor-pointer border border-stone-200"
                >
                  Xóa lọc
                </button>
              )}
              <button
                type="button"
                onClick={handleApplyFilter}
                className="flex items-center gap-1.5 px-3 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-2xs active:scale-95 border-none font-sans"
              >
                <Filter className="w-3.5 h-3.5 text-white" />
                <span>Lọc</span>
              </button>
            </div>

            <select
              value={isCustomRange ? -1 : days}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (val !== -1) {
                  setInputStart('');
                  setInputEnd('');
                  onDaysChange(val);
                }
              }}
              aria-label="Khoảng thời gian"
              className="px-3 py-1.5 bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-bold rounded-xl outline-none cursor-pointer shadow-2xs font-sans"
            >
              {isCustomRange && (
                <option value={-1}>Theo bộ lọc ngày đã chọn</option>
              )}
              <option value={7}>7 ngày qua</option>
              <option value={14}>14 ngày qua</option>
              <option value={30}>30 ngày qua</option>
              <option value={60}>60 ngày qua</option>
              <option value={90}>90 ngày qua</option>
              <option value={0}>Toàn bộ thời gian</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex items-center bg-stone-100 p-0.5 rounded-xl border border-stone-200/80">
            <button
              type="button"
              onClick={() => setActiveTab('submissions')}
              className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer border-none ${
                activeTab === 'submissions'
                  ? 'bg-white text-orange-600 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800 bg-transparent'
              }`}
            >
              Lượt nộp bài & AC (Cột + Đường)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scores')}
              className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer border-none ${
                activeTab === 'scores'
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-stone-500 hover:text-stone-800 bg-transparent'
              }`}
            >
              Xu hướng Thành thạo & Rủi ro (2 đường)
            </button>
          </div>

          <div className="flex items-center justify-end gap-4 text-xs font-bold">
            {activeTab === 'submissions' ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-2.5 rounded-xs bg-orange-400/80 border border-orange-500 inline-block shadow-2xs" />
                  <span className="text-stone-700">Tổng lượt nộp bài (Cột)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shadow-xs" />
                  <span className="text-stone-700">Số lượt đạt AC (Đường)</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block shadow-xs" />
                  <span className="text-stone-700">Điểm thành thạo TB (M)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block shadow-xs" />
                  <span className="text-stone-700">Điểm rủi ro TB (R)</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {!hasData ? (
        <div className="flex items-center justify-center h-64 text-stone-400 text-xs italic">
          Chưa có dữ liệu tiến độ luyện tập trong khoảng thời gian đã chọn
        </div>
      ) : (
        <div className="relative w-full overflow-visible">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto block select-none"
          >
          <defs>
            <linearGradient id="orangeSubAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f97316" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id="greenSubAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
            </linearGradient>

            <linearGradient id="blueScoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          <line
            x1={paddingLeft}
            y1={paddingTop}
            x2={paddingLeft}
            y2={paddingTop + chartH}
            stroke="#cbd5e1"
            strokeWidth="1"
          />

          {activeTab === 'submissions' ? (
            [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const yVal = Math.round(ratio * maxSubs);
              const y = paddingTop + chartH - ratio * chartH;
              return (
                <g key={`y-sub-${ratio}`}>
                  <line
                    x1={paddingLeft}
                    y1={y}
                    x2={width - paddingRight}
                    y2={y}
                    stroke="#f1f5f9"
                    strokeWidth="1"
                  />
                  <text
                    x={paddingLeft - 6}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontWeight="600"
                    fill="#64748b"
                    className="font-mono"
                  >
                    {yVal}
                  </text>
                </g>
              );
            })
          ) : (
            [0, 25, 50, 75, 100].map((score) => {
              const y = paddingTop + chartH - (score / 100) * chartH;
              const is50 = score === 50;
              return (
                <g key={`y-score-${score}`}>
                  <line
                    x1={paddingLeft}
                    y1={y}
                    x2={width - paddingRight}
                    y2={y}
                    stroke={is50 ? '#fed7aa' : '#f1f5f9'}
                    strokeWidth={is50 ? '1.5' : '1'}
                    strokeDasharray={is50 ? '4 3' : undefined}
                  />
                  <text
                    x={paddingLeft - 6}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontWeight="600"
                    fill={is50 ? '#f97316' : '#64748b'}
                    className="font-mono"
                  >
                    {score}%
                  </text>
                </g>
              );
            })
          )}

          {activeTab === 'scores' && (
            <line
              x1={paddingLeft}
              y1={paddingTop + chartH - 0.7 * chartH}
              x2={width - paddingRight}
              y2={paddingTop + chartH - 0.7 * chartH}
              stroke="#fecaca"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          {activeTab === 'submissions' && (
            <>
              {safeData.map((d, i) => {
                if (d.totalSubmissions <= 0) return null;
                const x = getX(i);
                const slotW = chartW / Math.max(1, safeData.length);
                const barW = Math.min(28, Math.max(6, slotW * 0.48));
                const barY = getYSubs(d.totalSubmissions);
                const barH = Math.max(3, paddingTop + chartH - barY);
                const isHovered = hoveredIdx === i;

                return (
                  <rect
                    key={`sub-bar-${i}`}
                    x={x - barW / 2}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx="4"
                    ry="4"
                    fill={isHovered ? '#f97316' : '#fdba74'}
                    opacity={isHovered ? 0.95 : 0.72}
                    className="transition-all"
                  />
                );
              })}

              {acAreaStr && (
                <path d={acAreaStr} fill="url(#greenSubAreaGrad)" />
              )}

              {acPathStr && (
                <path
                  d={acPathStr}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {data.map((d, i) => {
                const x = getX(i);
                const aY = getYSubs(d.acSubmissions);
                const isHovered = hoveredIdx === i;

                return (
                  <g key={`sub-dots-${i}`}>
                    {isHovered && (
                      <line
                        x1={x}
                        y1={paddingTop}
                        x2={x}
                        y2={paddingTop + chartH}
                        stroke="#cbd5e1"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                    )}

                    <circle
                      cx={x}
                      cy={aY}
                      r={isHovered ? 6.5 : 4}
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      className="transition-all"
                    />
                  </g>
                );
              })}
            </>
          )}

          {activeTab === 'scores' && (
            <>
              {masteryAreaStr && (
                <path d={masteryAreaStr} fill="url(#blueScoreAreaGrad)" />
              )}

              {masteryPathStr && (
                <path
                  d={masteryPathStr}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {riskPathStr && (
                <path
                  d={riskPathStr}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {data.map((d, i) => {
                const x = getX(i);
                const mY = getYScore(d.averageMastery);
                const rY = getYScore(d.averageRisk);
                const isHovered = hoveredIdx === i;

                return (
                  <g key={`score-dots-${i}`}>
                    {isHovered && (
                      <line
                        x1={x}
                        y1={paddingTop}
                        x2={x}
                        y2={paddingTop + chartH}
                        stroke="#cbd5e1"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                    )}

                    {mY !== null && (
                      <circle
                        cx={x}
                        cy={mY}
                        r={isHovered ? 6.5 : 4}
                        fill="#2563eb"
                        stroke="#ffffff"
                        strokeWidth="2.5"
                        className="transition-all"
                      />
                    )}

                    {rY !== null && (
                      <circle
                        cx={x}
                        cy={rY}
                        r={isHovered ? 6.5 : 4}
                        fill="#dc2626"
                        stroke="#ffffff"
                        strokeWidth="2.5"
                        className="transition-all"
                      />
                    )}
                  </g>
                );
              })}
            </>
          )}

          <line
            x1={paddingLeft}
            y1={paddingTop + chartH}
            x2={width - paddingRight}
            y2={paddingTop + chartH}
            stroke="#cbd5e1"
            strokeWidth="1"
          />

          {safeData.map((d, i) => {
            const isLast = i === safeData.length - 1;
            const isFirst = i === 0;
            const shouldShow = isFirst || isLast || i % labelStride === 0;
            if (!shouldShow) return null;

            const x = getX(i);
            const y = paddingTop + chartH + 18;

            return (
              <text
                key={`xlabel-${i}`}
                x={x}
                y={y}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="#475569"
                className="font-mono"
              >
                {d.label || formatDateLabel(d.date)}
              </text>
            );
          })}

          {safeData.map((_, i) => {
            const x = getX(i);
            const w = chartW / Math.max(1, safeData.length);
            return (
              <rect
                key={`hover-${i}`}
                x={x - w / 2}
                y={paddingTop}
                width={w}
                height={chartH + 20}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            );
          })}
        </svg>

        {hoveredIdx !== null && safeData[hoveredIdx] && (() => {
          const xPercent = (getX(hoveredIdx) / width) * 100;
          let transform = 'translateX(-50%)';
          if (xPercent > 68) {
            transform = 'translateX(calc(-100% - 12px))';
          } else if (xPercent < 32) {
            transform = 'translateX(12px)';
          }

          return (
            <div
              className="absolute z-20 pointer-events-none bg-stone-900/95 text-white rounded-xl px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-sm border border-stone-700/80 space-y-1.5 transition-transform duration-75 whitespace-nowrap w-max min-w-[175px] select-none"
              style={{
                left: `${xPercent}%`,
                top: '12px',
                transform,
              }}
            >
              <div className="font-mono text-[10.5px] text-stone-300 border-b border-stone-700/80 pb-1.5 font-bold tracking-wide">
                {safeData[hoveredIdx].fullDateLabel || (safeData[hoveredIdx].label?.startsWith('Tháng') ? safeData[hoveredIdx].label : (safeData[hoveredIdx].date.startsWith('Tháng') ? safeData[hoveredIdx].date : `Ngày: ${safeData[hoveredIdx].date}`))}
              </div>

              {activeTab === 'submissions' ? (
                <div className="space-y-1 text-[11px] pt-0.5">
                  <div className="flex items-center justify-between gap-4 text-orange-300">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-orange-500 inline-block shrink-0" />
                      <span>Tất cả đã làm:</span>
                    </span>
                    <strong className="font-mono text-white ml-2">{safeData[hoveredIdx].totalSubmissions} bài</strong>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-emerald-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0" />
                      <span>Các bài AC:</span>
                    </span>
                    <strong className="font-mono text-white ml-2">{safeData[hoveredIdx].acSubmissions} bài</strong>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-rose-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-500 inline-block shrink-0" />
                      <span>Các bài làm sai:</span>
                    </span>
                    <strong className="font-mono text-white ml-2">{safeData[hoveredIdx].failedSubmissions} bài</strong>
                  </div>
                </div>
              ) : (
                <div className="space-y-1 text-[11px] pt-0.5">
                  <div className="flex items-center justify-between gap-4 text-blue-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-500 inline-block shrink-0" />
                      <span>Thành thạo (M):</span>
                    </span>
                    <strong className="font-mono text-white ml-2">
                      {safeData[hoveredIdx].averageMastery !== null
                        ? `${safeData[hoveredIdx].averageMastery}%`
                        : 'Chưa có bài'}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-red-400">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-red-500 inline-block shrink-0" />
                      <span>Rủi ro (R):</span>
                    </span>
                    <strong className="font-mono text-white ml-2">
                      {safeData[hoveredIdx].averageRisk !== null
                        ? `${safeData[hoveredIdx].averageRisk}%`
                        : 'Chưa có bài'}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>
      )}
    </div>
  );
};
