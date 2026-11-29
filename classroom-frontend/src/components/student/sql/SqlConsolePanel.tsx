import React, { useState } from 'react';
import { SqlResultTable } from './SqlResultTable';
import { SqlSubmissionHistoryCard } from './SqlSubmissionHistoryCard';
import { Terminal, History, Play, Send, Loader2, Eye, X } from 'lucide-react';

interface SqlSubmissionItem {
  id: string;
  code: string;
  language: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  createdAt: string;
  result?: {
    success: boolean;
    verdict: string;
    score: number;
    passedCases: number;
    totalCases: number;
    runtimeMs: number;
    detailedLogs?: string;
  };
}

interface SqlConsolePanelProps {
  activeTab: 'console' | 'submissions';
  onSelectTab: (tab: 'console' | 'submissions') => void;
  onRun: () => void;
  onSubmit: () => void;
  isRunning: boolean;
  isSubmitting: boolean;
  runResult: {
    success: boolean;
    columns: string[];
    rows: any[][];
    error?: string;
    runtimeMs?: number;
  } | null;
  submissions: SqlSubmissionItem[];
  layout: 'split' | 'expand-editor' | 'expand-console';
}

export const SqlConsolePanel: React.FC<SqlConsolePanelProps> = ({
  activeTab,
  onSelectTab,
  onRun,
  onSubmit,
  isRunning,
  isSubmitting,
  runResult,
  submissions,
  layout,
}) => {
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);

  return (
    <div
      className={`${
        layout === 'expand-editor'
          ? 'h-11 flex-shrink-0 overflow-hidden'
          : layout === 'expand-console'
          ? 'flex-grow flex-1 min-h-0'
          : 'h-72 flex-shrink-0'
      } bg-white border border-stone-200 rounded-xl shadow-md flex flex-col`}
    >
      <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/50 px-4 flex-shrink-0">
        <div className="flex gap-2">
          <button
            onClick={() => onSelectTab('console')}
            className={`py-3 px-4 text-xs font-semibold tracking-wider border-b-2 flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'console'
                ? 'border-sky-600 text-sky-700'
                : 'border-transparent text-stone-500 hover:text-stone-850'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>KẾT QUẢ CHẠY THỬ (CONSOLE)</span>
          </button>
          <button
            onClick={() => onSelectTab('submissions')}
            className={`py-3 px-4 text-xs font-semibold tracking-wider border-b-2 flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'submissions'
                ? 'border-sky-600 text-sky-700'
                : 'border-transparent text-stone-500 hover:text-stone-850'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>LỊCH SỬ NỘP BÀI ({submissions.length})</span>
          </button>
        </div>

        <div className="flex gap-2 py-2">
          <button
            disabled={isRunning || isSubmitting}
            onClick={onRun}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 border border-stone-300 disabled:opacity-50 text-stone-800 rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95 shadow-sm"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-sky-600 text-sky-600" />
            )}
            <span>Chạy thử</span>
          </button>

          <button
            disabled={isRunning || isSubmitting}
            onClick={onSubmit}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:opacity-95 text-white disabled:opacity-40 disabled:pointer-events-none rounded-xl text-xs font-black cursor-pointer transition-all active:scale-95 shadow-md shadow-sky-600/20"
          >
            {isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5 fill-white text-white" />
            )}
            <span>Nộp bài chấm điểm</span>
          </button>
        </div>
      </div>

      <div className={`flex-grow min-h-0 bg-stone-50/10 p-4 overflow-y-auto ${layout === 'expand-editor' ? 'hidden' : ''}`}>
        {activeTab === 'console' ? (
          runResult ? (
            <SqlResultTable
              columns={runResult.columns || []}
              rows={runResult.rows || []}
              error={runResult.error}
              runtimeMs={runResult.runtimeMs}
              loading={isRunning}
            />
          ) : (
            <div className="py-10 text-center text-stone-400 text-xs italic">
              Viết câu lệnh SQL và bấm nút <strong className="text-sky-700">"Chạy thử"</strong> để thực thi trên SQLite sandbox ảo.
            </div>
          )
        ) : (
          <div className="space-y-2.5 text-left font-sans">
            {submissions.map((sub) => {
              const isExpanded = expandedSubId === sub.id;
              const hasResult = sub.status === 'COMPLETED' && sub.result;

              return (
                <div key={sub.id} className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-2xs">
                  <div
                    onClick={() => setExpandedSubId(isExpanded ? null : sub.id)}
                    className="p-3 flex items-center justify-between cursor-pointer hover:bg-stone-50 transition-colors select-none text-xs"
                  >
                    <div className="flex items-center gap-4">
                      {sub.status === 'PENDING' || sub.status === 'PROCESSING' ? (
                        <span className="flex items-center gap-1.5 text-sky-600 font-bold uppercase animate-pulse">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Đang chấm SQL...
                        </span>
                      ) : sub.result?.success ? (
                        <span className="px-2.5 py-0.5 border border-emerald-250 bg-emerald-50 text-emerald-700 rounded-lg font-extrabold uppercase font-mono">
                          ACCEPTED (AC)
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 border border-red-200 bg-red-50 text-red-700 rounded-lg font-extrabold uppercase font-mono">
                          {sub.result?.verdict || 'FAILED'}
                        </span>
                      )}

                      <span className="text-stone-500 font-mono">
                        {new Date(sub.createdAt).toLocaleTimeString()}
                      </span>
                      <span className="text-stone-500 font-bold uppercase font-mono">SQL</span>
                    </div>

                    <div className="flex items-center gap-3 font-semibold">
                      {hasResult && (
                        <span className="text-stone-850">
                          Điểm: <strong className="text-orange-600">{sub.result?.score}/100</strong>
                        </span>
                      )}
                      {isExpanded ? <X className="w-4 h-4 text-stone-400" /> : <Eye className="w-4 h-4 text-stone-400" />}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-stone-200 bg-stone-50/50 p-4">
                      <SqlSubmissionHistoryCard submission={sub} />
                    </div>
                  )}
                </div>
              );
            })}

            {submissions.length === 0 && (
              <div className="text-center py-10 text-stone-400 text-xs italic">
                Bạn chưa nộp bài giải SQL nào cho bài tập này.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
