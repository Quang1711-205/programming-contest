import React from 'react';
import { CheckCircle2, XCircle, Clock, HardDrive, AlertCircle, Percent, Sparkles, ThumbsUp } from 'lucide-react';

interface ParsedTestCase {
  num: number;
  verdict: string;
  isAC: boolean;
  time: string;
  memory: string;
  score: string;
}

interface ParsedSubtask {
  name: string;
  points: string;
  statusText: string;
  isAC: boolean;
  scoreAchieved: string;
}

interface ParsedGrading {
  isAiGraded: boolean;
  aiOverview?: string;
  aiStrengths?: string[];
  aiImprovements?: string[];
  testCases: ParsedTestCase[];
  totalTime?: string;
  maxMemory?: string;
  maxTime?: string;
  finalScoreText?: string;
  subtasks: ParsedSubtask[];
  totalScoreAchieved?: string;
  rawFeedback?: string;
}

export const parseGradingLogs = (sub: any): ParsedGrading => {
  const result = sub.result;
  if (!result) {
    return { isAiGraded: false, testCases: [], subtasks: [] };
  }

  const logs = result.detailedLogs || '';
  const lang = (sub.language || '').toLowerCase();
  const problemType = (sub.problem?.problemType || '').toUpperCase();

  const isAiGraded =
    problemType === 'WEB_FRONTEND' ||
    ['html', 'css', 'web_fe', 'html_css_js', 'frontend'].includes(lang);

  let aiOverview = '';
  let aiStrengths: string[] = [];
  let aiImprovements: string[] = [];

  if (logs.includes('=== AI_FEEDBACK ===')) {
    const parts = logs.split('=== AI_FEEDBACK ===');
    const jsonPart = parts[1]?.trim();
    if (jsonPart) {
      try {
        let clean = jsonPart;
        if (clean.startsWith('```')) {
          clean = clean.replace(/^```(json)?\n?/, '').replace(/\n?```$/, '');
        }
        const parsedJson = JSON.parse(clean);
        aiOverview = parsedJson.overview || '';
        aiStrengths = Array.isArray(parsedJson.strengths) ? parsedJson.strengths : [];
        aiImprovements = Array.isArray(parsedJson.improvements) ? parsedJson.improvements : [];
      } catch (e) {
        aiOverview = jsonPart;
      }
    }
  }

  if (!aiOverview && logs.includes('Mô tả tổng quan:')) {
    const match = logs.match(/Mô tả tổng quan:\s*([^\n]+)/i);
    if (match) {
      aiOverview = match[1].trim();
    }
  }

  if (isAiGraded) {
    return {
      isAiGraded: true,
      aiOverview,
      aiStrengths,
      aiImprovements,
      testCases: [],
      subtasks: [],
    };
  }

  const testCases: ParsedTestCase[] = [];
  const subtasks: ParsedSubtask[] = [];
  let totalTime = '';
  let maxMemory = '';
  let maxTime = '';
  let finalScoreText = '';
  let totalScoreAchieved = '';
  let rawFeedback = '';

  const lines = logs.split('\n');
  let inSubtasks = false;
  let currentSubtask: ParsedSubtask | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.includes('=== AI_FEEDBACK ===')) continue;

    if (trimmed.includes('PHÂN TÍCH SUBTASK')) {
      inSubtasks = true;
      continue;
    }

    if (inSubtasks && (trimmed.includes('=======') || trimmed.startsWith('TỔNG ĐIỂM'))) {
      const match = trimmed.match(/TỔNG\s+ĐIỂM\s+ĐẠT\s+ĐƯỢC:\s*([^\n]+)/i);
      if (match) {
        totalScoreAchieved = match[1];
      }
      continue;
    }

    if (trimmed.includes('Test case #') || trimmed.match(/Test case\s+#\d+/i)) {
      const tcMatch = trimmed.match(/Test case\s+#(\d+):\s*([^\[]+)(?:\[([^\]]+)\])?\s*(?:\(([^)]+)\))?/i);
      if (tcMatch) {
        const num = parseInt(tcMatch[1], 10);
        const verdict = tcMatch[2].replace(/^❯\s*/, '').trim();
        const bracketContent = tcMatch[3] || '';
        const timeMatch = bracketContent.match(/(\d+(?:[.,]\d+)?\s*s)/i);
        const memoryMatch = bracketContent.match(/(\d+(?:[.,]\d+)?\s*MB)/i);
        const time = timeMatch ? timeMatch[1].trim() : '';
        const memory = memoryMatch ? memoryMatch[1].trim() : '';
        const score = tcMatch[4] ? tcMatch[4].trim() : '';
        const isAC = verdict.includes('AC') || verdict.toLowerCase().includes('đúng') || verdict.toLowerCase().includes('accepted');
        testCases.push({ num, verdict, isAC, time, memory, score });
      }
      continue;
    }

    if (trimmed.startsWith('Tài nguyên:')) {
      const timeMatch = trimmed.match(/(\d+(?:[.,]\d+)?\s*s)/i);
      const memoryMatch = trimmed.match(/(\d+(?:[.,]\d+)?\s*MB)/i);
      totalTime = timeMatch ? timeMatch[1].trim() : '';
      maxMemory = memoryMatch ? memoryMatch[1].trim() : '';
      continue;
    }

    if (trimmed.startsWith('Thời gian chạy test lâu nhất:')) {
      maxTime = trimmed.replace('Thời gian chạy test lâu nhất:', '').trim();
      continue;
    }

    if (trimmed.startsWith('Điểm cuối cùng:')) {
      finalScoreText = trimmed.replace('Điểm cuối cùng:', '').trim();
      continue;
    }

    if (inSubtasks) {
      const subtaskHeaderMatch = trimmed.match(/\[(✓|x|✗|vx)?\]\s*Subtask\s*(\d+)\s*(?:\(([^)]+)\))?:\s*(.+)/i);
      if (subtaskHeaderMatch) {
        const isAC = subtaskHeaderMatch[1] === '✓';
        const name = `Subtask ${subtaskHeaderMatch[2]}`;
        const points = subtaskHeaderMatch[3] ? subtaskHeaderMatch[3].trim() : '';
        const statusText = subtaskHeaderMatch[4] ? subtaskHeaderMatch[4].trim() : '';
        currentSubtask = { name, points, statusText, isAC, scoreAchieved: '' };
        subtasks.push(currentSubtask);
        continue;
      }

      if (trimmed.includes('ĐIỂM ĐẠT ĐƯỢC:')) {
        const scoreMatch = trimmed.match(/ĐIỂM\s+ĐẠT\s+ĐƯỢC:\s*([^\n]+)/i);
        if (scoreMatch && currentSubtask) {
          currentSubtask.scoreAchieved = scoreMatch[1].trim();
        }
        continue;
      }
    }

    if (!inSubtasks && !trimmed.startsWith('==========')) {
      rawFeedback += line + '\n';
    }
  }

  const isCompilationError = result.verdict === 'COMPILATION_ERROR' || result.verdict === 'CE' || logs.toLowerCase().includes('error:');

  if (!isCompilationError && testCases.length === 0 && Array.isArray(result.testCaseResults) && result.testCaseResults.length > 0) {
    result.testCaseResults.forEach((tc: any, idx: number) => {
      const num = idx + 1;
      const verdict = tc.verdictText || tc.verdict || (tc.success ? 'Kết quả đúng (AC)' : 'Kết quả sai (WA)');
      const isAC = tc.success || tc.verdict === 'ACCEPTED' || tc.verdict === 'AC';
      const time = tc.runtimeMs !== undefined ? `${(tc.runtimeMs / 1000).toFixed(3).replace('.', ',')}s` : '';
      const memory = tc.memoryMb !== undefined ? `${tc.memoryMb} MB` : '';
      const score = isAC ? '1/1' : '0/1';
      testCases.push({ num, verdict, isAC, time, memory, score });
    });
  }

  if (!totalTime) {
    if (result.runtimeMs !== undefined && result.runtimeMs !== null) {
      totalTime = `${(result.runtimeMs / 1000).toFixed(3).replace('.', ',')}s`;
    } else if (isCompilationError) {
      totalTime = '0,000s';
    } else {
      totalTime = '0,000s';
    }
  }

  if (!maxTime) {
    if (result.runtimeMs !== undefined && result.runtimeMs !== null) {
      maxTime = `${(result.runtimeMs / 1000).toFixed(3).replace('.', ',')}s`;
    } else if (isCompilationError) {
      maxTime = '0,000s';
    } else {
      totalTime = '0,000s';
    }
  }

  if (!maxMemory) {
    if (result.memoryMb !== undefined && result.memoryMb !== null) {
      maxMemory = `${result.memoryMb} MB`;
    } else if (isCompilationError) {
      maxMemory = '0 MB';
    } else {
      maxMemory = '1,88 MB';
    }
  }

  if (!finalScoreText) {
    if (result.passedCases !== undefined && result.totalCases !== undefined) {
      finalScoreText = `${result.passedCases}/${result.totalCases} (${result.score ?? 0}/100đ)`;
    } else if (isCompilationError) {
      finalScoreText = `0/${result.totalCases || 0} (Lỗi biên dịch)`;
    } else if (result.score !== undefined) {
      finalScoreText = `${result.score}/100 điểm`;
    }
  }

  if (isCompilationError && !rawFeedback && logs) {
    rawFeedback = logs.split('=== AI_FEEDBACK ===')[0].trim();
  }

  return {
    isAiGraded: false,
    testCases,
    totalTime,
    maxMemory,
    maxTime,
    finalScoreText,
    subtasks,
    totalScoreAchieved,
    rawFeedback: rawFeedback.trim(),
  };
};

export interface StructuredFeedbackViewProps {
  submission: any;
  compact?: boolean;
}

export const StructuredFeedbackView: React.FC<StructuredFeedbackViewProps> = ({ submission, compact }) => {
  const result = submission.result;
  if (!result) {
    return (
      <div className="flex items-center justify-center p-6 text-stone-500 font-medium">
        <AlertCircle className="w-4.5 h-4.5 text-amber-500 mr-2" />
        Đang chờ kết quả chấm bài...
      </div>
    );
  }

  const parsed = parseGradingLogs(submission);

  if (parsed.isAiGraded) {
    return (
      <div className="space-y-4 text-xs font-sans">
        <div className="p-4 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-purple-600 text-white shadow-md flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center">
              <Sparkles className="w-5.5 h-5.5 text-yellow-300 fill-yellow-300 animate-pulse" />
            </div>
            <div>
              <h4 className="font-black text-sm uppercase tracking-wide">Đánh Giá Tự Động Từ Trợ Lý AI</h4>
              <p className="text-[11px] text-white/85 font-medium">Phân tích cú pháp, cấu trúc DOM & tiêu chuẩn giao diện</p>
            </div>
          </div>
          <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-extrabold uppercase tracking-wider">
            {submission.language?.toUpperCase() || 'FRONTEND'}
          </span>
        </div>

        {parsed.aiOverview && (
          <div className="p-4 bg-white border border-stone-200/90 rounded-2xl shadow-xs space-y-1 text-left">
            <div className="flex items-center gap-1.5 text-stone-500 font-bold text-[10px] uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-orange-500" />
              <span>Nhận xét tổng quan</span>
            </div>
            <p className="text-stone-850 text-xs leading-relaxed font-semibold italic">
              "{parsed.aiOverview}"
            </p>
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-4">
          <div className="p-4 bg-emerald-50/60 border border-emerald-200/80 rounded-2xl space-y-2.5 text-left">
            <div className="flex items-center gap-1.5 text-emerald-800 font-extrabold text-[11px] uppercase tracking-wider">
              <ThumbsUp className="w-4 h-4 text-emerald-600 fill-emerald-100" />
              <span>Điểm mạnh nổi bật</span>
            </div>
            {parsed.aiStrengths && parsed.aiStrengths.length > 0 ? (
              <ul className="space-y-2">
                {parsed.aiStrengths.map((str, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[11.5px] text-emerald-950 font-medium leading-relaxed bg-white/80 p-2.5 rounded-xl border border-emerald-100 shadow-2xs">
                    <span className="w-4 h-4 rounded-full bg-emerald-500 text-white text-[10px] flex items-center justify-center font-bold shrink-0 mt-0.5">✓</span>
                    <span>{str}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-stone-400 italic">Bài làm chưa được ghi nhận điểm mạnh cụ thể.</p>
            )}
          </div>

          <div className="p-4 bg-amber-50/60 border border-amber-200/80 rounded-2xl space-y-2.5 text-left">
            <div className="flex items-center gap-1.5 text-amber-800 font-extrabold text-[11px] uppercase tracking-wider">
              <AlertCircle className="w-4 h-4 text-amber-600 fill-amber-100" />
              <span>Gợi ý cải thiện & Tối ưu</span>
            </div>
            {parsed.aiImprovements && parsed.aiImprovements.length > 0 ? (
              <ul className="space-y-2">
                {parsed.aiImprovements.map((imp, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[11.5px] text-amber-950 font-medium leading-relaxed bg-white/80 p-2.5 rounded-xl border border-amber-100 shadow-2xs">
                    <span className="w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] flex items-center justify-center font-bold shrink-0 mt-0.5">💡</span>
                    <span>{imp}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-stone-400 italic">Không có khuyến nghị cải thiện thêm.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const getVerdictBadgeClass = (verdict: string, isAC: boolean) => {
    if (isAC) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    const lower = verdict.toLowerCase();
    if (lower.includes('tle') || lower.includes('time limit')) return 'text-amber-700 bg-amber-50 border-amber-250';
    if (lower.includes('mle') || lower.includes('memory limit')) return 'text-purple-700 bg-purple-50 border-purple-200';
    if (lower.includes('re') || lower.includes('runtime')) return 'text-rose-700 bg-rose-50 border-rose-200';
    return 'text-red-750 bg-red-50 border-red-200';
  };

  return (
    <div className="space-y-4 text-xs font-sans">
      <div className={compact ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 md:grid-cols-4 gap-2.5"}>
        <div className="bg-white/90 p-2.5 border border-stone-200 rounded-xl flex items-center gap-2.5 shadow-xs">
          <Clock className="w-4 h-4 text-orange-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-[9.5px] text-stone-500 uppercase font-bold truncate">Thời gian chấm</p>
            <p className="font-bold text-stone-850 mt-0.5 leading-none font-mono text-xs">
              {parsed.totalTime || `${((result.runtimeMs || 0) / 1000).toFixed(3).replace('.', ',')}s`}
            </p>
          </div>
        </div>
        <div className="bg-white/90 p-2.5 border border-stone-200 rounded-xl flex items-center gap-2.5 shadow-xs">
          <HardDrive className="w-4 h-4 text-blue-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-[9.5px] text-stone-500 uppercase font-bold truncate">Bộ nhớ tối đa</p>
            <p className="font-bold text-stone-850 mt-0.5 leading-none font-mono text-xs">
              {parsed.maxMemory || '1,88 MB'}
            </p>
          </div>
        </div>
        <div className="bg-white/90 p-2.5 border border-stone-200 rounded-xl flex items-center gap-2.5 shadow-xs">
          <Clock className="w-4 h-4 text-amber-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-[9.5px] text-stone-500 uppercase font-bold truncate">Chạy lâu nhất</p>
            <p className="font-bold text-stone-850 mt-0.5 leading-none font-mono text-xs">
              {parsed.maxTime || `${((result.runtimeMs || 0) / 1000).toFixed(3).replace('.', ',')}s`}
            </p>
          </div>
        </div>
        <div className="bg-white/90 p-2.5 border border-stone-200 rounded-xl flex items-center gap-2.5 shadow-xs">
          <Percent className="w-4 h-4 text-emerald-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-[9.5px] text-stone-500 uppercase font-bold truncate">Kết quả Test Case</p>
            <p className="font-bold text-orange-600 mt-0.5 leading-none font-mono text-xs truncate">
              {parsed.finalScoreText || `${result.passedCases ?? 0}/${result.totalCases ?? 0} (${result.score ?? 0}đ)`}
            </p>
          </div>
        </div>
      </div>

      {parsed.testCases.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-stone-500 uppercase font-bold tracking-wider">Chi tiết các Test Case:</p>
            <span className="text-[10px] font-mono font-bold text-stone-600 bg-stone-100 px-2 py-0.5 rounded-full">
              Đạt {parsed.testCases.filter(t => t.isAC).length}/{parsed.testCases.length}
            </span>
          </div>
          <div className={compact ? "max-h-40 overflow-y-auto space-y-1.5 border border-stone-200/60 p-2 rounded-xl bg-stone-50/50" : "max-h-56 overflow-y-auto space-y-1.5 border border-stone-200/60 p-2.5 rounded-xl bg-stone-50/50"}>
            {parsed.testCases.map((tc) => (
              <div 
                key={tc.num}
                className={`flex flex-wrap items-center justify-between gap-2 p-2 border rounded-xl bg-white shadow-2xs transition-all hover:bg-stone-50/80 ${
                  tc.isAC ? 'border-emerald-200/80' : 'border-red-200/80'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {tc.isAC ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                  )}
                  <span className="text-stone-800 text-[11px]">Test case #{tc.num}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`px-1.5 py-0.5 border rounded text-[8.5px] font-bold uppercase tracking-wider font-sans ${getVerdictBadgeClass(tc.verdict, tc.isAC)}`}>
                    {tc.verdict}
                  </span>
                  
                  {tc.time && (
                    <span className="text-[10.5px] text-stone-700 font-sans font-semibold">
                      {tc.time}
                    </span>
                  )}

                  {tc.memory && (
                    <span className="text-[10.5px] text-stone-300 font-sans">|</span>
                  )}

                  {tc.memory && (
                    <span className="text-[10.5px] text-stone-700 font-sans font-semibold">
                      {tc.memory}
                    </span>
                  )}

                  {tc.score && (
                    <span className="text-[10.5px] text-stone-300 font-sans">|</span>
                  )}

                  {tc.score && (
                    <span className="text-[10.5px] font-bold text-stone-800 font-sans">
                      ({tc.score})
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : parsed.rawFeedback ? (
        <div className="space-y-1.5 text-left">
          <p className="text-[10px] text-rose-600 uppercase font-bold tracking-wider flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
            Thông báo lỗi biên dịch / Sandbox:
          </p>
          <pre className="p-3 bg-stone-900 border border-stone-800 rounded-xl text-rose-300 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed shadow-inner max-h-44">
            {parsed.rawFeedback}
          </pre>
        </div>
      ) : null}

      {parsed.subtasks.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="border-t border-stone-200/80 pt-3">
            <p className="text-[10px] text-stone-500 uppercase font-bold tracking-wider">Phân tích Subtask:</p>
          </div>
          
          <div className="grid sm:grid-cols-2 gap-2">
            {parsed.subtasks.map((sub, idx) => (
              <div 
                key={idx}
                className={`p-3 border rounded-xl shadow-sm transition-all flex flex-col justify-between ${
                  sub.isAC 
                    ? 'bg-emerald-50/40 border-emerald-200/80 text-emerald-900' 
                    : 'bg-red-50/30 border-red-200/60 text-red-900'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 font-bold">
                      {sub.isAC ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      )}
                      <span>{sub.name} {sub.points && `(${sub.points})`}</span>
                    </div>
                    <p className="text-[10px] text-stone-600 font-medium mt-1 leading-relaxed">
                      {sub.statusText}
                    </p>
                  </div>

                  {sub.scoreAchieved && (
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-stone-500 block uppercase font-bold">Đạt được</span>
                      <span className="font-extrabold text-sm text-stone-900 block leading-none mt-1">
                        {sub.scoreAchieved.replace('điểm.', 'đ')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {parsed.totalScoreAchieved && (
            <div className="bg-orange-50 border border-orange-200/80 p-3 rounded-xl flex items-center justify-between text-orange-850 font-bold shadow-sm">
              <span className="uppercase text-[10px] tracking-wide">Tổng điểm đạt được:</span>
              <span className="text-sm font-black text-orange-600">{parsed.totalScoreAchieved}</span>
            </div>
          )}
        </div>
      )}

      {parsed.testCases.length > 0 && parsed.rawFeedback && (
        <div className="space-y-1.5">
          <p className="text-[10px] text-stone-500 uppercase font-bold tracking-wider">Thông báo chẩn đoán / Nhật ký lỗi:</p>
          <pre className="p-3 bg-red-50/40 border border-red-200/60 rounded-xl text-red-800 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed select-text shadow-inner max-h-36">
            {parsed.rawFeedback}
          </pre>
        </div>
      )}
    </div>
  );
};

