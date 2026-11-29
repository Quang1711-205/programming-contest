import React from 'react';
import type { Problem } from '../../stores/contestStore';
import { BookOpen, Clock, HardDrive, Award } from 'lucide-react';
import { renderMarkdownWithMath, useKatexReady } from '../../utils/mathRenderer';

interface ProblemDescriptionProps {
  problem: Problem | null;
}

export const ProblemDescription: React.FC<ProblemDescriptionProps> = ({ problem }) => {
  useKatexReady();
  if (!problem) {
    return (
      <div className="flex flex-col items-center justify-center h-full light-glass-card border border-stone-200/80 rounded-xl p-8 text-center text-stone-500 shadow-lg bg-white/70">
        <BookOpen className="w-12 h-12 text-stone-300 mb-3 animate-pulse" />
        <p className="text-sm font-semibold">Chọn một bài toán ở cột bên trái để xem chi tiết đề bài.</p>
      </div>
    );
  }

  const sampleTestCases = (problem.testCases || []).filter((t) => t.isSample);

  return (
    <div className="flex flex-col h-full light-glass-card border border-stone-200/80 rounded-xl overflow-hidden shadow-lg bg-white/70">
      <div className="p-4 border-b border-stone-200 bg-stone-50/50 space-y-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-stone-900 tracking-tight flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-orange-500" />
            {problem.title}
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="flex items-center gap-1 px-3 py-1 bg-white border border-stone-200 text-stone-600 rounded-lg font-mono shadow-sm">
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            Thời gian: {problem.timeLimitMs} ms
          </span>
          <span className="flex items-center gap-1 px-3 py-1 bg-white border border-stone-200 text-stone-600 rounded-lg font-mono shadow-sm">
            <HardDrive className="w-3.5 h-3.5 text-orange-500" />
            Bộ nhớ: {problem.memoryLimitMb} MB
          </span>
          <span className="flex items-center gap-1 px-3 py-1 bg-white border border-stone-200 text-stone-600 rounded-lg font-mono shadow-sm">
            <Award className="w-3.5 h-3.5 text-emerald-500" />
            Điểm tối đa: {problem.points || 100}
          </span>
        </div>
      </div>

      <div className="flex-grow overflow-y-auto p-5 text-sm text-stone-750 leading-relaxed scroll-smooth space-y-6">
        <div 
          className="space-y-4 markdown-rendered select-text"
          dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(problem.description) }}
        />

        {sampleTestCases.length > 0 && (
          <div className="space-y-4 border-t border-stone-200/80 pt-5 mt-6">
            <h3 className="font-extrabold text-xs text-stone-900 select-none uppercase tracking-wider">Ví dụ mẫu (Sample cases)</h3>
            
            {sampleTestCases.map((tc, index) => (
              <div key={tc.id || index} className="grid md:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1 flex flex-col">
                  <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wide">Input mẫu #{index + 1}</span>
                  <pre className="bg-stone-50 border border-stone-200 p-3 rounded-lg font-mono leading-relaxed overflow-x-auto shadow-inner select-all min-h-[60px] whitespace-pre-wrap text-stone-850">{tc.input}</pre>
                </div>
                <div className="space-y-1 flex flex-col">
                  <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wide">Output mẫu #{index + 1}</span>
                  <pre className="bg-stone-50 border border-stone-200 p-3 rounded-lg font-mono leading-relaxed overflow-x-auto shadow-inner select-all min-h-[60px] whitespace-pre-wrap text-stone-850">{tc.expectedOutput}</pre>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
export default ProblemDescription;
