import React, { useState, useId } from 'react';
import { AlertCircle } from 'lucide-react';

interface RadarChartProps {
  title: string;
  data: Record<string, { total: number; ac: number }>;
  isLoading: boolean;
  maxAxes?: number;
}

export const RadarChart: React.FC<RadarChartProps> = ({
  title,
  data,
  isLoading,
  maxAxes = 8,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const chartId = useId();

  const entries = Object.entries(data).sort((a, b) => b[1].total - a[1].total);
  const isEmpty = entries.length === 0 || entries.every(([, v]) => v.total === 0);

  let displayEntries: { label: string; total: number; ac: number }[];
  if (entries.length > maxAxes) {
    const topEntries = entries.slice(0, maxAxes - 1);
    const restEntries = entries.slice(maxAxes - 1);
    const restTotal = restEntries.reduce((s, [, v]) => s + v.total, 0);
    const restAc = restEntries.reduce((s, [, v]) => s + v.ac, 0);
    displayEntries = [
      ...topEntries.map(([label, v]) => ({ label, total: v.total, ac: v.ac })),
      { label: `Khác (${restEntries.length} topics)`, total: restTotal, ac: restAc },
    ];
  } else {
    displayEntries = entries.map(([label, v]) => ({ label, total: v.total, ac: v.ac }));
  }

  const n = displayEntries.length;
  const maxTotal = Math.max(...displayEntries.map(d => d.total), 1);

  const size = 320;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 115;
  const levels = 4;

  const cleanTopicName = (name: string) => {
    if (!name) return '';
    if (name.startsWith('Khác')) return name;
    const spaces = name.replace(/_/g, ' ');
    return spaces.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const getPoint = (index: number, value: number, maxValue: number) => {
    const angle = (2 * Math.PI * index) / n - Math.PI / 2;
    const r = (value / maxValue) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const getPolygonPoints = (getValue: (entry: typeof displayEntries[0]) => number) => {
    return displayEntries
      .map((entry, i) => {
        const pt = getPoint(i, getValue(entry), maxTotal);
        return `${pt.x},${pt.y}`;
      })
      .join(' ');
  };

  const topicColors = [
    '#f97316', '#3b82f6', '#10b981', '#8b5cf6',
    '#ef4444', '#06b6d4', '#f59e0b', '#ec4899',
    '#14b8a6', '#6366f1', '#84cc16', '#a855f7',
  ];

  return (
    <div className="bg-white border border-stone-200 p-5 rounded-2xl shadow-sm flex flex-col h-[360px] overflow-hidden transition-shadow hover:shadow-md">
      <div className="flex justify-between items-center border-b border-stone-100 pb-2 shrink-0">
        <div>
          <h5 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider">{title}</h5>
          <p className="text-[8.5px] text-stone-400 font-bold uppercase mt-0.5">Topic Performance Radar</p>
        </div>
        <span className="text-[10px] bg-orange-50 text-orange-600 px-2.5 py-0.5 rounded-full font-bold">
          {entries.length} Chủ đề
        </span>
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
            Chưa có dữ liệu chủ đề
          </span>
        </div>
      ) : n < 3 ? (
        <div className="flex-1 overflow-y-auto space-y-3 mt-3 pr-1">
          {displayEntries.map((entry, idx) => {
            const acRate = entry.total > 0 ? (entry.ac / entry.total) * 100 : 0;
            return (
              <div key={entry.label} className="space-y-1">
                <div className="flex justify-between items-center text-xs font-semibold">
                  <span className="text-[10px] font-bold text-stone-700 capitalize truncate max-w-[60%]">
                    {cleanTopicName(entry.label)}
                  </span>
                  <span className="text-[10px] font-bold text-stone-500">
                    {entry.ac}/{entry.total} AC ({acRate.toFixed(0)}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${acRate}%`,
                      backgroundColor: topicColors[idx % topicColors.length],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 flex flex-row items-center justify-center gap-6 mt-4 min-h-0">
          <div className="relative shrink-0 flex items-center justify-center w-[320px] h-[320px] ml-5">
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              className="overflow-visible"
            >
              <defs>
                <linearGradient id={`radar-fill-${chartId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f97316" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#f97316" stopOpacity="0.05" />
                </linearGradient>
                <linearGradient id={`radar-ac-${chartId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.03" />
                </linearGradient>
              </defs>

              {Array.from({ length: levels }).map((_, lvl) => {
                const r = ((lvl + 1) / levels) * maxR;
                const ringPoints = Array.from({ length: n })
                  .map((__, i) => {
                    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
                    return `${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`;
                  })
                  .join(' ');
                return (
                  <polygon
                    key={lvl}
                    points={ringPoints}
                    fill="none"
                    stroke="rgba(168, 162, 158, 0.2)"
                    strokeWidth="1"
                  />
                );
              })}

              {displayEntries.map((entry, i) => {
                const angle = (2 * Math.PI * i) / n - Math.PI / 2;
                const endX = cx + maxR * Math.cos(angle);
                const endY = cy + maxR * Math.sin(angle);
                const labelR = maxR + 20;
                const labelX = cx + labelR * Math.cos(angle);
                const labelY = cy + labelR * Math.sin(angle);

                const maxChars = 15;
                const cleanedLabel = cleanTopicName(entry.label);
                const displayLabel = cleanedLabel.length > maxChars
                  ? cleanedLabel.substring(0, maxChars) + '…'
                  : cleanedLabel;

                return (
                  <g key={i}>
                    <line
                      x1={cx}
                      y1={cy}
                      x2={endX}
                      y2={endY}
                      stroke="rgba(168, 162, 158, 0.25)"
                      strokeWidth="1"
                    />
                    <text
                      x={labelX}
                      y={labelY + 2}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={hoveredIdx === i ? '#f97316' : 'rgba(120, 113, 108, 0.8)'}
                      fontSize="10px"
                      fontWeight="bold"
                      className="select-none capitalize cursor-pointer transition-colors"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      {displayLabel}
                    </text>
                  </g>
                );
              })}

              <polygon
                points={getPolygonPoints(e => e.total)}
                fill={`url(#radar-fill-${chartId})`}
                stroke="#f97316"
                strokeWidth="1.5"
                strokeLinejoin="round"
                className="transition-all duration-300"
              />

              <polygon
                points={getPolygonPoints(e => e.ac)}
                fill={`url(#radar-ac-${chartId})`}
                stroke="#10b981"
                strokeWidth="1.2"
                strokeLinejoin="round"
                strokeDasharray="3 1.5"
                className="transition-all duration-300"
              />

              {displayEntries.map((entry, i) => {
                const ptTotal = getPoint(i, entry.total, maxTotal);
                const ptAc = getPoint(i, entry.ac, maxTotal);
                const isHovered = hoveredIdx === i;
                return (
                  <g key={i}>
                    <circle
                      cx={ptTotal.x}
                      cy={ptTotal.y}
                      r={isHovered ? 4.5 : 2.5}
                      fill="#f97316"
                      className="transition-all duration-200 cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                    <circle
                      cx={ptAc.x}
                      cy={ptAc.y}
                      r={isHovered ? 3.5 : 2}
                      fill="#10b981"
                      className="transition-all duration-200"
                    />
                  </g>
                );
              })}
            </svg>

            {hoveredIdx !== null && displayEntries[hoveredIdx] && (() => {
              const angle = (2 * Math.PI * hoveredIdx) / n - Math.PI / 2;
              const r = (displayEntries[hoveredIdx].total / maxTotal) * maxR;
              const tx = cx + r * Math.cos(angle);
              const ty = cy + r * Math.sin(angle);
              
              return (
                <div
                  className="absolute bg-stone-900 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg shadow-lg pointer-events-none z-30 whitespace-nowrap border border-stone-800 transition-all duration-100"
                  style={{
                    left: `${tx}px`,
                    top: `${ty - 8}px`,
                    transform: 'translate(-50%, -100%)',
                  }}
                >
                  <div className="text-[9px] text-orange-300 font-extrabold uppercase mb-0.5 capitalize">
                    {cleanTopicName(displayEntries[hoveredIdx].label)}
                  </div>
                  <div className="flex items-center gap-2 text-[9px] font-mono">
                    <span>Tổng: {displayEntries[hoveredIdx].total}</span>
                    <span className="text-stone-450">|</span>
                    <span className="text-emerald-400">AC: {displayEntries[hoveredIdx].ac}</span>
                    <span className="text-stone-400">
                      ({displayEntries[hoveredIdx].total > 0
                        ? ((displayEntries[hoveredIdx].ac / displayEntries[hoveredIdx].total) * 100).toFixed(0)
                        : 0}%)
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="flex-1 flex flex-col justify-start min-w-0 h-full">
            <div className="flex items-center gap-3 mb-3 text-[10px] font-extrabold text-stone-550 uppercase shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-2 rounded-sm bg-orange-500" />
                <span>Tổng lượt nộp</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-2 rounded-sm bg-emerald-500" style={{ opacity: 0.8 }} />
                <span>Đúng (AC)</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[220px] pr-1 scrollbar-thin grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 content-start">
              {displayEntries.map((entry, idx) => {
                const acRate = entry.total > 0 ? (entry.ac / entry.total) * 100 : 0;
                return (
                  <div
                    key={entry.label}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl border transition-all cursor-pointer ${
                      hoveredIdx === idx
                        ? 'bg-orange-50/70 border-orange-200 text-orange-850'
                        : 'bg-stone-50/50 border-stone-100 text-stone-600 hover:bg-stone-100/50'
                    }`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <div className="flex items-center gap-2 capitalize truncate">
                      <div
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: topicColors[idx % topicColors.length] }}
                      />
                      <span className="text-[11px] font-bold truncate capitalize">{cleanTopicName(entry.label)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] font-semibold">
                      <span className="text-emerald-600 font-bold">{entry.ac}</span>
                      <span className="text-stone-300">/</span>
                      <span>{entry.total}</span>
                      <span className={`ml-0.5 font-bold ${acRate > 50 ? 'text-emerald-600' : 'text-amber-600'}`}>
                        ({acRate.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RadarChart;
