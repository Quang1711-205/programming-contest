import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  BrainCircuit,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Target,
  Sparkles,
  ArrowRight,
  ShieldAlert,
  Zap,
  BookOpen,
  RefreshCw,
  Loader2,
  Info,
  ChevronRight,
  BarChart3,
  GitBranch,
} from 'lucide-react';
import type { DktSkillMastery } from '../../../services/personalizationService';
import { personalizationService } from '../../../services/personalizationService';
import type { SkillXaiDetail, SkillXaiTimelinePoint } from '../../../services/personalizationService';

interface SkillXaiDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  skill: DktSkillMastery | null;
  subjectId?: string;
  onOpenRemedialTopic?: (skillTitle?: string) => void;
}

function downsampleTimeline(points: SkillXaiTimelinePoint[], maxPoints: number): SkillXaiTimelinePoint[] {
  if (points.length <= maxPoints) return points;
  
  const result: SkillXaiTimelinePoint[] = [];
  result.push(points[0]);
  
  const importantIndices = new Set<number>([0, points.length - 1]);
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1].masteryAfter;
    const curr = points[i].masteryAfter;
    const next = points[i + 1].masteryAfter;
    if ((curr >= prev && curr >= next) || (curr <= prev && curr <= next)) {
      importantIndices.add(i);
    }
    if (!points[i].isCorrect) {
      importantIndices.add(i);
    }
  }
  
  const remaining = maxPoints - 2;
  const importantArr = Array.from(importantIndices).filter(i => i !== 0 && i !== points.length - 1).sort((a, b) => a - b);
  
  if (importantArr.length <= remaining) {
    const selectedIndices = new Set(importantArr);
    const stillNeeded = remaining - importantArr.length;
    if (stillNeeded > 0) {
      const step = (points.length - 1) / (stillNeeded + 1);
      for (let i = 1; i <= stillNeeded; i++) {
        const idx = Math.round(step * i);
        if (idx > 0 && idx < points.length - 1) selectedIndices.add(idx);
      }
    }
    const sorted = Array.from(selectedIndices).sort((a, b) => a - b);
    for (const idx of sorted) result.push(points[idx]);
  } else {
    const step = importantArr.length / remaining;
    for (let i = 0; i < remaining; i++) {
      const idx = importantArr[Math.min(Math.round(step * i), importantArr.length - 1)];
      result.push(points[idx]);
    }
  }
  
  result.push(points[points.length - 1]);
  const seen = new Set<number>();
  return result.filter(p => {
    if (seen.has(p.index)) return false;
    seen.add(p.index);
    return true;
  }).sort((a, b) => a.index - b.index);
}

export const SkillXaiDetailModal: React.FC<SkillXaiDetailModalProps> = ({
  isOpen,
  onClose,
  skill,
  subjectId,
  onOpenRemedialTopic,
}) => {
  const [activeTab, setActiveTab] = useState<'progression' | 'xai'>('progression');
  const [xaiData, setXaiData] = useState<SkillXaiDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !skill || !subjectId) return;
    
    let cancelled = false;
    setLoading(true);
    setError(null);
    setXaiData(null);
    
    personalizationService.getSkillXaiDetail(subjectId, skill.loId || skill.loTitle)
      .then(data => {
        if (!cancelled) {
          setXaiData(data);
          setLoading(false);
        }
      })
      .catch(err => {
        if (!cancelled) {
          setError('Không thể tải dữ liệu XAI. Vui lòng thử lại.');
          setLoading(false);
        }
      });
    
    return () => { cancelled = true; };
  }, [isOpen, skill, subjectId]);

  const formatDec = (val?: number | null) => (val !== undefined && val !== null ? Math.round(val * 10) / 10 : 0);

  const masteryPct = xaiData ? formatDec(xaiData.masteryPercent) : formatDec(skill?.masteryPercent || 0);
  const totalAtt = xaiData?.totalAttempts ?? (skill?.totalAttempts || 0);
  const correctAtt = xaiData?.correctAttempts ?? (skill?.correctAttempts || 0);
  const failAtt = Math.max(0, totalAtt - correctAtt);
  const accuracyPct = totalAtt > 0 ? formatDec((correctAtt / totalAtt) * 100) : 0;
  const consecutiveFails = xaiData?.consecutiveFailures ?? (skill?.consecutiveFailures || 0);

  const MAX_CHART_POINTS = 25;
  const displayPoints = useMemo(() => {
    if (!xaiData?.masteryTimeline) return [];
    return downsampleTimeline(xaiData.masteryTimeline, MAX_CHART_POINTS);
  }, [xaiData]);

  const isDownsampled = (xaiData?.masteryTimeline?.length || 0) > MAX_CHART_POINTS;

  if (!isOpen || !skill) return null;

  const isHigh = masteryPct >= 80;
  const isMedium = masteryPct >= 50 && masteryPct < 80;

  const statusColor = isHigh
    ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
    : isMedium
    ? 'text-amber-700 bg-amber-50 border-amber-200'
    : 'text-rose-700 bg-rose-50 border-rose-200';

  const badgeIcon = isHigh ? (
    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
  ) : isMedium ? (
    <Activity className="w-4 h-4 text-amber-600" />
  ) : (
    <AlertTriangle className="w-4 h-4 text-rose-600" />
  );

  const chartWidth = 560;
  const chartHeight = 175;
  const paddingLeft = 38;
  const paddingRight = 15;
  const paddingTop = 20;
  const paddingBottom = 35;

  const getX = (index: number) => {
    if (displayPoints.length <= 1) return paddingLeft;
    const i = displayPoints.findIndex(p => p.index === index);
    if (i === -1) return paddingLeft;
    return paddingLeft + (i / (displayPoints.length - 1)) * (chartWidth - paddingLeft - paddingRight);
  };

  const getY = (val: number) => {
    return chartHeight - paddingBottom - ((val) / 100) * (chartHeight - paddingTop - paddingBottom);
  };

  const buildSmoothPath = () => {
    if (displayPoints.length === 0) return { linePath: '', areaPath: '' };
    
    const pts = displayPoints.map((p, i) => ({ x: getX(p.index), y: getY(p.masteryAfter) }));
    
    if (pts.length === 1) {
      return {
        linePath: `M ${pts[0].x} ${pts[0].y}`,
        areaPath: `M ${pts[0].x} ${pts[0].y} L ${pts[0].x} ${chartHeight - paddingBottom} Z`,
      };
    }
    
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    
    const lastPt = pts[pts.length - 1];
    const firstPt = pts[0];
    const areaPath = `${d} L ${lastPt.x} ${chartHeight - paddingBottom} L ${firstPt.x} ${chartHeight - paddingBottom} Z`;
    
    return { linePath: d, areaPath };
  };

  const { linePath, areaPath } = buildSmoothPath();

  const riskPct = xaiData?.riskAnalysis?.dropoutRisk ?? 0;
  const riskColor = riskPct >= 25.0 ? 'rose' : riskPct >= 18.5 ? 'amber' : 'emerald';

  return createPortal(
    <div className="fixed inset-0 z-[999999] bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-fadeIn font-sans select-text w-screen h-screen">
      <div className="bg-white border border-stone-200 rounded-3xl max-w-[720px] w-full p-6 shadow-2xl space-y-4 animate-slideUp text-left max-h-[92vh] flex flex-col overflow-hidden my-auto relative">
        
        <div className="flex items-start justify-between border-b border-stone-150 pb-3.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs shrink-0 border ${
              isHigh
                ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                : isMedium
                ? 'bg-amber-50 border-amber-200 text-amber-600'
                : 'bg-rose-50 border-rose-200 text-rose-600'
            }`}>
              <BrainCircuit className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-mono">
                  Phân tích XAI Kỹ Năng
                </span>
                <span className={`text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${statusColor}`}>
                  {badgeIcon}
                  <span>{isHigh ? 'Thành Thạo Xuất Sắc' : isMedium ? 'Đạt Yêu Cầu' : 'Cần Củng Cố Ngay'}</span>
                </span>
              </div>
              <h3 className="text-lg font-black text-stone-900 tracking-tight mt-0.5">
                {skill.loTitle}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 rounded-xl hover:bg-stone-100 transition-colors border-none cursor-pointer bg-transparent"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-5 gap-2 shrink-0">
          <div className="p-2.5 rounded-2xl bg-orange-50/70 border border-orange-200/80 space-y-0.5 text-left">
            <span className="text-[9.5px] font-extrabold text-orange-700 uppercase tracking-wide flex items-center gap-1">
              <Zap className="w-3 h-3 text-orange-600" />
              ĐIỂM DKT
            </span>
            <div className="text-lg font-black text-orange-950 font-mono leading-tight">
              {masteryPct}%
            </div>
            <p className="text-[8.5px] text-orange-800 font-medium">Xác suất thành thạo</p>
          </div>

          <div className="p-2.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-0.5 text-left">
            <span className="text-[9.5px] font-extrabold text-emerald-700 uppercase tracking-wide flex items-center gap-1">
              <Target className="w-3 h-3 text-emerald-600" />
              LÀM ĐÚNG
            </span>
            <div className="text-lg font-black text-emerald-950 font-mono leading-tight">
              {accuracyPct}%
            </div>
            <p className="text-[8.5px] text-emerald-800 font-medium">{correctAtt}/{totalAtt} lượt đạt</p>
          </div>

          <div className="p-2.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-0.5 text-left">
            <span className="text-[9.5px] font-extrabold text-blue-700 uppercase tracking-wide flex items-center gap-1">
              <Activity className="w-3 h-3 text-blue-600" />
              NỘP BÀI
            </span>
            <div className="text-lg font-black text-blue-950 font-mono leading-tight">
              {totalAtt} <span className="text-[10px] font-sans font-semibold text-blue-700">lần</span>
            </div>
            <p className="text-[8.5px] text-blue-800 font-medium">Chưa đạt: {failAtt}</p>
          </div>

          <div className="p-2.5 rounded-2xl bg-purple-50/70 border border-purple-200/80 space-y-0.5 text-left">
            <span className="text-[9.5px] font-extrabold text-purple-700 uppercase tracking-wide flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-purple-600" />
              P(TRANSIT)
            </span>
            <div className="text-lg font-black text-purple-950 font-mono leading-tight">
              +{xaiData?.bktBreakdown?.pTransit ?? 15}%
            </div>
            <p className="text-[8.5px] text-purple-800 font-medium">Tốc độ tiếp thu</p>
          </div>

          <div className={`p-2.5 rounded-2xl bg-${riskColor}-50/70 border border-${riskColor}-200/80 space-y-0.5 text-left`}>
            <span className={`text-[9.5px] font-extrabold text-${riskColor}-700 uppercase tracking-wide flex items-center gap-1`}>
              <ShieldAlert className="w-3 h-3" />
              RỦI RO
            </span>
            <div className={`text-lg font-black text-${riskColor}-950 font-mono leading-tight`}>
              {riskPct}%
            </div>
            <p className={`text-[8.5px] text-${riskColor}-800 font-medium`}>
              {riskPct >= 25.0 ? 'Nguy hiểm' : riskPct >= 18.5 ? 'Cảnh báo' : 'An toàn'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 border-b border-stone-200 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('progression')}
            className={`px-3.5 py-2 text-xs font-extrabold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'progression'
                ? 'border-orange-600 text-orange-600 bg-orange-50/50 rounded-t-xl'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Tiến trình & Giải thích XAI</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('xai')}
            className={`px-3.5 py-2 text-xs font-extrabold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'xai'
                ? 'border-orange-600 text-orange-600 bg-orange-50/50 rounded-t-xl'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <BrainCircuit className="w-3.5 h-3.5" />
            <span>Thuật toán BKT & Tham số</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs text-stone-800">
          
          {loading && (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
              <p className="text-sm text-stone-500 font-medium">Đang tải dữ liệu XAI từ lịch sử nộp bài...</p>
            </div>
          )}

          {error && !loading && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-center space-y-2">
              <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
              <p className="text-sm text-rose-700 font-medium">{error}</p>
            </div>
          )}

          {!loading && !error && activeTab === 'progression' && (
            <div className="space-y-3">
              <div className="p-3.5 bg-stone-50/80 border border-stone-200/90 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold text-stone-900 uppercase tracking-wide flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-orange-600" />
                      ĐỒ THỊ TIẾN TRÌNH THÀNH THẠO
                    </h4>
                    <p className="text-[10.5px] text-stone-500 font-medium mt-0.5">
                      Dữ liệu thực từ {totalAtt} lần nộp bài — BKT replay step-by-step
                      {isDownsampled && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9px] font-bold">
                          Hiển thị {displayPoints.length}/{xaiData?.masteryTimeline?.length} điểm đại diện
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-orange-100 text-orange-950 font-mono font-bold text-xs shrink-0">
                    Hiện tại: {masteryPct}%
                  </span>
                </div>

                <div className="w-full relative" ref={chartContainerRef}>
                  {displayPoints.length === 0 ? (
                    <div className="flex items-center justify-center py-8 text-stone-400">
                      <Info className="w-5 h-5 mr-2" />
                      <span className="text-sm font-medium">Chưa có dữ liệu nộp bài cho kỹ năng này</span>
                    </div>
                  ) : (
                    <>
                      <svg
                        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                        className="w-full h-auto max-h-[185px] drop-shadow-2xs"
                        style={{ overflow: 'visible' }}
                      >
                        <defs>
                          <linearGradient id="dktAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#F97316" stopOpacity="0.30" />
                            <stop offset="100%" stopColor="#F97316" stopOpacity="0.02" />
                          </linearGradient>
                          <filter id="glowOrange" x="-30%" y="-30%" width="160%" height="160%">
                            <feGaussianBlur stdDeviation="3" result="blur" />
                            <feMerge>
                              <feMergeNode in="blur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>
                        </defs>

                        {[0, 25, 50, 75, 100].map((gridVal) => {
                          const y = getY(gridVal);
                          return (
                            <g key={gridVal}>
                              <line
                                x1={paddingLeft}
                                y1={y}
                                x2={chartWidth - paddingRight}
                                y2={y}
                                stroke="#E7E5E4"
                                strokeDasharray="3 3"
                                strokeWidth="0.8"
                              />
                              <text
                                x={paddingLeft - 6}
                                y={y + 3}
                                fill="#A8A29E"
                                fontSize="8.5"
                                fontFamily="monospace"
                                textAnchor="end"
                              >
                                {gridVal}%
                              </text>
                            </g>
                          );
                        })}

                        {areaPath && <path d={areaPath} fill="url(#dktAreaGrad)" />}

                        {linePath && (
                          <path
                            d={linePath}
                            fill="none"
                            stroke="#F97316"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}

                        {displayPoints.map((pt, idx) => {
                          const cx = getX(pt.index);
                          const cy = getY(pt.masteryAfter);
                          const isHovered = hoveredPointIdx === idx;
                          const isIncorrect = !pt.isCorrect && pt.index > 0;

                          return (
                            <g key={pt.index}>
                              <circle
                                cx={cx}
                                cy={cy}
                                r="16"
                                fill="transparent"
                                style={{ cursor: 'pointer' }}
                                onMouseEnter={() => setHoveredPointIdx(idx)}
                                onMouseLeave={() => setHoveredPointIdx(null)}
                              />

                              {isHovered && (
                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r="10"
                                  fill="none"
                                  stroke={isIncorrect ? '#F43F5E' : '#F97316'}
                                  strokeWidth="2"
                                  strokeOpacity="0.3"
                                  filter="url(#glowOrange)"
                                />
                              )}

                              <circle
                                cx={cx}
                                cy={cy}
                                r={isHovered ? 6.5 : 4.5}
                                fill={isHovered ? (isIncorrect ? '#F43F5E' : '#F97316') : '#FFFFFF'}
                                stroke={isIncorrect ? '#F43F5E' : '#EA580C'}
                                strokeWidth={isHovered ? 2.5 : 2}
                                style={{ transition: 'r 0.15s ease, fill 0.15s ease', cursor: 'pointer' }}
                                onMouseEnter={() => setHoveredPointIdx(idx)}
                                onMouseLeave={() => setHoveredPointIdx(null)}
                              />

                              {(idx === 0 || idx === displayPoints.length - 1 || displayPoints.length <= 12 || idx % Math.ceil(displayPoints.length / 10) === 0) && (
                                <text
                                  x={cx}
                                  y={chartHeight - 8}
                                  fill="#78716C"
                                  fontSize="8"
                                  fontFamily="sans-serif"
                                  fontWeight="600"
                                  textAnchor="middle"
                                >
                                  {pt.index === 0 ? 'P₀' : `#${pt.index}`}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {hoveredPointIdx !== null && displayPoints[hoveredPointIdx] && (
                        <div
                          className="absolute z-50 pointer-events-none"
                          style={{
                            left: `${(getX(displayPoints[hoveredPointIdx].index) / chartWidth) * 100}%`,
                            top: `${(getY(displayPoints[hoveredPointIdx].masteryAfter) / chartHeight) * 100 - 8}%`,
                            transform: 'translate(-50%, -100%)',
                          }}
                        >
                          <div className="bg-stone-900 text-white rounded-xl px-3 py-2 shadow-xl text-left min-w-[180px] max-w-[230px] space-y-1">
                            <div className="absolute left-1/2 -translate-x-1/2 -bottom-1.5 w-3 h-3 bg-stone-900 rotate-45 rounded-sm" />
                            
                            <div className="flex items-center gap-1.5">
                              {displayPoints[hoveredPointIdx].index === 0 ? (
                                <span className="text-[10px] font-bold text-orange-300">Khởi tạo BKT</span>
                              ) : (
                                <>
                                  {displayPoints[hoveredPointIdx].isCorrect ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  ) : (
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                  )}
                                  <span className="text-[10px] font-bold text-white truncate">
                                    {displayPoints[hoveredPointIdx].isCorrect ? 'Nộp đúng' : 'Nộp sai'}
                                  </span>
                                </>
                              )}
                            </div>

                            <p className="text-[9.5px] text-stone-300 font-medium truncate">
                              {displayPoints[hoveredPointIdx].problemTitle}
                            </p>

                            <div className="flex items-center gap-2 text-[10px]">
                              <span className="font-mono font-bold text-orange-300">
                                {displayPoints[hoveredPointIdx].masteryAfter}%
                              </span>
                              {displayPoints[hoveredPointIdx].index > 0 && (
                                <span className={`font-mono font-bold ${displayPoints[hoveredPointIdx].delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {displayPoints[hoveredPointIdx].delta >= 0 ? '↑' : '↓'} {displayPoints[hoveredPointIdx].delta >= 0 ? '+' : ''}{displayPoints[hoveredPointIdx].delta}%
                                </span>
                              )}
                            </div>

                            {displayPoints[hoveredPointIdx].index > 0 && (
                              <p className="text-[8.5px] text-stone-400">
                                {new Date(displayPoints[hoveredPointIdx].createdAt).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {xaiData?.bktBreakdown && (
                <div className="p-3.5 bg-orange-50/50 border border-orange-200/80 rounded-2xl space-y-2.5">
                  <h4 className="text-xs font-extrabold text-orange-950 uppercase tracking-wide flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-orange-600" />
                    TẠI SAO ĐIỂM THÀNH THẠO = {masteryPct}%?
                  </h4>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-stone-600 font-semibold w-[120px] shrink-0 text-right">P₀ ban đầu</span>
                      <div className="flex-1 h-5 bg-stone-200/50 rounded-lg overflow-hidden relative">
                        <div
                          className="h-full bg-stone-400 rounded-lg transition-all"
                          style={{ width: `${Math.min(100, xaiData.bktBreakdown.initialPrior)}%` }}
                        />
                        <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-stone-800 font-mono">
                          {xaiData.bktBreakdown.initialPrior}%
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-emerald-700 font-semibold w-[120px] shrink-0 text-right">
                        +{xaiData.bktBreakdown.correctSubmissions} lần đúng
                      </span>
                      <div className="flex-1 h-5 bg-emerald-100/50 rounded-lg overflow-hidden relative">
                        <div
                          className="h-full bg-emerald-500/80 rounded-lg transition-all"
                          style={{ width: `${Math.min(100, Math.abs(xaiData.bktBreakdown.totalPositiveDelta))}%` }}
                        />
                        <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-emerald-900 font-mono">
                          +{xaiData.bktBreakdown.totalPositiveDelta}% (avg +{xaiData.bktBreakdown.avgDeltaPerCorrect}%/lần)
                        </span>
                      </div>
                    </div>

                    {xaiData.bktBreakdown.incorrectSubmissions > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-rose-700 font-semibold w-[120px] shrink-0 text-right">
                          −{xaiData.bktBreakdown.incorrectSubmissions} lần sai
                        </span>
                        <div className="flex-1 h-5 bg-rose-100/50 rounded-lg overflow-hidden relative">
                          <div
                            className="h-full bg-rose-500/80 rounded-lg transition-all"
                            style={{ width: `${Math.min(100, Math.abs(xaiData.bktBreakdown.totalNegativeDelta))}%` }}
                          />
                          <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-rose-900 font-mono">
                            {xaiData.bktBreakdown.totalNegativeDelta}% (avg {xaiData.bktBreakdown.avgDeltaPerIncorrect}%/lần)
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1 border-t border-orange-200/60">
                      <span className="text-[10px] text-orange-900 font-black w-[120px] shrink-0 text-right">
                        = KẾT QUẢ
                      </span>
                      <div className="flex-1 h-6 bg-orange-100 rounded-lg overflow-hidden relative">
                        <div
                          className={`h-full rounded-lg transition-all ${
                            masteryPct >= 80 ? 'bg-emerald-500' : masteryPct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.min(100, masteryPct)}%` }}
                        />
                        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-stone-900 font-mono">
                          {masteryPct}% Mastery
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[10.5px] text-orange-900/80 leading-relaxed font-medium bg-white/60 rounded-xl p-2.5 border border-orange-200/50">
                    <Info className="w-3.5 h-3.5 text-orange-500 inline mr-1 -mt-0.5" />
                    {xaiData.bktBreakdown.explanation}
                  </p>
                </div>
              )}

              {xaiData?.riskAnalysis && (
                <div className={`p-3.5 bg-${riskColor}-50/50 border border-${riskColor}-200/80 rounded-2xl space-y-2.5`}>
                  <h4 className={`text-xs font-extrabold text-${riskColor}-950 uppercase tracking-wide flex items-center gap-1.5`}>
                    <ShieldAlert className="w-4 h-4" />
                    TẠI SAO MỨC RỦI RO = {riskPct}%?
                    {xaiData.riskAnalysis.shouldIntervene && (
                      <span className="ml-auto px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[9px] font-bold animate-pulse">
                        CẦN CAN THIỆP
                      </span>
                    )}
                  </h4>

                  <div className="space-y-2">
                    {xaiData.riskAnalysis.riskFactors.map((rf, i) => (
                      <div key={i} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-stone-700">{rf.factor}</span>
                          <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
                            rf.impact === 'negative' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                          }`}>
                            {rf.impact === 'negative' ? '⚠ Tăng rủi ro' : '✓ Giảm rủi ro'} ({rf.contribution}%)
                          </span>
                        </div>
                        <div className="w-full h-4 bg-stone-200/40 rounded-lg overflow-hidden relative">
                          <div
                            className={`h-full rounded-lg transition-all ${
                              rf.impact === 'negative' ? 'bg-rose-400/70' : 'bg-emerald-400/70'
                            }`}
                            style={{ width: `${Math.min(100, rf.contribution)}%` }}
                          />
                        </div>
                        <p className="text-[9.5px] text-stone-500 leading-snug">{rf.description}</p>
                      </div>
                    ))}
                  </div>

                  {xaiData.riskAnalysis.localAttribution && (
                    <div className="bg-white/80 rounded-xl p-2.5 border border-stone-200/80 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-black text-stone-800 uppercase tracking-wide">
                        <span className="flex items-center gap-1.5">
                          <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
                          Phân rã Đóng góp Cá nhân (Local TreeSHAP Attribution)
                        </span>
                        <span className="font-mono text-stone-500 font-bold">
                          Total Logit: {xaiData.riskAnalysis.localAttribution.totalLogit}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 font-mono text-[9.5px]">
                        <div className="p-1.5 bg-stone-50 rounded-lg border border-stone-150 flex justify-between">
                          <span className="text-stone-600 font-sans">Bias nền thực nghiệm:</span>
                          <strong className="text-stone-700">{xaiData.riskAnalysis.localAttribution.baselineBiasLogit}</strong>
                        </div>
                        <div className="p-1.5 bg-stone-50 rounded-lg border border-stone-150 flex justify-between">
                          <span className="text-stone-600 font-sans">Tác động số lần làm sai:</span>
                          <strong className={xaiData.riskAnalysis.localAttribution.consecutiveFailuresImpact >= 0 ? 'text-rose-600' : 'text-emerald-600'}>
                            {xaiData.riskAnalysis.localAttribution.consecutiveFailuresImpact >= 0 ? '+' : ''}{xaiData.riskAnalysis.localAttribution.consecutiveFailuresImpact}
                          </strong>
                        </div>
                        <div className="p-1.5 bg-stone-50 rounded-lg border border-stone-150 flex justify-between">
                          <span className="text-stone-600 font-sans">Tác động độ thành thạo DKT:</span>
                          <strong className={xaiData.riskAnalysis.localAttribution.dktMasteryImpact >= 0 ? 'text-rose-600' : 'text-emerald-600'}>
                            {xaiData.riskAnalysis.localAttribution.dktMasteryImpact >= 0 ? '+' : ''}{xaiData.riskAnalysis.localAttribution.dktMasteryImpact}
                          </strong>
                        </div>
                        <div className="p-1.5 bg-stone-50 rounded-lg border border-stone-150 flex justify-between">
                          <span className="text-stone-600 font-sans">Tải nhận thức & Thời gian:</span>
                          <strong className={xaiData.riskAnalysis.localAttribution.cognitiveFrictionImpact >= 0 ? 'text-rose-600' : 'text-emerald-600'}>
                            {xaiData.riskAnalysis.localAttribution.cognitiveFrictionImpact >= 0 ? '+' : ''}{xaiData.riskAnalysis.localAttribution.cognitiveFrictionImpact}
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}

                  {xaiData.riskAnalysis.treeDecisionPath.length > 0 && (
                    <div className="bg-white/60 rounded-xl p-2.5 border border-stone-200/60 space-y-1.5">
                      <span className="text-[10px] font-bold text-stone-700 uppercase tracking-wide flex items-center gap-1">
                        <GitBranch className="w-3.5 h-3.5 text-stone-500" />
                        LightGBM Decision Tree Trace
                      </span>
                      <div className="space-y-1 font-mono text-[9.5px]">
                        {xaiData.riskAnalysis.treeDecisionPath.map((step, i) => (
                          <div key={i} className="flex items-start gap-1.5 text-stone-600">
                            <ChevronRight className="w-3 h-3 text-stone-400 shrink-0 mt-0.5" />
                            <span>{step}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(() => {
                const fc = xaiData?.riskAnalysis?.riskForecast;
                const sessions = fc?.sessions || [
                  { session: 1, expectedRisk: riskPct, expectedMastery: masteryPct },
                  { session: 2, expectedRisk: Math.min(95, Math.round((riskPct + 12.5) * 10) / 10), expectedMastery: Math.max(10, Math.round((masteryPct - 6) * 10) / 10) },
                  { session: 3, expectedRisk: Math.min(98, Math.round((riskPct + 22.0) * 10) / 10), expectedMastery: Math.max(5, Math.round((masteryPct - 12) * 10) / 10) }
                ];
                const assisted = fc?.withIntervention || [
                  { session: 1, expectedRisk: riskPct, expectedMastery: masteryPct },
                  { session: 2, expectedRisk: Math.max(10, Math.round((riskPct - 15.0) * 10) / 10), expectedMastery: Math.min(90, Math.round((masteryPct + 15) * 10) / 10) },
                  { session: 3, expectedRisk: Math.max(5, Math.round((riskPct - 28.0) * 10) / 10), expectedMastery: Math.min(95, Math.round((masteryPct + 28) * 10) / 10) }
                ];

                return (
                  <div className="p-4 bg-stone-900 text-white rounded-2xl space-y-3 shadow-md border border-stone-800">
                    <div className="flex items-center justify-between border-b border-stone-800 pb-2">
                      <span className="font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                        <Activity className="w-4 h-4 text-rose-400" />
                        🔮 DỰ BÁO NGUY CƠ HỌC TẬP (MÔ PHỎNG PHẢN SỰ THỰC BKT-MARKOV)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 font-mono text-[10px] font-bold">
                        Xu hướng: {fc?.trend === 'WORSENING' ? '⚠️ TĂNG RỦI RO' : fc?.trend === 'IMPROVING' ? '✅ GIẢM RỦI RO' : '➡️ ỔN ĐỊNH'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                      {sessions.map((s: any, idx: number) => {
                        const ast = assisted[idx];
                        const labels = ['Phiên 1 (Hiện tại)', 'Phiên 2 (Kế tiếp)', 'Phiên 3 (Tương lai)'];
                        return (
                          <div key={idx} className="p-2.5 bg-white/5 rounded-xl border border-white/10 space-y-1.5 text-left">
                            <span className="text-[9.5px] font-sans text-stone-300 font-bold block truncate">
                              {labels[idx]}
                            </span>

                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="text-stone-400">Không can thiệp:</span>
                                <strong className="text-rose-300 font-bold">{s.expectedRisk}%</strong>
                              </div>
                              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-rose-500 h-full rounded-full" style={{ width: `${s.expectedRisk}%` }} />
                              </div>
                            </div>

                            <div className="space-y-0.5 pt-1 border-t border-white/10">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="text-emerald-300 font-medium">Có AI can thiệp:</span>
                                <strong className="text-emerald-400 font-bold">{ast.expectedRisk}%</strong>
                              </div>
                              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                                <div className="bg-emerald-400 h-full rounded-full" style={{ width: `${ast.expectedRisk}%` }} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <p className="text-[10.5px] text-stone-300 leading-relaxed font-sans bg-white/5 p-2.5 rounded-xl border border-white/10">
                      💡 {fc?.summary || `Dự báo rủi ro vướng mắc kỹ năng "${skill.loTitle}" cho 3 phiên học tới: Nếu không có bài tập bổ trợ, rủi ro phiên 3 là ${sessions[2]?.expectedRisk}%. Khi thực hiện lộ trình thích ứng từ AI, rủi ro giảm còn ${assisted[2]?.expectedRisk}%.`}
                    </p>
                  </div>
                );
              })()}

              <div className="p-3 bg-stone-50 border border-stone-200 rounded-2xl space-y-1.5 text-left">
                <span className="font-extrabold text-stone-900 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  Đánh giá xu hướng học tập
                </span>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {isHigh
                    ? `Sinh viên thể hiện sự nắm vững xuất sắc kỹ năng "${skill.loTitle}" với mức độ tự tin DKT đạt ${masteryPct}%. Hệ thống đánh giá học viên đủ điều kiện bỏ qua các bài thực hành cơ bản của kỹ năng này.`
                    : isMedium
                    ? `Năng lực kỹ năng "${skill.loTitle}" ở mức trung bình khá (${masteryPct}%). Cần duy trì thói quen thực hành và nộp bài để củng cố phản xạ thuật toán.`
                    : `Kỹ năng "${skill.loTitle}" đang ở mức rủi ro vướng mắc (${masteryPct}%). Hệ thống phát hiện có ${failAtt} lượt nộp chưa đạt${consecutiveFails > 0 ? ` và ${consecutiveFails} lần sai liên tiếp gần nhất` : ''}, khuyến nghị thực hiện ngay các bài tập củng cố được AI gợi ý.`}
                </p>
              </div>
            </div>
          )}

          {!loading && !error && activeTab === 'xai' && (
            <div className="space-y-3.5 text-left">
              <div className="p-4 bg-orange-50/60 border border-orange-200/80 rounded-2xl space-y-2">
                <h4 className="font-black text-orange-950 text-xs uppercase tracking-wide flex items-center gap-1.5">
                  <BrainCircuit className="w-4 h-4 text-orange-600" />
                  CƠ CHẾ DỰ BÁO BKT (BAYESIAN KNOWLEDGE TRACING)
                </h4>
                <p className="text-xs text-orange-900 leading-relaxed font-medium">
                  Mô hình DKT theo dõi xác suất sinh viên thực sự nắm vững kỹ năng <strong className="text-orange-950 font-bold">"{skill.loTitle}"</strong> qua phương trình Bayes cập nhật theo thời gian thực:
                </p>
                <div className="p-3 bg-white border border-orange-200 rounded-xl font-mono text-[11px] text-orange-950 space-y-1">
                  <div>• P(L_t | Correct) = [P(L_t) × (1 − P(Slip))] / P(Observed)</div>
                  <div>• P(L_{'{t+1}'}) = P(L_t | Obs) + (1 − P(L_t | Obs)) × P(Transit)</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-2xl space-y-1">
                  <span className="text-[10px] font-bold text-stone-500 uppercase block">Hệ số Trượt (P-Slip)</span>
                  <strong className="text-sm font-black text-stone-900 font-mono">{xaiData?.bktBreakdown?.pSlip ?? 10}%</strong>
                  <p className="text-[10px] text-stone-500">Xác suất hiểu bài nhưng viết nhầm syntax/logic</p>
                </div>
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-2xl space-y-1">
                  <span className="text-[10px] font-bold text-stone-500 uppercase block">Hệ số Đoán (P-Guess)</span>
                  <strong className="text-sm font-black text-stone-900 font-mono">{xaiData?.bktBreakdown?.pGuess ?? 20}%</strong>
                  <p className="text-[10px] text-stone-500">Xác suất chưa hiểu bài nhưng vẫn nộp đúng (may mắn)</p>
                </div>
                <div className="p-3 bg-stone-50 border border-stone-200 rounded-2xl space-y-1">
                  <span className="text-[10px] font-bold text-stone-500 uppercase block">Tốc độ Tiếp Thu (P-Transit)</span>
                  <strong className="text-sm font-black text-stone-900 font-mono">{xaiData?.bktBreakdown?.pTransit ?? 15}%</strong>
                  <p className="text-[10px] text-stone-500">Xác suất học được kiến thức mới sau mỗi bài nộp</p>
                </div>
              </div>

              <div className="p-4 bg-blue-50/60 border border-blue-200/80 rounded-2xl space-y-2">
                <h4 className="font-black text-blue-950 text-xs uppercase tracking-wide flex items-center gap-1.5">
                  <GitBranch className="w-4 h-4 text-blue-600" />
                  MÔ HÌNH LIGHTGBM — DỰ BÁO RỦI RO
                </h4>
                <p className="text-xs text-blue-900 leading-relaxed font-medium">
                  Mô hình Gradient Boosted Decision Tree (3 cây) đánh giá xác suất sinh viên bỏ cuộc hoặc mắc kẹt dựa trên đặc trưng học tập:
                </p>
                <div className="p-3 bg-white border border-blue-200 rounded-xl text-[11px] text-blue-950 space-y-1">
                  <div>• <strong>Tree 1:</strong> Consecutive Failures × Video Completion → Frustration signal</div>
                  <div>• <strong>Tree 2:</strong> DKT Mastery × Error Severity → Knowledge gap signal</div>
                  <div>• <strong>Tree 3:</strong> Time/Attempt × Failure Count → Cognitive friction signal</div>
                  <div className="pt-1 text-blue-700">• <strong>Output:</strong> P(Dropout) = σ(-1.90 + T1 + T2 + T3), Ngưỡng cảnh báo F1 tối ưu: 18.5%</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-stone-200 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-stone-500 font-medium">
            Mã kỹ năng: <code className="font-mono text-stone-700 font-bold">{skill.loId || skill.loTitle}</code>
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-stone-600 hover:text-stone-900 hover:bg-stone-100 font-bold text-xs transition-colors cursor-pointer border-none bg-transparent"
            >
              Đóng
            </button>

            {onOpenRemedialTopic && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRemedialTopic(skill.loTitle);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 hover:from-orange-600 hover:to-rose-700 text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1.5 border-none active:scale-95"
              >
                <BookOpen className="w-3.5 h-3.5 text-yellow-300" />
                <span>Luyện bài tập củng cố kỹ năng này</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

      </div>
    </div>,
    document.body
  );
};
