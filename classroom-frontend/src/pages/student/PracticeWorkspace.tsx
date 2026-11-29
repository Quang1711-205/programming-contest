import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import { MonacoWrapper } from '../../components/shared/MonacoWrapper';
import { SubmissionResultModal } from '../../components/student/SubmissionResultModal';
import { AiSubmittingModal } from '../../components/student/AiSubmittingModal';
import { AdaptiveScaffoldingDrawer } from '../../components/student/AdaptiveScaffoldingDrawer';
import { ArenaChatbot, type ExerciseContext } from '../../components/student/subjects/ArenaChatbot';
import { 
  Code, Play, Send, Terminal, Loader2, ArrowLeft,
  Moon, Sun, X, BookOpen, AlertTriangle, User, LogOut,
  Columns, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Clock, CheckCircle2,
  Sparkles
} from 'lucide-react';
import { subjectService } from '../../services/subjectService';
import { socketService } from '../../services/socket';
import { TheoryNotebookDrawer } from '../../components/student/theory/TheoryNotebookDrawer';
import '../../styles/student-theme.css';

interface TestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
}

interface ProblemDetail {
  id: string;
  title: string;
  description: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  category: string;
  points: number;
  testCases: TestCase[];
}

interface PracticeSubmission {
  id: string;
  code: string;
  language: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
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
}

export const PracticeWorkspace: React.FC = () => {
  const { problemId } = useParams<{ problemId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, role, student, logout } = useAuthStore();

  const fromGroup = searchParams.get('fromGroup') === 'true';
  const groupId = searchParams.get('groupId');
  const isGroupPractice = fromGroup || (Boolean(groupId) && window.location.search.includes('fromGroup=true'));
  const isFromProblems = searchParams.get('from') === 'problems' || (window.location.pathname.startsWith('/practice/') && !fromGroup && !groupId);

  const handleBack = () => {
    if (groupId) {
      navigate(`/groups?groupId=${groupId}`);
    } else if (fromGroup) {
      navigate('/groups');
    } else if (isFromProblems) {
      navigate('/?tab=problems');
    } else {
      navigate(-1);
    }
  };

  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSolved, setIsSolved] = useState(false);
  const [isProblemLocked, setIsProblemLocked] = useState(false);
  const [unmetPrereqs, setUnmetPrereqs] = useState<any[]>([]);
  const [matchedTopicName, setMatchedTopicName] = useState('');
  const [showPrereqWarning, setShowPrereqWarning] = useState(true);

  const [editorCode, setEditorCode] = useState('');
  const [editorLanguage, setEditorLanguage] = useState('cpp');
  const [editorTheme, setEditorTheme] = useState<'vs' | 'vs-dark'>('vs');

  const [activeConsoleTab, setActiveConsoleTab] = useState<'console' | 'submissions'>('console');
  const [customInput, setCustomInput] = useState('');
  const [isCompiling, setIsCompiling] = useState(false);
  const [compileResult, setCompileResult] = useState<any>(null);

  const [submissions, setSubmissions] = useState<PracticeSubmission[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmissionReady, setIsSubmissionReady] = useState(false);
  const [pendingSubmissionId, setPendingSubmissionId] = useState<string | null>(null);
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [lastCompletedSubmission, setLastCompletedSubmission] = useState<PracticeSubmission | null>(null);
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);
  const [isGameTutorMode, setIsGameTutorMode] = useState(true);
  const [showScaffoldingDrawer, setShowScaffoldingDrawer] = useState(false);
  const [chatbotContext, setChatbotContext] = useState<ExerciseContext | null>(null);
  const [showAgentChatbot, setShowAgentChatbot] = useState(false);

  const [isTheoryNotebookActive, setIsTheoryNotebookActive] = useState<boolean>(false);
  const [isTheoryDrawerOpen, setIsTheoryDrawerOpen] = useState<boolean>(false);

  const [toolConfigs, setToolConfigs] = useState<{
    scaffoldingAgent: boolean;
    pedagogicalFeedback: boolean;
    remedialProblems: boolean;
    diagnosticDossier: boolean;
    aiChatbot: boolean;
  }>({
    scaffoldingAgent: true,
    pedagogicalFeedback: true,
    remedialProblems: true,
    diagnosticDossier: true,
    aiChatbot: true,
  });

  useEffect(() => {
    if (!problemId) return;
    api.get(`/subjects/problems/${problemId}/tool-configs`)
      .then((res) => {
        const raw = res.data?.toolConfigs || res.data;
        if (raw) {
          setToolConfigs({
            scaffoldingAgent: raw.scaffoldingAgent !== undefined ? Boolean(raw.scaffoldingAgent) : true,
            pedagogicalFeedback: (raw.pedagogicalFeedback !== undefined ? raw.pedagogicalFeedback : raw.submissionFeedback) !== undefined ? Boolean(raw.pedagogicalFeedback ?? raw.submissionFeedback) : true,
            remedialProblems: raw.remedialProblems !== undefined ? Boolean(raw.remedialProblems) : true,
            diagnosticDossier: raw.diagnosticDossier !== undefined ? Boolean(raw.diagnosticDossier) : true,
            aiChatbot: raw.aiChatbot !== undefined ? Boolean(raw.aiChatbot) : true,
          });
        }
      })
      .catch((err) => {
        console.warn('Could not load tool configs, using defaults', err);
      });
  }, [problemId]);

  useEffect(() => {
    if (!isGroupPractice) return;
    let isMounted = true;
    api.get(`/ai-tools/status?keys=GROUP_THEORY_NOTEBOOK&t=${Date.now()}`)
      .then((res) => {
        if (!isMounted) return;
        if (res.data?.success && res.data?.statuses) {
          setIsTheoryNotebookActive(res.data.statuses.GROUP_THEORY_NOTEBOOK === true);
        }
      })
      .catch((err) => {
        console.warn('Could not check GROUP_THEORY_NOTEBOOK status:', err);
      });
    return () => {
      isMounted = false;
    };
  }, [isGroupPractice]);

  const [isDescriptionCollapsed, setIsDescriptionCollapsed] = useState(false);
  const [workspaceLayout, setWorkspaceLayout] = useState<'split' | 'expand-editor' | 'expand-console'>('split');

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
    if (!problemId) return;
    try {
      const injected = localStorage.getItem(`anti_contest_injected_code_${problemId}`);
      if (injected) {
        setEditorCode(injected);
        localStorage.removeItem(`anti_contest_injected_code_${problemId}`);
      }
    } catch (e) {}

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'INJECT_CODE_TO_EDITOR' && event.data.problemId === problemId && event.data.code) {
        setEditorCode(event.data.code);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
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

  useEffect(() => {
    if (!isGroupPractice) return;

    const preventSilent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      return false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
      const k = e.key ? e.key.toLowerCase() : '';
      if (
        (isCmdOrCtrl && (k === 'c' || k === 'v' || k === 'x' || k === 'insert')) ||
        (e.shiftKey && (k === 'insert' || k === 'v'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };

    window.addEventListener('copy', preventSilent, true);
    window.addEventListener('cut', preventSilent, true);
    window.addEventListener('paste', preventSilent, true);
    window.addEventListener('contextmenu', preventSilent, true);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('copy', preventSilent, true);
      window.removeEventListener('cut', preventSilent, true);
      window.removeEventListener('paste', preventSilent, true);
      window.removeEventListener('contextmenu', preventSilent, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isGroupPractice]);

  const renderCleanFormattedDescription = (text: string) => {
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
            <pre key={`code-${i}`} className="bg-stone-50 border border-stone-200 p-3.5 rounded-xl font-mono text-xs text-stone-800 select-all overflow-x-auto my-2 leading-relaxed shadow-2xs">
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

      if (/^(#+|\*\*|\*?\s*Yêu\s*cầu|\*?\s*Dữ\s*liệu|\*?\s*Ví\s*dụ|\*?\s*Input|\*?\s*Output|\*?\s*Gợi\s*ý|\*?\s*Lưu\s*ý)/i.test(trimmed)) {
        const cleanTitle = trimmed
          .replace(/^#+\s*/, '')
          .replace(/\*\*/g, '')
          .replace(/:$/, '')
          .trim();

        elements.push(
          <div key={`head-${i}`} className="pt-3 pb-1 border-b border-stone-200/80 mb-2">
            <h3 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider font-sans">
              {cleanTitle}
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
        <pre key="code-end" className="bg-stone-50 border border-stone-200 p-3.5 rounded-xl font-mono text-xs text-stone-800 select-all overflow-x-auto my-2 leading-relaxed shadow-2xs">
          {(codeBuffer as string[]).join('\n')}
        </pre>
      );
    }

    return <div className="space-y-1 font-sans text-left">{elements}</div>;
  };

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
    localStorage.removeItem('session_token');
    localStorage.removeItem('student_persist');
    localStorage.removeItem('contest_persist');

    if (!problemId) return;

    const loadProblem = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/problems/${problemId}`);
        const prob = res.data.problem;
        if (prob.isLocked) {
          setIsProblemLocked(true);
          try {
            const subsRes = await api.get(`/problems/${problemId}/submissions`);
            if (!subsRes.data || subsRes.data.length === 0) {
              alert('Bài tập này đã bị giáo viên khóa và bạn chưa từng làm bài tập này.');
              handleBack();
              return;
            }
          } catch (e) {
            alert('Bài tập này đã bị giáo viên khóa.');
            handleBack();
            return;
          }
        }
        setProblem(prob);
        
        setEditorCode('// Viết code của bạn ở đây...\n');
        setEditorLanguage('cpp');

        try {
          const recsRes = await api.get('/problems/recommendations');
          const userTopics = recsRes.data.topics || [];
          
          const cat = (prob.category || '').toLowerCase();
          const title = (prob.title || '').toLowerCase();
          let matchedTopic: any = null;

          for (const t of userTopics) {
            const name = t.name.toLowerCase();
            if (cat.includes(name) || name.includes(cat) || title.includes(name)) {
              matchedTopic = t;
              break;
            }
          }

          if (!matchedTopic) {
            if (title.includes('mảng') || title.includes('dãy') || title.includes('array')) matchedTopic = userTopics.find((t: any) => t.id === 'arrays');
            else if (title.includes('toán') || title.includes('số học') || title.includes('prime')) matchedTopic = userTopics.find((t: any) => t.id === 'math');
            else if (title.includes('sắp xếp') || title.includes('sort')) matchedTopic = userTopics.find((t: any) => t.id === 'sorting');
            else if (title.includes('đệ quy') || title.includes('quy hoạch động') || title.includes('dp')) matchedTopic = userTopics.find((t: any) => t.id === 'dp');
            else if (title.includes('nhị phân') || title.includes('binary')) matchedTopic = userTopics.find((t: any) => t.id === 'binary_search');
            else matchedTopic = userTopics.find((t: any) => t.id === 'arrays');
          }

          if (matchedTopic) {
            setMatchedTopicName(matchedTopic.name);
            const unmet = [];
            if (matchedTopic.prerequisites) {
              for (const pre of matchedTopic.prerequisites) {
                const preRec = userTopics.find((t: any) => t.id === pre.topicId);
                if (preRec) {
                  const hasDescendantInference = preRec.evidence && preRec.evidence.includes('descendant_inference');
                  const effectiveMastery = hasDescendantInference ? 1.0 : (preRec.mastery * preRec.confidence);
                  if (!hasDescendantInference && effectiveMastery < pre.minMastery) {
                    unmet.push({
                      topicId: pre.topicId,
                      name: preRec.name,
                      currentMastery: Math.round(effectiveMastery * 100),
                      requiredMastery: Math.round(pre.minMastery * 100),
                    });
                  }
                }
              }
            }
            setUnmetPrereqs(unmet);
          }
        } catch (recErr) {
          console.error('Failed to load user recommendations profiles for prerequisites check:', recErr);
        }
      } catch (err) {
        console.error('Failed to load practice problem:', err);
        alert('Không tìm thấy bài tập hoặc không thể truy cập.');
        navigate('/');
      } finally {
        setLoading(false);
      }
    };

    setCustomInput('');
    setCompileResult(null);

    loadProblem();
  }, [problemId, navigate, student?.id]);

  useEffect(() => {
    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('session_token');
    if (token) {
      socketService.connect(token);
    }
  }, [isAuthenticated]);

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
      console.error('Failed to fetch practice submissions:', err);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [problemId, isAuthenticated, role, student?.id]);

  const handleCodeChange = (newCode: string | undefined) => {
    const code = newCode || '';
    setEditorCode(code);
  };

  const handleLanguageChange = (newLang: string) => {
    setEditorLanguage(newLang);
  };

  const handleRunTest = async () => {
    if (!isAuthenticated || role !== 'STUDENT') {
      navigate('/login');
      return;
    }

    if (isCompiling || isSubmitting) return;
    setIsCompiling(true);
    setCompileResult(null);
    setActiveConsoleTab('console');

    try {
      const res = await api.post('/arena/compile', {
        code: editorCode,
        language: editorLanguage,
        input: customInput,
      });
      setCompileResult(res.data);
    } catch (err: any) {
      console.error(err);
      setCompileResult({
        success: false,
        stderr: err.response?.data?.message || 'Lỗi hệ thống khi biên dịch thử.',
      });
    } finally {
      setIsCompiling(false);
    }
  };

  const handleSubmit = async () => {
    if (!isAuthenticated || role !== 'STUDENT') {
      navigate('/login');
      return;
    }

    if (isCompiling || isSubmitting || !problemId) return;
    setIsSubmitting(true);
    setPendingSubmissionId(null);
    setActiveConsoleTab('submissions');

    try {
      if (sessionIdRef.current && problemId) {
        subjectService.sendProblemSessionHeartbeat(problemId, sessionIdRef.current, elapsedRef.current).catch(() => {});
      }

      const res = await api.post('/arena/submit', {
        problemId,
        code: editorCode,
        language: editorLanguage,
        durationSeconds: elapsedRef.current,
      });

      const subId = res.data.submissionId;
      setPendingSubmissionId(subId);
      setExpandedSubId(null);
      socketService.emit('subscribe_submission', { submissionId: subId });
    } catch (err: any) {
      console.error(err);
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
        const submissionsList: PracticeSubmission[] = res.data;
        setSubmissions(submissionsList);

        const currentSub = submissionsList.find(s => s.id === pendingSubmissionId);
        if (currentSub && (currentSub.status === 'COMPLETED' || currentSub.status === 'FAILED')) {
          setPendingSubmissionId(null);
          setExpandedSubId(pendingSubmissionId);
          setLastCompletedSubmission(currentSub);
          setIsSubmissionReady(true);

          const isAc =
            currentSub.result?.success ||
            currentSub.result?.score === 100 ||
            ['AC', 'ACCEPTED', 'PASSED'].includes(currentSub.result?.verdict || '');

          if (isAc) {
            setIsSolved(true);
          }

          if (problem) {
            const ctx: ExerciseContext = {
              problemTitle: problem.title,
              problemDescription: problem.description,
              subjectName: problem.category || 'Bài tập thực hành',
              domain: editorLanguage === 'cpp' ? 'C/C++' : editorLanguage === 'python' ? 'Python' : editorLanguage === 'java' ? 'Java' : editorLanguage,
              studentCode: editorCode,
              aiFeedback: currentSub.result?.detailedLogs || '',
              errorDetails: `Verdict: ${currentSub.result?.verdict || 'N/A'}, Score: ${currentSub.result?.score ?? 0}/100, Passed: ${currentSub.result?.passedCases ?? 0}/${currentSub.result?.totalCases ?? 0} test cases`,
            };
            setChatbotContext(ctx);
          }

          setShowScaffoldingDrawer(false);
        } else {
          timer = setTimeout(poll, 1500);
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

  if (loading || !problem) {
    return (
      <div className="student-theme min-h-screen flex flex-col items-center justify-center text-stone-550 font-sans">
        <div className="p-8 bg-white/85 border border-stone-200/80 rounded-2xl shadow-xl flex flex-col items-center text-center max-w-sm space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
          <div className="space-y-1.5">
            <h3 className="font-bold text-stone-900 text-sm uppercase">Đang tải bài tập</h3>
            <p className="text-xs text-stone-500 leading-relaxed">Hệ thống đang chuẩn bị môi trường soạn thảo sandbox, vui lòng đợi...</p>
          </div>
        </div>
      </div>
    );
  }

  let sampleTestCases = (problem.testCases || []).filter(t => t.isSample);
  if (sampleTestCases.length === 0 && (problem.testCases || []).length > 0) {
    sampleTestCases = (problem.testCases || []).slice(0, 2);
  }
  if (sampleTestCases.length === 0 && ((problem as any).sampleInput || (problem as any).sampleOutput)) {
    sampleTestCases = [
      {
        id: 'sample_fallback_1',
        input: (problem as any).sampleInput || '',
        expectedOutput: (problem as any).sampleOutput || '',
        isSample: true,
        isHidden: false,
        problemId: problem.id,
        createdAt: new Date().toISOString(),
      } as any,
    ];
  }

  return (
    <div className="student-theme h-screen flex flex-col text-stone-850 font-sans">
      {showPrereqWarning && unmetPrereqs.length > 0 && (
        <div 
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[100] max-w-2xl w-[90%] border-2 border-amber-300 bg-white/95 backdrop-blur-md p-4.5 rounded-2xl shadow-2xl text-left flex items-start gap-4 transition-all duration-300 animate-in slide-in-from-top-4 duration-300"
          style={{
            background: 'linear-gradient(135deg, #fffbf5 0%, #fff 100%)'
          }}
        >
          <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0 mt-0.5 animate-pulse">
            <AlertTriangle className="w-5 h-5 animate-bounce" />
          </div>
          <div className="space-y-1.5 flex-1 pr-6 select-none">
            <h4 className="font-extrabold text-[13px] text-amber-950 uppercase tracking-wider flex items-center gap-1.5 font-sans">
              <span>CẢNH BÁO TIẾN TRÌNH HỌC TẬP</span>
              <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full uppercase">Tiên quyết</span>
            </h4>
            <p className="text-[12px] text-stone-750 font-semibold leading-relaxed font-sans">
              Bạn đang làm bài thuộc chủ đề <strong className="text-orange-600">"{matchedTopicName}"</strong>. Tuy nhiên, hệ thống nhận thấy bạn cần củng cố kiến thức ở các chủ đề tiên quyết sau trước khi làm bài để đạt kết quả tốt nhất:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-[11px] text-stone-600 font-bold font-mono">
              {unmetPrereqs.map((pre, idx) => (
                <li key={idx}>
                  {pre.name} (Mức thành thạo của bạn: <span className="text-red-500 font-black">{pre.currentMastery}%</span> / Yêu cầu: <span className="text-emerald-700 font-black">{pre.requiredMastery}%</span>)
                </li>
              ))}
            </ul>
          </div>
          <button
            onClick={() => setShowPrereqWarning(false)}
            className="absolute top-4 right-4 p-1 rounded-lg hover:bg-stone-100 text-stone-450 hover:text-stone-700 transition-colors border-none cursor-pointer"
            title="Đóng cảnh báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      <style>{`
        .glass-panel {
          background: rgba(255, 255, 255, 0.85) !important;
          backdrop-filter: blur(12px) !important;
          border: 1px solid rgba(231, 229, 228, 0.8) !important;
        }
      `}</style>

      <header className="relative z-50 h-14 border-b border-stone-200 bg-white/60 backdrop-blur-md flex items-center justify-between px-4 select-none flex-shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={handleBack}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 hover:border-orange-500 hover:text-orange-500 rounded-lg text-xs font-bold transition-all bg-white text-stone-700 active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay về
          </button>
          
          <div className="w-[1.5px] h-6 bg-stone-200" />

          <span className="font-bold text-sm tracking-wider text-stone-900">
            ARENA<span className="text-orange-500 font-light">PRACTICE</span>
          </span>

          {isSolved ? (
            <span className="flex items-center gap-1.5 px-3 py-1 bg-emerald-100 border border-emerald-300 text-emerald-800 rounded-full font-mono text-xs font-black shadow-xs animate-in zoom-in-95 duration-200" title="Bạn đã hoàn thành xuất sắc bài tập này">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 fill-emerald-100 shrink-0" />
              <span>ĐÃ HOÀN THÀNH (ACCEPTED)</span>
            </span>
          ) : (
            problem.category && !/programming[_\s-]?cpp/i.test(problem.category) ? (
              <span className="text-xs px-2.5 py-0.5 bg-stone-100 border border-stone-200 text-stone-600 rounded-full font-mono font-semibold uppercase">
                {problem.category}
              </span>
            ) : null
          )}

          {sessionId && (
            <div className="flex items-center gap-1.5 px-3 py-1 bg-stone-100 border border-stone-200 text-stone-800 rounded-full font-mono text-xs font-bold shadow-2xs" title="Thời gian đang làm bài tập thực tế">
              <Clock className="w-3.5 h-3.5 text-orange-500 animate-pulse" />
              <span>⏱️ {formatTime(elapsedSeconds)}</span>
            </div>
          )}

          {toolConfigs.scaffoldingAgent && !fromGroup && !groupId && !isFromProblems && (
            <button
              onClick={() => setShowScaffoldingDrawer(true)}
              className="flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-orange-500/10 to-amber-500/10 hover:from-orange-500/20 hover:to-amber-500/20 border border-orange-300 text-orange-700 rounded-full text-xs font-bold transition-all shadow-2xs active:scale-95 cursor-pointer"
              title="Mở Giàn giáo Can thiệp Thích ứng từ CodeAdapt AI Agent"
            >
              <Sparkles className="w-3.5 h-3.5 text-orange-600 animate-pulse" />
              <span>Agent Can thiệp 4 Mức</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-4">
          {isAuthenticated && role === 'STUDENT' && student ? (
            <div className="group relative flex items-center gap-3.5 cursor-pointer py-1.5">
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex flex-col text-right select-none">
                  <span className="text-xs font-bold text-stone-900">{student.name}</span>
                  <span className="text-[10px] text-stone-550 uppercase tracking-wide font-mono">ID: {student.sbd}</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-orange-100 border border-orange-250 flex items-center justify-center text-orange-600 transition-colors group-hover:bg-orange-200 shadow-sm">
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
                  onClick={() => { logout(); navigate('/'); }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              </div>
            </div>
          ) : (
              <span className="text-amber-650 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full text-xs font-semibold">
                Khách vãng lai (Đăng nhập để Biên dịch & Nộp bài)
              </span>
          )}
        </div>
      </header>

      {isProblemLocked && (
        <div className="bg-red-100 border-b border-red-200 px-4 py-2.5 text-center text-xs font-black text-red-800 flex items-center justify-center gap-2 shadow-inner shrink-0">
          <span className="text-sm">🔒</span>
          <span>BÀI TẬP ĐÃ BỊ KHÓA BỞI GIÁO VIÊN: Bạn chỉ có quyền XEM ĐỀ BÀI và XEM LẠI LỊCH SỬ NỘP BÀI CŨ. (Nút nộp bài đã bị vô hiệu hóa)</span>
        </div>
      )}

      <main className="flex-grow min-h-0 p-4 grid md:grid-cols-12 gap-4">
        {isDescriptionCollapsed ? (
          <section 
            onClick={() => setIsDescriptionCollapsed(false)} 
            className="md:col-span-1 h-full flex flex-col items-center py-5 bg-stone-50 border border-stone-200 hover:border-orange-300 rounded-xl cursor-pointer hover:bg-stone-100/50 transition-all shadow-sm select-none"
            title="Mở rộng đề bài"
          >
            <BookOpen className="w-4 h-4 text-stone-500" />
            <div className="flex flex-col items-center gap-1.5 mt-6 font-black text-[9.5px] text-stone-450 tracking-wider">
              {"MỞ RỘNG".split("").map((c, i) => <span key={i}>{c}</span>)}
              <span className="h-1" />
              {"ĐỀ BÀI".split("").map((c, i) => <span key={i}>{c}</span>)}
            </div>
            <ChevronRight className="w-4 h-4 text-stone-450 mt-auto animate-pulse" />
          </section>
        ) : (
          <section className="md:col-span-4 h-full min-h-0 flex flex-col bg-white border border-stone-200 rounded-xl overflow-hidden shadow-md">
            <div className="h-11 border-b border-stone-200 bg-stone-50/50 flex items-center justify-between px-4 flex-shrink-0 text-xs font-bold select-none text-stone-700">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-orange-500" />
                <span>ĐỀ BÀI CHI TIẾT</span>
              </div>
              <div className="flex items-center gap-1.5">
                {isGroupPractice && isTheoryNotebookActive && (groupId || searchParams.get('groupId')) && (
                  <button
                    type="button"
                    onClick={() => setIsTheoryDrawerOpen(true)}
                    className="px-2.5 py-1 bg-orange-50 hover:bg-orange-100 border border-orange-250 text-orange-700 rounded-lg text-[11px] font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Mở Sổ tay lý thuyết & câu hỏi củng cố"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-orange-600" />
                    <span>Lý thuyết</span>
                  </button>
                )}
                <button 
                  onClick={() => setIsDescriptionCollapsed(true)} 
                  className="p-1 hover:bg-stone-200/60 rounded text-stone-400 hover:text-stone-700 transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                  title="Thu gọn đề bài"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6 text-left">

              <div className="space-y-1">
                <h1 className="text-xl font-black text-stone-950">{problem.title}</h1>
                <div className="flex gap-4 text-[10px] text-stone-500 font-bold uppercase tracking-wider">
                  <span>Giới hạn thời gian: {problem.timeLimitMs}ms</span>
                  <span>Giới hạn bộ nhớ: {problem.memoryLimitMb}MB</span>
                </div>
              </div>

              <div className="text-stone-800 text-xs leading-relaxed font-medium border-t border-stone-100 pt-3">
                {renderCleanFormattedDescription(problem.description)}
              </div>

              {sampleTestCases.length > 0 && (
                <div className="space-y-4 border-t border-stone-100 pt-5">
                  <h3 className="font-extrabold text-xs text-stone-900 select-none uppercase tracking-wider">Ví dụ mẫu (Sample cases)</h3>
                  
                  {sampleTestCases.map((tc, index) => (
                    <div key={tc.id} className="grid md:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1 flex flex-col">
                        <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wide">Input mẫu #{index + 1}</span>
                        <pre className="bg-stone-50 border border-stone-200 p-3 rounded-lg font-mono leading-relaxed overflow-x-auto shadow-inner select-all min-h-[60px]">{tc.input}</pre>
                      </div>
                      <div className="space-y-1 flex flex-col">
                        <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wide">Output mẫu #{index + 1}</span>
                        <pre className="bg-stone-50 border border-stone-200 p-3 rounded-lg font-mono leading-relaxed overflow-x-auto shadow-inner select-all min-h-[60px]">{tc.expectedOutput || (tc as any).output || '(Trống)'}</pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        <section className={`h-full min-h-0 flex flex-col gap-4 ${isDescriptionCollapsed ? 'md:col-span-11' : 'md:col-span-8'}`}>
          
          <div className={`${
            workspaceLayout === 'expand-console' ? 'h-10 flex-shrink-0' : 'flex-1 min-h-0'
          } bg-white rounded-xl overflow-hidden flex flex-col transition-all duration-300 ${
            showResultModal && isGameTutorMode 
              ? 'relative z-[160] border border-stone-200 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]' 
              : 'border border-stone-200 shadow-md'
          }`}>
            <div className="h-10 border-b border-stone-200 bg-stone-50/50 flex items-center justify-between px-3 text-xs select-none text-stone-600 flex-shrink-0">
              <span className="font-semibold flex items-center gap-1.5">
                <Code className="w-4 h-4 text-orange-500" />
                Trình soạn thảo mã nguồn
              </span>
              
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 bg-stone-100 border border-stone-200 rounded-lg p-0.5 select-none">
                  <button
                    onClick={() => setWorkspaceLayout('split')}
                    className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                      workspaceLayout === 'split' 
                        ? 'bg-white text-orange-600 shadow-sm' 
                        : 'text-stone-400 hover:text-stone-750 bg-transparent'
                    }`}
                    title="Giao diện mặc định (Chia đôi)"
                  >
                    <Columns className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setWorkspaceLayout('expand-editor')}
                    className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                      workspaceLayout === 'expand-editor' 
                        ? 'bg-white text-orange-600 shadow-sm' 
                        : 'text-stone-400 hover:text-stone-750 bg-transparent'
                    }`}
                    title="Phóng to Editor"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setWorkspaceLayout('expand-console')}
                    className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                      workspaceLayout === 'expand-console' 
                        ? 'bg-white text-orange-600 shadow-sm' 
                        : 'text-stone-400 hover:text-stone-750 bg-transparent'
                    }`}
                    title="Phóng to Console"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  onClick={() => setEditorTheme(editorTheme === 'vs' ? 'vs-dark' : 'vs')}
                  className="p-1.5 hover:bg-stone-200/50 rounded-md text-stone-500 transition-all active:scale-95 flex items-center justify-center border-none cursor-pointer"
                  title="Đổi giao diện Editor"
                >
                  {editorTheme === 'vs' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-500" />}
                </button>

                <select
                  value={editorLanguage}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="student-select px-2 py-0.5 border border-stone-300 rounded-md outline-none font-mono text-[11px] cursor-pointer"
                >
                  <option value="cpp">C++ (G++ 17)</option>
                  <option value="python">Python (3.10)</option>
                  <option value="javascript">JavaScript (NodeJS 18)</option>
                  <option value="java">Java (OpenJDK 17)</option>
                  <option value="c">C (GCC 9)</option>
                </select>
              </div>
            </div>

            <div className={`flex-grow min-h-0 ${workspaceLayout === 'expand-console' ? 'hidden' : ''}`}>
              <MonacoWrapper
                value={editorCode}
                onChange={handleCodeChange}
                language={editorLanguage}
                theme={editorTheme}
                readOnly={false}
                disableCopyPaste={isGroupPractice}
                highlightLine={highlightedLine}
              />
            </div>
          </div>

          <div className={`${
            workspaceLayout === 'expand-editor' 
              ? 'h-11 flex-shrink-0 overflow-hidden' 
              : workspaceLayout === 'expand-console' 
                ? 'flex-grow flex-1 min-h-0' 
                : 'h-72 flex-shrink-0'
          } bg-white border border-stone-200 rounded-xl shadow-md flex flex-col`}>
            <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/50 px-4 flex-shrink-0">
              <div className="flex items-center gap-2 py-2.5">
                <Terminal className="w-4 h-4 text-orange-500" />
                <span className="text-xs font-extrabold text-stone-800 uppercase tracking-wider">CHẠY THỬ (CONSOLE)</span>
              </div>

              <div className="flex gap-2 py-2">
                {isGroupPractice && isTheoryNotebookActive && (groupId || searchParams.get('groupId')) && (
                  <button
                    type="button"
                    onClick={() => setIsTheoryDrawerOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-orange-500/10 to-amber-500/10 hover:from-orange-500/20 hover:to-amber-500/20 border border-orange-300 text-orange-700 rounded-lg text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-sm"
                    title="Mở Sổ tay lý thuyết & bài tập củng cố cá nhân"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-orange-600" />
                    <span>Sổ tay lý thuyết</span>
                  </button>
                )}
                {lastCompletedSubmission && (
                  <button
                    onClick={() => setShowResultModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 border border-purple-300 text-purple-800 rounded-lg text-xs font-bold cursor-pointer transition-all active:scale-95 shadow-sm"
                    title="Xem chẩn đoán lỗi & chỉ dẫn sửa code AI"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-600 animate-pulse" />
                    🤖 AI Giải thích lỗi
                  </button>
                )}
                <button
                  disabled={isCompiling || isSubmitting || isProblemLocked}
                  onClick={handleRunTest}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 border border-stone-300 disabled:opacity-50 disabled:pointer-events-none text-stone-750 rounded-lg text-xs font-semibold cursor-pointer transition-all active:scale-95 shadow-sm"
                >
                  {isCompiling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-stone-600 text-stone-600" />
                  )}
                  Chạy thử
                </button>
                <button
                  disabled={isCompiling || isSubmitting || isProblemLocked}
                  onClick={handleSubmit}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white disabled:opacity-30 disabled:pointer-events-none rounded-lg text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-md shadow-orange-500/10"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5 fill-white text-white" />
                  )}
                  {isProblemLocked ? 'Bài tập đã bị khóa' : 'Nộp bài chấm điểm'}
                </button>
              </div>
            </div>

            <div className={`flex-grow min-h-0 bg-stone-50/10 p-4 flex flex-col ${workspaceLayout === 'expand-editor' ? 'hidden' : ''}`}>
              <div className="grid md:grid-cols-2 gap-4 flex-grow min-h-0">
                <div className="flex flex-col space-y-2 h-full min-h-0 text-left">
                  <label className="text-[10px] text-stone-500 font-bold uppercase tracking-wider select-none">Custom Input</label>
                  <textarea
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Nhập testcase input chạy thử tại đây..."
                    className="student-textarea w-full flex-grow p-3 border border-stone-300 focus:border-orange-500 rounded-xl outline-none font-mono text-xs transition-all resize-none shadow-inner"
                  />
                </div>

                <div className="flex flex-col space-y-2 h-full min-h-0 text-left">
                  <label className="text-[10px] text-stone-500 font-bold uppercase tracking-wider select-none">Output Kết quả</label>
                  <div className="flex-grow p-3 bg-stone-50 border border-stone-200 rounded-xl font-mono text-xs overflow-auto text-stone-850 shadow-inner">
                    {isCompiling ? (
                      <div className="flex items-center gap-2 text-stone-550 py-4 justify-center font-sans">
                        <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                        Đang thực thi trên sandbox...
                      </div>
                    ) : compileResult ? (
                      <div className="space-y-3 font-mono">
                        {!compileResult.success && (
                          <div className="border-b border-stone-200 pb-2">
                            <span className="text-[10px] px-2 py-0.5 border rounded font-bold text-red-700 border-red-200 bg-red-50 font-sans">
                              EXECUTION ERROR
                            </span>
                          </div>
                        )}
                        
                        {compileResult.stdout && (
                          <div>
                            <pre className="whitespace-pre-wrap text-stone-800 text-xs font-mono">{compileResult.stdout}</pre>
                          </div>
                        )}
                        {compileResult.stderr && (
                          <div className="mt-2">
                            <p className="text-[9px] text-red-650 uppercase font-bold font-sans">Trace Error Logs:</p>
                            <pre className="mt-1 whitespace-pre-wrap text-red-650 bg-red-50/20 p-2 rounded-lg border border-red-100 text-[11px] leading-relaxed font-mono">{compileResult.stderr}</pre>
                          </div>
                        )}
                        {!compileResult.stdout && !compileResult.stderr && (
                          <p className="text-stone-450 text-xs italic font-sans">Không thu được ký tự xuất bản (No stdout).</p>
                        )}
                      </div>
                    ) : (
                      <p className="text-stone-450 text-xs italic font-sans">Viết code và bấm "Chạy thử" để xem output.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

        </section>
      </main>

      <SubmissionResultModal
        isOpen={showResultModal}
        onClose={() => setShowResultModal(false)}
        submission={lastCompletedSubmission}
        studentCode={editorCode}
        isGroupContext={Boolean(fromGroup || groupId)}
        groupId={groupId || undefined}
        problem={problem || undefined}
        onHighlightLineInEditor={(lineNum) => setHighlightedLine(lineNum)}
        defaultGameTutorMode={toolConfigs.pedagogicalFeedback}
        onToggleGameTutorMode={(isTutor) => setIsGameTutorMode(isTutor)}
        onOpenScaffolding={toolConfigs.scaffoldingAgent && !fromGroup && !groupId && !isFromProblems ? () => setShowScaffoldingDrawer(true) : undefined}
        toolConfigs={toolConfigs}
      />

      <AiSubmittingModal
        isOpen={isSubmitting}
        badgeText="TRỢ LÝ ĐỒNG HÀNH THÔNG MINH"
        title="Đang nhận xét & Phân tích bài làm"
        isCompleted={isSubmissionReady}
        onComplete={() => {
          setIsSubmitting(false);
          setIsSubmissionReady(false);
          setShowResultModal(true);
          if (toolConfigs.aiChatbot && !fromGroup && !groupId && !isFromProblems) {
            setShowAgentChatbot(true);
          }
        }}
        onClose={() => {
          setIsSubmitting(false);
          setIsSubmissionReady(false);
        }}
        footerText="Vui lòng giữ nguyên màn hình trong giây lát để nhận kết quả phân tích sư phạm."
      />

      {toolConfigs.aiChatbot && !fromGroup && !groupId && !isFromProblems && (
        <ArenaChatbot
          exerciseContext={chatbotContext}
          autoOpen={showAgentChatbot}
          zIndex="z-[99999999]"
        />
      )}

      {toolConfigs.scaffoldingAgent && !fromGroup && !groupId && !isFromProblems && (
        <AdaptiveScaffoldingDrawer
          problemId={problemId || ''}
          isOpen={showScaffoldingDrawer}
          onClose={() => setShowScaffoldingDrawer(false)}
          currentCode={editorCode}
          language={editorLanguage}
          onInjectCodeSkeleton={(skeletonCode) => setEditorCode(skeletonCode)}
          onOpenFullChatbot={(prompt) => {
            if (toolConfigs.aiChatbot && !fromGroup && !groupId && !isFromProblems) {
              setShowAgentChatbot(true);
            }
          }}
          toolConfigs={toolConfigs}
        />
      )}

      {isGroupPractice && (groupId || searchParams.get('groupId')) && isTheoryNotebookActive && (
        <TheoryNotebookDrawer
          isOpen={isTheoryDrawerOpen}
          onClose={() => setIsTheoryDrawerOpen(false)}
          groupId={groupId || searchParams.get('groupId') || ''}
          problemId={problemId}
          problemTitle={problem?.title}
        />
      )}

    </div>
  );
};

export default PracticeWorkspace;
