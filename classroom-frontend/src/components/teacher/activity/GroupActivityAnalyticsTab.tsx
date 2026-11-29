import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../../../services/api';
import {
  ShieldAlert,
  Users,
  CheckCircle2,
  Search,
  ChevronRight,
  BookOpen,
  Sparkles,
  Loader2,
  Clock,
  Bot,
  AlertTriangle,
  X,
} from 'lucide-react';
import { type RadarDataPoint } from './charts/RadarChart';
import { ComboLineChart, type ComboLinePoint } from './charts/ComboLineChart';
import { DonutChart, type DonutSegment } from './charts/DonutChart';
import { RiskSkillsBarChart } from './charts/RiskSkillsBarChart';
import { StudentProfileModal } from './student/StudentProfileModal';
import { AllSkillsModal, type ClassSkillItem } from './AllSkillsModal';
import { AlertsDetailModal } from './AlertsDetailModal';

interface Props {
  groupId: string;
}

export const GroupActivityAnalyticsTab: React.FC<Props> = ({ groupId }) => {
  const [loading, setLoading] = useState(true);
  const [backfillLoading, setBackfillLoading] = useState(false);
  const [backfillSuccess, setBackfillSuccess] = useState<string | null>(null);

  const [days, setDays] = useState<number>(30);
  const [trendStartDate, setTrendStartDate] = useState<string>('');
  const [trendEndDate, setTrendEndDate] = useState<string>('');
  const [overview, setOverview] = useState<{
    kpis: {
      totalStudents: number;
      classAverageMastery: number;
      classAverageRisk: number;
      highRiskCount: number;
      mediumRiskCount: number;
      lowRiskCount: number;
      totalSubmissions: number;
      acSubmissionsCount?: number;
      totalDurationSeconds?: number;
      acRate: number;
      strongestSkill?: { skill: string; score: number };
      weakestSkill?: { skill: string; score: number };
    };
    radarData: RadarDataPoint[];
    dailyTrend: ComboLinePoint[];
    topMasteredSkills: ClassSkillItem[];
    topRiskSkills: ClassSkillItem[];
    unreadAlertsCount: number;
    skills?: ClassSkillItem[];
    heatmap?: { rows: any[] };
    verdictBreakdown?: {
      total: number;
      acCount: number;
      waCount: number;
      ceCount: number;
      tleReCount: number;
    };
    bottleneckProblems?: Array<{
      problemId: string;
      title: string;
      skillTag: string;
      totalSubmissions: number;
      acSubmissions: number;
      failedSubmissions: number;
      acRate: number;
      attemptedStudentsCount: number;
      solvedStudentsCount: number;
      stuckStudentsCount: number;
      stuckStudents: Array<{
        id: string;
        name: string;
        sbd?: string;
        attempts: number;
        consecutiveFailures: number;
        lastVerdict: string;
      }>;
    }>;
    aiAgentImpact?: {
      totalTrackedCases: number;
      resolvedByAiCount: number;
      unresolvedCount: number;
      needsTeacherCount: number;
      aiResolutionRate: number;
      totalAgentInterventions: number;
      escalatedCases: Array<{
        studentId: string;
        studentName: string;
        sbd?: string;
        skillTag: string;
        problemId: string;
        problemTitle: string;
        consecutiveFailures: number;
        riskScore: number;
        masteryScore: number;
        strategyLevel: number;
        lastVerdict: string;
        reason: string;
      }>;
      bySkill?: Array<{
        skillTag: string;
        resolvedByAiCount: number;
        unresolvedCount: number;
        needsTeacherCount: number;
        totalCases: number;
      }>;
    };
  } | null>(null);

  const [showAllSkillsModal, setShowAllSkillsModal] = useState(false);

  const [showAlertsDetailModal, setShowAlertsDetailModal] = useState(false);

  const [showBottleneckModal, setShowBottleneckModal] = useState(false);
  const [bottleneckSearch, setBottleneckSearch] = useState('');
  const [bottleneckPage, setBottleneckPage] = useState(1);

  const [showAiEscalatedModal, setShowAiEscalatedModal] = useState(false);
  const [aiModalViewMode, setAiModalViewMode] = useState<'BY_STUDENT' | 'ALL_CASES'>('BY_STUDENT');
  const [aiModalSearch, setAiModalSearch] = useState('');
  const [aiModalPage, setAiModalPage] = useState(1);

  const studentTableRef = useRef<HTMLDivElement | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'HIGH_RISK' | 'NEEDS_TEACHER' | 'MEDIUM_RISK' | 'NORMAL'>('ALL');
  const [sortBy, setSortBy] = useState<'risk' | 'mastery' | 'progress' | 'name'>('risk');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [studentsData, setStudentsData] = useState<{
    students: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  } | null>(null);
  const [tableLoading, setTableLoading] = useState(false);

  const [activeAlerts, setActiveAlerts] = useState<any[]>([]);

  const [selectedStudentForModal, setSelectedStudentForModal] = useState<{
    id: string;
    name: string;
    sbd?: string;
    initialTab?: 'overview' | 'skills' | 'history' | 'alerts';
  } | null>(null);

  const fetchOverview = useCallback(
    async (selectedDays = days, startStr = trendStartDate, endStr = trendEndDate) => {
      try {
        const params: any = {};
        if (startStr || endStr) {
          if (startStr) params.startDate = startStr;
          if (endStr) params.endDate = endStr;
        } else {
          params.days = selectedDays;
        }
        const res = await api.get(`/groups/${groupId}/activity-analytics/overview`, {
          params,
        });
        const data = res.data?.data !== undefined ? res.data.data : res.data;
        if (data) {
          setOverview(data);
        }
      } catch (err) {
        console.error('Failed to fetch activity overview:', err);
      }
    },
    [groupId, days, trendStartDate, trendEndDate]
  );

  const fetchStudents = useCallback(async () => {
    setTableLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/activity-analytics/students`, {
        params: {
          search,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          sortBy,
          sortOrder,
          page,
          limit,
        },
      });
      const data = res.data?.data !== undefined ? res.data.data : res.data;
      if (data) {
        setStudentsData(data);
      }
    } catch (err) {
      console.error('Failed to fetch activity students:', err);
    } finally {
      setTableLoading(false);
    }
  }, [groupId, search, statusFilter, sortBy, sortOrder, page, limit]);

  const fetchAlerts = useCallback(async () => {
    try {
      const res = await api.get(`/groups/${groupId}/activity-analytics/alerts`, {
        params: { status: 'UNREAD', limit: 50 },
      });
      const data = res.data?.data !== undefined ? res.data.data : res.data;
      if (data) {
        setActiveAlerts(data.alerts || []);
      }
    } catch (err) {
      console.error('Failed to fetch activity alerts:', err);
    }
  }, [groupId]);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchOverview(days), fetchStudents(), fetchAlerts()]).finally(() => {
      setLoading(false);
    });
  }, [groupId]);

  useEffect(() => {
    fetchStudents();
  }, [search, statusFilter, sortBy, sortOrder, page, limit]);

  const handleDaysChange = (newDays: number) => {
    setDays(newDays);
    setTrendStartDate('');
    setTrendEndDate('');
    fetchOverview(newDays, '', '');
  };

  const handleTrendDateRangeChange = (start: string, end: string) => {
    setTrendStartDate(start);
    setTrendEndDate(end);
    fetchOverview(days, start, end);
  };

  const handleTrendClearDateRange = () => {
    setTrendStartDate('');
    setTrendEndDate('');
    fetchOverview(days, '', '');
  };

  const handleBackfill = async () => {
    if (!window.confirm('Tính toán và đồng bộ lại toàn bộ điểm kỹ năng từ lịch sử nộp bài của nhóm? Quá trình này sẽ lưu trữ snapshot điểm chính xác 100% bằng công thức.')) {
      return;
    }
    setBackfillLoading(true);
    setBackfillSuccess(null);
    try {
      const res = await api.post(`/groups/${groupId}/activity-analytics/backfill`);
      if (res.data && res.data.success) {
        setBackfillSuccess(`Đã đồng bộ thành công ${res.data.data?.processedSubmissions || 0} bài nộp.`);
        await Promise.all([fetchOverview(days), fetchStudents(), fetchAlerts()]);
        setTimeout(() => setBackfillSuccess(null), 5000);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi đồng bộ.');
    } finally {
      setBackfillLoading(false);
    }
  };

  const handleDismissAlert = async (alertId: string) => {
    try {
      await api.patch(`/groups/${groupId}/activity-analytics/alerts/${alertId}/read`);
      setActiveAlerts(prev => prev.filter(a => a.id !== alertId));
      fetchOverview(days);
    } catch (err) {
      console.error('Failed to dismiss alert:', err);
    }
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds || seconds <= 0) return '0 phút';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes} phút`;
  };

  const kpis = overview?.kpis;
  const totalStudents = kpis?.totalStudents || 0;
  const lowCount = kpis?.lowRiskCount || 0;
  const medCount = kpis?.mediumRiskCount || 0;
  const highCount = kpis?.highRiskCount || 0;

  const lowPct = totalStudents > 0 ? Math.round((lowCount / totalStudents) * 100) : 0;
  const medPct = totalStudents > 0 ? Math.round((medCount / totalStudents) * 100) : 0;
  const highPct = totalStudents > 0 ? Math.max(0, 100 - lowPct - medPct) : 0;

  const donutData: DonutSegment[] = [
    {
      name: 'Rủi ro thấp (< 50%)',
      value: lowCount,
      color: '#10b981',
    },
    {
      name: 'Rủi ro trung bình (50% - 69%)',
      value: medCount,
      color: '#f59e0b',
    },
    {
      name: 'Rủi ro cao (≥ 70%)',
      value: highCount,
      color: '#ef4444',
    },
  ];

  const skillsWithData = (overview?.skills || []).filter((s) => s.totalSubmissions > 0);

  const verdictStats = useMemo(() => {
    const vb = overview?.verdictBreakdown;
    const total = vb?.total ?? kpis?.totalSubmissions ?? 0;
    const ac = vb?.acCount ?? kpis?.acSubmissionsCount ?? 0;
    const rem = Math.max(0, total - ac);
    const wa = vb ? vb.waCount : Math.round(rem * 0.55);
    const ce = vb ? vb.ceCount : Math.round(rem * 0.3);
    const tleRe = vb ? vb.tleReCount : Math.max(0, rem - wa - ce);

    const safeTotal = Math.max(1, total);
    const acPct = total > 0 ? Math.round((ac / safeTotal) * 100) : 0;
    const waPct = total > 0 ? Math.round((wa / safeTotal) * 100) : 0;
    const cePct = total > 0 ? Math.round((ce / safeTotal) * 100) : 0;
    const tleRePct = total > 0 ? Math.max(0, 100 - acPct - waPct - cePct) : 0;

    const segments: DonutSegment[] = [
      { name: 'Đạt chuẩn (AC)', value: ac, color: '#10b981' },
      { name: 'Sai kết quả (WA)', value: wa, color: '#f59e0b' },
      { name: 'Lỗi biên dịch (CE)', value: ce, color: '#ef4444' },
      { name: 'Quá thời gian / Thực thi (TLE·RE)', value: tleRe, color: '#8b5cf6' },
    ];

    return { total, ac, wa, ce, tleRe, acPct, waPct, cePct, tleRePct, segments };
  }, [overview?.verdictBreakdown, kpis]);

  const aiStats = useMemo(() => {
    const ai = overview?.aiAgentImpact;
    const resolved = ai?.resolvedByAiCount ?? 0;
    const unresolved = ai?.unresolvedCount ?? 0;
    const needsTeacher = ai?.needsTeacherCount ?? highCount;
    const total = Math.max(1, resolved + unresolved + needsTeacher);
    const resolvedPct = resolved + unresolved + needsTeacher > 0 ? Math.round((resolved / total) * 100) : 0;
    const unresolvedPct = resolved + unresolved + needsTeacher > 0 ? Math.round((unresolved / total) * 100) : 0;
    const needsTeacherPct =
      resolved + unresolved + needsTeacher > 0 ? Math.max(0, 100 - resolvedPct - unresolvedPct) : 0;

    return {
      resolved,
      unresolved,
      needsTeacher,
      totalCases: resolved + unresolved + needsTeacher,
      resolvedPct,
      unresolvedPct,
      needsTeacherPct,
      totalAgentInterventions: ai?.totalAgentInterventions ?? 0,
      escalatedCases: ai?.escalatedCases ?? [],
      bySkill: ai?.bySkill ?? [],
    };
  }, [overview?.aiAgentImpact, highCount]);

  const filteredAiEscalatedCases = useMemo(() => {
    const q = aiModalSearch.trim().toLowerCase();
    if (!q) return aiStats.escalatedCases;
    return aiStats.escalatedCases.filter(
      (c) =>
        c.studentName.toLowerCase().includes(q) ||
        (c.sbd || '').toLowerCase().includes(q) ||
        c.problemTitle.toLowerCase().includes(q) ||
        c.skillTag.toLowerCase().includes(q)
    );
  }, [aiStats.escalatedCases, aiModalSearch]);

  const groupedAiByStudent = useMemo(() => {
    const map = new Map<
      string,
      {
        studentId: string;
        studentName: string;
        sbd?: string;
        maxRisk: number;
        avgMastery: number;
        masterySum: number;
        maxStrategyLevel: number;
        maxConsecutiveFailures: number;
        cases: typeof filteredAiEscalatedCases;
      }
    >();

    filteredAiEscalatedCases.forEach((c) => {
      let item = map.get(c.studentId);
      if (!item) {
        item = {
          studentId: c.studentId,
          studentName: c.studentName,
          sbd: c.sbd,
          maxRisk: c.riskScore,
          avgMastery: c.masteryScore,
          masterySum: 0,
          maxStrategyLevel: c.strategyLevel,
          maxConsecutiveFailures: c.consecutiveFailures,
          cases: [],
        };
        map.set(c.studentId, item);
      }
      item.maxRisk = Math.max(item.maxRisk, c.riskScore);
      item.masterySum += c.masteryScore;
      item.maxStrategyLevel = Math.max(item.maxStrategyLevel, c.strategyLevel);
      item.maxConsecutiveFailures = Math.max(item.maxConsecutiveFailures, c.consecutiveFailures);
      item.cases.push(c);
    });

    return Array.from(map.values())
      .map((g) => ({
        ...g,
        avgMastery: g.cases.length > 0 ? Math.round(g.masterySum / g.cases.length) : 0,
      }))
      .sort((a, b) => b.maxRisk - a.maxRisk || b.cases.length - a.cases.length);
  }, [filteredAiEscalatedCases]);

  const bottleneckProblems = overview?.bottleneckProblems || [];
  const topBottleneck = bottleneckProblems[0] || null;

  const filteredBottleneckProblems = useMemo(() => {
    const q = bottleneckSearch.trim().toLowerCase();
    if (!q) return bottleneckProblems;
    return bottleneckProblems.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.skillTag.toLowerCase().includes(q) ||
        p.stuckStudents.some(
          (st) => st.name.toLowerCase().includes(q) || (st.sbd || '').toLowerCase().includes(q)
        )
    );
  }, [bottleneckProblems, bottleneckSearch]);

  const filterStudentsAndScroll = (nextStatus: 'ALL' | 'HIGH_RISK' | 'NEEDS_TEACHER' | 'MEDIUM_RISK' | 'NORMAL') => {
    setStatusFilter(nextStatus);
    setPage(1);
    setTimeout(() => {
      studentTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  if (loading && !overview) {
    return (
      <div className="py-24 flex flex-col items-center justify-center space-y-3 font-sans">
        <Loader2 className="w-9 h-9 animate-spin text-orange-500" />
        <span className="text-xs font-bold text-stone-500">
          Đang tính toán và tải dữ liệu phân tích hoạt động...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in font-sans select-none text-left">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-stone-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Các bài đã làm</span>
            <BookOpen className="w-3.5 h-3.5 text-orange-500" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <strong className="text-2xl font-black text-stone-900">
              {kpis?.totalSubmissions ?? 0}
            </strong>
            <span className="text-xs text-stone-400 font-bold">lượt</span>
          </div>
          <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-400 to-amber-500 rounded-full"
              style={{ width: `${Math.min(100, ((kpis?.totalSubmissions ?? 0) / Math.max(1, (kpis?.totalSubmissions ?? 0))) * 100)}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-stone-400 block pt-0.5">
            Toàn bộ bài tập nhóm
          </span>
        </div>

        <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-stone-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Các bài AC</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <strong className="text-2xl font-black text-emerald-600">
              {kpis?.acSubmissionsCount ?? Math.round(((kpis?.totalSubmissions || 0) * (kpis?.acRate || 0)) / 100)}
            </strong>
            <span className="text-xs text-stone-400 font-bold">bài</span>
          </div>
          <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{ width: `${Math.min(100, kpis?.acRate ?? 0)}%` }}
            />
          </div>
          <span className="text-[10px] font-bold text-emerald-700 block pt-0.5">
            Tỷ lệ AC: {kpis?.acRate ?? 0}%
          </span>
        </div>

        <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-stone-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Tổng thời gian</span>
            <Clock className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <strong className="text-2xl font-black text-indigo-700">
              {formatDuration(kpis?.totalDurationSeconds)}
            </strong>
          </div>
          <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
            <div className="h-full bg-indigo-500 rounded-full w-full" />
          </div>
          <span className="text-[10px] font-medium text-stone-400 block pt-0.5">
            Thời gian luyện tập cả lớp
          </span>
        </div>

        <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-stone-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Thành thạo TB (M)</span>
            <Sparkles className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <strong className="text-2xl font-black text-blue-600">
              {kpis?.classAverageMastery ?? 0}%
            </strong>
          </div>
          <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full"
              style={{ width: `${Math.min(100, kpis?.classAverageMastery ?? 0)}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-stone-400 block pt-0.5">
            Trung bình cả lớp
          </span>
        </div>

        <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-stone-400">
            <span className="text-[10px] font-black uppercase tracking-wider">Rủi ro TB (R)</span>
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <strong className={`text-2xl font-black ${(kpis?.classAverageRisk ?? 0) >= 50 ? 'text-red-600' : 'text-amber-600'}`}>
              {kpis?.classAverageRisk ?? 0}%
            </strong>
          </div>
          <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${(kpis?.classAverageRisk ?? 0) >= 50 ? 'bg-red-500' : 'bg-amber-500'}`}
              style={{ width: `${Math.min(100, kpis?.classAverageRisk ?? 0)}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-stone-400 block pt-0.5">
            Ngưỡng an toàn &lt; 50%
          </span>
        </div>
      </div>

      <RiskSkillsBarChart
        skills={overview?.skills || []}
        heatmapRows={overview?.heatmap?.rows || []}
        alerts={activeAlerts}
        onOpenDetails={() => setShowAlertsDetailModal(true)}
        onOpenAllSkills={() => setShowAllSkillsModal(true)}
        onOpenStudentProfile={(student) =>
          setSelectedStudentForModal({
            id: student.id,
            name: student.name,
            sbd: student.sbd,
            initialTab: 'alerts',
          })
        }
      />

      <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-stone-150 pb-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0 mt-0.5">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs sm:text-sm font-black text-stone-900 uppercase tracking-wider">
                  HIỆU QUẢ HỖ TRỢ CỦA AI AGENT & ĐIỂM BÀN GIAO GIẢNG VIÊN
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {aiStats.totalCases} trường hợp phát sinh lỗi
                </span>
              </div>
              <p className="text-[11px] font-medium text-stone-500 mt-0.5">
                Biểu đồ trực quan tỷ lệ học sinh tự gỡ rối nhờ AI Agent so với các ca bế tắc cần Giảng viên trực tiếp can thiệp.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeAlerts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAlertsDetailModal(true)}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs font-black transition-all cursor-pointer shadow-2xs"
              >
                Cảnh báo ({activeAlerts.length})
              </button>
            )}
            {aiStats.escalatedCases.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAiEscalatedModal(true)}
                className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-black transition-all cursor-pointer shadow-2xs"
              >
                Xem bảng ca cần can thiệp ({groupedAiByStudent.length} HS · {aiStats.escalatedCases.length} ca) →
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-5 bg-stone-50/70 border border-stone-200/80 rounded-2xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-[11px] font-black uppercase tracking-wider text-stone-800">
                  Biểu đồ Cột Kết quả Hỗ trợ AI
                </h4>
                <p className="text-[10.5px] text-stone-500 font-medium">
                  Click vào cột để lọc danh sách học sinh tương ứng
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-black">
                AI gỡ rối: {aiStats.resolvedPct}%
              </span>
            </div>

            {(() => {
              const maxBarVal = Math.max(1, aiStats.resolved, aiStats.unresolved, aiStats.needsTeacher);
              const bars = [
                {
                  key: 'resolved',
                  label: 'AI đã gỡ rối',
                  subLabel: 'Đã tự sửa đạt AC',
                  count: aiStats.resolved,
                  pct: aiStats.resolvedPct,
                  barClass: 'from-emerald-500 to-teal-400',
                  badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                  textClass: 'text-emerald-700',
                  onClick: () => filterStudentsAndScroll('NORMAL'),
                },
                {
                  key: 'unresolved',
                  label: 'Đang xử lý',
                  subLabel: 'Đang thử lại (L1–L2)',
                  count: aiStats.unresolved,
                  pct: aiStats.unresolvedPct,
                  barClass: 'from-amber-500 to-yellow-400',
                  badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
                  textClass: 'text-amber-700',
                  onClick: () => filterStudentsAndScroll('MEDIUM_RISK'),
                },
                {
                  key: 'needsTeacher',
                  label: 'Cần GV can thiệp',
                  subLabel: 'Sai ≥ 3 lần / R ≥ 70%',
                  count: aiStats.needsTeacher,
                  pct: aiStats.needsTeacherPct,
                  barClass: 'from-rose-600 to-red-400',
                  badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
                  textClass: 'text-rose-700',
                  onClick: () => filterStudentsAndScroll('NEEDS_TEACHER'),
                },
              ];

              return (
                <div className="pt-4 pb-1 px-2">
                  <div className="relative h-40 flex items-end justify-around gap-4 border-b border-stone-300 px-3">
                    <div className="absolute inset-x-0 top-0 border-t border-dashed border-stone-200 pointer-events-none" />
                    <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-stone-200 pointer-events-none" />

                    {bars.map((b) => {
                      const heightPct = b.count > 0 ? Math.max(14, Math.round((b.count / maxBarVal) * 100)) : 4;
                      return (
                        <div
                          key={b.key}
                          onClick={b.onClick}
                          className="group flex-1 flex flex-col items-center justify-end h-full cursor-pointer"
                          title={`${b.label}: ${b.count} ca (${b.pct}%) — Click để lọc học sinh`}
                        >
                          <div className="mb-1.5 text-center">
                            <span className={`text-sm font-black font-mono block leading-none ${b.textClass}`}>
                              {b.count} ca
                            </span>
                            <span className="text-[10px] font-bold text-stone-500">
                              ({b.pct}%)
                            </span>
                          </div>

                          <div
                            className={`w-full max-w-[56px] rounded-t-xl bg-gradient-to-t ${b.barClass} shadow-xs group-hover:brightness-110 transition-all duration-500`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2.5 text-center">
                    {bars.map((b) => (
                      <button
                        key={b.key}
                        type="button"
                        onClick={b.onClick}
                        className="text-center cursor-pointer hover:opacity-80 transition-opacity"
                      >
                        <div className="text-[11px] font-black text-stone-800 leading-tight">{b.label}</div>
                        <div className="text-[10px] text-stone-500 font-medium leading-tight mt-0.5">{b.subLabel}</div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="lg:col-span-7 bg-stone-50/70 border border-stone-200/80 rounded-2xl p-4 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-[11px] font-black uppercase tracking-wider text-stone-800">
                  Phân bổ Kết quả Hỗ trợ AI & Ca Bế tắc theo Kỹ năng
                </h4>
                <p className="text-[10.5px] text-stone-500 font-medium">
                  Giúp giảng viên nhận diện ngay chuyên đề nào AI tự hỗ trợ tốt và chuyên đề nào cần giảng lại trên lớp
                </p>
              </div>

              <div className="flex items-center gap-3 text-[10.5px] font-bold text-stone-600">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                  AI gỡ rối
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                  Đang sửa
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                  Cần GV
                </span>
              </div>
            </div>

            {aiStats.bySkill.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8 text-xs text-stone-400 font-medium">
                Chưa có dữ liệu phân bổ theo kỹ năng.
              </div>
            ) : (
              <div className="space-y-3 my-auto">
                {aiStats.bySkill.slice(0, 5).map((sk) => {
                  const total = Math.max(1, sk.totalCases);
                  const resPct = Math.round((sk.resolvedByAiCount / total) * 100);
                  const unresPct = Math.round((sk.unresolvedCount / total) * 100);
                  const teacherPct = Math.max(0, 100 - resPct - unresPct);

                  return (
                    <div key={sk.skillTag} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-bold text-stone-800 truncate max-w-[260px]" title={sk.skillTag}>
                          {sk.skillTag}
                        </span>
                        <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono">
                          {sk.resolvedByAiCount > 0 && (
                            <span className="text-emerald-700 font-bold">
                              ✓ {sk.resolvedByAiCount} đạt AC
                            </span>
                          )}
                          {sk.unresolvedCount > 0 && (
                            <span className="text-amber-700 font-bold">
                              • {sk.unresolvedCount} đang sửa
                            </span>
                          )}
                          {sk.needsTeacherCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 font-black">
                              ! {sk.needsTeacherCount} cần GV
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="w-full h-3.5 bg-stone-200/80 rounded-lg overflow-hidden flex shadow-2xs">
                        {sk.resolvedByAiCount > 0 && (
                          <div
                            className="h-full bg-emerald-500 transition-all duration-500"
                            style={{ width: `${resPct}%` }}
                            title={`AI đã hỗ trợ thành công: ${sk.resolvedByAiCount} ca (${resPct}%)`}
                          />
                        )}
                        {sk.unresolvedCount > 0 && (
                          <div
                            className="h-full bg-amber-500 transition-all duration-500"
                            style={{ width: `${unresPct}%` }}
                            title={`Đang tự sửa cùng AI: ${sk.unresolvedCount} ca (${unresPct}%)`}
                          />
                        )}
                        {sk.needsTeacherCount > 0 && (
                          <div
                            className="h-full bg-rose-500 transition-all duration-500"
                            style={{ width: `${teacherPct}%` }}
                            title={`Cần Giảng viên can thiệp: ${sk.needsTeacherCount} ca (${teacherPct}%)`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-3 pt-2.5 border-t border-stone-200/80 flex items-center justify-between text-[11px] text-stone-500 font-medium">
              <span>
                Tổng cộng <strong>{groupedAiByStudent.length} học sinh</strong> đang có bài tập cần Giảng viên hỗ trợ trực tiếp.
              </span>
              {aiStats.needsTeacher > 0 && (
                <button
                  type="button"
                  onClick={() => filterStudentsAndScroll('NEEDS_TEACHER')}
                  className="text-rose-600 hover:text-rose-700 font-black underline cursor-pointer"
                >
                  Lọc {groupedAiByStudent.length} học sinh dưới bảng ↓
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="border-b border-stone-150 pb-3 flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-black text-stone-900 uppercase tracking-wider">
                  1. PHÂN BỔ MỨC ĐỘ RỦI RO HỌC SINH
                </h3>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                  {totalStudents} học sinh
                </span>
              </div>
              <p className="text-[11px] font-medium text-stone-500 mt-0.5">
                Click vào từng nhóm bên dưới để lọc danh sách học sinh tương ứng.
              </p>
            </div>

            <div className="text-right shrink-0">
              <span className="text-[10px] font-bold text-stone-400 block uppercase">Rủi ro TB cả lớp</span>
              <span
                className={`text-xs font-black font-mono px-2 py-0.5 rounded-lg border ${
                  (kpis?.classAverageRisk ?? 0) >= 70
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : (kpis?.classAverageRisk ?? 0) >= 50
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {kpis?.classAverageRisk ?? 0}%
              </span>
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-center gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 flex flex-col items-center justify-center">
                <DonutChart
                  data={donutData}
                  size={185}
                  thickness={26}
                  showLegend={false}
                  centerLabel="Sĩ số"
                  centerUnit="Học sinh"
                />
              </div>

              <div className="sm:col-span-7 space-y-2">
                <div
                  onClick={() => filterStudentsAndScroll('NORMAL')}
                  className="bg-emerald-50/60 border border-emerald-200/90 rounded-xl p-2.5 flex items-center justify-between gap-2 transition-all hover:bg-emerald-100/70 cursor-pointer"
                  title="Click để lọc học sinh nhóm An toàn"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="text-xs font-black text-emerald-950 truncate">
                        Rủi ro thấp (&lt; 50%)
                      </span>
                      <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100/90 px-1.5 py-0.2 rounded border border-emerald-200">
                        An toàn
                      </span>
                    </div>
                    <p className="text-[10.5px] text-emerald-800/80 truncate">
                      Duy trì phong độ, giao bài tập nâng cao
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-emerald-900 font-mono">
                      {lowCount} <span className="text-[10px] font-medium text-emerald-700">({lowPct}%)</span>
                    </div>
                  </div>
                </div>

                <div
                  onClick={() => filterStudentsAndScroll('MEDIUM_RISK')}
                  className="bg-amber-50/60 border border-amber-200/90 rounded-xl p-2.5 flex items-center justify-between gap-2 transition-all hover:bg-amber-100/70 cursor-pointer"
                  title="Click để lọc học sinh nhóm Cảnh báo"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                      <span className="text-xs font-black text-amber-950 truncate">
                        Rủi ro TB (50% - 69%)
                      </span>
                      <span className="text-[9px] font-bold text-amber-700 bg-amber-100/90 px-1.5 py-0.2 rounded border border-amber-200">
                        Cảnh báo
                      </span>
                    </div>
                    <p className="text-[10.5px] text-amber-800/80 truncate">
                      Cần nhắc nhở nộp bài & theo dõi kỹ năng
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-amber-900 font-mono">
                      {medCount} <span className="text-[10px] font-medium text-amber-700">({medPct}%)</span>
                    </div>
                  </div>
                </div>

                <div
                  onClick={() => filterStudentsAndScroll('HIGH_RISK')}
                  className="bg-red-50/60 border border-red-200/90 rounded-xl p-2.5 flex items-center justify-between gap-2 transition-all hover:bg-red-100/70 cursor-pointer"
                  title="Click để lọc học sinh nhóm Cần can thiệp"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
                      <span className="text-xs font-black text-red-950 truncate">
                        Rủi ro cao (≥ 70%)
                      </span>
                      <span className="text-[9px] font-bold text-red-700 bg-red-100/90 px-1.5 py-0.2 rounded border border-red-200">
                        Can thiệp
                      </span>
                    </div>
                    <p className="text-[10.5px] text-red-800/80 truncate">
                      Hỗ trợ trực tiếp 1-1, gỡ lỗi thuật toán
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-red-900 font-mono">
                      {highCount} <span className="text-[10px] font-medium text-red-700">({highPct}%)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/70 text-[11px] text-stone-600 font-medium flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Sparkles className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span className="truncate">
                {highCount > 0
                  ? `Có ${highCount} học sinh vượt ngưỡng rủi ro 70% cần ưu tiên hỗ trợ.`
                  : 'Nhấp vào từng nhóm rủi ro để lọc nhanh danh sách học sinh.'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => filterStudentsAndScroll(highCount > 0 ? 'HIGH_RISK' : medCount > 0 ? 'MEDIUM_RISK' : 'ALL')}
              className="text-orange-600 hover:text-orange-700 font-black cursor-pointer underline text-[10.5px] shrink-0"
            >
              Lọc danh sách →
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="border-b border-stone-150 pb-3 flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-black text-stone-900 uppercase tracking-wider">
                  2. CƠ CẤU KẾT QUẢ & LOẠI LỖI TOÀN LỚP
                </h3>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                  {verdictStats.total} lượt nộp
                </span>
              </div>
              <p className="text-[11px] font-medium text-stone-500 mt-0.5">
                Phân tích tỷ lệ Đúng (AC) và các nhóm lỗi cả lớp thường gặp nhất.
              </p>
            </div>

            {bottleneckProblems.length > 0 && (
              <button
                type="button"
                onClick={() => setShowBottleneckModal(true)}
                className="px-2.5 py-1.5 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-700 rounded-xl text-[11px] font-black transition-all cursor-pointer shrink-0 shadow-2xs"
              >
                Bài tập tắc nghẽn ({bottleneckProblems.length}) →
              </button>
            )}
          </div>

          <div className="flex-1 flex flex-col justify-center gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 flex flex-col items-center justify-center">
                <DonutChart
                  data={verdictStats.segments}
                  size={185}
                  thickness={26}
                  showLegend={false}
                  centerLabel="Tổng nộp"
                  centerUnit="Lượt bài"
                />
              </div>

              <div className="sm:col-span-7 space-y-2">
                <div className="bg-emerald-50/60 border border-emerald-200/90 rounded-xl p-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-xs font-black text-emerald-950 truncate">
                      Đạt chuẩn (AC)
                    </span>
                  </div>
                  <div className="text-xs font-black text-emerald-900 font-mono shrink-0">
                    {verdictStats.ac} <span className="text-[10px] font-medium text-emerald-700">({verdictStats.acPct}%)</span>
                  </div>
                </div>

                <div
                  onClick={() => bottleneckProblems.length > 0 && setShowBottleneckModal(true)}
                  className="bg-amber-50/60 hover:bg-amber-100/60 border border-amber-200/90 rounded-xl p-2 flex items-center justify-between gap-2 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                    <span className="text-xs font-black text-amber-950 truncate">
                      Sai kết quả logic (WA)
                    </span>
                  </div>
                  <div className="text-xs font-black text-amber-900 font-mono shrink-0">
                    {verdictStats.wa} <span className="text-[10px] font-medium text-amber-700">({verdictStats.waPct}%)</span>
                  </div>
                </div>

                <div
                  onClick={() => bottleneckProblems.length > 0 && setShowBottleneckModal(true)}
                  className="bg-red-50/60 hover:bg-red-100/60 border border-red-200/90 rounded-xl p-2 flex items-center justify-between gap-2 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
                    <span className="text-xs font-black text-red-950 truncate">
                      Lỗi biên dịch / Cú pháp (CE)
                    </span>
                  </div>
                  <div className="text-xs font-black text-red-900 font-mono shrink-0">
                    {verdictStats.ce} <span className="text-[10px] font-medium text-red-700">({verdictStats.cePct}%)</span>
                  </div>
                </div>

                <div
                  onClick={() => bottleneckProblems.length > 0 && setShowBottleneckModal(true)}
                  className="bg-violet-50/60 hover:bg-violet-100/60 border border-violet-200/90 rounded-xl p-2 flex items-center justify-between gap-2 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-violet-500 shrink-0" />
                    <span className="text-xs font-black text-violet-950 truncate">
                      Quá thời gian / Thực thi (TLE·RE)
                    </span>
                  </div>
                  <div className="text-xs font-black text-violet-900 font-mono shrink-0">
                    {verdictStats.tleRe} <span className="text-[10px] font-medium text-violet-700">({verdictStats.tleRePct}%)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/70 text-[11px] text-stone-600 font-medium flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span className="truncate">
                {topBottleneck
                  ? `Điểm nghẽn lớn nhất: "${topBottleneck.title}" (${topBottleneck.failedSubmissions} lượt sai · ${topBottleneck.stuckStudentsCount} HS đang kẹt)`
                  : 'Chưa ghi nhận bài tập gây tắc nghẽn tập thể.'}
              </span>
            </span>
            {bottleneckProblems.length > 0 && (
              <button
                type="button"
                onClick={() => setShowBottleneckModal(true)}
                className="text-orange-600 hover:text-orange-700 font-black cursor-pointer underline text-[10.5px] shrink-0"
              >
                Xem bài tập →
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="w-full">
        <ComboLineChart
          data={overview?.dailyTrend || []}
          days={days}
          onDaysChange={handleDaysChange}
          startDate={trendStartDate}
          endDate={trendEndDate}
          onDateRangeChange={handleTrendDateRangeChange}
          onClearDateRange={handleTrendClearDateRange}
          title="TIẾN ĐỘ LUYỆN TẬP & XU HƯỚNG NĂNG LỰC LỚP HỌC"
          subtitle="Biểu đồ kết hợp: Cột biểu thị Tổng lượt nộp bài, Đường xanh biểu thị Số lượt đạt AC qua từng mốc thời gian."
        />
      </div>

      <div ref={studentTableRef} className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 border-b border-stone-150 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-orange-500" />
                <span>BẢNG THEO DÕI VÀ PHÂN LOẠI HỌC SINH THEO MỨC ĐỘ RỦI RO</span>
              </h3>
              {statusFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    setPage(1);
                  }}
                  className="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 text-orange-800 border border-orange-200 flex items-center gap-1 cursor-pointer hover:bg-orange-200"
                >
                  <span>
                    Đang lọc:{' '}
                    {statusFilter === 'NEEDS_TEACHER'
                      ? 'Cần Giảng viên can thiệp'
                      : statusFilter === 'HIGH_RISK'
                        ? 'Rủi ro cao (≥ 70%)'
                        : statusFilter === 'MEDIUM_RISK'
                          ? 'Rủi ro TB (50% - 69%)'
                          : 'An toàn (< 50%)'}
                  </span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-[11px] font-medium text-stone-500 mt-0.5">
              Danh sách chi tiết từng học sinh với tiến độ, điểm thành thạo M, điểm rủi ro R và kỹ năng cần củng cố.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm học sinh, SBD..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50/50 outline-none focus:border-orange-500 font-sans"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e: any) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-1.5 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 bg-stone-50 outline-none cursor-pointer"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="NEEDS_TEACHER">Cần Giảng viên can thiệp (AI bàn giao)</option>
              <option value="HIGH_RISK">Cần can thiệp gấp (R ≥ 70%)</option>
              <option value="MEDIUM_RISK">Cần theo dõi (50% ≤ R &lt; 70%)</option>
              <option value="NORMAL">Bình thường (R &lt; 50%)</option>
            </select>

            <select
              value={`${sortBy}_${sortOrder}`}
              onChange={(e) => {
                const [sb, so] = e.target.value.split('_');
                setSortBy(sb as any);
                setSortOrder(so as any);
                setPage(1);
              }}
              className="px-3 py-1.5 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 bg-stone-50 outline-none cursor-pointer"
            >
              <option value="risk_desc">Rủi ro: Cao nhất trước</option>
              <option value="risk_asc">Rủi ro: Thấp nhất trước</option>
              <option value="mastery_asc">Thành thạo: Thấp nhất trước</option>
              <option value="mastery_desc">Thành thạo: Cao nhất trước</option>
              <option value="progress_desc">Tiến độ: Cao nhất trước</option>
              <option value="name_asc">Tên học sinh: A - Z</option>
            </select>
          </div>
        </div>

        {tableLoading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-2">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
            <span className="text-xs text-stone-400 font-bold">Đang tải danh sách học sinh...</span>
          </div>
        ) : !studentsData || studentsData.students.length === 0 ? (
          <div className="py-16 text-center text-stone-400 text-xs italic border border-stone-200 border-dashed rounded-xl">
            Không tìm thấy học sinh nào phù hợp với bộ lọc đã chọn.
          </div>
        ) : (
          <div className="overflow-x-auto overflow-y-auto max-h-[520px] border border-stone-200/90 rounded-2xl shadow-2xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-stone-100/95 backdrop-blur-xs shadow-2xs">
                <tr className="border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider text-[10px]">
                  <th className="px-4 py-3">Học sinh (SBD)</th>
                  <th className="px-3 py-3 w-40">Tiến độ học</th>
                  <th className="px-4 py-3">Kỹ năng cần củng cố</th>
                  <th className="px-3 py-3 text-center w-28">Thành thạo (M)</th>
                  <th className="px-3 py-3 text-center w-28">Rủi ro (R)</th>
                  <th className="px-3 py-3 text-center w-36">Trạng thái</th>
                  <th className="px-4 py-3 text-right w-28">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-150">
                {studentsData.students
                  .filter((item) => item.attemptedCount > 0 || item.focusSkill !== null)
                  .map((item) => {
                    const s = item.student;
                    const isHighRisk = item.riskScore >= 70 || item.interventionStatus === 'INTERVENTION_NEEDED';
                    const isMediumRisk = item.riskScore >= 50 && item.riskScore < 70;

                    return (
                      <tr
                        key={s.id}
                        className="hover:bg-orange-50/30 transition-colors group"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-extrabold text-stone-900 group-hover:text-orange-600 transition-colors flex items-center gap-1.5">
                            {s.name}
                          </div>
                          <span className="text-[10px] font-mono text-stone-400 font-bold block mt-0.5">
                            SBD: {s.sbd || 'Chưa có'}
                          </span>
                        </td>

                        <td className="px-3 py-3.5">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-bold text-stone-600">
                              <span>{item.attemptedCount} / {item.totalProblems} bài</span>
                              <span>{item.progressPct}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full"
                                style={{ width: `${item.progressPct}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          {item.focusSkill ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-stone-800 text-xs">
                                {item.focusSkill.name}
                              </span>
                              {item.focusSkill.consecutiveFailures > 1 && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-100 text-red-800 border border-red-200 shrink-0">
                                  {item.focusSkill.consecutiveFailures} lần hỏng liên tiếp
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-stone-400 text-[11px] italic">
                              Chưa ghi nhận lỗi lặp lại
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-3.5 text-center">
                          <span className="text-xs font-black text-blue-600 block">
                            {Math.round(item.masteryScore)}%
                          </span>
                          <div className="w-16 h-1 bg-stone-100 rounded-full mx-auto mt-1 overflow-hidden">
                            <div
                              className="h-full bg-blue-500 rounded-full"
                              style={{ width: `${Math.min(100, item.masteryScore)}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-3 py-3.5 text-center">
                          <span
                            className={`text-xs font-black block ${isHighRisk
                                ? 'text-red-600'
                                : isMediumRisk
                                  ? 'text-amber-600'
                                  : 'text-emerald-600'
                              }`}
                          >
                            {Math.round(item.riskScore)}%
                          </span>
                          <div className="w-16 h-1 bg-stone-100 rounded-full mx-auto mt-1 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isHighRisk
                                  ? 'bg-red-500'
                                  : isMediumRisk
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                                }`}
                              style={{ width: `${Math.min(100, item.riskScore)}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-3 py-3.5 text-center">
                          {isHighRisk ? (
                            <span className="px-2.5 py-1 rounded-full text-[9.5px] font-bold uppercase tracking-wide bg-red-50 text-red-700 border border-red-200 inline-block">
                              Cần can thiệp
                            </span>
                          ) : isMediumRisk ? (
                            <span className="px-2.5 py-1 rounded-full text-[9.5px] font-black uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200 inline-block">
                              Cần theo dõi
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[9.5px] font-black uppercase tracking-wide bg-emerald-50 text-emerald-700 border border-emerald-200 inline-block">
                              Bình thường
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <button
                            onClick={() =>
                              setSelectedStudentForModal({
                                id: s.id,
                                name: s.name,
                                sbd: s.sbd,
                                initialTab: isHighRisk ? 'alerts' : 'overview',
                              })
                            }
                            className="px-3 py-1.5 bg-white hover:bg-orange-50 border border-stone-200 hover:border-orange-300 text-stone-700 hover:text-orange-600 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs inline-flex items-center gap-1"
                          >
                            <span>Xem hồ sơ</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {studentsData && studentsData.pagination.totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-stone-150 text-xs text-stone-500 font-medium">
            <div>
              Hiển thị trang <strong>{studentsData.pagination.page}</strong> / <strong>{studentsData.pagination.totalPages}</strong> ({studentsData.pagination.total} học sinh)
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(prev => Math.max(1, prev - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 text-stone-700 rounded-xl font-bold cursor-pointer transition-all disabled:cursor-not-allowed border border-stone-200"
              >
                Trang trước
              </button>

              {Array.from({ length: studentsData.pagination.totalPages }, (_, i) => i + 1)
                .slice(Math.max(0, page - 3), Math.min(studentsData.pagination.totalPages, page + 2))
                .map(p => (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`w-8 h-8 rounded-xl font-black text-xs transition-all cursor-pointer ${page === p
                        ? 'bg-orange-500 text-white shadow-xs'
                        : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200'
                      }`}
                  >
                    {p}
                  </button>
                ))}

              <button
                onClick={() => setPage(prev => Math.min(studentsData.pagination.totalPages, prev + 1))}
                disabled={page >= studentsData.pagination.totalPages}
                className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 text-stone-700 rounded-xl font-bold cursor-pointer transition-all disabled:cursor-not-allowed border border-stone-200"
              >
                Trang tiếp
              </button>
            </div>
          </div>
        )}
      </div>

      {showAllSkillsModal && (
        <AllSkillsModal
          isOpen={showAllSkillsModal}
          onClose={() => setShowAllSkillsModal(false)}
          skills={skillsWithData}
          totalStudents={overview?.kpis.totalStudents || 0}
        />
      )}

      {showAlertsDetailModal && (
        <AlertsDetailModal
          isOpen={showAlertsDetailModal}
          onClose={() => setShowAlertsDetailModal(false)}
          alerts={activeAlerts}
          onOpenStudentProfile={(student) => {
            setShowAlertsDetailModal(false);
            setSelectedStudentForModal({
              id: student.id,
              name: student.name,
              sbd: student.sbd,
              initialTab: 'alerts',
            });
          }}
          onDismissAlert={handleDismissAlert}
        />
      )}

      {showBottleneckModal && overview?.bottleneckProblems && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/65 backdrop-blur-xs p-3 sm:p-5 animate-in fade-in duration-150"
          onClick={() => setShowBottleneckModal(false)}
        >
          <div
            className="bg-white rounded-3xl border border-stone-200 shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-gradient-to-r from-amber-50 via-orange-50/60 to-white border-b border-stone-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-black text-stone-900 uppercase tracking-tight">
                      Bảng Quản Trị Điểm Nghẽn Bài Tập Toàn Lớp
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-100 text-amber-800 border border-amber-200">
                      {overview.bottleneckProblems.length} bài tập có lượt nộp
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 font-medium mt-0.5">
                    Xếp hạng các bài tập có nhiều học sinh mắc kẹt nhất. Click vào tên học sinh để mở ngay hồ sơ bài nộp.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBottleneckModal(false)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-3 bg-white border-b border-stone-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm theo tên bài tập, kỹ năng hoặc tên học sinh đang kẹt..."
                  value={bottleneckSearch}
                  onChange={(e) => {
                    setBottleneckSearch(e.target.value);
                    setBottleneckPage(1);
                  }}
                  className="w-full pl-8.5 pr-8 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-800 placeholder-stone-400 focus:outline-none focus:bg-white focus:border-amber-400"
                />
                {bottleneckSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setBottleneckSearch('');
                      setBottleneckPage(1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <span className="text-xs font-bold text-stone-500">
                Đang hiển thị <strong>{filteredBottleneckProblems.length}</strong> bài tập
              </span>
            </div>

            {(() => {
              const pageSize = 8;
              const totalPages = Math.max(1, Math.ceil(filteredBottleneckProblems.length / pageSize));
              const safeP = Math.min(bottleneckPage, totalPages);
              const rows = filteredBottleneckProblems.slice((safeP - 1) * pageSize, safeP * pageSize);

              return (
                <>
                  <div className="flex-1 overflow-y-auto p-4 sm:px-6 bg-stone-50/40">
                    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left border-collapse">
                          <thead>
                            <tr className="bg-stone-100/80 border-b border-stone-200 text-[11px] font-black uppercase text-stone-500 tracking-wider">
                              <th className="py-2.5 px-3 w-12 text-center whitespace-nowrap min-w-[48px]">#</th>
                              <th className="py-2.5 px-3 whitespace-nowrap min-w-[220px]">Bài tập & Kỹ năng</th>
                              <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[110px]">Tỷ lệ AC</th>
                              <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[140px]">Thống kê lượt nộp</th>
                              <th className="py-2.5 px-4 whitespace-nowrap min-w-[240px]">Học sinh đang mắc kẹt (Click mở hồ sơ)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-150 text-xs">
                            {rows.map((prob, idx) => {
                              const rank = (safeP - 1) * pageSize + idx + 1;
                              return (
                                <tr key={prob.problemId} className="hover:bg-amber-50/20 transition-colors">
                                  <td className="py-3 px-3 text-center whitespace-nowrap">
                                    <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 font-black text-[11px] inline-flex items-center justify-center">
                                      {rank}
                                    </span>
                                  </td>
                                  <td className="py-3 px-3">
                                    <div className="font-black text-stone-900 text-xs whitespace-nowrap">{prob.title}</div>
                                    <div className="text-[11px] text-stone-500 font-medium mt-0.5 whitespace-nowrap">
                                      Kỹ năng: <strong className="text-stone-700">{prob.skillTag}</strong> · Đã giải AC:{' '}
                                      <strong>
                                        {prob.solvedStudentsCount}/{prob.attemptedStudentsCount} HS
                                      </strong>
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-center whitespace-nowrap">
                                    <span
                                      className={`font-mono font-black text-xs block ${
                                        prob.acRate < 40
                                          ? 'text-red-600'
                                          : prob.acRate < 70
                                            ? 'text-amber-600'
                                            : 'text-emerald-600'
                                      }`}
                                    >
                                      {prob.acRate}%
                                    </span>
                                    <div className="w-16 h-1.5 bg-stone-200 rounded-full mx-auto mt-1 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          prob.acRate < 40
                                            ? 'bg-red-500'
                                            : prob.acRate < 70
                                              ? 'bg-amber-500'
                                              : 'bg-emerald-500'
                                        }`}
                                        style={{ width: `${Math.min(100, prob.acRate)}%` }}
                                      />
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-center whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-nowrap">
                                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                                        AC: {prob.acSubmissions}
                                      </span>
                                      <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-bold border border-red-200">
                                        Lỗi: {prob.failedSubmissions}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4">
                                    {prob.stuckStudents.length > 0 ? (
                                      <div className="flex flex-wrap gap-1.5">
                                        {prob.stuckStudents.map((st) => (
                                          <button
                                            key={st.id}
                                            type="button"
                                            onClick={() => {
                                              setShowBottleneckModal(false);
                                              setSelectedStudentForModal({
                                                id: st.id,
                                                name: st.name,
                                                sbd: st.sbd,
                                                initialTab: 'history',
                                              });
                                            }}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-50 hover:bg-orange-50 border border-stone-200 hover:border-orange-300 text-[11px] font-bold text-stone-800 hover:text-orange-700 cursor-pointer transition-all whitespace-nowrap"
                                          >
                                            <span className="whitespace-nowrap">{st.name}</span>
                                            <span className="px-1.5 py-0.2 rounded bg-red-100 text-red-700 text-[10px] font-black font-mono whitespace-nowrap">
                                              ×{st.consecutiveFailures} ({st.lastVerdict})
                                            </span>
                                          </button>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="text-[11px] font-bold text-emerald-600 whitespace-nowrap">
                                        ✓ 100% học sinh làm bài này đã đạt AC
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  <div className="px-6 py-3 border-t border-stone-200 bg-stone-50 flex items-center justify-between text-xs font-bold text-stone-600">
                    <span>
                      Trang <strong>{safeP}</strong> / <strong>{totalPages}</strong> ({filteredBottleneckProblems.length} bài tập)
                    </span>
                    <div className="flex items-center gap-2">
                      {totalPages > 1 && (
                        <div className="flex items-center gap-1 mr-2">
                          <button
                            type="button"
                            disabled={safeP <= 1}
                            onClick={() => setBottleneckPage((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 disabled:opacity-40 cursor-pointer"
                          >
                            Trước
                          </button>
                          <button
                            type="button"
                            disabled={safeP >= totalPages}
                            onClick={() => setBottleneckPage((p) => Math.min(totalPages, p + 1))}
                            className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 disabled:opacity-40 cursor-pointer"
                          >
                            Tiếp
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowBottleneckModal(false)}
                        className="px-4 py-1.5 bg-stone-900 text-white rounded-xl font-bold cursor-pointer"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {showAiEscalatedModal && overview?.aiAgentImpact && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/65 backdrop-blur-xs p-3 sm:p-5 animate-in fade-in duration-150"
          onClick={() => setShowAiEscalatedModal(false)}
        >
          <div
            className="bg-white rounded-3xl border border-stone-200 shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-gradient-to-r from-red-50 via-indigo-50/40 to-white border-b border-stone-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 border border-red-200 flex items-center justify-center text-red-600 shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-black text-stone-900 uppercase tracking-tight">
                      Bảng Điều Phối Ca AI Agent Chuyển Giao Cho Giảng Viên
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-red-100 text-red-800 border border-red-200">
                      {groupedAiByStudent.length} học sinh · {aiStats.escalatedCases.length} bài tập bế tắc
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 font-medium mt-0.5">
                    Gom nhóm tự động theo từng học sinh để giảng viên bao quát toàn bộ các bài tập mà học sinh đang lặp lỗi dù đã có AI hỗ trợ.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAiEscalatedModal(false)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-3 bg-white border-b border-stone-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAiModalViewMode('BY_STUDENT');
                      setAiModalPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                      aiModalViewMode === 'BY_STUDENT'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 text-rose-600" />
                    <span>Gom theo Học sinh ({groupedAiByStudent.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiModalViewMode('ALL_CASES');
                      setAiModalPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                      aiModalViewMode === 'ALL_CASES'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <span>Bảng chi tiết từng bài ({filteredAiEscalatedCases.length})</span>
                  </button>
                </div>

                <div className="relative flex-1 max-w-md">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Tìm tên học sinh, SBD, bài tập hoặc kỹ năng..."
                    value={aiModalSearch}
                    onChange={(e) => {
                      setAiModalSearch(e.target.value);
                      setAiModalPage(1);
                    }}
                    className="w-full pl-8.5 pr-8 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-800 placeholder-stone-400 focus:outline-none focus:bg-white focus:border-red-400"
                  />
                  {aiModalSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setAiModalSearch('');
                        setAiModalPage(1);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {(() => {
              const pageSize = 8;
              const totalItems =
                aiModalViewMode === 'BY_STUDENT'
                  ? groupedAiByStudent.length
                  : filteredAiEscalatedCases.length;
              const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
              const safeP = Math.min(aiModalPage, totalPages);

              return (
                <>
                  <div className="flex-1 overflow-y-auto p-4 sm:px-6 bg-stone-50/40">
                    {totalItems === 0 ? (
                      <div className="py-12 text-center text-sm text-stone-500 font-medium bg-white rounded-2xl border border-stone-200">
                        Không có ca cần can thiệp nào khớp với từ khóa tìm kiếm.
                      </div>
                    ) : aiModalViewMode === 'BY_STUDENT' ? (
                      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[820px] text-left border-collapse">
                            <thead>
                              <tr className="bg-stone-100/80 border-b border-stone-200 text-[11px] font-black uppercase text-stone-500 tracking-wider">
                                <th className="py-2.5 px-4 whitespace-nowrap min-w-[180px]">Học sinh</th>
                                <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[140px]">Bậc AI cao nhất</th>
                                <th className="py-2.5 px-3 whitespace-nowrap min-w-[240px]">Các bài tập & kỹ năng đang bế tắc</th>
                                <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[110px]">Rủi ro cao nhất</th>
                                <th className="py-2.5 px-4 text-right whitespace-nowrap min-w-[120px]">Thao tác</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-150 text-xs">
                              {groupedAiByStudent
                                .slice((safeP - 1) * pageSize, safeP * pageSize)
                                .map((stu) => (
                                  <tr key={stu.studentId} className="hover:bg-red-50/20 transition-colors">
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <div className="font-black text-stone-900 whitespace-nowrap">{stu.studentName}</div>
                                      <div className="flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                                        {stu.sbd && (
                                          <span className="text-[10px] font-mono px-1.5 py-0.2 bg-stone-100 text-stone-600 rounded border border-stone-200 font-bold shrink-0">
                                            {stu.sbd}
                                          </span>
                                        )}
                                        <span className="text-[10px] font-bold text-red-600 shrink-0">
                                          {stu.cases.length} bài cần hỗ trợ
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-3 px-3 text-center whitespace-nowrap">
                                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-black text-[11px] whitespace-nowrap">
                                        Chiến lược L{stu.maxStrategyLevel}
                                      </span>
                                      <div className="text-[10px] text-red-600 font-bold mt-1 whitespace-nowrap">
                                        Sai liên tiếp: {stu.maxConsecutiveFailures} lần
                                      </div>
                                    </td>
                                    <td className="py-3 px-3">
                                      <div className="flex flex-wrap gap-1.5 max-w-lg">
                                        {stu.cases.map((c) => (
                                          <span
                                            key={c.problemId}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 border border-stone-200 text-[11px] font-bold text-stone-800 whitespace-nowrap"
                                            title={`${c.skillTag} — ${c.reason}`}
                                          >
                                            <span className="truncate max-w-[180px]">{c.problemTitle}</span>
                                            <span className="px-1.5 py-0.2 rounded bg-red-100 text-red-700 font-mono font-black text-[10px] shrink-0">
                                              ×{c.consecutiveFailures} ({c.lastVerdict})
                                            </span>
                                          </span>
                                        ))}
                                      </div>
                                    </td>
                                    <td className="py-3 px-3 text-center whitespace-nowrap">
                                      <span className="font-mono font-black text-xs text-red-600 block">
                                        {Math.round(stu.maxRisk)}%
                                      </span>
                                      <div className="w-16 h-1.5 bg-stone-200 rounded-full mx-auto mt-1 overflow-hidden">
                                        <div
                                          className="h-full rounded-full bg-red-600"
                                          style={{ width: `${Math.min(100, stu.maxRisk)}%` }}
                                        />
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 text-right whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setShowAiEscalatedModal(false);
                                          setSelectedStudentForModal({
                                            id: stu.studentId,
                                            name: stu.studentName,
                                            sbd: stu.sbd,
                                            initialTab: 'alerts',
                                          });
                                        }}
                                        className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                                      >
                                        <span>Mở hồ sơ</span>
                                        <ChevronRight className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[780px] text-left border-collapse">
                            <thead>
                              <tr className="bg-stone-100/80 border-b border-stone-200 text-[11px] font-black uppercase text-stone-500 tracking-wider">
                                <th className="py-2.5 px-4 whitespace-nowrap min-w-[160px]">Học sinh</th>
                                <th className="py-2.5 px-3 whitespace-nowrap min-w-[200px]">Bài tập & Kỹ năng</th>
                                <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[90px]">Bậc AI</th>
                                <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[120px]">Chuỗi sai</th>
                                <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[90px]">Rủi ro (R)</th>
                                <th className="py-2.5 px-4 text-right whitespace-nowrap min-w-[110px]">Thao tác</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-150 text-xs">
                              {filteredAiEscalatedCases
                                .slice((safeP - 1) * pageSize, safeP * pageSize)
                                .map((c) => (
                                  <tr
                                    key={`${c.studentId}-${c.problemId}`}
                                    className="hover:bg-stone-50 transition-colors"
                                  >
                                    <td className="py-2.5 px-4 whitespace-nowrap">
                                      <div className="font-black text-stone-900 whitespace-nowrap">{c.studentName}</div>
                                      {c.sbd && (
                                        <span className="text-[10px] font-mono text-stone-500 whitespace-nowrap">
                                          SBD: {c.sbd}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="font-bold text-stone-900 whitespace-nowrap">{c.problemTitle}</div>
                                      <div className="text-[11px] text-indigo-700 font-semibold whitespace-nowrap">
                                        {c.skillTag}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-black text-[11px] whitespace-nowrap">
                                        L{c.strategyLevel}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                      <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-mono font-black text-[11px] whitespace-nowrap">
                                        {c.consecutiveFailures} lần ({c.lastVerdict})
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-center font-mono font-black text-red-600 whitespace-nowrap">
                                      {Math.round(c.riskScore)}%
                                    </td>
                                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setShowAiEscalatedModal(false);
                                          setSelectedStudentForModal({
                                            id: c.studentId,
                                            name: c.studentName,
                                            sbd: c.sbd,
                                            initialTab: 'alerts',
                                          });
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-black cursor-pointer whitespace-nowrap shrink-0"
                                      >
                                        Hồ sơ
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="px-6 py-3 border-t border-stone-200 bg-stone-50 flex items-center justify-between text-xs font-bold text-stone-600">
                    <span>
                      Trang <strong>{safeP}</strong> / <strong>{totalPages}</strong> (Tổng{' '}
                      <strong>{groupedAiByStudent.length}</strong> học sinh ·{' '}
                      <strong>{filteredAiEscalatedCases.length}</strong> ca)
                    </span>
                    <div className="flex items-center gap-2">
                      {totalPages > 1 && (
                        <div className="flex items-center gap-1 mr-2">
                          <button
                            type="button"
                            disabled={safeP <= 1}
                            onClick={() => setAiModalPage((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 disabled:opacity-40 cursor-pointer"
                          >
                            Trước
                          </button>
                          <button
                            type="button"
                            disabled={safeP >= totalPages}
                            onClick={() => setAiModalPage((p) => Math.min(totalPages, p + 1))}
                            className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 disabled:opacity-40 cursor-pointer"
                          >
                            Tiếp
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowAiEscalatedModal(false)}
                        className="px-4 py-1.5 bg-stone-900 text-white rounded-xl font-bold cursor-pointer"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {selectedStudentForModal && (
        <StudentProfileModal
          groupId={groupId}
          studentId={selectedStudentForModal.id}
          studentName={selectedStudentForModal.name}
          sbd={selectedStudentForModal.sbd}
          initialTab={selectedStudentForModal.initialTab || 'overview'}
          onClose={() => {
            setSelectedStudentForModal(null);
            fetchStudents();
            fetchAlerts();
          }}
        />
      )}
    </div>
  );
};
