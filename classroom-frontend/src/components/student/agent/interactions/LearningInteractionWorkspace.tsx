import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  SkipForward,
  Send,
  Loader2,
  Terminal,
  BookOpen,
  HelpCircle,
  Award,
  Zap,
  Copy,
  Check,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Code2,
} from 'lucide-react';
import type { LearningActivityDto, LearningEventDto } from '../types/agentWorkspace.types';

interface LearningInteractionWorkspaceProps {
  event: LearningEventDto;
  focusedActionId?: string | null;
  onSelectActionFilter?: (actionId: string | null) => void;
  onUpdateLifecycle: (
    activityId: string,
    payload: {
      lifecycleStatus?: 'pending' | 'in_progress' | 'answered' | 'completed' | 'skipped';
      currentStepIndex?: number;
      draftResponse?: any;
      challengeAnswer?: string;
    },
  ) => Promise<void>;
  onSubmitSocratic: (
    activityId: string,
    questionKey: string,
    questionText: string,
    answerText: string,
  ) => Promise<void>;
  onSubmitQuiz: (
    activityId: string,
    answers: Array<{ questionId: string; answerIndex: number }>,
  ) => Promise<void>;
}

const renderMathExpression = (mathStr: string, keyPrefix: string): React.ReactNode => {
  const clean = mathStr
    .replace(/\\le(q)?\b/g, '≤')
    .replace(/\\ge(q)?\b/g, '≥')
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\ne(q)?\b/g, '≠')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\pm\b/g, '±')
    .replace(/\\in\b/g, '∈')
    .replace(/\\notin\b/g, '∉')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\dots\b|\\cdots\b/g, '…')
    .replace(/\\left|\\right/g, '')
    .trim();

  const parts = clean.split(/(\^\{[^}]+\}|\^[0-9a-zA-Z+-]+|_\{[^}]+\}|_[0-9a-zA-Z+-]+)/g);

  return (
    <span
      key={keyPrefix}
      className="font-mono text-emerald-950 font-bold bg-emerald-100/90 border border-emerald-300/80 px-1.5 py-0.5 mx-0.5 rounded text-[11px] inline-flex items-center gap-0.5 tracking-tight align-baseline select-text shadow-2xs"
    >
      {parts.map((p, idx) => {
        if (p.startsWith('^')) {
          const exp = p.startsWith('^{') ? p.slice(2, -1) : p.slice(1);
          return (
            <sup key={idx} className="text-[9.5px] font-black leading-none">
              {exp}
            </sup>
          );
        }
        if (p.startsWith('_')) {
          const sub = p.startsWith('_{') ? p.slice(2, -1) : p.slice(1);
          return (
            <sub key={idx} className="text-[9.5px] font-black leading-none">
              {sub}
            </sub>
          );
        }
        return <span key={idx}>{p}</span>;
      })}
    </span>
  );
};

const renderRichInlineText = (text: string, keyPrefix: string): React.ReactNode => {
  if (!text) return null;

  const tokens = text.split(/(`[^`]+`|\$[^$]+\$|\*\*[^*]+\*\*)/g);

  return tokens.map((tok, i) => {
    const k = `${keyPrefix}_${i}`;

    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      const code = tok.slice(1, -1);
      return (
        <code
          key={k}
          className="font-mono text-[11px] font-bold px-1.5 py-0.5 mx-0.5 bg-stone-200/70 text-emerald-900 rounded border border-emerald-300/80 inline-block align-baseline select-text"
        >
          {code}
        </code>
      );
    }

    if (tok.startsWith('$') && tok.endsWith('$') && tok.length > 2) {
      const math = tok.slice(1, -1);
      return renderMathExpression(math, k);
    }

    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      const boldText = tok.slice(2, -2);
      return (
        <strong key={k} className="font-black text-stone-900 mx-0.5">
          {renderRichInlineText(boldText, `${k}_b`)}
        </strong>
      );
    }

    let processed = tok
      .replace(/\\le(q)?\b/g, '≤')
      .replace(/\\ge(q)?\b/g, '≥')
      .replace(/\\times\b/g, '×')
      .replace(/\\cdot\b/g, '·')
      .replace(/\\ne(q)?\b/g, '≠')
      .replace(/\\approx\b/g, '≈');

    if (/\b\d+\^[0-9a-zA-Z]+\b/.test(processed)) {
      const subTokens = processed.split(/(\b\d+\^[0-9a-zA-Z]+\b)/g);
      return (
        <span key={k}>
          {subTokens.map((st, j) => {
            const m = st.match(/^(\d+)\^([0-9a-zA-Z]+)$/);
            if (m) {
              return (
                <span key={`${k}_p_${j}`} className="font-mono font-bold mx-0.5">
                  {m[1]}
                  <sup className="text-[9.5px] font-black">{m[2]}</sup>
                </span>
              );
            }
            return st;
          })}
        </span>
      );
    }

    return <span key={k}>{processed}</span>;
  });
};

const renderPedagogicalBlock = (
  rawText: string,
  theme: 'emerald' | 'indigo' | 'amber' = 'emerald',
): React.ReactNode => {
  if (!rawText) return null;

  const normalized = rawText.replace(/\\n/g, '\n').trim();

  const hasNumberedPoints = /(?:^|\s)(?:[1-9]\.|\([1-9]\))\s+/.test(normalized);

  if (hasNumberedPoints) {
    const rawSegments = normalized
      .split(/(?=(?:^|\s)(?:[1-9]\.|\([1-9]\))\s+)/)
      .map((s) => s.trim())
      .filter(Boolean);

    const intro = !rawSegments[0]?.match(/^(?:[1-9]\.|\([1-9]\))\s+/) ? rawSegments[0] : null;
    const items = intro ? rawSegments.slice(1) : rawSegments;

    const badgeBg =
      theme === 'indigo'
        ? 'bg-indigo-100 text-indigo-900 border-indigo-200'
        : theme === 'amber'
          ? 'bg-amber-100 text-amber-900 border-amber-200'
          : 'bg-emerald-100 text-emerald-900 border-emerald-200';

    return (
      <div className="space-y-2 mt-1">
        {intro && (
          <p className="text-stone-800 m-0 leading-relaxed font-medium">
            {renderRichInlineText(intro, 'intro')}
          </p>
        )}
        <div className="space-y-2 pt-0.5">
          {items.map((item, idx) => {
            const matchIndex = item.match(/^([1-9]\.|\([1-9]\))\s+(.*)$/s);
            const indexLabel = matchIndex ? matchIndex[1] : `${idx + 1}.`;
            const contentBody = matchIndex ? matchIndex[2] : item;

            return (
              <div
                key={`item_${idx}`}
                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/80 border border-stone-200/70 shadow-2xs leading-relaxed"
              >
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono text-[10.5px] font-black shrink-0 border mt-0.5 ${badgeBg}`}
                >
                  {indexLabel}
                </span>
                <div className="text-stone-850 font-medium text-xs flex-1">
                  {renderRichInlineText(contentBody, `item_body_${idx}`)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const paragraphs = normalized.split(/\n+/).filter(Boolean);
  return (
    <div className="space-y-1.5 mt-0.5">
      {paragraphs.map((p, pIdx) => (
        <p key={`p_${pIdx}`} className="text-stone-800 m-0 leading-relaxed font-medium">
          {renderRichInlineText(p, `p_${pIdx}`)}
        </p>
      ))}
    </div>
  );
};

const formatCodeToStructuredLines = (rawCode: string): string[] => {
  if (!rawCode) return ['// (Chưa có mã nguồn minh họa)'];

  let text = rawCode
    .replace(/^```[a-zA-Z0-9_-]*\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .trim();

  if (!text) return ['// (Chưa có mã nguồn minh họa)'];

  const rawLines = text
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (rawLines.length >= 2) {
    let indent = 0;
    const result: string[] = [];
    rawLines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (line.startsWith('}') || line.startsWith(')')) {
        indent = Math.max(0, indent - 1);
      }
      result.push('    '.repeat(indent) + line);
      const opens = (line.match(/{/g) || []).length;
      const closes = (line.match(/}/g) || []).length;
      if (opens > closes) {
        indent += opens - closes;
      }
    });
    return result.length > 0 ? result : rawLines;
  }

  let expanded = '';
  let inQuotes = false;
  let quoteChar = '';
  let parenDepth = 0;
  let inForLoop = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const prev = text[i - 1];

    if ((ch === '"' || ch === "'") && prev !== '\\') {
      if (!inQuotes) {
        inQuotes = true;
        quoteChar = ch;
      } else if (ch === quoteChar) {
        inQuotes = false;
      }
    }

    if (!inQuotes) {
      if (ch === '(') parenDepth++;
      if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);

      if (ch === 'f' && text.slice(i, i + 3) === 'for' && /\W/.test(text[i + 3] || '')) {
        inForLoop = true;
      }
      if (inForLoop && ch === ')' && parenDepth === 0) {
        inForLoop = false;
      }

      if (ch === '{') {
        expanded += ' {\n';
        continue;
      } else if (ch === '}') {
        expanded += '\n}\n';
        continue;
      } else if (ch === ';' && !inForLoop) {
        expanded += ';\n';
        continue;
      }
    }

    expanded += ch;
  }

  let indentLevel = 0;
  const resultLines: string[] = [];

  expanded.split('\n').forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;

    if (line.startsWith('}') || line.startsWith(']')) {
      indentLevel = Math.max(0, indentLevel - 1);
    }

    resultLines.push('    '.repeat(indentLevel) + line);

    if (line.endsWith('{') || (line.includes('{') && !line.includes('}'))) {
      indentLevel++;
    }
  });

  return resultLines.length > 0 ? resultLines : [text];
};

const StructuredCodeViewer: React.FC<{
  code: string;
  title?: string;
  copyKey: string;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
  accentColor?: 'emerald' | 'rose' | 'indigo';
}> = ({
  code,
  title = 'Cấu trúc minh họa chuẩn',
  copyKey,
  copiedKey,
  onCopy,
  accentColor = 'emerald',
}) => {
  const lines = useMemo(() => formatCodeToStructuredLines(code), [code]);
  const formattedCodeText = useMemo(() => lines.join('\n'), [lines]);

  const iconColor =
    accentColor === 'rose'
      ? 'text-rose-600'
      : accentColor === 'indigo'
        ? 'text-indigo-600'
        : 'text-emerald-600';

  return (
    <div className="rounded-xl overflow-hidden border border-stone-200/90 bg-white shadow-2xs">
      <div className="px-3.5 py-1.5 bg-stone-150/80 border-b border-stone-200 flex items-center justify-between text-[11px] text-stone-700 font-mono font-semibold">
        <div className="flex items-center gap-1.5">
          <Code2 className={`w-3.5 h-3.5 ${iconColor}`} />
          <span>{title}</span>
          <span className="text-[10px] text-stone-500 bg-stone-200/70 px-1.5 py-0.2 rounded font-mono font-bold">
            {lines.length} dòng
          </span>
        </div>
        <button
          type="button"
          onClick={() => onCopy(formattedCodeText, copyKey)}
          className="text-stone-600 hover:text-stone-900 hover:bg-stone-200/80 px-2 py-0.5 rounded transition flex items-center gap-1 text-[10.5px] bg-white border border-stone-300/80 cursor-pointer shadow-2xs font-sans font-medium"
          title="Sao chép toàn bộ mã nguồn"
        >
          {copiedKey === copyKey ? (
            <>
              <Check className="w-3 h-3 text-emerald-600" />
              <span className="text-emerald-700 font-bold">Đã chép</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3 text-stone-400" />
              <span>Sao chép</span>
            </>
          )}
        </button>
      </div>

      <div className="overflow-x-auto max-h-80 bg-stone-50/50 font-mono text-[11.5px] leading-relaxed">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((lineText, idx) => (
              <tr key={idx} className="hover:bg-stone-100/60 transition-colors">
                <td className="w-9 select-none py-0.5 pr-2.5 pl-2 text-right text-[10.5px] font-mono font-bold text-stone-400 border-r border-stone-200/80 bg-stone-100/60 align-top">
                  {idx + 1}
                </td>
                <td className="py-0.5 px-3 text-stone-850 font-medium whitespace-pre leading-relaxed font-mono select-text">
                  {lineText || ' '}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const LearningInteractionWorkspace: React.FC<LearningInteractionWorkspaceProps> = ({
  event,
  focusedActionId = null,
  onSelectActionFilter,
  onUpdateLifecycle,
  onSubmitSocratic,
  onSubmitQuiz,
}) => {
  const activities: LearningActivityDto[] = useMemo(() => {
    const raw = event.activities || [];
    const ACTION_ORDER: Record<string, number> = { A1: 1, A2: 2, A3: 3, A4: 4, A5: 5, A6: 6 };
    return [...raw].sort(
      (a, b) => (ACTION_ORDER[a.actionId] ?? 99) - (ACTION_ORDER[b.actionId] ?? 99),
    );
  }, [event.activities]);
  const [localFilter, setLocalFilter] = useState<string | null>(null);
  const activeFilter = focusedActionId !== undefined ? focusedActionId : localFilter;
  const handleFilterChange = (actionId: string | null) => {
    setLocalFilter(actionId);
    onSelectActionFilter?.(actionId);
  };

  const visibleActivities = activeFilter
    ? activities.filter((a) => a.actionId === activeFilter)
    : activities;

  const [socraticDrafts, setSocraticDrafts] = useState<Record<string, string>>({});
  const [activeSocraticStep, setActiveSocraticStep] = useState<Record<string, number>>({});
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [quizSelections, setQuizSelections] = useState<Record<string, Record<string, number>>>({});
  const [quizError, setQuizError] = useState<Record<string, string>>({});
  const [challengeDrafts, setChallengeDrafts] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (codeText: string, key: string) => {
    if (!codeText) return;
    navigator.clipboard.writeText(codeText);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getStatusBadge = (status: LearningActivityDto['status']) => {
    switch (status) {
      case 'completed':
      case 'answered':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCircle2 className="w-3 h-3" />
            Đã hoàn thành
          </span>
        );
      case 'in_progress':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-black bg-indigo-100 text-indigo-800 border border-indigo-300">
            <Clock className="w-3 h-3" />
            Đang thực hiện
          </span>
        );
      case 'skipped':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-stone-200 text-stone-700 border border-stone-300">
            <SkipForward className="w-3 h-3" />
            Đã tạm bỏ qua
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
            Chờ tương tác
          </span>
        );
    }
  };

  const completedCount = activities.filter(
    (a) => a.status === 'completed' || a.status === 'answered',
  ).length;

  return (
    <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-3 flex-wrap bg-gradient-to-r from-emerald-50/40 via-white to-white">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-stone-900 uppercase tracking-wide m-0">
                Bàn Học Tập & Tương Tác Sư Phạm
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                Hoàn thành {completedCount}/{activities.length} hoạt động
              </span>
            </div>
            <p className="text-xs text-stone-500 m-0 mt-0.5">
              Thực hiện từng bước hướng dẫn của Hệ thống cho Sự kiện #{event.eventIndex} để nắm vững bản chất và khắc phục lỗi
            </p>
          </div>
        </div>

        {activities.length > 1 && (
          <div className="flex items-center gap-1.5 p-1 bg-stone-100 rounded-xl border border-stone-200/80 flex-wrap">
            <button
              type="button"
              onClick={() => handleFilterChange(null)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer border-none transition ${
                !activeFilter
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'bg-transparent text-stone-600 hover:text-stone-900'
              }`}
            >
              Tất cả ({activities.length})
            </button>
            {activities.map((act) => {
              const isDone = act.status === 'completed' || act.status === 'answered';
              const isSelected = activeFilter === act.actionId;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => handleFilterChange(act.actionId)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer border-none transition flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'bg-transparent text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <span>{act.actionId}</span>
                  {isDone && (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-emerald-600'}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-5 bg-stone-50/40 space-y-5">
        {activities.length === 0 ? (
          event.hasAgentAnalysis === false ? (
            <div className="p-6 rounded-2xl bg-stone-100/80 border border-stone-200 text-center space-y-2.5">
              <Clock className="w-8 h-8 text-stone-500 mx-auto" />
              <h4 className="text-sm font-black text-stone-800 m-0">
                Bản ghi nộp bài lịch sử #{event.eventIndex} — Không có dữ liệu từ AI Agent
              </h4>
              <p className="text-xs text-stone-600 m-0 max-w-xl mx-auto leading-relaxed">
                Hệ thống đã đồng bộ đầy đủ kết quả chấm bài (<strong>{event.verdict}</strong> · {event.passedCases}/{event.totalCases} test cases · {event.score}/100 điểm), mã nguồn và số liệu thống kê của lần nộp này. Tại thời điểm nộp bài này, không có dữ liệu phân tích hoặc hoạt động tương tác từ AI Agent.
              </p>
              {event.compilerLog && (
                <div className="mt-3 text-left max-w-2xl mx-auto space-y-1.5">
                  <div className="text-[11px] font-bold text-stone-600">
                    Nhật ký hệ thống chấm bài ghi nhận ở lần nộp #{event.eventIndex}:
                  </div>
                  <div className="rounded-xl overflow-hidden border border-stone-200/90 bg-stone-100/90 shadow-2xs">
                    <pre className="p-3 text-stone-800 font-mono text-[11px] overflow-x-auto max-h-40 leading-relaxed m-0 font-medium bg-stone-50/70 select-text">
                      <code>{event.compilerLog}</code>
                    </pre>
                  </div>
                </div>
              )}
            </div>
          ) : event.verdict === 'AC' || event.verdict === 'ACCEPTED' ? (
            <div className="p-6 rounded-2xl bg-emerald-50/60 border border-emerald-200 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <h4 className="text-sm font-black text-emerald-950 m-0">
                Bài nộp đã đạt yêu cầu — Không có hoạt động bắt buộc
              </h4>
              <p className="text-xs text-emerald-800 m-0 max-w-xl mx-auto">
                Bài nộp của bạn đã đạt kết quả tốt và không phát sinh rủi ro cần can thiệp. Hãy tiếp tục thử sức với các bài tập tiếp theo!
              </p>
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-stone-100/80 border border-stone-200 text-center space-y-2">
              <Clock className="w-8 h-8 text-stone-500 mx-auto" />
              <h4 className="text-sm font-black text-stone-800 m-0">
                Không có hoạt động tương tác được mở ở sự kiện này
              </h4>
              <p className="text-xs text-stone-600 m-0 max-w-xl mx-auto">
                Sự kiện #{event.eventIndex} không có hoạt động tương tác sư phạm được kích hoạt.
              </p>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {visibleActivities.map((act) => {
              const colSpan = 'lg:col-span-12';

              if (act.actionId === 'A1') {
                const hintText = act.content?.hint || act.content?.message || act.content?.feedback || '';
                return (
                  <div
                    key={act.id}
                    className={`${colSpan} bg-white rounded-2xl border border-sky-200/90 p-5 shadow-2xs space-y-3.5`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-sky-600 text-white font-black text-xs flex items-center justify-center">
                          A1
                        </span>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-stone-900 uppercase m-0">
                            {act.title}
                          </h4>
                          <span className="text-[11px] text-stone-500">{act.progressSummary}</span>
                        </div>
                      </div>
                      {getStatusBadge(act.status)}
                    </div>

                    <div className="p-4 rounded-xl bg-sky-50/60 border border-sky-100 text-xs text-stone-800 leading-relaxed font-medium">
                      {hintText}
                    </div>

                    {act.content?.targetLines && (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900 bg-sky-100/60 px-3 py-1.5 rounded-lg border border-sky-200">
                        <Terminal className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                        <span>Vùng mã nguồn cần kiểm tra: {act.content.targetLines}</span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-stone-100 flex items-center justify-end gap-2">
                      {act.status !== 'completed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateLifecycle(act.id, { lifecycleStatus: 'skipped' })}
                            className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 text-xs font-bold cursor-pointer border-none transition"
                          >
                            Bỏ qua
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateLifecycle(act.id, { lifecycleStatus: 'completed' })}
                            className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer border-none transition"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã hiểu gợi ý</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              }

              if (act.actionId === 'A2') {
                const codeExample = (act.content?.example || act.content?.syntaxAnatomy || '').replace(/\\n/g, '\n');
                return (
                  <div
                    key={act.id}
                    className={`${colSpan} bg-white rounded-2xl border border-emerald-200/90 p-5 shadow-2xs space-y-3.5`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white font-black text-xs flex items-center justify-center">
                          A2
                        </span>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-stone-900 uppercase m-0">
                            {renderRichInlineText(act.content?.concept || act.title, 'a2_concept')}
                          </h4>
                          <span className="text-[11px] text-emerald-700 font-medium">
                            Kiến thức nền tảng & quy tắc cốt lõi gắn với bài tập
                          </span>
                        </div>
                      </div>
                      {getStatusBadge(act.status)}
                    </div>

                    <div className="space-y-3 text-xs">
                      {act.content?.explanation && (
                        <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/90 text-stone-800 leading-relaxed font-medium">
                          <strong className="text-emerald-950 font-black block mb-1 uppercase text-[10.5px]">
                            <BookOpen className="w-3.5 h-3.5 inline mr-1" />
                            1. Quy tắc cốt lõi:
                          </strong>
                          {renderPedagogicalBlock(act.content.explanation, 'emerald')}
                        </div>
                      )}

                      {act.content?.compilerMechanics && (
                        <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/80 text-stone-800 leading-relaxed font-medium">
                          <strong className="text-indigo-950 font-black block mb-1 uppercase text-[10.5px]">
                            2. Cơ chế thực thi & Kiểm thử:
                          </strong>
                          {renderPedagogicalBlock(act.content.compilerMechanics, 'indigo')}
                        </div>
                      )}

                      {act.content?.commonPitfalls && (
                        <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 text-stone-800 leading-relaxed font-medium">
                          <strong className="text-amber-950 font-black block mb-1 uppercase text-[10.5px]">
                            <BookOpen className="w-3.5 h-3.5 inline mr-1" />
                            3. Cạm bẫy thường gặp & lưu ý:
                          </strong>
                          {renderPedagogicalBlock(act.content.commonPitfalls, 'amber')}
                        </div>
                      )}

                      {codeExample && (
                        <StructuredCodeViewer
                          code={codeExample}
                          title="Cấu trúc minh họa chuẩn"
                          copyKey={`a2_${act.id}`}
                          copiedKey={copiedKey}
                          onCopy={handleCopy}
                          accentColor="emerald"
                        />
                      )}
                    </div>

                    <div className="pt-2 border-t border-stone-100 flex items-center justify-end gap-2">
                      {act.status !== 'completed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateLifecycle(act.id, { lifecycleStatus: 'in_progress' })}
                            className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold cursor-pointer border-none transition"
                          >
                            Lưu đọc sau
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateLifecycle(act.id, { lifecycleStatus: 'completed' })}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer border-none transition"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Hoàn thành ôn tập</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              }

              if (act.actionId === 'A3') {
                const questions: string[] = Array.isArray(act.content?.questions)
                  ? act.content.questions
                  : [];
                const totalQ = questions.length || 1;
                const savedAnswers = act.userResponse?.socraticAnswers || {};
                const currentIdx = Math.min(
                  totalQ - 1,
                  activeSocraticStep[act.id] ?? act.currentStepIndex ?? 0,
                );
                const qKey = `q_${currentIdx + 1}`;
                const currentQText = questions[currentIdx] || 'Hãy phân tích nguyên nhân kết quả hiện tại của bạn?';
                const currentSaved = savedAnswers[qKey];
                const draftKey = `${act.id}_${qKey}`;
                const draftVal =
                  socraticDrafts[draftKey] !== undefined
                    ? socraticDrafts[draftKey]
                    : currentSaved?.answer || '';

                return (
                  <div
                    key={act.id}
                    className={`${colSpan} bg-white rounded-2xl border border-amber-200/90 p-5 shadow-2xs space-y-4`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-amber-500 text-white font-black text-xs flex items-center justify-center">
                          A3
                        </span>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-stone-900 uppercase m-0">
                            {act.title}
                          </h4>
                          <span className="text-[11px] text-amber-800 font-bold">
                            Câu hỏi {currentIdx + 1}/{totalQ} · Hội thoại dẫn dắt từng bước
                          </span>
                        </div>
                      </div>
                      {getStatusBadge(act.status)}
                    </div>

                    {totalQ > 1 && (
                      <div className="flex items-center justify-between gap-2 bg-stone-50 px-3 py-2 rounded-xl border border-stone-200/80">
                        <div className="flex items-center gap-1.5">
                          {questions.map((_, idx) => {
                            const key = `q_${idx + 1}`;
                            const isDone = Boolean(savedAnswers[key]);
                            const isCurrent = idx === currentIdx;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  setActiveSocraticStep((prev) => ({ ...prev, [act.id]: idx }))
                                }
                                className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer border transition ${
                                  isCurrent
                                    ? 'bg-amber-600 text-white border-amber-700'
                                    : isDone
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                                }`}
                              >
                                Câu {idx + 1} {isDone && '✓'}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={currentIdx <= 0}
                            onClick={() =>
                              setActiveSocraticStep((prev) => ({
                                ...prev,
                                [act.id]: Math.max(0, currentIdx - 1),
                              }))
                            }
                            className="p-1 rounded-lg bg-white border border-stone-200 text-stone-600 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={currentIdx >= totalQ - 1}
                            onClick={() =>
                              setActiveSocraticStep((prev) => ({
                                ...prev,
                                [act.id]: Math.min(totalQ - 1, currentIdx + 1),
                              }))
                            }
                            className="p-1 rounded-lg bg-white border border-stone-200 text-stone-600 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <HelpCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <p className="text-xs sm:text-sm font-extrabold text-stone-900 m-0 leading-relaxed">
                          {currentQText}
                        </p>
                      </div>

                      <textarea
                        rows={3}
                        value={draftVal}
                        onChange={(e) =>
                          setSocraticDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                        }
                        placeholder="Nhập suy luận của bạn cho câu hỏi này..."
                        className="w-full rounded-xl border border-stone-300 bg-white p-3 text-xs text-stone-900 focus:outline-none focus:border-amber-600 transition resize-none font-medium"
                      />

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateLifecycle(act.id, {
                                lifecycleStatus: 'skipped',
                                currentStepIndex: currentIdx,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-white hover:bg-stone-100 text-stone-600 text-xs font-bold border border-stone-200 cursor-pointer transition"
                          >
                            Bỏ qua câu hỏi
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateLifecycle(act.id, {
                                lifecycleStatus: 'in_progress',
                                currentStepIndex: currentIdx,
                                draftResponse: draftVal,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-white hover:bg-stone-100 text-stone-700 text-xs font-bold border border-stone-200 cursor-pointer transition"
                          >
                            Lưu làm tiếp sau
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={!draftVal.trim() || submittingKey === draftKey}
                          onClick={async () => {
                            try {
                              setSubmittingKey(draftKey);
                              await onSubmitSocratic(act.id, qKey, currentQText, draftVal.trim());
                            } finally {
                              setSubmittingKey(null);
                            }
                          }}
                          className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer border-none transition shadow-2xs"
                        >
                          {submittingKey === draftKey ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Đang phân tích...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" />
                              <span>Gửi câu trả lời</span>
                            </>
                          )}
                        </button>
                      </div>

                      {currentSaved && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-black text-emerald-900 uppercase text-[10.5px] flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                              Phản hồi từ Hệ thống:
                            </span>
                            <span className="px-2 py-0.5 rounded bg-emerald-200/80 text-emerald-950 font-black text-[10px]">
                              {currentSaved.verdict === 'CORRECT'
                                ? 'Chính xác'
                                : currentSaved.verdict === 'PARTIALLY_CORRECT'
                                  ? 'Đúng một phần'
                                  : 'Cần suy nghĩ thêm'}
                            </span>
                          </div>
                          <p className="text-stone-800 m-0 leading-relaxed font-medium">
                            {currentSaved.feedback}
                          </p>
                          {currentSaved.guidance && (
                            <p className="text-emerald-900 font-bold m-0 pt-1">
                              💡 {currentSaved.guidance}
                            </p>
                          )}
                          {currentIdx < totalQ - 1 && (
                            <div className="pt-2 flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveSocraticStep((prev) => ({
                                    ...prev,
                                    [act.id]: currentIdx + 1,
                                  }))
                                }
                                className="px-3 py-1 rounded-lg bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer border-none"
                              >
                                <span>Sang câu hỏi {currentIdx + 2}/{totalQ}</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              if (act.actionId === 'A4') {
                const quizItems: any[] = Array.isArray(act.content?.items) ? act.content.items : [];
                const feedbackList: any[] = Array.isArray(act.userResponse?.feedback)
                  ? act.userResponse.feedback
                  : [];
                const savedAnsMap: Record<string, number> = {};
                if (Array.isArray(act.userResponse?.answers)) {
                  act.userResponse.answers.forEach((a: any) => {
                    if (a.questionId && typeof a.answerIndex === 'number') {
                      savedAnsMap[a.questionId] = a.answerIndex;
                    }
                  });
                }
                const currentSelectMap = {
                  ...savedAnsMap,
                  ...(quizSelections[act.id] || {}),
                };

                return (
                  <div
                    key={act.id}
                    className={`${colSpan} bg-white rounded-2xl border border-purple-200/90 p-5 shadow-2xs space-y-4`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-purple-600 text-white font-black text-xs flex items-center justify-center">
                          A4
                        </span>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-stone-900 uppercase m-0">
                            {act.title}
                          </h4>
                          <span className="text-[11px] text-purple-700 font-bold">
                            {act.progressSummary}
                            {act.attemptsCount > 0 ? ` · Số lần thử: ${act.attemptsCount}` : ''}
                          </span>
                        </div>
                      </div>
                      {getStatusBadge(act.status)}
                    </div>

                    {act.content?.reflectionPrompt && (
                      <div className="p-3 rounded-xl bg-purple-50/60 border border-purple-200 text-xs text-purple-950 font-bold">
                        🤔 {act.content.reflectionPrompt}
                      </div>
                    )}

                    <div className="space-y-3">
                      {quizItems.map((qItem: any, qIdx: number) => {
                        const qId = qItem.id || `q_${qIdx + 1}`;
                        const selectedIdx = currentSelectMap[qId];
                        const fb = feedbackList.find((f) => f.questionId === qId);

                        return (
                          <div
                            key={qId}
                            className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2.5"
                          >
                            <p className="text-xs font-extrabold text-stone-900 m-0">
                              Câu {qIdx + 1}: {qItem.question}
                            </p>

                            <div className="space-y-1.5">
                              {(qItem.options || []).map((opt: string, optIdx: number) => {
                                const isSelected = selectedIdx === optIdx;
                                const isCorrectOpt = fb && fb.correctAnswerIndex === optIdx;
                                const isWrongSelected = fb && isSelected && !fb.isCorrect;

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    onClick={() => {
                                      setQuizSelections((prev) => ({
                                        ...prev,
                                        [act.id]: {
                                          ...(prev[act.id] || {}),
                                          [qId]: optIdx,
                                        },
                                      }));
                                      setQuizError((prev) => ({ ...prev, [act.id]: '' }));
                                    }}
                                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium border transition flex items-center justify-between gap-2 cursor-pointer ${
                                      isCorrectOpt
                                        ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold'
                                        : isWrongSelected
                                          ? 'bg-rose-50 border-rose-400 text-rose-950 font-bold'
                                          : isSelected
                                            ? 'bg-purple-100 border-purple-400 text-purple-950 font-bold'
                                            : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-100'
                                    }`}
                                  >
                                    <span>
                                      {String.fromCharCode(65 + optIdx)}. {opt}
                                    </span>
                                    {isCorrectOpt && (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {fb && fb.explanation && (
                              <div
                                className={`p-2.5 rounded-lg text-xs leading-relaxed ${
                                  fb.isCorrect
                                    ? 'bg-emerald-50/80 text-emerald-950 border border-emerald-200'
                                    : 'bg-amber-50/80 text-amber-950 border border-amber-200'
                                }`}
                              >
                                <strong>Giải thích: </strong>
                                {fb.explanation}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {quizError[act.id] && (
                      <p className="text-xs text-rose-600 font-bold m-0">{quizError[act.id]}</p>
                    )}

                    <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onUpdateLifecycle(act.id, { lifecycleStatus: 'skipped' })}
                        className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 text-xs font-bold border-none cursor-pointer transition"
                      >
                        Làm sau / Bỏ qua
                      </button>

                      <button
                        type="button"
                        disabled={submittingKey === act.id}
                        onClick={async () => {
                          const answersPayload = quizItems
                            .map((qItem: any, qIdx: number) => {
                              const qId = qItem.id || `q_${qIdx + 1}`;
                              return {
                                questionId: qId,
                                answerIndex: currentSelectMap[qId],
                              };
                            })
                            .filter((a) => typeof a.answerIndex === 'number');

                          if (answersPayload.length < quizItems.length) {
                            setQuizError((prev) => ({
                              ...prev,
                              [act.id]: 'Vui lòng chọn phương án cho tất cả câu hỏi trước khi nộp.',
                            }));
                            return;
                          }

                          try {
                            setSubmittingKey(act.id);
                            await onSubmitQuiz(act.id, answersPayload);
                          } finally {
                            setSubmittingKey(null);
                          }
                        }}
                        className="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 border-none cursor-pointer transition"
                      >
                        {submittingKey === act.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang chấm...</span>
                          </>
                        ) : (
                          <>
                            <Award className="w-3.5 h-3.5" />
                            <span>{act.quizScore !== null && act.quizScore !== undefined ? 'Nộp làm lại Quiz' : 'Nộp kiểm tra Quiz'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              }

              if (act.actionId === 'A5') {
                const exampleCode = (
                  act.content?.annotatedCode ||
                  act.content?.exampleCode ||
                  ''
                ).replace(/\\n/g, '\n');

                return (
                  <div
                    key={act.id}
                    className={`${colSpan} bg-white rounded-2xl border border-rose-200/90 p-5 shadow-2xs space-y-3.5`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-rose-600 text-white font-black text-xs flex items-center justify-center">
                          A5
                        </span>
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-stone-900 uppercase m-0">
                            {act.content?.similarProblemTitle || act.title}
                          </h4>
                          <span className="text-[11px] text-rose-700 font-bold">
                            Bài mẫu tương tự dễ hơn cùng kỹ năng (Không tiết lộ lời giải bài hiện tại)
                          </span>
                        </div>
                      </div>
                      {getStatusBadge(act.status)}
                    </div>

                    <div className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200/70 text-xs text-stone-800 leading-relaxed font-medium whitespace-pre-line">
                      {act.content?.walkthroughExplanation}
                    </div>

                    {exampleCode && (
                      <StructuredCodeViewer
                        code={exampleCode}
                        title="worked_example.cpp"
                        copyKey={`a5_${act.id}`}
                        copiedKey={copiedKey}
                        onCopy={handleCopy}
                        accentColor="rose"
                      />
                    )}

                    <div className="pt-2 border-t border-stone-100 flex justify-end gap-2">
                      {act.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => onUpdateLifecycle(act.id, { lifecycleStatus: 'completed' })}
                          className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 border-none cursor-pointer transition"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Đã nắm rõ bài mẫu</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const challengeVal =
                challengeDrafts[act.id] !== undefined
                  ? challengeDrafts[act.id]
                  : act.userResponse?.challengeAnswer || '';

              return (
                <div
                  key={act.id}
                  className={`${colSpan} bg-white rounded-2xl border border-indigo-300 p-5 shadow-2xs space-y-4`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-xl bg-indigo-700 text-white font-black text-xs flex items-center justify-center">
                        A6
                      </span>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-stone-900 uppercase m-0">
                          {act.content?.challengeTitle || act.title}
                        </h4>
                        <span className="text-[11px] text-indigo-700 font-bold flex items-center gap-1">
                          <Zap className="w-3 h-3" />
                          Thử thách nâng cao & Phân tích độ phức tạp thuật toán
                        </span>
                      </div>
                    </div>
                    {getStatusBadge(act.status)}
                  </div>

                  <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2 text-xs text-stone-800 leading-relaxed">
                    <p className="m-0 font-medium">{act.content?.scenarioDescription}</p>
                    <p className="m-0 font-extrabold text-indigo-950">
                      🎯 Câu hỏi thử thách: {act.content?.complexityQuestion}
                    </p>
                    {act.content?.edgeCasePrompt && (
                      <p className="m-0 text-stone-700">
                        🔬 <strong>Trường hợp biên cực hạn:</strong> {act.content.edgeCasePrompt}
                      </p>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={challengeVal}
                    onChange={(e) =>
                      setChallengeDrafts((prev) => ({ ...prev, [act.id]: e.target.value }))
                    }
                    placeholder="Viết phân tích độ phức tạp hoặc ý tưởng tối ưu hóa của bạn..."
                    className="w-full rounded-xl border border-stone-300 bg-white p-3 text-xs text-stone-900 focus:outline-none focus:border-indigo-600 transition resize-none font-medium"
                  />

                  {act.userResponse?.challengeFeedback && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 font-medium">
                      <strong className="block font-black uppercase text-[10.5px] mb-0.5">
                        Phản hồi Thử thách:
                      </strong>
                      {act.userResponse.challengeFeedback}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateLifecycle(act.id, { lifecycleStatus: 'skipped' })}
                      className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 text-xs font-bold border-none cursor-pointer"
                    >
                      Tạm bỏ qua
                    </button>
                    <button
                      type="button"
                      disabled={!challengeVal.trim()}
                      onClick={() =>
                        onUpdateLifecycle(act.id, {
                          lifecycleStatus: 'completed',
                          challengeAnswer: challengeVal.trim(),
                        })
                      }
                      className="px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 border-none cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Gửi giải pháp tối ưu</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

