import React from 'react';
import { useContestStore } from '../../stores/contestStore';
import type { Problem } from '../../stores/contestStore';
import { useAuthStore } from '../../stores/authStore';
import { CheckCircle2, XCircle, HelpCircle, PanelLeftClose } from 'lucide-react';

interface ProblemSelectorProps {
  problems: Problem[];
  activeProblem: Problem | null;
  onSelect: (id: string) => void;
  onCloseSelector?: () => void;
}

export const ProblemSelector: React.FC<ProblemSelectorProps> = ({
  problems,
  activeProblem,
  onSelect,
  onCloseSelector,
}) => {
  const { scoreboard, currentContest } = useContestStore();
  const { student } = useAuthStore();

  const getProblemStatus = (problemId: string) => {
    if (!student || !scoreboard) return { solved: false, score: 0, attempts: 0 };
    
    const record = scoreboard.find((entry) => entry.studentId === student.id);
    if (!record) return { solved: false, score: 0, attempts: 0 };

    const problemRecord = record.problems.find((p) => p.id === problemId);
    if (!problemRecord) return { solved: false, score: 0, attempts: 0 };

    return {
      solved: problemRecord.isSolved || problemRecord.bestScore === 100,
      score: problemRecord.bestScore || 0,
      attempts: problemRecord.attemptCount || 0,
    };
  };

  const getProblemLabel = (index: number) => {
    return String.fromCharCode(65 + index);
  };

  return (
    <div className="flex flex-col h-full light-glass-card border border-stone-200/80 rounded-xl overflow-hidden shadow-lg bg-white/70">
      <div className="p-4 border-b border-stone-200 bg-stone-50/50 flex-shrink-0 flex items-center justify-between">
        <h3 className="font-bold text-xs tracking-wider text-stone-700 uppercase">Danh sách đề thi</h3>
        {onCloseSelector && (
          <button
            onClick={onCloseSelector}
            className="p-1 hover:bg-stone-200/60 rounded text-stone-400 hover:text-stone-700 transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
            title="Ẩn danh sách đề thi"
          >
            <PanelLeftClose className="w-4.5 h-4.5 text-stone-500 hover:text-orange-500" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {problems.length === 0 ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="p-3.5 rounded-xl border border-stone-200 bg-white/50 flex items-center justify-between animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg student-skeleton-line shrink-0" />
                  <div className="space-y-2">
                    <div className="h-4 w-28 student-skeleton-line" />
                    <div className="h-3 w-36 student-skeleton-line" />
                  </div>
                </div>
                <div className="w-12 h-5 student-skeleton-line shrink-0" />
              </div>
            ))}
          </div>
        ) : (
          problems.map((prob, idx) => {
            const isActive = activeProblem?.id === prob.id;
            const status = getProblemStatus(prob.id);
            const isIcpc = currentContest?.scoringMode === 'ICPC';

            return (
              <button
                key={prob.id}
                onClick={() => onSelect(prob.id)}
                className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between transition-all cursor-pointer group ${
                  isActive
                    ? 'bg-orange-50/50 border-orange-500 text-stone-900 shadow-md ring-1 ring-orange-500/10'
                    : 'bg-white/80 border-stone-200 hover:bg-stone-50/50 hover:border-stone-300 text-stone-600 hover:text-stone-850 shadow-sm'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold font-mono text-sm border transition-all ${
                    isActive
                      ? 'bg-orange-500/10 border-orange-500 text-orange-600'
                      : 'bg-stone-50 border-stone-200 text-stone-700 group-hover:border-stone-300'
                  }`}>
                    {getProblemLabel(idx)}
                  </div>

                  <div className="space-y-0.5">
                    <p className={`text-sm line-clamp-1 leading-snug ${
                      isActive ? 'font-bold text-stone-900' : 'font-semibold text-stone-800 group-hover:text-stone-950'
                    }`}>{prob.title}</p>
                    <p className="text-[10px] text-stone-500 font-mono">
                      Limit: {prob.timeLimitMs}ms / {prob.memoryLimitMb}MB
                    </p>
                  </div>
                </div>

                <div>
                  {isIcpc ? (
                    status.solved ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : status.attempts > 0 ? (
                      <div className="flex items-center gap-1 text-[10px] text-red-700 font-bold bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                        <XCircle className="w-3 h-3 text-red-500" />
                        {status.attempts}
                      </div>
                    ) : (
                      <HelpCircle className="w-4 h-4 text-stone-300" />
                    )
                  ) : (
                    <div className={`text-[10px] font-mono font-bold px-2 py-0.5 border rounded-md ${
                      status.score === 100
                        ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                        : status.score > 0
                        ? 'text-amber-700 bg-amber-50 border border-amber-250'
                        : 'text-stone-600 bg-stone-100 border border-stone-200'
                    }`}>
                      {status.score}/100
                    </div>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
export default ProblemSelector;
