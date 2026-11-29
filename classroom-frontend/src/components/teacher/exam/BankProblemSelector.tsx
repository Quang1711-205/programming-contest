import React from 'react';
import { CheckSquare, Square } from 'lucide-react';

interface BankProblemSelectorProps {
  subject: any;
  subjectProblems: any[];
  examQuestions: any[];
  onToggleProblem: (prob: any) => void;
}

export const BankProblemSelector: React.FC<BankProblemSelectorProps> = ({
  subject,
  subjectProblems,
  examQuestions,
  onToggleProblem,
}) => {
  return (
    <div className="space-y-3 pt-1 text-xs">
      <label className="font-bold text-stone-800 block">
        Chọn bài tập từ Ngân hàng môn {subject?.code}:
      </label>

      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {subjectProblems.length > 0 ? (
          subjectProblems.map((prob) => {
            const isAdded = examQuestions.some(
              (q) => q.type === 'BANK_PRACTICE' && q.problemId === prob.id
            );
            return (
              <div
                key={prob.id}
                onClick={() => onToggleProblem(prob)}
                className={`p-3 rounded-xl border flex items-center justify-between transition-all cursor-pointer select-none ${
                  isAdded
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                    : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-2.5 truncate">
                  {isAdded ? (
                    <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-stone-400 shrink-0" />
                  )}
                  <span className="truncate">{prob.title}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {prob.problemType || 'ALGO'}
                  </span>
                </div>
              </div>
            );
          })
        ) : (
          <div className="p-6 text-center text-stone-400 italic bg-stone-50 rounded-2xl border border-dashed border-stone-200">
            Chưa có bài tập nào trong Ngân hàng bài tập môn này.
          </div>
        )}
      </div>
    </div>
  );
};
