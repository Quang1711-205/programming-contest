import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import { SqlProblemDescription } from '../../components/student/sql/SqlProblemDescription';
import { SqlEditorPanel } from '../../components/student/sql/SqlEditorPanel';
import { SqlConsolePanel } from '../../components/student/sql/SqlConsolePanel';
import { SqlSubmissionResultModal } from '../../components/student/sql/SqlSubmissionResultModal';
import { AiSubmittingModal } from '../../components/student/AiSubmittingModal';
import { ArenaChatbot } from '../../components/student/subjects/ArenaChatbot';
import { ArrowLeft, Loader2, User, LogOut, Clock, CheckCircle2, Rocket, Code2, Database, Cpu } from 'lucide-react';
import { subjectService } from '../../services/subjectService';
import '../../styles/student-theme.css';

export const SqlWorkspace: React.FC = () => {
  const { problemId, subjectId } = useParams<{ problemId: string; subjectId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, role, student, logout } = useAuthStore();

  const [problem, setProblem] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSolved, setIsSolved] = useState(false);

  const [editorCode, setEditorCode] = useState('-- Viết câu lệnh SQL của bạn tại đây\nSELECT * FROM ...;\n');
  const [editorTheme, setEditorTheme] = useState<'vs' | 'vs-dark'>('vs');
  const [workspaceLayout, setWorkspaceLayout] = useState<'split' | 'expand-editor' | 'expand-console'>('split');
  const [isDescriptionCollapsed, setIsDescriptionCollapsed] = useState(false);

  const [activeConsoleTab, setActiveConsoleTab] = useState<'console' | 'submissions'>('console');
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<any>(null);

  const [submissions, setSubmissions] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingSubmissionId, setPendingSubmissionId] = useState<string | null>(null);
  const [completedSubmissionForModal, setCompletedSubmissionForModal] = useState<any | null>(null);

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
        console.error('Failed to start SQL problem session:', err);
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

        if (prob.expectedOutputJson && prob.expectedOutputJson.trim().startsWith('SELECT')) {
          setEditorCode(`-- Đề bài: ${prob.title}\nSELECT * FROM ...;\n`);
        } else {
          setEditorCode(`-- Viết câu lệnh SQL của bạn tại đây\nSELECT * FROM ...;\n`);
        }
      } catch (err) {
        console.error('Failed to load SQL problem details:', err);
        alert('Không tìm thấy bài tập SQL hoặc không có quyền truy cập.');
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
      console.error('Failed to fetch SQL submissions:', err);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [problemId, isAuthenticated, role, student?.id]);

  const handleRunTest = async () => {
    if (!isAuthenticated || role !== 'STUDENT') {
      navigate('/login');
      return;
    }

    if (isRunning || isSubmitting) return;
    setIsRunning(true);
    setRunResult(null);
    setActiveConsoleTab('console');
    setIsChatbotOpen(false);

    try {
      const res = await api.post('/arena/sql/run', {
        problemId,
        query: editorCode,
      });
      setRunResult(res.data);
    } catch (err: any) {
      console.error('SQL execution failed:', err);
      setRunResult({
        success: false,
        columns: [],
        rows: [],
        error: err.response?.data?.message || 'Lỗi hệ thống khi thực thi SQL.',
      });
    } finally {
      setIsRunning(false);
    }
  };

  const handleSubmit = async () => {
    if (!isAuthenticated || role !== 'STUDENT') {
      navigate('/login');
      return;
    }

    if (isRunning || isSubmitting || !problemId) return;
    setIsSubmitting(true);
    setPendingSubmissionId(null);
    setActiveConsoleTab('submissions');

    try {
      const res = await api.post('/arena/submit', {
        problemId,
        code: editorCode,
        language: 'sql',
        durationSeconds: elapsedRef.current,
      });

      const subId = res.data.submissionId;
      setPendingSubmissionId(subId);
    } catch (err: any) {
      console.error('SQL submission failed:', err);
      alert(err.response?.data?.message || 'Nộp bài SQL thất bại.');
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
          setCompletedSubmissionForModal(current);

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
    const lastSub = completedSubmissionForModal || submissions[0];
    const isFailed = lastSub && !(lastSub.result?.success || lastSub.result?.score === 100 || ['AC', 'ACCEPTED', 'PASSED'].includes(lastSub.result?.verdict));

    return {
      problemTitle: problem.title || 'Bài tập thực hành SQL',
      problemDescription: problem.description || problem.requirement || '',
      subjectName: problem.subject?.name || 'Cơ sở dữ liệu & SQL',
      subjectCode: problem.subject?.code || 'SQL',
      domain: 'SQL',
      studentCode: lastSub?.code || editorCode || '',
      aiFeedback: lastSub
        ? lastSub.result?.detailedLogs || lastSub.result?.message || lastSub.result?.verdict || (isFailed ? 'Câu lệnh SQL chưa đạt điểm tối đa.' : 'Đạt điểm tối đa.')
        : 'Đang làm bài tập SQL.',
      errorDetails: lastSub?.result?.detailedLogs || '',
    };
  }, [problem, completedSubmissionForModal, submissions, editorCode]);

  if (loading || !problem) {
    return (
      <div className="student-theme min-h-screen flex flex-col items-center justify-center text-stone-550 font-sans">
        <div className="p-8 bg-white/85 border border-stone-200/80 rounded-2xl shadow-xl flex flex-col items-center text-center max-w-sm space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-sky-600" />
          <div className="space-y-1.5">
            <h3 className="font-bold text-stone-900 text-sm uppercase">Đang tải bài tập SQL</h3>
            <p className="text-xs text-stone-500 leading-relaxed">Đang chuẩn bị SQLite WASM sandbox...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="student-theme h-screen flex flex-col text-stone-850 font-sans">
      <header className="relative z-50 h-14 border-b border-stone-200 bg-white/60 backdrop-blur-md flex items-center justify-between px-4 select-none flex-shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(subjectId ? `/courses?subjectId=${subjectId}` : '/courses')}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 hover:border-sky-500 hover:text-sky-600 rounded-lg text-xs font-bold transition-all bg-white text-stone-700 active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay về Học phần</span>
          </button>

          <div className="w-[1.5px] h-6 bg-stone-200" />

          <span className="font-black text-sm tracking-wider text-stone-900">
            ARENA<span className="text-sky-600 font-bold">SQL</span>
          </span>

          {isSolved ? (
            <span className="flex items-center gap-1.5 px-3 py-1 bg-emerald-100 border border-emerald-300 text-emerald-800 rounded-full font-mono text-xs font-black shadow-xs animate-in zoom-in-95 duration-200" title="Bạn đã hoàn thành xuất sắc bài tập này">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 fill-emerald-100 shrink-0" />
              <span>ĐÃ HOÀN THÀNH (PASSED)</span>
            </span>
          ) : (
            <span className="text-xs px-2.5 py-0.5 bg-sky-50 border border-sky-200 text-sky-800 rounded-full font-mono font-bold uppercase">
              SQL WORKSPACE
            </span>
          )}

          <div className="flex items-center gap-1.5 px-3 py-1 bg-stone-100 border border-stone-200 text-stone-800 rounded-full font-mono text-xs font-bold shadow-2xs" title="Thời gian đang làm bài tập thực tế">
            <Clock className="w-3.5 h-3.5 text-sky-600 animate-pulse" />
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
                <div className="w-8 h-8 rounded-full bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shadow-sm">
                  <User className="w-4 h-4" />
                </div>
              </div>

              <div className="absolute right-0 top-full mt-1.5 w-40 bg-white border border-stone-200 rounded-xl shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50 py-1.5">
                <button
                  onClick={() => navigate('/profile')}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 hover:text-sky-600 flex items-center gap-2 transition-colors cursor-pointer border-none bg-transparent"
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

      <main className="flex-grow min-h-0 p-4 grid md:grid-cols-12 gap-4">
        <SqlProblemDescription
          problem={problem}
          isCollapsed={isDescriptionCollapsed}
          onToggleCollapse={() => setIsDescriptionCollapsed(!isDescriptionCollapsed)}
        />

        <section className={`h-full min-h-0 flex flex-col gap-4 ${isDescriptionCollapsed ? 'md:col-span-11' : 'md:col-span-8'}`}>
          <SqlEditorPanel
            code={editorCode}
            onChange={(val) => setEditorCode(val || '')}
            onRun={handleRunTest}
            onSubmit={handleSubmit}
            isRunning={isRunning}
            isSubmitting={isSubmitting}
            theme={editorTheme}
            onToggleTheme={() => setEditorTheme(editorTheme === 'vs' ? 'vs-dark' : 'vs')}
            layout={workspaceLayout}
            onChangeLayout={(lay) => setWorkspaceLayout(lay)}
          />

          <SqlConsolePanel
            activeTab={activeConsoleTab}
            onSelectTab={(t) => setActiveConsoleTab(t)}
            onRun={handleRunTest}
            onSubmit={handleSubmit}
            isRunning={isRunning}
            isSubmitting={isSubmitting}
            runResult={runResult}
            submissions={submissions}
            layout={workspaceLayout}
          />
        </section>
      </main>

      {completedSubmissionForModal && (
        <SqlSubmissionResultModal
          submission={completedSubmissionForModal}
          onClose={() => setCompletedSubmissionForModal(null)}
          onViewHistory={() => setActiveConsoleTab('submissions')}
          onOpenAiHint={() => setIsChatbotOpen(true)}
        />
      )}

      <ArenaChatbot exerciseContext={chatbotContext} autoOpen={isChatbotOpen} zIndex="z-[99999999]" />

      <AiSubmittingModal
        isOpen={isSubmitting}
        badgeText="SQL JUDGE ENGINE"
        title="Hệ thống đang chấm bài SQL..."
        steps={[
          {
            id: 1,
            title: 'Gửi câu lệnh SQL',
            description: 'Đang tải câu lệnh SQL & kết nối SQLite sandbox...',
            icon: Rocket,
          },
          {
            id: 2,
            title: 'Kiểm tra cú pháp SQL',
            description: 'Phân tích cú pháp câu lệnh & lược đồ bảng...',
            icon: Code2,
          },
          {
            id: 3,
            title: 'Thực thi truy vấn',
            description: 'Khởi tạo dữ liệu & thực thi truy vấn kết quả...',
            icon: Database,
          },
          {
            id: 4,
            title: 'Đối chiếu kết quả',
            description: 'So sánh bảng dữ liệu đầu ra với đáp án mẫu...',
            icon: Cpu,
          },
        ]}
        footerText="Vui lòng giữ nguyên màn hình trong giây lát để nhận kết quả chấm bài."
      />
    </div>
  );
};
