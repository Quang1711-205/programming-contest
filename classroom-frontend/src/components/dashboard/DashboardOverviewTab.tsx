import React, { useState, useMemo, useEffect } from 'react';
import {
  Users, Activity, Trophy, Server, BarChart2, BookOpen, FileText, CheckCircle, ArrowUpRight, ArrowDownRight, Layers, ChevronDown, Sparkles, Filter, Code2, Search, X
} from 'lucide-react';
import { dashboardAnalyticsService } from '../../services/dashboardAnalyticsService';

interface DashboardOverviewTabProps {
  dashboardOverview: any;
  isLoading: boolean;
  apiReachability: 'checking' | 'online' | 'offline';
}

interface MultiSeriesChartProps {
  data: {
    label: string;
    displayLabel?: string;
    fullDate?: string;
    practice: number;
    practiceAc?: number;
    contest: number;
    contestAc?: number;
    total: number;
    totalAc?: number;
  }[];
  height?: number;
}

type GranularityMode = 'auto' | 'daily' | 'weekly' | 'monthly';

const formatCategoryName = (raw: string): string => {
  if (!raw || raw === 'Chưa phân loại') return 'Chưa phân loại';
  const nameMap: Record<string, string> = {
    divide_conquer_searching: 'Tìm kiếm & Chia để trị',
    programming_cpp: 'Lập trình C++ cơ bản',
    array_string_techniques: 'Mảng, Chuỗi & Con trỏ',
    greedy_ternary_search: 'Giải thuật Tham ăn (Greedy)',
    linear_data_structures: 'Cấu trúc dữ liệu Tuyến tính',
    graph_algorithms: 'Thuật toán Đồ thị',
    dynamic_programming: 'Quy hoạch động (DP)',
    math_number_theory: 'Toán học & Lý thuyết số',
    tree_data_structures: 'Cấu trúc dữ liệu Cây',
    sorting_searching: 'Sắp xếp & Tìm kiếm',
  };
  return nameMap[raw] || raw.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
};

type SeriesFilterMode = 'all' | 'practice' | 'contest';

const MultiSeriesAreaChart: React.FC<MultiSeriesChartProps> = ({ data, height = 240 }) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [granularity, setGranularity] = useState<GranularityMode>('auto');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilterMode>('all');

  const availableMonths = useMemo(() => {
    if (!data || data.length === 0) return [];
    const set = new Set<string>();
    data.forEach(item => {
      if (item.label && item.label.includes('-')) {
        const parts = item.label.split('-');
        if (parts.length >= 2) {
          set.add(`${parts[0]}-${parts[1]}`);
        }
      }
    });
    const months = Array.from(set).sort();
    return months.map(m => {
      const parts = m.split('-');
      const monthNum = parseInt(parts[1], 10);
      return {
        key: m,
        label: `Tháng ${monthNum}/${parts[0].slice(2)}`,
      };
    });
  }, [data]);

  const filteredRawData = useMemo(() => {
    if (!data || data.length === 0) return [];
    if (selectedMonth === 'all') return data;
    return data.filter(item => item.label && item.label.startsWith(selectedMonth));
  }, [data, selectedMonth]);

  const activeGranularity = useMemo(() => {
    if (granularity !== 'auto') return granularity;
    if (!filteredRawData || filteredRawData.length === 0) return 'daily';
    if (filteredRawData.length <= 31) return 'daily';
    if (filteredRawData.length <= 120) return 'weekly';
    return 'monthly';
  }, [granularity, filteredRawData]);

  const aggregatedData = useMemo(() => {
    if (!filteredRawData || filteredRawData.length === 0) return [];

    if (activeGranularity === 'daily') {
      return filteredRawData.map(item => {
        const parts = item.label?.split('-') ?? [];
        let displayLabel = item.label;
        if (parts.length === 3) {
          displayLabel = selectedMonth !== 'all' ? `${parts[2]}` : `${parts[2]}/${parts[1]}`;
        }
        return {
          ...item,
          displayLabel,
          fullDate: item.label,
        };
      });
    }

    if (activeGranularity === 'monthly') {
      const monthMap = new Map<string, { label: string; displayLabel: string; fullDate: string; practice: number; practiceAc: number; contest: number; contestAc: number; total: number; totalAc: number }>();
      filteredRawData.forEach(item => {
        const parts = item.label?.split('-') ?? [];
        const monthKey = parts.length >= 2 ? `${parts[0]}-${parts[1]}` : item.label;
        const displayLabel = parts.length >= 2 ? `Thg ${parseInt(parts[1], 10)}/${parts[0].slice(2)}` : monthKey;

        const existing = monthMap.get(monthKey);
        if (existing) {
          existing.practice += item.practice;
          existing.practiceAc += (item.practiceAc ?? 0);
          existing.contest += item.contest;
          existing.contestAc += (item.contestAc ?? 0);
          existing.total += item.total;
          existing.totalAc += (item.totalAc ?? 0);
        } else {
          monthMap.set(monthKey, {
            label: item.label,
            displayLabel,
            fullDate: monthKey,
            practice: item.practice,
            practiceAc: item.practiceAc ?? 0,
            contest: item.contest,
            contestAc: item.contestAc ?? 0,
            total: item.total,
            totalAc: item.totalAc ?? 0,
          });
        }
      });
      return Array.from(monthMap.values());
    }

    if (activeGranularity === 'weekly') {
      const weekBuckets: { label: string; displayLabel: string; fullDate: string; practice: number; practiceAc: number; contest: number; contestAc: number; total: number; totalAc: number }[] = [];
      const bucketSize = 7;
      for (let i = 0; i < filteredRawData.length; i += bucketSize) {
        const chunk = filteredRawData.slice(i, i + bucketSize);
        const startParts = chunk[0].label?.split('-') ?? [];
        const endParts = chunk[chunk.length - 1].label?.split('-') ?? [];
        
        let displayLabel = chunk[0].label;
        if (startParts.length === 3 && endParts.length === 3) {
          displayLabel = `${startParts[2]}/${startParts[1]} - ${endParts[2]}/${endParts[1]}`;
        }

        const pSum = chunk.reduce((acc, curr) => acc + curr.practice, 0);
        const pAcSum = chunk.reduce((acc, curr) => acc + (curr.practiceAc ?? 0), 0);
        const cSum = chunk.reduce((acc, curr) => acc + curr.contest, 0);
        const cAcSum = chunk.reduce((acc, curr) => acc + (curr.contestAc ?? 0), 0);

        weekBuckets.push({
          label: chunk[0].label,
          displayLabel,
          fullDate: displayLabel,
          practice: pSum,
          practiceAc: pAcSum,
          contest: cSum,
          contestAc: cAcSum,
          total: pSum + cSum,
          totalAc: pAcSum + cAcSum,
        });
      }
      return weekBuckets;
    }

    return filteredRawData;
  }, [filteredRawData, activeGranularity, selectedMonth]);

  const xAxisTicks = useMemo(() => {
    if (!aggregatedData || aggregatedData.length === 0) return [];
    const len = aggregatedData.length;
    if (len <= 7) {
      return aggregatedData.map((_, i) => i);
    }
    const targetCount = 7;
    const ticks: number[] = [];
    for (let i = 0; i < targetCount; i++) {
      const idx = Math.round((i * (len - 1)) / (targetCount - 1));
      if (ticks.length === 0 || ticks[ticks.length - 1] !== idx) {
        ticks.push(idx);
      }
    }
    return ticks;
  }, [aggregatedData]);

  if (!aggregatedData || aggregatedData.length === 0) {
    return <div className="h-full flex items-center justify-center text-xs text-stone-400">Chưa có dữ liệu trong khoảng này</div>;
  }

  const rawMax = Math.max(
    ...aggregatedData.map(x => {
      if (seriesFilter === 'practice') return x.practice;
      if (seriesFilter === 'contest') return x.contest;
      return Math.max(x.practice, x.contest, x.total);
    }),
    1
  );
  const maxVal = Math.ceil(rawMax * 1.2);
  const width = 720;
  
  const paddingLeft = 40;
  const paddingRight = 20;
  const paddingTop = 25;
  const paddingBottom = 35;

  const pPoints = aggregatedData.map((d, i) => {
    const x = paddingLeft + (i * (width - paddingLeft - paddingRight)) / Math.max(aggregatedData.length - 1, 1);
    const y = height - paddingBottom - (d.practice / maxVal) * (height - paddingTop - paddingBottom);
    return { x, y };
  });

  const cPoints = aggregatedData.map((d, i) => {
    const x = paddingLeft + (i * (width - paddingLeft - paddingRight)) / Math.max(aggregatedData.length - 1, 1);
    const y = height - paddingBottom - (d.contest / maxVal) * (height - paddingTop - paddingBottom);
    return { x, y };
  });

  const generatePath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const curr = pts[i];
      const next = pts[i + 1];
      const cpX1 = curr.x + (next.x - curr.x) / 2;
      const cpY1 = curr.y;
      const cpX2 = curr.x + (next.x - curr.x) / 2;
      const cpY2 = next.y;
      d += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${next.x} ${next.y}`;
    }
    return d;
  };

  const pPathD = generatePath(pPoints);
  const cPathD = generatePath(cPoints);

  const pAreaD = pPoints.length > 0
    ? `${pPathD} L ${pPoints[pPoints.length - 1].x} ${height - paddingBottom} L ${pPoints[0].x} ${height - paddingBottom} Z`
    : '';

  const cAreaD = cPoints.length > 0
    ? `${cPathD} L ${cPoints[cPoints.length - 1].x} ${height - paddingBottom} L ${cPoints[0].x} ${height - paddingBottom} Z`
    : '';

  const showDots = aggregatedData.length <= 31;
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  const isRightEdge = hoveredIndex !== null && hoveredIndex >= aggregatedData.length - 3;
  const isLeftEdge = hoveredIndex !== null && hoveredIndex <= 1;
  const tooltipTransform = isRightEdge
    ? 'translate(-100%, -100%)'
    : isLeftEdge
    ? 'translate(0%, -100%)'
    : 'translate(-50%, -100%)';

  const activeY = hoveredIndex !== null
    ? (seriesFilter === 'practice'
        ? pPoints[hoveredIndex]?.y
        : seriesFilter === 'contest'
        ? cPoints[hoveredIndex]?.y
        : Math.min(pPoints[hoveredIndex]?.y ?? 0, cPoints[hoveredIndex]?.y ?? 0))
    : 0;

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
          {[
            { id: 'all', label: 'Tất cả (Kết hợp)' },
            { id: 'practice', label: 'Ôn luyện tự do', color: 'bg-indigo-600' },
            { id: 'contest', label: 'Kỳ thi IOI', color: 'bg-sky-400' },
          ].map((filter) => (
            <button
              key={filter.id}
              onClick={() => setSeriesFilter(filter.id as SeriesFilterMode)}
              className={`flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-lg transition-all cursor-pointer ${
                seriesFilter === filter.id
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs border border-stone-200/60 dark:border-stone-700'
                  : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
              }`}
            >
              {filter.color && (
                <div
                  className={`w-2.5 h-2.5 rounded-full ${filter.color} ${
                    seriesFilter !== 'all' && seriesFilter !== filter.id ? 'opacity-40' : ''
                  }`}
                />
              )}
              <span>{filter.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {availableMonths.length > 1 && (
            <div className="relative inline-flex items-center">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="appearance-none bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700/80 text-stone-700 dark:text-stone-200 font-bold text-xs pl-3 pr-7 py-1 rounded-xl border border-stone-200/60 dark:border-stone-700 cursor-pointer shadow-xs transition-all outline-none"
              >
                <option value="all">Tất cả tháng ({availableMonths.length} tháng)</option>
                {availableMonths.map(m => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-2 pointer-events-none" />
            </div>
          )}

          <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
            {[
              { id: 'auto', label: 'Tự động' },
              { id: 'daily', label: 'Ngày' },
              { id: 'weekly', label: 'Tuần' },
              { id: 'monthly', label: 'Tháng' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setGranularity(tab.id as GranularityMode)}
                className={`text-xs font-extrabold px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  granularity === tab.id
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs'
                    : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 w-full relative min-h-[190px]">
        <svg className="w-full h-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id="practiceGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="contestGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
            </linearGradient>
            
            <filter id="glow-indigo" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <filter id="glow-sky" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {yTicks.map((ratio, idx) => {
            const y = paddingTop + ratio * (height - paddingTop - paddingBottom);
            return (
              <line
                key={idx}
                x1={paddingLeft}
                y1={y}
                x2={width - paddingRight}
                y2={y}
                stroke="rgba(120, 120, 120, 0.07)"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
            );
          })}

          {yTicks.map((ratio, idx) => {
            const val = Math.round(ratio * maxVal);
            const y = height - paddingBottom - ratio * (height - paddingTop - paddingBottom);
            return (
              <text
                key={idx}
                x={paddingLeft - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-stone-400 dark:fill-stone-500 font-bold text-[8px] select-none"
              >
                {val}
              </text>
            );
          })}

          {xAxisTicks.map((idx) => {
            const p = pPoints[idx];
            if (!p) return null;
            const isFirst = idx === 0;
            const isLast = idx === aggregatedData.length - 1;
            const textAnchor = isFirst ? 'start' : isLast ? 'end' : 'middle';
            const displayLabel = aggregatedData[idx]?.displayLabel ?? '';

            return (
              <text
                key={idx}
                x={p.x}
                y={height - 10}
                textAnchor={textAnchor}
                className="fill-stone-400 dark:fill-stone-500 font-bold text-[8px] select-none"
              >
                {displayLabel}
              </text>
            );
          })}

          <line
            x1={paddingLeft}
            y1={height - paddingBottom}
            x2={width - paddingRight}
            y2={height - paddingBottom}
            stroke="rgba(120, 120, 120, 0.15)"
            strokeWidth="1"
          />
          <line
            x1={paddingLeft}
            y1={paddingTop}
            x2={paddingLeft}
            y2={height - paddingBottom}
            stroke="rgba(120, 120, 120, 0.15)"
            strokeWidth="1"
          />

          {hoveredIndex !== null && (
            <line
              x1={pPoints[hoveredIndex].x}
              y1={paddingTop}
              x2={pPoints[hoveredIndex].x}
              y2={height - paddingBottom}
              stroke="#6366f1"
              strokeWidth="1.5"
              strokeDasharray="3 3"
              className="opacity-60"
            />
          )}

          {(seriesFilter === 'all' || seriesFilter === 'practice') && (
            <>
              <path d={pAreaD} fill="url(#practiceGrad)" className="transition-all duration-300" />
              <path d={pPathD} fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" filter="url(#glow-indigo)" />
            </>
          )}

          {(seriesFilter === 'all' || seriesFilter === 'contest') && (
            <>
              <path d={cAreaD} fill="url(#contestGrad)" className="transition-all duration-300" />
              <path d={cPathD} fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" filter="url(#glow-sky)" />
            </>
          )}

          {(seriesFilter === 'all' || seriesFilter === 'practice') &&
            pPoints.map((p, idx) => (
              <circle
                key={`p-${idx}`}
                cx={p.x}
                cy={p.y}
                r={showDots ? 3.5 : 4}
                fill="#ffffff"
                stroke="#4f46e5"
                strokeWidth="2"
                className={`${showDots ? 'hover:r-5' : 'opacity-0 hover:opacity-100'} transition-all duration-200`}
              />
            ))}

          {(seriesFilter === 'all' || seriesFilter === 'contest') &&
            cPoints.map((p, idx) => (
              <circle
                key={`c-${idx}`}
                cx={p.x}
                cy={p.y}
                r={showDots ? 3.5 : 4}
                fill="#ffffff"
                stroke="#38bdf8"
                strokeWidth="2"
                className={`${showDots ? 'hover:r-5' : 'opacity-0 hover:opacity-100'} transition-all duration-200`}
              />
            ))}

          {pPoints.map((p, idx) => {
            const bandWidth = (width - paddingLeft - paddingRight) / Math.max(aggregatedData.length - 1, 1);
            const startX = p.x - bandWidth / 2;
            return (
              <rect
                key={idx}
                x={startX}
                y={paddingTop}
                width={bandWidth}
                height={height - paddingTop - paddingBottom}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
              />
            );
          })}
        </svg>

        {hoveredIndex !== null && aggregatedData[hoveredIndex] && (() => {
          const item = aggregatedData[hoveredIndex];
          const pCount = item.practice;
          const pAc = item.practiceAc ?? 0;
          const pRate = pCount > 0 ? (pAc / pCount * 100 % 1 === 0 ? (pAc / pCount * 100).toFixed(0) : (pAc / pCount * 100).toFixed(1)) : '0';

          const cCount = item.contest;
          const cAc = item.contestAc ?? 0;
          const cRate = cCount > 0 ? (cAc / cCount * 100 % 1 === 0 ? (cAc / cCount * 100).toFixed(0) : (cAc / cCount * 100).toFixed(1)) : '0';

          return (
            <div
              className="absolute z-20 bg-stone-900/95 backdrop-blur-md text-white text-[10px] p-3 rounded-2xl shadow-xl border border-stone-800 pointer-events-none transition-all duration-75 min-w-[210px]"
              style={{
                left: `${(pPoints[hoveredIndex].x / width) * 100}%`,
                top: `${(activeY / height) * 100 - 10}%`,
                transform: tooltipTransform,
              }}
            >
              <div className="text-[9px] text-stone-400 font-bold mb-2 border-b border-stone-800 pb-1.5 flex justify-between items-center">
                <span>{item.fullDate || item.displayLabel}</span>
                <span className="text-amber-300 font-extrabold">
                  {seriesFilter === 'practice'
                    ? `${pCount} nộp (${pAc} AC)`
                    : seriesFilter === 'contest'
                    ? `${cCount} nộp (${cAc} AC)`
                    : `${item.total} nộp (${(pAc + cAc)} AC)`}
                </span>
              </div>

              <div className="space-y-2">
                {(seriesFilter === 'all' || seriesFilter === 'practice') && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                      <span className="text-stone-300 font-medium truncate">Ôn luyện:</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-extrabold text-indigo-400">{pCount}</span>
                      <span className="text-[9px] font-extrabold text-emerald-400 bg-emerald-950/80 border border-emerald-800/80 px-1.5 py-0.2 rounded-md">
                        {pAc} AC ({pRate}%)
                      </span>
                    </div>
                  </div>
                )}

                {(seriesFilter === 'all' || seriesFilter === 'contest') && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
                      <span className="text-stone-300 font-medium truncate">Kỳ thi IOI:</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-extrabold text-sky-300">{cCount}</span>
                      <span className="text-[9px] font-extrabold text-emerald-400 bg-emerald-950/80 border border-emerald-800/80 px-1.5 py-0.2 rounded-md">
                        {cAc} AC ({cRate}%)
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};

const VerdictDonutChart: React.FC<{ result: any }> = ({ result }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalSubs = result?.verdictDistribution?.total ?? 0;

  const verdictData = [
    { code: 'AC', label: 'Chấp nhận (AC)', key: 'ac', color: '#10b981', percent: result?.verdictDistribution?.ac ?? 0 },
    { code: 'WA', label: 'Sai kết quả (WA)', key: 'wa', color: '#ef4444', percent: result?.verdictDistribution?.wa ?? 0 },
    { code: 'TLE', label: 'Quá thời gian (TLE)', key: 'tle', color: '#f59e0b', percent: result?.verdictDistribution?.tle ?? 0 },
    { code: 'RE/Khác', label: 'Lỗi bộ nhớ / Khác', key: 're', color: '#a855f7', percent: (result?.verdictDistribution?.re ?? 0) + (result?.verdictDistribution?.ce ?? 0) + (result?.verdictDistribution?.mle ?? 0) },
  ].map(item => ({
    ...item,
    count: Math.round((item.percent / 100) * totalSubs),
  }));

  const radius = 65;
  const circumference = 2 * Math.PI * radius;

  let accumulatedPercent = 0;
  const slices = verdictData.map((item, idx) => {
    const strokeDasharray = `${(item.percent / 100) * circumference} ${circumference}`;
    const strokeDashoffset = -((accumulatedPercent / 100) * circumference);
    
    const startAngle = (accumulatedPercent / 100) * 360 - 90;
    const endAngle = ((accumulatedPercent + item.percent) / 100) * 360 - 90;
    const midAngle = (startAngle + endAngle) / 2;
    const rad = (midAngle * Math.PI) / 180;
    
    const tooltipX = 80 + 85 * Math.cos(rad);
    const tooltipY = 80 + 85 * Math.sin(rad);

    accumulatedPercent += item.percent;

    return {
      ...item,
      idx,
      strokeDasharray,
      strokeDashoffset,
      tooltipX,
      tooltipY,
    };
  });

  const activeItem = hoveredIdx !== null ? verdictData[hoveredIdx] : null;

  return (
    <div className="flex flex-col items-center justify-between h-full">
      <div className="relative w-48 h-48 my-1 flex items-center justify-center">
        <svg className="w-full h-full transform -rotate-90 overflow-visible" viewBox="0 0 160 160">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="transparent"
            stroke="rgba(120, 120, 120, 0.08)"
            strokeWidth="20"
          />
          {slices.map((item) => {
            if (item.percent <= 0) return null;
            const isHovered = hoveredIdx === item.idx;
            const isAnyHovered = hoveredIdx !== null;

            return (
              <circle
                key={item.idx}
                cx="80"
                cy="80"
                r={radius}
                fill="transparent"
                stroke={item.color}
                strokeWidth={isHovered ? 24 : 20}
                strokeDasharray={item.strokeDasharray}
                strokeDashoffset={item.strokeDashoffset}
                strokeLinecap="round"
                opacity={isAnyHovered ? (isHovered ? 1 : 0.45) : 1}
                className="transition-all duration-300 cursor-pointer"
                onMouseEnter={() => setHoveredIdx(item.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none transition-all duration-200">
          {activeItem ? (
            <div className="animate-in fade-in zoom-in-95 duration-150">
              <span className="text-xl font-black tracking-tight" style={{ color: activeItem.color }}>
                {activeItem.code}
              </span>
              <span className="text-[9px] font-extrabold text-stone-400 dark:text-stone-500 uppercase tracking-wider block mt-0.5">
                {activeItem.count.toLocaleString()} lượt nộp ({activeItem.percent}%)
              </span>
            </div>
          ) : (
            <div className="animate-in fade-in duration-200">
              <span className="text-2xl font-black text-stone-800 dark:text-white tracking-tight">
                {totalSubs.toLocaleString()}
              </span>
              <span className="text-[9px] font-bold text-stone-400 uppercase tracking-widest mt-0.5 block">
                Tổng lượt nộp
              </span>
            </div>
          )}
        </div>

        {hoveredIdx !== null && slices[hoveredIdx] && (
          <div
            className="absolute z-20 bg-stone-900/95 backdrop-blur-md text-white px-2.5 py-1 rounded-xl shadow-xl border border-stone-800 pointer-events-none whitespace-nowrap animate-in fade-in zoom-in-95 duration-150 flex items-center gap-1.5"
            style={{
              left: `${(slices[hoveredIdx].tooltipX / 160) * 100}%`,
              top: `${(slices[hoveredIdx].tooltipY / 160) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: slices[hoveredIdx].color }} />
            <span className="text-[10px] font-bold">
              {slices[hoveredIdx].label}: <span className="font-black text-amber-300">{slices[hoveredIdx].count.toLocaleString()}</span> lượt nộp
            </span>
          </div>
        )}
      </div>

      <div className="w-full space-y-1.5 mt-2 pt-3 border-t border-stone-100 dark:border-stone-800">
        {verdictData.map((item, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={idx}
              className={`flex items-center justify-between text-[11px] p-1.5 rounded-xl transition-all duration-200 cursor-pointer ${
                isHovered ? 'bg-stone-100 dark:bg-stone-800/80 shadow-xs scale-[1.02]' : 'hover:bg-stone-50 dark:hover:bg-stone-850/40'
              }`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-2.5 h-2.5 rounded-full shrink-0 transition-transform duration-200" style={{ backgroundColor: item.color, transform: isHovered ? 'scale(1.25)' : 'scale(1)' }} />
                <span className={`font-bold transition-colors ${isHovered ? 'text-stone-900 dark:text-white' : 'text-stone-700 dark:text-stone-300'} truncate`}>
                  {item.label}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                <span className="text-[10px] text-stone-400 font-semibold">{item.count.toLocaleString()}</span>
                <span className="font-black text-stone-800 dark:text-stone-200 text-xs w-9 text-right" style={{ color: isHovered ? item.color : undefined }}>
                  {item.percent}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const TopicRadarChart: React.FC<{
  categories: { category: string; submissions: number }[];
  acRates: { category: string; acRate: number; total: number }[];
}> = ({ categories, acRates }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [radarFilter, setRadarFilter] = useState<'most_submitted' | 'highest_ac' | 'lowest_ac'>('most_submitted');
  const [activeLayer, setActiveLayer] = useState<'both' | 'submissions' | 'ac_rate'>('both');

  const topCats = useMemo(() => {
    let list = [...categories];
    if (radarFilter === 'highest_ac') {
      list.sort((a, b) => {
        const acA = acRates.find(x => x.category === a.category)?.acRate ?? 0;
        const acB = acRates.find(x => x.category === b.category)?.acRate ?? 0;
        return acB - acA;
      });
    } else if (radarFilter === 'lowest_ac') {
      list.sort((a, b) => {
        const acA = acRates.find(x => x.category === a.category)?.acRate ?? 0;
        const acB = acRates.find(x => x.category === b.category)?.acRate ?? 0;
        return acA - acB;
      });
    } else {
      list.sort((a, b) => b.submissions - a.submissions);
    }
    return list.slice(0, 6);
  }, [categories, acRates, radarFilter]);

  const n = topCats.length;
  if (n < 3) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-stone-400">
        Cần ít nhất 3 chủ đề để hiển thị biểu đồ Radar
      </div>
    );
  }

  const maxSub = Math.max(...categories.map(c => c.submissions), 1);

  const width = 360;
  const height = 310;
  const centerX = width / 2;
  const centerY = height / 2 - 5;
  const radius = 95;

  const levels = [0.2, 0.4, 0.6, 0.8, 1.0];

  const getCoordinates = (index: number, factor: number) => {
    const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
    const x = centerX + radius * factor * Math.cos(angle);
    const y = centerY + radius * factor * Math.sin(angle);
    return { x, y, angle };
  };

  const subPoints = topCats.map((cat, i) => {
    const factor = Math.max(cat.submissions / maxSub, 0.08);
    return getCoordinates(i, factor);
  });
  const subPolyStr = subPoints.map(p => `${p.x},${p.y}`).join(' ');

  const acPoints = topCats.map((cat, i) => {
    const acItem = acRates.find(a => a.category === cat.category);
    const acVal = acItem ? acItem.acRate : 0;
    const factor = Math.max(acVal / 100, 0.08);
    return getCoordinates(i, factor);
  });
  const acPolyStr = acPoints.map(p => `${p.x},${p.y}`).join(' ');

  const splitLabel = (name: string): [string, string?] => {
    if (name.includes(' & ')) {
      const parts = name.split(' & ');
      return [parts[0] + ' &', parts.slice(1).join(' & ')];
    }
    if (name.includes(' (')) {
      const parts = name.split(' (');
      return [parts[0], '(' + parts.slice(1).join(' (')];
    }
    const words = name.split(' ');
    if (words.length > 2) {
      const mid = Math.ceil(words.length / 2);
      return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    }
    return [name];
  };

  return (
    <div className="relative w-full flex flex-col items-center justify-center my-1">
      <div className="flex items-center gap-2 mb-2 z-10">
        <span className="text-[11px] font-extrabold text-stone-400 dark:text-stone-500 uppercase tracking-wider">Top 6:</span>
        <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/90 p-0.5 rounded-xl border border-stone-200/60 dark:border-stone-700 shadow-2xs">
          {[
            { id: 'most_submitted', label: 'Nộp nhiều nhất' },
            { id: 'highest_ac', label: 'AC cao nhất' },
            { id: 'lowest_ac', label: 'Cần cải thiện' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setRadarFilter(f.id as any)}
              className={`text-[11px] font-extrabold px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                radarFilter === f.id
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs shadow-indigo-500/30'
                  : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full max-w-[380px] flex justify-center">
        <svg className="w-full h-auto overflow-visible" viewBox={`0 0 ${width} ${height}`}>
          <defs>
            <radialGradient id="webBgGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
            </radialGradient>

            <linearGradient id="radarSubGradBoth" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="radarAcGradBoth" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.06" />
            </linearGradient>

            <linearGradient id="radarSubGradSolo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.20" />
            </linearGradient>
            <linearGradient id="radarAcGradSolo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.20" />
            </linearGradient>

            <filter id="neon-glow-indigo" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="neon-glow-emerald" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <circle cx={centerX} cy={centerY} r={radius + 5} fill="url(#webBgGrad)" />

          {levels.map((lvl, lIdx) => {
            const polyStr = topCats
              .map((_, i) => {
                const pt = getCoordinates(i, lvl);
                return `${pt.x},${pt.y}`;
              })
              .join(' ');
            return (
              <polygon
                key={lIdx}
                points={polyStr}
                fill="none"
                stroke="rgba(120, 120, 120, 0.14)"
                strokeWidth="1"
                strokeDasharray={lIdx === levels.length - 1 ? 'none' : '3 3'}
              />
            );
          })}

          {topCats.map((_, i) => {
            const outerPt = getCoordinates(i, 1);
            return (
              <line
                key={i}
                x1={centerX}
                y1={centerY}
                x2={outerPt.x}
                y2={outerPt.y}
                stroke="rgba(120, 120, 120, 0.16)"
                strokeWidth="1"
              />
            );
          })}

          {(activeLayer === 'both' || activeLayer === 'submissions') && (
            <polygon
              points={subPolyStr}
              fill={activeLayer === 'submissions' ? 'url(#radarSubGradSolo)' : 'url(#radarSubGradBoth)'}
              stroke="#6366f1"
              strokeWidth={activeLayer === 'submissions' ? '3.5' : '2.5'}
              filter="url(#neon-glow-indigo)"
              className="transition-all duration-300"
            />
          )}

          {(activeLayer === 'both' || activeLayer === 'ac_rate') && (
            <polygon
              points={acPolyStr}
              fill={activeLayer === 'ac_rate' ? 'url(#radarAcGradSolo)' : 'url(#radarAcGradBoth)'}
              stroke="#10b981"
              strokeWidth={activeLayer === 'ac_rate' ? '3.5' : '2.5'}
              filter="url(#neon-glow-emerald)"
              className="transition-all duration-300"
            />
          )}

          {topCats.map((cat, i) => {
            const subPt = subPoints[i];
            const acPt = acPoints[i];
            const labelPt = getCoordinates(i, 1.28);
            const isHovered = hoveredIdx === i;
            const formattedTitle = formatCategoryName(cat.category);
            const [line1, line2] = splitLabel(formattedTitle);

            const isLeft = labelPt.x < centerX - 15;
            const isRight = labelPt.x > centerX + 15;
            const textAnchor = isRight ? 'start' : isLeft ? 'end' : 'middle';

            return (
              <g
                key={i}
                className="cursor-pointer group/vertex"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {(activeLayer === 'both' || activeLayer === 'submissions') && (
                  <circle cx={subPt.x} cy={subPt.y} r={isHovered ? 6.5 : 4.5} fill="#6366f1" stroke="#ffffff" strokeWidth="2" className="transition-all duration-200" />
                )}
                {(activeLayer === 'both' || activeLayer === 'ac_rate') && (
                  <circle cx={acPt.x} cy={acPt.y} r={isHovered ? 6.5 : 4.5} fill="#10b981" stroke="#ffffff" strokeWidth="2" className="transition-all duration-200" />
                )}

                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  textAnchor={textAnchor}
                  className={`text-[9.5px] transition-all select-none ${
                    isHovered
                      ? 'fill-violet-600 dark:fill-violet-300 font-black text-[10.5px]'
                      : 'fill-stone-700 dark:fill-stone-300 font-extrabold'
                  }`}
                >
                  <tspan x={labelPt.x} dy="0">{line1}</tspan>
                  {line2 && <tspan x={labelPt.x} dy="11">{line2}</tspan>}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && topCats[hoveredIdx] && (
          <div className="absolute top-2 right-2 z-20 bg-stone-900/95 backdrop-blur-md text-white text-[10px] p-3.5 rounded-2xl shadow-2xl border border-stone-800 pointer-events-none transition-all duration-150 animate-in fade-in zoom-in-95 min-w-[170px]">
            <div className="flex items-center gap-1.5 mb-1.5 border-b border-stone-800 pb-1.5">
              <span className="text-amber-400 font-black">#{hoveredIdx + 1}</span>
              <p className="font-extrabold text-amber-300 truncate">
                {formatCategoryName(topCats[hoveredIdx].category)}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-indigo-500" />
                  <span className="text-stone-300 font-medium">Lượt nộp:</span>
                </div>
                <span className="font-extrabold text-indigo-400">{topCats[hoveredIdx].submissions} bài</span>
              </div>
              <div className="flex justify-between items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-stone-300 font-medium">Tỷ lệ AC:</span>
                </div>
                <span className="font-extrabold text-emerald-400">
                  {(acRates.find(a => a.category === topCats[hoveredIdx].category)?.acRate ?? 0)}%
                </span>
              </div>
              <div className="pt-1 flex items-center justify-between border-t border-stone-800/80 text-[8.5px]">
                <span className="text-stone-400 font-semibold">Trạng thái:</span>
                {(() => {
                  const rate = acRates.find(a => a.category === topCats[hoveredIdx].category)?.acRate ?? 0;
                  if (rate >= 70) return <span className="font-extrabold text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-800/50">Xuất sắc 🚀</span>;
                  if (rate >= 30) return <span className="font-extrabold text-amber-400 bg-amber-950/60 px-1.5 py-0.5 rounded border border-amber-800/50">Đang luyện ⚡</span>;
                  return <span className="font-extrabold text-rose-400 bg-rose-950/60 px-1.5 py-0.5 rounded border border-rose-800/50">Cần rèn thêm 🎯</span>;
                })()}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="w-full flex flex-col items-center mt-1 pt-2 border-t border-stone-100 dark:border-stone-800 text-[11px] font-bold gap-1.5">
        <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-1 rounded-xl border border-stone-200/60 dark:border-stone-700">
          <button
            onClick={() => setActiveLayer('both')}
            className={`text-[11px] font-extrabold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
              activeLayer === 'both'
                ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs'
                : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
            }`}
          >
            <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500" />
            <span>Kết hợp cả 2</span>
          </button>

          <button
            onClick={() => setActiveLayer('submissions')}
            className={`text-[11px] font-extrabold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
              activeLayer === 'submissions'
                ? 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 shadow-xs'
                : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
            }`}
          >
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 shadow-xs shadow-indigo-500/40" />
            <span>Chỉ Lượt nộp</span>
          </button>

          <button
            onClick={() => setActiveLayer('ac_rate')}
            className={`text-[11px] font-extrabold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
              activeLayer === 'ac_rate'
                ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 shadow-xs'
                : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
            }`}
          >
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/40" />
            <span>Chỉ Tỷ lệ AC</span>
          </button>
        </div>

        {categories.length > 6 && (
          <span className="text-[10.5px] text-stone-400 dark:text-stone-500 font-medium italic mt-0.5 text-center">
            💡 Radar tối ưu cho 6 chủ đề tiêu biểu. Để xem đầy đủ các chủ đề, chọn dạng <strong>Cột kép</strong> hoặc <strong>Thẻ chỉ số</strong>.
          </span>
        )}
      </div>
    </div>
  );
};

const LanguageAndScoreDistributionCard: React.FC<{
  result: any;
  contestStatus?: any;
  langNames: Record<string, string>;
  langColors: Record<string, string>;
}> = ({ result, contestStatus, langNames, langColors }) => {
  const [hoveredLang, setHoveredLang] = useState<number | null>(null);
  const [hoveredBin, setHoveredBin] = useState<number | null>(null);
  const [scoreViewMode, setScoreViewMode] = useState<'wave' | 'matrix'>('wave');
  const [selectedScoreContestId, setSelectedScoreContestId] = useState<string>('all');
  const [contestScoreData, setContestScoreData] = useState<any>(null);
  const [isScoreLoading, setIsScoreLoading] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    const fetchScoreDist = async () => {
      setIsScoreLoading(true);
      try {
        const res = await dashboardAnalyticsService.getScoreDistribution(selectedScoreContestId);
        if (isMounted && res?.success) {
          setContestScoreData(res);
        }
      } catch (err) {
        console.error('Lỗi khi tải phổ điểm thi IOI:', err);
      } finally {
        if (isMounted) setIsScoreLoading(false);
      }
    };

    fetchScoreDist();
    return () => { isMounted = false; };
  }, [selectedScoreContestId]);

  const langList = result?.languageDistribution ?? [];

  const olympicContests = useMemo(() => {
    if (contestScoreData?.olympicContests && contestScoreData.olympicContests.length > 0) {
      return contestScoreData.olympicContests;
    }
    if (result?.olympicContests && result.olympicContests.length > 0) {
      return result.olympicContests;
    }
    const list: any[] = [];
    const map = new Map<string, string>();
    [...(contestStatus?.active ?? []), ...(contestStatus?.upcoming ?? []), ...(contestStatus?.completed ?? [])].forEach((c: any) => {
      if (c?.id && !map.has(c.id)) {
        map.set(c.id, c.title);
        list.push({ id: c.id, title: c.title });
      }
    });
    return list;
  }, [contestScoreData, result, contestStatus]);

  const scoreList = useMemo(() => {
    if (contestScoreData?.scoreDistribution) {
      return contestScoreData.scoreDistribution;
    }
    if (selectedScoreContestId !== 'all' && result?.byContestScoreDistribution?.[selectedScoreContestId]) {
      return result.byContestScoreDistribution[selectedScoreContestId];
    }
    return result?.scoreDistribution ?? [];
  }, [contestScoreData, result, selectedScoreContestId]);

  const totalLangSubs = useMemo(() => {
    return langList.reduce((acc: number, curr: any) => acc + (curr.count || 0), 0);
  }, [langList]);

  const langSegments = useMemo(() => {
    if (totalLangSubs === 0) return [];

    const items = langList.map((lang: any) => {
      const rawShare = totalLangSubs > 0 ? (lang.count / totalLangSubs) * 100 : 0;
      let sharePctStr = '0%';
      if (rawShare > 99 && rawShare < 100) sharePctStr = '99.8%';
      else if (rawShare > 0 && rawShare < 0.1) sharePctStr = '<0.1%';
      else if (rawShare >= 0.1 && rawShare < 1) sharePctStr = `${rawShare.toFixed(1)}%`;
      else sharePctStr = `${Math.round(rawShare)}%`;

      return {
        ...lang,
        rawShare,
        sharePctStr,
        color: langColors[lang.language] ?? '#6366f1',
        name: langNames[lang.language] ?? lang.language,
      };
    });

    const activeMinorLangs = items.filter((x: any) => x.count > 0 && x.rawShare < 5);
    const minVisualShare = Math.min(0.06, 0.45 / Math.max(activeMinorLangs.length, 1));
    const totalMinorVisualShare = activeMinorLangs.length * minVisualShare;
    const remainingVisualShare = Math.max(1 - totalMinorVisualShare, 0.4);

    const dominantTotalCount = items.filter((x: any) => x.rawShare >= 5).reduce((acc: number, curr: any) => acc + curr.count, 0) || 1;

    return items.map((item: any) => {
      let visualShare = 0;
      if (item.count > 0) {
        if (item.rawShare < 5) {
          visualShare = minVisualShare;
        } else {
          visualShare = (item.count / dominantTotalCount) * remainingVisualShare;
        }
      }
      return {
        ...item,
        visualShare,
      };
    });
  }, [langList, totalLangSubs, langColors, langNames]);

  const binStatusConfig = [
    { title: 'Cần cố gắng 🎯', color: 'from-rose-500 to-red-400', stroke: '#f43f5e', text: 'text-rose-600 dark:text-rose-400' },
    { title: 'Dưới trung bình ⚡', color: 'from-rose-400 to-orange-400', stroke: '#fb7185', text: 'text-rose-500 dark:text-rose-300' },
    { title: 'Đang phát triển ⚡', color: 'from-orange-500 to-amber-400', stroke: '#f97316', text: 'text-orange-600 dark:text-orange-400' },
    { title: 'Cố gắng thêm 🌟', color: 'from-orange-400 to-amber-300', stroke: '#fb923c', text: 'text-orange-500 dark:text-orange-300' },
    { title: 'Đạt trung bình 🌟', color: 'from-amber-400 to-yellow-400', stroke: '#eab308', text: 'text-amber-600 dark:text-amber-400' },
    { title: 'Khá 🚀', color: 'from-yellow-400 to-lime-400', stroke: '#facc15', text: 'text-yellow-600 dark:text-yellow-400' },
    { title: 'Tốt 🚀', color: 'from-lime-500 to-teal-400', stroke: '#84cc16', text: 'text-lime-600 dark:text-lime-400' },
    { title: 'Rất tốt 🚀', color: 'from-teal-500 to-cyan-400', stroke: '#14b8a6', text: 'text-teal-600 dark:text-teal-400' },
    { title: 'Giỏi 💯', color: 'from-cyan-500 to-emerald-400', stroke: '#06b6d4', text: 'text-cyan-600 dark:text-cyan-400' },
    { title: 'Xuất sắc 💯', color: 'from-emerald-500 to-green-400', stroke: '#10b981', text: 'text-emerald-600 dark:text-emerald-400' },
  ];

  const maxBinCount = useMemo(() => {
    return Math.max(...scoreList.map((x: any) => x.count), 1);
  }, [scoreList]);

  const totalScoreSubs = useMemo(() => {
    return scoreList.reduce((acc: number, curr: any) => acc + (curr.count || 0), 0);
  }, [scoreList]);

  const curvePoints = useMemo(() => {
    if (scoreList.length === 0) return [];
    const width = 450;
    const paddingX = 0;
    const stepX = width / Math.max(scoreList.length - 1, 1);

    const tickLabels = ['0', '10', '20', '30', '40', '50', '60', '70', '80', '100'];

    return scoreList.map((bin: any, i: number) => {
      const x = i * stepX;
      const heightFactor = maxBinCount > 0 ? bin.count / maxBinCount : 0;
      const y = 112 - heightFactor * 78;
      return {
        x,
        y,
        count: bin.count,
        range: bin.range,
        tickLabel: tickLabels[i] ?? bin.range,
        sharePct: totalScoreSubs > 0 ? ((bin.count / totalScoreSubs) * 100).toFixed(1) : '0.0',
        config: binStatusConfig[i % binStatusConfig.length],
      };
    });
  }, [scoreList, maxBinCount, totalScoreSubs, result]);

  const { strokeD, areaD } = useMemo(() => {
    if (curvePoints.length === 0) return { strokeD: '', areaD: '' };

    let d = `M ${curvePoints[0].x} ${curvePoints[0].y}`;
    for (let i = 0; i < curvePoints.length - 1; i++) {
      const p0 = curvePoints[i];
      const p1 = curvePoints[i + 1];
      const cp1x = p0.x + (p1.x - p0.x) / 2;
      const cp1y = p0.y;
      const cp2x = p0.x + (p1.x - p0.x) / 2;
      const cp2y = p1.y;
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1.y}`;
    }

    const lastPt = curvePoints[curvePoints.length - 1];
    const firstPt = curvePoints[0];
    const area = `${d} L ${lastPt.x} 120 L ${firstPt.x} 120 Z`;

    return { strokeD: d, areaD: area };
  }, [curvePoints]);

  return (
    <div className="rounded-2xl border border-stone-200/60 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 shadow-sm space-y-4">
      <div>
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-stone-100 dark:border-stone-800">
          <div>
            <h3 className="text-sm font-extrabold text-stone-800 dark:text-white flex items-center gap-2">
              <Code2 className="w-4.5 h-4.5 text-emerald-500" /> Ngôn ngữ & Phổ điểm thi IOI
            </h3>
            <p className="text-[10.5px] text-stone-400 mt-0.5 font-medium">Cyber Spectrum & Biểu đồ sóng tần suất phổ điểm</p>
          </div>
          <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-100 dark:border-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <BarChart2 className="w-4 h-4" />
          </div>
        </div>

        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-[11px] font-extrabold text-stone-400 dark:text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> Ngôn ngữ lập trình sử dụng
            </h4>
            <span className="text-[10.5px] font-extrabold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900/60 px-2.5 py-0.5 rounded-lg">
              {totalLangSubs.toLocaleString()} lượt nộp
            </span>
          </div>

          {langList.length > 0 ? (
            <div className="flex flex-col sm:flex-row items-center gap-4 bg-stone-50/60 dark:bg-stone-850/40 p-4 rounded-2xl border border-stone-100 dark:border-stone-800/80">
              <div className="relative w-40 h-24 shrink-0 flex items-end justify-center pb-1">
                <svg className="w-full h-full overflow-visible" viewBox="0 0 160 95">
                  <circle
                    cx="80"
                    cy="80"
                    r="55"
                    fill="transparent"
                    stroke="rgba(150, 150, 150, 0.15)"
                    strokeWidth="14"
                    strokeDasharray="172.78 345.57"
                    strokeDashoffset="0"
                    transform="rotate(-180 80 80)"
                  />

                  {(() => {
                    let accumulatedLen = 0;
                    const c360 = 2 * Math.PI * 55;
                    const c180 = Math.PI * 55;

                    return langSegments.map((seg: any, i: number) => {
                      const segLen = (seg.visualShare ?? 0) * c180;
                      const strokeDasharray = `${segLen} ${c360 - segLen}`;
                      const strokeDashoffset = -accumulatedLen;
                      accumulatedLen += segLen;
                      const isHovered = hoveredLang === i;

                      return (
                        <circle
                          key={i}
                          cx="80"
                          cy="80"
                          r="55"
                          fill="transparent"
                          stroke={seg.color}
                          strokeWidth={isHovered ? "18" : "14"}
                          strokeDasharray={strokeDasharray}
                          strokeDashoffset={strokeDashoffset}
                          transform="rotate(-180 80 80)"
                          className="transition-all duration-300 cursor-pointer"
                          onMouseEnter={() => setHoveredLang(i)}
                          onMouseLeave={() => setHoveredLang(null)}
                        />
                      );
                    });
                  })()}
                </svg>

                <div className="absolute inset-x-0 bottom-1 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-sm font-black text-stone-900 dark:text-white leading-none">
                    {hoveredLang !== null ? `${langSegments[hoveredLang]?.sharePctStr}` : totalLangSubs.toLocaleString()}
                  </span>
                  <span className="text-[9.5px] font-extrabold text-stone-400 uppercase tracking-tight mt-0.5">
                    {hoveredLang !== null ? `${langSegments[hoveredLang]?.name} (${langSegments[hoveredLang]?.count} nộp)` : 'Tổng lượt nộp'}
                  </span>
                </div>
              </div>

              {(() => {
                const isScrollable = langSegments.length > 4;
                const maxCount = Math.max(...langList.map((x: any) => x.count), 1);

                return (
                  <div className={`flex-1 grid grid-cols-2 gap-2.5 w-full p-1 ${isScrollable ? 'max-h-[180px] overflow-y-auto pr-1' : ''}`}>
                    {langSegments.map((seg: any, i: number) => {
                      const barWidth = seg.count > 0 ? Math.max((seg.count / maxCount) * 100, 6) : 0;
                      const isHovered = hoveredLang === i;

                      return (
                        <div
                          key={i}
                          onMouseEnter={() => setHoveredLang(i)}
                          onMouseLeave={() => setHoveredLang(null)}
                          className={`p-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${
                            isHovered
                              ? 'bg-white dark:bg-stone-800 border-indigo-400 dark:border-indigo-500 shadow-md ring-2 ring-indigo-400/20'
                              : 'bg-white/80 dark:bg-stone-900/60 border-stone-200/80 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs mb-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: seg.color }} />
                              <span className="font-extrabold text-stone-800 dark:text-stone-200 truncate">{seg.name}</span>
                            </div>
                            <span className="text-[10.5px] font-extrabold text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.2 rounded">
                              {seg.sharePctStr}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-black text-stone-900 dark:text-white mb-1.5">
                            <span>{seg.count.toLocaleString()} nộp</span>
                          </div>
                          <div className="w-full bg-stone-100 dark:bg-stone-800 rounded-full h-1 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${barWidth}%`, backgroundColor: seg.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          ) : (
            <p className="text-xs text-stone-400 text-center py-4 bg-stone-50 dark:bg-stone-800/40 rounded-xl">Chưa có dữ liệu ngôn ngữ</p>
          )}
        </div>

        <div className="pt-4 border-t border-stone-100 dark:border-stone-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 className="text-[11px] font-extrabold text-stone-400 dark:text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-500" /> Phân bố điểm số thi IOI
            </h4>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative inline-flex items-center">
                <Filter className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 pointer-events-none" />
                <select
                  value={selectedScoreContestId}
                  disabled={isScoreLoading}
                  onChange={(e) => setSelectedScoreContestId(e.target.value)}
                  className="appearance-none text-xs font-bold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200/60 dark:border-stone-700 rounded-xl pl-8 pr-8 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer shadow-xs disabled:opacity-60 transition-all"
                >
                  <option value="all">Tất cả các cuộc thi</option>
                  {olympicContests.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 pointer-events-none" />
              </div>

              <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
                {[
                  { id: 'wave', label: 'Biểu đồ Sóng Spline' },
                  { id: 'matrix', label: 'Thanh Cột Matrix' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setScoreViewMode(tab.id as any)}
                    className={`text-xs font-extrabold px-3 py-1 rounded-lg transition-all cursor-pointer ${
                      scoreViewMode === tab.id
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs'
                        : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {scoreViewMode === 'wave' ? (
            <div className={`relative pt-4 pb-2 px-3 -mx-5 -mb-5 bg-stone-50/70 dark:bg-stone-850/40 rounded-b-2xl border-t border-stone-100 dark:border-stone-800 overflow-visible transition-opacity duration-200 ${isScoreLoading ? 'opacity-40' : 'opacity-100'}`}>
              <svg className="w-full h-38 overflow-visible" viewBox="0 0 450 140">
                <defs>
                  <linearGradient id="scoreWaveGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.45" />
                    <stop offset="50%" stopColor="#6366f1" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#ec4899" stopOpacity="0.0" />
                  </linearGradient>
                  <linearGradient id="scoreStrokeGradient" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#f43f5e" />
                    <stop offset="30%" stopColor="#f97316" />
                    <stop offset="60%" stopColor="#14b8a6" />
                    <stop offset="100%" stopColor="#10b981" />
                  </linearGradient>
                  <filter id="neonGlowLine" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>

                <line x1="0" y1="120" x2="450" y2="120" stroke="rgba(150, 150, 150, 0.25)" strokeWidth="1" strokeDasharray="3 3" />
                <line x1="0" y1="75" x2="450" y2="75" stroke="rgba(150, 150, 150, 0.15)" strokeWidth="1" strokeDasharray="3 3" />
                <line x1="0" y1="30" x2="450" y2="30" stroke="rgba(150, 150, 150, 0.15)" strokeWidth="1" strokeDasharray="3 3" />

                <path d={areaD} fill="url(#scoreWaveGradient)" />

                <path d={strokeD} fill="none" stroke="url(#scoreStrokeGradient)" strokeWidth="4" filter="url(#neonGlowLine)" strokeLinecap="round" />

                {curvePoints.map((pt: any, i: number) => {
                  const isHovered = hoveredBin === i;
                  const isLeftEdge = i === 0;
                  const isRightEdge = i === curvePoints.length - 1;

                  const pillX = isLeftEdge ? 2 : isRightEdge ? pt.x - 46 : pt.x - 24;
                  const labelX = isLeftEdge ? 4 : isRightEdge ? pt.x - 4 : pt.x;
                  const textAnchor = isLeftEdge ? 'start' : isRightEdge ? 'end' : 'middle';

                  return (
                    <g
                      key={i}
                      className="cursor-pointer transition-transform duration-200 group/node"
                      onMouseEnter={() => setHoveredBin(i)}
                      onMouseLeave={() => setHoveredBin(null)}
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 12 : 7}
                        fill={pt.config.stroke}
                        fillOpacity={isHovered ? 0.4 : 0.2}
                        className="transition-all duration-300"
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 6 : 4}
                        fill="#ffffff"
                        stroke={pt.config.stroke}
                        strokeWidth={3}
                        className="transition-all duration-200"
                      />

                      <foreignObject x={pillX} y={Math.max(pt.y - 30, 2)} width="48" height="24">
                        <div className={`flex ${isLeftEdge ? 'justify-start' : isRightEdge ? 'justify-end' : 'justify-center'}`}>
                          <span className={`text-[10.5px] font-black px-1.5 py-0.2 rounded-md shadow-2xs transition-all ${
                            isHovered
                              ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900 scale-110'
                              : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200/60 dark:border-stone-700'
                          }`}>
                            {pt.count.toLocaleString()}
                          </span>
                        </div>
                      </foreignObject>

                      <text
                        x={labelX}
                        y="134"
                        textAnchor={textAnchor}
                        className={`text-[11px] font-extrabold fill-stone-500 dark:fill-stone-400 transition-colors ${
                          isHovered ? 'fill-violet-600 dark:fill-violet-400 font-black text-xs' : ''
                        }`}
                      >
                        {pt.tickLabel}
                      </text>
                    </g>
                  );
                })}
                {hoveredBin !== null && curvePoints[hoveredBin] && (() => {
                  const pt = curvePoints[hoveredBin];
                  const isLeftEdge = hoveredBin === 0;
                  const isRightEdge = hoveredBin === curvePoints.length - 1;
                  
                  let boxX = pt.x - 70;
                  let arrowX = 'left-1/2 -translate-x-1/2';
                  if (isLeftEdge) {
                    boxX = Math.max(pt.x - 4, 4);
                    arrowX = 'left-4';
                  } else if (isRightEdge) {
                    boxX = Math.min(pt.x - 136, 306);
                    arrowX = 'right-4';
                  }

                  const boxY = Math.max(pt.y - 70, -12);

                  return (
                    <foreignObject
                      x={boxX}
                      y={boxY}
                      width="140"
                      height="68"
                      className="overflow-visible pointer-events-none z-30 animate-in fade-in zoom-in-95 duration-150"
                    >
                      <div className="bg-stone-900/95 dark:bg-stone-900/95 text-white p-2 rounded-xl shadow-xl border border-stone-700/80 backdrop-blur-md flex flex-col gap-0.5 text-center relative">
                        <div className="flex items-center justify-center gap-1.5 text-[10.5px] font-black border-b border-stone-800 pb-0.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: pt.config.stroke }} />
                          <span>Khoảng điểm {pt.range}</span>
                        </div>
                        <div className="flex items-center justify-between px-1 text-[10px]">
                          <span className="font-extrabold text-stone-300">{pt.count.toLocaleString()} bài nộp</span>
                          <span className="font-black text-emerald-400">{pt.sharePct}%</span>
                        </div>
                        <div className={`text-[9.5px] font-bold ${pt.config.text} text-center`}>
                          {pt.config.title}
                        </div>
                        <div className={`absolute -bottom-1.5 w-2.5 h-2.5 bg-stone-900/95 border-b border-r border-stone-700/80 rotate-45 ${arrowX}`} />
                      </div>
                    </foreignObject>
                  );
                })()}
              </svg>
            </div>
          ) : (
            <div className={`relative pt-5 pb-4 px-6 -mx-5 -mb-5 bg-stone-50/70 dark:bg-stone-850/40 rounded-b-2xl border-t border-stone-100 dark:border-stone-800 overflow-visible transition-opacity duration-200 ${isScoreLoading ? 'opacity-40' : 'opacity-100'}`}>
              <div className="h-40 flex items-end justify-between gap-3 relative z-10">
                {scoreList.map((bin: any, i: number) => {
                  const sharePct = totalScoreSubs > 0 ? ((bin.count / totalScoreSubs) * 100).toFixed(1) : '0.0';
                  const config = binStatusConfig[i % binStatusConfig.length];
                  const activeLeds = Math.max(Math.ceil((bin.count / maxBinCount) * 10), bin.count > 0 ? 1 : 0);
                  const isHovered = hoveredBin === i;

                  return (
                    <div
                      key={i}
                      onMouseEnter={() => setHoveredBin(i)}
                      onMouseLeave={() => setHoveredBin(null)}
                      className="flex-1 h-full flex flex-col justify-end items-center group/equalizer cursor-pointer"
                    >
                      <div className="w-full max-w-[38px] flex flex-col gap-1 p-1 bg-stone-100 dark:bg-stone-900 rounded-xl border border-stone-200/60 dark:border-stone-800 shadow-inner">
                        {Array.from({ length: 10 }).map((_, ledIdx) => {
                          const isLit = 10 - ledIdx <= activeLeds;
                          return (
                            <div
                              key={ledIdx}
                              className={`w-full h-2 rounded-xs transition-all duration-300 ${
                                isLit
                                  ? `bg-gradient-to-r ${config.color} shadow-2xs scale-y-105`
                                  : 'bg-stone-200/60 dark:bg-stone-800/80 opacity-40'
                              }`}
                            />
                          );
                        })}
                      </div>

                      <span className={`text-[11px] font-extrabold mt-2 transition-colors ${
                        isHovered ? 'text-violet-600 dark:text-violet-400' : 'text-stone-600 dark:text-stone-400'
                      }`}>
                        {bin.range}
                      </span>
                    </div>
                  );
                })}
              </div>

              {hoveredBin !== null && scoreList[hoveredBin] && (() => {
                const isLeftEdge = hoveredBin === 0;
                const isRightEdge = hoveredBin === scoreList.length - 1;
                
                const leftPos = isLeftEdge ? '10%' : isRightEdge ? '90%' : `${((hoveredBin + 0.5) / scoreList.length) * 100}%`;
                const transformClass = isLeftEdge ? 'translate(0, -100%)' : isRightEdge ? 'translate(-100%, -100%)' : 'translate(-50%, -100%)';
                const arrowClass = isLeftEdge ? 'left-6' : isRightEdge ? 'right-6' : 'left-1/2 -translate-x-1/2';

                return (
                  <div
                    className="absolute pointer-events-none z-30 transition-all duration-150 ease-out animate-in fade-in zoom-in-95"
                    style={{
                      left: leftPos,
                      top: '40%',
                      transform: transformClass,
                    }}
                  >
                    <div className="bg-stone-900/95 dark:bg-stone-900/95 text-white p-2.5 rounded-xl shadow-xl border border-stone-700/80 backdrop-blur-md min-w-[150px] flex flex-col gap-1 text-center relative">
                      <div className="flex items-center justify-center gap-1.5 text-[11px] font-black border-b border-stone-800 pb-1">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: binStatusConfig[hoveredBin].stroke }} />
                        <span>Khoảng điểm {scoreList[hoveredBin].range}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-[10.5px]">
                        <span className="font-extrabold text-stone-300">{scoreList[hoveredBin].count.toLocaleString()} bài nộp</span>
                        <span className="font-black text-emerald-400">
                          {totalScoreSubs > 0 ? ((scoreList[hoveredBin].count / totalScoreSubs) * 100).toFixed(1) : '0.0'}%
                        </span>
                      </div>
                      <div className={`text-[10px] font-bold ${binStatusConfig[hoveredBin].text} text-center mt-0.5`}>
                {binStatusConfig[hoveredBin].title}
                      </div>
                      <div className={`absolute -bottom-1.5 w-3 h-3 bg-stone-900/95 border-b border-r border-stone-700/80 rotate-45 ${arrowClass}`} />
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const PracticeStatsCard: React.FC<{
  practice: any;
  formatCategoryName: (cat: string) => string;
  result?: any;
  contestStatus?: any;
  langNames?: any;
  langColors?: any;
}> = ({ practice, formatCategoryName }) => {
  const [showAllTopics, setShowAllTopics] = useState<boolean>(false);
  const [topicSearch, setTopicSearch] = useState<string>('');
  const [topicViewMode, setTopicViewMode] = useState<'dual_bar' | 'radar' | 'cards'>('dual_bar');
  const [problemFilter, setProblemFilter] = useState<'submissions' | 'highest_ac' | 'combined'>('submissions');

  const filteredTopProblems = useMemo(() => {
    const list = [...(practice?.topProblems ?? [])];
    if (list.length === 0) return [];

    if (problemFilter === 'highest_ac') {
      list.sort((a, b) => 
        (b.acRate ?? 0) - (a.acRate ?? 0) || 
        (b.accepted ?? 0) - (a.accepted ?? 0) || 
        a.submissions - b.submissions
      );
    } else if (problemFilter === 'combined') {
      list.sort((a, b) => {
        const scoreA = ((a.accepted ?? 0) * 10) + ((a.acRate ?? 0) * 0.5) + a.submissions;
        const scoreB = ((b.accepted ?? 0) * 10) + ((b.acRate ?? 0) * 0.5) + b.submissions;
        return scoreB - scoreA;
      });
    } else {
      list.sort((a, b) => b.submissions - a.submissions || (b.acRate ?? 0) - (a.acRate ?? 0));
    }
    return list.slice(0, 5);
  }, [practice, problemFilter]);

  const displayedCategories = useMemo(() => {
    const list = practice?.topCategories ?? [];
    if (!topicSearch.trim()) {
      return showAllTopics ? list : list.slice(0, 5);
    }
    const q = topicSearch.toLowerCase();
    return list.filter((c: any) => formatCategoryName(c.category).toLowerCase().includes(q));
  }, [practice, topicSearch, showAllTopics, formatCategoryName]);

  return (
    <div className="rounded-2xl border border-stone-200/60 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 shadow-sm flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-stone-100 dark:border-stone-800">
          <div>
            <h3 className="text-sm font-extrabold text-stone-800 dark:text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-violet-500" /> Phân tích chủ đề ôn luyện
            </h3>
            <p className="text-[10px] text-stone-400 mt-0.5">Mức độ quan tâm theo chủ đề & tỷ lệ giải thành công</p>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
              {[
                { id: 'dual_bar', label: 'Cột kép' },
                { id: 'radar', label: 'Radar đa chiều' },
                { id: 'cards', label: 'Thẻ chỉ số' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setTopicViewMode(tab.id as any)}
                  className={`text-[11px] font-extrabold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    topicViewMode === tab.id
                      ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs'
                      : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(practice?.topCategories ?? []).length > 5 && topicViewMode === 'dual_bar' && (
              <button
                onClick={() => setShowAllTopics(!showAllTopics)}
                className="flex items-center gap-1 text-[10px] font-extrabold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/10 px-2 py-1 rounded-xl border border-violet-100 dark:border-violet-900/40 hover:scale-102 transition-all cursor-pointer"
              >
                <Filter className="w-3 h-3" />
                <span>{showAllTopics ? 'Thu gọn' : 'Tất cả'}</span>
              </button>
            )}
          </div>
        </div>

        {topicViewMode === 'dual_bar' && (
          <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
            {showAllTopics && (
              <div className="mb-2.5">
                <input
                  type="text"
                  placeholder="Tìm kiếm chủ đề bài tập..."
                  value={topicSearch}
                  onChange={(e) => setTopicSearch(e.target.value)}
                  className="w-full text-[11px] px-3 py-1.5 rounded-xl border border-stone-200/60 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                />
              </div>
            )}
            <div className="flex items-center justify-between text-[10px] font-extrabold text-stone-400 dark:text-stone-500 mb-2 px-1 border-b border-stone-100/60 dark:border-stone-800/60 pb-1.5">
              <span className="uppercase tracking-wider">Chủ đề & Thứ hạng</span>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 shadow-xs shadow-indigo-500/30" />
                  <span className="text-stone-600 dark:text-stone-300 font-bold">Lượt nộp</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/30" />
                  <span className="text-stone-600 dark:text-stone-300 font-bold">Tỷ lệ AC</span>
                </div>
              </div>
            </div>

            {displayedCategories.map((cat: any, i: number) => {
              const maxSub = Math.max(...(practice?.topCategories ?? []).map((x: any) => x.submissions), 1);
              const subWidthPct = Math.max((cat.submissions / maxSub) * 100, 4);
              const acItem = (practice?.acRateByCategory ?? []).find((a: any) => a.category === cat.category);
              const acRate = acItem ? acItem.acRate : 0;
              
              const badgeStyles = [
                'bg-gradient-to-br from-amber-400 to-amber-500 text-white shadow-xs border border-amber-300/80',
                'bg-gradient-to-br from-slate-300 to-slate-400 text-white shadow-xs border border-slate-200/80',
                'bg-gradient-to-br from-amber-600 to-orange-600 text-white shadow-xs border border-orange-400/80',
                'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border border-stone-200/50',
              ];

              const formattedTitle = formatCategoryName(cat.category);

              return (
                <div
                  key={i}
                  className="group/item p-3 rounded-2xl bg-stone-50/60 dark:bg-stone-850/40 border border-stone-200/50 dark:border-stone-800 hover:border-violet-300 dark:hover:border-violet-700 hover:bg-white dark:hover:bg-stone-850 hover:shadow-md hover:translate-x-1 transition-all duration-250 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-6 h-6 rounded-xl flex items-center justify-center text-[10px] font-black shrink-0 ${badgeStyles[Math.min(i, 3)]}`}>
                        {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                      </span>
                      <span className="font-bold text-stone-800 dark:text-stone-200 text-xs truncate group-hover/item:text-violet-600 dark:group-hover/item:text-violet-400 transition-colors">
                        {formattedTitle}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/60 px-2.5 py-0.5 rounded-lg border border-indigo-100 dark:border-indigo-900/60 shadow-2xs">
                        {cat.submissions.toLocaleString()} nộp
                      </span>
                      <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-lg shadow-2xs border ${
                        acRate > 50 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-100 dark:border-emerald-900/60' :
                        acRate > 0 ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-100 dark:border-amber-900/60' :
                        'bg-stone-100 text-stone-400 dark:bg-stone-800 dark:text-stone-500 border-stone-200/40'
                      }`}>
                        AC {acRate}%
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    <div className="w-full bg-stone-200/60 dark:bg-stone-800 rounded-full h-2 overflow-hidden flex items-center p-0.5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-indigo-600 to-violet-500 transition-all duration-700 shadow-xs shadow-indigo-500/20"
                        style={{ width: `${subWidthPct}%` }}
                      />
                    </div>
                    <div className="w-full bg-stone-200/60 dark:bg-stone-800 rounded-full h-2 overflow-hidden flex items-center p-0.5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-400 transition-all duration-700 shadow-xs shadow-emerald-500/20"
                        style={{ width: `${Math.max(acRate, 2)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            {displayedCategories.length === 0 && (
              <p className="text-xs text-stone-400 text-center py-6">Không tìm thấy chủ đề phù hợp</p>
            )}
          </div>
        )}

        {topicViewMode === 'radar' && (
          <TopicRadarChart
            categories={practice?.topCategories ?? []}
            acRates={practice?.acRateByCategory ?? []}
          />
        )}

        {topicViewMode === 'cards' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
            {(practice?.topCategories ?? []).map((cat: any, i: number) => {
              const acItem = (practice?.acRateByCategory ?? []).find((a: any) => a.category === cat.category);
              const acRate = acItem ? acItem.acRate : 0;
              const formattedTitle = formatCategoryName(cat.category);
              
              const radius = 20;
              const circumference = 2 * Math.PI * radius;
              const strokeDasharray = `${(acRate / 100) * circumference} ${circumference}`;

              return (
                <div
                  key={i}
                  className="p-3.5 rounded-2xl bg-gradient-to-br from-stone-50/90 via-white to-stone-50/40 dark:from-stone-900 dark:via-stone-850 dark:to-stone-900 border border-stone-200/70 dark:border-stone-800 flex items-center justify-between hover:border-violet-300 dark:hover:border-violet-700 hover:shadow-md hover:-translate-y-1 transition-all duration-300 group/card"
                >
                  <div className="space-y-1.5 min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] font-black text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded-md border border-amber-200/50">
                        #{i + 1}
                      </span>
                      <span className="text-[9px] font-bold text-stone-400 uppercase tracking-wider">
                        Chủ đề ôn luyện
                      </span>
                    </div>

                    <p className="text-xs font-extrabold text-stone-800 dark:text-stone-100 truncate group-hover/card:text-violet-600 dark:group-hover/card:text-violet-400 transition-colors" title={formattedTitle}>
                      {formattedTitle}
                    </p>
                    
                    <div className="pt-0.5">
                      <span className="inline-block text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/60 px-2 py-0.5 rounded-lg border border-indigo-100 dark:border-indigo-900/60 shadow-2xs">
                        {cat.submissions.toLocaleString()} bài nộp
                      </span>
                    </div>
                  </div>

                  <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 48 48">
                      <circle cx="24" cy="24" r={radius} fill="transparent" stroke="rgba(120, 120, 120, 0.12)" strokeWidth="4.5" />
                      <circle
                        cx="24"
                        cy="24"
                        r={radius}
                        fill="transparent"
                        stroke={acRate > 50 ? '#10b981' : acRate > 0 ? '#f59e0b' : '#8b5cf6'}
                        strokeWidth="4.5"
                        strokeDasharray={strokeDasharray}
                        strokeLinecap="round"
                        className="transition-all duration-700"
                      />
                    </svg>
                    <div className="absolute flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] font-black text-stone-800 dark:text-stone-100 leading-none">
                        {acRate}%
                      </span>
                      <span className="text-[7px] font-extrabold text-stone-400 uppercase mt-0.5">AC</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {(practice?.topProblems ?? []).length > 0 && (
        <div className="mt-5 pt-4 border-t border-stone-100 dark:border-stone-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 className="text-xs font-black text-stone-700 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Bài tập phổ biến nhất
            </h4>

            <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
              {[
                { id: 'submissions', label: 'Nộp nhiều nhất' },
                { id: 'highest_ac', label: 'Tỷ lệ AC cao nhất' },
                { id: 'combined', label: 'Kết hợp' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setProblemFilter(tab.id as any)}
                  className={`text-xs font-extrabold px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    problemFilter === tab.id
                      ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs border border-stone-200/60 dark:border-stone-700'
                      : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredTopProblems.map((p: any, i: number) => (
              <div
                key={i}
                className="flex items-center justify-between p-3 rounded-xl bg-stone-50/70 dark:bg-stone-800/40 border border-stone-200/60 dark:border-stone-800 hover:border-violet-300 dark:hover:border-violet-700/60 hover:bg-white dark:hover:bg-stone-850 hover:shadow-sm transition-all duration-200 group/prob"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-stone-200/80 dark:bg-stone-700/80 flex items-center justify-center text-xs font-black text-stone-700 dark:text-stone-200 shrink-0">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p
                      className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate block whitespace-nowrap overflow-hidden text-ellipsis group-hover/prob:text-violet-600 dark:group-hover/prob:text-violet-400 transition-colors"
                      title={p.title}
                    >
                      {p.title}
                    </p>
                    <p
                      className="text-[10.5px] font-medium text-stone-400 truncate block whitespace-nowrap overflow-hidden text-ellipsis mt-0.5"
                      title={formatCategoryName(p.category)}
                    >
                      {formatCategoryName(p.category)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-2">
                  <span className="text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/70 px-2.5 py-1 rounded-xl border border-indigo-200/60 dark:border-indigo-900/60 shadow-2xs">
                    {p.submissions} nộp
                  </span>
                  <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-xl border shadow-2xs ${
                    (p.acRate ?? 0) > 50 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200/60' :
                    (p.acRate ?? 0) > 0 ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200/60' :
                    'bg-stone-100 text-stone-400 dark:bg-stone-800 dark:text-stone-500 border-stone-200/40'
                  }`}>
                    {p.acRate ?? 0}% AC
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const PopularAndRecentContestsCard: React.FC<{ ranking: any; recent: any }> = ({ ranking, recent }) => {
  const [filterMode, setFilterMode] = useState<'all' | 'popular' | 'recent'>('all');

  const filteredContests = useMemo(() => {
    const popularList: any[] = ranking?.topContests ?? [];
    const recentList: any[] = recent?.recentContests ?? [];

    if (filterMode === 'popular') {
      return popularList;
    }

    if (filterMode === 'recent') {
      return recentList;
    }

    const map = new Map<string, any>();
    popularList.forEach(c => {
      if (c.id) map.set(c.id, { ...c });
    });
    recentList.forEach(c => {
      if (c.id) {
        const existing = map.get(c.id);
        map.set(c.id, {
          ...existing,
          ...c,
          participants: existing?.participants ?? c.participants ?? 0,
        });
      }
    });
    return Array.from(map.values());
  }, [ranking, recent, filterMode]);

  return (
    <div className="rounded-2xl border border-stone-200/60 dark:border-stone-800 bg-white dark:bg-stone-900 px-5 py-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-bold text-stone-800 dark:text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>Cuộc thi phổ biến & Gần nhất</span>
          </h3>
          <p className="text-xs text-stone-400 mt-0.5">Các cuộc thi Olympic / IOI phổ biến nhất & Mới tổ chức gần đây</p>
        </div>

        <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
          {[
            { id: 'all', label: 'Tất cả (Kết hợp)' },
            { id: 'popular', label: 'Phổ biến nhất', color: 'bg-amber-500' },
            { id: 'recent', label: 'Gần đây', color: 'bg-sky-500' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterMode(tab.id as any)}
              className={`flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-lg transition-all cursor-pointer ${
                filterMode === tab.id
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs border border-stone-200/60 dark:border-stone-700'
                  : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
              }`}
            >
              {tab.color && (
                <div
                  className={`w-2.5 h-2.5 rounded-full ${tab.color} ${
                    filterMode !== 'all' && filterMode !== tab.id ? 'opacity-40' : ''
                  }`}
                />
              )}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
        {filteredContests.map((c: any, i: number) => {
          const medalBg = [
            'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 shadow-xs',
            'bg-stone-100/80 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700/60',
            'bg-orange-50/80 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60',
          ][i] || 'bg-stone-50/60 dark:bg-stone-850/40 border-stone-200/60 dark:border-stone-800';

          const dateObj = c.createdAt || c.startTime ? new Date(c.createdAt || c.startTime) : null;
          const formattedDate = dateObj && !isNaN(dateObj.getTime())
            ? `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')} - ${String(dateObj.getDate()).padStart(2, '0')}/${String(dateObj.getMonth() + 1).padStart(2, '0')}/${dateObj.getFullYear()}`
            : '';

          return (
            <div
              key={c.id || i}
              className={`flex flex-wrap items-center justify-between p-2.5 rounded-xl border ${medalBg} hover:border-amber-300 dark:hover:border-amber-700 hover:shadow-sm transition-all duration-200 group/contestItem`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0 ${
                  i === 0 ? 'bg-amber-400 text-amber-950 shadow-sm' :
                  i === 1 ? 'bg-stone-300 text-stone-900 shadow-2xs' :
                  i === 2 ? 'bg-orange-400 text-orange-950 shadow-2xs' :
                  'bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}>
                  {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                </span>

                <div className="min-w-0">
                  <p
                    className="font-bold text-stone-900 dark:text-stone-100 text-xs truncate block whitespace-nowrap overflow-hidden text-ellipsis group-hover/contestItem:text-amber-600 dark:group-hover/contestItem:text-amber-400 transition-colors"
                    title={c.title}
                  >
                    {c.title}
                  </p>
                  {formattedDate && (
                    <p className="text-[10px] font-medium text-stone-400 dark:text-stone-500 truncate block mt-0.2">
                      Tạo/Mở lúc: {formattedDate}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                <span className={`text-[9.5px] font-black px-1.5 py-0.2 rounded-md tracking-wider ${
                  c.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800' :
                  c.status === 'PENDING' ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300 border border-sky-300/60 dark:border-sky-800' :
                  'bg-stone-200/70 text-stone-600 dark:bg-stone-800 dark:text-stone-400 border border-stone-300/40 dark:border-stone-700'
                }`}>
                  {c.status === 'ACTIVE' ? 'LIVE' : c.status === 'PENDING' ? 'SOON' : 'DONE'}
                </span>
                <span className="text-[10.5px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/70 px-2 py-0.5 rounded-lg border border-amber-200/60 dark:border-amber-900/60 shadow-2xs">
                  👥 {c.participants ?? 0} thí sinh
                </span>
              </div>
            </div>
          );
        })}

        {filteredContests.length === 0 && (
          <p className="py-5 text-center text-xs text-stone-400 italic bg-stone-50/50 dark:bg-stone-800/20 rounded-xl">
            Chưa có dữ liệu cuộc thi phù hợp
          </p>
        )}
      </div>
    </div>
  );
};

export const DashboardOverviewTab: React.FC<DashboardOverviewTabProps> = ({
  dashboardOverview,
  isLoading,
  apiReachability,
}) => {
  const [showAllTopics, setShowAllTopics] = useState<boolean>(false);
  const [topicSearch, setTopicSearch] = useState<string>('');
  const [topicViewMode, setTopicViewMode] = useState<'dual_bar' | 'radar' | 'cards'>('dual_bar');
  const [problemFilter, setProblemFilter] = useState<'submissions' | 'highest_ac' | 'combined'>('submissions');
  const [activeUserFilter, setActiveUserFilter] = useState<'combined' | 'practice' | 'contest'>('combined');
  const [activeUserLimit, setActiveUserLimit] = useState<'top5' | 'all'>('top5');
  const [userSearchTerm, setUserSearchTerm] = useState<string>('');
  const [topContestLimit, setTopContestLimit] = useState<'top3' | 'all'>('top3');
  const [recentSubFilter, setRecentSubFilter] = useState<'all' | 'practice' | 'contest'>('all');
  const [recentSubLimit, setRecentSubLimit] = useState<'top5' | 'all'>('top5');
  const [newUserLimit, setNewUserLimit] = useState<'top4' | 'all'>('top4');

  const kpis = dashboardOverview?.kpis;
  const charts = dashboardOverview?.activityCharts;
  const contest = dashboardOverview?.contestStatus;
  const practice = dashboardOverview?.practiceStats;
  const result = dashboardOverview?.resultAnalysis;
  const ranking = dashboardOverview?.topRanking;
  const recent = dashboardOverview?.recentActivity;
  const health = dashboardOverview?.systemHealth;

  const langNames: Record<string, string> = { cpp: 'C++', c: 'C', python: 'Python', java: 'Java', javascript: 'JS', go: 'Go', rust: 'Rust', pas: 'Pascal' };
  const langColors: Record<string, string> = { cpp: '#2563eb', c: '#0284c7', python: '#38bdf8', java: '#f97316', javascript: '#f59e0b', go: '#10b981', rust: '#e11d48', pas: '#a855f7' };

  const filteredTopProblems = useMemo(() => {
    const list = [...(practice?.topProblems ?? [])];
    if (list.length === 0) return [];

    if (problemFilter === 'highest_ac') {
      list.sort((a, b) => 
        (b.acRate ?? 0) - (a.acRate ?? 0) || 
        (b.accepted ?? 0) - (a.accepted ?? 0) || 
        a.submissions - b.submissions
      );
    } else if (problemFilter === 'combined') {
      list.sort((a, b) => {
        const scoreA = ((a.accepted ?? 0) * 10) + ((a.acRate ?? 0) * 0.5) + a.submissions;
        const scoreB = ((b.accepted ?? 0) * 10) + ((b.acRate ?? 0) * 0.5) + b.submissions;
        return scoreB - scoreA;
      });
    } else {
      list.sort((a, b) => b.submissions - a.submissions || (b.acRate ?? 0) - (a.acRate ?? 0));
    }
    return list.slice(0, 5);
  }, [practice, problemFilter]);

  const unlimitedActiveUsersCount = useMemo(() => {
    const rawList: any[] = ranking?.topActiveUsers ?? [];
    if (rawList.length === 0) return 0;

    let list = [...rawList];
    if (userSearchTerm.trim()) {
      const q = userSearchTerm.toLowerCase();
      list = list.filter(u =>
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.sbd && u.sbd.toLowerCase().includes(q))
      );
    }

    if (activeUserFilter === 'practice') {
      list = list.filter(u => (u.practiceSubmissions ?? 0) > 0);
    } else if (activeUserFilter === 'contest') {
      list = list.filter(u => (u.contestSubmissions ?? 0) > 0);
    }
    return list.length;
  }, [ranking, activeUserFilter, userSearchTerm]);

  const filteredActiveUsers = useMemo(() => {
    const rawList: any[] = ranking?.topActiveUsers ?? [];
    if (rawList.length === 0) return [];

    let list = [...rawList];

    if (userSearchTerm.trim()) {
      const q = userSearchTerm.toLowerCase();
      list = list.filter(u =>
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.sbd && u.sbd.toLowerCase().includes(q))
      );
    }

    if (activeUserFilter === 'combined') {
      list.sort((a, b) => (b.totalSubmissions ?? b.submissions ?? 0) - (a.totalSubmissions ?? a.submissions ?? 0) || (b.acRate ?? 0) - (a.acRate ?? 0));
    } else if (activeUserFilter === 'practice') {
      list = list.filter(u => (u.practiceSubmissions ?? 0) > 0);
      list.sort((a, b) => (b.practiceSubmissions ?? 0) - (a.practiceSubmissions ?? 0));
    } else if (activeUserFilter === 'contest') {
      list = list.filter(u => (u.contestSubmissions ?? 0) > 0);
      list.sort((a, b) => (b.contestSubmissions ?? 0) - (a.contestSubmissions ?? 0));
    }

    if (activeUserLimit === 'top5') {
      return list.slice(0, 5);
    }

    return list;
  }, [ranking, activeUserFilter, userSearchTerm, activeUserLimit]);

  const filteredTopContests = useMemo(() => {
    const list: any[] = ranking?.topContests ?? [];
    if (list.length === 0) return [];
    if (topContestLimit === 'top3') return list.slice(0, 3);
    return list;
  }, [ranking, topContestLimit]);

  const filteredRecentSubmissions = useMemo(() => {
    const list: any[] = recent?.recentSubmissions ?? [];
    if (list.length === 0) return [];
    let res = list;
    if (recentSubFilter === 'practice') {
      res = list.filter(s => !s.contestId);
    } else if (recentSubFilter === 'contest') {
      res = list.filter(s => s.contestId || s.isOlympic);
    }
    if (recentSubLimit === 'top5') {
      return res.slice(0, 5);
    }
    return res;
  }, [recent, recentSubFilter, recentSubLimit]);

  const filteredNewUsers = useMemo(() => {
    const list: any[] = recent?.newUsers ?? [];
    if (list.length === 0) return [];
    if (newUserLimit === 'top4') {
      return list.slice(0, 4);
    }
    return list;
  }, [recent, newUserLimit]);

  const allCategories = useMemo(() => {
    const rawList = practice?.topCategories ?? [];
    if (!topicSearch.trim()) return rawList;
    const q = topicSearch.toLowerCase();
    return rawList.filter((cat: any) =>
      formatCategoryName(cat.category).toLowerCase().includes(q) || cat.category.toLowerCase().includes(q)
    );
  }, [practice, topicSearch]);

  const displayedCategories = showAllTopics ? allCategories : allCategories.slice(0, 5);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Tổng người dùng', value: kpis?.totalUsers ?? 0, icon: Users, color: 'text-blue-500 bg-blue-50 dark:bg-blue-500/10 border-blue-100/50', trend: '+12.4%', isPositive: true },
          { label: 'Tổng kỳ thi IOI', value: kpis?.totalContests ?? 0, icon: Trophy, color: 'text-amber-500 bg-amber-50 dark:bg-amber-500/10 border-amber-100/50', trend: '+1.8%', isPositive: true },
          { label: 'Bài luyện tập', value: kpis?.totalPracticeProblems ?? 0, icon: BookOpen, color: 'text-violet-500 bg-violet-50 dark:bg-violet-500/10 border-violet-100/50', trend: '+4.5%', isPositive: true },
          { label: 'Tổng lượt nộp', value: (kpis?.totalSubmissions || result?.verdictDistribution?.total || 0).toLocaleString(), icon: FileText, color: 'text-orange-500 bg-orange-50 dark:bg-orange-500/10 border-orange-100/50', trend: '+8.2%', isPositive: true },
          { label: 'Tỷ lệ AC', value: `${kpis?.acRate ?? 0}%`, icon: CheckCircle, color: 'text-green-500 bg-green-50 dark:bg-green-500/10 border-green-100/50', trend: '+2.4%', isPositive: true },
        ].map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <div
              key={idx}
              className="rounded-2xl border border-stone-200/60 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 shadow-sm hover:shadow-md transition-all duration-300 relative group overflow-hidden"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-stone-400 dark:text-stone-500 uppercase tracking-wider block">
                    {kpi.label}
                  </span>
                  <div className="text-2xl font-extrabold tracking-tight text-stone-800 dark:text-white flex items-baseline gap-1.5">
                    {isLoading ? (
                      <div className="h-8 w-20 bg-stone-100 dark:bg-stone-800 rounded-lg animate-pulse" />
                    ) : (
                      kpi.value
                    )}
                  </div>
                </div>
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${kpi.color} shadow-sm transition-transform duration-300 group-hover:scale-105`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1.5">
                <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  kpi.isPositive ? 'bg-green-50 dark:bg-green-500/10 text-green-600' : 'bg-red-50 dark:bg-red-500/10 text-red-600'
                }`}>
                  {kpi.isPositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {kpi.trend}
                </span>
                <span className="text-[9px] text-stone-400 font-medium">so với khoảng trước</span>
              </div>
              <div className="absolute -bottom-1 -right-1 w-12 h-12 bg-stone-50/20 dark:bg-white/5 rounded-full group-hover:scale-125 transition-transform duration-500" />
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-stone-200/60 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 shadow-sm flex flex-col justify-between overflow-hidden">
          <div className="mb-3 pb-2 border-b border-stone-100 dark:border-stone-800">
            <h3 className="text-base font-extrabold text-stone-800 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-500" /> Thống kê nộp bài hệ thống
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">So sánh lượt nộp bài Ôn luyện tự do vs Kỳ thi IOI</p>
          </div>

          <div className="flex-1 relative w-full overflow-hidden">
            {isLoading ? (
              <div className="absolute inset-0 bg-stone-50 dark:bg-stone-800/40 rounded-xl animate-pulse flex items-center justify-center">
                <span className="text-xs text-stone-400">Đang tải biểu đồ...</span>
              </div>
            ) : (
              <MultiSeriesAreaChart data={charts?.combinedSubmissionsByDay ?? []} height={210} />
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/60 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-extrabold text-stone-800 dark:text-white">Tỷ lệ phán quyết</h3>
              <p className="text-xs text-stone-400 mt-0.5">Phân bổ kết quả nộp bài toàn hệ thống</p>
            </div>
            <BarChart2 className="w-4 h-4 text-emerald-500" />
          </div>

          {isLoading ? (
            <div className="h-60 bg-stone-50 dark:bg-stone-800/40 rounded-xl animate-pulse" />
          ) : (
            <VerdictDonutChart result={result} />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
          <PracticeStatsCard practice={practice} formatCategoryName={formatCategoryName} result={result} contestStatus={contest} langNames={langNames} langColors={langColors} />

          <div className="rounded-2xl border border-stone-200/60 dark:border-stone-800 bg-white dark:bg-stone-900 px-5 py-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-stone-800 dark:text-white">Hoạt động gần đây</h3>
                <p className="text-xs text-stone-400 mt-0.5">Nộp bài mới nhất & Tài khoản đăng ký mới</p>
              </div>
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>

            <div className="space-y-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className="text-xs font-black text-stone-700 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-indigo-500" /> Lượt nộp bài mới nhất
                  </h4>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
                      {[
                        { id: 'all', label: 'Tất cả (Kết hợp)' },
                        { id: 'practice', label: 'Ôn luyện tự do', color: 'bg-indigo-600' },
                        { id: 'contest', label: 'Cuộc thi IOI', color: 'bg-sky-400' },
                      ].map((filter) => (
                        <button
                          key={filter.id}
                          onClick={() => setRecentSubFilter(filter.id as any)}
                          className={`flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-lg transition-all cursor-pointer ${
                            recentSubFilter === filter.id
                              ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs border border-stone-200/60 dark:border-stone-700'
                              : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
                          }`}
                        >
                          {filter.color && (
                            <div
                              className={`w-2.5 h-2.5 rounded-full ${filter.color} ${
                                recentSubFilter !== 'all' && recentSubFilter !== filter.id ? 'opacity-40' : ''
                              }`}
                            />
                          )}
                          <span>{filter.label}</span>
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
                      <button
                        onClick={() => setRecentSubLimit(recentSubLimit === 'top5' ? 'all' : 'top5')}
                        className="flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-lg bg-white dark:bg-stone-900 text-indigo-600 dark:text-indigo-400 shadow-xs border border-stone-200/60 dark:border-stone-700 cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-850 transition-all"
                      >
                        <Filter className="w-3.5 h-3.5 text-indigo-500" />
                        <span>{recentSubLimit === 'top5' ? `Tất cả (${(recent?.recentSubmissions ?? []).length})` : 'Thu gọn (Top 5)'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className={`overflow-x-auto ${recentSubLimit === 'all' ? 'max-h-[350px] overflow-y-auto pr-1' : ''}`}>
                  <table className="min-w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-stone-200/70 dark:border-stone-800 text-stone-400 font-extrabold uppercase text-[10.5px]">
                        <th className="py-2.5 pr-4 w-36 text-left">Kết quả</th>
                        <th className="py-2.5 pr-4 text-left">Người dùng</th>
                        <th className="py-2.5 pr-4 text-left">Bài tập</th>
                        <th className="py-2.5 text-right">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-800/60">
                      {filteredRecentSubmissions.map((s: any) => {
                        const dateObj = s.createdAt ? new Date(s.createdAt) : null;
                        const formattedTime = dateObj && !isNaN(dateObj.getTime())
                          ? `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')} - ${String(dateObj.getDate()).padStart(2, '0')}/${String(dateObj.getMonth() + 1).padStart(2, '0')}/${dateObj.getFullYear()}`
                          : '';

                        return (
                          <tr key={s.id} className="hover:bg-stone-50/60 dark:hover:bg-stone-850/40 transition-colors">
                            <td className="py-2.5 pr-4 align-top w-36 shrink-0">
                              <span
                                className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg text-[10.5px] font-extrabold tracking-wide border shadow-2xs whitespace-nowrap max-w-[130px] truncate ${
                                  s.verdict === 'AC' || s.verdict === 'ACCEPTED' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200/60' :
                                  s.verdict === 'WA' || s.verdict === 'WRONG_ANSWER' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 border-rose-200/60' :
                                  s.verdict === 'TLE' || s.verdict === 'TIME_LIMIT_EXCEEDED' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border-amber-200/60' :
                                  'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300 border-stone-200/60'
                                }`}
                                title={s.verdict}
                              >
                                {s.verdict}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4 align-top min-w-[150px]">
                              <div className="min-w-0">
                                <p className="font-bold text-stone-900 dark:text-stone-100 text-xs truncate block whitespace-nowrap overflow-hidden text-ellipsis" title={s.studentName}>
                                  {s.studentName}
                                </p>
                                {s.studentEmail ? (
                                  <p className="text-[10px] font-medium text-stone-400 dark:text-stone-500 truncate block mt-0.2 whitespace-nowrap overflow-hidden text-ellipsis" title={s.studentEmail}>
                                    {s.studentEmail}
                                  </p>
                                ) : (
                                  <p className="text-[10px] font-medium text-stone-400/60 dark:text-stone-600 truncate block mt-0.2 italic whitespace-nowrap">
                                    Chưa có email
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 pr-4 align-top">
                              <p className="font-bold text-stone-800 dark:text-stone-200 text-xs truncate block max-w-[200px] whitespace-nowrap overflow-hidden text-ellipsis" title={s.problemTitle}>
                                {s.problemTitle}
                              </p>
                            </td>
                            <td className="py-2.5 align-top text-right font-extrabold text-stone-400 dark:text-stone-500 text-[11px] whitespace-nowrap">
                              {formattedTime}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredRecentSubmissions.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-xs text-stone-400 italic bg-stone-50/50 dark:bg-stone-800/20 rounded-xl">
                            Chưa có lượt nộp bài nào cho bộ lọc này
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border-t border-stone-100 dark:border-stone-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className="text-xs font-black text-stone-700 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-orange-400" /> Thành viên mới gia nhập
                  </h4>

                  <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
                    <button
                      onClick={() => setNewUserLimit(newUserLimit === 'top4' ? 'all' : 'top4')}
                      className="flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-lg bg-white dark:bg-stone-900 text-indigo-600 dark:text-indigo-400 shadow-xs border border-stone-200/60 dark:border-stone-700 cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-850 transition-all"
                    >
                      <Filter className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{newUserLimit === 'top4' ? `Tất cả (${(recent?.newUsers ?? []).length})` : 'Thu gọn (Top 4)'}</span>
                    </button>
                  </div>
                </div>

                <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 ${newUserLimit === 'all' ? 'max-h-[300px] overflow-y-auto pr-1' : ''}`}>
                  {filteredNewUsers.map((u: any) => {
                    const dateObj = u.createdAt ? new Date(u.createdAt) : null;
                    const formattedTime = dateObj && !isNaN(dateObj.getTime())
                      ? `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')} - ${String(dateObj.getDate()).padStart(2, '0')}/${String(dateObj.getMonth() + 1).padStart(2, '0')}/${dateObj.getFullYear()}`
                      : '';

                    return (
                      <div key={u.id} className="flex items-center gap-2.5 p-2.5 rounded-xl bg-stone-50/70 dark:bg-stone-800/40 border border-stone-200/60 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 transition-all group/member">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-400 to-rose-400 flex items-center justify-center text-xs font-black text-white shrink-0 shadow-2xs">
                          {u.name?.charAt(0)?.toUpperCase() ?? '?'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate block whitespace-nowrap overflow-hidden text-ellipsis" title={u.name}>
                            {u.name}
                          </p>
                          {u.email ? (
                            <p className="text-[10.5px] font-medium text-stone-400 dark:text-stone-500 truncate block mt-0.2 whitespace-nowrap overflow-hidden text-ellipsis" title={u.email}>
                              {u.email}
                            </p>
                          ) : (
                            <p className="text-[10.5px] font-medium text-stone-400/60 dark:text-stone-600 truncate block mt-0.2 italic whitespace-nowrap">
                              Chưa có email
                            </p>
                          )}
                        </div>
                        <span className="text-[10.5px] font-extrabold text-stone-400 dark:text-stone-500 shrink-0 self-start mt-0.5 whitespace-nowrap">
                          {formattedTime}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <LanguageAndScoreDistributionCard result={result} contestStatus={contest} langNames={langNames} langColors={langColors} />

          <PopularAndRecentContestsCard ranking={ranking} recent={recent} />

          <div className="rounded-2xl border border-stone-200/60 dark:border-stone-800 bg-white dark:bg-stone-900 px-5 py-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-stone-800 dark:text-white">Bảng xếp hạng hệ thống</h3>
                <p className="text-[10px] text-stone-400 mt-0.5">Top người nộp bài & cuộc thi IOI lớn nhất</p>
              </div>
              <span className="text-lg">🏅</span>
            </div>

            <div className="space-y-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className="text-xs font-black text-stone-700 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-indigo-500" /> Thống kê người dùng tích cực
                  </h4>

                  <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
                    {[
                      { id: 'combined', label: 'Kết hợp' },
                      { id: 'practice', label: 'Ôn luyện tự do' },
                      { id: 'contest', label: 'Cuộc thi IOI' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setActiveUserFilter(tab.id as any)}
                        className={`text-xs font-extrabold px-3 py-1 rounded-lg transition-all cursor-pointer ${
                          activeUserFilter === tab.id
                            ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-white shadow-xs border border-stone-200/60 dark:border-stone-700'
                            : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-300'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 bg-stone-50/80 dark:bg-stone-850/40 p-1.5 rounded-xl border border-stone-100 dark:border-stone-800">
                  <div className="flex items-center gap-1 bg-stone-200/60 dark:bg-stone-800 p-0.5 rounded-lg">
                    <button
                      onClick={() => { setActiveUserLimit('top5'); setUserSearchTerm(''); }}
                      className={`text-[11px] font-extrabold px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                        activeUserLimit === 'top5'
                          ? 'bg-white dark:bg-stone-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800'
                      }`}
                    >
                      Thu gọn (Top 5)
                    </button>
                    <button
                      onClick={() => setActiveUserLimit('all')}
                      className={`text-[11px] font-extrabold px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                        activeUserLimit === 'all'
                          ? 'bg-white dark:bg-stone-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800'
                      }`}
                    >
                      Tất cả ({unlimitedActiveUsersCount})
                    </button>
                  </div>

                  <div className="relative inline-flex items-center flex-1 max-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearchTerm}
                      onChange={(e) => {
                        setUserSearchTerm(e.target.value);
                        if (activeUserLimit !== 'all') setActiveUserLimit('all');
                      }}
                      placeholder="Tìm tên / email / SBD..."
                      className="w-full text-xs font-bold pl-8 pr-7 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 placeholder-stone-400 outline-none focus:border-indigo-500 transition-all"
                    />
                    {userSearchTerm && (
                      <button
                        onClick={() => setUserSearchTerm('')}
                        className="absolute right-2 text-stone-400 hover:text-stone-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className={`space-y-2 ${activeUserLimit === 'all' ? 'max-h-[360px] overflow-y-auto pr-1' : ''}`}>
                  {filteredActiveUsers.map((u: any, i: number) => {
                    const medalBg = [
                      'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 shadow-xs',
                      'bg-stone-100/80 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700/60',
                      'bg-orange-50/80 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60',
                    ][i] || 'bg-stone-50/60 dark:bg-stone-850/40 border-stone-200/60 dark:border-stone-800';

                    return (
                      <div
                        key={u.id || i}
                        className={`flex flex-wrap items-center justify-between p-2.5 rounded-xl border ${medalBg} hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-sm transition-all duration-200 group/user`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0 ${
                            i === 0 ? 'bg-amber-400 text-amber-950 shadow-sm' :
                            i === 1 ? 'bg-stone-300 text-stone-900 shadow-2xs' :
                            i === 2 ? 'bg-orange-400 text-orange-950 shadow-2xs' :
                            'bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                          }`}>
                            {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                          </span>

                          <div className="min-w-0 flex flex-col">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-bold text-stone-900 dark:text-stone-100 text-xs truncate group-hover/user:text-indigo-600 dark:group-hover/user:text-indigo-400 transition-colors">
                                {u.name}
                              </span>
                              {u.sbd && (
                                <span className="text-[9.5px] font-black text-stone-500 dark:text-stone-400 bg-stone-200/70 dark:bg-stone-800 px-1.5 py-0.2 rounded-md border border-stone-300/40 dark:border-stone-700/60 shrink-0">
                                  {u.sbd}
                                </span>
                              )}
                            </div>
                            {u.email && (
                              <p className="text-[10px] font-medium text-stone-400 dark:text-stone-500 truncate block mt-0.2 whitespace-nowrap overflow-hidden text-ellipsis" title={u.email}>
                                {u.email}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          <span className="text-[10.5px] font-extrabold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/70 px-2 py-0.5 rounded-lg border border-indigo-200/60 dark:border-indigo-900/60 shadow-2xs">
                            📚 {u.practiceSubmissions ?? u.submissions}
                          </span>
                          <span className="text-[10.5px] font-extrabold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/70 px-2 py-0.5 rounded-lg border border-sky-200/60 dark:border-sky-900/60 shadow-2xs">
                            🏆 {u.contestSubmissions ?? 0}
                          </span>
                          <span className="text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/70 px-2 py-0.5 rounded-lg border border-emerald-200/60 dark:border-emerald-900/60 shadow-2xs">
                            {u.acRate ?? 0}% AC
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {filteredActiveUsers.length === 0 && (
                    <p className="py-5 text-center text-xs text-stone-400 italic bg-stone-50 dark:bg-stone-800/40 rounded-xl border border-dashed border-stone-200 dark:border-stone-800">
                      {userSearchTerm ? `Không tìm thấy kết quả phù hợp với "${userSearchTerm}"` : 'Chưa có dữ liệu người dùng tích cực cho bộ lọc này'}
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-stone-100 dark:border-stone-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className="text-xs font-black text-stone-700 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-500" /> Cuộc thi IOI đông thí sinh nhất
                  </h4>

                  <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-800/80 p-0.5 rounded-xl border border-stone-200/50 dark:border-stone-700">
                    <button
                      onClick={() => setTopContestLimit(topContestLimit === 'top3' ? 'all' : 'top3')}
                      className="flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-lg bg-white dark:bg-stone-900 text-indigo-600 dark:text-indigo-400 shadow-xs border border-stone-200/60 dark:border-stone-700 cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-850 transition-all"
                    >
                      <Filter className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{topContestLimit === 'top3' ? `Tất cả (${(ranking?.topContests ?? []).length})` : 'Thu gọn (Top 3)'}</span>
                    </button>
                  </div>
                </div>

                <div className={`space-y-2 ${topContestLimit === 'all' ? 'max-h-[300px] overflow-y-auto pr-1' : ''}`}>
                  {filteredTopContests.map((c: any, i: number) => {
                    const medalBg = [
                      'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 shadow-xs',
                      'bg-stone-100/80 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700/60',
                      'bg-orange-50/80 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60',
                    ][i] || 'bg-stone-50/60 dark:bg-stone-850/40 border-stone-200/60 dark:border-stone-800';

                    return (
                      <div
                        key={c.id || i}
                        className={`flex flex-wrap items-center justify-between p-2.5 rounded-xl border ${medalBg} hover:border-amber-300 dark:hover:border-amber-700 hover:shadow-sm transition-all duration-200 group/contest`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0 ${
                            i === 0 ? 'bg-amber-400 text-amber-950 shadow-sm' :
                            i === 1 ? 'bg-stone-300 text-stone-900 shadow-2xs' :
                            i === 2 ? 'bg-orange-400 text-orange-950 shadow-2xs' :
                            'bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                          }`}>
                            {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                          </span>

                          <div className="min-w-0">
                            <p
                              className="font-bold text-stone-900 dark:text-stone-100 text-xs truncate block whitespace-nowrap overflow-hidden text-ellipsis group-hover/contest:text-amber-600 dark:group-hover/contest:text-amber-400 transition-colors"
                              title={c.title}
                            >
                              {c.title}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          <span className={`text-[9.5px] font-black px-1.5 py-0.2 rounded-md tracking-wider ${
                            c.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800' :
                            c.status === 'PENDING' ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300 border border-sky-300/60 dark:border-sky-800' :
                            'bg-stone-200/70 text-stone-600 dark:bg-stone-800 dark:text-stone-400 border border-stone-300/40 dark:border-stone-700'
                          }`}>
                            {c.status === 'ACTIVE' ? 'LIVE' : c.status === 'PENDING' ? 'SOON' : 'DONE'}
                          </span>
                          <span className="text-[10.5px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/70 px-2 py-0.5 rounded-lg border border-amber-200/60 dark:border-amber-900/60 shadow-2xs">
                            👥 {c.participants} thí sinh
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {filteredTopContests.length === 0 && (
                    <p className="py-4 text-center text-xs text-stone-400 italic bg-stone-50 dark:bg-stone-800/40 rounded-xl">
                      Chưa có dữ liệu cuộc thi IOI
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};
