import React, { useState } from 'react';
import { type Subject } from '../../../services/subjectService';
import { BookOpen, Database, Code, Layout, Layers, Search, ChevronRight } from 'lucide-react';

interface SubjectSidebarProps {
  subjects: Subject[];
  selectedSubjectId: string | null;
  onSelectSubject: (subject: Subject) => void;
  loading?: boolean;
}

export const SubjectSidebar: React.FC<SubjectSidebarProps> = ({
  subjects,
  selectedSubjectId,
  onSelectSubject,
  loading = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredSubjects = subjects.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.code.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const getSubjectIcon = (iconName?: string, code?: string) => {
    const c = (code || '').toUpperCase();
    if (c.includes('SQL') || c.includes('DB')) return <Database className="w-4 h-4 text-sky-600" />;
    if (c.includes('WEB') || c.includes('FE') || c.includes('HTML')) return <Layout className="w-4 h-4 text-emerald-600" />;
    if (c.includes('JAVA') || c.includes('CPP') || c.includes('PY')) return <Code className="w-4 h-4 text-purple-600" />;
    return <BookOpen className="w-4 h-4 text-orange-500" />;
  };

  return (
    <aside className="w-full md:w-80 bg-white/80 backdrop-blur-md border border-stone-200/80 rounded-2xl p-4 flex flex-col shadow-sm select-none">
      <div className="flex items-center gap-2 pb-3 border-b border-stone-200/60">
        <div className="w-8 h-8 rounded-xl bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600">
          <Layers className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-xs font-black uppercase text-stone-900 tracking-wider">Danh mục Môn học</h2>
          <p className="text-[10px] text-stone-500 font-semibold">Chọn học phần để luyện tập</p>
        </div>
      </div>

      <div className="relative mt-3 mb-3">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm tên hoặc mã môn..."
          className="w-full pl-8 pr-3 py-1.5 bg-stone-50 border border-stone-200 focus:border-orange-500 rounded-xl text-xs outline-none transition-all placeholder:text-stone-400 font-medium"
        />
      </div>

      <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[calc(100vh-250px)]">
        {loading ? (
          <div className="py-8 text-center text-xs text-stone-400 font-medium">Đang tải học phần...</div>
        ) : filteredSubjects.length > 0 ? (
          filteredSubjects.map((subj) => {
            const isSelected = selectedSubjectId === subj.id;
            const probCount = subj._count?.problems || 0;

            return (
              <button
                key={subj.id}
                onClick={() => onSelectSubject(subj)}
                className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between cursor-pointer group ${
                  isSelected
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white border-orange-500 shadow-md shadow-orange-500/20'
                    : 'bg-white/60 hover:bg-white border-stone-200/80 text-stone-800 hover:border-orange-300'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-stone-100 border border-stone-200 group-hover:bg-orange-50'
                    }`}
                  >
                    {getSubjectIcon(subj.icon, subj.code)}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md uppercase font-mono ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-stone-200/70 text-stone-700'
                      }`}>
                        {subj.code}
                      </span>
                    </div>
                    <h3 className={`text-xs font-bold truncate mt-0.5 ${isSelected ? 'text-white' : 'text-stone-900'}`}>
                      {subj.name}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 ml-2">
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-600 border border-stone-200'
                    }`}
                  >
                    {probCount} bài
                  </span>
                  <ChevronRight
                    className={`w-4 h-4 transition-transform ${
                      isSelected ? 'text-white translate-x-0.5' : 'text-stone-300 group-hover:text-stone-500'
                    }`}
                  />
                </div>
              </button>
            );
          })
        ) : (
          <div className="py-8 text-center text-xs text-stone-400 italic">Không tìm thấy môn học nào.</div>
        )}
      </div>
    </aside>
  );
};
