import React, { useState } from 'react';

export interface RadarDataPoint {
  label: string;
  mastery: number;
  risk: number;
  subCount?: number;
  highRiskCount?: number;
}

interface Props {
  data: RadarDataPoint[];
  size?: number;
  className?: string;
  onSkillClick?: (skillTag: string) => void;
}

export const RadarChart: React.FC<Props> = ({
  data,
  size = 380,
  className = '',
  onSkillClick,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-stone-400 text-xs italic">
        Chưa có dữ liệu kỹ năng để hiển thị biểu đồ
      </div>
    );
  }

  const center = size / 2;
  const radius = center - 55;
  const total = data.length;
  const angleStep = (Math.PI * 2) / total;

  const levels = [0.25, 0.5, 0.75, 1.0];

  const getCoordinates = (index: number, value: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const r = (value / 100) * radius;
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    };
  };

  const getLabelCoordinates = (index: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const r = radius + 28;
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    };
  };

  const masteryPoints = data
    .map((d, i) => {
      const { x, y } = getCoordinates(i, Math.max(5, d.mastery));
      return `${x},${y}`;
    })
    .join(' ');

  const riskPoints = data
    .map((d, i) => {
      const { x, y } = getCoordinates(i, Math.max(5, d.risk));
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className={`relative flex flex-col items-center select-none ${className}`}>
      <svg width={size} height={size} className="overflow-visible">
        {levels.map((lvl, lIdx) => {
          const pts = Array.from({ length: total })
            .map((_, i) => {
              const { x, y } = getCoordinates(i, lvl * 100);
              return `${x},${y}`;
            })
            .join(' ');
          const isThreshold50 = lvl === 0.5;
          const isThreshold70 = lvl === 0.75;
          return (
            <polygon
              key={lIdx}
              points={pts}
              fill={lIdx === levels.length - 1 ? '#f8fafc' : 'none'}
              stroke={isThreshold50 ? '#f97316' : '#e2e8f0'}
              strokeWidth={isThreshold50 ? '1.5' : '1'}
              strokeDasharray={isThreshold50 ? '4 3' : undefined}
              className="transition-all"
            />
          );
        })}

        {data.map((_, i) => {
          const outer = getCoordinates(i, 100);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={outer.x}
              y2={outer.y}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
          );
        })}

        <text
          x={center + 4}
          y={center - radius * 0.5 + 3}
          fill="#f97316"
          fontSize="9"
          fontWeight="bold"
          className="select-none font-mono"
        >
          Ngưỡng 50%
        </text>
        <text
          x={center + 4}
          y={center - radius * 0.7 + 3}
          fill="#ef4444"
          fontSize="9"
          fontWeight="bold"
          className="select-none font-mono"
        >
          Ngưỡng 70%
        </text>

        <polygon
          points={masteryPoints}
          fill="rgba(59, 130, 246, 0.22)"
          stroke="#3b82f6"
          strokeWidth="2.5"
          className="transition-all duration-300"
        />

        <polygon
          points={riskPoints}
          fill="rgba(249, 115, 22, 0.22)"
          stroke="#f97316"
          strokeWidth="2.5"
          className="transition-all duration-300"
        />

        {data.map((d, i) => {
          const { x, y } = getCoordinates(i, d.mastery);
          const isHovered = hoveredIdx === i;
          return (
            <circle
              key={`m-${i}`}
              cx={x}
              cy={y}
              r={isHovered ? 6 : 4}
              fill="#2563eb"
              stroke="#ffffff"
              strokeWidth="2"
              className="cursor-pointer transition-all duration-150"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSkillClick && onSkillClick(d.label)}
            />
          );
        })}

        {data.map((d, i) => {
          const { x, y } = getCoordinates(i, d.risk);
          const isHovered = hoveredIdx === i;
          return (
            <circle
              key={`r-${i}`}
              cx={x}
              cy={y}
              r={isHovered ? 6 : 4}
              fill="#ea580c"
              stroke="#ffffff"
              strokeWidth="2"
              className="cursor-pointer transition-all duration-150"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSkillClick && onSkillClick(d.label)}
            />
          );
        })}

        {data.map((d, i) => {
          const { x, y } = getLabelCoordinates(i);
          const isHovered = hoveredIdx === i;
          const isLeft = x < center - 15;
          const isRight = x > center + 15;
          const anchor = isLeft ? 'end' : isRight ? 'start' : 'middle';

          const displayLabel = d.label.length > 20 ? d.label.slice(0, 18) + '...' : d.label;

          return (
            <g
              key={`lbl-${i}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSkillClick && onSkillClick(d.label)}
            >
              <text
                x={x}
                y={y}
                textAnchor={anchor}
                dominantBaseline="central"
                fontSize={isHovered ? '11' : '10'}
                fontWeight={isHovered ? '800' : '600'}
                fill={isHovered ? '#0f172a' : '#475569'}
                className="transition-all font-sans"
              >
                {displayLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && data[hoveredIdx] && (
        <div className="absolute top-2 left-2 bg-stone-900/90 text-white text-[11px] px-3 py-2 rounded-xl shadow-lg pointer-events-none backdrop-blur-xs z-20 space-y-1">
          <p className="font-extrabold text-orange-400 border-b border-stone-700 pb-1">
            {data[hoveredIdx].label}
          </p>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-blue-300">
              <span className="w-2 h-2 rounded-full bg-blue-400" />
              Thành thạo (M):
            </span>
            <strong className="font-mono">{data[hoveredIdx].mastery}%</strong>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-orange-300">
              <span className="w-2 h-2 rounded-full bg-orange-400" />
              Rủi ro (R):
            </span>
            <strong className="font-mono">{data[hoveredIdx].risk}%</strong>
          </div>
          {data[hoveredIdx].subCount !== undefined && (
            <p className="text-[10px] text-stone-400 pt-0.5">
              {data[hoveredIdx].subCount} bài nộp trong lớp
            </p>
          )}
        </div>
      )}

      <div className="flex items-center justify-center gap-5 mt-2 text-xs font-bold text-stone-600">
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-md bg-blue-500/30 border-2 border-blue-600" />
          <span>Điểm thành thạo (M)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-md bg-orange-500/30 border-2 border-orange-600" />
          <span>Điểm rủi ro (R)</span>
        </div>
        <div className="flex items-center gap-1.5 text-stone-400">
          <span className="w-4 border-t-2 border-dashed border-orange-400" />
          <span>Mốc 50%</span>
        </div>
      </div>
    </div>
  );
};
