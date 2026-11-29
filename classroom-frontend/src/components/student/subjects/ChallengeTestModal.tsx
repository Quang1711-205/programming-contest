import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import {
  X, CheckCircle2, Clock, ShieldCheck, Play, Sparkles, Check,
  AlertCircle, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Award, RefreshCw, Code2, FileText,
  Eye, ExternalLink, Database, Layout, Terminal, Lock, Globe, RotateCw, BrainCircuit
} from 'lucide-react';
import api from '../../../services/api';
import { MonacoWrapper } from '../../shared/MonacoWrapper';
import { personalizationService } from '../../../services/personalizationService';
import type { ChallengeTestPayload, ChallengeSubmitResult } from '../../../services/personalizationService';
import { ArenaChatbot, type ExerciseContext } from './ArenaChatbot';

interface ChallengeTestModalProps {
  lessonId: string;
  lessonTitle: string;
  subjectCode?: string;
  subjectName?: string;
  isOpen: boolean;
  onClose: () => void;
  onCompleted: () => void;
}

interface WebFileState {
  html: string;
  css: string;
  js: string;
  activeFile: 'index.html' | 'style.css' | 'script.js';
}

export const ChallengeTestModal: React.FC<ChallengeTestModalProps> = ({
  lessonId,
  lessonTitle,
  subjectCode,
  subjectName,
  isOpen,
  onClose,
  onCompleted,
}) => {
  const [loading, setLoading] = useState(true);
  const [testData, setTestData] = useState<ChallengeTestPayload | null>(null);
  const [activeQIdx, setActiveQIdx] = useState(0);

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [codingAnswers, setCodingAnswers] = useState<Record<string, { code: string; language: string }>>({});

  const [sqlTryoutResults, setSqlTryoutResults] = useState<Record<string, { success: boolean; columns: string[]; rows: any[][]; error?: string; runtimeMs?: number }>>({});
  const [sqlRunning, setSqlRunning] = useState<Record<string, boolean>>({});

  const [webFiles, setWebFiles] = useState<Record<string, WebFileState>>({});
  const [touchedCodingIds, setTouchedCodingIds] = useState<Record<string, boolean>>({});

  const [webTab, setWebTab] = useState<'split' | 'editor' | 'preview'>('split');
  const [iframeKey, setIframeKey] = useState(0);

  const [timeLeft, setTimeLeft] = useState(15 * 60);
  const [submittingPhase, setSubmittingPhase] = useState<'IDLE' | 'GRADING' | 'ANALYZING' | 'PREPARING'>('IDLE');
  const [result, setResult] = useState<ChallengeSubmitResult | null>(null);
  const [showSubmittedCode, setShowSubmittedCode] = useState<Record<string, boolean>>({});

  const [chatbotContext, setChatbotContext] = useState<ExerciseContext | null>(null);
  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  const codeStr = (subjectCode || '').toUpperCase();
  const nameStr = (subjectName || lessonTitle || '').toLowerCase();

  const isWeb = codeStr.includes('WEB') || codeStr.includes('FE') || codeStr.includes('HTML') || codeStr.includes('CSS') || codeStr.includes('JS') || nameStr.includes('html') || nameStr.includes('web') || nameStr.includes('css') || nameStr.includes('javascript');
  const isSql = codeStr.includes('SQL') || codeStr.includes('CSDL') || nameStr.includes('sql') || nameStr.includes('cơ sở dữ liệu') || nameStr.includes('database');

  const defaultHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>Thực hành Web HTML5</title>
</head>
<body>
  <!-- Viết mã HTML tại đây -->

</body>
</html>`;

  const defaultCss = `/* Viết mã CSS trang trí giao diện tại đây */
body {
  font-family: system-ui, -apple-system, sans-serif;
  padding: 20px;
  color: #0f172a;
  background-color: #ffffff;
  line-height: 1.6;
}
h1, h2, h3 { color: #1e3a8a; margin-bottom: 12px; }
ol, ul { padding-left: 24px; margin-bottom: 16px; }
li { margin-bottom: 6px; font-weight: 600; }
a { color: #2563eb; text-decoration: none; font-weight: bold; }
a:hover { text-decoration: underline; }`;

  const defaultJs = `// Viết mã JavaScript tương tác tại đây
console.log("Xây dựng trang web thành công!");`;

  const buildCombinedWebHtml = (files: WebFileState) => {
    let doc = files.html || '';

    const cssCode = files.css ? `<style>\n${files.css}\n</style>` : '';
    const jsCode = files.js ? `<script>\n${files.js}\n</script>` : '';

    if (!doc.includes('<!DOCTYPE') && !doc.includes('<html')) {
      doc = `<!DOCTYPE html>\n<html lang="vi">\n<head>\n  <meta charset="UTF-8">\n  ${cssCode}\n</head>\n<body>\n${doc}\n  ${jsCode}\n</body>\n</html>`;
    } else {
      if (doc.includes('</head>')) {
        doc = doc.replace('</head>', `${cssCode}\n</head>`);
      } else {
        doc = `${cssCode}\n${doc}`;
      }
      if (doc.includes('</body>')) {
        doc = doc.replace('</body>', `${jsCode}\n</body>`);
      } else {
        doc = `${doc}\n${jsCode}`;
      }
    }
    return doc;
  };

  useEffect(() => {
    if (isOpen && lessonId) {
      fetchTestData();
    }
  }, [isOpen, lessonId]);

  const fetchTestData = async () => {
    setLoading(true);
    setResult(null);
    setAnswers({});
    setCodingAnswers({});
    setWebFiles({});
    setTouchedCodingIds({});
    setActiveQIdx(0);
    setSubmittingPhase('IDLE');

    try {
      const data = await personalizationService.getChallengeTest(lessonId);
      setTestData(data);

      const mins = data.timeLimitMinutes || 15;
      setTimeLeft(mins * 60);

      const initialWebFiles: Record<string, WebFileState> = {};
      const initialCodingAnswers: Record<string, { code: string; language: string }> = {};

      data.questions.forEach((q) => {
        if (q.type === 'CODING') {
          if (isWeb) {
            const initialWeb = { html: defaultHtml, css: defaultCss, js: defaultJs, activeFile: 'index.html' as const };
            initialWebFiles[q.id] = initialWeb;
            initialCodingAnswers[q.id] = {
              code: buildCombinedWebHtml(initialWeb),
              language: 'html',
            };
          } else {
            initialCodingAnswers[q.id] = {
              code: isSql ? '-- Viết câu lệnh SQL tại đây\nSELECT * FROM ...' : '// Viết mã nguồn tại đây\n#include <iostream>\nusing namespace std;\n\nint main() {\n    return 0;\n}',
              language: isSql ? 'sql' : 'cpp',
            };
          }
        }
      });

      setWebFiles(initialWebFiles);
      setCodingAnswers(initialCodingAnswers);
    } catch (e: any) {
      console.error('Failed to fetch challenge test data', e);
      alert(e?.response?.data?.message || 'Không thể tải bài test thử thách.');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || result || submittingPhase !== 'IDLE' || loading) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, result, submittingPhase, loading]);

  if (!isOpen) return null;

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleSelectQuizOption = (qId: string, optIdx: number) => {
    if (result) return;
    setAnswers((prev) => ({ ...prev, [qId]: optIdx }));
  };

  const handleCodingCodeChange = (qId: string, code: string) => {
    if (result) return;

    setTouchedCodingIds((prev) => ({ ...prev, [qId]: true }));

    if (isWeb) {
      const currentWeb = webFiles[qId] || { html: defaultHtml, css: defaultCss, js: defaultJs, activeFile: 'index.html' };
      const activeFile = currentWeb.activeFile;

      const updatedWeb: WebFileState = {
        ...currentWeb,
        html: activeFile === 'index.html' ? code : currentWeb.html,
        css: activeFile === 'style.css' ? code : currentWeb.css,
        js: activeFile === 'script.js' ? code : currentWeb.js,
      };

      setWebFiles((prev) => ({ ...prev, [qId]: updatedWeb }));

      const combined = buildCombinedWebHtml(updatedWeb);
      setCodingAnswers((prev) => ({
        ...prev,
        [qId]: { code: combined, language: 'html' },
      }));
    } else {
      setCodingAnswers((prev) => ({
        ...prev,
        [qId]: { ...prev[qId], code },
      }));
    }
  };

  const handleSwitchWebFile = (qId: string, file: 'index.html' | 'style.css' | 'script.js') => {
    setWebFiles((prev) => {
      const current = prev[qId] || { html: defaultHtml, css: defaultCss, js: defaultJs, activeFile: 'index.html' };
      return { ...prev, [qId]: { ...current, activeFile: file } };
    });
  };

  const handleRunSqlTryout = async (qId: string) => {
    const query = codingAnswers[qId]?.code || '';
    const activeQuestion = (testData?.questions || []).find((q) => q.id === qId);
    const sqlInitScript = activeQuestion?.sampleInput || (activeQuestion as any)?.sqlInitScript || '';

    setSqlRunning((prev) => ({ ...prev, [qId]: true }));
    try {
      const res = await api.post('/arena/sql/run', { problemId: qId, query, sqlInitScript });
      setSqlTryoutResults((prev) => ({ ...prev, [qId]: res.data }));
    } catch (err: any) {
      setSqlTryoutResults((prev) => ({
        ...prev,
        [qId]: {
          success: false,
          columns: [],
          rows: [],
          error: err?.response?.data?.message || 'Lỗi thực thi câu lệnh SQL.',
        },
      }));
    } finally {
      setSqlRunning((prev) => ({ ...prev, [qId]: false }));
    }
  };

  const handleSubmit = async (isTimeout = false) => {
    if (submittingPhase !== 'IDLE' || result) return;

    setSubmittingPhase('GRADING');

    setTimeout(() => setSubmittingPhase('ANALYZING'), 1200);
    setTimeout(() => setSubmittingPhase('PREPARING'), 2600);

    const usedSeconds = (testData?.timeLimitMinutes || 15) * 60 - timeLeft;

    try {
      const res = await personalizationService.submitChallengeTest(
        lessonId,
        answers,
        codingAnswers,
        usedSeconds,
      );

      setTimeout(() => {
        setResult(res);
        setSubmittingPhase('IDLE');
        if (res.isPassed) {
          onCompleted();
        } else {
          const wrongQuizQuestions: { question: string; studentAnswer: string; correctAnswer: string; explanation?: string }[] = [];
          (testData?.questions || []).forEach((q: any) => {
            if (q.type === 'QUIZ') {
              const qRes = (res as any).details?.[q.id];
              if (qRes && !qRes.isCorrect) {
                const studentOpt = q.options?.[qRes.studentAnswer];
                const correctOpt = q.options?.[qRes.correctAnswer];
                wrongQuizQuestions.push({
                  question: q.questionText || q.title || q.question || 'Câu hỏi trắc nghiệm',
                  studentAnswer: studentOpt || (qRes.studentAnswer !== undefined && qRes.studentAnswer !== null ? `Phương án ${String.fromCharCode(65 + Number(qRes.studentAnswer))}` : 'Chưa trả lời'),
                  correctAnswer: correctOpt || `Phương án ${String.fromCharCode(65 + Number(qRes.correctAnswer))}`,
                  explanation: qRes.explanation || q.explanation,
                });
              }
            }
          });

          const totalQCount = (res as any).totalQuestions || (testData?.questions || []).length;
          const correctCountVal = (res as any).correctCount !== undefined
            ? (res as any).correctCount
            : ((res as any).correctQuestions !== undefined
              ? (res as any).correctQuestions
              : (res.isPassed ? totalQCount : Math.max(0, totalQCount - wrongQuizQuestions.length)));

          setChatbotContext({
            problemTitle: lessonTitle || 'Bài test thử thách',
            problemDescription: `Bài test thử thách bài học "${lessonTitle}" - Học phần: ${subjectName || ''}`,
            subjectName: subjectName || (isSql ? 'Cơ sở dữ liệu' : isWeb ? 'Lập trình Web' : 'Lập trình'),
            subjectCode: subjectCode || (isSql ? 'SQL' : isWeb ? 'WEB' : 'ALG'),
            domain: isSql ? 'SQL' : isWeb ? 'WEB' : 'ALG',
            aiFeedback: (res as any).aiFeedback?.overview || (res as any).aiFeedback?.summary || 'Kết quả bài test chưa đạt ngưỡng yêu cầu (Cần >= 90%).',
            quizContext: wrongQuizQuestions.length > 0 ? {
              score: res.score,
              totalQuestions: totalQCount,
              correctCount: correctCountVal,
              wrongQuestions: wrongQuizQuestions,
            } : undefined,
          });
          setIsChatbotOpen(true);
        }

        if (isTimeout) {
          alert('⏰ Hết thời gian làm bài! Hệ thống đã tự động nộp bài của bạn.');
        }
      }, 3800);
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Lỗi khi nộp bài test thử thách.');
      setSubmittingPhase('IDLE');
    }
  };

  const questions = testData?.questions || [];
  const activeQ = questions[activeQIdx] || null;
  const answeredCount = Object.keys(answers).length + Object.keys(touchedCodingIds).length;

  const currentWebFileState = activeQ && isWeb ? (webFiles[activeQ.id] || { html: defaultHtml, css: defaultCss, js: defaultJs, activeFile: 'index.html' }) : null;

  const getActiveCodeAndLang = () => {
    if (!activeQ) return { code: '', lang: 'html' };

    if (isWeb && currentWebFileState) {
      const activeFile = currentWebFileState.activeFile;
      if (activeFile === 'index.html') return { code: currentWebFileState.html, lang: 'html' };
      if (activeFile === 'style.css') return { code: currentWebFileState.css, lang: 'css' };
      if (activeFile === 'script.js') return { code: currentWebFileState.js, lang: 'javascript' };
    }

    return {
      code: codingAnswers[activeQ.id]?.code || '',
      lang: codingAnswers[activeQ.id]?.language || (isSql ? 'sql' : 'cpp'),
    };
  };

  const activeEditorInfo = getActiveCodeAndLang();
  const currentCombinedHtml = activeQ && isWeb && currentWebFileState ? buildCombinedWebHtml(currentWebFileState) : '';

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[9999999] bg-[#F8FAFC] flex flex-col font-sans overflow-hidden animate-fadeIn text-stone-800 select-none w-screen h-screen">
      {submittingPhase !== 'IDLE' && (
        <div className="absolute inset-0 z-[999999] bg-stone-900/25 backdrop-blur-md flex flex-col items-center justify-center p-6 text-stone-800 animate-fadeIn select-none">
          <div className="max-w-md w-full bg-white/95 border border-amber-200/80 rounded-3xl p-8 shadow-2xl space-y-6 text-center animate-in zoom-in-95 duration-300 ring-1 ring-amber-400/20">
            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-amber-400/50 animate-ping" />
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-xl shadow-amber-500/30">
                <BrainCircuit className="w-8 h-8 animate-pulse" />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-mono font-black uppercase text-amber-700 tracking-widest px-3 py-1 bg-amber-50 rounded-full border border-amber-200 inline-block shadow-2xs">
                ⚡ AI EVALUATION ENGINE
              </span>
              <h3 className="text-base sm:text-lg font-black text-stone-900 leading-snug">
                {submittingPhase === 'GRADING' && '🔍 Đang chấm điểm & kiểm tra cú pháp mã nguồn...'}
                {submittingPhase === 'ANALYZING' && '🤖 AI Code Evaluator đang phân tích bài thực hành...'}
                {submittingPhase === 'PREPARING' && '📊 Đang tổng hợp bảng kết quả chi tiết & AI Feedback...'}
              </h3>
              <p className="text-xs text-stone-500 font-semibold">
                Vui lòng chờ trong giây lát, hệ thống đang xử lý bài nộp của bạn.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <div className="w-full h-3 bg-stone-100 rounded-full overflow-hidden p-0.5 border border-stone-200 shadow-inner">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 rounded-full transition-all duration-500 shadow-xs"
                  style={{
                    width: submittingPhase === 'GRADING' ? '35%' : submittingPhase === 'ANALYZING' ? '70%' : '98%',
                  }}
                />
              </div>

              <div className="grid grid-cols-3 gap-1 text-[11px] font-extrabold pt-1">
                <span className={submittingPhase === 'GRADING' ? 'text-amber-600 font-black scale-105 transition-all' : 'text-stone-400'}>
                  1. Chấm điểm
                </span>
                <span className={submittingPhase === 'ANALYZING' ? 'text-amber-600 font-black scale-105 transition-all' : 'text-stone-400'}>
                  2. AI Phân tích
                </span>
                <span className={submittingPhase === 'PREPARING' ? 'text-emerald-600 font-black scale-105 transition-all' : 'text-stone-400'}>
                  3. Đã sẵn sàng
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
      <header className="h-16 px-6 bg-white border-b border-stone-200 flex items-center justify-between shrink-0 shadow-xs z-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center font-bold">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-[10px] uppercase font-bold text-amber-700">
              <span>BÀI THỬ THÁCH RÚT NGẮN THỜI GIAN</span>
              <span>•</span>
              <span>YÊU CẦU: ≥ {testData?.passThreshold || 90}% CÂU ĐÚNG</span>
              {subjectName && (
                <>
                  <span>•</span>
                  <span className="text-stone-500 font-mono">{subjectName}</span>
                </>
              )}
            </div>
            <h1 className="text-base font-black text-stone-900 tracking-tight mt-0.5">
              {lessonTitle}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!result && (
            <>
              <div className="flex items-center gap-2 px-3.5 py-1.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-900">
                <Clock className="w-4 h-4 text-amber-600 animate-pulse" />
                <span>Thời gian:</span>
                <span className="text-amber-700 font-mono font-black">{formatTimer(timeLeft)}</span>
              </div>

              <button
                onClick={() => handleSubmit(false)}
                disabled={submittingPhase !== 'IDLE'}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Nộp bài</span>
              </button>
            </>
          )}

          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center space-y-3">
          <RefreshCw className="w-8 h-8 text-amber-600 animate-spin" />
          <p className="text-xs font-bold text-stone-600">Đang khởi tạo bài test thử thách...</p>
        </div>
      ) : result ? (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="max-w-4xl w-full mx-auto space-y-6 animate-in zoom-in-95 duration-300">
            <div className={`p-6 sm:p-8 rounded-3xl border shadow-xl flex flex-col md:flex-row items-center justify-between gap-6 ${
              result.isPassed
                ? 'bg-gradient-to-br from-emerald-500/10 via-white to-emerald-500/5 border-emerald-300'
                : 'bg-gradient-to-br from-amber-500/10 via-white to-amber-500/5 border-amber-300'
            }`}>
              <div className="flex items-center gap-5 text-center md:text-left flex-col md:flex-row">
                <div className={`w-20 h-20 rounded-3xl flex items-center justify-center font-black text-2xl text-white shadow-lg shrink-0 ${
                  result.isPassed ? 'bg-emerald-500 shadow-emerald-500/30' : 'bg-amber-500 shadow-amber-500/30'
                }`}>
                  {result.score}%
                </div>

                <div>
                  <div className="flex items-center gap-2 justify-center md:justify-start flex-wrap">
                    <span className={`px-3 py-0.5 rounded-full text-xs font-mono font-black border ${
                      result.isPassed
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-rose-100 text-rose-800 border-rose-300'
                    }`}>
                      {result.isPassed ? '✓ ĐÃ VƯỢT QUA BÀI THỬ THÁCH' : '✕ CHƯA ĐẠT NGƯỠNG RÚT NGẮN'}
                    </span>
                    <span className="text-xs text-stone-500 font-bold">
                      (Ngưỡng yêu cầu: ≥{result.passThreshold}%)
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-black text-stone-900 mt-1">
                    {result.isPassed ? 'Chúc mừng bạn đã hoàn thành Thử thách!' : `Bạn đạt ${result.score}% điểm số bài làm`}
                  </h2>

                  <div className="flex items-center gap-4 text-xs font-bold text-stone-600 mt-2 justify-center md:justify-start flex-wrap">
                    <span className="flex items-center gap-1 font-mono text-stone-900">
                      <Award className="w-4 h-4 text-amber-600" />
                      Số câu đúng: <strong className="text-amber-700">{(result as any).correctCount || 0} / {(result as any).totalQuestions || 0}</strong> câu
                    </span>
                    <span className="flex items-center gap-1 font-mono">
                      <Clock className="w-4 h-4 text-stone-400" />
                      Thời gian làm bài: {Math.floor(((testData?.timeLimitMinutes || 15) * 60 - timeLeft) / 60)} phút {((testData?.timeLimitMinutes || 15) * 60 - timeLeft) % 60} giây
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 w-full md:w-auto shrink-0">
                <button
                  onClick={onClose}
                  className="flex-1 md:flex-none px-6 py-3 bg-stone-900 hover:bg-stone-800 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all cursor-pointer text-center"
                >
                  Quay lại bài học
                </button>
              </div>
            </div>

            {result.aiFeedback && (
              <div className="p-5 bg-amber-50/90 border border-amber-200 rounded-3xl space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-amber-950 flex items-center gap-2 text-xs uppercase tracking-wider">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>ĐÁNH GIÁ TỪ TRỢ LÝ AI:</span>
                  </h4>
                </div>
                <p className="text-xs text-stone-800 font-semibold leading-relaxed">
                  {result.aiFeedback.overview}
                </p>

                {result.aiFeedback.areasToImprove && result.aiFeedback.areasToImprove.length > 0 && (
                  <div className="pt-2 border-t border-amber-200/80">
                    <span className="text-[11px] font-bold text-amber-950 uppercase tracking-wider block mb-1">
                      Các phần kiến thức cần ôn tập bổ sung:
                    </span>
                    <ul className="list-disc list-inside text-xs text-amber-950 space-y-0.5">
                      {result.aiFeedback.areasToImprove.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {!result.isPassed && result.hasAiInserted && (
              <div className="p-4 bg-orange-50 border border-orange-200 rounded-2xl text-xs text-orange-950 font-bold flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-orange-600 shrink-0" />
                <span>AI đã tự động khởi tạo các bài tập bổ trợ cá nhân hóa ở trang bài học cho bạn!</span>
              </div>
            )}

            <div className="bg-white border border-stone-200 rounded-3xl p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-stone-200 pb-4">
                <div>
                  <h3 className="text-sm font-black text-stone-900 uppercase tracking-wider">
                    CHI TIẾT ĐÁP ÁN & ĐỐI CHIẾU BÀI LÀM VỪA NỘP
                  </h3>
                  <p className="text-xs text-stone-500 font-semibold mt-0.5">
                    Đối chiếu câu trả lời của bạn với đáp án chuẩn và giải thích chi tiết
                  </p>
                </div>
                <span className="px-3 py-1 bg-stone-100 border border-stone-200 rounded-full text-xs font-mono font-extrabold text-stone-700">
                  Tổng {questions.length} câu
                </span>
              </div>

              <div className="space-y-4">
                {questions.map((q: any, qIdx: number) => {
                  const isCoding = q.type === 'CODING';
                  const studentSelectedOpt = answers[q.id];
                  const qRes = (result as any)?.details?.[q.id];
                  const correctOptIdx = qRes?.correctAnswer !== undefined ? Number(qRes.correctAnswer) : Number(q.correctIndex);
                  
                  let isCorrect = false;
                  if (!isCoding) {
                    isCorrect = qRes ? Boolean(qRes.isCorrect) : (studentSelectedOpt !== undefined && !isNaN(correctOptIdx) && Number(studentSelectedOpt) === correctOptIdx);
                  } else {
                    const codingEval = qRes || (result as any)?.codingEvaluations?.[q.id] || (result as any)?.codingAnswers?.[q.id];
                    if (codingEval && typeof codingEval.isPassed === 'boolean') {
                      isCorrect = codingEval.isPassed;
                    } else if (codingEval && typeof codingEval.isCorrect === 'boolean') {
                      isCorrect = codingEval.isCorrect;
                    } else {
                      const studentCode = (codingAnswers[q.id]?.code || '').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/.*/g, '').trim();
                      isCorrect = studentCode.length > 15;
                    }
                  }

                  let cleanQuestion = (q.question || q.title || '')
                    .replace(/^câu\s*hỏi\s*(củng\s*cố\s*kiến\s*thức\s*môn\s*.*?\s*cho\s*|về\s*|trắc\s*nghiệm\s*)?/i, '')
                    .replace(/^nêu\s*câu\s*hỏi\s*:/i, '')
                    .trim();

                  return (
                    <div
                      key={qIdx}
                      className={`p-4 rounded-2xl border bg-white space-y-3 transition-all ${
                        isCorrect ? 'border-stone-200' : 'border-rose-200 ring-1 ring-rose-300/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs sm:text-sm font-bold text-stone-900 leading-snug">
                          <span className="font-extrabold text-amber-700 mr-2">
                            Câu {qIdx + 1}:
                          </span>
                          {cleanQuestion}
                        </p>

                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 border ${
                          isCorrect
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-rose-100 text-rose-800 border-rose-300'
                        }`}>
                          {isCorrect ? '✓ Đúng' : '✕ Sai'}
                        </span>
                      </div>

                      {!isCoding && q.options && Array.isArray(q.options) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                          {q.options.map((opt: string, optIdx: number) => {
                            const isStudentChoice = studentSelectedOpt === optIdx;
                            const isCorrectOpt = !isNaN(correctOptIdx) && correctOptIdx === optIdx;

                            let optStyle = 'bg-stone-50 border-stone-200 text-stone-700';
                            if (isCorrectOpt) {
                              optStyle = 'bg-emerald-100/90 border-emerald-400 text-emerald-950 font-extrabold ring-1 ring-emerald-500/40';
                            } else if (isStudentChoice && !isCorrectOpt) {
                              optStyle = 'bg-rose-100/90 border-rose-400 text-rose-950 font-bold';
                            }

                            return (
                              <div
                                key={optIdx}
                                className={`p-3 rounded-xl border text-xs flex items-center justify-between ${optStyle}`}
                              >
                                <div className="flex items-center gap-2">
                                  <span className={`w-5 h-5 rounded-md text-[10px] font-mono font-bold flex items-center justify-center ${
                                    isCorrectOpt ? 'bg-emerald-600 text-white' : isStudentChoice ? 'bg-rose-600 text-white' : 'bg-stone-200 text-stone-700'
                                  }`}>
                                    {String.fromCharCode(65 + optIdx)}
                                  </span>
                                  <span>{opt}</span>
                                </div>

                                {isCorrectOpt && isStudentChoice && (
                                  <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-emerald-600 text-white shrink-0 shadow-xs">
                                    ✓ Bạn chọn đúng
                                  </span>
                                )}

                                {isCorrectOpt && !isStudentChoice && (
                                  <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-emerald-600 text-white shrink-0 shadow-xs">
                                    ✓ Đáp án đúng
                                  </span>
                                )}

                                {!isCorrectOpt && isStudentChoice && (
                                  <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-rose-600 text-white shrink-0 shadow-xs">
                                    ✕ Bạn chọn (Sai)
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {isCoding && (
                        <div className="pt-1 space-y-3">
                          <div className="p-3.5 bg-amber-50/90 border border-amber-200/90 rounded-2xl space-y-2 text-xs text-amber-950">
                            <div className="flex items-center justify-between font-black text-amber-900 border-b border-amber-200/80 pb-1.5">
                              <span className="flex items-center gap-1.5">
                                <Sparkles className="w-4 h-4 text-amber-600" />
                                <span>Đánh giá & Nhận xét từ AI:</span>
                              </span>
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black border ${
                                isCorrect ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-rose-100 text-rose-800 border-rose-300'
                              }`}>
                                {isCorrect ? '✓ Đạt yêu cầu thực hành' : '✕ Chưa đạt yêu cầu thực hành'}
                              </span>
                            </div>
                            {qRes?.overview || (result as any)?.codingEvaluations?.[q.id]?.overview ? (
                              <div className="space-y-2 text-stone-800 leading-relaxed font-sans text-xs">
                                <div className="font-bold text-stone-900 flex items-start gap-1.5">
                                  <span className="text-amber-600 select-none">📌</span>
                                  <span>{qRes?.overview || (result as any)?.codingEvaluations?.[q.id]?.overview}</span>
                                </div>
                                {((qRes?.strengths || (result as any)?.codingEvaluations?.[q.id]?.strengths) || []).length > 0 && (
                                  <div className="pl-4 space-y-0.5">
                                    <span className="font-extrabold text-emerald-800 text-[11px] uppercase tracking-wide flex items-center gap-1">
                                      💪 Điểm mạnh:
                                    </span>
                                    <ul className="list-disc pl-4 text-emerald-900 space-y-0.5 font-medium">
                                      {((qRes?.strengths || (result as any)?.codingEvaluations?.[q.id]?.strengths) || []).map((s: string, idx: number) => (
                                        <li key={idx}>{s}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {((qRes?.improvements || (result as any)?.codingEvaluations?.[q.id]?.improvements) || []).length > 0 && (
                                  <div className="pl-4 space-y-0.5">
                                    <span className="font-extrabold text-rose-800 text-[11px] uppercase tracking-wide flex items-center gap-1">
                                      🛠️ Điểm cần cải thiện:
                                    </span>
                                    <ul className="list-disc pl-4 text-rose-900 space-y-0.5 font-medium">
                                      {((qRes?.improvements || (result as any)?.codingEvaluations?.[q.id]?.improvements) || []).map((imp: string, idx: number) => (
                                        <li key={idx}>{imp}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <p className="text-stone-800 font-semibold leading-relaxed">
                                {qRes?.feedback || (result as any)?.codingEvaluations?.[q.id]?.feedback || (result as any)?.codingAnswers?.[q.id]?.feedback || (
                                  isSql
                                    ? (isCorrect
                                        ? 'Câu lệnh SQL truy vấn hợp lệ và đáp ứng đúng yêu cầu của bài học.'
                                        : 'Câu lệnh SQL chưa đúng cú pháp hoặc chưa đáp ứng điều kiện truy vấn đề bài.')
                                    : (isCorrect
                                        ? 'Cú pháp mã nguồn HTML/CSS/JS đáp ứng yêu cầu bài học.'
                                        : 'Mã nguồn còn thiếu một số phần tử hoặc thuộc tính bắt buộc của đề bài.')
                                )}
                              </p>
                            )}
                          </div>

                          <div>
                            <button
                              type="button"
                              onClick={() => setShowSubmittedCode((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                              className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 border border-stone-300 text-stone-700 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-2 active:scale-95"
                            >
                              <Code2 className="w-4 h-4 text-amber-600" />
                              <span>{showSubmittedCode[q.id] ? 'Ẩn đoạn code bạn nộp' : '💻 Xem mã nguồn bạn đã nộp'}</span>
                              {showSubmittedCode[q.id] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>

                            {showSubmittedCode[q.id] && (
                              <div className="mt-2 p-3.5 bg-stone-100/90 rounded-2xl border border-stone-300 animate-fadeIn space-y-1.5 shadow-2xs">
                                <span className="text-[10px] font-mono uppercase text-stone-500 font-bold block">
                                  MÃ NGUỒN ĐÃ NỘP (SUBMITTED CODE):
                                </span>
                                <pre className="text-stone-700 font-mono text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed font-normal">
                                  {codingAnswers[q.id]?.code || '// Không có mã nguồn nào được viết'}
                                </pre>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {q.explanation && (
                        <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl text-xs text-amber-950">
                          <strong>💡 Lời giải chi tiết:</strong> {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden p-4 gap-4">
          <aside className="w-64 shrink-0 flex flex-col gap-3 h-full overflow-hidden">
            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-2xs">
              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Đã trả lời</span>
              <div className="text-xl font-black text-stone-900 font-mono">
                <span className="text-amber-600">{answeredCount}</span> / {questions.length}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-2xs flex-1 flex flex-col min-h-0 overflow-hidden">
              <h3 className="text-[11px] font-black text-stone-500 uppercase tracking-wider mb-2">
                DANH SÁCH CÂU HỎI
              </h3>
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                {questions.map((q, idx) => {
                  const isAnswered = q.type === 'QUIZ' ? answers[q.id] !== undefined : Boolean(touchedCodingIds[q.id]);
                  const isActive = activeQIdx === idx;

                  return (
                    <button
                      key={q.id}
                      onClick={() => setActiveQIdx(idx)}
                      className={`w-full p-2.5 rounded-xl border text-left text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                        isActive
                          ? 'bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-400/30'
                          : isAnswered
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <span className="truncate">
                        {idx + 1}. {q.type === 'QUIZ' ? 'Quiz' : 'Coding'}: {q.question || q.title}
                      </span>
                      {isAnswered && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          <main className="flex-1 bg-white rounded-2xl border border-stone-200 shadow-2xs p-6 flex flex-col min-h-0 overflow-hidden">
            {activeQ && (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden space-y-3">
                {activeQ.type === 'QUIZ' && (
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                    <h3 className="text-sm font-extrabold text-stone-900 leading-relaxed">
                      Câu {activeQIdx + 1}: {activeQ.question}
                    </h3>

                    <div className="space-y-2.5 pt-2">
                      {activeQ.options?.map((opt: string, optIdx: number) => {
                        const isSelected = answers[activeQ.id] === optIdx;
                        const label = String.fromCharCode(65 + optIdx);

                        return (
                          <div
                            key={optIdx}
                            onClick={() => handleSelectQuizOption(activeQ.id, optIdx)}
                            className={`p-3.5 border rounded-2xl transition-all cursor-pointer flex items-center gap-3 ${
                              isSelected
                                ? 'bg-amber-50 border-amber-400 text-amber-950 font-extrabold shadow-2xs'
                                : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                            }`}
                          >
                            <span className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono font-extrabold text-xs shrink-0 ${
                              isSelected ? 'bg-amber-500 text-white' : 'bg-white border border-stone-300 text-stone-600'
                            }`}>
                              {label}
                            </span>
                            <span className="text-xs font-medium">{opt}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeQ.type === 'CODING' && (
                  <div className="flex-1 flex flex-col min-h-0 overflow-hidden space-y-2">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-stone-200 shrink-0">
                      <div className="flex items-center gap-2 font-black text-xs text-stone-900 truncate flex-1 min-w-0">
                        <span className="px-2.5 py-1 rounded-lg font-mono text-[11px] bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
                          CÂU HỎI {activeQIdx + 1}
                        </span>
                        <h3 className="truncate font-extrabold text-sm text-stone-900">
                          {activeQ.title || 'Bài tập thực hành'}
                        </h3>
                      </div>

                      {isWeb && (
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1 p-0.5 bg-stone-200/80 rounded-xl">
                            <button
                              onClick={() => setWebTab('split')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer flex items-center gap-1 ${
                                webTab === 'split' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                              }`}
                            >
                              <Layout className="w-3.5 h-3.5 text-amber-600" />
                              <span>Chia đôi</span>
                            </button>
                            <button
                              onClick={() => setWebTab('editor')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer flex items-center gap-1 ${
                                webTab === 'editor' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                              }`}
                            >
                              <Code2 className="w-3.5 h-3.5 text-blue-600" />
                              <span>Editor</span>
                            </button>
                            <button
                              onClick={() => setWebTab('preview')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer flex items-center gap-1 ${
                                webTab === 'preview' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Live Preview</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const blob = new Blob([currentCombinedHtml], { type: 'text/html;charset=utf-8' });
                              const blobUrl = URL.createObjectURL(blob);
                              window.open(blobUrl, '_blank');
                            }}
                            className="px-2.5 py-1 bg-white hover:bg-stone-50 border border-stone-300 rounded-xl text-blue-600 font-extrabold text-[11px] flex items-center gap-1 cursor-pointer shadow-2xs transition-all"
                            title="Mở giao diện trong tab mới"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Mở tab mới</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="px-3 py-1.5 bg-amber-50/70 border border-amber-200/80 rounded-xl text-xs text-amber-950 font-bold flex items-center gap-2 shrink-0">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">
                        <strong className="text-amber-900">Yêu cầu:</strong> {activeQ.problemDescription}
                      </span>
                    </div>

                    {isWeb ? (
                      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                        <div className="flex-1 flex min-h-0 border border-stone-300/80 rounded-2xl overflow-hidden shadow-xl bg-stone-950">
                          {(webTab === 'split' || webTab === 'editor') && (
                            <div className={`${webTab === 'split' ? 'w-1/2 border-r border-slate-800' : 'w-full'} h-full flex flex-col bg-[#0F172A]`}>
                              <div className="h-9 px-3 bg-[#1E293B] border-b border-slate-800/80 flex items-center justify-between shrink-0 select-none overflow-x-auto">
                                <div className="flex items-center gap-2">
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="w-3 h-3 rounded-full bg-[#FF5F56] border border-[#E0443E]"></span>
                                    <span className="w-3 h-3 rounded-full bg-[#FFBD2E] border border-[#DEA123]"></span>
                                    <span className="w-3 h-3 rounded-full bg-[#27C93F] border border-[#1AAB29]"></span>
                                  </div>

                                  <div className="flex items-center gap-1 ml-2">
                                    <button
                                      type="button"
                                      onClick={() => handleSwitchWebFile(activeQ.id, 'index.html')}
                                      className={`px-2.5 py-0.5 rounded-md font-mono text-[11px] font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                                        currentWebFileState?.activeFile === 'index.html'
                                          ? 'bg-[#0F172A] text-orange-400 border-slate-700/80 shadow-xs'
                                          : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200'
                                      }`}
                                    >
                                      <Code2 className="w-3.5 h-3.5 text-orange-400" />
                                      <span>index.html</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleSwitchWebFile(activeQ.id, 'style.css')}
                                      className={`px-2.5 py-0.5 rounded-md font-mono text-[11px] font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                                        currentWebFileState?.activeFile === 'style.css'
                                          ? 'bg-[#0F172A] text-sky-400 border-slate-700/80 shadow-xs'
                                          : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200'
                                      }`}
                                    >
                                      <FileText className="w-3.5 h-3.5 text-sky-400" />
                                      <span>style.css</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleSwitchWebFile(activeQ.id, 'script.js')}
                                      className={`px-2.5 py-0.5 rounded-md font-mono text-[11px] font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                                        currentWebFileState?.activeFile === 'script.js'
                                          ? 'bg-[#0F172A] text-amber-400 border-slate-700/80 shadow-xs'
                                          : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200'
                                      }`}
                                    >
                                      <Terminal className="w-3.5 h-3.5 text-amber-400" />
                                      <span>script.js</span>
                                    </button>
                                  </div>
                                </div>
                                <span className="text-[10px] font-mono text-slate-400 hidden md:inline">
                                  {activeEditorInfo.lang.toUpperCase()}
                                </span>
                              </div>

                              <div className="flex-1 min-h-0">
                                <MonacoWrapper
                                  value={activeEditorInfo.code}
                                  onChange={(val) => handleCodingCodeChange(activeQ.id, val || '')}
                                  language={activeEditorInfo.lang}
                                  theme="vs-dark"
                                  readOnly={false}
                                  disableCopyPaste={true}
                                />
                              </div>
                            </div>
                          )}

                          {(webTab === 'split' || webTab === 'preview') && (
                            <div className={`${webTab === 'split' ? 'w-1/2' : 'w-full'} h-full bg-white flex flex-col`}>
                              <div className="h-9 px-3 bg-[#0F172A] border-b border-slate-800 flex items-center justify-between shrink-0 select-none">
                                <div className="flex items-center gap-2 flex-1 max-w-md">
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="w-3 h-3 rounded-full bg-[#FF5F56] border border-[#E0443E]"></span>
                                    <span className="w-3 h-3 rounded-full bg-[#FFBD2E] border border-[#DEA123]"></span>
                                    <span className="w-3 h-3 rounded-full bg-[#27C93F] border border-[#1AAB29]"></span>
                                  </div>

                                  <div className="flex-1 ml-2 px-2.5 py-0.5 rounded-md bg-[#1E293B] border border-slate-700/60 flex items-center gap-1.5 text-[11px] font-mono text-slate-300 truncate">
                                    <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                                    <span className="truncate text-slate-300">https://arena-judge.edu/preview/index.html</span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => setIframeKey((prev) => prev + 1)}
                                    className="p-1 text-slate-400 hover:text-white rounded transition-colors cursor-pointer"
                                    title="Tải lại giao diện"
                                  >
                                    <RotateCw className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-mono font-bold border border-emerald-500/30">
                                    ● LIVE PREVIEW
                                  </span>
                                </div>
                              </div>

                              <iframe
                                key={iframeKey}
                                title="web-live-preview"
                                srcDoc={currentCombinedHtml}
                                className="w-full flex-1 border-none bg-white"
                                sandbox="allow-scripts"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ) : isSql ? (
                      <div className="flex-1 flex flex-col min-h-0 border border-slate-800 rounded-2xl overflow-hidden shadow-xl bg-[#0F172A]">
                        <div className="h-9 px-3 bg-[#1E293B] border-b border-slate-800 flex items-center justify-between text-xs select-none">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-full bg-[#FF5F56]"></span>
                              <span className="w-3 h-3 rounded-full bg-[#FFBD2E]"></span>
                              <span className="w-3 h-3 rounded-full bg-[#27C93F]"></span>
                            </div>
                            <span className="ml-2 px-2.5 py-0.5 rounded bg-[#0F172A] text-sky-400 font-mono text-[11px] font-bold flex items-center gap-1.5 border border-slate-700/60">
                              <Database className="w-3.5 h-3.5 text-sky-400" />
                              <span>query.sql</span>
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleRunSqlTryout(activeQ.id)}
                              disabled={sqlRunning[activeQ.id]}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>{sqlRunning[activeQ.id] ? 'Đang thực thi...' : '▶ Chạy thử SQL'}</span>
                            </button>
                            <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 hidden sm:inline">
                              ● CONNECTED TO SQL ENGINE
                            </span>
                          </div>
                        </div>
                        <div className="flex-1 min-h-0">
                          <MonacoWrapper
                            value={activeEditorInfo.code}
                            onChange={(val) => handleCodingCodeChange(activeQ.id, val || '')}
                            language="sql"
                            theme="vs-dark"
                            readOnly={false}
                          />
                        </div>

                        {sqlTryoutResults[activeQ.id] && (
                          <div className="h-44 bg-[#0B1120] border-t border-slate-800 p-3 flex flex-col min-h-0 text-xs overflow-hidden">
                            <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-800 shrink-0">
                              <span className="font-mono text-[11px] font-black text-sky-400 flex items-center gap-1.5 uppercase">
                                <Terminal className="w-3.5 h-3.5 text-sky-400" />
                                <span>KẾT QUẢ CHẠY THỬ TRUY VẤN SQL:</span>
                              </span>
                              {sqlTryoutResults[activeQ.id]?.runtimeMs !== undefined && (
                                <span className="text-[10px] font-mono text-slate-400">
                                  Thời gian: {sqlTryoutResults[activeQ.id].runtimeMs}ms
                                </span>
                              )}
                            </div>

                            <div className="flex-1 overflow-auto">
                              {sqlTryoutResults[activeQ.id].error ? (
                                <div className="p-2.5 bg-rose-950/60 border border-rose-800/80 rounded-xl text-rose-300 font-mono text-xs leading-relaxed">
                                  <strong>❌ Lỗi thực thi SQL:</strong> {sqlTryoutResults[activeQ.id].error}
                                </div>
                              ) : sqlTryoutResults[activeQ.id].columns && sqlTryoutResults[activeQ.id].columns.length > 0 ? (
                                <table className="w-full text-left font-mono text-[11px] border-collapse">
                                  <thead>
                                    <tr className="bg-slate-800 text-sky-300">
                                      {sqlTryoutResults[activeQ.id].columns.map((col, cIdx) => (
                                        <th key={cIdx} className="p-1.5 border border-slate-700 font-bold">
                                          {col}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {sqlTryoutResults[activeQ.id].rows.map((row, rIdx) => (
                                      <tr key={rIdx} className="border-b border-slate-800 hover:bg-slate-800/50 text-slate-200">
                                        {row.map((cell, cIdx) => (
                                          <td key={cIdx} className="p-1.5 border border-slate-800/80">
                                            {cell === null ? <em className="text-slate-500">NULL</em> : String(cell)}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              ) : (
                                <div className="p-2 text-emerald-400 font-mono text-xs">
                                  ✓ Câu lệnh SQL thực thi thành công. (0 dòng được trả về)
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col min-h-0 border border-slate-800 rounded-2xl overflow-hidden shadow-xl bg-[#0F172A]">
                        <div className="h-9 px-3 bg-[#1E293B] border-b border-slate-800 flex items-center justify-between text-xs select-none">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-full bg-[#FF5F56]"></span>
                              <span className="w-3 h-3 rounded-full bg-[#FFBD2E]"></span>
                              <span className="w-3 h-3 rounded-full bg-[#27C93F]"></span>
                            </div>
                            <span className="ml-2 px-2.5 py-0.5 rounded bg-[#0F172A] text-purple-400 font-mono text-[11px] font-bold flex items-center gap-1.5 border border-slate-700/60">
                              <Terminal className="w-3.5 h-3.5 text-purple-400" />
                              <span>main.cpp</span>
                            </span>
                          </div>
                        </div>
                        <div className="flex-1 min-h-0">
                          <MonacoWrapper
                            value={activeEditorInfo.code}
                            onChange={(val) => handleCodingCodeChange(activeQ.id, val || '')}
                            language={activeEditorInfo.lang}
                            theme="vs-dark"
                            readOnly={false}
                            disableCopyPaste={true}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-stone-150 pt-3 shrink-0">
                  <button
                    onClick={() => setActiveQIdx((prev) => Math.max(0, prev - 1))}
                    disabled={activeQIdx === 0}
                    className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition-all cursor-pointer disabled:opacity-40"
                  >
                    Câu trước
                  </button>

                  <button
                    onClick={() => setActiveQIdx((prev) => Math.min(questions.length - 1, prev + 1))}
                    disabled={activeQIdx === questions.length - 1}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer disabled:opacity-40"
                  >
                    Câu tiếp theo
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      <ArenaChatbot exerciseContext={chatbotContext} autoOpen={isChatbotOpen} zIndex="z-[99999999]" />
    </div>,
    document.body,
  );
};
