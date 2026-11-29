import React, { useState, useMemo } from 'react';
import {
  X,
  Search,
  BookOpen,
  Award,
  TrendingDown,
  ShieldAlert,
  Users,
  CheckCircle2,
  ArrowUpDown,
  Filter,
} from 'lucide-react';

export interface ClassSkillItem {
  skillTag: string;
  averageMastery: number;
  averageRisk: number;
  studentCount: number;
  totalSubmissions: number;
  correctSubmissions: number;
  highRiskStudents: number;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  skills: ClassSkillItem[];
  totalStudents: number;
}

export const AllSkillsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  skills,
  totalStudents,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'sub_desc' | 'mastery_desc' | 'risk_desc' | 'ac_rate_desc' | 'students_desc' | 'name_asc'>('sub_desc');
  const [riskFilter, setRiskFilter] = useState<'ALL' | 'HIGH_RISK' | 'MEDIUM_RISK' | 'SAFE'>('ALL');

  const skillsWithData = useMemo(() => {
    return skills.filter((s) => s.totalSubmissions > 0);
  }, [skills]);

  const filteredSkills = useMemo(() => {
    let result = skillsWithData.filter((s) =>
      s.skillTag.toLowerCase().includes(search.trim().toLowerCase())
    );

    if (riskFilter === 'HIGH_RISK') {
      result = result.filter((s) => s.averageRisk >= 70 || s.averageMastery < 20);
    } else if (riskFilter === 'MEDIUM_RISK') {
      result = result.filter((s) => s.averageRisk >= 50 && s.averageRisk < 70 && s.averageMastery >= 20);
    } else if (riskFilter === 'SAFE') {
      result = result.filter((s) => s.averageRisk < 50 && s.averageMastery >= 30);
    }

    result.sort((a, b) => {
      if (sortBy === 'sub_desc') {
        return b.totalSubmissions - a.totalSubmissions;
      }
      if (sortBy === 'mastery_desc') {
        return b.averageMastery - a.averageMastery;
      }
      if (sortBy === 'risk_desc') {
        return b.averageRisk - a.averageRisk;
      }
      if (sortBy === 'ac_rate_desc') {
        const rateA = a.totalSubmissions > 0 ? a.correctSubmissions / a.totalSubmissions : 0;
        const rateB = b.totalSubmissions > 0 ? b.correctSubmissions / b.totalSubmissions : 0;
        return rateB - rateA;
      }
      if (sortBy === 'students_desc') {
        return b.studentCount - a.studentCount;
      }
      if (sortBy === 'name_asc') {
        return a.skillTag.localeCompare(b.skillTag);
      }
      return 0;
    });

    return result;
  }, [skillsWithData, search, sortBy, riskFilter]);

  const strongestSkill = useMemo(() => {
    if (skillsWithData.length === 0) return null;
    return [...skillsWithData].sort((a, b) => b.averageMastery - a.averageMastery)[0];
  }, [skillsWithData]);

  const weakestSkill = useMemo(() => {
    if (skillsWithData.length === 0) return null;
    return [...skillsWithData].sort((a, b) => b.averageRisk - a.averageRisk)[0];
  }, [skillsWithData]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-stone-900/60 backdrop-blur-xs animate-fade-in font-sans">
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden text-left">
        <div className="p-5 sm:p-6 border-b border-stone-150 flex items-center justify-between gap-4 bg-stone-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/10 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-stone-900 tracking-wide">
                  TẤT CẢ KỸ NĂNG CÓ DỮ LIỆU CỦA CẢ LỚP
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-orange-100 text-orange-700 border border-orange-200">
                  {skillsWithData.length} kỹ năng
                </span>
              </div>
              <p className="text-xs text-stone-500 font-medium mt-0.5">
                Chi tiết toàn bộ kỹ năng đã có lượt làm bài thực tế trong nhóm (loại bỏ kỹ năng chưa có dữ liệu).
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 rounded-xl transition-all cursor-pointer border-none"
            title="Đóng cửa sổ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 sm:px-6 bg-white border-b border-stone-150">
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-stone-400 block">Kỹ năng có bài nộp</span>
              <strong className="text-sm font-black text-stone-800">{skillsWithData.length} kỹ năng</strong>
            </div>
          </div>

          <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0 truncate">
              <span className="text-[10px] font-bold uppercase text-emerald-700/80 block">Vững nhất cả lớp</span>
              <strong className="text-xs font-black text-emerald-900 truncate block" title={strongestSkill?.skillTag || 'Chưa có'}>
                {strongestSkill ? `${strongestSkill.skillTag} (M: ${strongestSkill.averageMastery}%)` : 'Chưa có'}
              </strong>
            </div>
          </div>

          <div className="bg-red-50/60 border border-red-200/80 rounded-xl p-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-red-500/10 text-red-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
            <div className="min-w-0 truncate">
              <span className="text-[10px] font-bold uppercase text-red-700/80 block">Rủi ro cao nhất</span>
              <strong className="text-xs font-black text-red-900 truncate block" title={weakestSkill?.skillTag || 'Chưa có'}>
                {weakestSkill ? `${weakestSkill.skillTag} (R: ${weakestSkill.averageRisk}%)` : 'Chưa có'}
              </strong>
            </div>
          </div>
        </div>

        <div className="p-4 sm:px-6 bg-stone-50/50 border-b border-stone-150 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm kiếm kỹ năng..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-white outline-none focus:border-orange-500 font-sans shadow-2xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 bg-white border border-stone-200 p-0.5 rounded-xl shadow-2xs">
              <button
                type="button"
                onClick={() => setRiskFilter('ALL')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all border-none cursor-pointer ${
                  riskFilter === 'ALL'
                    ? 'bg-orange-500 text-white'
                    : 'text-stone-600 hover:text-stone-900 bg-transparent'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setRiskFilter('HIGH_RISK')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all border-none cursor-pointer ${
                  riskFilter === 'HIGH_RISK'
                    ? 'bg-red-500 text-white'
                    : 'text-stone-600 hover:text-red-600 bg-transparent'
                }`}
              >
                Rủi ro cao (≥ 70%)
              </button>
              <button
                type="button"
                onClick={() => setRiskFilter('MEDIUM_RISK')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all border-none cursor-pointer ${
                  riskFilter === 'MEDIUM_RISK'
                    ? 'bg-amber-500 text-white'
                    : 'text-stone-600 hover:text-amber-600 bg-transparent'
                }`}
              >
                Rủi ro TB (50-69%)
              </button>
              <button
                type="button"
                onClick={() => setRiskFilter('SAFE')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all border-none cursor-pointer ${
                  riskFilter === 'SAFE'
                    ? 'bg-emerald-500 text-white'
                    : 'text-stone-600 hover:text-emerald-600 bg-transparent'
                }`}
              >
                An toàn (&lt; 50%)
              </button>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sắp xếp kỹ năng"
              className="px-3 py-1.5 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 bg-white outline-none cursor-pointer shadow-2xs"
            >
              <option value="sub_desc">Nhiều bài nộp nhất</option>
              <option value="mastery_desc">Thành thạo (M) cao nhất</option>
              <option value="risk_desc">Rủi ro (R) cao nhất</option>
              <option value="ac_rate_desc">Tỷ lệ AC cao nhất</option>
              <option value="students_desc">Nhiều học sinh làm nhất</option>
              <option value="name_asc">Tên kỹ năng (A-Z)</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 min-h-[300px]">
          {filteredSkills.length === 0 ? (
            <div className="py-20 text-center text-stone-400 space-y-2">
              <BookOpen className="w-10 h-10 mx-auto text-stone-300 opacity-60" />
              <p className="text-xs font-bold">Không tìm thấy kỹ năng có dữ liệu phù hợp với bộ lọc.</p>
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="text-xs text-orange-600 hover:underline font-bold cursor-pointer"
                >
                  Xóa tìm kiếm
                </button>
              )}
            </div>
          ) : (
            <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 font-extrabold uppercase text-[10px] tracking-wider select-none">
                  <tr>
                    <th className="py-3 px-3.5 w-12 text-center">STT</th>
                    <th className="py-3 px-4">Kỹ năng</th>
                    <th className="py-3 px-4">Lượt nộp & Tỷ lệ AC</th>
                    <th className="py-3 px-4 text-center">Học sinh làm</th>
                    <th className="py-3 px-4">Thành thạo TB (M)</th>
                    <th className="py-3 px-4 text-center">Rủi ro TB (R)</th>
                    <th className="py-3 px-4 text-center">Nguy cơ cao</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-150 bg-white">
                  {filteredSkills.map((s, idx) => {
                    const acRate = s.totalSubmissions > 0
                      ? Math.round((s.correctSubmissions / s.totalSubmissions) * 100)
                      : 0;
                    const isHighRisk = s.averageRisk >= 70 || s.averageMastery < 20;
                    const isMediumRisk = s.averageRisk >= 50 && s.averageRisk < 70;

                    return (
                      <tr key={s.skillTag} className="hover:bg-orange-50/30 transition-colors">
                        <td className="py-3 px-3.5 text-center text-stone-400 font-mono font-bold">
                          {idx + 1}
                        </td>

                        <td className="py-3 px-4 font-black text-stone-900">
                          <span className="block truncate max-w-xs sm:max-w-md" title={s.skillTag}>
                            {s.skillTag}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-stone-800">{s.totalSubmissions} bài</span>
                            <span className="text-[10px] font-bold text-stone-400">
                              ({s.correctSubmissions} AC)
                            </span>
                            <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                              acRate >= 60 ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-600'
                            }`}>
                              {acRate}%
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-center font-bold text-stone-700">
                          {s.studentCount} / {totalStudents}
                        </td>

                        <td className="py-3 px-4">
                          <div className="space-y-1 w-32">
                            <div className="flex justify-between text-[11px] font-black text-blue-600">
                              <span>{s.averageMastery}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full"
                                style={{ width: `${Math.min(100, s.averageMastery)}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-black border ${
                              isHighRisk
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : isMediumRisk
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {s.averageRisk}%
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center">
                          {s.highRiskStudents > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-black inline-flex items-center gap-1 border border-red-200">
                              <ShieldAlert className="w-3 h-3" />
                              {s.highRiskStudents} học sinh
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-emerald-600 flex items-center justify-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                              An toàn
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="p-4 sm:px-6 border-t border-stone-150 bg-stone-50/70 flex items-center justify-between">
          <span className="text-xs text-stone-500 font-bold">
            Hiển thị {filteredSkills.length} trên tổng số {skillsWithData.length} kỹ năng có dữ liệu nộp bài
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl text-xs font-extrabold transition-all cursor-pointer border-none"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
