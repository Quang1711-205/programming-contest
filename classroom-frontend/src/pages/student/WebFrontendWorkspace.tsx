import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import { WebProblemDescription } from '../../components/student/web/WebProblemDescription';
import { WebEditorPanel, type WebEditorTab } from '../../components/student/web/WebEditorPanel';
import { WebPreviewConsolePanel, type WebConsoleTab } from '../../components/student/web/WebPreviewConsolePanel';
import { StructuredFeedbackView } from '../../components/student/StructuredFeedbackView';
import { AiSubmittingModal } from '../../components/student/AiSubmittingModal';
import { ArenaChatbot } from '../../components/student/subjects/ArenaChatbot';
import { ArrowLeft, Loader2, User, LogOut, Sparkles, X, Clock, CheckCircle2 } from 'lucide-react';
import { subjectService } from '../../services/subjectService';
import '../../styles/student-theme.css';

export const WebFrontendWorkspace: React.FC = () => {
  const { problemId, subjectId } = useParams<{ problemId: string; subjectId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, role, student, logout } = useAuthStore();

  const [problem, setProblem] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSolved, setIsSolved] = useState(false);

  const [activeEditorTab, setActiveEditorTab] = useState<WebEditorTab>('html');
  const [htmlCode, setHtmlCode] = useState('');
  const [cssCode, setCssCode] = useState('/* Viết CSS của bạn tại đây */\n');
  const [jsCode, setJsCode] = useState('// Viết JavaScript của bạn tại đây\n');
  const [editorTheme, setEditorTheme] = useState<'vs' | 'vs-dark'>('vs');
  const [isDescriptionCollapsed, setIsDescriptionCollapsed] = useState(false);

  const [activeConsoleTab, setActiveConsoleTab] = useState<WebConsoleTab>('preview');
  const [combinedHtml, setCombinedHtml] = useState('');
  const [previewVersion, setPreviewVersion] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<Array<{ type: 'log' | 'warn' | 'error'; message: string; timestamp: string }>>([]);
  const [isBottomConsoleCollapsed, setIsBottomConsoleCollapsed] = useState(false);

  const [submissions, setSubmissions] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingSubmissionId, setPendingSubmissionId] = useState<string | null>(null);
  const [selectedSubmissionForModal, setSelectedSubmissionForModal] = useState<any | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const sessionIdRef = useRef<string | null>(null);
  const elapsedRef = useRef<number>(0);

  useEffect(() => { sessionIdRef.current = sessionId; }, [sessionId]);
  useEffect(() => { elapsedRef.current = elapsedSeconds; }, [elapsedSeconds]);

  const endSessionCleanup = useCallback(() => {
    if (sessionIdRef.current && problemId) {
      const token = localStorage.getItem('auth_token') || '';
      const apiBase = (api.defaults.baseURL || '').replace(/\/$/, '');
      const url = `${apiBase}/problems/${problemId}/session/end`;
      const body = JSON.stringify({ sessionId: sessionIdRef.current });
      try {
        navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
      } catch (e) {
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body,
          keepalive: true,
        }).catch(() => {});
      }
    }
  }, [problemId]);

  useEffect(() => {
    if (!problemId || !isAuthenticated || role !== 'STUDENT') return;

    let isMounted = true;
    const startSession = async () => {
      try {
        const res = await subjectService.startProblemSession(problemId);
        if (isMounted && res.session) {
          setSessionId(res.session.id);
          sessionIdRef.current = res.session.id;
          const elapsed = res.session.durationSeconds || 0;
          setElapsedSeconds(elapsed);
          elapsedRef.current = elapsed;
        }
      } catch (err) {
        console.error('Failed to start problem session:', err);
      }
    };

    startSession();

    return () => {
      isMounted = false;
      if (sessionIdRef.current && problemId) {
        subjectService.endProblemSession(problemId, sessionIdRef.current).catch(() => {});
      }
    };
  }, [problemId, isAuthenticated, role]);

  useEffect(() => {
    window.addEventListener('beforeunload', endSessionCleanup);
    return () => window.removeEventListener('beforeunload', endSessionCleanup);
  }, [endSessionCleanup]);

  useEffect(() => {
    if (!sessionId) return;

    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !problemId) return;

    const heartbeatTimer = setInterval(async () => {
      try {
        await subjectService.sendProblemSessionHeartbeat(problemId, sessionIdRef.current!, elapsedRef.current);
      } catch (err) {
      }
    }, 10000);

    return () => clearInterval(heartbeatTimer);
  }, [sessionId, problemId]);

  const formatTime = (totalSeconds: number) => {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = Math.floor(totalSeconds % 60);

    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!problemId) return;

    const fetchProblem = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/problems/${problemId}`);
        const prob = res.data.problem;
        setProblem(prob);

        if (prob.webTemplateCode) {
          setHtmlCode(prob.webTemplateCode);
        } else if (prob.expectedOutputJson && prob.expectedOutputJson.includes('<')) {
          setHtmlCode(prob.expectedOutputJson);
        } else {
          setHtmlCode('<!DOCTYPE html>\n<html lang="vi">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Trang web của tôi</title>\n</head>\n<body>\n\n</body>\n</html>');
        }
      } catch (err) {
        console.error('Failed to load Web problem details:', err);
        alert('Không tìm thấy bài tập Web Frontend.');
        navigate('/courses');
      } finally {
        setLoading(false);
      }
    };

    fetchProblem();
  }, [problemId, navigate]);

  const fetchSubmissions = async () => {
    if (!isAuthenticated || role !== 'STUDENT' || !problemId || !student) {
      setSubmissions([]);
      return;
    }
    try {
      const res = await api.get(`/problems/${problemId}/submissions`);
      const list = res.data || [];
      setSubmissions(list);

      const hasPassed = list.some(
        (s: any) =>
          s.result?.success ||
          s.result?.score === 100 ||
          ['AC', 'ACCEPTED', 'PASSED'].includes(s.result?.verdict),
      );
      if (hasPassed) {
        setIsSolved(true);
      }
    } catch (err) {
      console.error('Failed to fetch submissions:', err);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [problemId, isAuthenticated, role, student?.id]);

  const buildCombinedHtml = () => {
    const errorBannerCss = `
      #arena-web-error-banner {
        position: fixed;
        top: 12px;
        left: 12px;
        right: 12px;
        z-index: 999999;
        background: #fff5f5;
        border: 1px solid #fecaca;
        border-left: 4px solid #ef4444;
        border-radius: 12px;
        padding: 12px 16px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        box-shadow: 0 10px 25px -5px rgba(239, 68, 68, 0.15);
        color: #991b1b;
      }
      #arena-web-error-banner .err-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
        font-size: 13px;
        margin-bottom: 4px;
        color: #991b1b;
      }
      #arena-web-error-banner .err-msg {
        font-size: 12px;
        line-height: 1.5;
        font-family: 'Consolas', 'Monaco', monospace;
        color: #b91c1c;
        word-break: break-word;
        background: rgba(254, 226, 226, 0.5);
        padding: 6px 10px;
        border-radius: 6px;
        margin-top: 6px;
      }
    `;

    const consoleInterceptorScript = `
      <style>${errorBannerCss}</style>
      <script>
        (function() {
          var origLog = console.log;
          var origWarn = console.warn;
          var origError = console.error;

          function showErrorBanner(msg) {
            try {
              var existing = document.getElementById('arena-web-error-banner');
              if (existing) existing.remove();
              var div = document.createElement('div');
              div.id = 'arena-web-error-banner';
              div.innerHTML = '<div class="err-title"><span>⚠️ Lỗi thực thi JavaScript / Cú pháp</span></div><div class="err-msg">' + (msg || 'Đã xảy ra lỗi không xác định') + '</div>';
              if (document.body) {
                document.body.appendChild(div);
              } else {
                document.addEventListener('DOMContentLoaded', function() { document.body.appendChild(div); });
              }
            } catch(e) {}
          }

          function sendLog(type, args) {
            var msg = Array.from(args).map(function(a) {
              return typeof a === 'object' ? JSON.stringify(a) : String(a);
            }).join(' ');
            if (type === 'error') {
              showErrorBanner(msg);
            }
            window.parent.postMessage({ type: 'CONSOLE_LOG', logType: type, message: msg }, '*');
          }

          console.log = function() { sendLog('log', arguments); origLog.apply(console, arguments); };
          console.warn = function() { sendLog('warn', arguments); origWarn.apply(console, arguments); };
          console.error = function() { sendLog('error', arguments); origError.apply(console, arguments); };

          window.onerror = function(message, source, lineno, colno, error) {
            var errMsg = message + (lineno ? ' (Dòng ' + lineno + ')' : '');
            sendLog('error', [errMsg]);
            return true;
          };
        })();
      </script>
    `;

    const cleanJs = jsCode.replace(/^\s*\/\/.*/gm, '').trim();
    const userCss = cssCode.trim() ? `<style>\n${cssCode}\n</style>` : '';
    const userJs = cleanJs ? `
      <script>
        try {
          ${jsCode}
        } catch (err) {
          console.error(err.message || err);
        }
      </script>
    ` : '';

    let safeHtml = htmlCode;
    safeHtml = safeHtml.replace(/(<[a-zA-Z0-9\/-]+[^>]*?)$/, '$1>');

    const isFullDoc = /<!DOCTYPE|<html/i.test(safeHtml);

    if (isFullDoc) {
      let result = safeHtml;
      const headInsert = `${userCss}\n${consoleInterceptorScript}`;

      if (/<\/head>/i.test(result)) {
        result = result.replace(/<\/head>/i, `${headInsert}\n</head>`);
      } else if (/<body/i.test(result)) {
        result = result.replace(/<body/i, `${headInsert}\n<body`);
      } else {
        result = headInsert + result;
      }

      if (userJs) {
        if (/<\/body>/i.test(result)) {
          result = result.replace(/<\/body>/i, `${userJs}\n</body>`);
        } else if (/<\/html>/i.test(result)) {
          result = result.replace(/<\/html>/i, `${userJs}\n</html>`);
        } else {
          result += `\n${userJs}`;
        }
      }

      return result;
    }

    return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${userCss}
  ${consoleInterceptorScript}
</head>
<body>
${safeHtml}
  ${userJs}
</body>
</html>`;
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'CONSOLE_LOG') {
        const time = new Date().toLocaleTimeString('vi-VN');
        setConsoleLogs((prev) => [
          ...prev,
          {
            type: event.data.logType || 'log',
            message: event.data.message || '',
            timestamp: time,
          },
        ]);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleRunPreview = () => {
    const full = buildCombinedHtml();
    setCombinedHtml(full);
    setPreviewVersion((prev) => prev + 1);
    setActiveConsoleTab('preview');
    setIsChatbotOpen(false);
  };

  useEffect(() => {
    handleRunPreview();
  }, [htmlCode, cssCode, jsCode]);

  const handleOpenNewTab = () => {
    const full = buildCombinedHtml();
    const blob = new Blob([full], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    window.open(blobUrl, '_blank');
  };

  const handleSubmit = async () => {
    if (!isAuthenticated || role !== 'STUDENT') {
      navigate('/login');
      return;
    }

    if (isSubmitting || !problemId) return;
    setIsSubmitting(true);
    setPendingSubmissionId(null);
    setActiveConsoleTab('history');

    const fullCodePayload = `<!-- HTML -->\n${htmlCode}\n\n/* CSS */\n${cssCode}\n\n// JAVASCRIPT\n${jsCode}`;
    const submitLanguage = problem?.category?.toLowerCase() === 'html' ? 'html' :
                           problem?.category?.toLowerCase() === 'css' ? 'css' :
                           problem?.category?.toLowerCase() === 'js' ? 'javascript' : 'web_fe';

    try {
      const res = await api.post('/arena/submit', {
        problemId,
        code: fullCodePayload,
        language: submitLanguage,
        durationSeconds: elapsedRef.current,
      });

      const subId = res.data.submissionId;
      setPendingSubmissionId(subId);
    } catch (err: any) {
      console.error('Submission failed:', err);
      alert(err.response?.data?.message || 'Nộp bài thất bại.');
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (!pendingSubmissionId) return;

    let timer: any;
    const poll = async () => {
      try {
        const res = await api.get(`/problems/${problemId}/submissions`);
        const list = res.data;
        setSubmissions(list);

        const current = list.find((s: any) => s.id === pendingSubmissionId);
        if (current && (current.status === 'COMPLETED' || current.status === 'FAILED')) {
          setPendingSubmissionId(null);
          setIsSubmitting(false);
          setSelectedSubmissionForModal(current);

          const isAc =
            current.result?.success ||
            current.result?.score === 100 ||
            ['AC', 'ACCEPTED', 'PASSED'].includes(current.result?.verdict);

          if (isAc) {
            setIsSolved(true);
            setIsChatbotOpen(false);
          } else {
            setIsChatbotOpen(true);
          }
        } else {
          timer = setTimeout(poll, 1200);
        }
      } catch (err) {
        console.error(err);
        setPendingSubmissionId(null);
        setIsSubmitting(false);
      }
    };

    poll();

    return () => clearTimeout(timer);
  }, [pendingSubmissionId, problemId]);

  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  const chatbotContext = React.useMemo(() => {
    if (!problem) return null;
    const lastSub = selectedSubmissionForModal || submissions[0];
    const isFailed = lastSub && !(lastSub.result?.success || lastSub.result?.score === 100 || ['AC', 'ACCEPTED', 'PASSED'].includes(lastSub.result?.verdict || ''));
    const fullCodePayload = `<!-- HTML -->\n${htmlCode}\n\n/* CSS */\n${cssCode}\n\n// JAVASCRIPT\n${jsCode}`;

    return {
      problemTitle: problem.title || 'Bài tập Web Frontend',
      problemDescription: problem.description || problem.requirement || '',
      subjectName: problem.subject?.name || 'Lập trình Web Frontend',
      subjectCode: problem.subject?.code || 'WEB_FE',
      domain: 'HTML/CSS/JavaScript',
      studentCode: lastSub?.code || fullCodePayload || '',
      aiFeedback: lastSub
        ? lastSub.result?.detailedLogs || lastSub.result?.message || lastSub.result?.verdict || (isFailed ? 'Mã nguồn chưa đáp ứng yêu cầu bài học.' : 'Đạt điểm tối đa.')
        : 'Đang làm bài tập Web Frontend.',
      errorDetails: lastSub?.result?.detailedLogs || '',
    };
  }, [problem, selectedSubmissionForModal, submissions, htmlCode, cssCode, jsCode]);

  if (loading || !problem) {
    return (
      <div className="student-theme min-h-screen flex flex-col items-center justify-center text-stone-700 font-sans">
        <div className="p-8 bg-white border border-stone-200 rounded-2xl shadow-xl flex flex-col items-center text-center max-w-sm space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
          <div className="space-y-1">
            <h3 className="font-bold text-stone-900 text-sm uppercase">Đang tải bài tập Web Frontend</h3>
            <p className="text-xs text-stone-500">Đang chuẩn bị môi trường Live Preview & AI Judge...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="student-theme h-screen flex flex-col text-stone-800 font-sans">
      <header className="relative z-50 h-14 border-b border-stone-200 bg-white/80 backdrop-blur-md flex items-center justify-between px-4 select-none flex-shrink-0 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(subjectId ? `/courses?subjectId=${subjectId}` : '/courses')}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 hover:border-orange-500 hover:text-orange-600 rounded-lg text-xs font-bold transition-all bg-white text-stone-700 active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay về Học phần</span>
          </button>

          <div className="w-[1.5px] h-6 bg-stone-200" />

          <span className="font-black text-sm tracking-wider text-stone-900">
            ARENA<span className="text-orange-600 font-bold">WEB</span>
          </span>

          {isSolved ? (
            <span className="flex items-center gap-1.5 px-3 py-1 bg-emerald-100 border border-emerald-300 text-emerald-800 rounded-full font-mono text-xs font-black shadow-xs animate-in zoom-in-95 duration-200" title="Bạn đã hoàn thành xuất sắc bài tập này">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 fill-emerald-100 shrink-0" />
              <span>ĐÃ HOÀN THÀNH (PASSED)</span>
            </span>
          ) : (
            <span className="text-xs px-2.5 py-0.5 bg-orange-50 border border-orange-200 text-orange-800 rounded-full font-mono font-bold uppercase">
              FRONTEND WORKSPACE
            </span>
          )}

          <div className="flex items-center gap-1.5 px-3 py-1 bg-stone-100 border border-stone-200 text-stone-800 rounded-full font-mono text-xs font-bold shadow-2xs" title="Thời gian đang làm bài tập thực tế">
            <Clock className="w-3.5 h-3.5 text-orange-500 animate-pulse" />
            <span>⏱️ {formatTime(elapsedSeconds)}</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {isAuthenticated && role === 'STUDENT' && student ? (
            <div className="group relative flex items-center gap-3.5 cursor-pointer py-1.5">
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex flex-col text-right select-none">
                  <span className="text-xs font-bold text-stone-900">{student.name}</span>
                  <span className="text-[10px] text-stone-500 uppercase font-mono">ID: {student.sbd}</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-700 shadow-sm">
                  <User className="w-4 h-4" />
                </div>
              </div>

              <div className="absolute right-0 top-full mt-1.5 w-40 bg-white border border-stone-200 rounded-xl shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50 py-1.5">
                <button
                  onClick={() => navigate('/profile')}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 hover:text-orange-600 flex items-center gap-2 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <User className="w-3.5 h-3.5" />
                  Hồ sơ
                </button>
                <div className="border-t border-stone-100 my-1" />
                <button
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              </div>
            </div>
          ) : (
            <span className="text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full text-xs font-semibold">
              Khách vãng lai
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 min-h-0 p-3 flex gap-3 overflow-hidden">
        <WebProblemDescription
          problem={problem}
          isCollapsed={isDescriptionCollapsed}
          onToggleCollapse={() => setIsDescriptionCollapsed(!isDescriptionCollapsed)}
        />

        <WebEditorPanel
          activeTab={activeEditorTab}
          onSelectTab={(t) => setActiveEditorTab(t)}
          htmlCode={htmlCode}
          cssCode={cssCode}
          jsCode={jsCode}
          onHtmlChange={setHtmlCode}
          onCssChange={setCssCode}
          onJsChange={setJsCode}
          onOpenNewTab={handleOpenNewTab}
          onRunPreview={handleRunPreview}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
          theme={editorTheme}
          onToggleTheme={() => setEditorTheme(editorTheme === 'vs' ? 'vs-dark' : 'vs')}
        />

        <WebPreviewConsolePanel
          activeTab={activeConsoleTab}
          onSelectTab={(t) => setActiveConsoleTab(t)}
          combinedHtml={combinedHtml}
          previewVersion={previewVersion}
          consoleLogs={consoleLogs}
          onClearConsole={() => setConsoleLogs([])}
          submissions={submissions}
          onOpenNewTab={handleOpenNewTab}
          onViewSubmissionDetail={(sub) => setSelectedSubmissionForModal(sub)}
          isCollapsed={isBottomConsoleCollapsed}
          onToggleCollapse={() => setIsBottomConsoleCollapsed(!isBottomConsoleCollapsed)}
        />
      </main>

      {selectedSubmissionForModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white border border-stone-200 rounded-3xl shadow-2xl max-w-2xl w-full p-6 space-y-5 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedSubmissionForModal(null)}
              className="absolute right-5 top-5 p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-full transition-colors border-none bg-transparent cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-stone-900">
                  {selectedSubmissionForModal.verdict === 'ACCEPTED' || selectedSubmissionForModal.status === 'COMPLETED'
                    ? 'ACCEPTED (ĐÃ HOÀN THÀNH)'
                    : 'CHƯA ĐẠT (CẦN CẢI THIỆN)'}
                </h2>
                <span className="text-xs text-stone-500 font-mono">
                  Điểm số: {selectedSubmissionForModal.result?.score || 100} / 100 điểm
                </span>
              </div>
            </div>

            <StructuredFeedbackView submission={selectedSubmissionForModal} />

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                onClick={() => {
                  setIsChatbotOpen(true);
                  setSelectedSubmissionForModal(null);
                }}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white rounded-xl font-bold text-xs cursor-pointer shadow-md border-none transition-all active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5 text-yellow-300 animate-pulse" />
                <span>🤖 Nhờ AI Gợi Ý (AI Hint)</span>
              </button>
              <button
                onClick={() => setSelectedSubmissionForModal(null)}
                className="px-5 py-2.5 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs rounded-xl transition-all cursor-pointer border-none shadow-xs"
              >
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}

      <ArenaChatbot exerciseContext={chatbotContext} autoOpen={isChatbotOpen} zIndex="z-[99999999]" />

      <AiSubmittingModal
        isOpen={isSubmitting}
        title="Hệ thống AI đang chấm bài Web..."
      />
    </div>
  );
};
