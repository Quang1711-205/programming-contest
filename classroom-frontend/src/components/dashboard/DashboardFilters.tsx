import React from 'react';
import { Trophy, Calendar, School, Clock, RotateCcw } from 'lucide-react';
import type { DashboardContest, DashboardStudent } from '../../services/dashboardAnalyticsService';

interface DashboardFiltersProps {
  contests: DashboardContest[];
  students: DashboardStudent[];
  filters: {
    contestId: string;
    school: string;
    year: string;
    period: string;
  };
  setContestId: (id: string) => void;
  setSchool: (school: string) => void;
  setYear: (year: string) => void;
  setPeriod: (period: string) => void;
  disableYearFilter: boolean;
  resetFilters: () => void;
}

export const DashboardFilters: React.FC<DashboardFiltersProps> = ({
  contests,
  students,
  filters,
  setContestId,
  setSchool,
  setYear,
  setPeriod,
  disableYearFilter,
  resetFilters,
}) => {
  const schools = React.useMemo(() => {
    const list = students.map(s => s.school).filter(Boolean);
    const unique = Array.from(new Set(list));
    if (unique.length === 0) {
      return [
        'THPT Chuyên Lê Hồng Phong',
        'THPT Chuyên KHTN HN',
        'Đại học Cần Thơ',
        'Đại học Bách Khoa HN',
        'Đại học Công nghệ - ĐHQGHN',
      ];
    }
    return unique;
  }, [students]);

  return (
    <div className="light-glass-card p-4 bg-white/70 shadow-sm flex flex-wrap items-center justify-between gap-4 z-10">
      <div className="flex flex-wrap items-center gap-3 flex-grow sm:flex-initial">
        <div className="flex flex-col gap-1 w-full sm:w-48">
          <label className="text-[10px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1">
            <Trophy className="w-3 h-3 text-orange-500" />
            Cuộc thi
          </label>
          <select
            value={filters.contestId}
            onChange={(e) => setContestId(e.target.value)}
            className="w-full text-xs font-semibold px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none focus:border-orange-500"
          >
            <option value="all">Tất cả cuộc thi</option>
            {contests.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
            {contests.length === 0 && (
              <>
                <option value="icpc-v4">ICPC Vòng 4</option>
                <option value="olympic-24">Olympic Quốc Gia 2024</option>
                <option value="freecontest-12">Free Contest #12</option>
              </>
            )}
          </select>
        </div>

        <div className="flex flex-col gap-1 w-full sm:w-40">
          <label className="text-[10px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1">
            <Clock className="w-3 h-3 text-indigo-500" />
            Khoảng thời gian
          </label>
          <select
            value={filters.period}
            onChange={(e) => setPeriod(e.target.value)}
            className="w-full text-xs font-semibold px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none focus:border-orange-500"
          >
            <option value="all">Toàn thời gian</option>
            <option value="7d">7 ngày qua</option>
            <option value="30d">30 ngày qua</option>
            <option value="semester">Học kỳ này</option>
          </select>
        </div>

        <div className="flex flex-col gap-1 w-full sm:w-56">
          <label className="text-[10px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1">
            <School className="w-3 h-3 text-emerald-500" />
            Trường học
          </label>
          <select
            value={filters.school}
            onChange={(e) => setSchool(e.target.value)}
            className="w-full text-xs font-semibold px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none focus:border-orange-500"
          >
            <option value="all">Tất cả trường</option>
            {schools.map((sch) => (
              <option key={sch} value={sch}>
                {sch}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1 w-full sm:w-36">
          <label className="text-[10px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1">
            <Calendar className="w-3 h-3 text-amber-500" />
            Năm
          </label>
          <select
            value={filters.year}
            disabled={disableYearFilter}
            onChange={(e) => setYear(e.target.value)}
            className={`w-full text-xs font-semibold px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none focus:border-orange-500 ${
              disableYearFilter ? 'bg-stone-50 text-stone-400 cursor-not-allowed border-stone-200/50' : ''
            }`}
          >
            <option value="all">Tất cả các năm</option>
            <option value="2025">Năm 2025</option>
            <option value="2024">Năm 2024</option>
            <option value="2023">Năm 2023</option>
            <option value="2022">Năm 2022</option>
            <option value="2021">Năm 2021</option>
          </select>
        </div>
      </div>

      <button
        onClick={resetFilters}
        className="w-full sm:w-auto px-4 py-2 bg-stone-50 hover:bg-stone-100 hover:text-stone-900 border border-stone-200 text-stone-600 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95 flex items-center justify-center gap-1.5 self-end"
        title="Đặt lại bộ lọc"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Đặt lại
      </button>
    </div>
  );
};
export default DashboardFilters;
