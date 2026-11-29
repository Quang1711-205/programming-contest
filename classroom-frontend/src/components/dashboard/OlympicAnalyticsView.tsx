import React, { useState, useEffect } from 'react';
import {
  Users, BarChart2, Calendar, Clock, Award, Code, CheckCircle2,
  ArrowLeft, Download, BookOpen
} from 'lucide-react';
import { dashboardAnalyticsService } from '../../services/dashboardAnalyticsService';
import LineChart from './LineChart';
import { ScoreDistributionHistogram } from './BarChart';

interface OlympicAnalyticsViewProps {
  contestId: string;
  onBack?: () => void;
  contestsList?: Array<{ id: string; title: string }>;
  onSelectContest?: (id: string) => void;
  embedded?: boolean;
}

export const OlympicAnalyticsView: React.FC<OlympicAnalyticsViewProps> = ({
  contestId,
  onBack,
  contestsList,
  onSelectContest,
  embedded = false,
}) => {
  const [summary, setSummary] = useState<any>(null);
  const [charts, setCharts] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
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

    csvContent += `Phân tích cuộc thi Olympic:;${summary.contest?.title || 'Không tên'}\n`;
    csvContent += `Trạng thái:;${summary.contest?.status || 'N/A'}\n`;
    csvContent += `Tổng số bài thi:;${summary.kpis?.problems?.value || 0}\n`;
    csvContent += `Tổng số thí sinh:;${summary.kpis?.participants?.value || 0}\n\n`;

    csvContent += 'BÀI THI;TỈ LỆ AC;ĐỘ KHÓ;SỐ BÀI AC;TỔNG SỐ BÀI NỘP\n';
    charts.problemDifficultyRanking?.forEach((p: any) => {
      csvContent += `${p.problem};${p.acRate}%;${p.acRate < 10 ? 'Cực khó' : p.acRate < 40 ? 'Khó' : p.acRate < 80 ? 'Trung bình' : 'Dễ'};${p.solvedUsers || 0};${p.totalSubmissions || 0}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Olympic_Analytics_${contestId}.csv`);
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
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

  const problemDifficultyRanking = charts?.problemDifficultyRanking || [];
  const languageDistribution = charts?.languageDistribution || {};
  const languageAcRate = charts?.languageAcRate || {};

  const problemAcRateData = problemDifficultyRanking.map((p: any) => ({
    label: p.problem,
    value: p.acRate,
  }));

  const languageAcRateData = Object.entries(languageAcRate).map(([lang, rate]: [string, any]) => ({
    label: lang,
    value: rate,
  })).sort((a, b) => b.value - a.value);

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
                Phân tích kỳ thi Olympic <span className="text-orange-500">Analytics</span>
              </h1>
              <p className="text-xs text-stone-500 font-semibold mt-0.5">
                Chi tiết dữ liệu tổng hợp về cuộc thi Olympic theo thời gian thực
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

        <div className={embedded ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4" : "xl:col-span-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4"}>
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
            'Điểm trung bình',
            kpis.avgScore?.value || 0,
            kpis.avgScore?.change || 'Điểm',
            kpis.avgScore?.isUp || true,
            <Award className="w-4 h-4" />,
            'bg-amber-50 border border-amber-150',
            'text-amber-600',
            'Điểm trung bình mỗi thí sinh'
          )}
        </div>
      </div>

      <div className="space-y-6 mt-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-1">
            <PieChart title="Bài nộp theo ngôn ngữ" data={languageDistribution} />
          </div>

          <div className="lg:col-span-2">
            <ScoreDistributionHistogram
              data={charts?.scoreDistribution || { bins: [], stats: {} }}
              isLoading={isLoading}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6">
          <LineChart
            title="Nhịp độ nộp bài theo phút (từ khi bắt đầu thi)"
            data={charts?.submissionTrend || []}
            isLoading={isLoading}
            dataSource="real"
            yAxisLabel="Bài nộp"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <HorizontalBarChart
            title="Tỷ lệ AC theo từng bài"
            data={problemAcRateData}
          />
          <HorizontalBarChart
            title="Tỷ lệ AC theo ngôn ngữ"
            data={languageAcRateData}
          />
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
                  <th className="py-2.5 text-center">Số bài AC</th>
                  <th className="py-2.5 text-center pr-2">Tổng số bài nộp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {problemDifficultyRanking.map((p: any) => {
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
                      <td className="py-3 text-center font-black text-stone-880">{p.solvedUsers || 0}</td>
                      <td className="py-3 text-center text-stone-500 font-bold pr-2">{p.totalSubmissions || 0}</td>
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
    </div>
  );
};

const getPerformanceColors = (value: number) => {
  if (value >= 90) return { bar: '#16A34A', text: 'text-green-600' };
  if (value >= 70) return { bar: '#22C55E', text: 'text-emerald-500' };
  if (value >= 50) return { bar: '#F59E0B', text: 'text-amber-500' };
  if (value >= 30) return { bar: '#F97316', text: 'text-orange-500' };
  return { bar: '#EF4444', text: 'text-red-500' };
};

const getPerformanceBadge = (value: number) => {
  if (value >= 90) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-200/40 select-none">
        🟢 Excellent
      </span>
    );
  }
  if (value >= 70) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/40 select-none">
        🟢 Good
      </span>
    );
  }
  if (value >= 50) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200/40 select-none">
        🟡 Average
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200/40 select-none">
      🔴 Poor
    </span>
  );
};

interface HorizontalBarChartProps {
  title: string;
  data: Array<{ label: string; value: number }>;
}

const HorizontalBarChart: React.FC<HorizontalBarChartProps> = ({ title, data }) => {
  return (
    <div className="light-glass-card p-6 bg-white/70 shadow-sm chart-card flex flex-col justify-between min-h-[400px] relative overflow-hidden transition-shadow hover:shadow-md w-full">
      <div className="flex justify-between items-center shrink-0 border-b border-stone-100 pb-4 mb-5 select-none">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wider">{title}</h4>
          <p className="text-[10px] text-stone-400 font-semibold uppercase tracking-wider">Hiệu suất chi tiết</p>
        </div>
      </div>

      <div className="flex-grow space-y-4 select-none overflow-y-auto max-h-[380px] pr-1">
        {data.length === 0 ? (
          <div className="h-full flex items-center justify-center text-stone-400 text-xs font-bold py-12">Chưa có số liệu</div>
        ) : (
          data.map((item, idx) => {
            const colors = getPerformanceColors(item.value);
            return (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-stone-750 truncate pr-4" title={item.label}>
                    {item.label}
                  </span>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-mono font-black ${colors.text}`}>
                      {item.value}%
                    </span>
                    {getPerformanceBadge(item.value)}
                  </div>
                </div>

                <div className="w-full bg-stone-100 border border-stone-250/20 h-2.5 rounded-full overflow-hidden shadow-inner">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${item.value}%`,
                      backgroundColor: colors.bar
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

interface PieChartProps {
  title: string;
  data: Record<string, number>;
}

const COLORS = [
  '#3b82f6',
  '#ef4444',
  '#f97316',
  '#10b981',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#f59e0b',
  '#14b8a6',
  '#6366f1',
  '#6b7280',
  '#a855f7',
];

const PieChart: React.FC<PieChartProps> = ({ title, data }) => {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [_, val]) => sum + val, 0);

  const radius = 50;
  const circ = 2 * Math.PI * radius;

  let currentOffset = 0;

  return (
    <div className="light-glass-card p-5 bg-white/70 shadow-sm chart-card space-y-3 flex flex-col justify-between h-[300px] relative overflow-hidden transition-shadow hover:shadow-md">
      <div className="flex justify-between items-center shrink-0 border-b border-stone-100 pb-2 select-none">
        <div className="space-y-0.5">
          <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wider">{title}</h4>
          <p className="text-[10px] text-stone-400 font-semibold uppercase tracking-wider">Submissions by Language</p>
        </div>
      </div>

      <div className="flex-grow flex flex-col sm:flex-row items-center justify-center gap-6 py-3 select-none">
        {total === 0 ? (
          <div className="text-stone-400 text-xs py-8 font-bold">Chưa ghi nhận bài nộp nào</div>
        ) : (
          <>
            <div className="w-32 h-32 shrink-0">
              <svg width="100%" height="100%" viewBox="0 0 140 140">
                <circle cx="70" cy="70" r={radius} fill="transparent" stroke="#f5f5f4" strokeWidth="20" />
                {entries.map(([label, val], idx) => {
                  const share = val / total;
                  const sliceLength = share * circ;
                  const strokeOffset = currentOffset;
                  currentOffset += sliceLength;
                  const color = COLORS[idx % COLORS.length];

                  return (
                    <circle
                      key={label}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="transparent"
                      stroke={color}
                      strokeWidth="20"
                      strokeDasharray={`${sliceLength} ${circ - sliceLength}`}
                      strokeDashoffset={-strokeOffset}
                      transform="rotate(-90 70 70)"
                      className="transition-all duration-500"
                    />
                  );
                })}
              </svg>
            </div>

            <div className="flex-1 min-w-0 max-h-[160px] overflow-y-auto pr-2 space-y-1.5 text-[11px] font-semibold text-stone-600">
              {entries.map(([label, val], idx) => {
                const color = COLORS[idx % COLORS.length];
                const pct = ((val / total) * 100).toFixed(1);
                return (
                  <div key={label} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: color }} />
                      <span className="truncate text-stone-800">{label}</span>
                    </div>
                    <span className="text-stone-450 shrink-0 font-mono">{val} ({pct}%)</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
