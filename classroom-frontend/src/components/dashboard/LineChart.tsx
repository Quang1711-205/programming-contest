import React, { useState, useRef, useId } from 'react';
import { AlertCircle } from 'lucide-react';
import type { ChartDataPoint } from '../../utils/dashboardDemoData';

interface LineChartProps {
  title: string;
  data: ChartDataPoint[];
  isLoading: boolean;
  dataSource: 'real' | 'mock';
  yAxisLabel?: string;
  xAxisType?: 'minute' | 'date';
  thresholds?: {
    warning: number;
    critical: number;
    max: number;
  };
}

export const LineChart: React.FC<LineChartProps> = ({
  title,
  data,
  isLoading,
  dataSource,
  yAxisLabel = '',
  xAxisType,
  thresholds,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const chartId = useId();

  const width = 1300;
  const height = 240;
  const paddingX = 65;
  const paddingY = 30;
  const bottomY = height - paddingY - 26;
  const chartHeight = bottomY - paddingY;

  const validData = data && data.length > 0;
  const isEmpty = !validData || data.every(d => d.value === 0);

  const isDateAxis = xAxisType === 'date' || (data && data.some(d => String(d.label).includes('-') || String(d.label).includes('/')));

  const values = data.map(d => d.value);
  let maxVal = Math.max(...values, 5);
  if (thresholds && thresholds.max > maxVal) {
    maxVal = thresholds.max;
  }
  const minVal = 0;
  const valRange = maxVal - minVal;

  const points = data.map((d, index) => {
    const x = paddingX + (index * (width - 2 * paddingX)) / Math.max(1, data.length - 1);
    const y = bottomY - ((d.value - minVal) * chartHeight) / (valRange || 1);
    return { x, y, label: String(d.label), value: d.value, acCount: (d as any).acCount };
  });

  let linePath = '';
  let areaPath = '';
  if (points.length > 0) {
    linePath = `M ${points[0].x} ${points[0].y} ` + points.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
    areaPath = `${linePath} L ${points[points.length - 1].x} ${bottomY} L ${points[0].x} ${bottomY} Z`;
  }

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement, MouseEvent>) => {
    if (isEmpty || points.length === 0 || !containerRef.current) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const xRel = e.clientX - rect.left;
    const yRel = e.clientY - rect.top;

    const svgX = (xRel / rect.width) * width;

    let closestIndex = 0;
    let minDistance = Infinity;

    points.forEach((pt, idx) => {
      const dist = Math.abs(pt.x - svgX);
      if (dist < minDistance) {
        minDistance = dist;
        closestIndex = idx;
      }
    });

    setHoveredIdx(closestIndex);

    setTooltipPos({
      x: xRel,
      y: yRel,
    });
  };

  const handleMouseLeave = () => {
    setHoveredIdx(null);
    setTooltipPos(null);
  };

  const renderThresholdLine = (val: number, color: string, name: string) => {
    const y = bottomY - ((val - minVal) * chartHeight) / (valRange || 1);
    if (y < paddingY || y > bottomY) return null;
    return (
      <g key={name} className="opacity-60">
        <line
          x1={paddingX}
          y1={y}
          x2={width - paddingX}
          y2={y}
          stroke={color}
          strokeWidth="1"
          strokeDasharray="4 3"
        />
        <text
          x={width - paddingX - 4}
          y={y - 4}
          fill={color}
          fontSize="13px"
          fontWeight="bold"
          textAnchor="end"
        >
          {name}: {val}
        </text>
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      className="light-glass-card p-4 bg-white/70 shadow-sm chart-card space-y-2 flex flex-col justify-between h-[310px] relative overflow-hidden transition-shadow hover:shadow-md"
    >
      <div className="flex justify-between items-center shrink-0 border-b border-stone-100 pb-1.5">
        <h4 className="text-[11.5px] font-extrabold text-stone-600 uppercase tracking-wider">{title}</h4>
        <div className="flex items-center gap-2">
          {dataSource === 'mock' && (
            <span className="px-2 py-0.5 rounded-full text-[8.5px] font-bold bg-amber-50 border border-amber-250 text-amber-700 select-none">
              Dữ liệu demo
            </span>
          )}
          {yAxisLabel && <span className="text-[10.5px] font-semibold text-stone-400">{yAxisLabel}</span>}
        </div>
      </div>

      {isLoading ? (
        <div className="flex-1 flex flex-col justify-center items-center py-6 gap-3">
          <div className="w-6 h-6 border-2 border-stone-200 border-t-orange-500 rounded-full animate-spin" />
          <span className="text-[10px] text-stone-400 font-semibold">Đang nạp số liệu...</span>
        </div>
      ) : isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-stone-200 rounded-xl bg-stone-50/50 p-4">
          <AlertCircle className="w-5 h-5 text-stone-300 mb-1 shrink-0" />
          <span className="text-[10px] text-stone-400 font-bold text-center leading-normal">
            Không có dữ liệu phù hợp với bộ lọc hiện tại
          </span>
        </div>
      ) : (
        <div className="flex-1 min-h-0 w-full relative mt-1">
          <svg
            className="w-full h-full overflow-visible"
            viewBox={`0 0 ${width} ${height}`}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
          >
            <defs>
              <linearGradient id={`grad-${chartId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--admin-accent)" stopOpacity="0.45" />
                <stop offset="100%" stopColor="var(--admin-accent)" stopOpacity="0.0" />
              </linearGradient>

              <filter id={`glow-${chartId}`} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feComponentTransfer in="blur" result="glow">
                  <feFuncA type="linear" slope="0.3" />
                </feComponentTransfer>
                <feMerge>
                  <feMergeNode in="glow" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <text
              x={paddingX + 4}
              y={paddingY - 14}
              fill="rgba(120, 113, 108, 0.9)"
              fontSize="13.5px"
              fontWeight="bold"
              textAnchor="start"
              className="select-none"
            >
              (bài)
            </text>

            <line
              x1={paddingX}
              y1={paddingY - 5}
              x2={paddingX}
              y2={bottomY}
              stroke="rgba(120, 113, 108, 0.4)"
              strokeWidth="1.5"
            />

            {Array.from({ length: 4 }).map((_, i) => {
              const y = paddingY + (i * chartHeight) / 3;
              const val = Math.round(maxVal - (i * valRange) / 3);
              return (
                <g key={i} className="opacity-40">
                  <line
                    x1={paddingX}
                    y1={y}
                    x2={width - paddingX}
                    y2={y}
                    stroke="rgba(120, 113, 108, 0.2)"
                    strokeWidth="1"
                  />
                  <text
                    x={paddingX - 16}
                    y={y + 4}
                    fill="rgba(120, 113, 108, 0.95)"
                    fontSize="13.5px"
                    fontWeight="bold"
                    fontFamily="sans-serif"
                    textAnchor="end"
                  >
                    {val.toLocaleString()}
                  </text>
                </g>
              );
            })}

            <text
              x={width - paddingX + 28}
              y={bottomY + 4}
              fill="rgba(120, 113, 108, 0.9)"
              fontSize="13.5px"
              fontWeight="bold"
              textAnchor="start"
              className="select-none"
            >
              {isDateAxis ? '(ngày)' : '(phút)'}
            </text>

            {thresholds && (
              <>
                {renderThresholdLine(thresholds.warning, '#f59e0b', 'Cảnh báo')}
                {renderThresholdLine(thresholds.critical, '#ef4444', 'Nguy cấp')}
              </>
            )}

            <path d={areaPath} fill={`url(#grad-${chartId})`} />

            <path
              d={linePath}
              fill="none"
              stroke="var(--admin-accent)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#glow-${chartId})`}
            />

            {(() => {
              const n = points.length;
              const skipEvery = n > 25 ? Math.ceil(n / 20) : 1;

              return points.map((pt, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === n - 1;
                const isSkipMatch = idx % skipEvery === 0;
                if (!isFirst && !isLast && !isSkipMatch) return null;

                const displayLabel = isDateAxis ? pt.label : (pt.label.replace(/[^0-9]/g, '') || pt.label);

                return (
                  <text
                    key={idx}
                    x={pt.x}
                    y={bottomY + 22}
                    fill="rgba(87, 83, 78, 0.95)"
                    fontSize="13.5px"
                    fontWeight="bold"
                    textAnchor="middle"
                    className="select-none font-mono"
                  >
                    {displayLabel}
                  </text>
                );
              });
            })()}

            {points.map((pt, idx) => (
              <g key={idx}>
                {hoveredIdx === idx && (
                  <>
                    <line
                      x1={pt.x}
                      y1={paddingY}
                      x2={pt.x}
                      y2={bottomY}
                      stroke="rgba(120, 113, 108, 0.4)"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="5.5"
                      fill="#ffffff"
                      stroke="var(--admin-accent)"
                      strokeWidth="3.5"
                    />
                  </>
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="3"
                  fill="var(--admin-accent)"
                  className="opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                />
              </g>
            ))}
          </svg>

          {hoveredIdx !== null && tooltipPos && points[hoveredIdx] && (
            <div
              className="absolute bg-stone-900/95 backdrop-blur-md text-white text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-xl pointer-events-none z-30 transition-all -translate-x-1/2 -translate-y-full flex flex-col gap-1 border border-stone-750"
              style={{
                top: `${tooltipPos.y - 12}px`,
                left: `${tooltipPos.x}px`,
              }}
            >
              <div className="flex items-center gap-2 border-b border-stone-800 pb-1">
                <span className="text-[11px] text-orange-400 font-extrabold">
                  {isDateAxis ? `Ngày ${points[hoveredIdx].label}` : `Phút thứ ${points[hoveredIdx].label}`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 text-stone-200">
                <span>Số bài nộp:</span>
                <span className="text-white font-mono font-black">{points[hoveredIdx].value.toLocaleString()} lượt</span>
              </div>
              {points[hoveredIdx].acCount !== undefined && (
                <div className="flex items-center justify-between gap-4 text-emerald-400 text-[11px]">
                  <span>Lời giải đúng (AC):</span>
                  <span className="font-mono font-black">{points[hoveredIdx].acCount} bài</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
export default LineChart;
