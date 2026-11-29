import React, { useState } from 'react';

export interface DonutSegment {
  name: string;
  value: number;
  percent?: number;
  color?: string;
}

interface Props {
  data: DonutSegment[];
  size?: number;
  thickness?: number;
  title?: string;
  subtitle?: string;
  className?: string;
  showLegend?: boolean;
  centerLabel?: string;
  centerUnit?: string;
}

const DEFAULT_COLORS = [
  '#10b981',
  '#3b82f6',
  '#f59e0b',
  '#f97316',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#14b8a6',
  '#6366f1',
  '#84cc16',
  '#a855f7',
  '#0284c7',
  '#d97706',
  '#e11d48',
  '#64748b',
];

export const DonutChart: React.FC<Props> = ({
  data,
  size = 190,
  thickness = 26,
  title,
  subtitle,
  className = '',
  showLegend = true,
  centerLabel = 'Tổng cộng',
  centerUnit,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const total = data.reduce((acc, d) => acc + d.value, 0);

  if (!data || total === 0) {
    return (
      <div className={`flex flex-col items-center justify-center p-6 text-stone-400 text-xs italic w-full ${className}`}>
        {title && <h5 className="font-bold text-stone-700 mb-2">{title}</h5>}
        Chưa có dữ liệu thống kê
      </div>
    );
  }

  const radius = size / 2;
  const circumference = 2 * Math.PI * (radius - thickness / 2);

  let accumulatedPercent = 0;

  return (
    <div className={`flex flex-col items-center text-left w-full ${className}`}>
      {title && (
        <div className="w-full mb-2 shrink-0">
          <h5 className="text-xs font-semibold uppercase tracking-wider text-stone-800">
            {title}
          </h5>
          {subtitle && <p className="text-[11px] text-stone-500 font-normal">{subtitle}</p>}
        </div>
      )}

      <div className="relative flex items-center justify-center shrink-0 my-1">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
          {data.map((seg, i) => {
            const segPercent = seg.value / total;
            const strokeDasharray = `${segPercent * circumference} ${circumference}`;
            const strokeDashoffset = -accumulatedPercent * circumference;
            accumulatedPercent += segPercent;

            const color = seg.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
            const isHovered = hoveredIdx === i;

            return (
              <circle
                key={i}
                cx={radius}
                cy={radius}
                r={radius - thickness / 2}
                fill="none"
                stroke={color}
                strokeWidth={isHovered ? thickness + 4 : thickness}
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                transform={`rotate(-90 ${radius} ${radius})`}
                className="transition-all duration-200 cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
          {hoveredIdx !== null && data[hoveredIdx] ? (
            <>
              <span className="text-[10px] font-medium text-stone-400 truncate max-w-[110px]">
                {data[hoveredIdx].name}
              </span>
              <span className="text-xl font-bold text-stone-900 tracking-tight">
                {data[hoveredIdx].percent !== undefined
                  ? `${data[hoveredIdx].percent}%`
                  : `${Math.round((data[hoveredIdx].value / total) * 100)}%`}
              </span>
              <span className="text-[10px] font-medium text-stone-500">
                {data[hoveredIdx].value} {centerUnit || 'lượt'}
              </span>
            </>
          ) : (
            <>
              <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-wider">
                {centerLabel}
              </span>
              <span className="text-2xl font-bold text-stone-900 tracking-tight">
                {total}
              </span>
              {centerUnit && (
                <span className="text-[10px] font-medium text-stone-400">
                  {centerUnit}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {showLegend && (
        <div className="w-full mt-2.5 flex-1 min-h-0 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] font-medium">
            {data.map((seg, i) => {
              const color = seg.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
              const isHovered = hoveredIdx === i;
              const p = seg.percent !== undefined ? seg.percent : Math.round((seg.value / total) * 100);

              return (
                <div
                  key={i}
                  className={`flex items-center justify-between gap-1.5 p-1 rounded-lg cursor-pointer transition-all ${
                    isHovered ? 'bg-stone-100 font-bold' : ''
                  }`}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  title={`${seg.name}: ${p}% (${seg.value} lượt)`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="text-stone-700 truncate text-[10.5px]">{seg.name}</span>
                  </div>
                  <span className="text-stone-900 text-[10.5px] font-semibold shrink-0">
                    {p}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
