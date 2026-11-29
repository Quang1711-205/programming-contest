import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '../../../services/api';
import {
  BookOpen,
  X,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  HelpCircle,
  Send,
  MessageSquare,
  AlertCircle,
  Check,
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Lightbulb,
  Cpu,
  ShieldCheck,
  Layers,
  Info,
  Copy,
  Target,
  History,
  ChevronDown,
} from 'lucide-react';

export interface NoteHistorySummary {
  id: string;
  version: number;
  title: string;
  summary?: string;
  createdAt: string;
  isLatest: boolean;
  totalItems: number;
  answeredCount: number;
  correctMcqCount: number;
}

interface TheoryItemDto {
  id: string;
  type: 'MCQ' | 'SOCRATIC';
  orderIndex: number;
  question: string;
  options?: string[] | null;
  purpose?: string | null;
  correctIndex?: number;
  explanation?: string;
  userResponse?: {
    id: string;
    selectedIndex?: number;
    isCorrect?: boolean;
    answerText?: string;
    status: string;
    updatedAt: string;
  } | null;
}

interface TheoryNoteDto {
  id: string;
  studentId: string;
  groupId: string;
  problemId?: string | null;
  version: number;
  isLatest: boolean;
  title: string;
  summary: string;
  errorSignatures: string[];
  theorySections: Array<{
    skill: string;
    problemOverview?: {
      summary: string;
      expectedOutput: string;
    } | string;
    errorDiagnosis: string;
    theory: string;
    yourMistake: {
      codeSnippet: string;
      explanation: string;
    };
    contrastExample: {
      problemContext: string;
      faultyCode: string;
      correctedCode: string;
      comparisonExplanation: string;
    };
    keyTakeaways: string[];
  }>;
  items: TheoryItemDto[];
  feedbacks: Array<{
    id: string;
    responseId?: string | null;
    content: string;
    createdAt: string;
  }>;
  createdAt: string;
}

interface ParsedTheoryStructure {
  mechanism?: string;
  standardRule?: string;
  steps: Array<{ stepNumber: number; content: string }>;
  otherPoints: string[];
}

export const parseStructuredTheory = (theory: string | string[]): ParsedTheoryStructure => {
  const result: ParsedTheoryStructure = {
    steps: [],
    otherPoints: [],
  };

  if (!theory) return result;

  const rawText = Array.isArray(theory) ? theory.join('\n') : String(theory);

  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-*•+–—]\s*/, '').trim())
    .filter(Boolean);

  const isHeaderLine = (line: string) =>
    /^(các bước khắc phục|các bước thực hiện|hướng dẫn khắc phục|quy trình khắc phục|hướng dẫn sửa lỗi)\s*:?$/i.test(line);

  if (rawLines.length > 1) {
    rawLines.forEach((line) => {
      if (isHeaderLine(line)) return;

      const mechMatch = line.match(/^(?:bản chất cơ chế|cơ chế hoạt động|cơ chế|nguyên lý)\s*:\s*(.+)$/i);
      if (mechMatch) {
        result.mechanism = mechMatch[1].trim();
        return;
      }

      const ruleMatch = line.match(/^(?:quy tắc chuẩn|quy chuẩn ngôn ngữ|nguyên tắc chuẩn|quy tắc)\s*:\s*(.+)$/i);
      if (ruleMatch) {
        result.standardRule = ruleMatch[1].trim();
        return;
      }

      const stepMatch = line.match(/^(?:bước|step|\#)?\s*(\d+)[\.\:\)]\s*(.+)$/i);
      if (stepMatch) {
        result.steps.push({
          stepNumber: parseInt(stepMatch[1], 10),
          content: stepMatch[2].trim(),
        });
        return;
      }

      result.otherPoints.push(line);
    });

    if (result.mechanism || result.standardRule || result.steps.length > 0) {
      return result;
    }
  }

  const mechInline = rawText.match(/(?:bản chất cơ chế|cơ chế)\s*:\s*([^.]+?\.)/i);
  if (mechInline) {
    result.mechanism = mechInline[1].trim().replace(/^[-*•+–—]\s*/, '');
  }

  const ruleInline = rawText.match(/(?:quy tắc chuẩn(?: là)?|nguyên tắc)\s*:\s*([^.]+?(?:\.|$))/i);
  if (ruleInline) {
    result.standardRule = ruleInline[1].trim().replace(/^[-*•+–—]\s*/, '');
  }

  const stepRegex = /(?:^|\s)(?:bước\s*)?(\d+)[\.\:\)]\s+([^0-9\.\:]+?(?=(?:\s(?:bước\s*)?\d+[\.\:\)]|$)))/gi;
  let match;
  while ((match = stepRegex.exec(rawText)) !== null) {
    result.steps.push({
      stepNumber: parseInt(match[1], 10),
      content: match[2].trim().replace(/^[-*•+–—]\s*/, ''),
    });
  }

  if (!result.mechanism && !result.standardRule && result.steps.length === 0) {
    const sentences = rawText
      .split(/(?<=[.?!;])\s+(?=[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÈÉẺẼẸÊẾỀỂỄỆÌÍỈĨỊÒÓỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÙÚỦŨỤƯỨỪỬỮỰỲÝỶỸỴ0-9])/u)
      .map((s) => s.trim().replace(/^[-*•+–—]\s*/, ''))
      .filter((s) => s.length > 0);

    result.otherPoints = sentences.length > 0 ? sentences : [rawText.replace(/^[-*•+–—]\s*/, '')];
  }

  return result;
};

export const renderFormattedPoint = (text: string) => {
  const parts = text.split(/(`[^`]+`|'[^']{1,45}'|"[^"]{1,45}")/g);
  return parts.map((part, i) => {
    if (
      (part.startsWith('`') && part.endsWith('`')) ||
      (part.startsWith("'") && part.endsWith("'")) ||
      (part.startsWith('"') && part.endsWith('"'))
    ) {
      const code = part.slice(1, -1);
      return (
        <code
          key={i}
          className="font-mono text-[11px] font-bold px-1.5 py-0.5 mx-0.5 bg-orange-50 text-orange-800 rounded border border-orange-200/80 inline-block"
        >
          {code}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
};

const formatCodeWithLines = (codeStr: string): string[] => {
  if (!codeStr) return ['// (Trống)'];
  const raw = codeStr.trim();
  if (!raw) return ['// (Trống)'];

  const rawLines = raw.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim().length > 0);
  if (rawLines.length >= 3) {
    let indent = 0;
    const result: string[] = [];
    rawLines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (line.startsWith('}') || line.startsWith(')')) {
        indent = Math.max(0, indent - 1);
      }
      result.push('  '.repeat(indent) + line);
      if (line.endsWith('{') || (line.includes('{') && !line.includes('}'))) {
        indent++;
      }
    });
    return result.length > 0 ? result : rawLines;
  }

  let formatted = '';
  let inQuotes = false;
  let quoteChar = '';
  let parenDepth = 0;
  let inForHeader = false;

  for (let i = 0; i < raw.length; i++) {
    const char = raw[i];

    if ((char === '"' || char === "'") && raw[i - 1] !== '\\') {
      if (!inQuotes) {
        inQuotes = true;
        quoteChar = char;
      } else if (char === quoteChar) {
        inQuotes = false;
      }
    }

    if (!inQuotes) {
      if (char === '(') parenDepth++;
      if (char === ')') parenDepth = Math.max(0, parenDepth - 1);

      if (char === 'f' && raw.slice(i, i + 3) === 'for' && /\W/.test(raw[i + 3] || '')) {
        inForHeader = true;
      }
      if (inForHeader && char === ')' && parenDepth === 0) {
        inForHeader = false;
      }

      if (char === '{') {
        formatted += ' {\n';
        continue;
      } else if (char === '}') {
        formatted += '\n}\n';
        continue;
      } else if (char === ';' && !inForHeader) {
        formatted += ';\n';
        continue;
      }
    }

    formatted += char;
  }

  let indent = 0;
  const lines: string[] = [];
  formatted.split('\n').forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;

    if (line.startsWith('}') || line.startsWith(']')) {
      indent = Math.max(0, indent - 1);
    }

    lines.push('  '.repeat(indent) + line);

    if (line.endsWith('{') || (line.includes('{') && !line.includes('}'))) {
      indent++;
    }
  });

  return lines.length > 0 ? lines : [raw];
};

export const FormattedCodeBlock: React.FC<{
  code: string;
  variant: 'error' | 'correct';
  title: string;
  subtitle?: string;
}> = ({ code, variant, title, subtitle }) => {
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => formatCodeWithLines(code), [code]);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const isError = variant === 'error';
  const borderClass = isError ? 'border-rose-200' : 'border-emerald-200';
  const bgHeaderClass = isError ? 'bg-rose-50/70 border-rose-200' : 'bg-emerald-50/70 border-emerald-200';
  const titleClass = isError ? 'text-rose-800' : 'text-emerald-800';
  const gutterClass = isError ? 'bg-rose-50/40 text-rose-400 border-rose-150' : 'bg-emerald-50/40 text-emerald-500 border-emerald-150';
  const lineTextClass = isError ? 'text-rose-950' : 'text-emerald-950';

  return (
    <div className={`rounded-2xl border ${borderClass} bg-white shadow-xs overflow-hidden flex flex-col text-left`}>
      <div className={`px-3.5 py-2 border-b ${bgHeaderClass} flex items-center justify-between gap-2`}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`text-[10.5px] font-black uppercase tracking-wide ${titleClass}`}>
              {title}
            </span>
            <span className="text-[10px] font-mono font-bold text-stone-400 bg-white/70 px-1.5 py-0.2 rounded border border-stone-200/60">
              {lines.length} dòng
            </span>
          </div>
          {subtitle && (
            <p className="text-[10.5px] text-stone-600 font-semibold truncate mt-0.5" title={subtitle}>
              {subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="px-2.5 py-1 rounded-lg bg-white hover:bg-stone-50 text-stone-600 hover:text-stone-900 border border-stone-200 text-[10.5px] font-bold transition-all shadow-2xs flex items-center gap-1 cursor-pointer shrink-0"
          title="Sao chép mã nguồn"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-600" />
              <span className="text-emerald-700 text-[10px]">Đã chép</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3 text-stone-400" />
              <span className="text-[10px]">Chép</span>
            </>
          )}
        </button>
      </div>

      <div className="overflow-x-auto overflow-y-auto max-h-72 bg-stone-50/20 font-mono">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((lineText, idx) => (
              <tr key={idx} className="hover:bg-stone-100/40 transition-colors">
                <td
                  className={`w-9 select-none py-1 pr-2.5 pl-2 text-right text-[10.5px] font-mono font-bold border-r ${gutterClass}`}
                >
                  {idx + 1}
                </td>
                <td className={`py-1 px-3 text-[11px] leading-relaxed whitespace-pre-wrap break-all ${lineTextClass}`}>
                  {lineText}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface Props {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  problemId?: string;
  problemTitle?: string;
}

export const TheoryNotebookDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  groupId,
  problemId,
  problemTitle,
}) => {
  const [note, setNote] = useState<TheoryNoteDto | null>(null);
  const [status, setStatus] = useState<'IDLE' | 'LOADING' | 'SUCCESS' | 'NO_DATA' | 'EMPTY' | 'ERROR'>('IDLE');
  const [message, setMessage] = useState<string>('');
  const [rateLimitInfo, setRateLimitInfo] = useState<any>(null);
  const [isRegenerating, setIsRegenerating] = useState<boolean>(false);
  const [activeSection, setActiveSection] = useState<'theory' | 'practice'>('theory');

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [socraticInputs, setSocraticInputs] = useState<Record<string, string>>({});
  const [submittingItemId, setSubmittingItemId] = useState<string | null>(null);

  const [historyList, setHistoryList] = useState<NoteHistorySummary[]>([]);
  const [showVersionDropdown, setShowVersionDropdown] = useState<boolean>(false);
  const versionDropdownRef = useRef<HTMLDivElement>(null);

  const autoTriggeredMapRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen) {
      setActiveSection('theory');
      setShowVersionDropdown(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (versionDropdownRef.current && !versionDropdownRef.current.contains(e.target as Node)) {
        setShowVersionDropdown(false);
      }
    };
    if (showVersionDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showVersionDropdown]);

  useEffect(() => {
    if (isOpen && groupId) {
      fetchLatestNote();
    }
  }, [isOpen, groupId, problemId]);

  const fetchHistory = async () => {
    try {
      const url = problemId
        ? `/groups/${groupId}/theory/history?problemId=${problemId}`
        : `/groups/${groupId}/theory/history`;
      const res = await api.get(url);
      if (res.data?.success && Array.isArray(res.data?.history)) {
        setHistoryList(res.data.history);
      }
    } catch (e) {
      console.warn('Failed to fetch theory history:', e);
    }
  };

  const fetchLatestNote = async () => {
    setStatus('LOADING');
    setMessage('');
    try {
      const url = problemId
        ? `/groups/${groupId}/theory/latest?problemId=${problemId}`
        : `/groups/${groupId}/theory/latest`;
      const res = await api.get(url);
      const data = res.data;
      setRateLimitInfo(data.rateLimitInfo);

      if (data.status === 'SUCCESS' && data.note) {
        setNote(data.note);
        setStatus('SUCCESS');
        fetchHistory();
      } else if (data.status === 'NO_DATA') {
        setStatus('NO_DATA');
        setMessage(data.message || 'Không có dữ liệu - bạn đã giải chính xác các bài nộp gần đây!');
      } else {
        const cacheKey = `${groupId}_${problemId || 'general'}`;
        if (!autoTriggeredMapRef.current[cacheKey]) {
          autoTriggeredMapRef.current[cacheKey] = true;
          await handleGenerate(false);
        } else {
          setStatus('EMPTY');
          setMessage(data.message || 'Bạn chưa có cuốn sổ tay lý thuyết nào cho bài tập này.');
        }
      }
    } catch (err: any) {
      if (err.response?.status === 403 && err.response?.data?.error === 'TOOL_DISABLED') {
        setMessage('Chức năng Sổ tay lý thuyết hiện đang tạm tắt bởi Quản trị viên.');
      } else {
        setMessage(err.response?.data?.message || 'Có lỗi xảy ra khi tải sổ tay lý thuyết.');
      }
      setStatus('ERROR');
    }
  };

  const handleSelectVersion = async (targetNoteId: string) => {
    setShowVersionDropdown(false);
    if (note?.id === targetNoteId) return;
    setStatus('LOADING');
    setMessage('');

    try {
      const res = await api.get(`/groups/${groupId}/theory/notes/${targetNoteId}`);
      if (res.data?.status === 'SUCCESS' && res.data?.note) {
        setNote(res.data.note);
        setRateLimitInfo(res.data.rateLimitInfo);
        setStatus('SUCCESS');
      } else {
        setMessage('Không thể tải phiên sổ tay này.');
        setStatus('ERROR');
      }
    } catch (err: any) {
      setMessage(err.response?.data?.message || 'Lỗi khi tải phiên sổ tay đã chọn.');
      setStatus('ERROR');
    }
  };

  const handleGenerate = async (isManualRegenerate = false) => {
    setIsRegenerating(isManualRegenerate);
    setStatus('LOADING');
    setMessage('');

    try {
      const res = await api.post(`/groups/${groupId}/theory/generate`, {
        problemId: problemId || undefined,
        isManualRegenerate,
      });
      const data = res.data;
      setRateLimitInfo(data.rateLimitInfo);

      if (data.status === 'SUCCESS' && data.note) {
        setNote(data.note);
        setStatus('SUCCESS');
        fetchHistory();
      } else if (data.status === 'NO_DATA') {
        setStatus('NO_DATA');
        setMessage(data.message || 'Không có dữ liệu - chuỗi bài nộp gần nhất của bạn đều đã đúng (AC)!');
      } else {
        setStatus('EMPTY');
        setMessage(data.message || 'Không đủ dữ liệu bài nộp lỗi để tạo sổ tay.');
      }
    } catch (err: any) {
      if (err.response?.status === 403 && err.response?.data?.error === 'TOOL_DISABLED') {
        setMessage('Chức năng Sổ tay lý thuyết hiện đang tạm tắt bởi Quản trị viên.');
      } else {
        const errMsg = err.response?.data?.message || 'Không thể tạo sổ tay lý thuyết lúc này.';
        setMessage(errMsg);
      }
      setStatus('ERROR');
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleAnswerMcq = async (itemId: string, selectedIndex: number) => {
    setSubmittingItemId(itemId);
    try {
      const res = await api.post(`/groups/${groupId}/theory/items/${itemId}/answer`, {
        selectedIndex,
      });
      if (res.data?.success && note) {
        setNote((prevNote) => {
          if (!prevNote) return null;
          return {
            ...prevNote,
            items: prevNote.items.map((it) =>
              it.id === itemId
                ? {
                  ...it,
                  correctIndex: res.data.correctIndex,
                  explanation: res.data.explanation,
                  userResponse: {
                    id: res.data.responseId,
                    selectedIndex,
                    isCorrect: res.data.isCorrect,
                    status: 'ANSWERED',
                    updatedAt: new Date().toISOString(),
                  },
                }
                : it,
            ),
          };
        });
        fetchHistory();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi gửi câu trả lời.');
    } finally {
      setSubmittingItemId(null);
    }
  };

  const handleAnswerSocratic = async (itemId: string) => {
    const text = socraticInputs[itemId]?.trim();
    if (!text) {
      alert('Vui lòng nhập câu trả lời trước khi gửi.');
      return;
    }

    setSubmittingItemId(itemId);
    try {
      const res = await api.post(`/groups/${groupId}/theory/items/${itemId}/answer`, {
        answerText: text,
      });
      if (res.data?.success && note) {
        setNote((prevNote) => {
          if (!prevNote) return null;
          return {
            ...prevNote,
            items: prevNote.items.map((it) =>
              it.id === itemId
                ? {
                  ...it,
                  userResponse: {
                    id: res.data.responseId,
                    answerText: text,
                    status: 'PENDING_REVIEW',
                    updatedAt: new Date().toISOString(),
                  },
                }
                : it,
            ),
          };
        });
        fetchHistory();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi gửi câu trả lời.');
    } finally {
      setSubmittingItemId(null);
    }
  };

  const mcqItems = useMemo(() => note?.items?.filter((i) => i.type === 'MCQ') || [], [note]);
  const socraticItems = useMemo(() => note?.items?.filter((i) => i.type === 'SOCRATIC') || [], [note]);
  const totalQuestions = mcqItems.length + socraticItems.length;
  const answeredCount = useMemo(() => {
    if (!note?.items) return 0;
    return note.items.filter((i) => Boolean(i.userResponse)).length;
  }, [note]);
  const correctCount = useMemo(() => {
    if (!note?.items) return 0;
    return note.items.filter((i) => i.type === 'MCQ' && i.userResponse?.isCorrect).length;
  }, [note]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-stone-100/95 backdrop-blur-md flex flex-col font-sans overflow-hidden animate-in fade-in duration-200 text-stone-850">

      <header className="px-5 py-3 bg-white border-b border-stone-200 flex items-center justify-between shrink-0 shadow-xs z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 hover:text-stone-900 rounded-xl transition-all flex items-center gap-1.5 text-xs font-bold cursor-pointer border-none active:scale-95 shadow-2xs shrink-0"
            title="Quay lại giao diện bài làm"
          >
            <ArrowLeft className="w-4 h-4 text-stone-600" />
            <span className="hidden sm:inline">Quay lại bài làm</span>
          </button>

          <div className="h-6 w-px bg-stone-200 hidden sm:block" />

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-sm shadow-orange-500/20 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="text-left min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs md:text-sm font-black text-stone-900 uppercase tracking-tight truncate">
                  SỔ TAY LÝ THUYẾT & CỦNG CỐ KIẾN THỨC
                </h2>
                {note && (
                  <div className="relative inline-block" ref={versionDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setShowVersionDropdown(!showVersionDropdown)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-orange-100 hover:bg-orange-200 text-orange-700 border border-orange-300 flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0"
                      title="Bấm để xem lại các phiên sổ tay trước đó hoặc phiên mới nhất"
                    >
                      <History className="w-3.5 h-3.5 text-orange-600" />
                      <span>Phiên {note.version}</span>
                      {note.isLatest ? (
                        <span className="text-[9px] bg-orange-500 text-white px-1.5 py-0.2 rounded-full font-bold">
                          Mới nhất
                        </span>
                      ) : (
                        <span className="text-[9px] bg-stone-200 text-stone-700 px-1.5 py-0.2 rounded-full font-bold">
                          Lịch sử
                        </span>
                      )}
                      {historyList.length > 1 && (
                        <ChevronDown className={`w-3.5 h-3.5 text-orange-600 transition-transform ${showVersionDropdown ? 'rotate-180' : ''}`} />
                      )}
                    </button>

                    {showVersionDropdown && historyList.length > 0 && (
                      <div className="absolute left-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-stone-200 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                        <div className="px-3.5 py-2 border-b border-stone-100 flex items-center justify-between">
                          <span className="text-[11px] font-black text-stone-600 uppercase tracking-wider flex items-center gap-1.5">
                            <History className="w-3.5 h-3.5 text-orange-500" />
                            Lịch sử phiên ({historyList.length})
                          </span>
                          <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            Bảo lưu kết quả
                          </span>
                        </div>
                        <div className="max-h-64 overflow-y-auto divide-y divide-stone-100">
                          {historyList.map((h) => {
                            const isCurrent = note.id === h.id;
                            const createdDate = new Date(h.createdAt);
                            const formattedTime = !isNaN(createdDate.getTime())
                              ? `${createdDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} • ${createdDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`
                              : '';
                            return (
                              <button
                                key={h.id}
                                type="button"
                                onClick={() => handleSelectVersion(h.id)}
                                className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-orange-50/70 transition-colors border-none cursor-pointer ${
                                  isCurrent ? 'bg-orange-50/90 font-bold' : 'bg-transparent'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className={`text-xs font-black ${isCurrent ? 'text-orange-600' : 'text-stone-850'}`}>
                                      Phiên {h.version}
                                    </span>
                                    {h.isLatest && (
                                      <span className="text-[9px] bg-orange-100 text-orange-700 font-bold px-1.5 py-0.2 rounded-full border border-orange-200">
                                        Mới nhất
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10.5px] text-stone-500 mt-0.5 font-medium">
                                    {formattedTime}
                                  </p>
                                  <p className="text-[10px] text-stone-400 mt-0.5 font-semibold">
                                    Tiến độ: {h.answeredCount}/{h.totalItems} câu
                                    {h.correctMcqCount > 0 && ` (${h.correctMcqCount} đúng)`}
                                  </p>
                                </div>
                                {isCurrent ? (
                                  <span className="text-[11px] text-orange-600 font-black shrink-0 px-2 py-0.5 bg-orange-100 rounded-lg">
                                    Đang xem
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-stone-400 hover:text-orange-600 shrink-0 font-bold">
                                    Xem lại ›
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-stone-500 font-semibold truncate max-w-xs md:max-w-md">
                {problemTitle ? `Bài tập: ${problemTitle}` : 'Dựa trên chẩn đoán lỗi 5 bài nộp gần nhất'}
              </p>
            </div>
          </div>
        </div>

        {status === 'SUCCESS' && note && (
          <div className="flex items-center p-1 bg-stone-100 rounded-2xl border border-stone-200/90 shadow-inner shrink-0">
            <button
              type="button"
              onClick={() => setActiveSection('theory')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all border-none cursor-pointer flex items-center gap-1.5 ${activeSection === 'theory'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
                }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>1. Lý thuyết</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('practice')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all border-none cursor-pointer flex items-center gap-1.5 ${activeSection === 'practice'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
                }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>2. Luyện tập củng cố</span>
              {totalQuestions > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${activeSection === 'practice'
                    ? 'bg-white/20 text-white'
                    : 'bg-stone-200 text-stone-700'
                    }`}
                >
                  {answeredCount}/{totalQuestions}
                </span>
              )}
            </button>
          </div>
        )}

        <div className="flex items-center gap-2.5 shrink-0">
          {rateLimitInfo && rateLimitInfo.maxAllowed !== -1 && (
            <div className="hidden lg:flex flex-col text-right text-[10px] text-stone-500 font-medium">
              <span className="flex items-center justify-end gap-1 font-bold text-stone-700">
                <Clock className="w-3 h-3 text-orange-500" />
                Lượt tạo lại: {rateLimitInfo.remaining}/{rateLimitInfo.maxAllowed}
              </span>
              <span>Làm mới: {rateLimitInfo.nextResetDisplay}</span>
            </div>
          )}

          {note && (
            <button
              type="button"
              disabled={isRegenerating || (rateLimitInfo && !rateLimitInfo.allowed)}
              onClick={() => handleGenerate(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-orange-50 border border-stone-200 hover:border-orange-300 text-orange-600 rounded-xl text-xs font-bold transition-all shadow-2xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              title={
                rateLimitInfo && !rateLimitInfo.allowed
                  ? `Đã hết lượt trong chu kỳ. Làm mới lúc ${rateLimitInfo.nextResetDisplay}`
                  : 'Tạo lại sổ tay mới nhất'
              }
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Tạo lại</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-colors border-none bg-transparent cursor-pointer"
            title="Đóng Sổ tay"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto bg-stone-100/70 p-4 md:p-8 text-left">
        <div className="max-w-5xl mx-auto w-full space-y-6 pb-16">

          {status === 'SUCCESS' && note && !note.isLatest && (
            <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-250 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-in fade-in duration-200">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center shrink-0 text-amber-700">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-extrabold text-amber-900 text-xs">
                    Bạn đang xem lại Phiên {note.version} {note.createdAt ? `(${new Date(note.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ngày ${new Date(note.createdAt).toLocaleDateString('vi-VN')})` : ''}
                  </p>
                  <p className="text-[11px] text-amber-700 font-medium mt-0.5">
                    Toàn bộ kết quả trắc nghiệm và câu trả lời gợi mở của phiên này đều được lưu giữ nguyên vẹn.
                  </p>
                </div>
              </div>
              {historyList.find((h) => h.isLatest) && (
                <button
                  type="button"
                  onClick={() => handleSelectVersion(historyList.find((h) => h.isLatest)!.id)}
                  className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black transition-all border-none cursor-pointer shrink-0 shadow-xs active:scale-95"
                >
                  Chuyển sang phiên mới nhất (v{historyList.find((h) => h.isLatest)!.version}) ›
                </button>
              )}
            </div>
          )}

          {status === 'LOADING' && (
            <div className="py-28 flex flex-col items-center justify-center gap-3.5 text-stone-400 bg-white border border-stone-200 rounded-3xl shadow-sm">
              <Loader2 className="w-10 h-10 text-orange-500 animate-spin" />
              <span className="text-sm font-bold text-stone-700">
                {isRegenerating ? 'AI đang biên soạn lại sổ tay lý thuyết & câu hỏi củng cố...' : 'Đang tải & tự động khởi tạo Sổ tay Lý thuyết từ các bài nộp lỗi của bạn...'}
              </span>
              <p className="text-xs text-stone-400 text-center max-w-md leading-relaxed">
                Hệ thống đang rà soát kết quả chấm, log biên dịch từ các bài nộp lỗi gần đây của bạn để tạo nội dung học tập trọng tâm.
              </p>
            </div>
          )}

          {status === 'NO_DATA' && (
            <div className="p-10 bg-white border border-emerald-200 rounded-3xl text-center space-y-4 shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-black text-emerald-950">Chuỗi nộp bài gần nhất đều đạt Accepted!</h4>
              <p className="text-xs text-emerald-700 max-w-lg mx-auto leading-relaxed font-medium">
                {message || 'Chúc mừng bạn! Tất cả các bài nộp gần đây nhất trong nhóm đều đã đạt điểm tối đa (AC). Hệ thống không phát hiện lỗi sai cần tạo sổ tay ôn tập lúc này.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-all shadow-md active:scale-95 cursor-pointer border-none"
              >
                Tiếp tục luyện tập bài khác
              </button>
            </div>
          )}

          {status === 'EMPTY' && (
            <div className="p-10 bg-white border border-stone-200 rounded-3xl text-center space-y-4 shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto shadow-xs">
                <Sparkles className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-black text-stone-900">Chưa có sổ tay lý thuyết cho bài tập này</h4>
                <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                  {message || 'Khi bạn gặp lỗi trong quá trình làm bài, hệ thống sẽ phân tích mã nguồn và biên soạn một cuốn sổ tay giảng lại lý thuyết trọng tâm kèm bài tập phản tư.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleGenerate(false)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-2xl text-xs font-black transition-all shadow-md shadow-orange-500/20 active:scale-95 cursor-pointer border-none"
              >
                <Sparkles className="w-4 h-4" />
                <span>Khởi tạo Sổ tay Lý thuyết ngay</span>
              </button>
            </div>
          )}

          {status === 'ERROR' && (
            <div className="p-8 bg-white border border-rose-200 rounded-3xl text-center space-y-4 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-rose-900">Không thể tải sổ tay lý thuyết</h4>
                <p className="text-xs text-rose-600 max-w-md mx-auto">{message}</p>
              </div>
              <button
                type="button"
                onClick={fetchLatestNote}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer border-none"
              >
                Thử lại
              </button>
            </div>
          )}

          {status === 'SUCCESS' && note && (
            <>
              {activeSection === 'theory' && (
                <div className="space-y-6 animate-fadeIn">
                  <div className="p-5 bg-gradient-to-r from-orange-50 via-amber-50/60 to-white border border-orange-200 rounded-3xl space-y-3 shadow-xs text-left">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-orange-500" />
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-orange-700">
                        TỔNG HỢP KIẾN THỨC CẦN CỦNG CỐ
                      </span>
                    </div>
                    <h3 className="text-base md:text-lg font-black text-stone-900 leading-snug">{note.title}</h3>
                    {note.summary && (
                      <p className="text-xs text-stone-700 leading-relaxed font-medium bg-white/70 p-3 rounded-xl border border-orange-100/80">
                        {note.summary}
                      </p>
                    )}
                    {note.errorSignatures && note.errorSignatures.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-bold text-stone-500 mr-1">Các lỗi ghi nhận:</span>
                        {note.errorSignatures.map((sig, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-lg font-mono text-[10.5px] font-bold bg-white text-orange-700 border border-orange-200 shadow-2xs"
                          >
                            {sig}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-5">
                    {note.theorySections.map((sec, secIdx) => (
                      <div
                        key={secIdx}
                        className="bg-white border border-stone-200 rounded-3xl shadow-xs overflow-hidden text-left space-y-4 p-6"
                      >
                        <div className="flex items-center justify-between border-b border-stone-150 pb-3.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white font-black text-xs flex items-center justify-center shadow-xs">
                              {secIdx + 1}
                            </span>
                            <div>
                              <h4 className="font-black text-sm md:text-base text-stone-900">{sec.skill}</h4>
                              <span className="text-[10px] font-bold text-stone-400">Chuyên đề học tập #{secIdx + 1}</span>
                            </div>
                          </div>
                        </div>

                        {sec.problemOverview && (
                          <div className="p-4.5 bg-gradient-to-r from-amber-50/70 via-orange-50/40 to-white border border-amber-200/90 rounded-2xl space-y-3 text-left shadow-2xs">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                                  <Target className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[11px] font-black uppercase tracking-wider text-amber-950">
                                  Khái quát bài toán & Kết quả cần đạt được
                                </span>
                              </div>
                              <span className="text-[10px] font-bold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-md border border-amber-200">
                                Đề bài & Test case mẫu
                              </span>
                            </div>

                            <div className="space-y-2.5 pl-8">
                              {typeof sec.problemOverview === 'object' && sec.problemOverview.summary && (
                                <div className="space-y-1">
                                  <span className="text-[10.5px] font-extrabold text-stone-600 block uppercase tracking-wide">
                                    Mục tiêu bài toán cần giải quyết:
                                  </span>
                                  <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium">
                                    {renderFormattedPoint(sec.problemOverview.summary)}
                                  </p>
                                </div>
                              )}

                              {typeof sec.problemOverview === 'object' && sec.problemOverview.expectedOutput && (
                                <div className="space-y-1 pt-1.5 border-t border-amber-100">
                                  <span className="text-[10.5px] font-extrabold text-stone-600 block uppercase tracking-wide">
                                    Kết quả kỳ vọng (Dựa trên test case mẫu):
                                  </span>
                                  <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium">
                                    {renderFormattedPoint(sec.problemOverview.expectedOutput)}
                                  </p>
                                </div>
                              )}

                              {typeof sec.problemOverview === 'string' && (
                                <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium">
                                  {renderFormattedPoint(sec.problemOverview)}
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {sec.errorDiagnosis && (
                          <div className="p-4 bg-rose-50/80 border border-rose-200 rounded-2xl space-y-1.5">
                            <div className="flex items-center gap-1.5 text-rose-800 font-black text-[11px] uppercase tracking-wide">
                              <AlertTriangle className="w-4 h-4 text-rose-600" />
                              <span>Nhận diện lỗi sai của bạn:</span>
                            </div>
                            <p className="text-xs text-rose-950 leading-relaxed font-medium pl-5">
                              {sec.errorDiagnosis}
                            </p>
                          </div>
                        )}

                        {(() => {
                          const parsed = parseStructuredTheory(sec.theory);
                          return (
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5 text-stone-800 font-extrabold text-[11px] uppercase tracking-wide">
                                  <BookOpen className="w-4 h-4 text-orange-500" />
                                  <span>Lý thuyết trọng tâm & Nguyên tắc khắc phục:</span>
                                </div>
                                <span className="text-[10px] font-bold text-stone-500 bg-stone-100 px-2.5 py-0.5 rounded-full border border-stone-200/80">
                                  Kiến thức chuẩn hóa
                                </span>
                              </div>

                              <div className="space-y-3">
                                {parsed.mechanism && (
                                  <div className="p-4 bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-white border border-blue-200/80 rounded-2xl shadow-2xs space-y-2 text-left">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                                        <Cpu className="w-3.5 h-3.5" />
                                      </div>
                                      <span className="text-[11px] font-black uppercase tracking-wider text-blue-900">
                                        Bản chất cơ chế hoạt động
                                      </span>
                                    </div>
                                    <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium pl-8">
                                      {renderFormattedPoint(parsed.mechanism)}
                                    </p>
                                  </div>
                                )}

                                {parsed.standardRule && (
                                  <div className="p-4 bg-gradient-to-r from-emerald-50/70 via-teal-50/40 to-white border border-emerald-200/80 rounded-2xl shadow-2xs space-y-2 text-left">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                      </div>
                                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
                                        Quy tắc chuẩn & Lưu ý bắt buộc
                                      </span>
                                    </div>
                                    <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium pl-8">
                                      {renderFormattedPoint(parsed.standardRule)}
                                    </p>
                                  </div>
                                )}

                                {parsed.steps.length > 0 && (
                                  <div className="p-4 bg-gradient-to-r from-amber-50/60 via-orange-50/30 to-white border border-amber-200/80 rounded-2xl shadow-2xs space-y-3 text-left">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                                        <Layers className="w-3.5 h-3.5" />
                                      </div>
                                      <span className="text-[11px] font-black uppercase tracking-wider text-orange-950">
                                        Quy trình các bước khắc phục
                                      </span>
                                    </div>

                                    <div className="space-y-2 pt-1">
                                      {parsed.steps.map((st, sIdx) => (
                                        <div
                                          key={sIdx}
                                          className="flex items-start gap-3 p-3 bg-white rounded-xl border border-stone-200 shadow-2xs hover:border-orange-300 transition-colors"
                                        >
                                          <div className="w-6 h-6 rounded-lg bg-orange-500 text-white font-black text-[11px] flex items-center justify-center shrink-0 shadow-xs">
                                            {st.stepNumber || sIdx + 1}
                                          </div>
                                          <div className="text-xs text-stone-850 leading-relaxed font-sans font-medium flex-1">
                                            <span className="font-bold text-stone-900 mr-1.5">
                                              Bước {st.stepNumber || sIdx + 1}:
                                            </span>
                                            {renderFormattedPoint(st.content)}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {parsed.otherPoints.length > 0 && (
                                  <div className="p-4 bg-stone-50/80 border border-stone-200 rounded-2xl shadow-2xs space-y-2 text-left">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-stone-200 text-stone-700 flex items-center justify-center shrink-0">
                                        <Info className="w-3.5 h-3.5" />
                                      </div>
                                      <span className="text-[11px] font-black uppercase tracking-wider text-stone-800">
                                        Kiến thức bổ trợ
                                      </span>
                                    </div>
                                    <div className="space-y-2 pl-8">
                                      {parsed.otherPoints.map((pt, pIdx) => (
                                        <p key={pIdx} className="text-xs text-stone-850 leading-relaxed font-sans font-medium">
                                          {renderFormattedPoint(pt)}
                                        </p>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        <div className="space-y-2.5 pt-1">
                          <div className="flex items-center gap-1.5 text-stone-800 font-extrabold text-[11px] uppercase tracking-wide">
                            <Lightbulb className="w-4 h-4 text-amber-500" />
                            <span>Ví dụ minh họa đối chiếu (Bài tương tự, không lộ đáp án bài hiện tại):</span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="p-4 bg-rose-50/30 rounded-2xl border border-rose-200 space-y-3 flex flex-col justify-between text-left">
                              <FormattedCodeBlock
                                code={sec.yourMistake.codeSnippet || '// (Không có đoạn trích)'}
                                variant="error"
                                title="❌ Đoạn code bạn đã viết bị sai"
                              />
                              <p className="text-[11px] text-stone-700 font-sans leading-relaxed pt-2 border-t border-rose-150">
                                <strong className="text-rose-800 font-bold">Tại sao sai:</strong> {sec.yourMistake.explanation}
                              </p>
                            </div>

                            <div className="p-4 bg-emerald-50/30 rounded-2xl border border-emerald-200 space-y-3 flex flex-col justify-between text-left">
                              <FormattedCodeBlock
                                code={sec.contrastExample.correctedCode || '// (Code chuẩn tương tự)'}
                                variant="correct"
                                title="✓ Đoạn code chuẩn bài tương tự"
                                subtitle={sec.contrastExample.problemContext ? `${sec.contrastExample.problemContext}` : undefined}
                              />
                              <p className="text-[11px] text-stone-700 font-sans leading-relaxed pt-2 border-t border-emerald-150">
                                <strong className="text-emerald-800 font-bold">Bài học đối chiếu:</strong> {sec.contrastExample.comparisonExplanation}
                              </p>
                            </div>
                          </div>
                        </div>

                        {sec.keyTakeaways && sec.keyTakeaways.length > 0 && (
                          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl text-xs space-y-2">
                            <strong className="text-[11px] font-black text-amber-900 flex items-center gap-1.5 uppercase tracking-wide">
                              📌 Ghi nhớ cốt lõi:
                            </strong>
                            <ul className="list-disc pl-5 space-y-1 text-amber-950 text-[11.5px] font-medium leading-relaxed">
                              {sec.keyTakeaways.map((take, tIdx) => (
                                <li key={tIdx}>{take}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="p-5 bg-white border border-stone-200 rounded-3xl flex items-center justify-between gap-4 shadow-sm flex-wrap">
                    <div className="text-left">
                      <h4 className="text-sm font-black text-stone-900">Đã đọc và nắm vững lý thuyết?</h4>
                      <p className="text-xs text-stone-500 font-medium mt-0.5">
                        Chuyển sang phần Luyện tập củng cố để làm câu hỏi trắc nghiệm & câu hỏi gợi mở.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('practice');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-6 py-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-2xl text-xs font-black transition-all shadow-md shadow-orange-500/20 active:scale-95 cursor-pointer border-none flex items-center gap-2 shrink-0"
                    >
                      <span>Sang phần 2. Luyện tập củng cố</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {activeSection === 'practice' && (
                <div className="space-y-6 animate-fadeIn">
                  <div className="p-5 bg-white border border-stone-200 rounded-3xl shadow-xs flex items-center justify-between flex-wrap gap-4 text-left">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-orange-100 flex items-center justify-center text-orange-600 shrink-0 font-black text-base shadow-2xs">
                        🎯
                      </div>
                      <div>
                        <h4 className="text-xs md:text-sm font-black text-stone-900 uppercase tracking-wide">
                          TIẾN ĐỘ BÀI TẬP CỦNG CỐ
                        </h4>
                        <p className="text-xs text-stone-500 font-semibold mt-0.5">
                          Đã hoàn thành {answeredCount}/{totalQuestions} câu hỏi • Trả lời đúng {correctCount} câu trắc nghiệm
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveSection('theory')}
                        className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border-none cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-stone-600" />
                        <span>Xem lại Lý thuyết</span>
                      </button>
                    </div>
                  </div>

                  {mcqItems.length > 0 && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-stone-900 font-black text-xs md:text-sm uppercase tracking-wide">
                        <HelpCircle className="w-4 h-4 text-orange-500" />
                        <span>Phần 1: Trắc nghiệm</span>
                      </div>

                      {mcqItems.map((q, qIdx) => {
                        const isAnswered = Boolean(q.userResponse);
                        const myChoice = q.userResponse?.selectedIndex ?? selectedAnswers[q.id];

                        return (
                          <div
                            key={q.id}
                            className="p-5 bg-white border border-stone-200 rounded-3xl shadow-xs space-y-4 text-left"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <span className="font-extrabold text-xs md:text-sm text-stone-900 leading-snug">
                                Câu {qIdx + 1}: {q.question}
                              </span>
                              {isAnswered && (
                                <span
                                  className={`px-3 py-1 rounded-xl text-[10.5px] font-black shrink-0 border ${q.userResponse?.isCorrect
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                    : 'bg-rose-100 text-rose-800 border-rose-200'
                                    }`}
                                >
                                  {q.userResponse?.isCorrect ? '✓ ĐÚNG' : '✕ SAI'}
                                </span>
                              )}
                            </div>

                            <div className="space-y-2">
                              {(q.options || []).map((opt, optIdx) => {
                                const isSelected = myChoice === optIdx;
                                let optClass =
                                  'border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800';

                                if (isAnswered) {
                                  if (optIdx === q.correctIndex) {
                                    optClass = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold';
                                  } else if (isSelected && !q.userResponse?.isCorrect) {
                                    optClass = 'border-rose-400 bg-rose-50 text-rose-950 font-bold';
                                  }
                                } else if (isSelected) {
                                  optClass = 'border-orange-500 bg-orange-50 text-orange-950 font-bold shadow-2xs';
                                }

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    disabled={isAnswered || submittingItemId === q.id}
                                    onClick={() => setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                                    className={`w-full text-left p-3 rounded-2xl border text-xs transition-all flex items-center justify-between cursor-pointer ${optClass}`}
                                  >
                                    <span className="leading-relaxed">
                                      <strong className="mr-2 font-mono text-stone-600">
                                        {String.fromCharCode(65 + optIdx)}.
                                      </strong>
                                      {opt}
                                    </span>
                                    {isAnswered && optIdx === q.correctIndex && (
                                      <Check className="w-4 h-4 text-emerald-600 shrink-0 ml-2" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {!isAnswered && (
                              <div className="flex justify-end pt-1">
                                <button
                                  type="button"
                                  disabled={selectedAnswers[q.id] === undefined || submittingItemId === q.id}
                                  onClick={() => handleAnswerMcq(q.id, selectedAnswers[q.id])}
                                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-black transition-all shadow-md shadow-orange-500/20 disabled:opacity-50 cursor-pointer border-none"
                                >
                                  {submittingItemId === q.id ? 'Đang chấm...' : 'Xác nhận đáp án'}
                                </button>
                              </div>
                            )}

                            {isAnswered && q.explanation && (
                              <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs text-stone-700 leading-relaxed space-y-1">
                                <strong className="block text-stone-900 font-bold">💡 Giải thích chi tiết:</strong>
                                <p className="font-medium text-stone-750">{q.explanation}</p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {socraticItems.length > 0 && (
                    <div className="space-y-4 pt-2">
                      <div className="flex items-center gap-2 text-stone-900 font-black text-xs md:text-sm uppercase tracking-wide">
                        <MessageSquare className="w-4 h-4 text-orange-500" />
                        <span>Phần 2: Câu hỏi gợi mở</span>
                      </div>

                      {socraticItems.map((sq, sqIdx) => {
                        const resp = sq.userResponse;
                        const hasSubmitted = Boolean(resp);

                        const thisQuestionFeedbacks = (note.feedbacks || []).filter((fb) => {
                          if (fb.responseId && resp?.id && fb.responseId === resp.id) return true;
                          const reviewedCount = socraticItems.filter((it) => it.userResponse?.status === 'REVIEWED').length;
                          if (!fb.responseId && resp?.status === 'REVIEWED' && reviewedCount === 1) {
                            return true;
                          }
                          return false;
                        });

                        return (
                          <div
                            key={sq.id}
                            className="p-5 bg-white border border-stone-200 rounded-3xl shadow-xs space-y-3.5 text-left"
                          >
                            <div>
                              <span className="font-extrabold text-xs md:text-sm text-stone-900 block leading-snug">
                                Gợi mở #{sqIdx + 1}: {sq.question}
                              </span>
                              {sq.purpose && (
                                <span className="text-[11px] text-stone-400 block mt-1 font-medium">
                                  Mục đích: {sq.purpose}
                                </span>
                              )}
                            </div>

                            {hasSubmitted ? (
                              <div className="space-y-3">
                                <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 text-xs text-stone-800 space-y-2">
                                  <span className="text-[10px] font-bold text-stone-500 block uppercase tracking-wide">
                                    Câu trả lời của bạn:
                                  </span>
                                  <p className="whitespace-pre-wrap leading-relaxed font-medium">{resp?.answerText}</p>
                                  <div className="pt-2 flex items-center gap-2">
                                    <span
                                      className={`px-3 py-1 rounded-full text-[10px] font-extrabold border ${resp?.status === 'REVIEWED' || thisQuestionFeedbacks.length > 0
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                        : 'bg-amber-100 text-amber-800 border-amber-200'
                                        }`}
                                    >
                                      {resp?.status === 'REVIEWED' || thisQuestionFeedbacks.length > 0
                                        ? '✓ ĐÃ CÓ PHẢN HỒI TỪ GIẢNG VIÊN'
                                        : '⏳ ĐANG CHỜ GIẢNG VIÊN PHẢN HỒI'}
                                    </span>
                                  </div>
                                </div>

                                {thisQuestionFeedbacks.length > 0 && (
                                  <div className="p-4 bg-blue-50/80 rounded-2xl border border-blue-200/90 text-xs text-stone-800 space-y-2.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-black text-blue-900 flex items-center gap-1.5 uppercase tracking-wide">
                                        <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                                        <span>Phản hồi & Nhận xét từ Giảng viên:</span>
                                      </span>
                                      <span className="text-[10.5px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md">
                                        Giảng viên
                                      </span>
                                    </div>
                                    <div className="space-y-2">
                                      {thisQuestionFeedbacks.map((fb) => (
                                        <div key={fb.id} className="p-3.5 bg-white rounded-xl border border-blue-150 text-xs space-y-1.5 shadow-2xs">
                                          <p className="whitespace-pre-wrap leading-relaxed text-stone-900 font-medium">
                                            {fb.content}
                                          </p>
                                          <span className="text-[10px] text-stone-400 block pt-1">
                                            {new Date(fb.createdAt).toLocaleString('vi-VN')}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                <textarea
                                  rows={3}
                                  placeholder="Nhập câu trả lời tự luận suy nghĩ của bạn..."
                                  value={socraticInputs[sq.id] || ''}
                                  onChange={(e) =>
                                    setSocraticInputs((prev) => ({ ...prev, [sq.id]: e.target.value }))
                                  }
                                  className="w-full p-3.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs outline-none focus:border-orange-500 focus:bg-white transition-all text-stone-900 leading-relaxed resize-none"
                                />
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    disabled={submittingItemId === sq.id || !socraticInputs[sq.id]?.trim()}
                                    onClick={() => handleAnswerSocratic(sq.id)}
                                    className="flex items-center gap-1.5 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-black transition-all shadow-md shadow-orange-500/20 disabled:opacity-50 cursor-pointer border-none"
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>{submittingItemId === sq.id ? 'Đang gửi...' : 'Gửi cho Giảng viên'}</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(() => {
                    const displayedFeedbackIds = new Set<string>();
                    socraticItems.forEach((sq) => {
                      const resp = sq.userResponse;
                      const reviewedCount = socraticItems.filter((it) => it.userResponse?.status === 'REVIEWED').length;
                      (note.feedbacks || []).forEach((fb) => {
                        if (fb.responseId && resp?.id && fb.responseId === resp.id) {
                          displayedFeedbackIds.add(fb.id);
                        } else if (!fb.responseId && resp?.status === 'REVIEWED' && reviewedCount === 1) {
                          displayedFeedbackIds.add(fb.id);
                        }
                      });
                    });

                    const generalFeedbacks = (note.feedbacks || []).filter((fb) => !displayedFeedbackIds.has(fb.id));

                    if (generalFeedbacks.length === 0) return null;

                    return (
                      <div className="p-5 bg-blue-50/70 border border-blue-200 rounded-3xl space-y-3 text-left">
                        <h4 className="text-xs font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                          <MessageSquare className="w-4 h-4 text-blue-600" />
                          Lời nhắn & Nhận xét chung từ Giảng viên ({generalFeedbacks.length})
                        </h4>
                        <div className="space-y-2.5">
                          {generalFeedbacks.map((fb) => (
                            <div key={fb.id} className="p-3.5 bg-white rounded-2xl border border-blue-150 text-xs text-stone-800 shadow-2xs">
                              <p className="whitespace-pre-wrap leading-relaxed font-medium">{fb.content}</p>
                              <span className="text-[10px] text-stone-400 mt-1.5 block">
                                {new Date(fb.createdAt).toLocaleString('vi-VN')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="p-5 bg-white border border-stone-200 rounded-3xl flex items-center justify-between gap-4 shadow-sm flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('theory');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border-none cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Quay lại xem Lý thuyết</span>
                    </button>

                    <button
                      type="button"
                      onClick={onClose}
                      className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-black transition-all shadow-md shadow-orange-500/20 active:scale-95 cursor-pointer border-none flex items-center gap-2 shrink-0"
                    >
                      <span>Hoàn thành & Quay lại làm bài</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

        </div>
      </div>
    </div>
  );
};

export default TheoryNotebookDrawer;
