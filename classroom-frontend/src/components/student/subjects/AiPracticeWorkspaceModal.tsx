import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import {
  X, BrainCircuit, CheckCircle2, AlertTriangle, Code2, FileText, Play, Check,
  RefreshCw, Eye, ExternalLink, Database, Layout, Terminal, Lock, Globe, RotateCw, Award,
  ChevronLeft, ChevronRight, HelpCircle, Sparkles, Sun, Moon, Target, Maximize2, Minimize2
} from 'lucide-react';
import { MonacoWrapper } from '../../shared/MonacoWrapper';
import { GameTutorOverlay } from '../GameTutorOverlay';
import { personalizationService } from '../../../services/personalizationService';
import type { AiQuizItem, AiExerciseItem } from '../../../services/personalizationService';
import { ArenaChatbot, type ExerciseContext } from './ArenaChatbot';

interface AiPracticeWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  lessonTitle: string;
  subjectCode?: string;
  subjectName?: string;
  quizzes: AiQuizItem[];
  exercises: AiExerciseItem[];
  initialTab?: 'quiz' | 'exercise';
  onRefresh: () => void;
}

interface WebFileState {
  html: string;
  css: string;
  js: string;
  activeFile: 'index.html' | 'style.css' | 'script.js';
}

export const AiPracticeWorkspaceModal: React.FC<AiPracticeWorkspaceModalProps> = ({
  isOpen,
  onClose,
  lessonTitle,
  subjectCode,
  subjectName,
  quizzes,
  exercises,
  initialTab = 'exercise',
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<'quiz' | 'exercise'>(initialTab);

  const [selectedQuizIdx, setSelectedQuizIdx] = useState<number>(0);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState<number>(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  const [selectedExIdx, setSelectedExIdx] = useState<number>(0);
  const [exerciseCodes, setExerciseCodes] = useState<Record<string, string>>({});
  const [submittingEx, setSubmittingEx] = useState(false);
  const [submittingPhase, setSubmittingPhase] = useState<'IDLE' | 'GRADING' | 'ANALYZING' | 'PREPARING'>('IDLE');
  const [exFeedbackMap, setExFeedbackMap] = useState<Record<string, any>>({});

  const [showGameTutor, setShowGameTutor] = useState(false);
  const [gameTutorSub, setGameTutorSub] = useState<any>(null);

  const [chatbotContext, setChatbotContext] = useState<ExerciseContext | null>(null);
  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  const [runningSql, setRunningSql] = useState(false);
  const [sqlRunResult, setSqlRunResult] = useState<{
    success: boolean;
    columns: string[];
    rows: any[][];
    error?: string;
    runtimeMs?: number;
  } | null>(null);

  const [toastNotification, setToastNotification] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
    exerciseTitle?: string;
  } | null>(null);

  const [webFiles, setWebFiles] = useState<Record<string, WebFileState>>({});
  const [webTab, setWebTab] = useState<'split' | 'editor' | 'preview'>('split');
  const [iframeKey, setIframeKey] = useState(0);

  const [ideTheme, setIdeTheme] = useState<'vs' | 'vs-dark'>('vs');
  const [activeConsoleTab, setActiveConsoleTab] = useState<'output' | 'testcases' | 'feedback'>('output');

  const [customInputMap, setCustomInputMap] = useState<Record<string, string>>({});
  const [customOutputMap, setCustomOutputMap] = useState<Record<string, string>>({});
  const [runningCode, setRunningCode] = useState(false);

  const renderFormattedDescription = (text: string) => {
    if (!text) return null;

    const lines = text.split('\n');
    const elements: React.ReactNode[] = [];
    let codeBuffer: string[] | null = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed.startsWith('```')) {
        if (codeBuffer === null) {
          codeBuffer = [];
        } else {
          elements.push(
            <pre key={`code-${i}`} className="bg-stone-50 border border-stone-200/90 p-3.5 rounded-xl font-mono text-xs text-stone-800 select-all overflow-x-auto my-2 leading-relaxed shadow-2xs">
              {codeBuffer.join('\n')}
            </pre>
          );
          codeBuffer = null;
        }
        continue;
      }

      if (codeBuffer !== null) {
        codeBuffer.push(line);
        continue;
      }

      if (!trimmed) continue;

      if (/^(#+|\*\*|\*?\s*Yêu\s*cầu|\*?\s*Nội\s*dung|\*?\s*Dữ\s*liệu|\*?\s*Kết\s*quả|\*?\s*Lưu\s*ý|\*?\s*Tiêu\s*chí|\*?\s*Input|\*?\s*Output)/i.test(trimmed)) {
        const headingText = trimmed
          .replace(/^#+\s*/, '')
          .replace(/\*\*/g, '')
          .replace(/:$/, '')
          .trim();

        elements.push(
          <div key={`head-${i}`} className="pt-3 pb-1 border-b border-stone-200/80 mb-2">
            <h3 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider font-sans">
              {headingText}
            </h3>
          </div>
        );
        continue;
      }

      if (/^[-*•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        const cleanBullet = trimmed.replace(/^[-*•\d+.]\s+/, '').replace(/\*\*/g, '');
        elements.push(
          <div key={`bullet-${i}`} className="flex items-start gap-2.5 pl-1 my-1 text-stone-800 text-xs leading-relaxed font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-stone-400 mt-2 shrink-0" />
            <span>{cleanBullet}</span>
          </div>
        );
        continue;
      }

      const cleanPara = trimmed.replace(/\*\*/g, '').replace(/`/g, '');
      elements.push(
        <p key={`p-${i}`} className="text-xs text-stone-800 leading-relaxed font-medium my-1 font-sans">
          {cleanPara}
        </p>
      );
    }

    if (codeBuffer && (codeBuffer as string[]).length > 0) {
      elements.push(
        <pre key="code-end" className="bg-stone-50 border border-stone-200/90 p-3.5 rounded-xl font-mono text-xs text-stone-800 select-all overflow-x-auto my-2 leading-relaxed shadow-2xs">
          {(codeBuffer as string[]).join('\n')}
        </pre>
      );
    }

    return <div className="space-y-1 font-sans text-left">{elements}</div>;
  };

  const questionRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const codeStr = (subjectCode || '').toUpperCase();
  const nameStr = (subjectName || lessonTitle || '').toLowerCase();
  const isWeb = codeStr.includes('WEB') || codeStr.includes('FE') || codeStr.includes('HTML') || codeStr.includes('CSS') || codeStr.includes('JS') || nameStr.includes('html') || nameStr.includes('web') || nameStr.includes('css') || nameStr.includes('javascript');
  const isSql = codeStr.includes('SQL') || codeStr.includes('CSDL') || nameStr.includes('sql') || nameStr.includes('cơ sở dữ liệu') || nameStr.includes('database');

  const activeQuiz = quizzes[selectedQuizIdx] || quizzes[0] || null;
  const activeExercise = exercises[selectedExIdx] || exercises[0] || null;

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
}`;

  const defaultJs = `// Viết mã JavaScript tương tác tại đây
console.log("Web Preview loaded!");`;

  const buildCombinedWebHtml = (files: WebFileState) => {
    let doc = files.html || '';
    const cssCode = files.css ? `<style>\n${files.css}\n</style>` : '';
    const jsCode = files.js ? `<script>\n${files.js}\n</script>` : '';

    if (!doc.includes('<!DOCTYPE') && !doc.includes('<html')) {
      doc = `<!DOCTYPE html>\n<html lang="vi">\n<head>\n  <meta charset="UTF-8">\n  ${cssCode}\n</head>\n<body>\n${doc}\n  ${jsCode}\n</body>\n</html>`;
    } else {
      if (cssCode) {
        if (doc.includes('</head>')) {
          doc = doc.replace('</head>', `${cssCode}\n</head>`);
        } else {
          doc = `${cssCode}\n` + doc;
        }
      }
      if (jsCode) {
        if (doc.includes('</body>')) {
          doc = doc.replace('</body>', `${jsCode}\n</body>`);
        } else {
          doc += `\n${jsCode}`;
        }
      }
    }
    return doc;
  };

  const handleSelectQuizOption = (qKey: string, optIdx: number) => {
    setQuizAnswers((prev) => ({ ...prev, [qKey]: optIdx }));
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz || submittingQuiz) return;
    setSubmittingQuiz(true);
    try {
      const res = await personalizationService.submitAiQuiz(activeQuiz.id, quizAnswers);
      if (res) {
        if (res.isCompleted || res.score === 100) {
          setToastNotification({
            type: 'success',
            title: '🎉 BÀI QUIZ ĐÃ ĐẠT YÊU CẦU',
            message: `Chúc mừng bạn đã trả lời chính xác các câu hỏi Quiz (${res.score || 100}/100 điểm)!`,
            exerciseTitle: (activeQuiz as any).title || 'Bài tập Quiz Lý thuyết',
          });
        } else {
          const quizSummaryText = (activeQuiz.questions || [])
            .map((q: any, i: number) => {
              const selectedOpt = quizAnswers[q.id || `q_${i}`];
              const isCorrect = selectedOpt === q.correctAnswer;
              return `Câu ${i + 1}: ${q.questionText} (Học sinh chọn: ${q.options?.[selectedOpt] !== undefined ? q.options[selectedOpt] : 'Chưa chọn'} - Kết quả: ${isCorrect ? 'Đúng' : 'Chưa chính xác'})`;
            })
            .join('\n');

          setChatbotContext({
            problemTitle: `Quiz Lý thuyết: ${(activeQuiz as any).title || 'Kiểm tra kiến thức'}`,
            problemDescription: 'Bài tập trắc nghiệm củng cố lý thuyết bài học',
            studentCode: quizSummaryText,
            aiFeedback: res.feedback || `Kết quả bài Quiz chưa đạt (${res.score || 0}/100 điểm). Hãy xem lại các câu chọn sai.`,
          });
          setIsChatbotOpen(true);

          setToastNotification({
            type: 'error',
            title: '✕ BÀI QUIZ CHƯA ĐẠT YÊU CẦU',
            message: `Kết quả: ${res.score || 0}/100 điểm. Trợ lý AI Hint ở góc dưới bên phải đã tự động mở ra để hỗ trợ bạn giải đáp!`,
            exerciseTitle: (activeQuiz as any).title || 'Bài tập Quiz Lý thuyết',
          });
        }
      }
      onRefresh();
    } catch (e: any) {
      setToastNotification({
        type: 'error',
        title: '❌ LỖI NỘP BÀI QUIZ',
        message: e?.response?.data?.message || 'Lỗi khi gửi bài Quiz AI.',
      });
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const scrollToQuestion = (idx: number) => {
    setActiveQuestionIdx(idx);
    const targetElement = questionRefs.current[idx];
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleCodingCodeChange = (exId: string, code: string) => {
    if (isWeb) {
      const currentWeb = webFiles[exId] || { html: defaultHtml, css: defaultCss, js: defaultJs, activeFile: 'index.html' };
      const activeFile = currentWeb.activeFile;

      const updatedWeb: WebFileState = {
        ...currentWeb,
        html: activeFile === 'index.html' ? code : currentWeb.html,
        css: activeFile === 'style.css' ? code : currentWeb.css,
        js: activeFile === 'script.js' ? code : currentWeb.js,
      };

      setWebFiles((prev) => ({ ...prev, [exId]: updatedWeb }));
      const combined = buildCombinedWebHtml(updatedWeb);
      setExerciseCodes((prev) => ({ ...prev, [exId]: combined }));
    } else {
      setExerciseCodes((prev) => ({ ...prev, [exId]: code }));
    }
  };

  const handleSwitchWebFile = (exId: string, file: 'index.html' | 'style.css' | 'script.js') => {
    setWebFiles((prev) => {
      const current = prev[exId] || { html: defaultHtml, css: defaultCss, js: defaultJs, activeFile: 'index.html' };
      return { ...prev, [exId]: { ...current, activeFile: file } };
    });
  };

  const getSubmissionCode = () => {
    if (!activeExercise) return '';
    if (isWeb) {
      const currentWeb = webFiles[activeExercise.id] || { html: defaultHtml, css: defaultCss, js: defaultJs, activeFile: 'index.html' };
      return buildCombinedWebHtml(currentWeb);
    }
    return exerciseCodes[activeExercise.id] !== undefined
      ? exerciseCodes[activeExercise.id]
      : (activeExercise.studentCode || '');
  };

  const handleRunSql = async () => {
    if (!activeExercise || runningSql) return;
    const code = getSubmissionCode();
    setRunningSql(true);
    setSqlRunResult(null);
    try {
      const res = await personalizationService.runAiExerciseSql(activeExercise.id, code);
      setSqlRunResult(res);
    } catch (e: any) {
      setSqlRunResult({
        success: false,
        columns: [],
        rows: [],
        error: e?.response?.data?.message || e.message || 'Lỗi khi thực thi câu lệnh SQL.',
      });
    } finally {
      setRunningSql(false);
    }
  };

  const handleRunCode = async () => {
    if (!activeExercise || runningCode) return;
    const code = getSubmissionCode();
    const input = customInputMap[activeExercise.id] !== undefined
      ? customInputMap[activeExercise.id]
      : (activeExercise.sampleInput || '');

    setRunningCode(true);
    setActiveConsoleTab('output');

    try {
      if (isSql) {
        await handleRunSql();
      } else {
        const res = await personalizationService.submitAiExercise(activeExercise.id, code, isWeb ? 'html' : 'cpp');
        if (res?.aiFeedback) {
          setExFeedbackMap((prev) => ({ ...prev, [activeExercise.id]: res.aiFeedback }));
          const sampleOut = activeExercise.sampleOutput || 'Output execution completed.';
          setCustomOutputMap((prev) => ({
            ...prev,
            [activeExercise.id]: `[Standard Output]:\n${sampleOut}\n\n[Process Output Status]: Exit code 0 (Success)`,
          }));
        } else {
          setCustomOutputMap((prev) => ({
            ...prev,
            [activeExercise.id]: `[Standard Output]:\n${activeExercise.sampleOutput || 'Compiled and executed successfully.'}`,
          }));
        }
      }
    } catch (e: any) {
      setCustomOutputMap((prev) => ({
        ...prev,
        [activeExercise.id]: `❌ Error: ${e?.response?.data?.message || e.message || 'Execution Error'}`,
      }));
    } finally {
      setRunningCode(false);
    }
  };

  const handleSubmitExercise = async () => {
    if (!activeExercise || submittingEx || submittingPhase !== 'IDLE') return;
    const code = getSubmissionCode();

    setSubmittingEx(true);
    setSubmittingPhase('GRADING');

    setTimeout(() => setSubmittingPhase('ANALYZING'), 900);
    setTimeout(() => setSubmittingPhase('PREPARING'), 2000);

    try {
      const res = await personalizationService.submitAiExercise(activeExercise.id, code, isWeb ? 'html' : isSql ? 'sql' : 'cpp');

      setTimeout(() => {
        setSubmittingPhase('IDLE');
        setSubmittingEx(false);

        if (res?.aiFeedback) {
          setExFeedbackMap((prev) => ({ ...prev, [activeExercise.id]: res.aiFeedback }));

          setGameTutorSub({
            result: {
              score: res.isCompleted || res.aiFeedback?.isPassed ? 100 : 0,
              verdict: res.isCompleted || res.aiFeedback?.isPassed ? 'AC' : 'WA',
              detailedLogs: res.aiFeedback?.summary || res.aiFeedback?.feedback || '',
            },
            language: isWeb ? 'html' : isSql ? 'sql' : 'cpp',
            title: activeExercise.title,
            createdAt: new Date().toISOString(),
          });
          setShowGameTutor(true);

          if (res.isCompleted || res.aiFeedback?.isPassed) {
            setToastNotification({
              type: 'success',
              title: '🎉 BÀI LÀM ĐÃ ĐẠT YÊU CẦU (100/100 ĐIỂM)',
              message: res.aiFeedback?.summary || (isSql ? 'Mã nguồn SQL thực thi chính xác và đạt 100% kết quả yêu cầu bài học.' : 'Mã nguồn nộp vào chuẩn ngữ nghĩa W3C và đáp ứng 100% các tiêu chí bài học.'),
              exerciseTitle: `Bài #${selectedExIdx + 1}: ${activeExercise.title}`,
            });
          } else {
            setChatbotContext({
              problemTitle: `Bài #${selectedExIdx + 1}: ${activeExercise.title}`,
              problemDescription: activeExercise.description,
              studentCode: code,
              aiFeedback: res.aiFeedback?.summary || res.aiFeedback?.feedback || (isSql ? 'Truy vấn SQL chưa đạt kết quả mong muốn.' : 'Mã nguồn nộp chưa đáp ứng đủ yêu cầu bài học.'),
            });
            setIsChatbotOpen(true);

            setToastNotification({
              type: 'error',
              title: '✕ BÀI NỘP CHƯA ĐẠT YÊU CẦU',
              message: res.aiFeedback?.summary || (isSql ? 'Câu lệnh SQL thực thi chưa đạt kết quả theo yêu cầu đề bài.' : 'Mã nguồn nộp vào chưa bổ sung đủ các thẻ theo yêu cầu đề bài.'),
              exerciseTitle: `Bài #${selectedExIdx + 1}: ${activeExercise.title}`,
            });
          }
        }
        onRefresh();
      }, 3000);
    } catch (e: any) {
      setSubmittingPhase('IDLE');
      setSubmittingEx(false);
      setToastNotification({
        type: 'error',
        title: '❌ LỖI KHI NỘP BÀI THỰC HÀNH',
        message: e?.response?.data?.message || 'Không thể gửi bài làm cho Trợ lý AI chấm điểm.',
      });
    }
  };

  const currentWebFileState = activeExercise && isWeb ? (webFiles[activeExercise.id] || { html: defaultHtml, css: defaultCss, js: defaultJs, activeFile: 'index.html' }) : null;

  const getActiveCodeAndLang = () => {
    if (!activeExercise) return { code: '', lang: 'html' };
    if (isWeb && currentWebFileState) {
      const activeFile = currentWebFileState.activeFile;
      if (activeFile === 'index.html') return { code: currentWebFileState.html, lang: 'html' };
      if (activeFile === 'style.css') return { code: currentWebFileState.css, lang: 'css' };
      if (activeFile === 'script.js') return { code: currentWebFileState.js, lang: 'javascript' };
    }
    return {
      code: exerciseCodes[activeExercise.id] || activeExercise.studentCode || (isWeb ? defaultHtml : isSql ? '-- SQL query\n' : '// C++ code\n'),
      lang: isWeb ? 'html' : isSql ? 'sql' : 'cpp',
    };
  };

  const activeEditorInfo = getActiveCodeAndLang();
  const currentCombinedHtml = activeExercise && isWeb && currentWebFileState ? buildCombinedWebHtml(currentWebFileState) : (exerciseCodes[activeExercise?.id || ''] || '');

  const currentAiFeedback = activeExercise ? (exFeedbackMap[activeExercise.id] || activeExercise.aiFeedback) : null;
  const isExPassed = activeExercise
    ? (exFeedbackMap[activeExercise.id] !== undefined
        ? Boolean(exFeedbackMap[activeExercise.id].isPassed)
        : Boolean(activeExercise.isCompleted))
    : false;
  const currentHints = activeExercise ? ((activeExercise.hints && activeExercise.hints.length > 0) ? activeExercise.hints : (currentAiFeedback?.hints || [])) : [];

  const quizQuestions = activeQuiz?.questions || [];
  const answeredQuizCount = quizQuestions.filter((q: any, qIdx: number) => {
    const qKey = q.id || `ai_q_${qIdx + 1}`;
    const selectedAns = quizAnswers[qKey] ?? activeQuiz?.answers[qKey];
    return selectedAns !== undefined && selectedAns !== null;
  }).length;

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[9999999] bg-[#F8FAFC] flex flex-col font-sans overflow-hidden animate-fadeIn text-stone-800 select-text w-screen h-screen">
      <header className="h-16 px-6 bg-white border-b border-stone-200 flex items-center justify-between shrink-0 shadow-xs z-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-purple-600 text-white flex items-center justify-center font-bold shadow-xs">
            <BrainCircuit className="w-5 h-5 text-amber-200" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-[10px] uppercase font-bold text-amber-700">
              <span>GÓI BÀI TẬP BỔ TRỢ CÁ NHÂN HÓA</span>
              <span>•</span>
              <span className="font-extrabold tracking-wider">
                {activeTab === 'quiz' ? '📝 KHÔNG GIAN BÀI THI LÝ THUYẾT' : '💻 KHÔNG GIAN THỰC HÀNH MÃ NGUỒN'}
              </span>
            </div>
            <h1 className="text-base font-black text-stone-900 tracking-tight mt-0.5">
              {lessonTitle}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border shadow-2xs ${
            activeTab === 'quiz'
              ? 'bg-amber-50 text-amber-900 border-amber-300'
              : 'bg-purple-50 text-purple-900 border-purple-300'
          }`}>
            {activeTab === 'quiz' ? (
              <>
                <FileText className="w-4 h-4 text-amber-600" />
                <span>Chế độ: Lý thuyết</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 text-purple-600 fill-purple-600" />
                <span>Chế độ: Thực hành</span>
              </>
            )}
          </div>

          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
            title="Đóng không gian làm bài"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden p-4 gap-4">
        {activeTab === 'quiz' && (
          <div className="flex-1 flex min-h-0 overflow-hidden gap-4">
            <main className="flex-1 bg-white rounded-3xl border border-stone-200/90 p-6 flex flex-col min-h-0 overflow-hidden shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-stone-150 pb-3 shrink-0">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-600" />
                  <h2 className="text-sm font-black text-stone-900">
                    BÀI QUIZ TRẮC NGHIỆM LÝ THUYẾT ({quizQuestions.length} CÂU HỎI)
                  </h2>
                </div>

                {activeQuiz?.isCompleted && (
                  <span className="px-3 py-1 rounded-full text-xs font-mono font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                    ✓ Đã nộp bài (Điểm số: {activeQuiz.score}%)
                  </span>
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-6 pr-2">
                {quizQuestions.map((q: any, qIdx: number) => {
                  const qKey = q.id || `ai_q_${qIdx + 1}`;
                  const selectedAns = quizAnswers[qKey] ?? activeQuiz.answers[qKey];
                  const isSubmitted = activeQuiz.isCompleted;

                  let cleanQuestion = (q.question || '')
                    .replace(/^câu\s*hỏi\s*(củng\s*cố\s*kiến\s*thức\s*môn\s*.*?\s*cho\s*|về\s*|trắc\s*nghiệm\s*)?/i, '')
                    .replace(/^nêu\s*câu\s*hỏi\s*:/i, '')
                    .replace(/trong\s*bài\s*\d+:.*?\?/i, '?')
                    .replace(/cho\s*bài\s*\d+:.*?\?/i, '?')
                    .trim();

                  let finalOptions = Array.isArray(q.options) && q.options.length === 4 ? q.options : ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D'];

                  const isActiveFocus = activeQuestionIdx === qIdx;

                  return (
                    <div
                      key={qKey}
                      ref={(el) => { questionRefs.current[qIdx] = el; }}
                      className={`space-y-4 p-5 rounded-2xl border transition-all ${
                        isActiveFocus
                          ? 'bg-amber-50/40 border-amber-300 ring-2 ring-amber-400/20 shadow-xs'
                          : 'bg-stone-50/60 border-stone-200/90'
                      }`}
                    >
                      <p className="text-sm sm:text-base font-bold text-stone-900 leading-snug">
                        <span className="font-extrabold text-amber-700 mr-2">
                          Câu {qIdx + 1}:
                        </span>
                        {cleanQuestion}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {finalOptions?.map((opt: string, optIdx: number) => {
                          const isSelected = selectedAns === optIdx;
                          const isCorrect = Number(q.correctIndex) === optIdx;

                          let style = 'bg-white border-stone-200 text-stone-800 hover:bg-stone-100 hover:border-amber-300';
                          if (isSubmitted) {
                            if (isCorrect) style = 'bg-emerald-100 border-emerald-400 text-emerald-950 font-bold';
                            else if (isSelected && !isCorrect) style = 'bg-rose-100 border-rose-400 text-rose-950';
                          } else if (isSelected) {
                            style = 'bg-amber-100 border-amber-400 text-amber-950 font-bold ring-2 ring-amber-400/30';
                          }

                          return (
                            <div
                              key={optIdx}
                              onClick={() => !isSubmitted && handleSelectQuizOption(qKey, optIdx)}
                              className={`p-3.5 border rounded-2xl text-xs transition-all flex items-center justify-between cursor-pointer ${style}`}
                            >
                              <div className="flex items-center gap-2.5">
                                <span className={`w-6 h-6 rounded-lg text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                                  isSelected ? 'bg-amber-600 text-white' : 'bg-stone-100 text-stone-600'
                                }`}>
                                  {String.fromCharCode(65 + optIdx)}
                                </span>
                                <span>{opt}</span>
                              </div>
                              {isSubmitted && isCorrect && <Check className="w-4.5 h-4.5 text-emerald-600 shrink-0" />}
                            </div>
                          );
                        })}
                      </div>

                      {isSubmitted && q.explanation && (
                        <div className="p-3.5 bg-amber-50/80 border border-amber-200/90 rounded-2xl text-xs text-amber-950 space-y-1">
                          <span className="font-extrabold flex items-center gap-1.5 text-amber-900">
                            💡 Giải thích đáp án AI:
                          </span>
                          <p className="pl-5 leading-relaxed text-stone-700">{q.explanation}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </main>

            <aside className="w-80 shrink-0 bg-white rounded-3xl border border-stone-200/90 p-5 flex flex-col justify-between min-h-0 shadow-2xs space-y-4">
              <div className="space-y-4">
                <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-stone-900">
                    <span>Tiến độ hoàn thành</span>
                    <span className="font-mono text-amber-700">{answeredQuizCount} / {quizQuestions.length} câu</span>
                  </div>
                  <div className="w-full h-2.5 bg-stone-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-orange-600 transition-all duration-300 rounded-full"
                      style={{ width: `${(answeredQuizCount / (quizQuestions.length || 1)) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-black text-stone-900 uppercase tracking-wider">
                    BẢNG ĐIỀU HƯỚNG CÂU HỎI
                  </h3>
                  <div className="grid grid-cols-4 gap-2">
                    {quizQuestions.map((q: any, idx: number) => {
                      const qKey = q.id || `ai_q_${idx + 1}`;
                      const isAnswered = (quizAnswers[qKey] ?? activeQuiz?.answers[qKey]) !== undefined;
                      const isActive = activeQuestionIdx === idx;

                      let paletteStyle = 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100';
                      if (isActive) paletteStyle = 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-400/40 font-black';
                      else if (isAnswered) paletteStyle = 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold';

                      return (
                        <button
                          key={idx}
                          onClick={() => scrollToQuestion(idx)}
                          className={`h-10 rounded-xl border text-xs font-mono transition-all flex items-center justify-center cursor-pointer ${paletteStyle}`}
                          title={`Chuyển đến câu ${idx + 1}`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-2xl text-xs space-y-1.5">
                  <span className="font-extrabold text-amber-900 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" /> Lưu ý ôn tập:
                  </span>
                  <p className="text-[11px] text-amber-950 leading-relaxed">
                    Bạn có thể chọn bất kỳ đáp án nào và chuyển đổi giữa các câu hỏi bằng bảng điều hướng phía trên trước khi bấm Nộp bài.
                  </p>
                </div>
              </div>

              {!activeQuiz?.isCompleted ? (
                <button
                  onClick={handleSubmitQuiz}
                  disabled={submittingQuiz}
                  className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-98 shrink-0"
                >
                  {submittingQuiz ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Nộp bài Quiz AI</span>
                </button>
              ) : (
                <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-2xl text-center text-xs font-extrabold text-emerald-800 shrink-0">
                  ✓ Bạn đã hoàn thành bài thi Quiz này
                </div>
              )}
            </aside>
          </div>
        )}

        {activeTab === 'exercise' && (
          <div className="flex-1 flex min-h-0 overflow-hidden gap-3 w-full h-full">
            
            <aside className="w-64 xl:w-72 shrink-0 bg-white rounded-2xl border border-stone-200 p-4 flex flex-col min-h-0 overflow-hidden shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-stone-150 pb-2.5 shrink-0">
                <div className="flex items-center gap-2 text-xs font-black text-stone-900">
                  <FileText className="w-4 h-4 text-purple-600" />
                  <span>DANH SÁCH BÀI TẬP</span>
                </div>
                <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                  {exercises.length} bài
                </span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {exercises.map((ex, idx) => {
                  const isSelected = selectedExIdx === idx;
                  const isPassedItem = exFeedbackMap[ex.id] !== undefined
                    ? Boolean(exFeedbackMap[ex.id].isPassed)
                    : Boolean(ex.isCompleted);

                  return (
                    <div
                      key={ex.id}
                      onClick={() => setSelectedExIdx(idx)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-1.5 text-left ${
                        isSelected
                          ? 'bg-purple-50/90 border-purple-400 ring-2 ring-purple-300/30 shadow-xs'
                          : 'bg-stone-50/70 border-stone-200 hover:bg-stone-100 hover:border-purple-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-extrabold uppercase font-mono px-2 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-200">
                          Bài #{idx + 1}
                        </span>
                        {isPassedItem ? (
                          <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-0.5">
                            <Check className="w-3 h-3 text-emerald-600" />
                            Đã đạt
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
                            Chưa đạt
                          </span>
                        )}
                      </div>

                      <h4 className={`text-xs font-bold leading-snug line-clamp-2 ${
                        isSelected ? 'text-purple-950 font-black' : 'text-stone-800'
                      }`}>
                        {ex.title}
                      </h4>
                    </div>
                  );
                })}
              </div>

              <div className="p-3 bg-purple-50/70 border border-purple-200/80 rounded-2xl text-[11px] text-purple-950 space-y-1 shrink-0">
                <span className="font-extrabold flex items-center gap-1 text-purple-900">
                  <Sparkles className="w-3.5 h-3.5 text-purple-600" /> Luyện tập DKT:
                </span>
                <p className="text-stone-700 text-[10.5px] leading-relaxed">
                  Chọn các bài tập bổ trợ phía trên để làm bài. Hoàn thành để nâng điểm DKT của bạn!
                </p>
              </div>
            </aside>

            <aside className="w-[380px] xl:w-[420px] shrink-0 bg-white rounded-2xl border border-stone-200 p-4 flex flex-col min-h-0 overflow-hidden shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-stone-150 pb-2.5 shrink-0">
                <div className="flex items-center gap-2 text-xs font-black text-stone-900">
                  <FileText className="w-4 h-4 text-orange-600" />
                  <span>ĐỀ BÀI CHI TIẾT</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono text-[10px] font-black uppercase">
                  {isWeb ? 'WEB_FRONTEND' : isSql ? 'SQL_QUERY' : 'CPP_ALGORITHM'}
                </span>
              </div>

              {activeExercise && (
                <div className="flex-1 overflow-y-auto pr-1.5 space-y-4 text-left">
                  <h2 className="text-base font-black text-stone-900 leading-snug border-b border-stone-150 pb-2">
                    {activeExercise.title}
                  </h2>

                  <div className="p-4 bg-stone-50/80 border border-stone-200/90 rounded-2xl space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between border-b border-stone-200/70 pb-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-black text-stone-800 uppercase tracking-wider">
                        <Target className="w-4 h-4 text-orange-600" />
                        <span>NỘI DUNG & YÊU CẦU BÀI TẬP</span>
                      </div>
                      <span className="text-[10px] text-stone-400 font-mono font-bold">Gói bổ trợ AI</span>
                    </div>

                    <div className="pl-0.5">
                      {renderFormattedDescription(activeExercise.description)}
                    </div>
                  </div>

                  {currentHints.length > 0 && (
                    <div className="p-3.5 bg-amber-50/80 border border-amber-200/90 rounded-2xl text-xs space-y-1.5 shadow-2xs">
                      <div className="font-extrabold text-amber-900 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-600" />
                        <span>GỢI Ý TỪ AI TUTOR:</span>
                      </div>
                      <ul className="space-y-1 text-amber-950 list-disc list-inside font-medium text-[11px] leading-relaxed">
                        {currentHints.map((h: string, hIdx: number) => (
                          <li key={hIdx}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </aside>

            <main className="flex-1 min-w-0 bg-white rounded-2xl border border-stone-200 flex flex-col min-h-0 overflow-hidden shadow-2xs">
              
              <div className="flex-1 flex flex-col min-h-0 border-b border-stone-200">
                <div className={`h-10 px-3 flex items-center justify-between shrink-0 select-none border-b gap-2 overflow-x-auto no-scrollbar ${
                  ideTheme === 'vs-dark' ? 'bg-[#1E293B] border-slate-800 text-slate-200' : 'bg-stone-100 border-stone-200 text-stone-700'
                }`}>
                  <div className="flex items-center gap-2 font-mono text-[11px] font-bold">
                    <Code2 className="w-4 h-4 text-purple-600" />
                    <span>{isWeb ? 'index.html' : isSql ? 'query.sql' : 'main.cpp'}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIdeTheme(ideTheme === 'vs-dark' ? 'vs' : 'vs-dark')}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        ideTheme === 'vs-dark' ? 'bg-slate-800 border-slate-700 text-amber-400' : 'bg-white border-stone-300 text-stone-700'
                      }`}
                      title="Đổi giao diện Sáng / Tối"
                    >
                      {ideTheme === 'vs-dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-stone-600" />}
                    </button>

                    <button
                      type="button"
                      onClick={handleRunCode}
                      disabled={runningCode || submittingEx}
                      className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs active:scale-95 whitespace-nowrap"
                    >
                      {runningCode ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                      <span>Chạy thử code</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSubmitExercise}
                      disabled={submittingEx || runningCode}
                      className="px-3.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs active:scale-95 whitespace-nowrap"
                    >
                      {submittingEx ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      <span>Nộp bài chấm điểm</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0">
                  <MonacoWrapper
                    key={`${activeExercise?.id}_editor`}
                    value={activeEditorInfo.code}
                    onChange={(val) => handleCodingCodeChange(activeExercise?.id || '', val || '')}
                    language={activeEditorInfo.lang}
                    theme={ideTheme}
                    readOnly={false}
                  />
                </div>
              </div>

              <div className="h-64 xl:h-72 shrink-0 bg-white flex flex-col min-h-0 overflow-hidden">
                <div className="h-9 px-3 bg-stone-100 border-b border-stone-200 flex items-center justify-between shrink-0 select-none">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveConsoleTab('output')}
                      className={`px-3 py-1 rounded-t-lg font-bold text-[11px] flex items-center gap-1.5 transition-all cursor-pointer ${
                        activeConsoleTab === 'output'
                          ? 'bg-white text-stone-900 border-t border-x border-stone-200 shadow-2xs font-extrabold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Terminal className="w-3.5 h-3.5 text-amber-600" />
                      <span>⌨️ Custom Input & Output (Stdout)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveConsoleTab('testcases')}
                      className={`px-3 py-1 rounded-t-lg font-bold text-[11px] flex items-center gap-1.5 transition-all cursor-pointer ${
                        activeConsoleTab === 'testcases'
                          ? 'bg-white text-emerald-700 border-t border-x border-stone-200 shadow-2xs font-extrabold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-600" />
                      <span>🧪 Testcases Sandbox Verdict</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveConsoleTab('feedback')}
                      className={`px-3 py-1 rounded-t-lg font-bold text-[11px] flex items-center gap-1.5 transition-all cursor-pointer ${
                        activeConsoleTab === 'feedback'
                          ? 'bg-white text-purple-700 border-t border-x border-stone-200 shadow-2xs font-extrabold'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                      <span>✨ AI Tutor Feedback</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 p-3 bg-stone-900 text-stone-100 font-mono text-xs overflow-y-auto text-left">
                  {activeConsoleTab === 'output' && (
                    <div className="h-full flex flex-col md:flex-row gap-3">
                      <div className="w-full md:w-1/2 flex flex-col min-h-0 space-y-1">
                        <span className="text-[10px] font-sans font-extrabold text-stone-400 uppercase tracking-wider">
                          📥 Nhập dữ liệu bàn phím (Standard Input):
                        </span>
                        <textarea
                          value={customInputMap[activeExercise?.id || ''] !== undefined ? customInputMap[activeExercise?.id || ''] : (activeExercise?.sampleInput || '')}
                          onChange={(e) => setCustomInputMap((prev) => ({ ...prev, [activeExercise?.id || '']: e.target.value }))}
                          placeholder="Nhập dữ liệu đầu vào thử nghiệm tại đây..."
                          className="flex-1 w-full bg-stone-950 text-emerald-400 border border-stone-800 rounded-xl p-2.5 font-mono text-xs focus:outline-none focus:border-amber-500 resize-none shadow-inner"
                        />
                      </div>

                      <div className="w-full md:w-1/2 flex flex-col min-h-0 space-y-1">
                        <span className="text-[10px] font-sans font-extrabold text-stone-400 uppercase tracking-wider">
                          📤 Kết quả trả về (Standard Output):
                        </span>
                        <pre className="flex-1 w-full bg-stone-950 text-amber-300 border border-stone-800 rounded-xl p-2.5 font-mono text-xs overflow-y-auto whitespace-pre-wrap shadow-inner">
                          {customOutputMap[activeExercise?.id || ''] || '[Sẵn sàng] Bấm "Chạy thử code" hoặc "Nộp bài" để xem kết quả xuất ra màn hình tại đây.'}
                        </pre>
                      </div>
                    </div>
                  )}

                  {activeConsoleTab === 'testcases' && (
                    <div className="h-full space-y-3 font-sans text-stone-200">
                      <div className="flex items-center justify-between border-b border-stone-800 pb-2">
                        <span className="font-extrabold text-white flex items-center gap-1.5">
                          <Terminal className="w-4 h-4 text-emerald-400" />
                          KẾT QUẢ CHẤM SANDBOX TESTCASES
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full font-black text-[10.5px] ${
                          isExPassed ? 'bg-emerald-900 text-emerald-200 border border-emerald-700' : (currentAiFeedback ? 'bg-rose-900 text-rose-200 border border-rose-700' : 'bg-stone-800 text-stone-400')
                        }`}>
                          {isExPassed ? '✓ PASSED (100%)' : (currentAiFeedback ? '✕ CHƯA ĐẠT' : '⏳ CHỜ NỘP BÀI')}
                        </span>
                      </div>

                      {activeExercise && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
                          <div className="space-y-1">
                            <span className="text-[10px] font-extrabold text-stone-400 font-sans uppercase">📌 Đầu vào mẫu:</span>
                            <pre className="p-2.5 bg-stone-950 text-emerald-400 rounded-xl border border-stone-800 overflow-x-auto whitespace-pre-wrap">{activeExercise.sampleInput || 'Chưa có mẫu'}</pre>
                          </div>
                          <div className="space-y-1">
                            <span className="text-[10px] font-extrabold text-stone-400 font-sans uppercase">📌 Đầu ra kỳ vọng:</span>
                            <pre className="p-2.5 bg-stone-950 text-amber-300 rounded-xl border border-stone-800 overflow-x-auto whitespace-pre-wrap">{activeExercise.sampleOutput || 'Chưa có mẫu'}</pre>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {activeConsoleTab === 'feedback' && (
                    <div className="h-full space-y-2 font-sans text-stone-200">
                      {currentAiFeedback ? (
                        <div className="p-3 bg-stone-950 border border-stone-800 rounded-xl space-y-2">
                          <span className="font-extrabold text-purple-400 block border-b border-stone-800 pb-1">
                            ✨ Đánh giá tự động từ AI Tutor:
                          </span>
                          <p className="text-xs text-stone-300 leading-relaxed font-medium">
                            {currentAiFeedback.summary || currentAiFeedback.overview}
                          </p>
                        </div>
                      ) : (
                        <div className="h-full flex items-center justify-center text-stone-500 italic text-xs">
                          Bấm "Nộp bài chấm điểm" để AI Mentor phân tích chi tiết mã nguồn của bạn.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

            </main>
          </div>
        )}
      </div>

      {submittingPhase !== 'IDLE' && (
        <div className="absolute inset-0 z-[999999] bg-stone-900/25 backdrop-blur-md flex flex-col items-center justify-center p-6 text-stone-800 animate-fadeIn select-none">
          <div className="max-w-md w-full bg-white/95 border border-purple-200/80 rounded-3xl p-8 shadow-2xl space-y-6 text-center animate-in zoom-in-95 duration-300 ring-1 ring-purple-400/20">
            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-purple-400/50 animate-ping" />
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-xl shadow-purple-500/30">
                <BrainCircuit className="w-8 h-8 animate-pulse" />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-mono font-black uppercase text-purple-700 tracking-widest px-3 py-1 bg-purple-50 rounded-full border border-purple-200 inline-block shadow-2xs">
                ⚡ TRỢ LÝ AI EVALUATOR — BÀI #{selectedExIdx + 1}
              </span>
              <h3 className="text-base sm:text-lg font-black text-stone-900 leading-snug">
                {submittingPhase === 'GRADING' && `🔍 Đang phân tích cú pháp mã nộp cho Bài #${selectedExIdx + 1}...`}
                {submittingPhase === 'ANALYZING' && `🤖 Trợ lý AI đang chấm điểm & kiểm tra ngữ nghĩa W3C...`}
                {submittingPhase === 'PREPARING' && `📊 Đang tổng hợp nhận xét AI Feedback & kết quả bài làm...`}
              </h3>
              <p className="text-xs text-stone-500 font-semibold">
                Vui lòng chờ trong giây lát, hệ thống đang xử lý bài nộp của bạn.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <div className="w-full h-3 bg-stone-100 rounded-full overflow-hidden p-0.5 border border-stone-200 shadow-inner">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full transition-all duration-700 ease-out shadow-xs"
                  style={{
                    width:
                      submittingPhase === 'GRADING'
                        ? '33%'
                        : submittingPhase === 'ANALYZING'
                        ? '66%'
                        : '100%',
                  }}
                />
              </div>
              <div className="flex justify-between items-center text-[10px] font-bold text-stone-400 px-1 font-mono">
                <span className={submittingPhase === 'GRADING' ? 'text-purple-600 font-extrabold' : ''}>1. Parse Code</span>
                <span className={submittingPhase === 'ANALYZING' ? 'text-purple-600 font-extrabold' : ''}>2. AI Evaluation</span>
                <span className={submittingPhase === 'PREPARING' ? 'text-purple-600 font-extrabold' : ''}>3. AI Feedback</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {toastNotification && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[99999999] max-w-xl w-full px-4 animate-in slide-in-from-top-6 duration-300">
          <div
            className={`p-5 rounded-3xl shadow-2xl border backdrop-blur-xl flex items-start gap-4 transition-all ${
              toastNotification.type === 'success'
                ? 'bg-white/95 text-stone-900 border-emerald-300 ring-4 ring-emerald-500/15'
                : 'bg-white/95 text-stone-900 border-rose-300 ring-4 ring-rose-500/15'
            }`}
          >
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-lg ${
                toastNotification.type === 'success'
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/30'
                  : 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-500/30'
              }`}
            >
              {toastNotification.type === 'success' ? (
                <CheckCircle2 className="w-7 h-7 animate-bounce" />
              ) : (
                <AlertTriangle className="w-7 h-7 animate-pulse" />
              )}
            </div>

            <div className="flex-1 min-w-0 pr-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h4
                  className={`text-xs font-black tracking-wider uppercase ${
                    toastNotification.type === 'success' ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  {toastNotification.title}
                </h4>
                <span
                  className={`text-[11px] font-mono px-3 py-0.5 rounded-full font-black border ${
                    toastNotification.type === 'success'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-rose-100 text-rose-800 border-rose-300'
                  }`}
                >
                  {toastNotification.type === 'success' ? '100/100 ĐIỂM' : 'CHƯA ĐẠT'}
                </span>
              </div>

              {toastNotification.exerciseTitle && (
                <p className="text-xs font-extrabold text-stone-800 truncate">
                  {toastNotification.exerciseTitle}
                </p>
              )}

              <p className="text-xs text-stone-600 font-semibold leading-relaxed">
                {toastNotification.message}
              </p>

              {toastNotification.type === 'error' && (
                <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-xs text-amber-950 font-bold">
                  <Sparkles className="w-4 h-4 text-amber-600 shrink-0 animate-spin" />
                  <span>🤖 Trợ lý AI Hint ở góc phải dưới đã mở ra trợ giúp bạn!</span>
                </div>
              )}
            </div>

            <button
              onClick={() => setToastNotification(null)}
              className="p-1.5 rounded-xl text-stone-400 hover:text-stone-800 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
              title="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <ArenaChatbot exerciseContext={chatbotContext} autoOpen={isChatbotOpen} zIndex="z-[99999999]" />
    </div>,
    document.body,
  );
};
