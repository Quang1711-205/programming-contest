import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Search,
  AlertTriangle,
  User,
  EyeOff,
  Target,
  RotateCcw,
  Users,
  ListFilter,
  ChevronLeft,
  ChevronRight,
  CheckCheck,
} from 'lucide-react';
import type { AlertItem } from './charts/RiskAlertsChart';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  alerts: AlertItem[];
  onOpenStudentProfile: (student: { id: string; name: string; sbd?: string }) => void;
  onDismissAlert: (alertId: string) => void;
}

interface GroupedStudentAlert {
  studentId: string;
  studentName: string;
  sbd?: string;
  maxRisk: number;
  avgMastery: number;
  alertIds: string[];
  alertCount: number;
  skills: Array<{
    skillName: string;
    maxRisk: number;
    minMastery: number;
    count: number;
  }>;
}

export const AlertsDetailModal: React.FC<Props> = ({
  isOpen,
  onClose,
  alerts,
  onOpenStudentProfile,
  onDismissAlert,
}) => {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'WARNING'>('ALL');
  const [viewMode, setViewMode] = useState<'BY_STUDENT' | 'ALL_LOGS'>('BY_STUDENT');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  useEffect(() => {
    setPage(1);
  }, [search, tierFilter, viewMode]);

  const getSkillName = (alert: AlertItem) => {
    if (alert.skillTag) return alert.skillTag;
    const match = alert.message?.match(/kỹ năng\s+(.*?)(?:\s+có\s+rủi\s+ro|\.|$)/i);
    if (match && match[1]) {
      return match[1].trim();
    }
    return 'Củng cố kiến thức tổng hợp';
  };

  const sortedAlerts = useMemo(() => {
    return [...alerts].sort((a, b) => b.riskScore - a.riskScore);
  }, [alerts]);

  const criticalAlerts = useMemo(() => sortedAlerts.filter((a) => a.riskScore >= 80), [sortedAlerts]);
  const highAlerts = useMemo(() => sortedAlerts.filter((a) => a.riskScore >= 70 && a.riskScore < 80), [sortedAlerts]);
  const warningAlerts = useMemo(() => sortedAlerts.filter((a) => a.riskScore < 70), [sortedAlerts]);

  const tierStudentCounts = useMemo(() => {
    const critStudents = new Set<string>();
    const highStudents = new Set<string>();
    const warnStudents = new Set<string>();
    const allStudents = new Set<string>();

    sortedAlerts.forEach((a) => {
      const sid = a.studentId || a.student?.name || a.id;
      allStudents.add(sid);
      if (a.riskScore >= 80) critStudents.add(sid);
      else if (a.riskScore >= 70) highStudents.add(sid);
      else warnStudents.add(sid);
    });

    return {
      totalStudents: allStudents.size,
      criticalStudents: critStudents.size,
      highStudents: highStudents.size,
      warningStudents: warnStudents.size,
    };
  }, [sortedAlerts]);

  const filteredAlerts = useMemo(() => {
    let result = sortedAlerts.filter((a) => {
      const name = a.student?.name || '';
      const sbd = a.student?.sbd || '';
      const skill = getSkillName(a);
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        name.toLowerCase().includes(q) ||
        sbd.toLowerCase().includes(q) ||
        skill.toLowerCase().includes(q)
      );
    });

    if (tierFilter === 'CRITICAL') {
      result = result.filter((a) => a.riskScore >= 80);
    } else if (tierFilter === 'HIGH') {
      result = result.filter((a) => a.riskScore >= 70 && a.riskScore < 80);
    } else if (tierFilter === 'WARNING') {
      result = result.filter((a) => a.riskScore < 70);
    }

    return result;
  }, [sortedAlerts, search, tierFilter]);

  const groupedByStudent = useMemo<GroupedStudentAlert[]>(() => {
    const map = new Map<
      string,
      {
        studentId: string;
        studentName: string;
        sbd?: string;
        maxRisk: number;
        masterySum: number;
        alertIds: string[];
        skillMap: Map<string, { skillName: string; maxRisk: number; minMastery: number; count: number }>;
      }
    >();

    filteredAlerts.forEach((a) => {
      const sid = a.studentId || a.student?.name || a.id;
      const skillName = getSkillName(a);
      let entry = map.get(sid);
      if (!entry) {
        entry = {
          studentId: sid,
          studentName: a.student?.name || 'Học sinh',
          sbd: a.student?.sbd,
          maxRisk: a.riskScore,
          masterySum: 0,
          alertIds: [],
          skillMap: new Map(),
        };
        map.set(sid, entry);
      }
      entry.maxRisk = Math.max(entry.maxRisk, a.riskScore);
      entry.masterySum += a.masteryScore;
      entry.alertIds.push(a.id);

      let sk = entry.skillMap.get(skillName);
      if (!sk) {
        sk = {
          skillName,
          maxRisk: a.riskScore,
          minMastery: a.masteryScore,
          count: 0,
        };
        entry.skillMap.set(skillName, sk);
      }
      sk.maxRisk = Math.max(sk.maxRisk, a.riskScore);
      sk.minMastery = Math.min(sk.minMastery, a.masteryScore);
      sk.count += 1;
    });

    return Array.from(map.values())
      .map((item) => ({
        studentId: item.studentId,
        studentName: item.studentName,
        sbd: item.sbd,
        maxRisk: Math.round(item.maxRisk),
        avgMastery: item.alertIds.length > 0 ? Math.round(item.masterySum / item.alertIds.length) : 0,
        alertIds: item.alertIds,
        alertCount: item.alertIds.length,
        skills: Array.from(item.skillMap.values()).sort((a, b) => b.maxRisk - a.maxRisk),
      }))
      .sort((a, b) => b.maxRisk - a.maxRisk || b.alertCount - a.alertCount);
  }, [filteredAlerts]);

  const totalItems = viewMode === 'BY_STUDENT' ? groupedByStudent.length : filteredAlerts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedStudents = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return groupedByStudent.slice(start, start + pageSize);
  }, [groupedByStudent, safePage]);

  const paginatedLogs = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAlerts.slice(start, start + pageSize);
  }, [filteredAlerts, safePage]);

  if (!isOpen) return null;

  const handleCardTierClick = (targetTier: 'CRITICAL' | 'HIGH' | 'WARNING') => {
    setTierFilter((prev) => (prev === targetTier ? 'ALL' : targetTier));
  };

  const handleDismissStudentAlerts = (alertIds: string[]) => {
    alertIds.forEach((id) => onDismissAlert(id));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-stone-900/65 backdrop-blur-xs animate-fade-in font-sans"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl border border-stone-200/90 w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 sm:px-6 border-b border-rose-150 flex items-center justify-between gap-4 bg-gradient-to-r from-rose-50/90 via-amber-50/40 to-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0 shadow-2xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black text-rose-950 uppercase tracking-wide">
                  Trung tâm Quản lý Cảnh báo Nguy cơ Học tập
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                  {tierStudentCounts.totalStudents} học sinh · {alerts.length} bản ghi cảnh báo
                </span>
              </div>
              <p className="text-xs text-stone-600 font-medium mt-0.5">
                Tự động gom nhóm cảnh báo theo từng học sinh để giảng viên xử lý nhanh mà không bị ngập thông báo trùng lặp.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all cursor-pointer border-none"
            title="Đóng cửa sổ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-4 py-3 sm:px-6 bg-stone-50/70 border-b border-stone-200/80">
          <button
            type="button"
            onClick={() => handleCardTierClick('CRITICAL')}
            className={`px-3.5 py-2.5 rounded-2xl text-left transition-all cursor-pointer border flex items-center justify-between ${
              tierFilter === 'CRITICAL'
                ? 'bg-red-50 border-red-400 ring-2 ring-red-400/40'
                : 'bg-white hover:bg-red-50/40 border-stone-200 hover:border-red-200'
            }`}
          >
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-600 inline-block" />
                <span className="text-[10px] font-black uppercase text-red-800 tracking-wider">
                  Cấp 1 • Khẩn cấp (R ≥ 80%)
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-lg font-black text-red-950">{tierStudentCounts.criticalStudents}</span>
                <span className="text-xs font-bold text-red-700">học sinh</span>
                <span className="text-[11px] font-medium text-stone-500">({criticalAlerts.length} cảnh báo)</span>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-lg text-[11px] font-black bg-red-100 text-red-700 border border-red-200">
              Ưu tiên 1-1
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleCardTierClick('HIGH')}
            className={`px-3.5 py-2.5 rounded-2xl text-left transition-all cursor-pointer border flex items-center justify-between ${
              tierFilter === 'HIGH'
                ? 'bg-orange-50 border-orange-400 ring-2 ring-orange-400/40'
                : 'bg-white hover:bg-orange-50/40 border-stone-200 hover:border-orange-200'
            }`}
          >
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-orange-500 inline-block" />
                <span className="text-[10px] font-black uppercase text-orange-800 tracking-wider">
                  Cấp 2 • Nguy cơ cao (70–79%)
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-lg font-black text-orange-950">{tierStudentCounts.highStudents}</span>
                <span className="text-xs font-bold text-orange-700">học sinh</span>
                <span className="text-[11px] font-medium text-stone-500">({highAlerts.length} cảnh báo)</span>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-lg text-[11px] font-black bg-orange-100 text-orange-700 border border-orange-200">
              Củng cố bài
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleCardTierClick('WARNING')}
            className={`px-3.5 py-2.5 rounded-2xl text-left transition-all cursor-pointer border flex items-center justify-between ${
              tierFilter === 'WARNING'
                ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-400/40'
                : 'bg-white hover:bg-amber-50/40 border-stone-200 hover:border-amber-200'
            }`}
          >
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider">
                  Cấp 3 • Theo dõi (50–69%)
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-lg font-black text-amber-950">{tierStudentCounts.warningStudents}</span>
                <span className="text-xs font-bold text-amber-700">học sinh</span>
                <span className="text-[11px] font-medium text-stone-500">({warningAlerts.length} cảnh báo)</span>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-lg text-[11px] font-black bg-amber-100 text-amber-700 border border-amber-200">
              Quan sát
            </span>
          </button>
        </div>

        <div className="px-4 py-3 sm:px-6 bg-white border-b border-stone-200 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="inline-flex rounded-xl bg-stone-100 p-1 border border-stone-200 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('BY_STUDENT')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                  viewMode === 'BY_STUDENT'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-rose-600" />
                <span>Gom theo Học sinh ({groupedByStudent.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ALL_LOGS')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                  viewMode === 'ALL_LOGS'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <ListFilter className="w-3.5 h-3.5 text-indigo-600" />
                <span>Bảng chi tiết ({filteredAlerts.length})</span>
              </button>
            </div>

            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm tên học sinh, SBD hoặc kỹ năng..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8.5 pr-7 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-800 placeholder-stone-400 focus:outline-none focus:bg-white focus:border-rose-400"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setTierFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer border ${
                tierFilter === 'ALL'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white hover:bg-stone-100 text-stone-600 border-stone-200'
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => setTierFilter('CRITICAL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer border ${
                tierFilter === 'CRITICAL'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-white hover:bg-red-50 text-red-700 border-red-200'
              }`}
            >
              Khẩn cấp
            </button>
            <button
              type="button"
              onClick={() => setTierFilter('HIGH')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer border ${
                tierFilter === 'HIGH'
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white hover:bg-orange-50 text-orange-700 border-orange-200'
              }`}
            >
              Nguy cơ cao
            </button>
            <button
              type="button"
              onClick={() => setTierFilter('WARNING')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer border ${
                tierFilter === 'WARNING'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white hover:bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              Theo dõi
            </button>

            {(tierFilter !== 'ALL' || search) && (
              <button
                type="button"
                onClick={() => {
                  setTierFilter('ALL');
                  setSearch('');
                }}
                className="px-2 py-1 text-stone-500 hover:text-stone-800 text-xs font-bold cursor-pointer flex items-center gap-1 rounded-lg hover:bg-stone-100"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Đặt lại</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:px-6 bg-stone-50/40">
          {totalItems === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-2.5 bg-white rounded-2xl border border-stone-200/80 p-8">
              <Search className="w-7 h-7 text-stone-400" />
              <h4 className="text-sm font-black text-stone-800">Không có cảnh báo nào khớp bộ lọc</h4>
              <button
                type="button"
                onClick={() => {
                  setTierFilter('ALL');
                  setSearch('');
                }}
                className="px-3.5 py-1.5 bg-stone-900 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Xem tất cả ({alerts.length})
              </button>
            </div>
          ) : viewMode === 'BY_STUDENT' ? (
            <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left border-collapse">
                  <thead>
                    <tr className="bg-stone-100/80 border-b border-stone-200 text-[11px] font-black uppercase text-stone-500 tracking-wider">
                      <th className="py-2.5 px-4 whitespace-nowrap min-w-[200px]">Học sinh</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[130px]">Mức ưu tiên</th>
                      <th className="py-2.5 px-3 whitespace-nowrap min-w-[240px]">Kỹ năng phát sinh cảnh báo</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[110px]">Rủi ro cao nhất</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[110px]">Thành thạo TB</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap min-w-[190px]">Thao tác quản lý</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-150 text-xs">
                    {paginatedStudents.map((stu) => {
                      const isCrit = stu.maxRisk >= 80;
                      const isHigh = stu.maxRisk >= 70 && stu.maxRisk < 80;
                      return (
                        <tr key={stu.studentId} className="hover:bg-rose-50/30 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 border ${
                                  isCrit
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : isHigh
                                      ? 'bg-orange-50 text-orange-700 border-orange-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {stu.studentName.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="font-black text-stone-900 text-xs whitespace-nowrap">
                                  {stu.studentName}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                                  {stu.sbd && (
                                    <span className="text-[10px] font-mono px-1.5 py-0.2 bg-stone-100 text-stone-600 rounded border border-stone-200 font-bold shrink-0">
                                      {stu.sbd}
                                    </span>
                                  )}
                                  <span className="text-[10px] text-stone-500 font-semibold shrink-0">
                                    {stu.alertCount} bản ghi
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black border whitespace-nowrap ${
                                isCrit
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : isHigh
                                    ? 'bg-orange-50 text-orange-700 border-orange-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  isCrit ? 'bg-red-600' : isHigh ? 'bg-orange-500' : 'bg-amber-500'
                                }`}
                              />
                              <span className="whitespace-nowrap">
                                {isCrit ? 'Khẩn cấp 1-1' : isHigh ? 'Nguy cơ cao' : 'Cần theo dõi'}
                              </span>
                            </span>
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1.5 max-w-md">
                              {stu.skills.map((sk) => (
                                <span
                                  key={sk.skillName}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-stone-100 border border-stone-200 text-[11px] font-bold text-stone-800 whitespace-nowrap"
                                >
                                  <Target className="w-3 h-3 text-rose-500 shrink-0" />
                                  <span className="truncate max-w-[190px]" title={sk.skillName}>{sk.skillName}</span>
                                  <span
                                    className={`font-mono font-black text-[10px] px-1 rounded shrink-0 ${
                                      sk.maxRisk >= 70
                                        ? 'bg-red-100 text-red-700'
                                        : 'bg-amber-100 text-amber-700'
                                    }`}
                                  >
                                    R:{Math.round(sk.maxRisk)}%
                                  </span>
                                  {sk.count > 1 && (
                                    <span className="text-[10px] text-stone-500 font-semibold shrink-0">
                                      (×{sk.count})
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span
                              className={`font-mono font-black text-xs block ${
                                isCrit ? 'text-red-600' : isHigh ? 'text-orange-600' : 'text-amber-600'
                              }`}
                            >
                              {stu.maxRisk}%
                            </span>
                            <div className="w-16 h-1.5 bg-stone-200 rounded-full mx-auto mt-1 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  isCrit ? 'bg-red-600' : isHigh ? 'bg-orange-500' : 'bg-amber-500'
                                }`}
                                style={{ width: `${Math.min(100, stu.maxRisk)}%` }}
                              />
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span className="font-mono font-black text-xs text-blue-600 block">
                              {stu.avgMastery}%
                            </span>
                            <div className="w-16 h-1.5 bg-stone-200 rounded-full mx-auto mt-1 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{ width: `${Math.min(100, stu.avgMastery)}%` }}
                              />
                            </div>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenStudentProfile({
                                    id: stu.studentId,
                                    name: stu.studentName,
                                    sbd: stu.sbd,
                                  })
                                }
                                className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-black cursor-pointer inline-flex items-center gap-1 shadow-2xs transition-all whitespace-nowrap shrink-0"
                              >
                                <User className="w-3 h-3 shrink-0" />
                                <span>Hồ sơ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDismissStudentAlerts(stu.alertIds)}
                                className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-[11px] font-bold cursor-pointer border border-stone-200 inline-flex items-center gap-1 transition-all whitespace-nowrap shrink-0"
                                title={`Đánh dấu đã xử lý tất cả ${stu.alertCount} cảnh báo của học sinh này`}
                              >
                                <CheckCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Đã xử lý ({stu.alertCount})</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left border-collapse">
                  <thead>
                    <tr className="bg-stone-100/80 border-b border-stone-200 text-[11px] font-black uppercase text-stone-500 tracking-wider">
                      <th className="py-2.5 px-4 whitespace-nowrap min-w-[170px]">Học sinh</th>
                      <th className="py-2.5 px-3 whitespace-nowrap min-w-[190px]">Kỹ năng cảnh báo</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[110px]">Cấp độ</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[90px]">Rủi ro (R)</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[100px]">Thành thạo (M)</th>
                      <th className="py-2.5 px-3 whitespace-nowrap min-w-[210px]">Khuyến nghị hành động</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap min-w-[130px]">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-150 text-xs">
                    {paginatedLogs.map((alert) => {
                      const isCrit = alert.riskScore >= 80;
                      const isHigh = alert.riskScore >= 70 && alert.riskScore < 80;
                      const skillName = getSkillName(alert);
                      return (
                        <tr key={alert.id} className="hover:bg-stone-50 transition-colors">
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="font-black text-stone-900 whitespace-nowrap">{alert.student?.name || 'Học sinh'}</div>
                            {alert.student?.sbd && (
                              <span className="text-[10px] font-mono text-stone-500">SBD: {alert.student.sbd}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-stone-800 whitespace-nowrap">{skillName}</td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${
                                isCrit
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : isHigh
                                    ? 'bg-orange-50 text-orange-700 border-orange-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {isCrit ? 'Khẩn cấp' : isHigh ? 'Nguy cơ cao' : 'Theo dõi'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-black text-red-600 whitespace-nowrap">
                            {Math.round(alert.riskScore)}%
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-black text-blue-600 whitespace-nowrap">
                            {Math.round(alert.masteryScore)}%
                          </td>
                          <td className="py-2.5 px-3 text-stone-600 font-medium">
                            {isCrit
                              ? 'Phụ đạo 1-1 rà soát gốc kiến thức'
                              : isHigh
                                ? 'Giao bài tập củng cố mức cơ bản'
                                : 'Theo dõi tiến độ 3–5 ngày tới'}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenStudentProfile({
                                    id: alert.studentId,
                                    name: alert.student?.name || 'Học sinh',
                                    sbd: alert.student?.sbd,
                                  })
                                }
                                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Hồ sơ
                              </button>
                              <button
                                type="button"
                                onClick={() => onDismissAlert(alert.id)}
                                className="px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                                title="Ẩn bản ghi này"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 sm:px-6 border-t border-stone-200 bg-stone-50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-bold text-stone-600">
          <div>
            {viewMode === 'BY_STUDENT' ? (
              <span>
                Hiển thị <strong>{paginatedStudents.length}</strong> / <strong>{groupedByStudent.length}</strong> học sinh có cảnh báo (Tổng <strong>{filteredAlerts.length}</strong> bản ghi)
              </span>
            ) : (
              <span>
                Hiển thị trang <strong>{safePage}</strong> / <strong>{totalPages}</strong> (Tổng <strong>{filteredAlerts.length}</strong> bản ghi cảnh báo)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {totalPages > 1 && (
              <div className="flex items-center gap-1 mr-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg bg-white border border-stone-200 disabled:opacity-40 cursor-pointer hover:bg-stone-100"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 text-xs font-black text-stone-800">
                  Trang {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg bg-white border border-stone-200 disabled:opacity-40 cursor-pointer hover:bg-stone-100"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl font-bold cursor-pointer transition-all shadow-xs"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
