import React, { useState, useRef, useId } from 'react';
import { AlertCircle } from 'lucide-react';
import type { ChartDataPoint, GroupedBarPoint } from '../../utils/dashboardDemoData';

interface BarChartProps {
  title: string;
  data?: ChartDataPoint[];
  groupedData?: GroupedBarPoint[];
  isLoading: boolean;
  dataSource: 'real' | 'mock';
  yAxisLabel?: string;
  orientation?: 'vertical' | 'horizontal';
}

export const BarChart: React.FC<BarChartProps> = ({
  title,
  data = [],
  groupedData,
  isLoading,
  dataSource,
  yAxisLabel = '',
  orientation = 'vertical',
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredSubKey, setHoveredSubKey] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const chartId = useId();

  const width = 750;
  const height = 220;
  const paddingX = 60;
  const paddingY = 25;

  const isGrouped = !!groupedData;
  const hasData = isGrouped ? (groupedData && groupedData.length > 0) : (data && data.length > 0);
  const isEmpty = !hasData;

  const containerMouseMove = (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => {
    if (isEmpty || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleMouseLeave = () => {
    setHoveredIdx(null);
    setHoveredSubKey(null);
    setTooltipPos(null);
  };

  const renderVerticalBars = () => {
    const values = data.map(d => d.value);
    const maxVal = Math.max(...values, 5);
    const valRange = maxVal;

    const barAreaWidth = width - 2 * paddingX;
    const colCount = data.length;
    const colWidth = barAreaWidth / Math.max(1, colCount);

    const rectWidth = Math.max(16, colWidth * 0.55);

    return (
      <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <linearGradient id={`bar-grad-${chartId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--admin-accent)" />
            <stop offset="100%" stopColor="rgba(249, 115, 22, 0.4)" />
          </linearGradient>
        </defs>

        {Array.from({ length: 4 }).map((_, i) => {
          const y = paddingY + (i * (height - 2 * paddingY - 15)) / 3;
          const val = Math.round(maxVal - (i * valRange) / 3);
          return (
            <g key={i} className="opacity-40">
              <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke="rgba(120, 113, 108, 0.2)" strokeWidth="1" />
              <text x={paddingX - 10} y={y + 3} fill="rgba(120, 113, 108, 0.8)" fontSize="18px" fontWeight="bold" fontFamily="monospace" textAnchor="end">
                {val.toLocaleString()}
              </text>
            </g>
          );
        })}

        {data.map((d, index) => {
          const center = paddingX + (index * colWidth) + (colWidth / 2);
          const x = center - (rectWidth / 2);
          const rectHeight = ((d.value) * (height - 2 * paddingY - 15)) / maxVal;
          const y = height - paddingY - 15 - rectHeight;

          return (
            <g
              key={index}
              onMouseEnter={() => setHoveredIdx(index)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={rectWidth}
                height={Math.max(4, rectHeight)}
                fill={hoveredIdx === index ? 'var(--admin-accent-hover)' : `url(#bar-grad-${chartId})`}
                rx="5"
                ry="5"
                className="transition-all duration-300"
              />
              <text
                x={center}
                y={height - paddingY + 12}
                fill="rgba(120, 113, 108, 0.9)"
                fontSize="16px"
                fontWeight="bold"
                textAnchor="middle"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const renderHorizontalBars = () => {
    const values = data.map(d => d.value);
    const maxVal = Math.max(...values, 100);

    const barAreaHeight = height - 2 * paddingY;
    const rowCount = data.length;
    const rowHeight = barAreaHeight / Math.max(1, rowCount);

    const rectHeight = Math.max(10, rowHeight * 0.45);

    const paddingLeft = 140;
    const barAreaWidth = width - paddingLeft - 50;

    return (
      <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <linearGradient id={`hbar-grad-${chartId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(249, 115, 22, 0.5)" />
            <stop offset="100%" stopColor="var(--admin-accent)" />
          </linearGradient>
        </defs>

        {data.map((d, index) => {
          const centerY = paddingY + (index * rowHeight) + (rowHeight / 2);
          const y = centerY - (rectHeight / 2);
          const rectWidth = (d.value * barAreaWidth) / maxVal;

          return (
            <g
              key={index}
              onMouseEnter={() => setHoveredIdx(index)}
              className="cursor-pointer"
            >
              <text
                x={paddingLeft - 10}
                y={centerY + 3}
                fill="rgba(28, 25, 23, 0.9)"
                fontSize="16px"
                fontWeight="bold"
                textAnchor="end"
                className="truncate w-[120px] select-none"
              >
                {d.label}
              </text>

              <rect
                x={paddingLeft}
                y={y}
                width={barAreaWidth}
                height={rectHeight}
                fill="rgba(120, 113, 108, 0.05)"
                rx="3.5"
                ry="3.5"
              />

              <rect
                x={paddingLeft}
                y={y}
                width={Math.max(4, rectWidth)}
                height={rectHeight}
                fill={hoveredIdx === index ? 'var(--admin-accent-hover)' : `url(#hbar-grad-${chartId})`}
                rx="3.5"
                ry="3.5"
                className="transition-all duration-300"
              />

              <text
                x={paddingLeft + rectWidth + 8}
                y={centerY + 3}
                fill="var(--admin-accent)"
                fontSize="17px"
                fontWeight="bold"
                fontFamily="monospace"
              >
                {d.value.toLocaleString()}{yAxisLabel.toLowerCase() === 'ms' ? 'ms' : yAxisLabel.toLowerCase() === '%' ? '%' : ''}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const renderGroupedBars = () => {
    if (!groupedData) return null;
    const maxVal = 100;

    const barAreaWidth = width - 2 * paddingX;
    const groupCount = groupedData.length;
    const groupWidth = barAreaWidth / Math.max(1, groupCount);

    const subBarWidth = 14;
    const subBarSpacing = 4;

    return (
      <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${width} ${height}`}>
        {Array.from({ length: 5 }).map((_, i) => {
          const y = paddingY + (i * (height - 2 * paddingY - 15)) / 4;
          const val = 100 - i * 25;
          return (
            <g key={i} className="opacity-40">
              <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke="rgba(120, 113, 108, 0.2)" strokeWidth="1" />
              <text x={paddingX - 10} y={y + 3} fill="rgba(120, 113, 108, 0.8)" fontSize="18px" fontWeight="bold" fontFamily="monospace" textAnchor="end">
                {val}%
              </text>
            </g>
          );
        })}

        {groupedData.map((group, index) => {
          const groupCenter = paddingX + (index * groupWidth) + (groupWidth / 2);
          const subKeys = [
            { key: 'ac', name: 'Accepted (AC)', value: group.values.ac, color: '#10b981' },
            { key: 'wa', name: 'Wrong Answer (WA)', value: group.values.wa, color: '#ef4444' },
            { key: 'tle', name: 'Time Limit (TLE)', value: group.values.tle, color: '#f59e0b' },
          ];

          const totalWidth = 3 * subBarWidth + 2 * subBarSpacing;
          const startX = groupCenter - (totalWidth / 2);

          return (
            <g key={index}>
              {subKeys.map((sub, sIdx) => {
                const x = startX + sIdx * (subBarWidth + subBarSpacing);
                const rectHeight = (sub.value * (height - 2 * paddingY - 15)) / maxVal;
                const y = height - paddingY - 15 - rectHeight;

                const isHovered = hoveredIdx === index && hoveredSubKey === sub.key;

                return (
                  <rect
                    key={sub.key}
                    x={x}
                    y={y}
                    width={subBarWidth}
                    height={Math.max(4, rectHeight)}
                    fill={isHovered ? 'var(--admin-accent-hover)' : sub.color}
                    rx="3"
                    ry="3"
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => {
                      setHoveredIdx(index);
                      setHoveredSubKey(sub.key);
                    }}
                  />
                );
              })}

              <text
                x={groupCenter}
                y={height - paddingY + 12}
                fill="rgba(120, 113, 108, 0.9)"
                fontSize="16px"
                fontWeight="bold"
                textAnchor="middle"
              >
                {group.label}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={containerMouseMove}
      onMouseLeave={handleMouseLeave}
      className="light-glass-card p-5 bg-white/70 shadow-sm chart-card space-y-3 flex flex-col justify-between h-[300px] relative overflow-hidden transition-shadow hover:shadow-md"
    >
      <div className="flex justify-between items-center shrink-0 border-b border-stone-100 pb-2">
        <h4 className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">{title}</h4>
        <div className="flex items-center gap-2">
          {dataSource === 'mock' && (
            <span className="px-2 py-0.5 rounded-full text-[8px] font-bold bg-amber-50 border border-amber-250 text-amber-700 select-none">
              Dữ liệu demo
            </span>
          )}
          {yAxisLabel && <span className="text-[9px] font-semibold text-stone-400">{yAxisLabel}</span>}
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
        <div className="flex-1 min-h-0 w-full relative mt-2">
          {isGrouped
            ? renderGroupedBars()
            : orientation === 'horizontal'
              ? renderHorizontalBars()
              : renderVerticalBars()}

          {tooltipPos && hoveredIdx !== null && (
            <div
              className="absolute bg-stone-900 text-white text-sm font-bold px-2.5 py-1.5 rounded-lg shadow-lg pointer-events-none z-30 transition-transform -translate-x-1/2 -translate-y-full flex flex-col gap-0.5 border border-stone-850"
              style={{
                top: `${tooltipPos.y - 12}px`,
                left: `${tooltipPos.x}px`,
              }}
            >
              {isGrouped && groupedData ? (
                (() => {
                  const item = groupedData[hoveredIdx];
                  const subKeyNames: Record<string, string> = { ac: 'Accepted (AC)', wa: 'Wrong Answer (WA)', tle: 'Time Limit (TLE)' };
                  const subVal = hoveredSubKey === 'ac' ? item.values.ac : hoveredSubKey === 'wa' ? item.values.wa : item.values.tle;
                  return (
                    <>
                      <span className="text-[11px] text-stone-400 font-semibold">{item.label}</span>
                      <span className="text-white">
                        {subKeyNames[hoveredSubKey || '']}: {subVal}%
                      </span>
                    </>
                  );
                })()
              ) : data && data[hoveredIdx] ? (
                <>
                  <span className="text-[11px] text-stone-400 font-semibold">{data[hoveredIdx].label}</span>
                  <span className="text-white">
                    {data[hoveredIdx].value.toLocaleString()} {yAxisLabel.toLowerCase() || 'lượng'}
                  </span>
                </>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface ScoreDistributionHistogramProps {
  data: {
    bins: Array<{ label: string; value: number }>;
    stats?: { highest?: number; average?: number; median?: number };
  };
  isLoading?: boolean;
}

export const ScoreDistributionHistogram: React.FC<ScoreDistributionHistogramProps> = ({ data, isLoading = false }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const chartData = data?.bins || [];
  const stats = data?.stats || { highest: 0, average: 0, median: 0 };

  const values = chartData.map(d => d.value);
  const maxVal = Math.max(...values, 5);
  const width = 750;
  const height = 170;
  const paddingX = 45;
  const paddingY = 16;
  const barAreaWidth = width - 2 * paddingX;
  const colCount = Math.max(1, chartData.length);
  const colWidth = barAreaWidth / colCount;
  const rectWidth = Math.max(22, colWidth * 0.45);

  const containerMouseMove = (e: React.MouseEvent<HTMLDivElement, MouseEvent>) => {
    if (chartData.length === 0 || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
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
      onMouseMove={containerMouseMove}
      onMouseLeave={handleMouseLeave}
      className="light-glass-card p-4 bg-white/70 shadow-sm chart-card flex flex-col justify-between h-[290px] max-h-[290px] relative overflow-hidden transition-shadow hover:shadow-md select-none"
    >
      <div className="flex justify-between items-center shrink-0 border-b border-stone-100 pb-1.5">
        <div>
          <h4 className="text-[11.5px] font-extrabold text-stone-600 uppercase tracking-wider">Phân bố Dải Điểm số</h4>
          <p className="text-[9.5px] text-stone-400 font-semibold uppercase tracking-wider">Score Distribution (IOI/Olympic)</p>
        </div>
        <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-stone-600">
          <span className="bg-amber-50 border border-amber-200 text-amber-700 px-1.5 py-0.5 rounded">
            Cao nhất: <strong>{stats.highest || 0}đ</strong>
          </span>
          <span className="bg-blue-50 border border-blue-200 text-blue-700 px-1.5 py-0.5 rounded">
            Điểm TB: <strong>{stats.average || 0}đ</strong>
          </span>
          <span className="bg-purple-50 border border-purple-200 text-purple-700 px-1.5 py-0.5 rounded">
            Trung vị: <strong>{stats.median || 0}đ</strong>
          </span>
        </div>
      </div>

      {isLoading ? (
        <div className="flex-1 flex flex-col justify-center items-center py-4 gap-2">
          <div className="w-5 h-5 border-2 border-stone-200 border-t-orange-500 rounded-full animate-spin" />
          <span className="text-[10px] text-stone-400 font-semibold">Đang nạp số liệu...</span>
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-stone-200 rounded-xl bg-stone-50/50 p-3 mt-1">
          <AlertCircle className="w-4 h-4 text-stone-300 mb-1" />
          <span className="text-[10px] text-stone-400 font-bold">Không có dữ liệu</span>
        </div>
      ) : (
        <div className="flex-1 min-h-0 w-full relative mt-1">
          <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${width} ${height}`}>
            <defs>
              <linearGradient id="score-bar-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--admin-accent)" />
                <stop offset="100%" stopColor="rgba(249, 115, 22, 0.4)" />
              </linearGradient>
            </defs>

            {Array.from({ length: 4 }).map((_, i) => {
              const y = paddingY + (i * (height - 2 * paddingY - 15)) / 3;
              const val = Math.round(maxVal - (i * maxVal) / 3);
              return (
                <g key={i} className="opacity-40">
                  <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke="rgba(120, 113, 108, 0.2)" strokeWidth="1" />
                  <text x={paddingX - 10} y={y + 3} fill="rgba(120, 113, 108, 0.8)" fontSize="14px" fontWeight="bold" fontFamily="monospace" textAnchor="end">
                    {val.toLocaleString()}
                  </text>
                </g>
              );
            })}

            {chartData.map((d, index) => {
              const center = paddingX + (index * colWidth) + (colWidth / 2);
              const x = center - (rectWidth / 2);
              const rectHeight = ((d.value) * (height - 2 * paddingY - 15)) / maxVal;
              const y = height - paddingY - 15 - rectHeight;
              const isHovered = hoveredIdx === index;

              return (
                <g 
                  key={index}
                  onMouseEnter={() => setHoveredIdx(index)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width={rectWidth}
                    height={Math.max(4, rectHeight)}
                    fill={isHovered ? 'var(--admin-accent-hover)' : 'url(#score-bar-grad)'}
                    rx="4"
                    ry="4"
                    className="transition-all duration-300"
                  />
                  <text
                    x={center}
                    y={height - paddingY + 10}
                    fill={isHovered ? 'var(--admin-accent)' : 'rgba(120, 113, 108, 0.9)'}
                    fontSize="13.5px"
                    fontWeight="bold"
                    textAnchor="middle"
                    className="transition-colors duration-200"
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {tooltipPos && hoveredIdx !== null && chartData[hoveredIdx] && (
            <div
              className="absolute bg-stone-900 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-xl pointer-events-none z-30 transition-transform -translate-x-1/2 -translate-y-full flex flex-col gap-0.5 border border-stone-800"
              style={{
                top: `${tooltipPos.y - 12}px`,
                left: `${tooltipPos.x}px`,
              }}
            >
              <span className="text-[10px] text-stone-400 font-extrabold uppercase tracking-wider">
                Dải điểm: {chartData[hoveredIdx].label}
              </span>
              <span className="text-white font-black text-sm">
                {chartData[hoveredIdx].value} thí sinh
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default BarChart;
