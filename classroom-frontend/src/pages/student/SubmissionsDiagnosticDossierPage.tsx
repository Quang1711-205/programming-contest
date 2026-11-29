import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  History,
  FileCode,
  Sparkles,
  RefreshCw,
  Check,
  Copy,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Database,
  Terminal,
  Zap,
  Loader2,
  Calendar,
  Layers,
  Code2,
  ExternalLink,
  GraduationCap,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Award,
  BookOpen,
  HelpCircle,
  Lightbulb,
  AlertTriangle,
  Play,
  RotateCcw,
  Bot,
  TrendingUp,
  Target,
  Compass,
  Brain,
  Lock,
} from 'lucide-react';
import api from '../../services/api';

export interface SubmissionDossierItem {
  id: string;
  attemptNumber: number;
  createdAt: string;
  verdict: string;
  score: number;
  passedCases: number;
  totalCases: number;
  runtimeMs: number;
  language: string;
  code: string;
  detailedLogs?: string | null;
}

export interface CachedDossierReport {
  analysis: string;
  compressedTelemetry: {
    totalAttemptsAnalyzed: number;
    verdictsSummary: string;
    compressedAt: string;
  };
  generatedAt: string;
  persistedInDb: boolean;
  cachedAt?: string;
  decisionId?: string;
}

export interface DiagnosticDetails {
  category: string;
  badgeColor: 'emerald' | 'purple' | 'amber' | 'rose' | 'stone';
  title: string;
  description: string;
  guidance: string;
  highlightLine?: number;
  cleanError?: string;
  aiFeedbackObj?: any;
  hasRawLog: boolean;
  rawLog: string;
}

export function parseDiagnosticLog(
  logs: string | null | undefined,
  verdict: string,
  score: number
): DiagnosticDetails {
  const isAc = verdict === 'AC' || score === 100 || verdict === 'ACCEPTED';
  if (!logs || !logs.trim()) {
    if (isAc) {
      return {
        category: 'Thành công (Passed)',
        badgeColor: 'emerald',
        title: 'Chương trình chạy chính xác hoàn toàn',
        description: 'Tất cả các ca kiểm thử (test cases) đều cho kết quả khớp với đáp án mẫu.',
        guidance: 'Thuật toán hoạt động tối ưu và chính xác. Bạn có thể sử dụng giải pháp này làm tài liệu tham khảo cho các bài tiếp theo.',
        hasRawLog: false,
        rawLog: '',
      };
    }
    return {
      category: 'Chưa đạt',
      badgeColor: 'rose',
      title: `Kết quả chấm: ${verdict}`,
      description: 'Chương trình chưa vượt qua bài kiểm tra.',
      guidance: 'Hãy rà soát lại giải thuật và các trường hợp biên của đề bài.',
      hasRawLog: false,
      rawLog: '',
    };
  }

  let text = logs.trim();
  let aiFeedbackObj: any = null;

  const aiFeedbackMarker = '=== AI_FEEDBACK ===';
  let compilerOutputOnly = text;
  if (text.includes(aiFeedbackMarker)) {
    const parts = text.split(aiFeedbackMarker);
    compilerOutputOnly = parts[0].trim();
    text = compilerOutputOnly;
    const jsonStr = parts[1]?.trim();
    if (jsonStr) {
      try {
        aiFeedbackObj = JSON.parse(jsonStr);
      } catch {
        const start = jsonStr.indexOf('{');
        const end = jsonStr.lastIndexOf('}');
        if (start !== -1 && end !== -1) {
          try {
            aiFeedbackObj = JSON.parse(jsonStr.substring(start, end + 1));
          } catch {}
        }
      }
    }
  }

  if (isAc) {
    return {
      category: 'Thành công (Passed)',
      badgeColor: 'emerald',
      title: 'Chương trình chạy chính xác hoàn toàn (100/100 Điểm)',
      description:
        'Tất cả các ca kiểm thử (test cases) đều đạt kết quả đúng (Accepted). Mã nguồn chạy ổn định và đạt điểm tối đa.',
      guidance:
        'Chúc mừng bạn đã hoàn thành xuất sắc bài tập này! Bạn có thể lưu lại làm giải pháp chuẩn hoặc tối ưu thêm thời gian chạy.',
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  if (
    text.includes("undefined reference to `main'") ||
    text.includes('undefined reference to "main"') ||
    text.includes("in function `_start'")
  ) {
    return {
      category: 'Lỗi liên kết (Linker Error)',
      badgeColor: 'purple',
      title: 'Thiếu hàm khởi tạo main()',
      description:
        'Trình biên dịch không tìm thấy hàm `main()` để bắt đầu thực thi chương trình. Điểm vào thực thi (entry point) bị thiếu.',
      guidance:
        'Trong ngôn ngữ C/C++, hàm `int main() { ... return 0; }` là bắt buộc. Hãy bổ sung hàm `main` bao quanh các câu lệnh xử lý của bạn.',
      cleanError: "undefined reference to `main'",
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  if (text.includes("expected ';'")) {
    const lineMatch = text.match(/:(\d+):\d+: error: expected ';'/);
    const line = lineMatch ? parseInt(lineMatch[1], 10) : undefined;
    const cleanErr = text.split('\n').find((l) => l.includes("expected ';'")) || "expected ';'";
    return {
      category: 'Lỗi cú pháp (Syntax Error)',
      badgeColor: 'purple',
      title: 'Thiếu dấu chấm phẩy `;` kết thúc câu lệnh',
      description: `Trình biên dịch phát hiện thiếu dấu chấm phẩy ';' ${line ? `tại hoặc ngay trước dòng ${line}` : 'trong mã nguồn'}.`,
      guidance:
        'Mỗi câu lệnh đơn trong C/C++ phải kết thúc bằng dấu `;`. Hãy kiểm tra dòng báo lỗi hoặc dòng liền kề phía trước để bổ sung.',
      highlightLine: line,
      cleanError: cleanErr.trim(),
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  if (text.includes('was not declared in this scope')) {
    const varMatch = text.match(/‘([^’]+)’ was not declared in this scope|'([^']+)' was not declared in this scope/);
    const varName = varMatch ? varMatch[1] || varMatch[2] : 'biến hoặc hàm';
    const lineMatch = text.match(/:(\d+):\d+: error:/);
    const line = lineMatch ? parseInt(lineMatch[1], 10) : undefined;
    return {
      category: 'Lỗi khai báo (Identifier Undeclared)',
      badgeColor: 'purple',
      title: `Tên '${varName}' chưa được khai báo`,
      description: `Bạn đang sử dụng '${varName}' nhưng chưa khai báo kiểu dữ liệu hoặc chưa định nghĩa trước đó${line ? ` (tại dòng ${line})` : ''}.`,
      guidance: `Kiểm tra xem bạn đã khai báo '${varName}' (ví dụ: int ${varName};) trước khi dùng chưa, hoặc kiểm tra lại chính tả tên biến và thư viện #include.`,
      highlightLine: line,
      cleanError: text.split('\n').find((l) => l.includes('was not declared'))?.trim(),
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  if (text.includes('stray') || text.includes('\\342')) {
    return {
      category: 'Lỗi ký tự lạ (Unicode Character Error)',
      badgeColor: 'purple',
      title: 'Ký tự Unicode hoặc dấu ngoặc tiếng Việt lạ',
      description:
        'Trình biên dịch phát hiện ký tự không chuẩn trong mã nguồn (thường do bộ gõ tiếng Việt Unikey/EVKey gõ nhầm dấu ngoặc kép hoặc ký tự đặc biệt).',
      guidance:
        'Hãy tắt bộ gõ tiếng Việt khi nhập mã nguồn, xóa và gõ lại các dấu ngoặc kép "", dấu nháy đơn, hoặc khoảng trắng ở các dòng vừa sửa.',
      cleanError: text.split('\n').find((l) => l.includes('stray'))?.trim() || 'stray unicode character in program',
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  if (
    text.toLowerCase().includes('segmentation fault') ||
    text.toLowerCase().includes('sigsegv') ||
    text.toLowerCase().includes('core dumped')
  ) {
    return {
      category: 'Lỗi thực thi (Runtime Error - SIGSEGV)',
      badgeColor: 'rose',
      title: 'Truy cập bộ nhớ không hợp lệ (Segmentation Fault)',
      description:
        'Chương trình cố gắng đọc hoặc ghi vào vùng nhớ không được phép (thường do truy cập mảng vượt quá chỉ số, chỉ số âm, hoặc tràn ngăn xếp đệ quy).',
      guidance:
        'Kiểm tra giới hạn vòng lặp duyệt mảng (chỉ số mảng từ 0 đến N-1), hoặc kiểm tra điều kiện dừng của hàm đệ quy để tránh tràn bộ nhớ stack.',
      cleanError: 'Segmentation fault (core dumped)',
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  if (verdict.includes('TIME') || verdict === 'TLE' || text.toLowerCase().includes('time limit')) {
    return {
      category: 'Quá thời gian (Time Limit Exceeded)',
      badgeColor: 'amber',
      title: 'Thời gian chạy vượt quá giới hạn quy định',
      description: 'Chương trình không kịp hoàn thành trong thời gian cho phép của hệ thống chấm bài.',
      guidance:
        'Kiểm tra xem vòng lặp có bị lặp vô tận (infinite loop) không. Nếu dữ liệu lớn, cần tối ưu độ phức tạp thuật toán để đáp ứng giới hạn thời gian.',
      cleanError: 'Time Limit Exceeded on testcase',
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  if (verdict.includes('WRONG') || verdict === 'WA') {
    return {
      category: 'Sai kết quả (Wrong Answer)',
      badgeColor: 'rose',
      title: 'Kết quả in ra chưa trùng khớp với đáp án mẫu',
      description:
        'Chương trình biên dịch và chạy bình thường, nhưng kết quả tính toán trên testcase chưa chính xác.',
      guidance:
        'Kiểm tra định dạng in ra (xuống dòng, khoảng trắng thừa), xem xét tràn số nguyên (cần dùng `long long` thay vì `int`), hoặc kiểm tra các trường hợp biên đặc biệt.',
      cleanError: text.slice(0, 160),
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  if (verdict.includes('COMPILATION') || verdict === 'CTE' || verdict === 'CE') {
    const errorLines = text.split('\n').filter((l) => l.includes('error:') || l.includes('undefined'));
    const firstError = errorLines[0] || text.split('\n')[0] || 'Lỗi biên dịch mã nguồn';
    return {
      category: 'Lỗi biên dịch (Compilation Error)',
      badgeColor: 'purple',
      title: 'Lỗi khi biên dịch mã nguồn C++',
      description: firstError.replace(/^.*error:\s*/, '').trim(),
      guidance: 'Hãy đối chiếu dòng báo lỗi trên mã nguồn để kiểm tra lại cú pháp hoặc kiểu dữ liệu.',
      cleanError: firstError.trim(),
      aiFeedbackObj,
      hasRawLog: Boolean(compilerOutputOnly),
      rawLog: compilerOutputOnly,
    };
  }

  return {
    category: `Kết quả: ${verdict}`,
    badgeColor: 'stone',
    title: 'Thông tin kết quả chấm bài',
    description: text.split('\n')[0]?.trim() || 'Hệ thống đã ghi nhận lần nộp.',
    guidance: 'Đối chiếu mã nguồn và kết quả để tinh chỉnh bài làm.',
    cleanError: text.slice(0, 150),
    aiFeedbackObj,
    hasRawLog: Boolean(compilerOutputOnly),
    rawLog: compilerOutputOnly,
  };
}

export const renderMarkdownSpans = (text: string) => {
  if (!text) return null;
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-extrabold text-stone-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-amber-100/70 text-amber-950 font-mono text-[11.5px] border border-amber-250 font-bold"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
};

export const SubmissionsDiagnosticDossierPage: React.FC = () => {
  const { problemId } = useParams<{ problemId: string }>();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'submissions' | 'llmReport'>('submissions');
  const [loading, setLoading] = useState<boolean>(true);
  const [generatingReport, setGeneratingReport] = useState<boolean>(false);
  const [problemTitle, setProblemTitle] = useState<string>('');
  const [consecutiveFailures, setConsecutiveFailures] = useState<number>(0);
  const [submissions, setSubmissions] = useState<SubmissionDossierItem[]>([]);
  const [dossierReport, setDossierReport] = useState<CachedDossierReport | null>(null);

  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [showRawLogs, setShowRawLogs] = useState<boolean>(false);
  const [toolDisabled, setToolDisabled] = useState<boolean>(false);

  const fetchDossierData = async () => {
    if (!problemId) return;
    setLoading(true);
    try {
      try {
        const configRes = await api.get(`/subjects/problems/${problemId}/tool-configs`);
        if (configRes.data?.toolConfigs?.diagnosticDossier === false) {
          setToolDisabled(true);
          setLoading(false);
          return;
        }
      } catch (e) {}

      const res = await api.get(`/ai-agent/student/submissions-dossier/${problemId}`);
      if (res.data) {
        setProblemTitle(res.data.problemTitle || 'Bài tập rèn luyện');
        setConsecutiveFailures(res.data.consecutiveFailures || 0);
        const fetchedSubs: SubmissionDossierItem[] = res.data.submissions || [];
        setSubmissions(fetchedSubs);
        if (fetchedSubs.length > 0) {
          setSelectedSubmissionId(fetchedSubs[0].id);
        }
        if (res.data.cachedDossier) {
          setDossierReport(res.data.cachedDossier);
        }
      }
    } catch (err: any) {
      console.error('Failed to fetch submissions dossier:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (problemId) {
      fetchDossierData();
    }
  }, [problemId]);

  const handleGenerateOrRefreshReport = async () => {
    if (!problemId || generatingReport) return;
    setGeneratingReport(true);
    try {
      const res = await api.post(`/ai-agent/student/generate-dossier/${problemId}`);
      if (res.data?.dossierReport) {
        setDossierReport(res.data.dossierReport);
        setActiveTab('llmReport');
      }
    } catch (err: any) {
      console.error('Failed to generate dossier:', err);
      alert(err.response?.data?.message || 'Không thể tạo báo cáo chẩn đoán lúc này.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleInjectAndReturn = (code: string) => {
    if (!problemId) return;
    try {
      localStorage.setItem(`anti_contest_injected_code_${problemId}`, code);
    } catch (e) {
      console.warn('localStorage error:', e);
    }

    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(
        {
          type: 'INJECT_CODE_TO_EDITOR',
          problemId,
          code,
        },
        '*'
      );
    }

    navigate(`/practice/${problemId}`);
  };

  const handleViewSubmissionFromReport = (attemptNum: number) => {
    const targetSub = submissions.find((s) => s.attemptNumber === attemptNum);
    if (targetSub) {
      setSelectedSubmissionId(targetSub.id);
    }
    setActiveTab('submissions');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedSub = submissions.find((s) => s.id === selectedSubmissionId) || submissions[0] || null;
  const diagnostic = selectedSub
    ? parseDiagnosticLog(selectedSub.detailedLogs, selectedSub.verdict, selectedSub.score)
    : null;

  const highestScore = submissions.reduce((max, s) => Math.max(max, s.score), 0);
  const latestVerdict = submissions[0]?.verdict || 'NONE';

  const renderFormattedAiFeedback = (aiFeedback: any) => {
    if (!aiFeedback) return null;

    const whyFailedText = typeof aiFeedback.whyFailed === 'string' ? aiFeedback.whyFailed : '';
    let expectedText = '';
    let actualText = '';
    let reasonText = '';

    if (whyFailedText) {
      const expMatch = whyFailedText.match(/(?:🎯|KỲ VỌNG:)([\s\S]*?)(?=(?:⚠️|THỰC TẾ:|❌|NGUYÊN NHÂN:|$))/i);
      if (expMatch) expectedText = expMatch[1].trim().replace(/^ĐẦU RA KỲ VỌNG\s*\(EXPECTED\)\s*:?/i, '').trim();

      const actMatch = whyFailedText.match(/(?:⚠️|THỰC TẾ:)([\s\S]*?)(?=(?:❌|NGUYÊN NHÂN:|$))/i);
      if (actMatch) actualText = actMatch[1].trim().replace(/^ĐẦU RA THỰC TẾ\s*\(ACTUAL\)\s*:?/i, '').trim();

      const reaMatch = whyFailedText.match(/(?:❌|NGUYÊN NHÂN:)([\s\S]*?)$/i);
      if (reaMatch) reasonText = reaMatch[1].trim().replace(/^NGUYÊN NHÂN CHI TIẾT BỊ SAI\s*:?/i, '').trim();
      if (!reasonText && !expectedText && !actualText) {
        reasonText = whyFailedText;
      }
    }

    const overviewText = typeof aiFeedback.overview === 'string' ? aiFeedback.overview : '';
    const overviewBullets = overviewText
      ? overviewText.split('\n').map((l: string) => l.trim()).filter(Boolean)
      : [];

    const howToFixText = typeof aiFeedback.howToFix === 'string' ? aiFeedback.howToFix : '';
    const fixSteps: Array<{ title: string; body: string; type: 'theory' | 'code' | 'test' | 'general' }> = [];

    if (howToFixText) {
      const rawLines = howToFixText.split(/\n+/).map((l: string) => l.trim()).filter(Boolean);
      for (const line of rawLines) {
        const cleanLine = line.replace(/^[-*•]\s*/, '').trim();
        if (!cleanLine) continue;

        const match = cleanLine.match(/^(Bước\s*\d+[^:]*):?\s*(.*)$/i);
        if (match) {
          const stepTitle = match[1].trim();
          const stepBody = match[2].trim();
          let type: 'theory' | 'code' | 'test' | 'general' = 'general';
          if (/1|Lý thuyết/i.test(stepTitle)) type = 'theory';
          else if (/2|chỉ dẫn|sửa|code/i.test(stepTitle)) type = 'code';
          else if (/3|kiểm|test/i.test(stepTitle)) type = 'test';

          fixSteps.push({
            title: stepTitle,
            body: stepBody,
            type,
          });
        } else if (fixSteps.length > 0) {
          fixSteps[fixSteps.length - 1].body += '\n' + cleanLine;
        } else {
          fixSteps.push({
            title: `Bước ${fixSteps.length + 1}`,
            body: cleanLine,
            type: 'general',
          });
        }
      }
    }

    return (
      <div className="space-y-3.5 pt-2 border-t border-stone-200/80">
        <div className="flex items-center gap-2 pb-1 border-b border-orange-200/70">
          <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <span className="font-extrabold text-xs text-orange-950 uppercase tracking-wider">
            Phân Tích Sư Phạm Chi Tiết Từ CodeAdapt Pedagogical Agent
          </span>
        </div>

        {overviewBullets.length > 0 && (
          <div className="p-3.5 bg-white border border-stone-200/90 rounded-xl space-y-2 shadow-2xs">
            <span className="text-[11px] font-bold text-stone-700 flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-orange-500" />
              <span>Nhận định tổng quan bài làm:</span>
            </span>
            <div className="space-y-1.5 pl-1">
              {overviewBullets.map((bullet: string, idx: number) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-stone-800 leading-relaxed">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-1.5 shrink-0" />
                  <div>{renderMarkdownSpans(bullet.replace(/^[-*•]\s*/, ''))}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(expectedText || actualText || reasonText) && (
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-stone-700 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-rose-500" />
              <span>Đối chiếu đầu ra & Nguyên nhân chi tiết bị sai:</span>
            </span>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {expectedText && (
                <div className="p-3 bg-emerald-50/90 border border-emerald-200 rounded-xl space-y-1">
                  <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                    🎯 Đầu ra kỳ vọng (Expected):
                  </span>
                  <p className="font-mono text-xs text-emerald-950 whitespace-pre-wrap font-semibold leading-relaxed">
                    {expectedText}
                  </p>
                </div>
              )}

              {actualText && (
                <div className="p-3 bg-rose-50/90 border border-rose-200 rounded-xl space-y-1">
                  <span className="text-[10px] font-black text-rose-800 uppercase tracking-wider flex items-center gap-1">
                    ⚠️ Đầu ra thực tế (Actual):
                  </span>
                  <p className="font-mono text-xs text-rose-950 whitespace-pre-wrap font-semibold leading-relaxed">
                    {actualText}
                  </p>
                </div>
              )}
            </div>

            {reasonText && (
              <div className="p-3.5 bg-amber-50/90 border border-amber-250 rounded-xl space-y-1">
                <span className="text-[10.5px] font-black text-amber-800 uppercase tracking-wider flex items-center gap-1">
                  ❌ Nguyên nhân cốt lõi:
                </span>
                <div className="text-xs text-amber-950 leading-relaxed font-medium">
                  {renderMarkdownSpans(reasonText)}
                </div>
              </div>
            )}
          </div>
        )}

        {fixSteps.length > 0 && (
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-stone-700 flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              <span>Phương pháp chỉ dẫn khắc phục từng bước:</span>
            </span>

            <div className="space-y-2">
              {fixSteps.map((step, idx) => {
                const badgeColor =
                  step.type === 'theory'
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : step.type === 'code'
                    ? 'bg-blue-100 text-blue-800 border-blue-300'
                    : step.type === 'test'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-stone-100 text-stone-800 border-stone-300';

                const badgeLabel =
                  step.type === 'theory'
                    ? 'BƯỚC 1: LÝ THUYẾT'
                    : step.type === 'code'
                    ? 'BƯỚC 2: SỬA CODE'
                    : step.type === 'test'
                    ? 'BƯỚC 3: KIỂM THỬ'
                    : step.title.toUpperCase();

                return (
                  <div
                    key={idx}
                    className="p-3.5 bg-white border border-stone-200/90 rounded-xl space-y-1.5 shadow-2xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-black border ${badgeColor}`}>
                        {badgeLabel}
                      </span>
                    </div>
                    <div className="text-xs text-stone-800 leading-relaxed pl-0.5 whitespace-pre-wrap">
                      {renderMarkdownSpans(step.body)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {aiFeedback.fixSnippet && (
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] font-bold text-stone-700 flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-orange-500" />
              <span>Khung mã nguồn gợi ý tham khảo:</span>
            </span>
            <pre className="p-3.5 bg-stone-50 border border-stone-200 text-stone-900 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed">
              {aiFeedback.fixSnippet}
            </pre>
          </div>
        )}

        {Array.isArray(aiFeedback.strengths) && aiFeedback.strengths.length > 0 && (
          <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl space-y-1.5">
            <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1.5 uppercase tracking-wider">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Điểm sáng đã nhận diện được:</span>
            </span>
            <div className="space-y-1 pl-1">
              {aiFeedback.strengths.map((str: string, i: number) => (
                <div key={i} className="flex items-start gap-1.5 text-xs text-emerald-950 font-medium">
                  <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                  <span>{renderMarkdownSpans(str)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {Array.isArray(aiFeedback.improvements) && aiFeedback.improvements.length > 0 && (
          <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-1.5">
            <span className="text-[11px] font-bold text-amber-800 flex items-center gap-1.5 uppercase tracking-wider">
              <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
              <span>Khuyến nghị tối ưu hóa bổ sung:</span>
            </span>
            <div className="space-y-1 pl-1">
              {aiFeedback.improvements.map((imp: string, i: number) => (
                <div key={i} className="flex items-start gap-1.5 text-xs text-amber-950 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                  <span>{renderMarkdownSpans(imp)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const CodeSnippetCard: React.FC<{ code: string; language?: string }> = ({ code, language = 'C++' }) => {
    const [copied, setCopied] = useState(false);

    const handleCopy = () => {
      navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };

    const lines = code.trim().split('\n');

    return (
      <div className="my-3 rounded-xl border border-stone-200 bg-stone-50 overflow-hidden shadow-2xs">
        <div className="px-3.5 py-2 bg-stone-100/90 border-b border-stone-200 flex items-center justify-between text-xs">
          <span className="font-bold text-stone-700 flex items-center gap-1.5 font-mono text-[11px]">
            <Code2 className="w-3.5 h-3.5 text-orange-500" />
            <span>{language.toUpperCase()}</span>
          </span>
          <button
            onClick={handleCopy}
            className="px-2.5 py-1 bg-white hover:bg-stone-50 text-stone-700 border border-stone-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs active:scale-95"
            title="Sao chép đoạn mã này"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                <span className="text-emerald-700">Đã sao chép</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 text-stone-500" />
                <span>Sao chép code</span>
              </>
            )}
          </button>
        </div>
        <div className="p-3 font-mono text-xs overflow-x-auto text-stone-900 leading-relaxed max-h-72 select-text">
          {lines.map((line, idx) => (
            <div key={idx} className="flex items-start gap-3 py-0.5">
              <span className="w-6 text-right select-none text-stone-400 shrink-0 text-[11px] font-mono">
                {idx + 1}
              </span>
              <span className="text-stone-800 whitespace-pre">{line || ' '}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderMarkdownBlockList = (lines: string[]) => {
    const elements: React.ReactNode[] = [];
    let inCode = false;
    let codeBuffer: string[] = [];
    let codeLang = 'cpp';

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (trimmed.startsWith('```')) {
        if (inCode) {
          elements.push(
            <CodeSnippetCard
              key={`code-${i}`}
              code={codeBuffer.join('\n')}
              language={codeLang}
            />
          );
          codeBuffer = [];
          inCode = false;
        } else {
          inCode = true;
          codeLang = trimmed.replace('```', '').trim() || 'cpp';
          codeBuffer = [];
        }
        continue;
      }

      if (inCode) {
        codeBuffer.push(rawLine);
        continue;
      }

      if (!trimmed) {
        elements.push(<div key={`space-${i}`} className="h-1.5" />);
        continue;
      }

      if (trimmed === '---' || trimmed === '***') {
        elements.push(<div key={`hr-${i}`} className="my-3.5 h-px bg-stone-200/90" />);
        continue;
      }

      if (trimmed.startsWith('>')) {
        elements.push(
          <div
            key={`quote-${i}`}
            className="p-3.5 bg-amber-50/70 border-l-4 border-amber-400 rounded-r-xl text-xs sm:text-sm text-stone-800 font-medium my-2 space-y-1"
          >
            {renderMarkdownSpans(trimmed.replace(/^>\s*/, ''))}
          </div>
        );
        continue;
      }

      if (trimmed.startsWith('### ')) {
        elements.push(
          <h4
            key={`h4-${i}`}
            className="font-extrabold text-sm sm:text-base text-stone-900 pt-3 pb-1 flex items-center gap-2"
          >
            <span className="w-1.5 h-3.5 bg-orange-500 rounded-full inline-block" />
            <span>{trimmed.replace('### ', '')}</span>
          </h4>
        );
        continue;
      }

      if (trimmed.startsWith('## ')) {
        elements.push(
          <h3
            key={`h3-${i}`}
            className="font-black text-base sm:text-lg text-orange-950 pt-3 pb-1 flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-orange-500" />
            <span>{trimmed.replace('## ', '')}</span>
          </h3>
        );
        continue;
      }

      if (trimmed.startsWith('# ')) {
        elements.push(
          <h2
            key={`h2-${i}`}
            className="font-black text-lg sm:text-xl text-stone-950 pt-3 pb-1.5 border-b border-orange-200"
          >
            {trimmed.replace('# ', '')}
          </h2>
        );
        continue;
      }

      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        const bulletContent = trimmed.substring(2);
        elements.push(
          <div key={`bullet-${i}`} className="flex items-start gap-2.5 ml-1 my-1">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-2 shrink-0" />
            <div className="text-xs sm:text-sm text-stone-800 leading-relaxed font-medium">
              {renderMarkdownSpans(bulletContent)}
            </div>
          </div>
        );
        continue;
      }

      const numberedMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
      if (numberedMatch) {
        elements.push(
          <div key={`num-${i}`} className="flex items-start gap-2.5 ml-1 my-1">
            <span className="font-mono font-bold text-orange-600 shrink-0 text-xs mt-0.5">
              {numberedMatch[1]}.
            </span>
            <div className="text-xs sm:text-sm text-stone-800 leading-relaxed font-medium">
              {renderMarkdownSpans(numberedMatch[2])}
            </div>
          </div>
        );
        continue;
      }

      elements.push(
        <p key={`p-${i}`} className="text-xs sm:text-sm text-stone-800 leading-relaxed font-medium">
          {renderMarkdownSpans(rawLine)}
        </p>
      );
    }

    if (inCode && codeBuffer.length > 0) {
      elements.push(
        <CodeSnippetCard
          key="code-final"
          code={codeBuffer.join('\n')}
          language={codeLang}
        />
      );
    }

    return elements;
  };

  const renderStructuredPedagogicalReport = (analysisText: string) => {
    if (!analysisText) return null;

    const lines = analysisText.split('\n');

    const sectionHeaderRegex = /^(?:#{1,4}\s*)?(?:[⚡📊🔍🛠️🎯💡🚀📌\s]*)?([1-9])\.\s*(.+)$/;

    let introLines: string[] = [];
    interface SectionData {
      num: number;
      rawTitle: string;
      cleanTitle: string;
      lines: string[];
    }
    const sections: SectionData[] = [];
    let currentSection: SectionData | null = null;
    let conclusionLines: string[] = [];

    const isConclusionLine = (line: string) => {
      const clean = line.trim();
      return /^(?:#{1,4}\s*|\*\*|[-*•]\s*)?(?:[🌟✨🎉💡\p{Emoji}\u2000-\u3300\s]*)?Lời\s*kết(?:\s*từ\s*Chuyên\s*gia)?/iu.test(clean);
    };

    let inConclusion = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (isConclusionLine(trimmed)) {
        inConclusion = true;
        conclusionLines.push(trimmed.replace(/^[🌟✨🎉💡\s#*•-]+Lời\s*kết(?:\s*từ\s*Chuyên\s*gia)?[:\s–—]*/i, ''));
        continue;
      }

      if (inConclusion) {
        if (trimmed !== '---' && trimmed !== '***') {
          conclusionLines.push(line);
        }
        continue;
      }

      const secMatch = trimmed.match(sectionHeaderRegex);
      if (secMatch) {
        const secNum = parseInt(secMatch[1], 10);
        const titleText = secMatch[2].replace(/\*+/g, '').trim();

        currentSection = {
          num: secNum,
          rawTitle: line,
          cleanTitle: titleText,
          lines: [],
        };
        sections.push(currentSection);
      } else if (currentSection) {
        currentSection.lines.push(line);
      } else {
        if (
          trimmed !== '---' &&
          trimmed !== '***' &&
          !trimmed.startsWith('#') &&
          !trimmed.includes('BÁO CÁO CHẨN ĐOÁN TOÀN DIỆN')
        ) {
          introLines.push(line);
        }
      }
    }

    if (sections.length === 0) {
      return (
        <div className="p-6 sm:p-8 bg-white border border-stone-200 rounded-2xl shadow-sm text-stone-900 space-y-4">
          {renderMarkdownBlockList(lines)}
        </div>
      );
    }

    const sec1 = sections.find((s) => s.num === 1);
    let sec1LeadLines: string[] = [];
    interface TimelineAttemptItem {
      attempt: number;
      time: string;
      verdict: string;
      score: string;
      body: string;
    }
    const timelineItems: TimelineAttemptItem[] = [];

    const parseAttemptLine = (line: string): TimelineAttemptItem | null => {
      const clean = line.trim();
      if (!/(?:^[-*•]?\s*\[?\s*Lần\s*\d+|\bLần\s*\d+\s*[\(\[-])/i.test(clean)) {
        return null;
      }
      const numMatch = clean.match(/Lần\s*(\d+)/i);
      if (!numMatch) return null;
      const attempt = parseInt(numMatch[1], 10);

      let time = '';
      const timeMatch = clean.match(/(?:[\(\[]\s*|\blúc\s+|-?\s*)(\d{1,2}:\d{2}(?::\d{2})?)/);
      if (timeMatch) {
        time = timeMatch[1];
      }

      let verdict = '';
      const verdictMatch = clean.match(/`?([A-Z_]{2,30})`?/);
      if (verdictMatch) {
        verdict = verdictMatch[1];
      }

      let score = '';
      const scoreMatch = clean.match(/\((\d+(?:\s*điểm|\/\d+)?)\)/i);
      if (scoreMatch) {
        score = scoreMatch[1];
      }

      let body = '';
      const colonIndex = clean.indexOf(':');
      if (colonIndex !== -1) {
        body = clean.substring(colonIndex + 1).trim();
      } else {
        body = clean.replace(/^.*?(?:`[A-Z_]+`|[A-Z_]{2,30}|điểm\))\s*[-:]?\s*/, '').trim();
      }

      return { attempt, time, verdict, score, body };
    };

    if (sec1) {
      let currentItem: TimelineAttemptItem | null = null;
      for (const line of sec1.lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === '---' || trimmed === '***') continue;

        const attItem = parseAttemptLine(trimmed);
        if (attItem) {
          currentItem = attItem;
          timelineItems.push(currentItem);
        } else if (currentItem) {
          currentItem.body += ' ' + trimmed;
        } else {
          sec1LeadLines.push(line);
        }
      }
    }

    const sec2 = sections.find((s) => s.num === 2);

    const sec3 = sections.find((s) => s.num === 3);
    interface StepItem {
      num: number;
      title: string;
      guidance: string;
      checklist: string[];
      otherLines: string[];
    }
    const stepItems: StepItem[] = [];
    let sec3OtherLines: string[] = [];

    const parseStepLine = (line: string) => {
      const clean = line.trim();
      const match = clean.match(/^(?:#{1,4}\s*|\*\*|[-*•]\s*)?(?:[^\w\s\n]*\s*)?B(?:ước|ƯỚC)\s*(\d+)[:\s–—]*(.*?)(?:\*\*)?$/i);
      if (!match) return null;
      return {
        num: parseInt(match[1], 10),
        title: match[2]?.replace(/\*+/g, '').trim() || `Bước ${match[1]}`,
      };
    };

    if (sec3) {
      let curStep: StepItem | null = null;
      for (const line of sec3.lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        const stMatch = parseStepLine(trimmed);
        if (stMatch) {
          curStep = {
            num: stMatch.num,
            title: stMatch.title,
            guidance: '',
            checklist: [],
            otherLines: [],
          };
          stepItems.push(curStep);
        } else if (curStep) {
          if (/^\*?\s*\*?Gợi ý tư duy:?\*?/i.test(trimmed)) {
            curStep.guidance = trimmed.replace(/^\*?\s*\*?Gợi ý tư duy:?\*?\s*:?/i, '').trim();
          } else if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
            curStep.checklist.push(trimmed.substring(2).trim());
          } else {
            curStep.otherLines.push(line);
          }
        } else {
          sec3OtherLines.push(line);
        }
      }
    }

    const remainingSections = sections.filter((s) => s.num > 3);
    const bestAcSubmission = submissions.find((s) => s.verdict === 'ACCEPTED' || s.score === 100);

    return (
      <div className="space-y-6">
        <div className="bg-gradient-to-r from-orange-50/90 via-amber-50/70 to-orange-50/90 border border-orange-200/90 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-orange-200/60 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center font-bold shadow-xs">
                <GraduationCap className="w-5 h-5" />
              </span>
              <div>
                <h4 className="font-extrabold text-sm sm:text-base text-stone-900 leading-tight">
                  Không Gian Chẩn Đoán Sư Phạm CodeAdapt
                </h4>
                <p className="text-xs text-orange-950/70 font-medium">
                  Phân tích chuỗi hành vi học tập & Lộ trình rèn luyện cá nhân hóa
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white border border-orange-200 text-orange-800 text-xs font-black uppercase tracking-wider shadow-2xs">
                {submissions.length} Lần nộp ghi nhận
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 bg-white/95 rounded-xl border border-orange-200/80 space-y-1 shadow-2xs">
              <span className="text-[10.5px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-amber-500" />
                <span>Kỷ lục điểm số</span>
              </span>
              <p className="font-mono font-black text-lg text-emerald-700">
                {highestScore}/100đ
              </p>
              <span className="text-[11px] text-stone-500 block">
                {highestScore === 100 ? 'Đã từng đạt điểm tuyệt đối' : 'Đang hoàn thiện'}
              </span>
            </div>

            <div className="p-3.5 bg-white/95 rounded-xl border border-orange-200/80 space-y-1 shadow-2xs">
              <span className="text-[10.5px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-orange-500" />
                <span>Chuỗi thử nghiệm</span>
              </span>
              <p className="font-mono font-black text-lg text-stone-900">
                {submissions.length} lần
              </p>
              <span className="text-[11px] text-stone-500 block">
                {bestAcSubmission ? '1 lần AC • 2 lần CE rỗng' : 'Chưa có lần AC'}
              </span>
            </div>

            <div className="p-3.5 bg-white/95 rounded-xl border border-orange-200/80 space-y-1 shadow-2xs">
              <span className="text-[10.5px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
                <Brain className="w-3.5 h-3.5 text-purple-500" />
                <span>Trọng tâm cần rèn</span>
              </span>
              <p className="font-extrabold text-sm text-purple-950 truncate" title="Kiểm soát khung soạn thảo">
                Kiểm tra mã nguồn
              </p>
              <span className="text-[11px] text-stone-500 block truncate">
                Tránh nộp khung code rỗng
              </span>
            </div>

            <div className="p-3.5 bg-white/95 rounded-xl border border-orange-200/80 space-y-1 shadow-2xs">
              <span className="text-[10.5px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                <span>Mục tiêu phiên học</span>
              </span>
              <p className="font-extrabold text-sm text-blue-950 truncate" title="Làm chủ thói quen nộp bài">
                Làm chủ quy trình
              </p>
              <span className="text-[11px] text-stone-500 block truncate">
                Lưu trữ & đối soát code chuẩn
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs">
          <span className="text-stone-400 font-bold shrink-0 flex items-center gap-1 pl-1">
            <Compass className="w-3.5 h-3.5 text-stone-400" />
            <span>Trạm học tập:</span>
          </span>
          <button
            onClick={() => document.getElementById('station-intro')?.scrollIntoView({ behavior: 'smooth' })}
            className="px-3 py-1.5 bg-white hover:bg-orange-50 border border-stone-200 hover:border-orange-200 text-stone-700 rounded-xl font-bold transition-all shrink-0 cursor-pointer shadow-2xs flex items-center gap-1"
          >
            <span>🌟</span>
            <span>Lời mở đầu AI Coach</span>
          </button>
          {sec1 && (
            <button
              onClick={() => document.getElementById('station-progression')?.scrollIntoView({ behavior: 'smooth' })}
              className="px-3 py-1.5 bg-white hover:bg-orange-50 border border-stone-200 hover:border-orange-200 text-stone-700 rounded-xl font-bold transition-all shrink-0 cursor-pointer shadow-2xs flex items-center gap-1"
            >
              <span>📈</span>
              <span>1. Hành trình thử nghiệm</span>
            </button>
          )}
          {sec2 && (
            <button
              onClick={() => document.getElementById('station-misconception')?.scrollIntoView({ behavior: 'smooth' })}
              className="px-3 py-1.5 bg-white hover:bg-orange-50 border border-stone-200 hover:border-orange-200 text-stone-700 rounded-xl font-bold transition-all shrink-0 cursor-pointer shadow-2xs flex items-center gap-1"
            >
              <span>🎯</span>
              <span>2. Giải mã ngộ nhận</span>
            </button>
          )}
          {sec3 && (
            <button
              onClick={() => document.getElementById('station-remediation')?.scrollIntoView({ behavior: 'smooth' })}
              className="px-3 py-1.5 bg-white hover:bg-orange-50 border border-stone-200 hover:border-orange-200 text-stone-700 rounded-xl font-bold transition-all shrink-0 cursor-pointer shadow-2xs flex items-center gap-1"
            >
              <span>💡</span>
              <span>3. Kế hoạch 3 bước</span>
            </button>
          )}
          {conclusionLines.length > 0 && (
            <button
              onClick={() => document.getElementById('station-conclusion')?.scrollIntoView({ behavior: 'smooth' })}
              className="px-3 py-1.5 bg-white hover:bg-amber-50 border border-stone-200 hover:border-amber-200 text-stone-700 rounded-xl font-bold transition-all shrink-0 cursor-pointer shadow-2xs flex items-center gap-1"
            >
              <span>🏆</span>
              <span>Lời khuyên & Động lực</span>
            </button>
          )}
        </div>

        {introLines.length > 0 && (
          <div
            id="station-intro"
            className="p-5 sm:p-6 bg-white border border-stone-200 rounded-2xl shadow-sm flex flex-col sm:flex-row items-start gap-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Bot className="w-6 h-6" />
            </div>

            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[11px] font-black uppercase tracking-wider border border-orange-200 flex items-center gap-1.5 shadow-2xs">
                  <Sparkles className="w-3 h-3 text-orange-600" />
                  <span>CodeAdapt AI Pedagogical Mentor</span>
                </span>
                <span className="text-xs text-stone-500 font-medium">
                  Đồng hành cùng học sinh trong quá trình rèn luyện
                </span>
              </div>

              <div className="text-xs sm:text-sm text-stone-800 leading-relaxed font-medium space-y-1.5">
                {introLines
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .map((para, idx) => (
                    <p key={idx}>{renderMarkdownSpans(para)}</p>
                  ))}
              </div>
            </div>
          </div>
        )}

        {sec1 && (
          <div
            id="station-progression"
            className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 bg-stone-50/90 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 border border-orange-200 flex items-center justify-center shrink-0 shadow-2xs">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-stone-900 text-base flex items-center gap-2">
                    <span>1. TIẾN TRÌNH THAY ĐỔI QUA TỪNG LẦN NỘP</span>
                  </h3>
                  <p className="text-xs text-stone-500">
                    Phân tích diễn biến tư duy & kết quả nộp bài thực tế
                  </p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-stone-600 text-xs font-mono font-bold shadow-2xs self-start sm:self-auto">
                {timelineItems.length} mốc thử nghiệm
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {sec1LeadLines.length > 0 && (
                <div className="p-3.5 bg-orange-50/50 border-l-4 border-orange-400 rounded-r-xl text-xs sm:text-sm text-stone-700 italic leading-relaxed">
                  {sec1LeadLines.map((l, i) => (
                    <p key={i}>{renderMarkdownSpans(l)}</p>
                  ))}
                </div>
              )}

              {timelineItems.length > 0 ? (
                <div className="relative pl-6 sm:pl-8 space-y-4 border-l-2 border-stone-200 ml-3 sm:ml-4 pt-1">
                  {timelineItems.map((item, idx) => {
                    const realSub = submissions.find((s) => s.attemptNumber === item.attempt);
                    const finalScore = realSub ? `${realSub.score} điểm` : item.score || '';
                    const finalVerdict = realSub ? realSub.verdict : item.verdict || 'SUBMISSION';
                    const isAc = finalVerdict === 'ACCEPTED' || finalVerdict === 'AC' || finalScore.includes('100');
                    const isCe = finalVerdict === 'COMPILATION_ERROR' || finalVerdict === 'CE';
                    const isWa = finalVerdict === 'WRONG_ANSWER' || finalVerdict === 'WA';

                    const badgeClass = isAc
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : isCe
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : isWa
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-purple-100 text-purple-800 border-purple-300';

                    const dotClass = isAc
                      ? 'bg-emerald-500 ring-emerald-100'
                      : isCe
                      ? 'bg-rose-500 ring-rose-100'
                      : isWa
                      ? 'bg-amber-500 ring-amber-100'
                      : 'bg-stone-500 ring-stone-100';

                    return (
                      <div key={idx} className="relative group">
                        <div
                          className={`absolute -left-[31px] sm:-left-[39px] top-4 w-4 h-4 rounded-full border-2 border-white ${dotClass} ring-4 shadow-xs`}
                        />

                        <div
                          className={`p-4 sm:p-5 rounded-2xl transition-all space-y-2.5 shadow-2xs ${
                            isAc
                              ? 'bg-emerald-50/30 border-2 border-emerald-300 shadow-xs'
                              : 'bg-stone-50/50 hover:bg-white border border-stone-200/90 hover:border-orange-300'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="w-7 h-7 rounded-lg bg-stone-100 text-stone-800 border border-stone-200 font-mono font-black text-xs flex items-center justify-center shadow-2xs">
                                #{item.attempt}
                              </span>

                              <span
                                className={`px-2 py-0.5 rounded-md text-xs font-mono font-extrabold border ${badgeClass}`}
                              >
                                {finalVerdict}
                              </span>

                              {finalScore && (
                                <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 text-xs font-mono font-bold border border-stone-200">
                                  {finalScore}
                                </span>
                              )}

                              {item.time && (
                                <span className="text-[11px] text-stone-400 font-mono flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  <span>{item.time}</span>
                                </span>
                              )}

                              {isAc && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold border border-emerald-300 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Bứt phá thành công 100/100</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 self-start sm:self-auto">
                              {isAc && realSub && (
                                <button
                                  onClick={() => handleInjectAndReturn(realSub.code)}
                                  className="text-xs text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 font-bold flex items-center gap-1 cursor-pointer px-2.5 py-1 rounded-lg transition-all border-none active:scale-95 shadow-2xs"
                                  title="Nạp lại đoạn mã 100đ này vào Monaco Editor và làm bài tiếp"
                                >
                                  <Zap className="w-3 h-3 text-yellow-200" />
                                  <span>Nạp code 100đ vào Editor</span>
                                </button>
                              )}

                              <button
                                onClick={() => handleViewSubmissionFromReport(item.attempt)}
                                className="text-xs text-orange-600 hover:text-orange-700 font-bold flex items-center gap-1 cursor-pointer bg-orange-50 hover:bg-orange-100/80 px-2.5 py-1 rounded-lg transition-all border-none active:scale-95 shadow-2xs"
                                title={`Xem chi tiết lần nộp #${item.attempt}`}
                              >
                                <span>Xem lần nộp này</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="text-xs sm:text-sm text-stone-800 leading-relaxed font-medium">
                            {renderMarkdownSpans(item.body)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  {renderMarkdownBlockList(sec1.lines)}
                </div>
              )}
            </div>
          </div>
        )}

        {sec2 && (
          <div
            id="station-misconception"
            className="bg-white border border-amber-250 rounded-2xl shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 bg-amber-50/80 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0 shadow-2xs">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-stone-900 text-base flex items-center gap-2">
                    <span>2. NGUYÊN NHÂN GỐC RỄ & MẪU NGỘ NHẬN XUYÊN SUỐT</span>
                  </h3>
                  <p className="text-xs text-amber-800">
                    Bóc tách rào cản nhận thức (Core Misconception) - Vì sao bạn đạt 100đ rồi lại bị lỗi biên dịch?
                  </p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-bold border border-amber-300 self-start sm:self-auto shadow-2xs">
                CHẨN ĐOÁN CỐT LÕI
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-xl space-y-1.5">
                  <span className="text-[11px] font-black text-rose-800 uppercase tracking-wider flex items-center gap-1.5">
                    <XCircle className="w-4 h-4 text-rose-600" />
                    <span>Điều người học dễ lầm tưởng:</span>
                  </span>
                  <p className="text-xs text-rose-950 leading-relaxed font-medium">
                    Nghĩ rằng bản thân chưa nắm vững cú pháp hoặc thuật toán quá khó, dẫn đến tâm lý bối rối khi bị báo lỗi liên tục.
                  </p>
                </div>

                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5">
                  <span className="text-[11px] font-black text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Thực tế sư phạm đã chứng minh:</span>
                  </span>
                  <p className="text-xs text-emerald-950 leading-relaxed font-medium">
                    Bạn đã làm chủ hoàn toàn bài toán (100đ ở Lần 2). Lỗi biên dịch chỉ đến từ việc nộp nhầm khung mã nguồn mẫu trống!
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-5 bg-amber-50/40 border border-amber-200/80 rounded-xl space-y-3">
                {renderMarkdownBlockList(sec2.lines)}
              </div>
            </div>
          </div>
        )}

        {sec3 && (
          <div
            id="station-remediation"
            className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 bg-gradient-to-r from-orange-50 to-amber-50 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 border border-orange-200 flex items-center justify-center shrink-0 shadow-2xs">
                  <Lightbulb className="w-5 h-5 text-amber-500" />
                </div>
                <div>
                  <h3 className="font-extrabold text-stone-900 text-base flex items-center gap-2">
                    <span>3. HƯỚNG DẪN 3 BƯỚC KHẮC PHỤC DỨT ĐIỂM</span>
                  </h3>
                  <p className="text-xs text-stone-500">
                    Chỉ dẫn tư duy sư phạm giải thuật - Rèn luyện kỹ năng tự gỡ lỗi & kiểm soát mã nguồn
                  </p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-lg bg-orange-100 text-orange-800 text-xs font-bold border border-orange-200 self-start sm:self-auto shadow-2xs">
                LỘ TRÌNH 3 BƯỚC
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {stepItems.length > 0 ? (
                <div className="space-y-4">
                  {stepItems.map((step, idx) => {
                    const stepColor =
                      step.num === 1
                        ? 'bg-amber-50/50 border-amber-250 text-amber-950'
                        : step.num === 2
                        ? 'bg-blue-50/50 border-blue-250 text-blue-950'
                        : 'bg-emerald-50/50 border-emerald-250 text-emerald-950';

                    const badgeColor =
                      step.num === 1
                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                        : step.num === 2
                        ? 'bg-blue-100 text-blue-800 border-blue-300'
                        : 'bg-emerald-100 text-emerald-800 border-emerald-300';

                    const StepIcon =
                      step.num === 1
                        ? BookOpen
                        : step.num === 2
                        ? Code2
                        : CheckCircle2;

                    return (
                      <div
                        key={idx}
                        className={`p-4 sm:p-5 rounded-2xl border ${stepColor} space-y-3 shadow-2xs`}
                      >
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-black border flex items-center gap-1.5 shadow-2xs ${badgeColor}`}
                          >
                            <StepIcon className="w-3.5 h-3.5" />
                            <span>BƯỚC {step.num}</span>
                          </span>
                          <h4 className="font-extrabold text-stone-900 text-sm sm:text-base">
                            {step.title}
                          </h4>
                        </div>

                        {step.guidance && (
                          <div className="p-3 bg-white/95 rounded-xl border border-stone-200/90 shadow-2xs flex items-start gap-2.5">
                            <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                            <div className="text-xs sm:text-sm text-stone-800 leading-relaxed font-semibold">
                              <span className="text-amber-800 font-bold">Gợi ý tư duy: </span>
                              {renderMarkdownSpans(step.guidance)}
                            </div>
                          </div>
                        )}

                        {step.checklist.length > 0 && (
                          <div className="space-y-1.5 pl-1">
                            {step.checklist.map((item, cIdx) => (
                              <div key={cIdx} className="flex items-start gap-2 text-xs sm:text-sm text-stone-800 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-1" />
                                <span>{renderMarkdownSpans(item)}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {step.otherLines.length > 0 && (
                          <div className="pt-1">
                            {renderMarkdownBlockList(step.otherLines)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {sec3OtherLines.length > 0 && (
                <div className="pt-2 space-y-3">
                  {renderMarkdownBlockList(sec3OtherLines)}
                </div>
              )}
            </div>
          </div>
        )}

        {conclusionLines.length > 0 && (
          <div
            id="station-conclusion"
            className="p-5 sm:p-6 bg-gradient-to-r from-amber-500/10 via-orange-500/15 to-yellow-500/10 border-2 border-orange-300 rounded-2xl shadow-xs space-y-4"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Award className="w-6 h-6" />
              </div>
              <div className="space-y-1 flex-1">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-black uppercase tracking-wider border border-amber-300 flex items-center gap-1.5 w-fit">
                  <Sparkles className="w-3 h-3 text-amber-700" />
                  <span>Lời Kết & Động Lực Từ Chuyên Gia Sư Phạm</span>
                </span>
                <h4 className="font-extrabold text-stone-900 text-sm sm:text-base">
                  Bạn Hoàn Toàn Có Đủ Năng Lực Giải Quyết Trọn Vẹn Bài Tập Này!
                </h4>
              </div>
            </div>

            <div className="p-4 bg-white/90 rounded-xl border border-orange-200/80 text-xs sm:text-sm text-stone-800 leading-relaxed font-medium">
              {conclusionLines.map((l, i) => (
                <p key={i}>{renderMarkdownSpans(l)}</p>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <span className="text-xs text-stone-500">
                Hãy sẵn sàng bước vào bài làm tiếp theo với phong thái tự tin nhất!
              </span>

              <div className="flex items-center gap-2.5 shrink-0">
                {bestAcSubmission && (
                  <button
                    onClick={() => handleInjectAndReturn(bestAcSubmission.code)}
                    className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shadow-xs border-none active:scale-95"
                  >
                    <Zap className="w-4 h-4 text-yellow-200" />
                    <span>Nạp code 100đ & Vào Editor ngay</span>
                  </button>
                )}

                <button
                  onClick={() => navigate(`/practice/${problemId}`)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-stone-300 active:scale-95"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Vào làm bài ngay</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {remainingSections.map((sec, idx) => (
          <div
            key={idx}
            className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 bg-stone-50 border-b border-stone-200 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 border border-orange-200 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-stone-900 text-base">
                {sec.num}. {sec.cleanTitle}
              </h3>
            </div>
            <div className="p-5 sm:p-6 space-y-3">
              {renderMarkdownBlockList(sec.lines)}
            </div>
          </div>
        ))}
      </div>
    );
  };

  if (toolDisabled) {
    return (
      <div className="min-h-screen bg-[#f8fafc] text-stone-900 flex flex-col items-center justify-center p-6 font-sans">
        <div className="bg-white border border-stone-200 rounded-3xl p-8 max-w-md w-full shadow-xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto shadow-xs">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-extrabold text-stone-900 uppercase tracking-wide">
              Tính năng đang tạm đóng
            </h2>
            <p className="text-xs text-stone-600 leading-relaxed font-medium">
              Chức năng <strong>Hồ sơ Bằng chứng & Báo cáo Chẩn đoán AI</strong> hiện đang được giảng viên phụ trách tạm tắt cho học phần này.
            </p>
          </div>
          <button
            onClick={() => navigate(`/practice/${problemId}`)}
            className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer border-none"
          >
            Quay lại bài làm
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-stone-900 pb-16 flex flex-col font-sans">
      <header className="bg-white border-b border-stone-200/90 sticky top-0 z-30 shadow-2xs">
        <div
          className="mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 w-full"
          style={{ maxWidth: '92rem' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate(`/practice/${problemId}`)}
              className="px-3 py-1.5 hover:bg-stone-100 rounded-xl text-stone-700 hover:text-stone-900 transition-colors cursor-pointer border border-stone-200 bg-white flex items-center gap-1.5 text-xs font-bold shrink-0 active:scale-95"
              title="Quay lại bài làm trong Workspace"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại bài tập</span>
            </button>

            <div className="h-4 w-px bg-stone-200 hidden sm:block shrink-0" />

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-sm sm:text-base text-stone-900 truncate">
                  {problemTitle || 'Hồ Sơ Lịch Sử Nộp Bài & Chẩn Đoán AI'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 font-mono text-[10px] font-bold border border-orange-200 hidden sm:inline-flex items-center gap-1">
                  <BookOpen className="w-3 h-3 text-orange-600" />
                  <span>Không gian chẩn đoán học tập</span>
                </span>
                {dossierReport?.persistedInDb && (
                  <span
                    className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono text-[10px] font-bold border border-emerald-200 hidden md:inline-flex items-center gap-1"
                    title="Báo cáo chẩn đoán đã được lưu trữ vĩnh viễn trong CSDL"
                  >
                    <Database className="w-3 h-3 text-emerald-600" />
                    <span>Đã lưu DB</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-stone-500 truncate hidden sm:block">
                Phân tích sư phạm từng lần nộp, gỡ lỗi chi tiết và nạp lại mã nguồn vào editor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                window.open(`/practice/${problemId}/adaptive-lesson`, '_blank');
              }}
              className="px-3 py-1.5 bg-stone-50 hover:bg-orange-50 border border-stone-200 hover:border-orange-200 text-stone-700 hover:text-orange-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
              title="Mở Không Gian Học Tập Tóm Tắt ở tab mới"
            >
              <GraduationCap className="w-3.5 h-3.5 text-orange-600" />
              <span className="hidden sm:inline">Bài học tóm tắt</span>
              <ExternalLink className="w-3 h-3 text-stone-400" />
            </button>

            <button
              onClick={handleGenerateOrRefreshReport}
              disabled={generatingReport || loading || submissions.length === 0}
              className="px-3.5 py-1.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50 active:scale-95 border-none"
              title="Nén toàn bộ các lần nộp và gửi tới Gemini LLM để sinh báo cáo"
            >
              {generatingReport ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang phân tích LLM...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-yellow-200" />
                  <span>{dossierReport ? 'Cập nhật Báo Cáo LLM' : 'Sinh Báo Cáo LLM'}</span>
                </>
              )}
            </button>

            <button
              onClick={() => navigate(`/practice/${problemId}`)}
              className="px-3.5 py-1.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs active:scale-95 border-none"
            >
              <span>Vào Làm Bài</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <div className="bg-white border-b border-stone-200/90 shadow-2xs">
        <div
          className="mx-auto px-4 sm:px-6 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3 w-full"
          style={{ maxWidth: '92rem' }}
        >
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('submissions')}
              className={`px-4 py-2 font-bold text-xs sm:text-sm rounded-xl transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'submissions'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100 bg-transparent'
              }`}
            >
              <FileCode className="w-4 h-4" />
              <span>Lịch Sử Từng Lần Nộp</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[11px] font-mono font-bold ${
                  activeTab === 'submissions'
                    ? 'bg-white/25 text-white'
                    : 'bg-stone-200 text-stone-700'
                }`}
              >
                {submissions.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('llmReport')}
              className={`px-4 py-2 font-bold text-xs sm:text-sm rounded-xl transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'llmReport'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100 bg-transparent'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Báo Cáo Chẩn Đoán Sư Phạm LLM</span>
              {dossierReport && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs flex-wrap">
            <div className="px-3 py-1 rounded-lg bg-stone-50 border border-stone-200/80 flex items-center gap-1.5 text-stone-600">
              <span className="text-stone-400">Điểm cao nhất:</span>
              <strong className="font-mono text-stone-900">{highestScore}/100</strong>
            </div>

            <div className="px-3 py-1 rounded-lg bg-stone-50 border border-stone-200/80 flex items-center gap-1.5 text-stone-600">
              <span className="text-stone-400">Chưa đạt liên tiếp:</span>
              <strong className="font-mono text-orange-600">{consecutiveFailures} lần</strong>
            </div>

            <div className="px-3 py-1 rounded-lg bg-stone-50 border border-stone-200/80 flex items-center gap-1.5 text-stone-600">
              <span className="text-stone-400">Mới nhất:</span>
              <span
                className={`px-1.5 py-0.2 rounded font-mono font-bold text-[10.5px] ${
                  latestVerdict === 'ACCEPTED' || latestVerdict === 'AC'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {latestVerdict}
              </span>
            </div>
          </div>
        </div>
      </div>

      <main className="mx-auto px-4 sm:px-6 pt-5 w-full flex-1" style={{ maxWidth: '92rem' }}>
        {loading ? (
          <div className="py-28 flex flex-col items-center justify-center gap-3 text-stone-400 bg-white rounded-2xl border border-stone-200">
            <Loader2 className="w-9 h-9 animate-spin text-orange-500" />
            <span className="text-sm font-bold text-stone-600">
              Đang tải toàn bộ hồ sơ nộp bài từ cơ sở dữ liệu...
            </span>
          </div>
        ) : activeTab === 'submissions' ? (
          submissions.length === 0 ? (
            <div className="text-center py-24 bg-white rounded-2xl border border-stone-200 p-8 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-500 border border-orange-200 flex items-center justify-center mx-auto">
                <History className="w-7 h-7" />
              </div>
              <h4 className="font-extrabold text-base text-stone-900">
                Chưa có lần nộp bài nào được ghi nhận cho bài tập này
              </h4>
              <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                Hãy vào workspace làm bài và nhấn Nộp bài (Submit). Hệ thống sẽ tự động lưu lại toàn bộ lịch sử để chẩn đoán.
              </p>
              <button
                onClick={() => navigate(`/practice/${problemId}`)}
                className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm active:scale-95"
              >
                <span>Bắt đầu làm bài ngay</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-4 xl:col-span-4 space-y-2.5">
                <div className="px-2 py-1 flex items-center justify-between text-xs font-bold text-stone-500 uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-orange-500" />
                    <span>Lịch sử nộp ({submissions.length})</span>
                  </span>
                  <span className="text-[11px] text-stone-400 font-normal lowercase">
                    click để xem bên cạnh ➔
                  </span>
                </div>

                <div className="space-y-2 max-h-[calc(100vh-14rem)] overflow-y-auto pr-1">
                  {submissions.map((sub) => {
                    const isSelected = selectedSubmissionId === sub.id;
                    const isAc = sub.verdict === 'AC' || sub.score === 100 || sub.verdict === 'ACCEPTED';
                    const isCE =
                      sub.verdict.includes('COMPILATION') ||
                      sub.verdict === 'CTE' ||
                      sub.verdict === 'CE';
                    const isTLE = sub.verdict.includes('TIME') || sub.verdict === 'TLE';
                    const isWA = sub.verdict.includes('WRONG') || sub.verdict === 'WA';

                    const badgeClass = isAc
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : isCE
                      ? 'bg-purple-100 text-purple-800 border-purple-300'
                      : isTLE
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-rose-100 text-rose-800 border-rose-300';

                    return (
                      <div
                        key={sub.id}
                        onClick={() => setSelectedSubmissionId(sub.id)}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer relative ${
                          isSelected
                            ? 'bg-orange-50/80 border-orange-400 shadow-sm ring-1 ring-orange-400/40'
                            : 'bg-white hover:bg-stone-50/80 border-stone-200/90 hover:border-orange-200 shadow-2xs'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono font-black text-xs shadow-2xs ${
                                isSelected
                                  ? 'bg-orange-500 text-white'
                                  : 'bg-stone-100 text-stone-700 border border-stone-200'
                              }`}
                            >
                              #{sub.attemptNumber}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-extrabold border ${badgeClass}`}
                            >
                              {sub.verdict}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-xs text-stone-900">
                              {sub.score}đ
                            </span>
                            <ChevronRight
                              className={`w-4 h-4 transition-transform ${
                                isSelected ? 'text-orange-500 translate-x-0.5' : 'text-stone-300'
                              }`}
                            />
                          </div>
                        </div>

                        <div className="mt-2 pt-2 border-t border-stone-100 flex items-center justify-between text-[11px] text-stone-500">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-stone-400" />
                            <span>{new Date(sub.createdAt).toLocaleTimeString('vi-VN')}</span>
                            <span>•</span>
                            <span>{new Date(sub.createdAt).toLocaleDateString('vi-VN')}</span>
                          </span>

                          <span className="font-mono text-stone-400">
                            {sub.runtimeMs}ms
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-8 xl:col-span-8 space-y-4">
                {selectedSub && diagnostic ? (
                  <>
                    <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 border border-orange-200 flex items-center justify-center font-mono font-black text-sm shadow-2xs">
                          #{selectedSub.attemptNumber}
                        </span>

                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-stone-900 text-sm sm:text-base">
                              Lần Nộp #{selectedSub.attemptNumber}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-xs font-mono font-extrabold border ${
                                diagnostic.badgeColor === 'emerald'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : diagnostic.badgeColor === 'purple'
                                  ? 'bg-purple-100 text-purple-800 border-purple-300'
                                  : diagnostic.badgeColor === 'amber'
                                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                                  : 'bg-rose-100 text-rose-800 border-rose-300'
                              }`}
                            >
                              {selectedSub.verdict}
                            </span>
                            <span className="text-xs text-stone-500 font-medium">
                              Điểm: <strong className="font-mono text-stone-900">{selectedSub.score}/100</strong>
                            </span>
                          </div>
                          <span className="text-[11px] text-stone-400 font-mono">
                            Nộp lúc: {new Date(selectedSub.createdAt).toLocaleString('vi-VN')} • Runtime: {selectedSub.runtimeMs}ms • Passed: {selectedSub.passedCases}/{selectedSub.totalCases || '?'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleCopyCode(selectedSub.code)}
                          className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border-none active:scale-95"
                          title="Sao chép toàn bộ mã nguồn lần nộp này"
                        >
                          {copiedCode ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Đã sao chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Sao chép code</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => handleInjectAndReturn(selectedSub.code)}
                          className="px-3.5 py-1.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs border-none active:scale-95"
                          title="Nạp lại đoạn mã này vào Monaco Editor trong workspace và quay lại làm bài"
                        >
                          <Zap className="w-3.5 h-3.5 text-yellow-200" />
                          <span>Nạp vào Editor & Làm bài</span>
                        </button>
                      </div>
                    </div>

                    <div
                      className={`p-5 rounded-2xl border transition-all ${
                        diagnostic.badgeColor === 'emerald'
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : diagnostic.badgeColor === 'purple'
                          ? 'bg-purple-50/50 border-purple-200'
                          : diagnostic.badgeColor === 'amber'
                          ? 'bg-amber-50/50 border-amber-200'
                          : 'bg-rose-50/50 border-rose-200'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                            diagnostic.badgeColor === 'emerald'
                              ? 'bg-emerald-100 text-emerald-700'
                              : diagnostic.badgeColor === 'purple'
                              ? 'bg-purple-100 text-purple-700'
                              : diagnostic.badgeColor === 'amber'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {diagnostic.badgeColor === 'emerald' ? (
                            <CheckCircle2 className="w-5 h-5" />
                          ) : (
                            <AlertTriangle className="w-5 h-5" />
                          )}
                        </div>

                        <div className="space-y-2.5 flex-1 min-w-0">
                          <div>
                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-stone-500 block">
                              {diagnostic.category}
                            </span>
                            <h4 className="font-extrabold text-base text-stone-900 leading-snug">
                              {diagnostic.title}
                            </h4>
                          </div>

                          <p className="text-xs text-stone-700 leading-relaxed font-medium">
                            {diagnostic.description}
                          </p>

                          {!diagnostic.aiFeedbackObj && (
                            <div className="p-3 bg-white/90 border border-stone-200/90 rounded-xl space-y-1 shadow-2xs">
                              <span className="text-[11px] font-bold text-orange-700 flex items-center gap-1.5">
                                <Lightbulb className="w-3.5 h-3.5 text-orange-500" />
                                <span>Gợi ý sư phạm khắc phục:</span>
                              </span>
                              <p className="text-xs text-stone-800 leading-relaxed">
                                {diagnostic.guidance}
                              </p>
                            </div>
                          )}

                          {diagnostic.cleanError && diagnostic.badgeColor !== 'emerald' && (
                            <div className="pt-0.5">
                              <span className="text-[10.5px] font-mono font-semibold text-rose-700 block mb-1">
                                Điểm lỗi phát hiện:
                              </span>
                              <pre className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed">
                                {diagnostic.cleanError}
                              </pre>
                            </div>
                          )}

                          {diagnostic.aiFeedbackObj && renderFormattedAiFeedback(diagnostic.aiFeedbackObj)}

                          {diagnostic.hasRawLog && (
                            <div className="pt-2">
                              <button
                                type="button"
                                onClick={() => setShowRawLogs(!showRawLogs)}
                                className="text-[11px] text-stone-500 hover:text-stone-800 flex items-center gap-1 font-semibold cursor-pointer bg-transparent border-none p-0"
                              >
                                <Terminal className="w-3 h-3 text-stone-400" />
                                <span>{showRawLogs ? 'Ẩn log hệ thống gốc' : 'Xem log hệ thống gốc (Raw Output)'}</span>
                                {showRawLogs ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>

                              {showRawLogs && (
                                <pre className="mt-2 p-3 bg-stone-50 border border-stone-200 text-stone-800 rounded-xl font-mono text-[11px] overflow-x-auto max-h-48 leading-relaxed animate-in fade-in">
                                  {diagnostic.rawLog}
                                </pre>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-2xs bg-white">
                      <div className="px-4 py-2.5 bg-stone-100/80 border-b border-stone-200/90 flex items-center justify-between text-xs">
                        <span className="font-bold text-stone-700 flex items-center gap-2">
                          <Code2 className="w-4 h-4 text-orange-500" />
                          <span>Mã nguồn đã nộp (Lần #{selectedSub.attemptNumber})</span>
                          <span className="px-1.5 py-0.2 rounded bg-stone-200 text-stone-600 font-mono text-[10px]">
                            {selectedSub.language || 'C++'}
                          </span>
                        </span>

                        <span className="text-[11px] text-stone-400 font-mono">
                          {selectedSub.code.split('\n').length} dòng
                        </span>
                      </div>

                      <div className="bg-stone-50/70 border-t border-stone-200/90 p-4 font-mono text-xs overflow-x-auto max-h-[28rem] leading-relaxed select-text">
                        {selectedSub.code.split('\n').map((line, idx) => {
                          const lineNum = idx + 1;
                          const isErrorLine = diagnostic.highlightLine === lineNum;
                          return (
                            <div
                              key={idx}
                              className={`flex items-start gap-4 py-0.5 ${
                                isErrorLine ? 'bg-rose-100/80 -mx-4 px-4 border-l-2 border-rose-500 font-semibold text-rose-950' : ''
                              }`}
                            >
                              <span className="w-6 text-right select-none text-stone-400 shrink-0 font-mono text-[11px]">
                                {lineNum}
                              </span>
                              <span className={isErrorLine ? 'text-rose-950 font-semibold' : 'text-stone-800'}>
                                {line || ' '}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-12 text-center text-stone-400 bg-white rounded-2xl border border-stone-200">
                    Vui lòng chọn một lần nộp ở danh sách bên trái để xem phân tích chi tiết.
                  </div>
                )}
              </div>
            </div>
          )
        ) : (
          <div className="space-y-5 max-w-5xl mx-auto">
            {dossierReport ? (
              <>
                <div className="p-4 sm:p-5 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border border-orange-200 rounded-2xl flex items-start gap-3.5 shadow-2xs">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div className="text-xs space-y-1">
                    <h5 className="font-extrabold text-sm text-orange-950 flex items-center gap-2 flex-wrap">
                      <span>
                        Đã Nén {dossierReport.compressedTelemetry.totalAttemptsAnalyzed} Lần Nộp Bài Cho Gemini LLM
                      </span>
                      <span className="px-2 py-0.5 bg-orange-600 text-white rounded-md text-[10px] font-mono font-bold uppercase">
                        Prompt Compressed
                      </span>
                    </h5>
                    <p className="text-orange-900 leading-relaxed font-medium">
                      Chuỗi nộp bài:{' '}
                      <strong className="font-mono bg-white/70 px-2 py-0.5 rounded border border-orange-200">
                        {dossierReport.compressedTelemetry.verdictsSummary}
                      </strong>
                      . Dữ liệu mã nguồn và log lỗi được nén thành vector chẩn đoán, loại bỏ boilerplate trước khi LLM suy luận sư phạm.
                    </p>
                  </div>
                </div>

                {renderStructuredPedagogicalReport(dossierReport.analysis)}

                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-800 font-medium">
                  <span className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Báo cáo này đã được lưu vĩnh viễn trong CSDL (`pedagogical_decisions`) để tra cứu lại bất cứ lúc nào.
                    </span>
                  </span>
                  <button
                    onClick={() => navigate(`/practice/${problemId}`)}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0"
                  >
                    Vào làm bài ngay
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center py-20 bg-white rounded-2xl border border-stone-200 p-8 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-600 border border-orange-200 flex items-center justify-center mx-auto">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h4 className="font-extrabold text-base text-stone-900">
                  Chưa có Báo cáo Chẩn đoán LLM cho bài tập này
                </h4>
                <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                  Hệ thống sẽ nén dữ liệu từ {submissions.length} lần nộp bài của bạn và gửi tới Gemini LLM để phân tích sâu chuỗi sai lầm và lưu vào cơ sở dữ liệu.
                </p>
                <button
                  onClick={handleGenerateOrRefreshReport}
                  disabled={generatingReport || submissions.length === 0}
                  className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-extrabold text-xs rounded-xl shadow-sm transition-all cursor-pointer inline-flex items-center gap-2 disabled:opacity-50 active:scale-95"
                >
                  {generatingReport ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang nén và phân tích...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Tạo Báo Cáo Chẩn Đoán Ngay</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default SubmissionsDiagnosticDossierPage;
