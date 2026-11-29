import React, { useState, useMemo } from 'react';
import type { Subject } from '../../../services/subjectService';
import {
  Search, Filter, CheckCircle2, Clock, Play, ArrowLeft, ArrowUpDown,
  BookOpen, Sparkles, Award, RotateCcw, ChevronRight, HelpCircle
} from 'lucide-react';

interface LeetCodeProblemTableProps {
  subject: Subject;
  activeTopicName: string | null;
  problems: any[];
  loading: boolean;
  onSelectProblem: (problemId: string, problemType?: string) => void;
  onBackToTopics: () => void;
  onBackToCatalog: () => void;
}

export const LeetCodeProblemTable: React.FC<LeetCodeProblemTableProps> = ({
  subject,
  activeTopicName,
  problems,
  loading,
  onSelectProblem,
  onBackToTopics,
  onBackToCatalog,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | 'EASY' | 'MEDIUM' | 'HARD'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SOLVED' | 'ATTEMPTED' | 'UNSOLVED'>('ALL');
  const [sortBy, setSortBy] = useState<'NEWEST' | 'AC_RATE' | 'POINTS' | 'TITLE'>('NEWEST');

  const topicFilteredProblems = useMemo(() => {
    const regularProblems = (problems || []).filter(
      (p) => !p.title || (!p.title.includes('[Bài Bổ Trợ') && !p.title.includes('[Bài Bổ Trợ AI]') && !p.title.includes('[Bài Bổ Trợ DKT]') && !p.title.includes('[Bài Bổ Trợ Agent]'))
    );
    if (!activeTopicName) return regularProblems;
    return regularProblems.filter((p) => {
      if (p.subjectTopicId && subject.topics) {
        const topicObj = subject.topics.find((t) => t.id === p.subjectTopicId);
        if (topicObj && topicObj.name.toLowerCase() === activeTopicName.toLowerCase()) return true;
      }
      if (p.topic && p.topic.toLowerCase() === activeTopicName.toLowerCase()) return true;
      return false;
    });
  }, [problems, activeTopicName, subject.topics]);

  const processedProblems = useMemo(() => {
    let result = [...topicFilteredProblems];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (p) =>
          p.title?.toLowerCase().includes(q) ||
          p.code?.toLowerCase().includes(q) ||
          p.topic?.toLowerCase().includes(q)
      );
    }

    if (difficultyFilter !== 'ALL') {
      result = result.filter((p) => {
        const diff = p.difficulty?.toUpperCase() || 'EASY';
        return diff === difficultyFilter;
      });
    }

    if (statusFilter !== 'ALL') {
      result = result.filter((p) => {
        const status = p.userSubmissionStatus || (p.isSolved ? 'ACCEPTED' : p.attempted ? 'ATTEMPTED' : 'UNSOLVED');
        if (statusFilter === 'SOLVED') return status === 'ACCEPTED';
        if (statusFilter === 'ATTEMPTED') return status === 'ATTEMPTED';
        if (statusFilter === 'UNSOLVED') return status !== 'ACCEPTED' && status !== 'ATTEMPTED';
        return true;
      });
    }

    result.sort((a, b) => {
      if (sortBy === 'TITLE') {
        return (a.title || '').localeCompare(b.title || '');
      }
      if (sortBy === 'AC_RATE') {
        const acA = a.submissionCount > 0 ? (a.acceptedCount || 0) / a.submissionCount : 0;
        const acB = b.submissionCount > 0 ? (b.acceptedCount || 0) / b.submissionCount : 0;
        return acB - acA;
      }
      if (sortBy === 'POINTS') {
        return (b.points || 1) - (a.points || 1);
      }
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    return result;
  }, [topicFilteredProblems, searchQuery, difficultyFilter, statusFilter, sortBy]);

  const getDifficultyBadge = (difficulty?: string) => {
    const diff = (difficulty || 'EASY').toUpperCase();
    if (diff === 'HARD') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-100 text-red-700 border border-red-200">
          Khó
        </span>
      );
    }
    if (diff === 'MEDIUM') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200">
          Trung bình
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">
        Dễ
      </span>
    );
  };

  const getStatusIcon = (status?: string, isSolved?: boolean, attempted?: boolean) => {
    const finalStatus = status || (isSolved ? 'ACCEPTED' : attempted ? 'ATTEMPTED' : 'UNSOLVED');

    if (finalStatus === 'ACCEPTED') {
      return (
        <div className="w-6 h-6 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-600 flex items-center justify-center shadow-xs" title="Đã hoàn thành AC">
          <CheckCircle2 className="w-4 h-4 fill-emerald-100" />
        </div>
      );
    }
    if (finalStatus === 'ATTEMPTED') {
      return (
        <div className="w-6 h-6 rounded-full bg-amber-100 border border-amber-300 text-amber-600 flex items-center justify-center shadow-xs" title="Đã nộp thử (Chưa AC)">
          <div className="w-2.5 h-2.5 bg-amber-500 rounded-full animate-pulse" />
        </div>
      );
    }
    return (
      <div className="w-6 h-6 rounded-full bg-stone-100 border border-stone-300 text-stone-400 flex items-center justify-center" title="Chưa làm bài">
        <div className="w-2 h-2 rounded-full border border-stone-400" />
      </div>
    );
  };

  if (loading) {
    return (
      <div className="w-full py-16 flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
        <p className="text-xs text-stone-500 font-bold animate-pulse">Đang tải danh sách bài tập...</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-y-auto font-sans">
      <div className="w-full max-w-7xl mx-auto p-5 sm:p-7 space-y-6 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToTopics}
            className="p-2 bg-white hover:bg-stone-100 border border-stone-200 rounded-2xl text-stone-700 transition-all shadow-xs cursor-pointer active:scale-95"
            title="Quay lại danh sách chủ đề"
          >
            <ArrowLeft className="w-4 h-4 text-orange-600" />
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-stone-400">
              <span onClick={onBackToCatalog} className="hover:text-stone-800 cursor-pointer transition-colors">
                Học phần
              </span>
              <span>/</span>
              <span onClick={onBackToTopics} className="hover:text-stone-800 cursor-pointer transition-colors">
                {subject.name}
              </span>
              <span>/</span>
              <span className="text-stone-900 font-extrabold">{activeTopicName || 'Tất cả bài tập'}</span>
            </div>
            <h1 className="text-xl font-black text-stone-900 tracking-tight mt-0.5">
              {activeTopicName ? `Chủ đề: ${activeTopicName}` : `Tất cả bài tập môn ${subject.name}`}
            </h1>
          </div>
        </div>

        <span className="text-xs font-bold text-stone-500">
          Hiển thị <strong className="text-stone-900">{processedProblems.length}</strong> / {topicFilteredProblems.length} bài tập
        </span>
      </div>

      <div className="bg-white border border-stone-200/90 rounded-3xl p-4 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="text"
              placeholder="Tìm tên bài hoặc chủ đề..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-250 rounded-2xl text-xs font-medium text-stone-800 outline-none focus:border-orange-500 focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <div className="flex items-center bg-stone-100 p-1 rounded-2xl border border-stone-200 text-xs font-bold">
              <span className="px-2.5 text-[11px] text-stone-500 uppercase tracking-wider">Độ khó:</span>
              <button
                onClick={() => setDifficultyFilter('ALL')}
                className={`px-3 py-1 rounded-xl transition-all cursor-pointer border-none ${
                  difficultyFilter === 'ALL' ? 'bg-white text-stone-900 shadow-xs font-extrabold' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Tất cả
              </button>
              <button
                onClick={() => setDifficultyFilter('EASY')}
                className={`px-3 py-1 rounded-xl transition-all cursor-pointer border-none ${
                  difficultyFilter === 'EASY' ? 'bg-emerald-500 text-white shadow-xs font-extrabold' : 'text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                Dễ
              </button>
              <button
                onClick={() => setDifficultyFilter('MEDIUM')}
                className={`px-3 py-1 rounded-xl transition-all cursor-pointer border-none ${
                  difficultyFilter === 'MEDIUM' ? 'bg-amber-500 text-white shadow-xs font-extrabold' : 'text-amber-800 hover:bg-amber-50'
                }`}
              >
                Trung bình
              </button>
              <button
                onClick={() => setDifficultyFilter('HARD')}
                className={`px-3 py-1 rounded-xl transition-all cursor-pointer border-none ${
                  difficultyFilter === 'HARD' ? 'bg-red-500 text-white shadow-xs font-extrabold' : 'text-red-700 hover:bg-red-50'
                }`}
              >
                Khó
              </button>
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3.5 py-2 bg-stone-50 border border-stone-250 rounded-2xl text-xs font-bold text-stone-700 outline-none focus:border-orange-500 transition-all cursor-pointer"
            >
              <option value="ALL">Trạng thái: Tất cả</option>
              <option value="SOLVED">🟢 Đã hoàn thành (AC)</option>
              <option value="ATTEMPTED">🟠 Đã nộp thử</option>
              <option value="UNSOLVED">⚪ Chưa làm bài</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3.5 py-2 bg-stone-50 border border-stone-250 rounded-2xl text-xs font-bold text-stone-700 outline-none focus:border-orange-500 transition-all cursor-pointer"
            >
              <option value="NEWEST">Sắp xếp: Mới nhất</option>
              <option value="AC_RATE">Sắp xếp: Tỷ lệ AC cao nhất</option>
              <option value="POINTS">Sắp xếp: Điểm cao nhất</option>
              <option value="TITLE">Sắp xếp: Tên bài (A-Z)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white border border-stone-200/90 rounded-3xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse font-sans">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/70 text-stone-500 font-extrabold uppercase tracking-wider select-none">
                <th className="px-4 py-3.5 text-center w-12">#</th>
                <th className="px-4 py-3.5 text-center w-16">Status</th>
                <th className="px-6 py-3.5">Bài tập</th>
                <th className="px-4 py-3.5 text-center w-28">Độ khó</th>
                <th className="px-4 py-3.5 text-center w-32">Tỷ lệ AC</th>
                <th className="px-6 py-3.5 text-right w-32">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-150 text-stone-800">
              {processedProblems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-xs text-stone-400 font-semibold italic">
                    Không tìm thấy bài tập phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                processedProblems.map((prob, idx) => {
                  const isSql =
                    prob.problemType === 'SQL' ||
                    prob.type === 'SQL' ||
                    subject.code.toUpperCase().includes('SQL');
                  const submissionCount = prob.submissionCount || prob.totalSubmissions || 0;
                  const acceptedCount = prob.acceptedCount || prob.solvedCount || 0;
                  const acRate =
                    submissionCount > 0 ? Math.round((acceptedCount / submissionCount) * 100) : 0;

                  return (
                    <tr
                      key={prob.id}
                      className="hover:bg-orange-50/30 transition-colors group select-none"
                    >
                      <td className="px-4 py-4 text-center font-mono font-bold text-stone-400">
                        {idx + 1}
                      </td>

                      <td className="px-4 py-4 text-center">
                        <div className="flex justify-center">
                          {getStatusIcon(prob.userSubmissionStatus, prob.isSolved, prob.attempted)}
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              onClick={() => onSelectProblem(prob.id, prob.problemType || (isSql ? 'SQL' : 'ALGO'))}
                              className="font-bold text-stone-900 group-hover:text-orange-600 transition-colors cursor-pointer text-xs sm:text-sm"
                            >
                              {prob.title}
                            </span>

                            {isSql && (
                              <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-blue-50 text-blue-700 border border-blue-200">
                                SQL
                              </span>
                            )}
                          </div>

                          {prob.topic && (
                            <span className="text-[10px] text-stone-500 font-medium block">
                              Chủ đề: <strong className="text-stone-700">{prob.topic}</strong>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-center">
                        {getDifficultyBadge(prob.difficulty)}
                      </td>

                      <td className="px-4 py-4 text-center font-mono font-bold text-stone-700">
                        {submissionCount > 0 ? (
                          <div className="flex flex-col items-center">
                            <span className="text-emerald-700 font-extrabold">{acRate}%</span>
                            <span className="text-[9px] text-stone-400 font-normal">
                              ({acceptedCount}/{submissionCount} AC)
                            </span>
                          </div>
                        ) : (
                          <span className="text-stone-400 text-[11px] font-normal italic">Chưa có nộp</span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => onSelectProblem(prob.id, prob.problemType || (isSql ? 'SQL' : 'ALGO'))}
                          className="px-4 py-2 bg-stone-900 group-hover:bg-gradient-to-r group-hover:from-orange-500 group-hover:to-red-600 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all duration-200 cursor-pointer active:scale-95 inline-flex items-center gap-1.5"
                        >
                          <span>Làm bài</span>
                          <Play className="w-3 h-3 fill-white" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
  );
};
