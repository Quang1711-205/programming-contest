import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Repeat,
  Sparkles,
  Code2,
  ArrowRight,
  Target,
  Activity,
  BarChart3,
  PieChart,
  Layers,
  Zap,
  Compass,
  BookOpen,
  Award,
  Info,
  Timer,
  Filter,
  Brain,
  Lock,
} from 'lucide-react';
import type {
  AnalyticsDashboardDto,
  LearningEventDto,
  LivingMemoryDto,
  SkillNavigationDto,
  SkillOverviewItemDto,
  TimelineSeriesPointDto,
} from '../types/agentWorkspace.types';

interface AgentExecutiveDashboardProps {
  analyticsDashboard?: AnalyticsDashboardDto;
  skillNavigation?: SkillNavigationDto;
  livingMemory: LivingMemoryDto;
  selectedEvent: LearningEventDto | null;
  events: LearningEventDto[];
  groupId?: string;
  problemTitle?: string;
  latestVerdict?: string;
  onSelectEvent: (eventId: string) => void;
  onOpenTab1Activity?: (actionId?: string) => void;
}

const getProblemConceptBridge = (prob: {
  title: string;
  sharedAlgorithmicTags?: string[];
  relationshipLabel?: string;
}) => {
  const inherited =
    prob.sharedAlgorithmicTags && prob.sharedAlgorithmicTags.length > 0
      ? prob.sharedAlgorithmicTags.join(' · ')
      : 'Nhập xuất dữ liệu · Biến';

  const t = (prob.title || '').toLowerCase();
  let newConcept = 'Biểu thức tính toán & Ép kiểu';

  if (t.includes('nhiệt độ') || t.includes('celsius') || t.includes('fahrenheit')) {
    newConcept = 'Biểu thức toán học';
  } else if (
    t.includes('diện tích') ||
    t.includes('chu vi') ||
    t.includes('hình chữ nhật') ||
    t.includes('tam giác')
  ) {
    newConcept = 'Phép nhân & Công thức hình học';
  } else if (
    t.includes('chẵn') ||
    t.includes('lẻ') ||
    t.includes('1 đến n') ||
    t.includes('dãy số')
  ) {
    newConcept = 'Cấu trúc điều kiện / Vòng lặp';
  } else if (
    t.includes('lớn nhất') ||
    t.includes('nhỏ nhất') ||
    t.includes('max') ||
    t.includes('min')
  ) {
    newConcept = 'Cấu trúc rẽ nhánh & So sánh';
  } else if (t.includes('tổng dãy') || t.includes('giai thừa')) {
    newConcept = 'Vòng lặp tích lũy (Loop accumulation)';
  } else if (prob.relationshipLabel) {
    newConcept = prob.relationshipLabel;
  }

  return { inherited, newConcept };
};

const formatDurationShort = (sec: number): string => {
  const s = Math.max(0, Math.round(sec || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}p ${rem}s` : `${m}p`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}p`;
};

export const AgentExecutiveDashboard: React.FC<AgentExecutiveDashboardProps> = ({
  analyticsDashboard,
  skillNavigation,
  livingMemory,
  selectedEvent,
  events,
  groupId,
  problemTitle,
  latestVerdict,
  onSelectEvent,
  onOpenTab1Activity,
}) => {
  const series: TimelineSeriesPointDto[] = useMemo(() => {
    if (analyticsDashboard?.timelineSeries?.length) {
      return analyticsDashboard.timelineSeries;
    }
    const chronological = [...events].reverse();
    return chronological.map((ev) => {
      const vRaw = (ev.verdict || 'UNKNOWN').toUpperCase();
      const isAc = vRaw === 'AC' || vRaw === 'ACCEPTED' || ev.score === 100;
      const durSec = Math.max(0, Number(ev.memorySnapshot?.behaviorAndPace?.observedMetrics?.currentDurationSec ?? 0));
      const avgSec = Math.max(0, Number(ev.memorySnapshot?.behaviorAndPace?.observedMetrics?.historicalAvgDurationSec ?? 0));
      return {
        eventIndex: ev.eventIndex,
        eventId: ev.id,
        createdAt: ev.createdAt,
        problemTitle: ev.problemTitle,
        verdict: isAc ? 'AC' : vRaw === 'COMPILATION_ERROR' ? 'CE' : vRaw === 'TIME_LIMIT_EXCEEDED' ? 'TLE' : vRaw === 'RUNTIME_ERROR' ? 'RE' : vRaw,
        score: ev.score,
        passedCases: ev.passedCases,
        totalCases: ev.totalCases,
        masteryBefore: ev.memorySnapshot?.skillMastery?.masteryBefore ?? 0,
        masteryAfter: ev.memorySnapshot?.skillMastery?.masteryAfter ?? 0,
        deltaMastery: ev.memorySnapshot?.skillMastery?.deltaMastery ?? 0,
        riskBefore: ev.memorySnapshot?.skillMastery?.riskBefore ?? 0,
        riskAfter: ev.memorySnapshot?.skillMastery?.riskAfter ?? 0,
        deltaRisk: ev.memorySnapshot?.skillMastery?.deltaRisk ?? 0,
        durationSec: durSec,
        historicalAvgDurationSec: avgSec,
        paceCategory: durSec <= 25 ? 'FAST_TRIAL' : durSec >= 300 ? 'DEEP_THINKING' : 'BALANCED',
        strategyLevel: ev.strategyLevel ?? 1,
        isRepeatedError: Boolean(ev.comparativeAnalysis?.isRepeatedError),
        occurrenceIndex: ev.comparativeAnalysis?.occurrenceIndex ?? (isAc ? 0 : 1),
        errorSignature: ev.comparativeAnalysis?.errorSignature || ev.diagnosis?.primaryIssueKey || '',
        readableErrorLabel: ev.comparativeAnalysis?.readableErrorLabel || ev.diagnosis?.summary || '',
        outcomeStatus: ev.comparativeAnalysis?.previousInterventionOutcome || 'FIRST_EVENT',
        activeActions: (ev.activities || []).map((a) => a.actionId),
      };
    });
  }, [analyticsDashboard, events]);

  const kpi = useMemo(() => {
    if (analyticsDashboard?.kpiSummary) return analyticsDashboard.kpiSummary;
    const currM = livingMemory.skillMastery.masteryAfter;
    const initM = series[0]?.masteryBefore ?? currM;
    const currR = livingMemory.skillMastery.riskAfter;
    const initR = series[0]?.riskBefore ?? currR;
    const currDur = livingMemory.behaviorAndPace.observedMetrics.currentDurationSec || 0;
    const avgDur = Math.max(0, livingMemory.behaviorAndPace.observedMetrics.historicalAvgDurationSec || 0);
    const acCount = series.filter((s) => s.verdict === 'AC').length;
    const repCount = series.filter((s) => s.isRepeatedError).length;
    const firstErrCount = series.filter((s) => s.verdict !== 'AC' && !s.isRepeatedError).length;
    return {
      currentMastery: currM,
      initialMastery: initM,
      masteryDeltaFromStart: Math.round((currM - initM) * 10) / 10,
      masteryDeltaFromPrev: livingMemory.skillMastery.deltaMastery,
      masteryTarget: 70,
      currentRisk: currR,
      initialRisk: initR,
      riskDeltaFromStart: Math.round((currR - initR) * 10) / 10,
      riskDeltaFromPrev: livingMemory.skillMastery.deltaRisk,
      riskTarget: 35,
      currentDurationSec: currDur,
      historicalAvgDurationSec: avgDur,
      durationVsAvgPercent: currDur > 0 && avgDur > 0 ? Math.round(((currDur - avgDur) / avgDur) * 100) : 0,
      totalStudyTimeSec: series.reduce((acc, s) => acc + s.durationSec, 0),
      totalEvents: series.length,
      acEventsCount: acCount,
      passRatePercent: series.length ? Math.round((acCount / series.length) * 100) : 0,
      firstTimeErrorEventsCount: firstErrCount,
      repeatedErrorEventsCount: repCount,
      resolvedTransitionsCount: acCount,
      resolutionRatePercent: series.length > 1 ? Math.min(100, Math.round(((acCount + 1) / series.length) * 100)) : 0,
      latestEventIsRepeated: Boolean(selectedEvent?.comparativeAnalysis?.isRepeatedError),
      latestEventOccurrenceIndex: selectedEvent?.comparativeAnalysis?.occurrenceIndex ?? 1,
    };
  }, [analyticsDashboard, livingMemory, series, selectedEvent]);

  const activeComp = selectedEvent?.comparativeAnalysis;
  const isSelectedAc =
    selectedEvent?.verdict === 'AC' ||
    selectedEvent?.verdict === 'ACCEPTED' ||
    selectedEvent?.score === 100;

  const displayProblemTitle = useMemo(() => {
    if (problemTitle && problemTitle.trim()) return problemTitle;
    if (skillNavigation?.phaseExplanation) {
      const match = skillNavigation.phaseExplanation.match(/Bài tập "([^"]+)"/);
      if (match && match[1]) return match[1];
    }
    return selectedEvent?.problemTitle || events[0]?.problemTitle || 'Tính tổng hai số';
  }, [problemTitle, skillNavigation?.phaseExplanation, selectedEvent?.problemTitle, events]);

  const currentVerdict = useMemo(() => {
    const raw = latestVerdict || selectedEvent?.verdict || events[0]?.verdict;
    if (raw) return raw;
    return skillNavigation?.currentPhase === 'FIXING_ERRORS' ? 'COMPILATION_ERROR' : 'AC';
  }, [latestVerdict, selectedEvent?.verdict, events, skillNavigation?.currentPhase]);

  const isCurrentAc = useMemo(() => {
    const v = (currentVerdict || '').toUpperCase();
    return v === 'AC' || v === 'ACCEPTED' || skillNavigation?.currentPhase !== 'FIXING_ERRORS';
  }, [currentVerdict, skillNavigation?.currentPhase]);

  const [chartViewMode, setChartViewMode] = useState<'ALL' | 'RECENT'>('ALL');
  const [hoveredPoint, setHoveredPoint] = useState<TimelineSeriesPointDto | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoveredBar, setHoveredBar] = useState<TimelineSeriesPointDto | null>(null);
  const [hoveredPieSlice, setHoveredPieSlice] = useState<string | null>(null);

  const chart1ContainerRef = useRef<HTMLDivElement>(null);
  const [chart1Width, setChart1Width] = useState<number>(1000);

  useEffect(() => {
    const el = chart1ContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 200) {
        setChart1Width(Math.round(w));
      }
    };
    updateWidth();
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 200) {
          setChart1Width(Math.round(entry.contentRect.width));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chart1Points = useMemo(() => {
    if (chartViewMode === 'ALL' || series.length <= 25) return series;
    return series.slice(series.length - 25);
  }, [series, chartViewMode]);

  const [chart2ViewMode, setChart2ViewMode] = useState<'ALL' | 'RECENT'>('ALL');
  const chart2ContainerRef = useRef<HTMLDivElement>(null);
  const [chart2Width, setChart2Width] = useState<number>(1000);

  useEffect(() => {
    const el = chart2ContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 200) {
        setChart2Width(Math.round(w));
      }
    };
    updateWidth();
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 200) {
          setChart2Width(Math.round(entry.contentRect.width));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chart2Points = useMemo(() => {
    if (chart2ViewMode === 'ALL' || series.length <= 25) return series;
    return series.slice(series.length - 25);
  }, [series, chart2ViewMode]);

  const svgW = chart1Width;
  const svgH = 320;
  const padL = 42;
  const padR = 14;
  const padT = 26;
  const padB = 36;
  const plotW = Math.max(100, svgW - padL - padR);
  const plotH = svgH - padT - padB;

  const getX = (idx: number, total: number) => {
    if (total <= 1) return padL + plotW / 2;
    return padL + (idx / (total - 1)) * plotW;
  };
  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return padT + plotH - (clamped / 100) * plotH;
  };

  const masteryPolyline = chart1Points
    .map((pt, idx) => `${getX(idx, chart1Points.length)},${getY(pt.masteryAfter)}`)
    .join(' ');
  const riskPolyline = chart1Points
    .map((pt, idx) => `${getX(idx, chart1Points.length)},${getY(pt.riskAfter)}`)
    .join(' ');

  const chart1XStep = useMemo(() => {
    const total = chart1Points.length;
    if (total <= 15) return 1;
    if (total <= 35) return 2;
    if (total <= 70) return 5;
    if (total <= 140) return 10;
    return 20;
  }, [chart1Points.length]);

  const svgW2 = chart2Width;
  const svgH2 = 410;
  const padL2 = 72;
  const padR2 = 24;
  const padT2 = 28;
  const padB2 = 36;
  const plotW2 = Math.max(100, svgW2 - padL2 - padR2);
  const plotH2 = svgH2 - padT2 - padB2;

  const maxDurInChart2 = useMemo(() => {
    const rawMax = Math.max(...chart2Points.map((p) => p.durationSec), kpi.historicalAvgDurationSec, 300);
    return rawMax;
  }, [chart2Points, kpi.historicalAvgDurationSec]);

  const getDurationY = (sec: number) => {
    const clamped = Math.max(0, Math.min(maxDurInChart2, sec));
    const norm = Math.sqrt(clamped) / Math.sqrt(maxDurInChart2);
    return padT2 + plotH2 - norm * plotH2;
  };

  const chart2XStep = useMemo(() => {
    const total = chart2Points.length;
    if (total <= 15) return 1;
    if (total <= 35) return 2;
    if (total <= 70) return 5;
    if (total <= 140) return 10;
    return 20;
  }, [chart2Points.length]);

  const pacingStats = useMemo(() => {
    const activePoints = chart2Points.length > 0 ? chart2Points : series;
    const total = activePoints.length || 1;
    let fastCount = 0;
    let deepCount = 0;
    let balancedCount = 0;

    for (const s of activePoints) {
      if (s.durationSec <= 25) {
        fastCount += 1;
      } else if (s.durationSec >= 300) {
        deepCount += 1;
      } else {
        balancedCount += 1;
      }
    }

    const rawFast = (fastCount / total) * 100;
    const rawBalanced = (balancedCount / total) * 100;
    const rawDeep = (deepCount / total) * 100;
    const floors = [Math.floor(rawFast), Math.floor(rawBalanced), Math.floor(rawDeep)];
    let remainder = 100 - (floors[0] + floors[1] + floors[2]);
    const remainders = [
      { idx: 0, frac: rawFast - floors[0], count: fastCount },
      { idx: 1, frac: rawBalanced - floors[1], count: balancedCount },
      { idx: 2, frac: rawDeep - floors[2], count: deepCount },
    ].sort((a, b) => b.frac - a.frac || b.count - a.count);

    for (let i = 0; i < remainders.length && remainder > 0; i++) {
      if (remainders[i].count > 0) {
        floors[remainders[i].idx] += 1;
        remainder -= 1;
      }
    }
    const [fastPct, balancedPct, deepPct] = activePoints.length > 0 ? floors : [0, 0, 0];

    const validDurations = activePoints.map((s) => s.durationSec).filter((d) => d > 0);
    const minDuration = validDurations.length ? Math.min(...validDurations) : 0;
    const maxDuration = activePoints.length ? Math.max(...activePoints.map((s) => s.durationSec)) : 0;

    return {
      fastCount,
      deepCount,
      balancedCount,
      fastPct,
      deepPct,
      balancedPct,
      minDuration,
      maxDuration,
      isHighGuessingRate: fastPct >= 50,
    };
  }, [chart2Points, series]);

  const pacingPieSegments = useMemo(() => {
    const items = [
      {
        key: 'fast',
        label: 'Nộp vội (≤25s)',
        sublabel: 'Thử-và-sai liên tục',
        count: pacingStats.fastCount,
        pct: pacingStats.fastPct,
        color: '#f59e0b',
        dotClass: 'bg-amber-500',
        textColor: 'text-amber-900',
      },
      {
        key: 'balanced',
        label: 'Cân bằng (25s - 5p)',
        sublabel: 'Tư duy kiểm thử chuẩn',
        count: pacingStats.balancedCount,
        pct: pacingStats.balancedPct,
        color: '#0284c7',
        dotClass: 'bg-sky-600',
        textColor: 'text-sky-900',
      },
      {
        key: 'deep',
        label: 'Suy nghĩ sâu (≥5p)',
        sublabel: 'Phân tích thuật toán sâu',
        count: pacingStats.deepCount,
        pct: pacingStats.deepPct,
        color: '#8b5cf6',
        dotClass: 'bg-violet-600',
        textColor: 'text-violet-900',
      },
    ].filter((item) => item.count > 0);

    const total = items.reduce((sum, item) => sum + item.count, 0) || 1;
    let currentAngle = -Math.PI / 2;

    return items.map((item) => {
      const sliceAngle = (item.count / total) * 2 * Math.PI;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sliceAngle;
      currentAngle = endAngle;

      const midAngle = startAngle + sliceAngle / 2;
      const r = 86;
      const cx = 100;
      const cy = 100;

      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);

      const largeArc = sliceAngle > Math.PI ? 1 : 0;
      const pathD = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;

      const labelR = 54;
      const labelX = cx + labelR * Math.cos(midAngle);
      const labelY = cy + labelR * Math.sin(midAngle);

      return {
        ...item,
        startAngle,
        endAngle,
        sliceAngle,
        pathD,
        labelX,
        labelY,
      };
    });
  }, [pacingStats]);

  const hoveredPieSliceItem = useMemo(() => {
    if (!hoveredPieSlice) return null;
    return pacingPieSegments.find((seg) => seg.key === hoveredPieSlice) || null;
  }, [pacingPieSegments, hoveredPieSlice]);

  const [skillFilter, setSkillFilter] = useState<'ALL' | 'WEAK' | 'CONSOLIDATING' | 'MASTERED'>('ALL');

  const allSkills = useMemo(() => {
    if (analyticsDashboard?.allSkillsOverview && analyticsDashboard.allSkillsOverview.length > 0) {
      return analyticsDashboard.allSkillsOverview;
    }
    return [
      {
        skillTag: livingMemory.skillMastery.skillTag,
        isCurrentSkill: true,
        masteryScore: kpi.currentMastery,
        riskScore: kpi.currentRisk,
        solvedProblemsCount: kpi.acEventsCount,
        totalProblemsCount: 5,
        submissionsCount: kpi.totalEvents,
        hasAttempted: true,
        status:
          kpi.currentMastery >= 70
            ? 'MASTERED'
            : kpi.currentMastery < 35 || kpi.currentRisk >= 55
              ? 'WEAK_RISK'
              : 'CONSOLIDATING',
      } as SkillOverviewItemDto,
    ];
  }, [analyticsDashboard, livingMemory, kpi]);

  const activeSkills = useMemo(() => {
    return allSkills.filter(
      (s) => Number(s.submissionsCount || 0) > 0 || Number(s.solvedProblemsCount || 0) > 0
    );
  }, [allSkills]);

  const skillCounts = useMemo(() => {
    const weak = activeSkills.filter(
      (s) => s.status === 'WEAK_RISK' || s.masteryScore < 35 || s.riskScore >= 60
    ).length;
    const consolidating = activeSkills.filter(
      (s) =>
        (s.status === 'CONSOLIDATING' || (s.masteryScore >= 35 && s.masteryScore < 70)) &&
        s.status !== 'WEAK_RISK' &&
        s.riskScore < 60
    ).length;
    const mastered = activeSkills.filter(
      (s) => s.status === 'MASTERED' || (s.masteryScore >= 70 && s.riskScore < 35)
    ).length;
    return { all: activeSkills.length, weak, consolidating, mastered };
  }, [activeSkills]);

  const filteredSkills = useMemo(() => {
    if (skillFilter === 'WEAK') {
      return activeSkills.filter(
        (s) => s.status === 'WEAK_RISK' || s.masteryScore < 35 || s.riskScore >= 60
      );
    }
    if (skillFilter === 'CONSOLIDATING') {
      return activeSkills.filter(
        (s) =>
          (s.status === 'CONSOLIDATING' || (s.masteryScore >= 35 && s.masteryScore < 70)) &&
          s.status !== 'WEAK_RISK' &&
          s.riskScore < 60
      );
    }
    if (skillFilter === 'MASTERED') {
      return activeSkills.filter(
        (s) => s.status === 'MASTERED' || (s.masteryScore >= 70 && s.riskScore < 35)
      );
    }
    return activeSkills;
  }, [activeSkills, skillFilter]);

  const verdictDist = useMemo(() => {
    if (analyticsDashboard?.verdictDistribution?.length) {
      return analyticsDashboard.verdictDistribution;
    }
    const counts: Record<string, number> = { AC: 0, WA: 0, CE: 0, TLE: 0, RE: 0 };
    series.forEach((s) => {
      const k = counts[s.verdict] !== undefined ? s.verdict : 'WA';
      counts[k] = (counts[k] || 0) + 1;
    });
    const meta = [
      { verdict: 'AC', label: 'Đúng (AC)', color: '#10b981' },
      { verdict: 'WA', label: 'Sai kết quả (WA)', color: '#f59e0b' },
      { verdict: 'CE', label: 'Lỗi biên dịch (CE)', color: '#ef4444' },
      { verdict: 'TLE', label: 'Quá thời gian (TLE)', color: '#8b5cf6' },
      { verdict: 'RE', label: 'Lỗi thực thi (RE)', color: '#ec4899' },
    ];
    return meta
      .map((m) => ({
        ...m,
        count: counts[m.verdict] || 0,
        percentage: series.length ? Math.round(((counts[m.verdict] || 0) / series.length) * 100) : 0,
      }))
      .filter((d) => d.count > 0);
  }, [analyticsDashboard, series]);

  const handleNavigateProblem = (problemId: string) => {
    if (!problemId) return;
    const url = groupId
      ? `/practice/${problemId}?fromGroup=true&groupId=${groupId}`
      : `/practice/${problemId}`;
    window.location.href = url;
  };

  return (
    <div className="space-y-5 font-sans" style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}>
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-black text-xs flex items-center justify-center shadow-sm">
              01
            </span>
            <div>
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                Tổng quan quá trình học tập
              </h3>
              <p className="text-xs text-slate-500">
                Tổng hợp định lượng xuyên suốt <strong className="text-slate-700">{kpi.totalEvents} phiên nộp bài</strong> từ lúc bắt đầu đến Sự kiện hiện tại
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
              Kỹ năng: <strong className="text-indigo-700">{livingMemory.skillMastery.skillTag}</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col justify-between shadow-2xs hover:shadow-xs transition-shadow">
            <div>
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5 truncate">
                  <Target className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  1. Độ Thành Thạo (M)
                </span>
                <div className="relative group/tip inline-flex items-center shrink-0">
                  <Info className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 cursor-pointer transition-colors" />
                  <div className="absolute right-0 bottom-full mb-2 hidden group-hover/tip:flex flex-col items-end w-56 z-50 pointer-events-none">
                    <div className="bg-slate-900 text-slate-100 text-[10.5px] rounded-lg py-1.5 px-2.5 shadow-xl leading-relaxed text-left font-medium">
                      Mô hình DKT đo lường xác suất người học làm chủ kỹ năng hiện tại dựa trên chuỗi bài nộp (Chuẩn làm chủ ≥ 70%).
                    </div>
                    <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1 mr-1.5" />
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-slate-900 tracking-tight">{kpi.currentMastery}%</span>
                <span className="text-xs text-slate-400 font-semibold">/ 100%</span>
              </div>

              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${kpi.masteryDeltaFromPrev >= 0
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                >
                  {kpi.masteryDeltaFromPrev >= 0 ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  <span>
                    {kpi.masteryDeltaFromPrev >= 0 ? `+${kpi.masteryDeltaFromPrev}%` : `${kpi.masteryDeltaFromPrev}%`} phiên này
                  </span>
                </span>
                <span
                  className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${kpi.currentMastery >= 70
                    ? 'bg-emerald-100 text-emerald-800'
                    : kpi.currentMastery >= 40
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-700'
                    }`}
                >
                  {kpi.currentMastery >= 70
                    ? 'Làm chủ'
                    : kpi.currentMastery >= 40
                      ? 'Đang phát triển'
                      : 'Xây nền tảng'}
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-500 font-medium">Mục tiêu chuẩn:</span>
                  <span className="font-bold text-emerald-700">≥ {kpi.masteryTarget}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden relative">
                  <div className="absolute top-0 bottom-0 left-[70%] w-0.5 bg-slate-300 z-10" />
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${kpi.currentMastery >= 70
                      ? 'bg-emerald-500'
                      : kpi.currentMastery >= 40
                        ? 'bg-amber-500'
                        : 'bg-orange-500'
                      }`}
                    style={{ width: `${Math.min(100, Math.max(4, kpi.currentMastery))}%` }}
                  />
                </div>
              </div>
            </div>

            <div
              className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 truncate"
              title={`Khởi điểm ${kpi.initialMastery}% (${kpi.masteryDeltaFromStart >= 0 ? '+' : ''}${kpi.masteryDeltaFromStart}% toàn trình) · ${kpi.currentMastery >= 70
                ? 'Đã đạt chuẩn làm chủ kỹ năng.'
                : `Cần thêm +${Math.max(0, Math.round((70 - kpi.currentMastery) * 10) / 10)}% để đạt ngưỡng Làm chủ.`
                }`}
            >
              Khởi điểm {kpi.initialMastery}% ({kpi.masteryDeltaFromStart >= 0 ? '+' : ''}
              {kpi.masteryDeltaFromStart}% toàn trình) ·{' '}
              {kpi.currentMastery >= 70
                ? 'Đã đạt chuẩn làm chủ'
                : `Còn thiếu +${Math.max(0, Math.round((70 - kpi.currentMastery) * 10) / 10)}%`}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col justify-between shadow-2xs hover:shadow-xs transition-shadow">
            <div>
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5 truncate">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  2. Chỉ Số Rủi Ro (R)
                </span>
                <div className="relative group/tip inline-flex items-center shrink-0">
                  <Info className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 cursor-pointer transition-colors" />
                  <div className="absolute right-0 bottom-full mb-2 hidden group-hover/tip:flex flex-col items-end w-56 z-50 pointer-events-none">
                    <div className="bg-slate-900 text-slate-100 text-[10.5px] rounded-lg py-1.5 px-2.5 shadow-xl leading-relaxed text-left font-medium">
                      Đo lường xác suất người học tái phạm lỗi cũ hoặc vấp phải bẫy tương tự khi gặp bài toán mới (Ngưỡng an toàn &lt; 35%).
                    </div>
                    <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1 mr-1.5" />
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-slate-900 tracking-tight">{kpi.currentRisk}%</span>
                <span className="text-xs text-slate-400 font-semibold">/ 100%</span>
              </div>

              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${kpi.riskDeltaFromPrev <= 0
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                >
                  <span>
                    {kpi.riskDeltaFromPrev > 0 ? `+${kpi.riskDeltaFromPrev}%` : `${kpi.riskDeltaFromPrev}%`} phiên này
                  </span>
                </span>
                <span
                  className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${kpi.currentRisk < 35
                    ? 'bg-emerald-100 text-emerald-800'
                    : kpi.currentRisk <= 60
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                    }`}
                >
                  {kpi.currentRisk < 35 ? 'An toàn' : kpi.currentRisk <= 60 ? 'Lưu ý' : 'Dễ lặp lỗi'}
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-500 font-medium">Ngưỡng an toàn:</span>
                  <span className="font-bold text-emerald-700">&lt; {kpi.riskTarget}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden relative">
                  <div className="absolute top-0 bottom-0 left-[35%] w-0.5 bg-slate-300 z-10" />
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${kpi.currentRisk < 35
                      ? 'bg-emerald-500'
                      : kpi.currentRisk <= 60
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                      }`}
                    style={{ width: `${Math.min(100, Math.max(4, kpi.currentRisk))}%` }}
                  />
                </div>
              </div>
            </div>

            <div
              className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 truncate"
              title={
                kpi.currentRisk < 35
                  ? 'Rủi ro thấp, người học ít có nguy cơ lặp lại lỗi cũ.'
                  : `Mức rủi ro ${kpi.currentRisk > 60 ? 'cao' : 'trung bình'}, cần hạ -${Math.max(0, Math.round((kpi.currentRisk - 35) * 10) / 10)}% qua bài củng cố.`
              }
            >
              {kpi.currentRisk < 35
                ? 'Rủi ro thấp · Đang kiểm soát tốt nguy cơ lặp lỗi'
                : `Rủi ro ${kpi.currentRisk > 60 ? 'cao' : 'trung bình'} · Cần hạ -${Math.max(0, Math.round((kpi.currentRisk - 35) * 10) / 10)}% qua bài củng cố`}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col justify-between shadow-2xs hover:shadow-xs transition-shadow">
            <div>
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5 truncate">
                  <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  3. Nhịp Độ & Thời Gian
                </span>
                <div className="relative group/tip inline-flex items-center shrink-0">
                  <Info className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 cursor-pointer transition-colors" />
                  <div className="absolute right-0 bottom-full mb-2 hidden group-hover/tip:flex flex-col items-end w-56 z-50 pointer-events-none">
                    <div className="bg-slate-900 text-slate-100 text-[10.5px] rounded-lg py-1.5 px-2.5 shadow-xl leading-relaxed text-left font-medium">
                      So sánh thời gian giải bài ở phiên này với mức trung bình lịch sử để phát hiện nộp vội hay suy nghĩ sâu.
                    </div>
                    <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1 mr-1.5" />
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-slate-900 tracking-tight truncate">
                  {livingMemory.behaviorAndPace.observedMetrics.currentDurationFormatted ||
                    formatDurationShort(kpi.currentDurationSec)}
                </span>
              </div>

              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${kpi.currentDurationSec <= 25
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-sky-50 text-sky-700 border border-sky-200'
                    }`}
                >
                  <span>
                    {kpi.durationVsAvgPercent >= 0 ? `+${kpi.durationVsAvgPercent}%` : `${kpi.durationVsAvgPercent}%`} so với TB
                  </span>
                </span>
                <span
                  className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 truncate max-w-[130px]"
                  title={livingMemory.learningStyle.currentStyle}
                >
                  {livingMemory.learningStyle.currentStyle}
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-500 font-medium">TB lịch sử:</span>
                  <span className="font-bold text-slate-800">
                    {livingMemory.behaviorAndPace.observedMetrics.historicalAvgDurationFormatted ||
                      formatDurationShort(kpi.historicalAvgDurationSec)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden relative">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${kpi.currentDurationSec <= 25
                      ? 'bg-amber-500'
                      : kpi.currentDurationSec >= 300
                        ? 'bg-violet-500'
                        : 'bg-sky-500'
                      }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(8, (kpi.currentDurationSec / Math.max(kpi.historicalAvgDurationSec * 1.5, 180)) * 100),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div
              className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 truncate"
              title={`Mật độ ~${livingMemory.behaviorAndPace.observedMetrics.submissionsPerDayAvg} bài/ngày · 5 phiên gần nhất: ${livingMemory.behaviorAndPace.observedMetrics.recent5RangeFormatted}`}
            >
              Mật độ ~{livingMemory.behaviorAndPace.observedMetrics.submissionsPerDayAvg} bài/ngày · 5 phiên gần nhất:{' '}
              {livingMemory.behaviorAndPace.observedMetrics.recent5RangeFormatted}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col justify-between shadow-2xs hover:shadow-xs transition-shadow">
            <div>
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5 truncate">
                  <Repeat className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                  4. Bộ Nhớ Lỗi & Hiệu Quả
                </span>
                <div className="relative group/tip inline-flex items-center shrink-0">
                  <Info className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 cursor-pointer transition-colors" />
                  <div className="absolute right-0 bottom-full mb-2 hidden group-hover/tip:flex flex-col items-end w-56 z-50 pointer-events-none">
                    <div className="bg-slate-900 text-slate-100 text-[10.5px] rounded-lg py-1.5 px-2.5 shadow-xl leading-relaxed text-left font-medium">
                      Ghi nhớ chữ ký lỗi của từng phiên, phân biệt lỗi mới xuất hiện hay lặp lại và đo lường tỷ lệ sửa lỗi thành công sau khi Agent can thiệp.
                    </div>
                    <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1 mr-1.5" />
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-slate-900 tracking-tight">
                  {kpi.acEventsCount}/{kpi.totalEvents}
                </span>
                <span className="text-xs text-slate-400 font-semibold">phiên AC ({kpi.passRatePercent}%)</span>
              </div>

              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${isSelectedAc
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : activeComp?.isRepeatedError
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}
                >
                  {isSelectedAc
                    ? 'Đã đúng (AC)'
                    : activeComp?.isRepeatedError
                      ? `Lặp lại lỗi #${activeComp.occurrenceIndex}`
                      : 'Lỗi mới lần đầu'}
                </span>
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-violet-100 text-violet-800">
                  Khắc phục: {kpi.resolutionRatePercent}%
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-500 font-medium">Phân bố lỗi:</span>
                  <span className="font-semibold text-slate-700">
                    Lần đầu: {kpi.firstTimeErrorEventsCount} · Lặp: {kpi.repeatedErrorEventsCount}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden relative">
                  <div
                    className="h-full rounded-full bg-violet-500 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(5, kpi.resolutionRatePercent))}%` }}
                  />
                </div>
              </div>
            </div>

            <div
              className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 truncate"
              title={
                isSelectedAc
                  ? 'Sự kiện này đã vượt qua bộ test · Đạt chuẩn AC.'
                  : activeComp?.isRepeatedError
                    ? `Lặp lại lỗi ➔ Agent nâng cấp hỗ trợ L${selectedEvent?.strategyLevel || 2} để phá vỡ điểm nghẽn.`
                    : 'Lỗi lần đầu ➔ Agent gợi mở vị trí và câu hỏi Socratic.'
              }
            >
              {isSelectedAc
                ? 'Sự kiện này đã vượt qua bộ test · Đạt chuẩn AC'
                : activeComp?.isRepeatedError
                  ? `Lặp lại lỗi ➔ Agent nâng cấp hỗ trợ L${selectedEvent?.strategyLevel || 2} phá vỡ điểm nghẽn`
                  : 'Lỗi lần đầu ➔ Agent gợi mở vị trí & câu hỏi Socratic'}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 sm:p-4.5 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 shadow-2xs">
                  <TrendingUp className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2 flex-wrap">
                    Biểu đồ diễn biến Thành thạo và Rủi ro qua các phiên nộp bài
                  </h4>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">

                {series.length > 20 && (
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setChartViewMode('ALL')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${chartViewMode === 'ALL'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      Toàn bộ ({series.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartViewMode('RECENT')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${chartViewMode === 'RECENT'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      25 phiên gần nhất
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div
              ref={chart1ContainerRef}
              className="relative bg-white rounded-xl border border-slate-200/80 p-2 sm:p-2.5 overflow-visible"
              onMouseLeave={() => {
                setHoveredPoint(null);
                setHoverIndex(null);
              }}
            >
              {hoveredPoint && hoverIndex !== null && (() => {
                const hoverPct = (getX(hoverIndex, chart1Points.length) / svgW) * 100;
                const clampedLeft = Math.min(82, Math.max(18, hoverPct));
                const isAc = hoveredPoint.verdict === 'AC' || hoveredPoint.verdict === 'ACCEPTED';
                const cyM = getY(hoveredPoint.masteryAfter);
                const isHigh = cyM < 130;

                return (
                  <div
                    className="absolute z-30 pointer-events-none transition-all duration-100 ease-out"
                    style={{
                      left: `${clampedLeft}%`,
                      top: isHigh ? 'auto' : '14px',
                      bottom: isHigh ? '18px' : 'auto',
                      transform: 'translateX(-50%)',
                    }}
                  >
                    <div className="bg-white/98 backdrop-blur-md text-slate-900 rounded-xl shadow-2xl border border-slate-200/90 p-3.5 w-72 sm:w-80 text-xs space-y-2.5 ring-1 ring-slate-900/5">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-150 pb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 animate-ping" />
                          <span className="font-black text-slate-900 text-sm">
                            Phiên nộp bài #{hoveredPoint.eventIndex}
                          </span>
                          <span className="text-[10.5px] text-slate-500 font-medium">
                            ({formatDurationShort(hoveredPoint.durationSec)})
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${isAc
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : hoveredPoint.verdict === 'CE'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                        >
                          {hoveredPoint.verdict} {hoveredPoint.passedCases !== undefined ? `(${hoveredPoint.passedCases}/${hoveredPoint.totalCases})` : ''}
                        </span>
                      </div>

                      {hoveredPoint.problemTitle && (
                        <div className="text-[11px] font-bold text-slate-700 truncate">
                          <span className="text-slate-400 font-normal">Bài: </span>
                          {hoveredPoint.problemTitle}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2 bg-slate-50/90 rounded-lg p-2.5 border border-slate-200/70">
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                            <span>Thành thạo (M)</span>
                            <span
                              className={`text-[9.5px] font-black ${hoveredPoint.deltaMastery >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                            >
                              {hoveredPoint.deltaMastery >= 0 ? '+' : ''}{hoveredPoint.deltaMastery}%
                            </span>
                          </div>
                          <div className="text-lg font-black text-emerald-600">
                            {hoveredPoint.masteryAfter}%
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, hoveredPoint.masteryAfter))}%` }}
                            />
                          </div>
                        </div>

                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                            <span>Rủi ro (R)</span>
                            <span
                              className={`text-[9.5px] font-black ${hoveredPoint.deltaRisk <= 0 ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                            >
                              {hoveredPoint.deltaRisk >= 0 ? '+' : ''}{hoveredPoint.deltaRisk}%
                            </span>
                          </div>
                          <div className="text-lg font-black text-rose-600">
                            {hoveredPoint.riskAfter}%
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-rose-500 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, hoveredPoint.riskAfter))}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="text-[10px] text-indigo-600 text-center font-bold pt-1 border-t border-slate-100">
                        👉 Nhấn vào điểm để xem chi tiết chẩn đoán code
                      </div>
                    </div>
                  </div>
                );
              })()}

              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
                className="w-full h-72 sm:h-80 md:h-[340px] select-none block"
              >
                {[
                  { val: 100, label: '100%', stroke: '#e2e8f0', dash: '' },
                  { val: 70, label: '70% (Chuẩn M)', stroke: '#10b981', dash: '4 4' },
                  { val: 35, label: '35% (Ngưỡng an toàn R)', stroke: '#f43f5e', dash: '4 4' },
                  { val: 0, label: '0%', stroke: '#e2e8f0', dash: '' },
                ].map((g) => {
                  const y = getY(g.val);
                  return (
                    <g key={g.val}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke={g.stroke}
                        strokeWidth={1}
                        strokeDasharray={g.dash}
                        opacity={g.dash ? 0.75 : 0.9}
                      />
                      <line
                        x1={padL - 4}
                        y1={y}
                        x2={padL}
                        y2={y}
                        stroke="#94a3b8"
                        strokeWidth="1.5"
                      />
                      <text
                        x={padL - 7}
                        y={y + 3.5}
                        textAnchor="end"
                        fontSize="9.5"
                        fontFamily="'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
                        fill="#64748b"
                        fontWeight="700"
                      >
                        {g.val}%
                      </text>
                    </g>
                  );
                })}

                <line
                  x1={padL}
                  y1={padT - 8}
                  x2={padL}
                  y2={svgH - padB}
                  stroke="#94a3b8"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <text
                  x={padL}
                  y={padT - 13}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
                  fontWeight="800"
                  fill="#64748b"
                >
                  (%)
                </text>

                <line
                  x1={padL}
                  y1={svgH - padB}
                  x2={svgW - padR + 6}
                  y2={svgH - padB}
                  stroke="#94a3b8"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />

                {chart1Points.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={masteryPolyline}
                    />
                    <polyline
                      fill="none"
                      stroke="#f43f5e"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={riskPolyline}
                    />
                  </>
                )}

                {chart1Points.map((pt, idx) => {
                  const cx = getX(idx, chart1Points.length);
                  const bandW = chart1Points.length > 1 ? plotW / (chart1Points.length - 1) : plotW;
                  return (
                    <rect
                      key={`hit-${pt.eventId}`}
                      x={cx - bandW / 2}
                      y={0}
                      width={bandW}
                      height={svgH}
                      fill="white"
                      opacity={0}
                      pointerEvents="all"
                      className="cursor-pointer"
                      onMouseEnter={() => {
                        setHoveredPoint(pt);
                        setHoverIndex(idx);
                      }}
                      onClick={() => onSelectEvent(pt.eventId)}
                    />
                  );
                })}

                {chart1Points.map((pt, idx) => {
                  const cx = getX(idx, chart1Points.length);
                  const cyM = getY(pt.masteryAfter);
                  const cyR = getY(pt.riskAfter);
                  const isFirst = idx === 0;
                  const isLast = idx === chart1Points.length - 1;
                  const isSelected = selectedEvent?.id === pt.eventId;
                  const isHovered = hoveredPoint?.eventId === pt.eventId;
                  const isHighlighted = isSelected || isHovered;

                  const halfStep = Math.max(1, Math.floor(chart1XStep / 2));
                  const isRegularStep =
                    pt.eventIndex % chart1XStep === 0 &&
                    idx >= halfStep &&
                    chart1Points.length - 1 - idx >= halfStep;
                  const shouldShowLabel = isFirst || isLast || isHighlighted || isRegularStep;

                  return (
                    <g
                      key={pt.eventId}
                      className="cursor-pointer group"
                      onMouseEnter={() => {
                        setHoveredPoint(pt);
                        setHoverIndex(idx);
                      }}
                      onClick={() => onSelectEvent(pt.eventId)}
                    >
                      {isHighlighted && (
                        <line
                          x1={cx}
                          y1={padT}
                          x2={cx}
                          y2={svgH - padB}
                          stroke="#6366f1"
                          strokeWidth={isSelected ? 2 : 1.5}
                          strokeDasharray="2 2"
                        />
                      )}

                      {isHighlighted && (
                        <>
                          <circle cx={cx} cy={cyM} r={9} fill="#10b981" opacity={0.25} />
                          <circle cx={cx} cy={cyR} r={9} fill="#f43f5e" opacity={0.25} />
                        </>
                      )}

                      <circle
                        cx={cx}
                        cy={cyM}
                        r={isHighlighted ? 6.5 : 4}
                        fill={pt.verdict === 'AC' ? '#059669' : '#10b981'}
                        stroke="#ffffff"
                        strokeWidth={isHighlighted ? 2.5 : 1.5}
                      />

                      <circle
                        cx={cx}
                        cy={cyR}
                        r={isHighlighted ? 6.5 : 4}
                        fill={pt.isRepeatedError ? '#dc2626' : '#f43f5e'}
                        stroke="#ffffff"
                        strokeWidth={isHighlighted ? 2.5 : 1.5}
                      />

                      {shouldShowLabel ? (
                        <text
                          x={cx}
                          y={svgH - 12}
                          textAnchor="middle"
                          fontSize={isHighlighted ? '10.5' : '9.5'}
                          fontFamily="'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
                          fontWeight={isHighlighted ? '900' : isFirst || isLast ? '800' : '600'}
                          fill={isHighlighted ? '#4338ca' : isFirst || isLast ? '#334155' : '#64748b'}
                        >
                          #{pt.eventIndex}
                        </text>
                      ) : (
                        <circle cx={cx} y={svgH - 16} r={1.2} fill="#cbd5e1" opacity={0.8} />
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/60">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </span>
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  Biểu đồ phân tích thời gian làm bài
                  <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full lowercase">
                    {chart2Points.length} phiên nộp bài
                  </span>
                </h4>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="hidden md:flex items-center gap-3 text-[10.5px] font-semibold text-slate-600">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                  Nộp vội (&le;25s)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-600 inline-block" />
                  Cân bằng (25s - 5p)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-violet-600 inline-block" />
                  Suy nghĩ sâu (&ge;5p)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-0.5 border-t border-dashed border-indigo-600 inline-block" />
                  TB: {formatDurationShort(kpi.historicalAvgDurationSec)}
                </span>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setChart2ViewMode('ALL')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${chart2ViewMode === 'ALL'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  Toàn bộ ({series.length})
                </button>
                <button
                  type="button"
                  onClick={() => setChart2ViewMode('RECENT')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${chart2ViewMode === 'RECENT'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  25 phiên gần nhất
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div
              ref={chart2ContainerRef}
              className="lg:col-span-8 xl:col-span-9 bg-white rounded-xl border border-slate-200/90 p-3 h-[430px] flex flex-col justify-between relative shadow-2xs select-none"
              onMouseLeave={() => setHoveredBar(null)}
            >
              {hoveredBar && (
                <div className="absolute top-2.5 right-3.5 z-20 pointer-events-none bg-white/98 backdrop-blur-md text-slate-800 p-2.5 rounded-xl shadow-xl border border-slate-200/90 text-[11px] leading-tight space-y-1.5 ring-1 ring-slate-900/5 min-w-[230px]">
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                    <span className="font-black text-slate-900 text-xs flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-indigo-600" />
                      Phiên #{hoveredBar.eventIndex}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-black ${hoveredBar.verdict === 'AC'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                        }`}
                    >
                      {hoveredBar.verdict}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-slate-500 font-medium">Thời gian giải bài:</span>
                    <span className="font-black text-slate-900 text-xs">{formatDurationShort(hoveredBar.durationSec)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-medium">So với TB ({formatDurationShort(kpi.historicalAvgDurationSec)}):</span>
                    {(() => {
                      const diffPct = Math.round(
                        ((hoveredBar.durationSec - kpi.historicalAvgDurationSec) /
                          (kpi.historicalAvgDurationSec || 1)) *
                        100
                      );
                      return (
                        <span className={`font-bold ${diffPct > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {diffPct > 0 ? `+${diffPct}%` : `${diffPct}%`}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <span className="text-slate-500 font-medium">Phân loại nhịp độ:</span>
                    <span
                      className={`font-black ${hoveredBar.durationSec <= 25
                        ? 'text-amber-700'
                        : hoveredBar.durationSec >= 300
                          ? 'text-violet-700'
                          : 'text-sky-700'
                        }`}
                    >
                      {hoveredBar.durationSec <= 25
                        ? 'Nộp vội (≤ 25s)'
                        : hoveredBar.durationSec >= 300
                          ? 'Suy nghĩ sâu (≥ 5p)'
                          : 'Cân bằng'}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-indigo-600 font-semibold pt-0.5 flex items-center justify-end gap-1">
                    Nhấn để đối chiếu phiên này <ArrowRight className="w-2.5 h-2.5" />
                  </div>
                </div>
              )}

              <svg
                width={svgW2}
                height={svgH2}
                viewBox={`0 0 ${svgW2} ${svgH2}`}
                className="w-full h-full overflow-visible font-sans"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                <defs>
                  <linearGradient id="amberBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#d97706" />
                  </linearGradient>
                  <linearGradient id="skyBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#0284c7" />
                  </linearGradient>
                  <linearGradient id="violetBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a78bfa" />
                    <stop offset="100%" stopColor="#7c3aed" />
                  </linearGradient>
                </defs>

                {(() => {
                  const yMax = padT2;
                  const yDeep = getDurationY(300);
                  const yAvg = getDurationY(kpi.historicalAvgDurationSec);
                  const yFast = getDurationY(25);
                  const yBase = padT2 + plotH2;

                  return (
                    <g>
                      <rect
                        x={padL2}
                        y={yMax}
                        width={plotW2}
                        height={Math.max(0, yDeep - yMax)}
                        fill="#8b5cf6"
                        fillOpacity={0.035}
                        rx={3}
                      />
                      <rect
                        x={padL2}
                        y={yDeep}
                        width={plotW2}
                        height={Math.max(0, yFast - yDeep)}
                        fill="#0284c7"
                        fillOpacity={0.025}
                        rx={3}
                      />
                      <rect
                        x={padL2}
                        y={yFast}
                        width={plotW2}
                        height={Math.max(0, yBase - yFast)}
                        fill="#f59e0b"
                        fillOpacity={0.045}
                        rx={3}
                      />

                      <line
                        x1={padL2}
                        y1={yDeep}
                        x2={padL2 + plotW2}
                        y2={yDeep}
                        stroke="#8b5cf6"
                        strokeWidth={1}
                        strokeDasharray="4 3"
                        opacity={0.5}
                      />
                      <text
                        x={padL2 - 8}
                        y={yDeep + 3.5}
                        textAnchor="end"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="'Inter', sans-serif"
                        fill="#7c3aed"
                      >
                        5p (Nghĩ sâu)
                      </text>

                      <line
                        x1={padL2}
                        y1={yAvg}
                        x2={padL2 + plotW2}
                        y2={yAvg}
                        stroke="#4f46e5"
                        strokeWidth={1.5}
                        strokeDasharray="5 3"
                        opacity={0.85}
                      />

                      <line
                        x1={padL2}
                        y1={yFast}
                        x2={padL2 + plotW2}
                        y2={yFast}
                        stroke="#f59e0b"
                        strokeWidth={1}
                        strokeDasharray="4 3"
                        opacity={0.65}
                      />
                      <text
                        x={padL2 - 8}
                        y={yFast + 3.5}
                        textAnchor="end"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="'Inter', sans-serif"
                        fill="#d97706"
                      >
                        25s (Nộp vội)
                      </text>

                      <text
                        x={padL2 - 8}
                        y={yMax + 4}
                        textAnchor="end"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="'Inter', sans-serif"
                        fill="#64748b"
                      >
                        {formatDurationShort(maxDurInChart2)}
                      </text>

                      <line
                        x1={padL2}
                        y1={yBase}
                        x2={padL2 + plotW2}
                        y2={yBase}
                        stroke="#94a3b8"
                        strokeWidth={1.5}
                      />
                      <text
                        x={padL2 - 8}
                        y={yBase + 3.5}
                        textAnchor="end"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="'Inter', sans-serif"
                        fill="#64748b"
                      >
                        0s
                      </text>

                      <line
                        x1={padL2}
                        y1={padT2}
                        x2={padL2}
                        y2={yBase}
                        stroke="#cbd5e1"
                        strokeWidth={1}
                      />

                      {(() => {
                        const total = chart2Points.length;
                        const slotW = plotW2 / total;
                        const barW = Math.max(6, Math.min(26, slotW * 0.72));

                        return chart2Points.map((pt, idx) => {
                          const isFirst = idx === 0;
                          const isLast = idx === total - 1;
                          const isStepMatch = pt.eventIndex % chart2XStep === 0;
                          const isSelected = selectedEvent?.id === pt.eventId;
                          const isHovered = hoveredBar?.eventId === pt.eventId;
                          const isHighlighted = isSelected || isHovered;
                          const showLabel = isFirst || isLast || isStepMatch || isHighlighted;

                          const barX = padL2 + idx * slotW + (slotW - barW) / 2;
                          const barH = Math.max(
                            5,
                            Math.round(
                              (Math.sqrt(Math.max(1, pt.durationSec)) / Math.sqrt(maxDurInChart2)) * plotH2
                            )
                          );
                          const barY = yBase - barH;

                          const isFast = pt.durationSec <= 25;
                          const isDeep = pt.durationSec >= 300;
                          const gradId = isFast ? 'amberBarGrad' : isDeep ? 'violetBarGrad' : 'skyBarGrad';

                          return (
                            <g key={pt.eventId}>
                              {isHighlighted && (
                                <line
                                  x1={barX + barW / 2}
                                  y1={padT2}
                                  x2={barX + barW / 2}
                                  y2={yBase}
                                  stroke="#6366f1"
                                  strokeWidth={1}
                                  strokeDasharray="3 2"
                                  opacity={0.45}
                                />
                              )}

                              {isSelected && (
                                <polygon
                                  points={`${barX + barW / 2 - 4},${barY - 7} ${barX + barW / 2 + 4},${barY - 7} ${barX + barW / 2},${barY - 2}`}
                                  fill="#4f46e5"
                                />
                              )}

                              <rect
                                x={barX}
                                y={barY}
                                width={barW}
                                height={barH}
                                rx={barW > 10 ? 3.5 : 2}
                                fill={`url(#${gradId})`}
                                opacity={isHovered ? 1 : 0.9}
                                stroke={isSelected ? '#4338ca' : isHovered ? '#6366f1' : 'none'}
                                strokeWidth={isSelected ? 2 : 1}
                                className="cursor-pointer transition-all duration-150"
                              />

                              <rect
                                x={padL2 + idx * slotW}
                                y={padT2}
                                width={slotW}
                                height={plotH2}
                                fill="transparent"
                                className="cursor-pointer"
                                onMouseEnter={() => setHoveredBar(pt)}
                                onClick={() => onSelectEvent(pt.eventId)}
                              />

                              {showLabel ? (
                                <text
                                  x={barX + barW / 2}
                                  y={yBase + 16}
                                  textAnchor="middle"
                                  fontSize={isHighlighted ? 10.5 : 9.5}
                                  fontWeight={isHighlighted ? 800 : 600}
                                  fontFamily="'Inter', sans-serif"
                                  fill={isHighlighted ? '#4338ca' : '#64748b'}
                                >
                                  #{pt.eventIndex}
                                </text>
                              ) : (
                                <circle
                                  cx={barX + barW / 2}
                                  cy={yBase + 12}
                                  r={1.1}
                                  fill="#cbd5e1"
                                  opacity={0.8}
                                />
                              )}
                            </g>
                          );
                        });
                      })()}

                      <g className="pointer-events-none select-none">
                        <rect
                          x={padL2 + 8}
                          y={yAvg - 9.5}
                          width={94}
                          height={19}
                          rx={4.5}
                          fill="#4338ca"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                          className="shadow-xs"
                        />
                        <text
                          x={padL2 + 55}
                          y={yAvg + 3.5}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="9.5"
                          fontWeight="800"
                          fontFamily="'Inter', sans-serif"
                        >
                          TB: {formatDurationShort(kpi.historicalAvgDurationSec)}
                        </text>
                      </g>
                    </g>
                  );
                })()}
              </svg>
            </div>

            <div className="lg:col-span-4 xl:col-span-3 bg-white rounded-xl border border-slate-200/90 p-3.5 h-[430px] flex flex-col justify-between shadow-2xs overflow-hidden">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 shrink-0">
                <div className="flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-sky-600" />
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Chỉ số Nhịp độ Nhận thức
                  </span>
                </div>
                <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                  {chart2Points.length} phiên
                </span>
              </div>

              <div className="flex flex-col items-center justify-center relative my-1 shrink-0">
                {hoveredPieSliceItem ? (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none bg-white/98 backdrop-blur-md text-slate-800 px-3 py-1 rounded-lg shadow-xl border border-slate-200/90 flex items-center gap-1.5 text-xs ring-1 ring-slate-900/5 whitespace-nowrap transition-all">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: hoveredPieSliceItem.color }} />
                    <span className="font-bold text-slate-900">{hoveredPieSliceItem.label}:</span>
                    <span className="font-black text-indigo-700">{hoveredPieSliceItem.count} phiên ({hoveredPieSliceItem.pct}%)</span>
                  </div>
                ) : (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none text-[10.5px] text-slate-400 font-medium whitespace-nowrap">
                  </div>
                )}

                <div className="relative w-48 h-48 sm:w-50 sm:h-50 shrink-0 flex items-center justify-center mt-3">
                  <svg
                    viewBox="0 0 200 200"
                    className="w-full h-full overflow-visible"
                    onMouseLeave={() => setHoveredPieSlice(null)}
                  >
                    {pacingPieSegments.length === 1 ? (
                      <circle
                        cx={100}
                        cy={100}
                        r={86}
                        fill={pacingPieSegments[0].color}
                        stroke="#ffffff"
                        strokeWidth={2.5}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredPieSlice(pacingPieSegments[0].key)}
                      />
                    ) : (
                      pacingPieSegments.map((seg) => {
                        const isHovered = hoveredPieSlice === seg.key;
                        return (
                          <g key={seg.key}>
                            <path
                              d={seg.pathD}
                              fill={seg.color}
                              stroke="#ffffff"
                              strokeWidth={isHovered ? 3.5 : 2}
                              opacity={hoveredPieSlice ? (isHovered ? 1 : 0.85) : 1}
                              className="transition-all duration-150 cursor-pointer"
                              style={{
                                transformOrigin: '100px 100px',
                                transform: isHovered ? 'scale(1.03)' : 'scale(1)',
                              }}
                              onMouseEnter={() => setHoveredPieSlice(seg.key)}
                            />
                            {seg.pct >= 8 && (
                              <text
                                x={seg.labelX}
                                y={seg.labelY + 4}
                                textAnchor="middle"
                                fill="#ffffff"
                                fontSize="12"
                                fontWeight="900"
                                fontFamily="'Inter', sans-serif"
                                className="pointer-events-none drop-shadow-sm select-none"
                              >
                                {seg.pct}%
                              </text>
                            )}
                          </g>
                        );
                      })
                    )}
                  </svg>
                </div>
              </div>

              <div className="space-y-2.5 shrink-0 pt-1">
                <div
                  className={`p-2.5 rounded-xl border text-[11px] leading-relaxed ${pacingStats.isHighGuessingRate
                    ? 'bg-amber-50/80 border-amber-200/90 text-amber-950'
                    : 'bg-indigo-50/80 border-indigo-200/90 text-indigo-950'
                    }`}
                >
                  <div className="flex items-center gap-1.5 font-bold mb-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Cảnh báo từ hệ thống</span>
                  </div>
                  {pacingStats.isHighGuessingRate ? (
                    <p>
                      <strong>{pacingStats.fastPct}%</strong> phiên học có tốc độ nộp bài nhanh. Người học có thể chưa dành đủ thời gian kiểm tra và suy luận.
                    </p>
                  ) : (
                    <p>
                      Nhịp độ học tập cân bằng. Người học dành thời gian phù hợp để kiểm tra thuật toán trước khi nộp bài.
                    </p>
                  )}
                </div>

                <div className="p-2 rounded-xl bg-slate-50/90 border border-slate-200/70 grid grid-cols-3 gap-1 text-center text-[10.5px]">
                  <div>
                    <span className="text-slate-400 block text-[9.5px]">Nhanh nhất</span>
                    <strong className="text-slate-800 font-bold">{formatDurationShort(pacingStats.minDuration)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9.5px]">TB lịch sử</span>
                    <strong className="text-indigo-700 font-bold">{formatDurationShort(kpi.historicalAvgDurationSec)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9.5px]">Lâu nhất</span>
                    <strong className="text-slate-800 font-bold">{formatDurationShort(pacingStats.maxDuration)}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/60">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                <PieChart className="w-4 h-4" />
              </span>
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  TỔNG QUAN NĂNG LỰC & KẾT QUẢ HỌC TẬP
                  <span className="text-[10px] font-bold text-violet-700 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded-full lowercase">
                    {activeSkills.length} kỹ năng có dữ liệu bài nộp
                  </span>
                </h4>
              </div>
            </div>

            <span className="text-[11px] font-bold text-slate-600 bg-white border border-slate-200 px-3 py-1 rounded-full shadow-2xs">
              Tổng số: <strong className="text-slate-900">{kpi.totalEvents} bài nộp</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-4 xl:col-span-3 bg-white rounded-xl border border-slate-200/90 p-3.5 flex flex-col justify-between shadow-2xs space-y-3">
              <div>
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Cơ cấu Kết quả Chấm bài
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    {kpi.passRatePercent}% AC
                  </span>
                </div>

                <div className="flex flex-col items-center justify-center py-2 sm:py-3">
                  <div className="relative w-40 h-40 sm:w-44 sm:h-44 xl:w-48 xl:h-48 shrink-0">
                    <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                      <circle cx="18" cy="18" r="14" fill="transparent" stroke="#f1f5f9" strokeWidth="4.5" />
                      {(() => {
                        let cumulativePercent = 0;
                        const circumference = 2 * Math.PI * 14;
                        return verdictDist.map((seg) => {
                          const strokeLength = (seg.percentage / 100) * circumference;
                          const dashArray = `${strokeLength} ${circumference - strokeLength}`;
                          const dashOffset = -((cumulativePercent / 100) * circumference);
                          cumulativePercent += seg.percentage;
                          return (
                            <circle
                              key={seg.verdict}
                              cx="18"
                              cy="18"
                              r="14"
                              fill="transparent"
                              stroke={seg.color}
                              strokeWidth="4.5"
                              strokeDasharray={dashArray}
                              strokeDashoffset={dashOffset}
                            />
                          );
                        });
                      })()}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">{kpi.passRatePercent}%</span>
                      <span className="text-[10px] sm:text-[11px] font-extrabold text-emerald-600 uppercase tracking-wider mt-1.5">Tỷ lệ AC</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  {verdictDist.map((seg) => (
                    <div key={seg.verdict} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-700 font-semibold truncate">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: seg.color }} />
                          <span className="truncate">{seg.label}</span>
                        </span>
                        <span className="font-bold text-slate-900">
                          {seg.count} ({seg.percentage}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${seg.percentage}%`, backgroundColor: seg.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Khắc phục lỗi triệt để:</span>
                  <span className="text-emerald-700 font-black">{kpi.resolutionRatePercent}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{ width: `${kpi.resolutionRatePercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-slate-500 pt-0.5">
                  <span>Lỗi lần đầu: <strong className="text-slate-800">{kpi.firstTimeErrorEventsCount}</strong></span>
                  <span>·</span>
                  <span>Lỗi lặp lại: <strong className="text-rose-700">{kpi.repeatedErrorEventsCount}</strong></span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 xl:col-span-9 bg-white rounded-xl border border-slate-200/90 p-3.5 flex flex-col justify-between shadow-2xs space-y-3">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSkillFilter('ALL')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${skillFilter === 'ALL'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                        }`}
                    >
                      Tất cả ({skillCounts.all})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSkillFilter('WEAK')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${skillFilter === 'WEAK'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-rose-50 text-rose-700 border border-rose-200/80 hover:bg-rose-100'
                        }`}
                    >
                      <AlertTriangle className="w-3 h-3" />
                      Cần củng cố ({skillCounts.weak})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSkillFilter('CONSOLIDATING')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${skillFilter === 'CONSOLIDATING'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-amber-50 text-amber-700 border border-amber-200/80 hover:bg-amber-100'
                        }`}
                    >
                      Đang rèn luyện ({skillCounts.consolidating})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSkillFilter('MASTERED')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${skillFilter === 'MASTERED'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100'
                        }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Đã làm chủ ({skillCounts.mastered})
                    </button>
                  </div>

                  <span className="text-[10.5px] text-slate-400 font-semibold">
                    M: Độ thành thạo · R: Chỉ số rủi ro
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[360px] overflow-y-auto pr-1 pt-2">
                  {filteredSkills.map((sk) => {
                    const isWeak = sk.status === 'WEAK_RISK' || sk.masteryScore < 35 || sk.riskScore >= 60;
                    const isMastered = sk.status === 'MASTERED' || (sk.masteryScore >= 70 && sk.riskScore < 35);
                    const isConsolidating = !isWeak && !isMastered && sk.hasAttempted;
                    const matchingReminder = skillNavigation?.weakSkillReminders?.find(
                      (r) => r.skillTag === sk.skillTag
                    );

                    return (
                      <div
                        key={sk.skillTag}
                        className={`p-3 rounded-xl border transition-all flex flex-col justify-between space-y-2 ${sk.isCurrentSkill
                          ? 'bg-indigo-50/40 border-indigo-300 ring-1 ring-indigo-500/20 shadow-2xs'
                          : isWeak
                            ? 'bg-rose-50/20 border-rose-200/90 hover:border-rose-300'
                            : isMastered
                              ? 'bg-emerald-50/15 border-emerald-200/90 hover:border-emerald-300'
                              : 'bg-slate-50/40 border-slate-200 hover:border-slate-300'
                          }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1.5 mb-1.5">
                            <span
                              className={`text-xs font-bold leading-tight line-clamp-1 ${sk.isCurrentSkill ? 'text-indigo-900 font-black' : 'text-slate-800'
                                }`}
                              title={sk.skillTag}
                            >
                              {sk.skillTag}
                            </span>
                            {sk.isCurrentSkill ? (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                                ★ Đang học
                              </span>
                            ) : isWeak ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-black uppercase tracking-wider shrink-0 flex items-center gap-0.5">
                                <AlertTriangle className="w-2.5 h-2.5" /> Yếu
                              </span>
                            ) : isMastered ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase tracking-wider shrink-0 flex items-center gap-0.5">
                                <CheckCircle2 className="w-2.5 h-2.5" /> Làm chủ
                              </span>
                            ) : isConsolidating ? (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black uppercase tracking-wider shrink-0">
                                Rèn luyện
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-semibold uppercase tracking-wider shrink-0">
                                Chưa làm
                              </span>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[10.5px]">
                                <span className="text-slate-500 font-medium">Độ thành thạo (M):</span>
                                <strong
                                  className={`font-black ${sk.masteryScore >= 70
                                    ? 'text-emerald-700'
                                    : sk.masteryScore < 35
                                      ? 'text-rose-700'
                                      : 'text-amber-700'
                                    }`}
                                >
                                  {sk.masteryScore}%
                                </strong>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${sk.masteryScore >= 70
                                    ? 'bg-emerald-500'
                                    : sk.masteryScore < 35
                                      ? 'bg-rose-500'
                                      : 'bg-amber-500'
                                    }`}
                                  style={{ width: `${Math.min(100, Math.max(4, sk.masteryScore))}%` }}
                                />
                              </div>
                            </div>

                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[10.5px]">
                                <span className="text-slate-500 font-medium">Chỉ số rủi ro (R):</span>
                                <strong
                                  className={`font-black ${sk.riskScore >= 60
                                    ? 'text-rose-700'
                                    : sk.riskScore < 35
                                      ? 'text-emerald-700'
                                      : 'text-amber-700'
                                    }`}
                                >
                                  {sk.riskScore}%
                                </strong>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${sk.riskScore >= 60
                                    ? 'bg-rose-500'
                                    : sk.riskScore < 35
                                      ? 'bg-emerald-500'
                                      : 'bg-amber-500'
                                    }`}
                                  style={{ width: `${Math.min(100, Math.max(4, sk.riskScore))}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="pt-1.5 border-t border-slate-100/80">
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>Đã giải: <strong className="text-slate-700">{sk.solvedProblemsCount}/{sk.totalProblemsCount}</strong> bài</span>
                            <span>{sk.submissionsCount} lần nộp</span>
                          </div>

                          {matchingReminder && (
                            <button
                              type="button"
                              onClick={() =>
                                handleNavigateProblem(matchingReminder.recommendedProblemId)
                              }
                              className="mt-2 w-full py-1.5 px-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10.5px] flex items-center justify-center gap-1 shadow-2xs transition-colors"
                            >
                              <ArrowRight className="w-3 h-3" />
                              Ôn tập: {matchingReminder.recommendedProblemTitle}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {filteredSkills.length === 0 && (
                  <div className="p-8 text-center text-slate-400 text-xs font-medium">
                    {activeSkills.length === 0
                      ? 'Chưa có dữ liệu bài nộp cho các kỹ năng trong chương trình.'
                      : 'Không có kỹ năng nào thuộc nhóm lọc này.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {selectedEvent && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-rose-600 text-white font-black text-xs flex items-center justify-center shadow-sm">
                02
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                  Phân tích Sự kiện #{selectedEvent.eventIndex}: Đối chiếu Lịch sử & Biện pháp Khắc phục Lỗi (Sai ➔ Đúng)
                </h3>
                <p className="text-xs text-slate-500">
                  So sánh trực tiếp phiên #{selectedEvent.eventIndex} với các phiên trước, nhận diện lỗi lặp lại và khoanh vùng dòng code
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-black ${isSelectedAc
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-100 text-rose-800 border border-rose-200'
                  }`}
              >
                Kết quả: {selectedEvent.verdict} ({selectedEvent.passedCases}/{selectedEvent.totalCases} tests)
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold">
                Chiến lược Bậc L{selectedEvent.strategyLevel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div
              className={`rounded-xl p-3 border ${isSelectedAc
                ? 'bg-emerald-50/60 border-emerald-200'
                : activeComp?.isRepeatedError
                  ? 'bg-rose-50/70 border-rose-200'
                  : 'bg-blue-50/60 border-blue-200'
                }`}
            >
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Trạng thái Bộ nhớ Lỗi
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                {isSelectedAc ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${activeComp?.isRepeatedError ? 'text-rose-600' : 'text-blue-600'
                      }`}
                  />
                )}
                <span className="text-xs font-black text-slate-900">
                  {isSelectedAc
                    ? 'Vượt qua toàn bộ kiểm thử'
                    : activeComp?.isRepeatedError
                      ? `Lỗi Lặp lại (Lần thứ #${activeComp.occurrenceIndex})`
                      : 'Lỗi Mới (Xuất hiện lần đầu)'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                {activeComp?.readableErrorLabel || selectedEvent.diagnosis?.summary || 'Đã ghi nhận chữ ký sự kiện.'}
              </p>
            </div>

            <div className="rounded-xl p-3 border border-slate-200 bg-slate-50/60">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                So với Phiên liền trước {activeComp?.previousEventIndex ? `(#${activeComp.previousEventIndex})` : ''}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className={`text-xs font-black px-2 py-0.5 rounded ${activeComp?.previousInterventionOutcome === 'RESOLVED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : activeComp?.previousInterventionOutcome === 'IMPROVING'
                      ? 'bg-sky-100 text-sky-800'
                      : activeComp?.previousInterventionOutcome === 'REGRESSED'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                >
                  {activeComp?.previousInterventionOutcome === 'RESOLVED'
                    ? 'ĐÃ KHẮC PHỤC LỖI TRƯỚC'
                    : activeComp?.previousInterventionOutcome === 'IMPROVING'
                      ? (activeComp?.passedCasesDelta ?? 0) > 0
                        ? 'ĐANG TIẾN BỘ (+TESTS)'
                        : 'ĐÃ VƯỢT LỖI BIÊN DỊCH'
                      : activeComp?.previousInterventionOutcome === 'REGRESSED'
                        ? 'SỤT GIẢM KẾT QUẢ'
                        : activeComp?.previousEventIndex
                          ? 'CHƯA KHẮC PHỤC LỖI TRƯỚC'
                          : 'PHIÊN KHỞI ĐẦU'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                {activeComp?.previousInterventionSummary ||
                  `Chênh lệch test cases: ${(activeComp?.passedCasesDelta ?? 0) >= 0 ? '+' : ''
                  }${activeComp?.passedCasesDelta ?? 0} tests.`}
              </p>
            </div>

            <div className="rounded-xl p-3 border border-slate-200 bg-slate-50/60">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Biến thiên Năng lực tại Phiên #{selectedEvent.eventIndex}
              </div>
              <div className="mt-1 flex items-center gap-3">
                <span className="text-xs font-black text-emerald-700">
                  M: {selectedEvent.memorySnapshot?.skillMastery?.masteryBefore ?? 0}% ➔{' '}
                  {selectedEvent.memorySnapshot?.skillMastery?.masteryAfter ?? 0}%
                </span>
                <span className="text-xs font-black text-rose-700">
                  R: {selectedEvent.memorySnapshot?.skillMastery?.riskBefore ?? 50}% ➔{' '}
                  {selectedEvent.memorySnapshot?.skillMastery?.riskAfter ?? 50}%
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                ΔM = {(selectedEvent.memorySnapshot?.skillMastery?.deltaMastery ?? 0) >= 0 ? '+' : ''}
                {selectedEvent.memorySnapshot?.skillMastery?.deltaMastery ?? 0}% · ΔR ={' '}
                {(selectedEvent.memorySnapshot?.skillMastery?.deltaRisk ?? 0) >= 0 ? '+' : ''}
                {selectedEvent.memorySnapshot?.skillMastery?.deltaRisk ?? 0}%
              </p>
            </div>

            <div className="rounded-xl p-3 border border-slate-200 bg-slate-50/60">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Thời gian Phiên #{selectedEvent.eventIndex} vs. Trung bình
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-xs font-black text-slate-900">
                  {selectedEvent.memorySnapshot?.behaviorAndPace?.observedMetrics?.currentDurationFormatted ||
                    formatDurationShort(activeComp?.currentDurationSec ?? 15)}
                </span>
                <span className="text-[11px] font-bold text-indigo-700">
                  ({(activeComp?.durationVsAvgPercent ?? 0) >= 0 ? '+' : ''}
                  {activeComp?.durationVsAvgPercent ?? 0}% vs TB)
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                {activeComp?.isRapidRetry
                  ? 'Cảnh báo: Sửa và nộp lại quá nhanh khi đang lặp lỗi cũ.'
                  : `Trung bình lịch sử: ${selectedEvent.memorySnapshot?.behaviorAndPace?.observedMetrics?.historicalAvgDurationFormatted ||
                  formatDurationShort(activeComp?.historicalAvgDurationSec ?? 180)
                  }.`}
              </p>
            </div>
          </div>

          {activeComp?.codeAnalysis && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 pt-1">
              <div className="rounded-xl border border-rose-200/80 bg-rose-50/30 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-rose-900 flex items-center gap-1.5">
                    <Code2 className="w-4 h-4 text-rose-600" />
                    1. Chẩn đoán Lỗi chính theo Dòng Code
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-mono text-[10px] font-bold">
                    {activeComp.codeAnalysis.lineRangeLabel}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900">
                  {activeComp.codeAnalysis.primaryErrorTitle}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeComp.codeAnalysis.primaryErrorDetail}
                </p>
                {selectedEvent.submittedCode && (
                  <pre className="mt-2 p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-28 leading-relaxed">
                    {selectedEvent.submittedCode
                      .split('\n')
                      .slice(0, 8)
                      .map((line, i) => `${i + 1}: ${line}`)
                      .join('\n')}
                  </pre>
                )}
              </div>

              <div className="rounded-xl border border-amber-200/80 bg-amber-50/30 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  2. Nguy cơ Tiềm ẩn Có thể Dẫn tới Sai
                </div>
                <ul className="space-y-2 text-xs text-slate-700">
                  {activeComp.codeAnalysis.secondaryPotentialRisks.map((riskItem, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span className="w-4 h-4 rounded-full bg-amber-200 text-amber-900 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        !
                      </span>
                      <span>{riskItem}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-3.5 flex flex-col justify-between space-y-2">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    3. Biện pháp Khắc phục & Điều hướng Hỗ trợ
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700">
                    {activeComp.codeAnalysis.remedySteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2 leading-relaxed">
                        <span className="w-4 h-4 rounded-full bg-emerald-200 text-emerald-900 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {onOpenTab1Activity && selectedEvent.activities?.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenTab1Activity(selectedEvent.activities[0]?.actionId)}
                    className="w-full mt-2 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    <span>Mở Bàn Tương tác Sư phạm ({selectedEvent.activities.map((a) => a.actionId).join(', ')})</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {skillNavigation && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-black text-xs flex items-center justify-center shadow-xs">
                03
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                  Bản đồ Học tập & Hành trình Nâng cao Năng lực
                </h3>
                <p className="text-xs text-slate-500">
                  Định hướng hành động thích ứng theo mô hình Adaptive Learning
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                Kỹ năng: <strong className="text-slate-900">{livingMemory.skillMastery.skillTag || 'Lập trình cơ bản'}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 xl:col-span-4 bg-slate-50/60 rounded-xl border border-slate-200/90 p-4 flex flex-col justify-between shadow-2xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
                <div className="flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Hành trình học tập
                  </span>
                </div>
                <span className="text-[10px] font-bold text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded-full">
                  {skillNavigation.sameSkillSolvedCount}/{skillNavigation.sameSkillTotalCount} bài
                </span>
              </div>

              <div className="ml-4 my-1 flex-1 flex flex-col justify-center">
                <div className="relative pl-6 pb-3 border-l-2 border-slate-300">
                  <div
                    className={`absolute -left-[15px] top-0 w-7 h-7 rounded-full flex items-center justify-center shrink-0 z-10 shadow-xs ring-4 ring-slate-50 ${isCurrentAc
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-500 text-white'
                      }`}
                  >
                    {isCurrentAc ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <span className="text-[11px] font-bold">1</span>
                    )}
                  </div>
                  <div
                    className={`p-2.5 rounded-xl border transition-all ${!isCurrentAc
                      ? 'bg-amber-50/70 border-amber-300 shadow-xs'
                      : 'bg-white border-slate-200/80 shadow-2xs'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        Chặng 01 · Khắc phục lỗi
                      </span>
                      <span
                        className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded ${isCurrentAc
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                          }`}
                      >
                        {isCurrentAc ? 'Hoàn thành' : 'Đang thực hiện'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 truncate">
                      {isCurrentAc
                        ? `Đã giải đúng ${skillNavigation.sameSkillSolvedCount}/${skillNavigation.sameSkillTotalCount} bài cùng kỹ năng`
                        : `Bài "${displayProblemTitle}" · Cần đạt AC`}
                    </div>
                  </div>
                </div>

                <div className="relative pl-6 pb-3 border-l-2 border-slate-300">
                  <div
                    className={`absolute -left-[15px] top-0 w-7 h-7 rounded-full flex items-center justify-center shrink-0 z-10 shadow-xs ring-4 ring-slate-50 ${skillNavigation.currentPhase === 'SKILL_MASTERED'
                      ? 'bg-emerald-600 text-white'
                      : isCurrentAc
                        ? 'bg-amber-500 text-white ring-2 ring-amber-100'
                        : 'bg-slate-200 text-slate-500'
                      }`}
                  >
                    {skillNavigation.currentPhase === 'SKILL_MASTERED' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <span className="text-[11px] font-bold">2</span>
                    )}
                  </div>
                  <div
                    className={`p-2.5 rounded-xl border transition-all ${isCurrentAc && skillNavigation.currentPhase !== 'SKILL_MASTERED'
                      ? 'bg-amber-50/70 border-amber-300 shadow-xs'
                      : skillNavigation.currentPhase === 'SKILL_MASTERED'
                        ? 'bg-white border-slate-200/80 shadow-2xs'
                        : 'bg-slate-100/50 border-slate-200/60'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        Chặng 02 · Thành thạo kỹ năng
                      </span>
                      <span
                        className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded ${skillNavigation.currentPhase === 'SKILL_MASTERED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : isCurrentAc
                            ? 'bg-amber-100 text-amber-800 font-black'
                            : 'bg-slate-200 text-slate-600'
                          }`}
                      >
                        {skillNavigation.currentPhase === 'SKILL_MASTERED'
                          ? 'Đã làm chủ'
                          : isCurrentAc
                            ? 'Mục tiêu hiện tại'
                            : 'Chờ Chặng 1'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 truncate">
                      {skillNavigation.currentPhase === 'SKILL_MASTERED'
                        ? `Thành thạo M = ${livingMemory.skillMastery.masteryAfter}% (Đạt chuẩn)`
                        : `Mục tiêu: Đạt M ≥ 70% (Hiện tại: ${livingMemory.skillMastery.masteryAfter}%)`}
                    </div>
                  </div>
                </div>

                <div className="relative pl-6">
                  <div
                    className={`absolute -left-[15px] top-0 w-7 h-7 rounded-full flex items-center justify-center shrink-0 z-10 shadow-xs ring-4 ring-slate-50 ${skillNavigation.currentPhase === 'SKILL_MASTERED'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-500'
                      }`}
                  >
                    {skillNavigation.currentPhase === 'SKILL_MASTERED' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <span className="text-[11px] font-bold">3</span>
                    )}
                  </div>
                  <div
                    className={`p-2.5 rounded-xl border transition-all ${skillNavigation.currentPhase === 'SKILL_MASTERED'
                      ? 'bg-white border-slate-200/80 shadow-2xs'
                      : 'bg-slate-100/50 border-slate-200/60'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-xs font-bold text-slate-700">
                        Chặng 03 · Vận dụng nâng cao
                      </span>
                      <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 flex items-center gap-1">
                        {skillNavigation.currentPhase !== 'SKILL_MASTERED' && (
                          <Lock className="w-2.5 h-2.5 text-slate-500" />
                        )}
                        {skillNavigation.currentPhase === 'SKILL_MASTERED' ? 'Đã mở khóa' : 'Chưa mở khóa'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 truncate">
                      Điều kiện: Đạt chuẩn M ≥ 70% &amp; R &lt; 35%
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/70 text-[10.5px] text-slate-500 flex items-center justify-between">
                <span>Mục tiêu lộ trình: Vượt qua 3 chặng</span>
                <span className="font-bold text-slate-700">Adaptive Learning</span>
              </div>
            </div>

            <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-xl border border-slate-200/90 p-4 flex flex-col justify-between shadow-2xs space-y-3">
              <div>
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Bài tập được đề xuất
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Được gợi ý dựa trên năng lực và thuật toán cần củng cố
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">
                    {skillNavigation.recommendedProblems.length} bài phù hợp
                  </span>
                </div>

                {skillNavigation.recommendedProblems.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2.5">
                    {skillNavigation.recommendedProblems.slice(0, 3).map((prob, idx) => {
                      const bridge = getProblemConceptBridge(prob);
                      return (
                        <div
                          key={prob.id}
                          className="rounded-xl border border-slate-200/90 bg-white hover:border-indigo-500 hover:shadow-md transition-all p-3.5 flex flex-col justify-between group"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">
                                Bài 0{idx + 1}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-bold border border-emerald-200/70">
                                {prob.similarityScore}% phù hợp
                              </span>
                            </div>

                            <h5
                              className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-2 leading-snug min-h-[32px]"
                              title={prob.title}
                            >
                              {prob.title}
                            </h5>

                            <div className="bg-indigo-50/60 border border-indigo-100 rounded-lg p-2 text-xs">
                              <span className="text-[9.5px] font-bold text-indigo-500 uppercase tracking-wider block mb-0.5">
                                Kiến thức mới:
                              </span>
                              <span className="font-semibold text-indigo-950 block truncate">
                                {bridge.newConcept}
                              </span>
                            </div>
                          </div>

                          <div className="mt-3.5 pt-2.5 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => handleNavigateProblem(prob.id)}
                              className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-xs group-hover:shadow"
                            >
                              <span>Bắt đầu luyện tập</span>
                              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-start gap-3 mt-2">
                    <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-700 leading-relaxed">
                      <strong className="text-slate-900">Cơ chế Kiểm soát Đề xuất Nghiêm ngặt:</strong>{' '}
                      {skillNavigation.recommendationStatusMessage} (Hệ thống tuyệt đối không đề xuất ngẫu nhiên các bài tập khác thuật toán hoặc đã hoàn thành).
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 text-[10.5px] text-slate-500 flex items-center justify-between">
                <span>Chọn bài để nâng cao Độ thành thạo M ≥ 70% &amp; hạ R &lt; 35%</span>
                <span className="font-bold text-slate-700">{skillNavigation.recommendedProblems.length} bài sẵn sàng</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

