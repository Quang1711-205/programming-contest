import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import { MonacoWrapper } from '../../components/shared/MonacoWrapper';
import { SubmissionResultModal } from '../../components/student/SubmissionResultModal';
import { AiSubmittingModal } from '../../components/student/AiSubmittingModal';
import { PracticeSubmittingModal } from '../../components/student/PracticeSubmittingModal';
import { ArenaChatbot, type ExerciseContext } from '../../components/student/subjects/ArenaChatbot';
import { AdaptiveScaffoldingDrawer } from '../../components/student/AdaptiveScaffoldingDrawer';
import { 
  Play, Send, History, Terminal, Loader2, ArrowLeft,
  Moon, Sun, X, BookOpen, AlertTriangle, User,
  Columns, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Clock, CheckCircle2,
  Code2, Sparkles, ShieldAlert
} from 'lucide-react';
import { subjectService } from '../../services/subjectService';
import { socketService } from '../../services/socket';
import { TheoryNotebookDrawer } from '../../components/student/theory/TheoryNotebookDrawer';
import { AgentWorkspaceDrawer } from '../../components/student/agent/AgentWorkspaceDrawer';
import { PROBLEMS_PRACTICE_CONFIG } from '../../config/problemsPracticeConfig';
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

export const SubjectPracticeWorkspace: React.FC = () => {
  const { problemId } = useParams<{ problemId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, role, student, logout } = useAuthStore();

  const fromGroup = searchParams.get('fromGroup') === 'true';
  const groupId = searchParams.get('groupId');
  const isGroupPractice = fromGroup || (Boolean(groupId) && window.location.search.includes('fromGroup=true'));
  const isFromProblems = searchParams.get('from') === 'problems' || (window.location.pathname.startsWith('/practice/') && !fromGroup && !groupId);
  const [allowProblemsCopyPaste, setAllowProblemsCopyPaste] = useState<boolean>(
    PROBLEMS_PRACTICE_CONFIG.allowCopyPaste,
  );

  useEffect(() => {
    if (!isFromProblems) return;
    let isMounted = true;
    api
      .get(`/ai-tools/status?keys=PRACTICE_ALLOW_COPY_PASTE&t=${Date.now()}`)
      .then((res) => {
        if (!isMounted) return;
        if (res.data?.success && res.data?.statuses && typeof res.data.statuses.PRACTICE_ALLOW_COPY_PASTE === 'boolean') {
          setAllowProblemsCopyPaste(res.data.statuses.PRACTICE_ALLOW_COPY_PASTE);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [isFromProblems]);

  const isPracticeCopyPasteBlocked =
    isGroupPractice || (isFromProblems && !allowProblemsCopyPaste);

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

  const [chatbotContext, setChatbotContext] = useState<ExerciseContext | null>(null);
  const [showAgentChatbot, setShowAgentChatbot] = useState(false);
  const [showScaffoldingDrawer, setShowScaffoldingDrawer] = useState(false);

  const [isTheoryNotebookActive, setIsTheoryNotebookActive] = useState<boolean>(false);
  const [isTheoryDrawerOpen, setIsTheoryDrawerOpen] = useState<boolean>(false);

  const [showGroupAgentDrawer, setShowGroupAgentDrawer] = useState<boolean>(false);
  const [isGroupAgentEnabled, setIsGroupAgentEnabled] = useState<boolean>(true);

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

    const targetGrpId = groupId || searchParams.get('groupId');
    if (targetGrpId) {
      api.get(`/student/groups/${targetGrpId}/agent/status?t=${Date.now()}`)
        .then((res) => {
          if (!isMounted) return;
          if (res.data?.success && res.data?.data) {
            setIsGroupAgentEnabled(res.data.data.enabled !== false);
          }
        })
        .catch(() => {});
    }

    return () => {
      isMounted = false;
    };
  }, [isGroupPractice, groupId, searchParams]);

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

  const [antiCheatWarning, setAntiCheatWarning] = useState<string | null>(null);
  const warningTimerRef = useRef<any>(null);

  const triggerAntiCheatWarning = useCallback((action: 'copy' | 'paste' | 'contextmenu') => {
    if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    const contextLabel = isGroupPractice ? 'trong bài tập nhóm' : 'trong chế độ luyện tập';
    const msg = action === 'contextmenu'
      ? `Tính năng click chuột phải bị khóa ${contextLabel} nhằm ngăn chặn gian lận.`
      : `Thao tác Sao chép & Dán (Copy/Paste) bị khóa ${contextLabel} nhằm ngăn chặn gian lận.`;
    setAntiCheatWarning(msg);
    warningTimerRef.current = setTimeout(() => {
      setAntiCheatWarning(null);
    }, 2500);
  }, [isGroupPractice]);

  useEffect(() => {
    if (!isPracticeCopyPasteBlocked) return;

    const handlePrevent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'contextmenu') {
        triggerAntiCheatWarning('contextmenu');
      } else if (e.type === 'copy' || e.type === 'cut') {
        triggerAntiCheatWarning('copy');
      } else if (e.type === 'paste') {
        triggerAntiCheatWarning('paste');
      }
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
        triggerAntiCheatWarning(k === 'v' || (e.shiftKey && k === 'insert') ? 'paste' : 'copy');
        return false;
      }
    };

    window.addEventListener('copy', handlePrevent, true);
    window.addEventListener('cut', handlePrevent, true);
    window.addEventListener('paste', handlePrevent, true);
    window.addEventListener('contextmenu', handlePrevent, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('dragstart', handlePrevent, true);
    window.addEventListener('drop', handlePrevent, true);

    return () => {
      window.removeEventListener('copy', handlePrevent, true);
      window.removeEventListener('cut', handlePrevent, true);
      window.removeEventListener('paste', handlePrevent, true);
      window.removeEventListener('contextmenu', handlePrevent, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('dragstart', handlePrevent, true);
      window.removeEventListener('drop', handlePrevent, true);
      if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    };
  }, [isPracticeCopyPasteBlocked, triggerAntiCheatWarning]);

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
        console.error('Failed to load subject practice problem:', err);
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
      console.error('Failed to fetch subject practice submissions:', err);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [problemId, isAuthenticated, role, student?.id]);

  const handleCodeChange = (newCode: string | undefined) => {
    setEditorCode(newCode || '');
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
    setIsSubmissionReady(false);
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
        groupId: groupId || searchParams.get('groupId') || undefined,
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
    let isCancelled = false;
    const poll = async () => {
      if (isCancelled) return;
      try {
        const res = await api.get(`/problems/${problemId}/submissions`);
        if (isCancelled) return;
        const submissionsList: PracticeSubmission[] = res.data;
        setSubmissions(submissionsList);

        const currentSub = submissionsList.find(s => s.id === pendingSubmissionId);
        if (currentSub && (currentSub.status === 'COMPLETED' || currentSub.status === 'FAILED')) {
          setPendingSubmissionId(null);
          setExpandedSubId(currentSub.id);
          setLastCompletedSubmission(currentSub);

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

          setIsSubmissionReady(true);
          setShowScaffoldingDrawer(false);
        } else {
          timer = setTimeout(poll, isFromProblems ? 650 : 1200);
        }
      } catch (err) {
        console.error(err);
        setPendingSubmissionId(null);
        setIsSubmitting(false);
        setIsSubmissionReady(false);
      }
    };

    const handleSocketSubmissionCompleted = (data: any) => {
      if (data?.submissionId === pendingSubmissionId && (data?.status === 'COMPLETED' || data?.status === 'FAILED')) {
        clearTimeout(timer);
        poll();
      }
    };

    socketService.on('submission_updated', handleSocketSubmissionCompleted);
    poll();

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      socketService.off('submission_updated', handleSocketSubmissionCompleted);
    };
  }, [pendingSubmissionId, problemId, isFromProblems]);

  if (loading || !problem) {
    if (isFromProblems) {
      return (
        <div className="student-theme min-h-screen flex flex-col items-center justify-center text-stone-800 font-sans p-4">
          <div className="p-7 bg-white/95 border border-stone-200/90 rounded-3xl shadow-2xl flex flex-col items-center text-center max-w-md w-full space-y-5 relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-28 h-28 bg-orange-400/15 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-28 h-28 bg-emerald-400/15 rounded-full blur-2xl pointer-events-none" />

            <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-tr from-stone-900 via-stone-800 to-stone-900 border border-stone-700 flex items-center justify-center shadow-lg">
              <Terminal className="w-7 h-7 text-orange-400 animate-pulse" />
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 bg-stone-100 border border-stone-200 rounded-full text-[10px] font-extrabold text-stone-700 uppercase tracking-wider">
                <Code2 className="w-3 h-3 text-orange-500" />
                <span>ARENA PRACTICE WORKSPACE</span>
              </div>
              <h3 className="font-black text-stone-900 text-base tracking-tight">
                Đang khởi tạo không gian luyện tập
              </h3>
              <p className="text-xs text-stone-500 leading-relaxed font-medium">
                Đang nạp đề bài, bộ Test Cases mẫu và trình biên dịch Sandbox...
              </p>
            </div>

            <div className="w-full space-y-2 pt-1">
              <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                <div className="w-2/3 h-full bg-gradient-to-r from-orange-500 via-amber-500 to-emerald-500 rounded-full animate-pulse" />
              </div>
              <div className="flex items-center justify-center gap-4 text-[10.5px] font-mono font-semibold text-stone-400">
                <span>• C/C++17</span>
                <span>• Python 3.10</span>
                <span>• Java 17</span>
                <span>• Node.js 18</span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="student-theme min-h-screen flex flex-col items-center justify-center text-stone-550 font-sans">
        <div className="p-8 bg-white/85 border border-stone-200/80 rounded-2xl shadow-xl flex flex-col items-center text-center max-w-sm space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
          <div className="space-y-1.5">
            <h3 className="font-bold text-stone-900 text-sm uppercase">Đang tải bài tập học phần</h3>
            <p className="text-xs text-stone-500 leading-relaxed">Hệ thống đang chuẩn bị môi trường thực hành Học phần, vui lòng đợi...</p>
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
    <div className="student-theme h-screen flex flex-col text-stone-850 font-sans overflow-hidden">
      {antiCheatWarning && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-4 py-2.5 bg-rose-600/95 backdrop-blur-md text-white font-sans text-xs font-bold rounded-2xl shadow-2xl border border-rose-400/50 animate-bounce pointer-events-none select-none">
          <ShieldAlert className="w-4 h-4 shrink-0 text-white" />
          <span>{antiCheatWarning}</span>
        </div>
      )}

      <header className="h-14 border-b border-stone-200/60 bg-white/60 backdrop-blur-md flex items-center justify-between px-4 select-none z-20 flex-shrink-0 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={handleBack}
            className="p-1.5 hover:bg-stone-100 rounded-xl text-stone-600 hover:text-stone-900 transition-colors flex items-center gap-1 border border-stone-200/60"
            title="Quay lại"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-xs font-bold font-sans">Quay về</span>
          </button>
          
          <div className="h-4 w-[1px] bg-stone-200" />

          <span className="font-bold text-sm tracking-wider text-stone-900 font-sans flex items-center gap-1.5">
            ARENA<span className="text-orange-500 font-light">PRACTICE</span>
          </span>

          {problem.category && !/programming[_\s-]?cpp/i.test(problem.category) && (
            <span className="text-[11px] px-2.5 py-0.5 bg-orange-50 text-orange-700 border border-orange-200/80 rounded-full font-mono font-bold uppercase">
              {problem.category}
            </span>
          )}

          {isSolved && (
            <span className="text-[11px] px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 rounded-full font-sans font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ĐÃ HOÀN THÀNH (ACCEPTED)
            </span>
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
          <div className="flex items-center gap-2 px-3 py-1 bg-stone-100 border border-stone-200 rounded-xl text-xs font-mono font-bold text-stone-700">
            <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
            <span>{formatTime(elapsedSeconds)}</span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-stone-600 font-mono font-semibold">
            <span className="truncate max-w-[150px]">{student?.name || 'Học viên'}</span>
            <span className="text-stone-400">ID: {student?.sbd || 'SV'}</span>
          </div>

          <div className="w-8 h-8 rounded-full bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600 font-bold text-xs shadow-xs">
            <User className="w-4 h-4" />
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 p-4 grid md:grid-cols-12 gap-4">
        <section className={`${
          isDescriptionCollapsed ? 'md:col-span-1' : 'md:col-span-4'
        } h-full min-h-0 transition-all duration-300`}>
          <div className="h-full bg-white rounded-xl border border-stone-200/80 shadow-md flex flex-col overflow-hidden">
            <div className="h-10 px-3 border-b border-stone-200 bg-stone-50/50 flex items-center justify-between shrink-0 select-none">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-orange-500" />
                {!isDescriptionCollapsed && (
                  <span className="font-bold text-xs text-stone-900 tracking-wide uppercase">
                    Đề bài chi tiết
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {isGroupPractice && isTheoryNotebookActive && (groupId || searchParams.get('groupId')) && !isDescriptionCollapsed && (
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
                  onClick={() => setIsDescriptionCollapsed(!isDescriptionCollapsed)}
                  className="p-1 hover:bg-stone-200/50 rounded-lg text-stone-500 transition-colors border-none cursor-pointer"
                  title={isDescriptionCollapsed ? 'Mở rộng đề bài' : 'Thu nhỏ đề bài'}
                >
                  {isDescriptionCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!isDescriptionCollapsed && (
              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-left">
                <div className="space-y-1.5 border-b border-stone-200/80 pb-4">
                  <h1 className="text-lg font-black text-stone-900 tracking-tight leading-snug">
                    {problem.title}
                  </h1>
                  <div className="flex items-center gap-3 text-[10.5px] font-mono text-stone-500 font-semibold uppercase">
                    <span>Giới hạn thời gian: {problem.timeLimitMs || 1000}ms</span>
                    <span>•</span>
                    <span>Giới hạn bộ nhớ: {problem.memoryLimitMb || 256}MB</span>
                  </div>
                </div>

                {unmetPrereqs.length > 0 && showPrereqWarning && (
                  <div className="p-3 bg-amber-50 border border-amber-250 rounded-xl space-y-1.5 text-xs text-amber-900 relative">
                    <button
                      onClick={() => setShowPrereqWarning(false)}
                      className="absolute top-2 right-2 p-1 text-amber-700 hover:bg-amber-100 rounded-md border-none cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-1.5 font-bold text-amber-800">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Lưu ý kiến thức tiên quyết!</span>
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      Để làm tốt bài tập về <strong>{matchedTopicName || 'chủ đề này'}</strong>, bạn nên ôn luyện các kiến thức:
                    </p>
                    <ul className="list-disc pl-4 text-[11px] space-y-0.5 font-medium">
                      {unmetPrereqs.map((pre, idx) => (
                        <li key={idx}>
                          {pre.name}: độ thành thạo hiện tại ({pre.currentMastery}%) thấp hơn yêu cầu ({pre.requiredMastery}%).
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="text-xs text-stone-800 leading-relaxed font-sans font-medium space-y-3">
                  {renderCleanFormattedDescription(problem.description)}
                </div>

                {sampleTestCases.length > 0 && (
                  <div className="space-y-3 border-t border-stone-200/80 pt-4">
                    <h3 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider font-sans">
                      Ví dụ mẫu (Sample Cases)
                    </h3>
                    <div className="space-y-3 font-mono text-xs">
                      {sampleTestCases.map((tc, idx) => (
                        <div key={tc.id || idx} className="space-y-1.5">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-[10px] text-stone-500 uppercase font-bold tracking-wider font-sans block mb-1">
                                Input Mẫu #{idx + 1}
                              </span>
                              <pre className="p-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-800 overflow-x-auto whitespace-pre leading-relaxed">
                                {tc.input || '(Không có input)'}
                              </pre>
                            </div>
                            <div>
                              <span className="text-[10px] text-stone-500 uppercase font-bold tracking-wider font-sans block mb-1">
                                Output Mẫu #{idx + 1}
                              </span>
                              <pre className="p-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-800 overflow-x-auto whitespace-pre leading-relaxed">
                                {tc.expectedOutput || '(Không có output)'}
                              </pre>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <section className={`h-full min-h-0 flex flex-col gap-4 ${
          isDescriptionCollapsed ? 'md:col-span-11' : 'md:col-span-8'
        }`}>
          <div className={`${
            workspaceLayout === 'expand-console' ? 'h-10 flex-shrink-0' : 'flex-1 min-h-0'
          } bg-white rounded-xl overflow-hidden flex flex-col transition-all duration-300 ${
            showResultModal && isGameTutorMode 
              ? 'relative z-[160] border border-stone-200 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]' 
              : 'border border-stone-200 shadow-md'
          }`}>
            <div className="h-10 border-b border-stone-200 bg-stone-50/50 flex items-center justify-between px-3 text-xs select-none text-stone-600 flex-shrink-0">
              <div className="flex items-center gap-2 font-semibold">
                <Code2 className="w-4 h-4 text-orange-500" />
                <span>Trình soạn thảo mã nguồn</span>
              </div>
              
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 bg-stone-100 border border-stone-200 rounded-lg p-0.5 select-none">
                  <button
                    onClick={() => setWorkspaceLayout('split')}
                    className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                      workspaceLayout === 'split' 
                        ? 'bg-white text-orange-600 shadow-xs' 
                        : 'text-stone-400 hover:text-stone-750 bg-transparent'
                    }`}
                    title="Giao diện chia đôi"
                  >
                    <Columns className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setWorkspaceLayout('expand-editor')}
                    className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                      workspaceLayout === 'expand-editor' 
                        ? 'bg-white text-orange-600 shadow-xs' 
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
                        ? 'bg-white text-orange-600 shadow-xs' 
                        : 'text-stone-400 hover:text-stone-750 bg-transparent'
                    }`}
                    title="Phóng to Console"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  onClick={() => setEditorTheme(editorTheme === 'vs' ? 'vs-dark' : 'vs')}
                  className="p-1 hover:bg-stone-200/50 rounded-md text-stone-600 transition-all border-none cursor-pointer"
                  title={editorTheme === 'vs' ? 'Tối (Dark)' : 'Sáng (Light)'}
                >
                  {editorTheme === 'vs' ? <Moon className="w-4 h-4 text-stone-600" /> : <Sun className="w-4 h-4 text-amber-500" />}
                </button>

                <select
                  value={editorLanguage}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="student-select px-2.5 py-1 rounded-md outline-none font-mono text-[11px] cursor-pointer"
                >
                  <option value="cpp">C++ (G++ 17)</option>
                  <option value="python">Python (3.10)</option>
                  <option value="javascript">JavaScript (NodeJS 18)</option>
                  <option value="java">Java (OpenJDK 17)</option>
                  <option value="c">C (GCC 9)</option>
                </select>
              </div>
            </div>

            <div className={`flex-1 min-h-0 ${workspaceLayout === 'expand-console' ? 'hidden' : ''}`}>
              <MonacoWrapper
                key={`monaco-${isPracticeCopyPasteBlocked ? 'locked' : 'unlocked'}`}
                value={editorCode}
                onChange={handleCodeChange}
                language={editorLanguage}
                theme={editorTheme}
                readOnly={false}
                disableCopyPaste={isPracticeCopyPasteBlocked}
                highlightLine={highlightedLine}
              />
            </div>
          </div>

          <div className={`${
            workspaceLayout === 'expand-editor' 
              ? 'h-11 flex-shrink-0 overflow-hidden' 
              : workspaceLayout === 'expand-console' 
                ? 'flex-grow flex-1 min-h-0' 
                : 'h-[230px] flex-shrink-0'
          } bg-white rounded-xl border border-stone-200/80 shadow-md flex flex-col overflow-hidden`}>
            <div className="h-10 px-3 bg-stone-50/60 border-b border-stone-200 flex items-center justify-between shrink-0 select-none">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveConsoleTab('console')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border-none cursor-pointer ${
                    activeConsoleTab === 'console'
                      ? 'bg-orange-500 text-white font-extrabold shadow-xs'
                      : 'text-stone-600 hover:text-stone-900 bg-transparent'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5 text-amber-300" />
                  <span>CHẠY THỬ (CONSOLE)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveConsoleTab('submissions')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border-none cursor-pointer ${
                    activeConsoleTab === 'submissions'
                      ? 'bg-orange-500 text-white font-extrabold shadow-xs'
                      : 'text-stone-600 hover:text-stone-900 bg-transparent'
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-blue-100" />
                  <span>LỊCH SỬ NỘP BÀI ({submissions.length})</span>
                </button>

                {isGroupPractice && isGroupAgentEnabled && (groupId || searchParams.get('groupId')) && (
                  <button
                    type="button"
                    onClick={() => setShowGroupAgentDrawer((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border-none cursor-pointer ${
                      showGroupAgentDrawer
                        ? 'bg-orange-500 text-white font-extrabold shadow-xs'
                        : 'text-stone-600 hover:text-stone-900 bg-transparent hover:bg-stone-200/50'
                    }`}
                    title="Mở bảng phân tích bài tập và hướng dẫn chi tiết"
                  >
                    <span>PHÂN TÍCH BÀI TẬP</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {isGroupPractice && isTheoryNotebookActive && (groupId || searchParams.get('groupId')) && (
                  <button
                    type="button"
                    onClick={() => setIsTheoryDrawerOpen(true)}
                    className="px-3.5 py-1.5 bg-gradient-to-r from-orange-500/10 to-amber-500/10 hover:from-orange-500/20 hover:to-amber-500/20 text-orange-700 font-extrabold text-xs rounded-xl border border-orange-300 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 shadow-sm"
                    title="Mở Sổ tay lý thuyết & câu hỏi củng cố cá nhân"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-orange-600" />
                    <span>Sổ tay lý thuyết</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRunTest}
                  disabled={isCompiling || isSubmitting}
                  className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-extrabold text-xs rounded-xl transition-all border border-stone-200 flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isCompiling ? <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" /> : <Play className="w-3.5 h-3.5 fill-stone-700" />}
                  <span>Chạy thử</span>
                </button>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isCompiling || isSubmitting}
                  className="px-4 py-1.5 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs rounded-xl shadow-md shadow-orange-500/20 transition-all flex items-center gap-1.5 cursor-pointer border-none active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin text-white" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Nộp bài chấm điểm</span>
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-3 overflow-y-auto text-left">
              {activeConsoleTab === 'console' ? (
                <div className="h-full flex flex-col md:flex-row gap-3 text-xs">
                  <div className="w-full md:w-1/2 flex flex-col min-h-0">
                    <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1 block">
                      CUSTOM INPUT
                    </span>
                    <textarea
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="Nhập testcase input chạy thử tại đây..."
                      className="w-full flex-1 p-2.5 bg-stone-50/50 border border-stone-200 rounded-xl font-mono text-xs text-stone-800 outline-none focus:border-orange-500 resize-none leading-relaxed"
                    />
                  </div>

                  <div className="w-full md:w-1/2 flex flex-col min-h-0">
                    <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1 block">
                      OUTPUT KẾT QUẢ
                    </span>
                    <div className="w-full flex-1 p-2.5 bg-stone-50/50 border border-stone-200 rounded-xl font-mono text-xs text-stone-800 overflow-y-auto">
                      {isCompiling ? (
                        <div className="flex items-center gap-2 text-orange-600 font-bold py-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang thực thi mã nguồn...</span>
                        </div>
                      ) : compileResult ? (
                        <div>
                          {compileResult.stdout && (
                            <pre className="whitespace-pre-wrap text-emerald-700 leading-relaxed font-bold font-mono">{compileResult.stdout}</pre>
                          )}
                          {compileResult.stderr && (
                            <div className="mt-1">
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
              ) : (
                <div className="space-y-2">
                  {submissions.length === 0 ? (
                    <p className="text-stone-450 text-xs italic py-4 text-center">Chưa có bài nộp nào cho bài tập này.</p>
                  ) : (
                    submissions.map((sub, idx) => (
                      <div
                        key={sub.id || idx}
                        className="p-3 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between text-xs font-mono"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-stone-700">#{submissions.length - idx}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            sub.result?.success || sub.result?.score === 100 || ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result?.verdict || '')
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-rose-100 text-rose-800 border-rose-300'
                          }`}>
                            {sub.result?.verdict || sub.status}
                          </span>
                          <span className="text-stone-500 font-sans text-[11px]">
                            {new Date(sub.createdAt).toLocaleTimeString()}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 font-bold">
                          <span className="text-orange-600">{sub.result?.score ?? 0} điểm</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (sub.code) {
                                setEditorCode(sub.code);
                              }
                              if (sub.language) {
                                setEditorLanguage(sub.language);
                              }
                              setLastCompletedSubmission(sub);
                              setIsGameTutorMode(true);
                              setShowResultModal(true);
                            }}
                            className="px-3 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-[10.5px] font-extrabold transition-all border-none cursor-pointer shadow-xs active:scale-95"
                          >
                            Xem kết quả
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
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
        onOpenGroupAgent={isGroupAgentEnabled ? () => setShowGroupAgentDrawer(true) : undefined}
        toolConfigs={toolConfigs}
      />

      {isFromProblems ? (
        <PracticeSubmittingModal
          isOpen={isSubmitting}
          isCompleted={isSubmissionReady}
          onComplete={() => {
            setIsSubmitting(false);
            setIsSubmissionReady(false);
            setShowResultModal(true);
          }}
          onClose={() => {
            setIsSubmitting(false);
            setIsSubmissionReady(false);
          }}
        />
      ) : (
        <AiSubmittingModal
          isOpen={isSubmitting}
          isAgentDisabled={isGroupPractice && !isGroupAgentEnabled}
          badgeText={isGroupPractice && !isGroupAgentEnabled ? 'HỆ THỐNG CHẤM BÀI TỰ ĐỘNG' : 'TRỢ LÝ ĐỒNG HÀNH THÔNG MINH'}
          title={isGroupPractice && !isGroupAgentEnabled ? 'Đang biên dịch & Kiểm thử bài làm' : 'Đang nhận xét & Phân tích bài làm'}
          isCompleted={isSubmissionReady}
          onComplete={() => {
            setIsSubmitting(false);
            setIsSubmissionReady(false);
            setShowResultModal(true);
            if (toolConfigs.aiChatbot && !fromGroup && !groupId && !isFromProblems) {
              setShowAgentChatbot(true);
            }
          }}
          onViewAgentDrawer={() => {
            setIsSubmitting(false);
            setIsSubmissionReady(false);
            setShowResultModal(true);
            setShowGroupAgentDrawer(true);
          }}
          onClose={() => {
            setIsSubmitting(false);
            setIsSubmissionReady(false);
          }}
        />
      )}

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

      {isGroupPractice && (groupId || searchParams.get('groupId')) && (
        <AgentWorkspaceDrawer
          isOpen={showGroupAgentDrawer}
          onClose={() => setShowGroupAgentDrawer(false)}
          groupId={groupId || searchParams.get('groupId') || undefined}
          problemId={problemId || ''}
          problemTitle={problem?.title}
          skillTag={(problem as any)?.subtopic || problem?.category}
          submissionCount={submissions.length}
          latestVerdict={submissions[0]?.result?.verdict}
        />
      )}

    </div>
  );
};

export default SubjectPracticeWorkspace;
