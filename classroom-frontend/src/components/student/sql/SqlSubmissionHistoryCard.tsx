import React from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Clock, Award, Code2, Database, Bot, ThumbsUp, Lightbulb } from 'lucide-react';

interface SqlSubmissionHistoryCardProps {
  submission: {
    id: string;
    code: string;
    language: string;
    status: string;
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
  };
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

export const SqlSubmissionHistoryCard: React.FC<SqlSubmissionHistoryCardProps> = ({ submission }) => {
  const result = submission.result;
  if (!result) return null;

  const isAc = result.verdict === 'ACCEPTED' || result.success;
  const isWa = result.verdict === 'WRONG_ANSWER';
  const isSyntaxError = result.verdict === 'SYNTAX_ERROR' || result.verdict === 'COMPILE_ERROR';

  const { judgeLines, aiOverview, aiStrengths, aiImprovements } = parseSqlLogs(result.detailedLogs);

  return (
    <div className="space-y-3.5 text-xs text-stone-800 font-sans">
      <div
        className={`p-3.5 rounded-2xl border flex items-center justify-between shadow-2xs ${
          isAc
            ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
            : isSyntaxError
            ? 'bg-amber-50/90 border-amber-200 text-amber-900'
            : 'bg-rose-50/90 border-rose-200 text-rose-900'
        }`}
      >
        <div className="flex items-center gap-3">
          {isAc ? (
            <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          ) : isSyntaxError ? (
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <AlertTriangle className="w-5 h-5" />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <XCircle className="w-5 h-5" />
            </div>
          )}

          <div>
            <h4 className="font-extrabold text-xs uppercase tracking-wide">
              {isAc
                ? 'Chấm bài SQL thành công (ACCEPTED)'
                : isSyntaxError
                ? 'Lỗi cú pháp câu lệnh SQL'
                : 'Kết quả truy vấn chưa chính xác (WRONG ANSWER)'}
            </h4>
            <p className="text-[11px] opacity-80 mt-0.5 font-medium">
              {isAc
                ? 'Mã nguồn SQL thực thi chính xác và khớp hoàn toàn với kết quả đáp án mẫu.'
                : isSyntaxError
                ? 'Cú pháp câu lệnh SQL không hợp lệ hoặc thiếu tên bảng/cột.'
                : 'Kết quả bảng dữ liệu trả về chưa khớp với bảng đáp án mẫu.'}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span
            className={`text-sm font-black font-mono px-3 py-1 rounded-xl border ${
              isAc
                ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                : 'bg-rose-100 border-rose-300 text-rose-800'
            }`}
          >
            {result.score}/100 ĐIỂM
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-2xs flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 border border-sky-100">
            <Clock className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="text-[10px] text-stone-400 font-bold uppercase block">Thời gian thực thi</span>
            <span className="text-xs font-black text-stone-900 font-mono">{result.runtimeMs} ms</span>
          </div>
        </div>

        <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-2xs flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 border border-orange-100">
            <Award className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="text-[10px] text-stone-400 font-bold uppercase block">Điểm bài tập</span>
            <span className="text-xs font-black text-orange-600 font-mono">{result.score} điểm</span>
          </div>
        </div>

        <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-2xs flex items-center gap-2.5 col-span-2 sm:col-span-1">
          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100">
            <Database className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="text-[10px] text-stone-400 font-bold uppercase block">Kiểm tra kết quả</span>
            <span className={`text-xs font-black font-mono ${isAc ? 'text-emerald-600' : 'text-rose-600'}`}>
              {isAc ? 'Khớp đáp án mẫu' : 'Sai kết quả'}
            </span>
          </div>
        </div>
      </div>

      {judgeLines.length > 0 && (
        <div className="p-3.5 bg-emerald-50/80 border border-emerald-200/90 rounded-2xl space-y-1.5">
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
          <span>Mã nguồn SQL đã nộp:</span>
        </div>
        <pre className="p-3.5 bg-stone-100 border border-stone-200/80 text-stone-800 rounded-xl font-mono text-[11px] font-semibold leading-relaxed overflow-x-auto select-all shadow-2xs">
          {submission.code}
        </pre>
      </div>
    </div>
  );
};
