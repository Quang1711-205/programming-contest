import React, { useState } from 'react';
import type { Subject } from '../../../services/subjectService';
import {
  Search,
  BookOpen,
  Database,
  Layout,
  Code2,
  ChevronRight,
  Layers,
  Clock,
  BarChart3,
  X,
  Sparkles,
  GraduationCap,
} from 'lucide-react';

interface CourseCatalogViewProps {
  subjects: Subject[];
  loading: boolean;
  onSelectSubject: (subject: Subject) => void;
  subjectStats?: Record<string, { solvedCount: number; totalCount: number }>;
}

export const CourseCatalogView: React.FC<CourseCatalogViewProps> = ({
  subjects,
  loading,
  onSelectSubject,
  subjectStats = {},
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredSubjects = subjects.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.description && s.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const getSubjectAccent = (code: string) => {
    switch (code.toUpperCase()) {
      case 'SQL':
        return {
          color: '#F59E0B',
          iconBg: 'bg-amber-50 border-amber-200/60',
          iconColor: 'text-amber-600',
          icon: <Database className="w-5 h-5" />,
          accentBadge: 'bg-amber-50 text-amber-700 border-amber-200',
        };
      case 'WEB_FE':
        return {
          color: '#3B82F6',
          iconBg: 'bg-blue-50 border-blue-200/60',
          iconColor: 'text-blue-600',
          icon: <Layout className="w-5 h-5" />,
          accentBadge: 'bg-blue-50 text-blue-700 border-blue-200',
        };
      case 'DSA':
        return {
          color: '#8B5CF6',
          iconBg: 'bg-purple-50 border-purple-200/60',
          iconColor: 'text-purple-600',
          icon: <Code2 className="w-5 h-5" />,
          accentBadge: 'bg-purple-50 text-purple-700 border-purple-200',
        };
      case 'PYTHON':
        return {
          color: '#22C55E',
          iconBg: 'bg-emerald-50 border-emerald-200/60',
          iconColor: 'text-emerald-600',
          icon: <Code2 className="w-5 h-5" />,
          accentBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        };
      case 'JAVA':
        return {
          color: '#EF4444',
          iconBg: 'bg-red-50 border-red-200/60',
          iconColor: 'text-red-600',
          icon: <Code2 className="w-5 h-5" />,
          accentBadge: 'bg-red-50 text-red-700 border-red-200',
        };
      default:
        return {
          color: '#14B8A6',
          iconBg: 'bg-teal-50 border-teal-200/60',
          iconColor: 'text-teal-600',
          icon: <BookOpen className="w-5 h-5" />,
          accentBadge: 'bg-teal-50 text-teal-700 border-teal-200',
        };
    }
  };

  const getDifficultyBadge = (code: string) => {
    switch (code.toUpperCase()) {
      case 'SQL':
        return { label: '🟢 Beginner', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'WEB_FE':
        return { label: '🟡 Intermediate', style: 'bg-amber-50 text-amber-700 border-amber-200' };
      case 'DSA':
        return { label: '🔴 Advanced', style: 'bg-red-50 text-red-700 border-red-200' };
      default:
        return { label: '🟢 Beginner', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
  };

  const getProgressStatus = (percent: number) => {
    if (percent === 0) return { label: 'Chưa bắt đầu', color: 'text-slate-400' };
    if (percent < 50) return { label: 'Đang học', color: 'text-blue-600' };
    if (percent < 100) return { label: 'Gần hoàn thành', color: 'text-amber-600' };
    return { label: 'Hoàn thành', color: 'text-emerald-600' };
  };

  const totalCatalogProblems = subjects.reduce((sum, s) => sum + (s._count?.problems || 0), 0);
  const totalTopics = subjects.reduce((sum, s) => sum + (s.topics?.length || 0), 0);

  if (loading) {
    return (
      <div className="w-full py-20 flex flex-col items-center justify-center space-y-4">
        <div className="w-9 h-9 border-3 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
        <p className="text-xs text-slate-500 font-medium animate-pulse">Đang tải danh mục học phần...</p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 animate-fadeIn">
      <div
        className="rounded-2xl p-6 sm:p-7 text-slate-900 relative overflow-hidden flex flex-col lg:flex-row items-center justify-between gap-6 shadow-sm border"
        style={{
          background: 'linear-gradient(135deg, #FFF0EC 0%, #FFE4DB 50%, #FFDAD0 100%)',
          borderColor: '#FFD7C9',
        }}
      >
        <div className="absolute top-[-20px] left-[-10px] w-48 h-48 bg-[#FF7E67]/15 rounded-full blur-2xl pointer-events-none" />

        <svg
          className="absolute top-0 left-[48%] -translate-x-1/2 w-64 h-16 pointer-events-none z-0"
          viewBox="0 0 240 60"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M 0 0 C 40 45, 200 45, 240 0 Z"
            fill="rgba(255, 195, 178, 0.45)"
          />
        </svg>

        <svg
          className="absolute bottom-0 right-0 w-[550px] h-[130px] pointer-events-none z-0"
          viewBox="0 0 550 130"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M 0 130 C 180 120, 260 40, 550 0 L 550 130 Z"
            fill="rgba(255, 205, 190, 0.42)"
          />
          <path
            d="M 120 130 C 280 125, 380 65, 550 25 L 550 130 Z"
            fill="rgba(255, 185, 168, 0.35)"
          />
        </svg>

        <svg
          className="absolute top-1 right-2 w-44 h-28 pointer-events-none z-0 opacity-35"
          width="176"
          height="112"
          viewBox="0 0 176 112"
          fill="none"
        >
          <defs>
            <pattern id="dotGridHeader" width="12" height="12" patternUnits="userSpaceOnUse">
              <circle cx="2.5" cy="2.5" r="1.5" fill="#E85D45" />
            </pattern>
          </defs>
          <rect width="176" height="112" fill="url(#dotGridHeader)" />
        </svg>

        <div className="relative z-10 space-y-2.5 max-w-xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FFE2D9] border border-[#FFCFBF] rounded-full text-[#E0533C] text-[11px] font-semibold tracking-wide shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-[#F05A47]" />
            <span>Chương trình đào tạo tiêu chuẩn</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
            Danh mục Học phần & Khóa học
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-normal leading-relaxed max-w-lg">
            Lựa chọn học phần bạn muốn thực hành. Mỗi học phần chứa các chủ đề chuyên sâu kèm danh sách bài tập tự động chấm điểm trên Đấu trường Arena.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap lg:flex-nowrap items-center gap-3 shrink-0">
          <div className="bg-[#FFF3EF]/80 backdrop-blur-md border border-[#FFDACD] rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs min-w-[130px]">
            <div className="w-9 h-9 rounded-xl bg-[#FFE6DC] flex items-center justify-center text-[#F05A47] shrink-0">
              <GraduationCap className="w-4.5 h-4.5" />
            </div>
            <div>
              <span className="text-[10px] text-[#C06550] uppercase tracking-wider font-extrabold block">Học phần</span>
              <span className="text-sm font-black text-slate-900 font-mono">{subjects.length} môn</span>
            </div>
          </div>

          <div className="bg-[#FFF3EF]/80 backdrop-blur-md border border-[#FFDACD] rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs min-w-[120px]">
            <div className="w-9 h-9 rounded-xl bg-[#FFE6DC] flex items-center justify-center text-[#F05A47] shrink-0">
              <Layers className="w-4.5 h-4.5" />
            </div>
            <div>
              <span className="text-[10px] text-[#C06550] uppercase tracking-wider font-extrabold block">Chủ đề</span>
              <span className="text-sm font-black text-slate-900 font-mono">{totalTopics}</span>
            </div>
          </div>

          <div className="bg-[#FFF3EF]/80 backdrop-blur-md border border-[#FFDACD] rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs min-w-[120px]">
            <div className="w-9 h-9 rounded-xl bg-[#FFE6DC] flex items-center justify-center text-[#F05A47] shrink-0">
              <BarChart3 className="w-4.5 h-4.5" />
            </div>
            <div>
              <span className="text-[10px] text-[#C06550] uppercase tracking-wider font-extrabold block">Bài tập</span>
              <span className="text-sm font-black text-slate-900 font-mono">{totalCatalogProblems}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-[460px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by course code or title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl outline-none text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#F05A47] focus:ring-2 focus:ring-[#F05A47]/10 transition-all shadow-xs"
          />
          {searchQuery ? (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 rounded-full transition-colors border-none bg-transparent cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono font-medium text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 pointer-events-none">
              ⌘K
            </span>
          )}
        </div>

        <span className="text-xs font-medium text-slate-500">
          Hiển thị <strong className="text-slate-900 font-semibold">{filteredSubjects.length}</strong> học phần
        </span>
      </div>

      {filteredSubjects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 font-medium text-xs space-y-2 shadow-xs">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-slate-600">Không tìm thấy môn học phù hợp với từ khóa "{searchQuery}".</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredSubjects.map((subj) => {
            const accent = getSubjectAccent(subj.code);
            const diffBadge = getDifficultyBadge(subj.code);
            const stats = subjectStats[subj.id] || {
              solvedCount: 0,
              totalCount: subj._count?.problems || 0,
            };
            const totalProblems = subj._count?.problems || stats.totalCount || 0;
            const solvedCount = stats.solvedCount;
            const progressPercent = totalProblems > 0 ? Math.round((solvedCount / totalProblems) * 100) : 0;
            const topicCount = subj.topics?.length || 0;
            const statusInfo = getProgressStatus(progressPercent);

            return (
              <div
                key={subj.id}
                onClick={() => onSelectSubject(subj)}
                className="group bg-white border border-slate-200/90 rounded-2xl p-6 hover:border-[#FFB5A0] hover:shadow-lg hover:shadow-orange-500/5 transition-all duration-200 cursor-pointer flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-xl border ${accent.iconBg} ${accent.iconColor} flex items-center justify-center shrink-0 shadow-xs`}>
                        {accent.icon}
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900 leading-snug group-hover:text-[#F05A47] transition-colors">
                          {subj.name}
                        </h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            {subj.code}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${diffBadge.style}`}>
                            {diffBadge.label}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border-b border-slate-100" />

                  <p className="text-xs text-slate-500 leading-relaxed font-normal line-clamp-2">
                    {subj.description || 'Học phần thực hành các chủ đề kiến thức lập trình cơ bản và nâng cao.'}
                  </p>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex justify-between items-center text-xs">
                      <span className={`text-[11px] font-semibold ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-800">
                        {progressPercent}% <span className="text-[10px] font-normal text-slate-400">({solvedCount}/{totalProblems})</span>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          background: 'linear-gradient(90deg, #FF7E67 0%, #F05A47 100%)',
                          width: `${progressPercent}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-slate-500 font-medium pt-1">
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-slate-400" />
                      <span>{topicCount} chủ đề</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#94A3B8]" />
                      <span>{totalProblems} bài</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>~{Math.max(topicCount * 2, 1)}h</span>
                    </div>
                  </div>
                </div>

                <div className="pt-5">
                  <button
                    className="w-full py-2.5 px-4 text-white font-semibold text-xs rounded-xl flex items-center justify-between transition-all duration-200 border-none cursor-pointer shadow-md shadow-[#F05A47]/20 hover:shadow-lg hover:shadow-[#F05A47]/30 hover:opacity-95"
                    style={{
                      background: 'linear-gradient(135deg, #FF7E67 0%, #F05A47 100%)',
                    }}
                  >
                    <span>Vào học phần</span>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
