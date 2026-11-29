import React, { useState, useEffect } from 'react';
import { 
  Users, BarChart2, Calendar, Clock, Award, Code, CheckCircle2,
  Trophy, AlertCircle, ArrowLeft, Download,
  Search, School, Sparkles, BookOpen
} from 'lucide-react';
import { dashboardAnalyticsService } from '../../services/dashboardAnalyticsService';
import LineChart from './LineChart';

interface ContestAnalyticsViewProps {
  contestId: string;
  onBack?: () => void;
  contestsList?: Array<{ id: string; title: string }>;
  onSelectContest?: (id: string) => void;
  embedded?: boolean;
}

export const ContestAnalyticsView: React.FC<ContestAnalyticsViewProps> = ({
  contestId,
  onBack,
  contestsList,
  onSelectContest,
  embedded = false,
}) => {
  const [summary, setSummary] = useState<any>(null);
  const [charts, setCharts] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [schoolSearch, setSchoolSearch] = useState<string>('');
  const [hoveredVerdict, setHoveredVerdict] = useState<{
    problem: string;
    label: string;
    percent: number;
    count: number;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!contestId) return;

    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [sumRes, chartRes] = await Promise.all([
          dashboardAnalyticsService.getContestSummary(contestId),
          dashboardAnalyticsService.getContestCharts(contestId),
        ]);
        setSummary(sumRes);
        setCharts(chartRes);
      } catch (error) {
        console.error('Lỗi khi tải phân tích cuộc thi:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [contestId]);

  const handleExportCSV = () => {
    if (!summary || !charts) return;

    let csvContent = 'data:text/csv;charset=utf-8,\uFEFF';
    
    csvContent += `Phân tích cuộc thi:;${summary.contest?.title || 'Không tên'}\n`;
    csvContent += `Trạng thái:;${summary.contest?.status || 'N/A'}\n`;
    csvContent += `Tổng số bài thi:;${summary.kpis?.problems?.value || 0}\n`;
    csvContent += `Tổng số thí sinh:;${summary.kpis?.participants?.value || 0}\n\n`;

    csvContent += 'BÀI THI;TỈ LỆ AC;ĐỘ KHÓ;SỐ LƯỢT GIẢI THÀNH CÔNG\n';
    charts.problemDifficultyRanking?.forEach((p: any) => {
      csvContent += `${p.problem};${p.acRate}%;${p.acRate < 10 ? 'Cực khó' : p.acRate < 40 ? 'Khó' : p.acRate < 80 ? 'Trung bình' : 'Dễ'};${p.solvedUsers || 0}\n`;
    });
    
    csvContent += '\nTRƯỜNG HỌC;SỐ BÀI GIẢI;PENALTY TỔNG\n';
    charts.schoolLeaderboard?.forEach((s: any) => {
      csvContent += `${s.school};${s.solved};${s.penalty}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Contest_Analytics_${contestId}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        {!embedded && (
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-stone-200 pb-4">
            <div className="space-y-2">
              <div className="h-6 w-48 admin-skeleton-line" />
              <div className="h-4 w-64 admin-skeleton-line" />
            </div>
            <div className="h-10 w-44 admin-skeleton-line rounded-xl" />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="light-glass-card p-5 relative overflow-hidden bg-white/70 shadow-sm flex flex-col justify-between min-h-[110px]">
              <div className="flex justify-between items-start">
                <div className="space-y-2">
                  <div className="h-3 w-20 admin-skeleton-line" />
                  <div className="h-7 w-24 admin-skeleton-line" />
                </div>
                <div className="w-9 h-9 rounded-lg bg-stone-100 flex items-center justify-center opacity-50" />
              </div>
              <div className="h-3 w-32 admin-skeleton-line mt-2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const kpis = summary?.kpis || {};
  const contestInfo = summary?.contest || {};
  const insights = charts?.contestInsights || [];
  const schoolLeaderboard = charts?.schoolLeaderboard || [];
  const schoolParticipation = charts?.schoolParticipation || [];
  const solvedDistribution = charts?.solvedDistribution || [];
  const penaltyDistribution = charts?.penaltyDistribution || {
    bins: [],
    stats: { average: 0, median: 0, lowest: 0 }
  };
  const verdictDistributionByProblem = charts?.verdictDistributionByProblem || [];

  const formatNumber = (num: number | string) => {
    if (typeof num === 'string') return num;
    return num.toLocaleString();
  };

  const renderKpiCard = (
    title: string,
    value: number | string,
    change: string,
    isUp: boolean,
    icon: React.ReactNode,
    iconBgColor: string,
    iconColor: string,
    helperText: string
  ) => {
    return (
      <div className="light-glass-card p-4 relative overflow-hidden bg-white/70 shadow-sm flex flex-col justify-between min-h-[105px] hover:shadow-md transition-shadow">
        <div className="flex justify-between items-start">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">{title}</span>
            <span className="text-xl font-black text-stone-900 leading-none">{formatNumber(value)}</span>
          </div>
          <div className={`w-8 h-8 rounded-lg ${iconBgColor} flex items-center justify-center ${iconColor}`}>
            {icon}
          </div>
        </div>
        <div className="flex items-center gap-1 mt-2 text-[10px] font-semibold text-stone-500">
          <span className={isUp ? 'text-emerald-600' : 'text-stone-400'}>{change}</span>
          <span className="text-stone-400">|</span>
          <span className="truncate">{helperText}</span>
        </div>
      </div>
    );
  };

  const filteredParticipation = schoolParticipation.filter((sp: any) => 
    sp.school.toLowerCase().includes(schoolSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-stone-100 pb-4 select-none">
          <div className="flex items-center gap-3">
            {onBack && (
              <button 
                onClick={onBack}
                className="p-2 rounded-xl bg-white border border-stone-200 text-stone-600 hover:bg-stone-50 transition-all shadow-sm"
                title="Quay lại danh sách"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h1 className="text-2xl font-black text-stone-900 tracking-tight flex items-center gap-2">
                Phân tích kỳ thi <span className="text-orange-500">Analytics</span>
              </h1>
              <p className="text-xs text-stone-500 font-semibold mt-0.5">
                Chi tiết dữ liệu tổng hợp về cuộc thi theo thời gian thực
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            {contestsList && onSelectContest && (
              <select
                value={contestId}
                onChange={(e) => onSelectContest(e.target.value)}
                className="px-3.5 py-2 text-xs font-bold bg-white border border-stone-200 rounded-xl shadow-sm text-stone-700 outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-300 transition-all w-full md:w-60"
              >
                {contestsList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={handleExportCSV}
              className="flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 rounded-xl transition-all shadow-sm shadow-orange-100 w-full md:w-auto cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Xuất báo cáo</span>
            </button>
          </div>
        </div>
      )}

      <div className={embedded ? "w-full" : "grid grid-cols-1 xl:grid-cols-4 gap-6"}>
        {!embedded && (
          <div className="xl:col-span-1 light-glass-card p-5 bg-white/70 shadow-sm border border-stone-200/50 rounded-2xl flex flex-col justify-between min-h-[220px]">
            <div>
              <div className="flex justify-between items-start border-b border-stone-100 pb-2">
                <span className="text-[10px] font-bold text-orange-500 uppercase tracking-wider">Thông tin cuộc thi</span>
                <span className="px-2 py-0.5 rounded-full text-[8.5px] font-extrabold bg-stone-900 text-white select-none uppercase">
                  {contestInfo.status === 'ACTIVE' ? 'Đang diễn ra' : contestInfo.status === 'COMPLETED' ? 'Đã kết thúc' : 'Chờ bắt đầu'}
                </span>
              </div>
              <h2 className="text-base font-black text-stone-900 mt-3 leading-tight tracking-tight">
                {contestInfo.title || 'Không rõ tiêu đề'}
              </h2>
              <p className="text-[10px] text-stone-400 font-semibold mt-1">ID: {contestInfo.id}</p>
            </div>

            <div className="space-y-2 mt-4 text-xs font-semibold text-stone-600">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span>Bắt đầu: {contestInfo.startTime ? new Date(contestInfo.startTime).toLocaleString('vi-VN') : 'N/A'}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span>Kết thúc: {contestInfo.endTime ? new Date(contestInfo.endTime).toLocaleString('vi-VN') : 'N/A'}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span>Thời lượng: <strong className="text-stone-900 font-bold">{contestInfo.duration || 0} phút</strong> ({((contestInfo.duration || 0) / 60).toFixed(1)} giờ)</span>
              </div>
            </div>
          </div>
        )}

        <div className={embedded ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4" : "xl:col-span-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4"}>
          {renderKpiCard(
            'Thí sinh tham gia',
            kpis.participants?.value || 0,
            kpis.participants?.change || 'Thí sinh',
            kpis.participants?.isUp || true,
            <Users className="w-4 h-4" />,
            'bg-blue-50 border border-blue-150',
            'text-blue-600',
            'Số người tham dự'
          )}
          {renderKpiCard(
            'Số bài thi',
            kpis.problems?.value || 0,
            kpis.problems?.change || 'Bài thi',
            kpis.problems?.isUp || true,
            <BookOpen className="w-4 h-4" />,
            'bg-purple-50 border border-purple-150',
            'text-purple-600',
            'Tổng số problem'
          )}
          {renderKpiCard(
            'Tổng bài nộp',
            kpis.submissions?.value || 0,
            kpis.submissions?.change || 'Lượt nộp',
            kpis.submissions?.isUp || true,
            <Code className="w-4 h-4" />,
            'bg-indigo-50 border border-indigo-150',
            'text-indigo-600',
            'Submissions tổng'
          )}
          {renderKpiCard(
            'Số bài giải được (AC)',
            kpis.accepted?.value || 0,
            kpis.accepted?.change || 'Lần AC',
            kpis.accepted?.isUp || true,
            <CheckCircle2 className="w-4 h-4" />,
            'bg-emerald-50 border border-emerald-150',
            'text-emerald-600',
            'Lời giải đúng'
          )}
          {renderKpiCard(
            'Tỉ lệ AC thực tế',
            `${kpis.acRate?.value || 0}%`,
            kpis.acRate?.change || 'Thành công',
            kpis.acRate?.isUp || true,
            <BarChart2 className="w-4 h-4" />,
            'bg-teal-50 border border-teal-150',
            'text-teal-600',
            'Tỉ lệ AC / Lượt nộp'
          )}
          {renderKpiCard(
            'TB số bài solve',
            `${kpis.avgSolved?.value || 0} bài`,
            kpis.avgSolved?.change || 'Trung bình',
            kpis.avgSolved?.isUp || true,
            <Trophy className="w-4 h-4" />,
            'bg-orange-50 border border-orange-150',
            'text-orange-600',
            'Bình quân mỗi thí sinh'
          )}
          {renderKpiCard(
            'Kỷ lục solve',
            `${kpis.maxSolved?.value || 0} bài`,
            kpis.maxSolved?.change || 'Thí sinh',
            kpis.maxSolved?.isUp || true,
            <Award className="w-4 h-4" />,
            'bg-amber-50 border border-amber-150',
            'text-amber-600',
            'Số bài nhiều nhất'
          )}
          {renderKpiCard(
            'Penalty trung bình',
            `${kpis.avgPenalty?.value || 0} m`,
            kpis.avgPenalty?.change || 'phút',
            kpis.avgPenalty?.isUp || false,
            <Clock className="w-4 h-4" />,
            'bg-stone-50 border border-stone-150',
            'text-stone-600',
            'Thời gian phạt trung bình'
          )}
        </div>
      </div>

      <div className="w-full">
        <LineChart
          title="Nhịp độ nộp bài theo phút (từ khi bắt đầu thi)"
          data={charts?.submissionTrend || []}
          isLoading={isLoading}
          dataSource="real"
          yAxisLabel="Bài nộp"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="xl:col-span-1">
          <SolveDistributionHistogram data={solvedDistribution} />
        </div>

        <div className="xl:col-span-1">
          <PenaltyDistributionHistogram data={penaltyDistribution} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="light-glass-card p-5 bg-white/70 shadow-sm border border-stone-200/60 rounded-2xl flex flex-col min-h-[350px]">
          <div className="flex justify-between items-center border-b border-stone-100 pb-2 select-none">
            <h4 className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Độ khó đề thi</h4>
            <span className="text-[9px] font-extrabold text-stone-400">Problem Difficulty</span>
          </div>

          <div className="flex-1 overflow-x-auto mt-4">
            <table className="w-full text-left text-xs font-semibold text-stone-600">
              <thead>
                <tr className="border-b border-stone-100 text-stone-400 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 pl-2">Problem</th>
                  <th className="py-2.5">Tỉ lệ AC thực tế</th>
                  <th className="py-2.5 text-center">Solved Users</th>
                  <th className="py-2.5 text-center pr-2">Số lượt nộp bình quân</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(charts?.problemDifficultyRanking || []).map((p: any) => {
                  let badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  let label = 'Dễ';
                  if (p.acRate < 15) {
                    badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
                    label = 'Cực khó';
                  } else if (p.acRate < 45) {
                    badgeClass = 'bg-red-50 text-red-700 border-red-200';
                    label = 'Khó';
                  } else if (p.acRate < 75) {
                    badgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                    label = 'Vừa phải';
                  }

                  return (
                    <tr key={p.id} className="hover:bg-stone-50/40 transition-colors">
                      <td className="py-3 pl-2 font-extrabold text-stone-900">{p.problem}</td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${badgeClass}`}>
                            {p.acRate}% ({label})
                          </span>
                        </div>
                      </td>
                      <td className="py-3 text-center font-black text-stone-800">{p.solvedUsers || 0}</td>
                      <td className="py-3 text-center text-stone-500 font-bold pr-2">{p.avgAttempts || 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="light-glass-card p-5 bg-white/70 shadow-sm border border-stone-200/60 rounded-2xl flex flex-col min-h-[350px] relative verdict-card-container">
          <div className="flex justify-between items-center border-b border-stone-100 pb-2 select-none">
            <h4 className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Tỉ lệ lỗi (Verdict Breakdown) theo bài</h4>
            <span className="text-[9px] font-extrabold text-stone-400">Verdict Proportions</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-4 max-h-[360px] pr-1 mt-4 relative verdict-breakdown-list">
            {verdictDistributionByProblem.length === 0 ? (
              <div className="text-center py-12 text-xs text-stone-400 font-bold select-none">Chưa ghi nhận bài nộp nào</div>
            ) : (
              verdictDistributionByProblem.map((p: any) => (
                <div key={p.problem} className="space-y-1">
                  <div className="flex justify-between text-[11px] font-extrabold select-none">
                    <span className="text-stone-850">Problem {p.problem}</span>
                    <span className="text-stone-450 text-[10px]">Tổng lượt nộp: {p.total}</span>
                  </div>
                  <div className="w-full bg-stone-100 h-5 rounded-lg overflow-hidden flex shadow-inner border border-stone-200/40">
                    {p.ac > 0 && (
                      <div
                        className="bg-emerald-500 h-full flex items-center justify-center text-[9.5px] font-black text-white cursor-pointer"
                        style={{ width: `${p.ac}%` }}
                        onMouseMove={(e) => {
                          const container = e.currentTarget.closest('.verdict-card-container');
                          if (container) {
                            const rect = container.getBoundingClientRect();
                            const rawX = e.clientX - rect.left;
                            const clampedX = Math.max(65, Math.min(rect.width - 65, rawX));
                            setHoveredVerdict({
                              problem: p.problem,
                              label: 'Accepted (AC)',
                              percent: p.ac,
                              count: p.acCount,
                              x: clampedX,
                              y: e.clientY - rect.top,
                            });
                          }
                        }}
                        onMouseLeave={() => setHoveredVerdict(null)}
                      >
                        {p.ac >= 5 && `${p.ac}%`}
                      </div>
                    )}
                    {p.wa > 0 && (
                      <div
                        className="bg-rose-500 h-full flex items-center justify-center text-[9.5px] font-black text-white cursor-pointer"
                        style={{ width: `${p.wa}%` }}
                        onMouseMove={(e) => {
                          const container = e.currentTarget.closest('.verdict-card-container');
                          if (container) {
                            const rect = container.getBoundingClientRect();
                            const rawX = e.clientX - rect.left;
                            const clampedX = Math.max(65, Math.min(rect.width - 65, rawX));
                            setHoveredVerdict({
                              problem: p.problem,
                              label: 'Wrong Answer (WA)',
                              percent: p.wa,
                              count: p.waCount,
                              x: clampedX,
                              y: e.clientY - rect.top,
                            });
                          }
                        }}
                        onMouseLeave={() => setHoveredVerdict(null)}
                      >
                        {p.wa >= 5 && `${p.wa}%`}
                      </div>
                    )}
                    {p.tle > 0 && (
                      <div
                        className="bg-amber-500 h-full flex items-center justify-center text-[9.5px] font-black text-white cursor-pointer"
                        style={{ width: `${p.tle}%` }}
                        onMouseMove={(e) => {
                          const container = e.currentTarget.closest('.verdict-card-container');
                          if (container) {
                            const rect = container.getBoundingClientRect();
                            const rawX = e.clientX - rect.left;
                            const clampedX = Math.max(65, Math.min(rect.width - 65, rawX));
                            setHoveredVerdict({
                              problem: p.problem,
                              label: 'Time Limit Exceeded (TLE)',
                              percent: p.tle,
                              count: p.tleCount,
                              x: clampedX,
                              y: e.clientY - rect.top,
                            });
                          }
                        }}
                        onMouseLeave={() => setHoveredVerdict(null)}
                      >
                        {p.tle >= 5 && `${p.tle}%`}
                      </div>
                    )}
                    {p.re > 0 && (
                      <div
                        className="bg-purple-500 h-full flex items-center justify-center text-[9.5px] font-black text-white cursor-pointer"
                        style={{ width: `${p.re}%` }}
                        onMouseMove={(e) => {
                          const container = e.currentTarget.closest('.verdict-card-container');
                          if (container) {
                            const rect = container.getBoundingClientRect();
                            const rawX = e.clientX - rect.left;
                            const clampedX = Math.max(65, Math.min(rect.width - 65, rawX));
                            setHoveredVerdict({
                              problem: p.problem,
                              label: 'Runtime Error (RE)',
                              percent: p.re,
                              count: p.reCount,
                              x: clampedX,
                              y: e.clientY - rect.top,
                            });
                          }
                        }}
                        onMouseLeave={() => setHoveredVerdict(null)}
                      >
                        {p.re >= 5 && `${p.re}%`}
                      </div>
                    )}
                    {p.ce > 0 && (
                      <div
                        className="bg-stone-500 h-full flex items-center justify-center text-[9.5px] font-black text-white cursor-pointer"
                        style={{ width: `${p.ce}%` }}
                        onMouseMove={(e) => {
                          const container = e.currentTarget.closest('.verdict-card-container');
                          if (container) {
                            const rect = container.getBoundingClientRect();
                            const rawX = e.clientX - rect.left;
                            const clampedX = Math.max(65, Math.min(rect.width - 65, rawX));
                            setHoveredVerdict({
                              problem: p.problem,
                              label: 'Compilation Error (CE)',
                              percent: p.ce,
                              count: p.ceCount,
                              x: clampedX,
                              y: e.clientY - rect.top,
                            });
                          }
                        }}
                        onMouseLeave={() => setHoveredVerdict(null)}
                      >
                        {p.ce >= 5 && `${p.ce}%`}
                      </div>
                    )}
                    {p.other > 0 && (
                      <div
                        className="bg-stone-400 h-full flex items-center justify-center text-[9.5px] font-black text-white cursor-pointer"
                        style={{ width: `${p.other}%` }}
                        onMouseMove={(e) => {
                          const container = e.currentTarget.closest('.verdict-card-container');
                          if (container) {
                            const rect = container.getBoundingClientRect();
                            const rawX = e.clientX - rect.left;
                            const clampedX = Math.max(65, Math.min(rect.width - 65, rawX));
                            setHoveredVerdict({
                              problem: p.problem,
                              label: 'Mất kết nối/Khác',
                              percent: p.other,
                              count: p.otherCount,
                              x: clampedX,
                              y: e.clientY - rect.top,
                            });
                          }
                        }}
                        onMouseLeave={() => setHoveredVerdict(null)}
                      >
                        {p.other >= 5 && `${p.other}%`}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {verdictDistributionByProblem.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-3 border-t border-stone-100 text-[9px] font-bold text-stone-400 uppercase select-none">
                <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-emerald-500" /> AC</div>
                <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-rose-500" /> WA</div>
                <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-amber-500" /> TLE</div>
                <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-purple-500" /> RE</div>
                <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-stone-500" /> CE</div>
              </div>
            )}
          </div>

          {hoveredVerdict && (
            <div
              className="absolute bg-stone-900 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg shadow-lg pointer-events-none z-30 transition-transform -translate-x-1/2 -translate-y-full border border-stone-850 flex flex-col gap-0.5 whitespace-nowrap animate-in fade-in duration-100"
              style={{
                top: `${hoveredVerdict.y - 12}px`,
                left: `${hoveredVerdict.x}px`,
              }}
            >
              <span className="text-[9px] text-stone-400 font-semibold uppercase tracking-wider">{hoveredVerdict.label}</span>
              <span className="text-white">
                {hoveredVerdict.percent}% ({hoveredVerdict.count} bài)
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="light-glass-card p-5 bg-white/70 shadow-sm border border-stone-200/60 rounded-2xl flex flex-col min-h-[350px]">
          <div className="flex justify-between items-center border-b border-stone-100 pb-2 select-none">
            <h4 className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Bảng xếp hạng trường học</h4>
            <span className="text-[9px] font-extrabold text-stone-400">School Leaderboard</span>
          </div>

          <div className="flex-1 overflow-x-auto mt-4">
            <table className="w-full text-left text-xs font-semibold text-stone-600">
              <thead>
                <tr className="border-b border-stone-100 text-stone-400 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 pl-2">Hạng</th>
                  <th className="py-2.5">Trường học</th>
                  <th className="py-2.5 text-center">Số bài giải (Tổng AC)</th>
                  <th className="py-2.5 text-right pr-2">Tổng Penalty (Phút)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {schoolLeaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-xs text-stone-400 font-bold select-none">
                      Chưa ghi nhận thành tích giải bài nào
                    </td>
                  </tr>
                ) : (
                  schoolLeaderboard.map((item: any, idx: number) => {
                    const rank = idx + 1;
                    let rankBadge = 'bg-stone-100 text-stone-700';
                    if (rank === 1) rankBadge = 'bg-amber-100 text-amber-800 border-amber-250';
                    else if (rank === 2) rankBadge = 'bg-slate-100 text-slate-700 border-slate-200';
                    else if (rank === 3) rankBadge = 'bg-amber-50 text-amber-900 border-amber-150';

                    return (
                      <tr key={item.id} className="hover:bg-stone-50/40 transition-colors">
                        <td className="py-3 pl-2">
                          <span className={`inline-flex items-center justify-center w-5.5 h-5.5 rounded-full text-[10px] font-black border ${rankBadge}`}>
                            {rank}
                          </span>
                        </td>
                        <td className="py-3 font-extrabold text-stone-900">
                          <div className="flex items-center gap-1.5">
                            <School className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                            <span>{item.school}</span>
                          </div>
                        </td>
                        <td className="py-3 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-150 text-orange-700 font-black">
                            {item.solved} bài
                          </span>
                        </td>
                        <td className="py-3 text-right font-black text-stone-850 pr-2">{item.penalty.toLocaleString()} m</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="light-glass-card p-5 bg-white/70 shadow-sm border border-stone-200/60 rounded-2xl flex flex-col min-h-[350px]">
          <div className="flex justify-between items-center border-b border-stone-100 pb-2 select-none">
            <h4 className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Quy mô trường học tham gia</h4>
            <span className="text-[9px] font-extrabold text-stone-400">School Participation</span>
          </div>

          <div className="relative mt-4">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-stone-400" />
            <input
              type="text"
              placeholder="Tìm kiếm trường học..."
              value={schoolSearch}
              onChange={(e) => setSchoolSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-200 rounded-xl outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-300 transition-all placeholder:text-stone-400 shadow-inner"
            />
          </div>

          <div className="flex-1 overflow-x-auto mt-3">
            <table className="w-full text-left text-xs font-semibold text-stone-600">
              <thead>
                <tr className="border-b border-stone-100 text-stone-400 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 pl-2">Top</th>
                  <th className="py-2.5">Trường học</th>
                  <th className="py-2.5 text-right pr-2">Số lượng thí sinh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredParticipation.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-12 text-center text-xs text-stone-400 font-bold select-none">
                      Không tìm thấy trường nào phù hợp
                    </td>
                  </tr>
                ) : (
                  filteredParticipation.map((item: any, idx: number) => {
                    const top = idx + 1;
                    return (
                      <tr key={item.school} className="hover:bg-stone-50/40 transition-colors">
                        <td className="py-3 pl-2 text-stone-400 font-bold">#{top}</td>
                        <td className="py-3 font-extrabold text-stone-900">{item.school}</td>
                        <td className="py-3 text-right font-black text-blue-650 pr-2">{item.participants} học sinh</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="light-glass-card p-5 bg-white/70 shadow-sm border border-stone-200/60 rounded-2xl flex flex-col">
        <div className="flex justify-between items-center border-b border-stone-100 pb-2.5 select-none">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-orange-500 animate-spin" style={{ animationDuration: '6s' }} />
            <h4 className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Phát hiện bất thường & Nhận định kì thi</h4>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[8.5px] font-extrabold bg-orange-100 text-orange-700 border border-orange-200">
            Contest Insights AI
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
          {insights.map((insight: any, index: number) => {
            let cardBg = 'bg-blue-50/50 border-blue-150 text-blue-800';
            let icon = <InfoCircleIcon className="w-4 h-4 text-blue-600 mt-0.5" />;
            
            if (insight.type === 'warning') {
              cardBg = 'bg-rose-50/50 border-rose-150 text-rose-800';
              icon = <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5" />;
            } else if (insight.type === 'success') {
              cardBg = 'bg-emerald-50/50 border-emerald-150 text-emerald-800';
              icon = <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5" />;
            }

            return (
              <div 
                key={index} 
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs font-semibold leading-relaxed hover:shadow-sm transition-shadow ${cardBg}`}
              >
                <div className="shrink-0">{icon}</div>
                <div>{insight.message}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const InfoCircleIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </svg>
);

interface SolveDistributionHistogramProps {
  data: Array<{ label: string; value: number; acCount: number }>;
}

export const SolveDistributionHistogram: React.FC<SolveDistributionHistogramProps> = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const totalCompetitors = data.reduce((sum, d) => sum + d.value, 0);
  const values = data.map(d => d.value);
  const maxVal = Math.max(...values, 5);

  const width = 750;
  const height = 220;
  const paddingX = 55;
  const paddingY = 25;

  const hWidth = width - 2 * paddingX;
  const hHeight = height - 2 * paddingY - 15;
  const numBins = data.length;
  const binWidth = hWidth / Math.max(1, numBins);
  const barWidth = Math.max(18, binWidth * 0.55);

  return (
    <div className="light-glass-card p-5 bg-white/70 shadow-sm chart-card space-y-3 flex flex-col justify-between h-[300px] relative overflow-hidden transition-shadow hover:shadow-md">
      <div className="flex justify-between items-center shrink-0 border-b border-stone-100 pb-2 select-none">
        <div className="space-y-0.5">
          <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wider">Phân bố số bài AC</h4>
          <p className="text-[10px] text-stone-400 font-semibold uppercase tracking-wider">Solve Distribution</p>
        </div>
        <span className="text-[9px] font-extrabold text-stone-400">ICPC Standings</span>
      </div>

      <div className="flex-1 min-h-0 w-full relative mt-2">
        <svg
          className="w-full h-full overflow-visible"
          viewBox={`0 0 ${width} ${height}`}
          onMouseLeave={() => {
            setHoveredIdx(null);
            setTooltipPos(null);
          }}
        >
          <defs>
            <linearGradient id="histogram-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--admin-accent)" />
              <stop offset="100%" stopColor="rgba(249, 115, 22, 0.35)" />
            </linearGradient>
          </defs>

          {Array.from({ length: 4 }).map((_, i) => {
            const y = paddingY + (i * hHeight) / 3;
            const val = Math.round(maxVal - (i * maxVal) / 3);
            return (
              <g key={i} className="opacity-40">
                <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke="rgba(120, 113, 108, 0.2)" strokeWidth="1" />
                <text x={paddingX - 10} y={y + 3} fill="rgba(120, 113, 108, 0.95)" fontSize="24px" fontWeight="black" fontFamily="monospace" textAnchor="end">
                  {val.toLocaleString()}
                </text>
              </g>
            );
          })}

          {data.map((d, index) => {
            const center = paddingX + (index * binWidth) + (binWidth / 2);
            const x = center - (barWidth / 2);
            const rectHeight = (d.value * hHeight) / maxVal;
            const y = height - paddingY - 15 - rectHeight;
            const isHovered = hoveredIdx === index;

            return (
              <g
                key={index}
                className="cursor-pointer"
                onMouseMove={(e) => {
                  const svgEl = e.currentTarget.ownerSVGElement;
                  if (svgEl) {
                    const rect = svgEl.getBoundingClientRect();
                    setTooltipPos({
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }
                  setHoveredIdx(index);
                }}
              >
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={Math.max(4, rectHeight)}
                  fill={isHovered ? 'var(--admin-accent-hover)' : 'url(#histogram-grad)'}
                  rx="4"
                  ry="4"
                  className="transition-all duration-300 animate-in slide-in-from-bottom-5 duration-700"
                />

                {d.value > 0 && (
                  <text
                    x={center}
                    y={y - 8}
                    fill="var(--admin-accent)"
                    fontSize="22px"
                    fontWeight="black"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    {d.value}
                  </text>
                )}

                <text
                  x={center}
                  y={height - paddingY + 12}
                  fill="rgba(87, 83, 78, 1)"
                  fontSize="22px"
                  fontWeight="black"
                  textAnchor="middle"
                  className="select-none"
                >
                  {d.acCount} AC
                </text>
              </g>
            );
          })}
        </svg>

        {tooltipPos && hoveredIdx !== null && data[hoveredIdx] && (
          <div
            className="absolute bg-stone-900 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg shadow-lg pointer-events-none z-30 transition-transform -translate-x-1/2 -translate-y-full border border-stone-850 flex flex-col gap-0.5"
            style={{
              top: `${tooltipPos.y - 12}px`,
              left: `${tooltipPos.x}px`,
            }}
          >
            <span className="text-[10px] text-stone-400 font-semibold uppercase tracking-wider">{data[hoveredIdx].label}</span>
            <span className="text-white">
              {data[hoveredIdx].value} đội ({totalCompetitors > 0 ? ((data[hoveredIdx].value / totalCompetitors) * 100).toFixed(1) : 0}%)
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

interface PenaltyDistributionHistogramProps {
  data: {
    bins: Array<{ label: string; value: number }>;
    stats: {
      average: number;
      median: number;
      lowest: number;
    };
  };
}

export const PenaltyDistributionHistogram: React.FC<PenaltyDistributionHistogramProps> = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const bins = data?.bins || [];
  const stats = data?.stats || { average: 0, median: 0, lowest: 0 };
  const totalCompetitors = bins.reduce((sum, d) => sum + d.value, 0);
  const values = bins.map(d => d.value);
  const maxVal = Math.max(...values, 5);

  const width = 750;
  const height = 220;
  const paddingX = 55;
  const paddingY = 25;

  const hWidth = width - 2 * paddingX;
  const hHeight = height - 2 * paddingY - 15;
  const numBins = bins.length;
  const binWidth = hWidth / Math.max(1, numBins);
  const barWidth = Math.max(18, binWidth * 0.55);

  return (
    <div className="light-glass-card p-5 bg-white/70 shadow-sm chart-card space-y-3 flex flex-col justify-between h-[300px] relative overflow-hidden transition-shadow hover:shadow-md">
      <div className="flex justify-between items-start shrink-0 border-b border-stone-100 pb-2 select-none">
        <div className="space-y-0.5">
          <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wider">Phân bố Penalty Time</h4>
          <p className="text-[10px] text-stone-400 font-semibold uppercase tracking-wider">Penalty Time Distribution</p>
        </div>
        
        <div className="flex gap-4 text-[9px] font-bold select-none text-right">
          <div className="flex flex-col">
            <span className="text-stone-400 uppercase tracking-wider text-[8px]">Avg Penalty</span>
            <span className="text-stone-850 font-black text-xs">{stats.average} m</span>
          </div>
          <div className="flex flex-col">
            <span className="text-stone-400 uppercase tracking-wider text-[8px]">Median Penalty</span>
            <span className="text-stone-850 font-black text-xs">{stats.median} m</span>
          </div>
          <div className="flex flex-col">
            <span className="text-stone-400 uppercase tracking-wider text-[8px]">Lowest Penalty</span>
            <span className="text-stone-850 font-black text-xs">{stats.lowest} m</span>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 w-full relative mt-2">
        <svg
          className="w-full h-full overflow-visible"
          viewBox={`0 0 ${width} ${height}`}
          onMouseLeave={() => {
            setHoveredIdx(null);
            setTooltipPos(null);
          }}
        >
          <defs>
            <linearGradient id="penalty-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--admin-accent)" />
              <stop offset="100%" stopColor="rgba(249, 115, 22, 0.35)" />
            </linearGradient>
          </defs>

          {Array.from({ length: 4 }).map((_, i) => {
            const y = paddingY + (i * hHeight) / 3;
            const val = Math.round(maxVal - (i * maxVal) / 3);
            return (
              <g key={i} className="opacity-40">
                <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke="rgba(120, 113, 108, 0.2)" strokeWidth="1" />
                <text x={paddingX - 10} y={y + 3} fill="rgba(120, 113, 108, 0.95)" fontSize="24px" fontWeight="black" fontFamily="monospace" textAnchor="end">
                  {val.toLocaleString()}
                </text>
              </g>
            );
          })}

          {bins.map((d, index) => {
            const center = paddingX + (index * binWidth) + (binWidth / 2);
            const x = center - (barWidth / 2);
            const rectHeight = (d.value * hHeight) / maxVal;
            const y = height - paddingY - 15 - rectHeight;
            const isHovered = hoveredIdx === index;

            return (
              <g
                key={index}
                className="cursor-pointer"
                onMouseMove={(e) => {
                  const svgEl = e.currentTarget.ownerSVGElement;
                  if (svgEl) {
                    const rect = svgEl.getBoundingClientRect();
                    setTooltipPos({
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }
                  setHoveredIdx(index);
                }}
              >
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={Math.max(4, rectHeight)}
                  fill={isHovered ? 'var(--admin-accent-hover)' : 'url(#penalty-grad)'}
                  rx="4"
                  ry="4"
                  className="transition-all duration-300 animate-in slide-in-from-bottom-5 duration-700"
                />

                {d.value > 0 && (
                  <text
                    x={center}
                    y={y - 8}
                    fill="var(--admin-accent)"
                    fontSize="22px"
                    fontWeight="black"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    {d.value}
                  </text>
                )}

                <text
                  x={center}
                  y={height - paddingY + 12}
                  fill="rgba(87, 83, 78, 1)"
                  fontSize="22px"
                  fontWeight="black"
                  textAnchor="middle"
                  className="select-none"
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>

        {tooltipPos && hoveredIdx !== null && bins[hoveredIdx] && (
          <div
            className="absolute bg-stone-900 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg shadow-lg pointer-events-none z-30 transition-transform -translate-x-1/2 -translate-y-full border border-stone-850 flex flex-col gap-0.5"
            style={{
              top: `${tooltipPos.y - 12}px`,
              left: `${tooltipPos.x}px`,
            }}
          >
            <span className="text-[10px] text-stone-400 font-semibold uppercase tracking-wider">Penalty: {bins[hoveredIdx].label} phút</span>
            <span className="text-white">
              {bins[hoveredIdx].value} thí sinh ({totalCompetitors > 0 ? ((bins[hoveredIdx].value / totalCompetitors) * 100).toFixed(1) : 0}%)
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ContestAnalyticsView;
