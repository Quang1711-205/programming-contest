import React, { useState } from 'react';
import { type Subject } from '../../../services/subjectService';
import { Database, Code, Search, CheckCircle2, Circle, ArrowRight, BookOpen, Layers } from 'lucide-react';

interface ProblemItem {
  id: string;
  title: string;
  category?: string;
  points: number;
  isSolved?: boolean;
  isAttempted?: boolean;
  acCount?: number;
  acRate?: string;
  totalSubmissions?: number;
  problemType?: 'ALGORITHM' | 'SQL' | 'WEB_FRONTEND';
  topicId?: string;
  topic?: { name: string };
}

interface ProblemListPanelProps {
  subject: Subject | null;
  problems: ProblemItem[];
  loading: boolean;
  onSelectProblem: (problemId: string, problemType?: string) => void;
}

export const ProblemListPanel: React.FC<ProblemListPanelProps> = ({
  subject,
  problems,
  loading,
  onSelectProblem,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('ALL');

  if (!subject) {
    return (
      <div className="flex-1 bg-white/80 backdrop-blur-md border border-stone-200/80 rounded-2xl p-12 flex flex-col items-center justify-center text-center text-stone-400">
        <BookOpen className="w-12 h-12 stroke-[1.5] text-stone-300 mb-3" />
        <h3 className="text-sm font-bold text-stone-600 uppercase">Vui lòng chọn môn học</h3>
        <p className="text-xs text-stone-400 mt-1">Chọn một học phần từ danh mục bên trái để xem bài tập thực hành.</p>
      </div>
    );
  }

  const topics = subject.topics || [];

  const filteredProblems = problems.filter((p) => {
    const matchesSearch =
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.category || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesTopic =
      selectedTopicId === 'ALL' || p.topicId === selectedTopicId;

    return matchesSearch && matchesTopic;
  });

  return (
    <div className="flex-1 bg-white/80 backdrop-blur-md border border-stone-200/80 rounded-2xl p-5 flex flex-col shadow-sm select-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-stone-200/60 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-black px-2 py-0.5 rounded-md bg-orange-100 text-orange-700 uppercase font-mono border border-orange-200">
              {subject.code}
            </span>
            <h1 className="text-base font-black text-stone-900">{subject.name}</h1>
          </div>
          <p className="text-xs text-stone-500 font-medium mt-1">
            {subject.description || `Danh sách bài tập thực hành của học phần ${subject.name}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-stone-100 text-stone-700 border border-stone-200">
            Tổng: <strong className="text-orange-600">{problems.length}</strong> bài tập
          </span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 mb-4">
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="🔍 Tìm bài tập..."
            className="w-full pl-8 pr-3 py-1.5 bg-stone-50 border border-stone-200 focus:border-orange-500 rounded-xl text-xs outline-none transition-all placeholder:text-stone-400 font-medium"
          />
        </div>

        {topics.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            <button
              onClick={() => setSelectedTopicId('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer border ${
                selectedTopicId === 'ALL'
                  ? 'bg-stone-900 text-white border-stone-900 shadow-sm'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-600 border-stone-200'
              }`}
            >
              Tất cả chủ đề
            </button>
            {topics.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedTopicId(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer border ${
                  selectedTopicId === t.id
                    ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                    : 'bg-stone-100 hover:bg-stone-200 text-stone-600 border-stone-200'
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[calc(100vh-270px)]">
        {loading ? (
          <div className="py-16 text-center text-xs text-stone-400 font-medium">Đang tải danh sách bài tập...</div>
        ) : filteredProblems.length > 0 ? (
          filteredProblems.map((prob, idx) => {
            const isSql = prob.problemType === 'SQL' || subject.code.toUpperCase().includes('SQL');

            return (
              <div
                key={prob.id}
                onClick={() => onSelectProblem(prob.id, prob.problemType)}
                className="p-4 rounded-xl border border-stone-200/80 bg-white/70 hover:bg-white hover:border-orange-300 hover:shadow-md transition-all flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div>
                    {prob.isSolved ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    ) : prob.isAttempted ? (
                      <Circle className="w-5 h-5 text-amber-500 fill-amber-100 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 text-stone-300 shrink-0" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-stone-400">#{idx + 1}</span>
                      <h3 className="text-xs font-black text-stone-900 truncate group-hover:text-orange-600 transition-colors">
                        {prob.title}
                      </h3>
                      {isSql ? (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 border border-sky-200 flex items-center gap-1 font-mono uppercase">
                          <Database className="w-2.5 h-2.5" /> SQL
                        </span>
                      ) : (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 border border-purple-200 flex items-center gap-1 font-mono uppercase">
                          <Code className="w-2.5 h-2.5" /> CODE
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-[10px] text-stone-500 font-semibold mt-1">
                      {prob.category && <span>Chủ đề: {prob.category}</span>}
                      {prob.acRate && <span>Tỷ lệ AC: <strong className="text-emerald-600">{prob.acRate}</strong></span>}
                      {prob.acCount !== undefined && <span>{prob.acCount} lượt giải đúng</span>}
                    </div>
                  </div>
                </div>

                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-stone-100 text-stone-600 border border-stone-200 font-sans">
                    {prob.category || 'Thực hành'}
                  </span>

                  <button className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 group-hover:bg-orange-500 text-white text-xs font-bold rounded-xl transition-all shadow-2xs">
                    <span>Làm bài</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </div>
            );
          })
        ) : (
          <div className="py-16 text-center text-xs text-stone-400 italic bg-stone-50/50 rounded-xl border border-dashed border-stone-200">
            Không có dữ liệu bài tập nào trong phân loại này.
          </div>
        )}
      </div>
    </div>
  );
};
