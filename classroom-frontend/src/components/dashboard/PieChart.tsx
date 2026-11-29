import React, { useState, useRef } from 'react';
import { AlertCircle } from 'lucide-react';

interface CustomSegment {
  key: string;
  name: string;
  value: number;
  color: string;
}

interface PieChartProps {
  title: string;
  data: {
    ac: number;
    wa: number;
    tle: number;
    mle: number;
    re: number;
    ce: number;
    total: number;
  };
  isLoading: boolean;
  dataSource: 'real' | 'mock';
  customSegments?: CustomSegment[];
  containerHeight?: string;
  legendFontSize?: string;
}

export const PieChart: React.FC<PieChartProps> = ({
  title,
  data,
  isLoading,
  dataSource,
  customSegments,
  containerHeight,
  legendFontSize,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const isEmpty = !data || data.total === 0;

  const width = 200;
  const height = 200;
  const cx = width / 2;
  const cy = height / 2;
  const r = 45;
  const strokeWidth = 90;
  const circumference = 2 * Math.PI * r;

  const segments = customSegments
    ? customSegments.filter(s => s.value > 0)
    : [
      { key: 'AC', name: 'Accepted', value: data?.ac || 0, color: '#10b981' },
      { key: 'WA', name: 'Wrong Answer', value: data?.wa || 0, color: '#ef4444' },
      { key: 'TLE', name: 'Time Limit', value: data?.tle || 0, color: '#f59e0b' },
      { key: 'MLE', name: 'Memory Limit', value: data?.mle || 0, color: '#06b6d4' },
      { key: 'RE', name: 'Runtime Error', value: data?.re || 0, color: '#6366f1' },
      { key: 'CE', name: 'Compile Error', value: data?.ce || 0, color: '#a855f7' },
    ].filter(s => s.value > 0);

  const totalValue = segments.reduce((sum, s) => sum + s.value, 0);

  let accumulatedPercent = 0;
  const calculatedSegments = segments.map((seg) => {
    const percent = totalValue > 0 ? (seg.value / totalValue) * 100 : 0;
    const strokeLength = (percent / 100) * circumference;
    const strokeOffset = - (accumulatedPercent / 100) * circumference;

    const midAngle = -90 + (accumulatedPercent + percent / 2) * 3.6;
    accumulatedPercent += percent;

    return {
      ...seg,
      percent,
      strokeLength,
      strokeOffset,
      midAngle,
    };
  });

  const handleMouseMove = (e: React.MouseEvent, idx: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setHoveredIdx(idx);
    setTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleMouseLeave = () => {
    setHoveredIdx(null);
    setTooltipPos(null);
  };

  return (
    <div
      ref={containerRef}
      className={`light-glass-card p-4 bg-white/70 shadow-sm chart-card flex flex-col justify-between ${containerHeight || 'h-[290px]'} relative overflow-hidden transition-shadow hover:shadow-md`}
    >
      <div className="flex justify-between items-center shrink-0 border-b border-stone-100 pb-2">
        <h4 className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">{title}</h4>
        {dataSource === 'mock' && (
          <span className="px-2 py-0.5 rounded-full text-[8px] font-bold bg-amber-50 border border-amber-250 text-amber-700 select-none">
            Dữ liệu demo
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="flex-1 flex flex-col justify-center items-center py-6 gap-3">
          <div className="w-6 h-6 border-2 border-stone-200 border-t-orange-500 rounded-full animate-spin" />
          <span className="text-[10px] text-stone-400 font-semibold">Đang nạp số liệu...</span>
        </div>
      ) : isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-stone-200 rounded-xl bg-stone-50/50 p-4 mt-3">
          <AlertCircle className="w-5 h-5 text-stone-300 mb-1 shrink-0" />
          <span className="text-[10px] text-stone-400 font-bold text-center leading-normal">
            Không có dữ liệu phù hợp với bộ lọc hiện tại
          </span>
        </div>
      ) : (
        <div className="flex-1 flex flex-row items-center justify-center gap-6 mt-4 min-h-0">
          <div className="relative w-44 h-44 flex-shrink-0 flex items-center justify-center">
            <svg
              className="w-full h-full -rotate-90 overflow-visible"
              viewBox={`0 0 ${width} ${height}`}
            >
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke="rgba(120, 113, 108, 0.05)"
                strokeWidth={strokeWidth}
              />

              {calculatedSegments.map((seg, idx) => {
                const isHovered = hoveredIdx === idx;
                return (
                  <circle
                    key={seg.key}
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={`${seg.strokeLength} ${circumference}`}
                    strokeDashoffset={seg.strokeOffset}
                    className="cursor-pointer transition-all duration-200 hover:opacity-95"
                    style={{
                      transition: 'stroke-width 0.2s ease, opacity 0.2s ease',
                    }}
                    onMouseMove={(e) => handleMouseMove(e, idx)}
                    onMouseLeave={handleMouseLeave}
                  />
                );
              })}
            </svg>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[220px] space-y-1.5 pr-1 scrollbar-thin flex flex-col justify-start">
            {calculatedSegments.map((seg, idx) => (
              <div
                key={seg.key}
                className={`flex items-center justify-between gap-1.5 cursor-pointer px-2 py-1.5 rounded-lg border transition-all ${hoveredIdx === idx
                  ? 'bg-orange-50/70 border-orange-200 text-orange-850'
                  : 'bg-stone-50/50 border-stone-100 text-stone-600 hover:bg-stone-100/50'
                  }`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <div className="flex items-center gap-1.5 truncate">
                  <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                  <span className={`${legendFontSize || 'text-[10px]'} font-bold truncate uppercase`}>{seg.name}</span>
                </div>
                <span className={`${legendFontSize || 'text-[10px]'} font-extrabold font-mono shrink-0`}>
                  {seg.value} <span className={`${legendFontSize ? 'text-[9.5px]' : 'text-[8.5px]'} font-normal text-stone-400`}>({Math.round(seg.percent)}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {hoveredIdx !== null && tooltipPos && calculatedSegments[hoveredIdx] && (
        <div
          className="absolute bg-stone-900 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg shadow-lg pointer-events-none z-30 transition-transform -translate-x-1/2 -translate-y-full flex flex-col gap-0.5 border border-stone-800"
          style={{
            top: `${tooltipPos.y - 12}px`,
            left: `${tooltipPos.x}px`,
          }}
        >
          <span className="text-[9px] text-stone-400 font-extrabold uppercase leading-tight">
            {calculatedSegments[hoveredIdx].name}
          </span>
          <span>
            {calculatedSegments[hoveredIdx].value} lượt nộp ({Math.round(calculatedSegments[hoveredIdx].percent)}%)
          </span>
        </div>
      )}
    </div>
  );
};

export default PieChart;
