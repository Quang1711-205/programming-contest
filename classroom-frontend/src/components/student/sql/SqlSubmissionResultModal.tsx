import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Sparkles, Clock, Award, X, History, ArrowRight, Bot, ThumbsUp, Lightbulb, Code2 } from 'lucide-react';

interface SqlSubmissionResultModalProps {
  submission: {
    id: string;
    code: string;
    status: string;
    result?: {
      success: boolean;
      verdict: string;
      score: number;
      runtimeMs: number;
      detailedLogs?: string;
    };
  } | null;
  onClose: () => void;
  onViewHistory: () => void;
  onOpenAiHint?: () => void;
}

function parseSqlLogs(raw?: string) {
  if (!raw) return { judgeLines: [] };
  const parts = raw.split('=== AI_FEEDBACK ===');
  const judgeLines = parts[0]
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('==='));

  let aiOverview: string | undefined;
  let aiStrengths: string[] | undefined;
  let aiImprovements: string[] | undefined;

  if (parts.length > 1) {
    try {
      const parsed = JSON.parse(parts[1].trim());
      aiOverview = parsed.overview;
      if (Array.isArray(parsed.strengths)) aiStrengths = parsed.strengths;
      if (Array.isArray(parsed.improvements)) aiImprovements = parsed.improvements;
    } catch {
      aiOverview = parts[1].trim();
    }
  }

  return { judgeLines, aiOverview, aiStrengths, aiImprovements };
}

export const SqlSubmissionResultModal: React.FC<SqlSubmissionResultModalProps> = ({
  submission,
  onClose,
  onViewHistory,
  onOpenAiHint,
}) => {
  if (!submission || !submission.result) return null;

  const result = submission.result;
  const isAc = result.verdict === 'ACCEPTED' || result.success;
  const isSyntaxError = result.verdict === 'SYNTAX_ERROR' || result.verdict === 'COMPILE_ERROR';

  const { judgeLines, aiOverview, aiStrengths, aiImprovements } = parseSqlLogs(result.detailedLogs);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-stone-200 shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden text-left font-sans animate-in zoom-in-95 duration-200">
        
        <div className="p-5 pb-4 border-b border-stone-200/80 bg-stone-50/70 relative flex items-start justify-between shrink-0">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs border ${
                isAc
                  ? 'bg-emerald-500 text-white border-emerald-400 shadow-emerald-500/20'
                  : isSyntaxError
                  ? 'bg-amber-500 text-white border-amber-400 shadow-amber-500/20'
                  : 'bg-rose-500 text-white border-rose-400 shadow-rose-500/20'
              }`}
            >
              {isAc ? (
                <Sparkles className="w-5 h-5 animate-pulse" />
              ) : isSyntaxError ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <XCircle className="w-5 h-5" />
              )}
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    isAc
                      ? 'bg-emerald-100/90 text-emerald-800 border-emerald-250'
                      : isSyntaxError
                      ? 'bg-amber-100/90 text-amber-800 border-amber-250'
                      : 'bg-rose-100/90 text-rose-800 border-rose-250'
                  }`}
                >
                  {isAc ? '🏆 ACCEPTED • 100/100 ĐIỂM' : isSyntaxError ? '⚠️ CÚ PHÁP KHÔNG HỢP LỆ' : '❌ SAI KẾT QUẢ TRUY VẤN'}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-stone-900 tracking-tight leading-tight">
                Kết quả chấm bài SQL
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-700 p-1.5 rounded-full hover:bg-stone-200/60 transition-all cursor-pointer border-none bg-transparent"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-2xl flex items-center justify-between shadow-2xs">
              <div>
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Điểm bài làm</span>
                <span className={`text-xl font-black font-mono ${isAc ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {result.score}/100
                </span>
              </div>
              <Award className={`w-6 h-6 ${isAc ? 'text-emerald-500' : 'text-rose-400'}`} />
            </div>

            <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-2xl flex items-center justify-between shadow-2xs">
              <div>
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Thời gian chạy</span>
                <span className="text-xl font-black text-stone-900 font-mono">
                  {result.runtimeMs} ms
                </span>
              </div>
              <Clock className="w-6 h-6 text-sky-500" />
            </div>
          </div>

          {judgeLines.length > 0 && (
            <div className="p-3.5 bg-emerald-50/80 border border-emerald-200/90 rounded-2xl space-y-2">
              <span className="text-[10.5px] font-extrabold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Nhật ký thực thi hệ thống</span>
              </span>
              <ul className="space-y-1 pl-1">
                {judgeLines.map((line, idx) => (
                  <li key={idx} className="text-xs font-semibold text-emerald-950 flex items-start gap-2">
                    <span className="text-emerald-600 font-bold">•</span>
                    <span>{line.replace(/^[✓-]\s*/, '')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(aiOverview || (aiStrengths && aiStrengths.length > 0) || (aiImprovements && aiImprovements.length > 0)) && (
            <div className="space-y-3 p-4 bg-gradient-to-br from-indigo-50/90 via-sky-50/70 to-purple-50/90 border border-indigo-200/90 text-indigo-950 rounded-2xl shadow-sm">
              <div className="flex items-center justify-between border-b border-indigo-200/70 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-2xs">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                  <span className="font-black text-xs uppercase tracking-wider text-indigo-900">
                    AI Mentor Đánh Giá & Gợi Ý
                  </span>
                </div>
                <span className="text-[9.5px] font-extrabold bg-indigo-200/80 text-indigo-800 px-2 py-0.5 rounded-full border border-indigo-300/80">
                  CodeAdapt AI
                </span>
              </div>

              {aiOverview && (
                <p className="text-xs font-medium text-indigo-950 leading-relaxed italic bg-white/90 p-3 rounded-xl border border-indigo-200/80 shadow-2xs">
                  "{aiOverview}"
                </p>
              )}

              {aiStrengths && aiStrengths.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10.5px] font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                    <ThumbsUp className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Ưu điểm câu lệnh SQL của bạn:</span>
                  </span>
                  <div className="space-y-1.5 pl-1">
                    {aiStrengths.map((str, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-[11.5px] text-emerald-950 font-semibold bg-emerald-50/90 p-2 rounded-lg border border-emerald-200/80">
                        <span className="text-emerald-600 font-bold shrink-0">✓</span>
                        <span>{str}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {aiImprovements && aiImprovements.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-indigo-200/70">
                  <span className="text-[10.5px] font-extrabold text-sky-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-sky-600" />
                    <span>Gợi ý tối ưu & Mẹo thực tế:</span>
                  </span>
                  <div className="space-y-1.5 pl-1">
                    {aiImprovements.map((imp, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-[11.5px] text-sky-950 font-semibold bg-sky-50/90 p-2 rounded-lg border border-sky-200/80">
                        <span className="text-sky-600 font-bold shrink-0">💡</span>
                        <span>{imp}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-stone-500 uppercase">
              <Code2 className="w-3.5 h-3.5 text-stone-400" />
              <span>Mã SQL đã nộp:</span>
            </div>
            <pre className="p-3 bg-stone-100 border border-stone-200/80 text-stone-800 rounded-xl font-mono text-[11px] max-h-32 overflow-y-auto leading-relaxed font-semibold shadow-2xs">
              {submission.code}
            </pre>
          </div>
        </div>

        <div className="p-4 bg-stone-50 border-t border-stone-200/80 flex flex-col sm:flex-row gap-2.5 justify-end shrink-0">
          {onOpenAiHint && (
            <button
              onClick={() => {
                onOpenAiHint();
                onClose();
              }}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 shadow-md"
            >
              <Sparkles className="w-3.5 h-3.5 text-yellow-300 animate-pulse" />
              <span>🤖 Nhờ AI Gợi Ý (AI Hint)</span>
            </button>
          )}

          <button
            onClick={() => {
              onViewHistory();
              onClose();
            }}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-stone-100 border border-stone-300 text-stone-800 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-xs"
          >
            <History className="w-3.5 h-3.5 text-stone-500" />
            <span>Xem lịch sử nộp bài</span>
          </button>

          <button
            onClick={onClose}
            className={`flex items-center justify-center gap-2 px-5 py-2.5 text-white rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 shadow-md ${
              isAc
                ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                : 'bg-stone-900 hover:bg-stone-800 shadow-stone-900/20'
            }`}
          >
            <span>{isAc ? 'Tiếp tục làm bài' : 'Đóng & Thử lại'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
