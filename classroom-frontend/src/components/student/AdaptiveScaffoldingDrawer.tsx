import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Bot,
  Award,
  TrendingUp,
  AlertCircle,
  AlertTriangle,
  X,
  Check,
  Copy,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Code2,
  FileCode,
  BookOpen,
  Send,
  Zap,
  ArrowRight,
  Loader2,
  HelpCircle,
  ShieldCheck,
  RotateCcw,
  ListOrdered,
  Maximize2,
  CheckCircle2,
  Bug,
  History,
  XCircle,
  Eye,
  Sidebar,
  LayoutGrid,
  Activity,
  Database,
  BrainCircuit,
  Target,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  GraduationCap,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import AgentSessionsHistoryModal from './AgentSessionsHistoryModal';
import type { AgentSessionRecord } from './AgentSessionsHistoryModal';

export interface RemedialExerciseItem {
  id: string;
  title: string;
  description: string;
  skillTag: string;
  difficulty: string;
  source?: 'REMEDIAL_BANK' | 'AI_INSERTED' | 'CONTEST_PROBLEM';
  isCompleted?: boolean;
  link?: string;
}

export interface MeasuredTelemetry {
  skillTag: string;
  lastScore: number;
  lastVerdict: string;
  errorExcerpt: string;
  consecutiveFailures: number;
  totalAttempts: number;
  dktMasteryPercent: number;
  dktLastAssessedAt: string | null;
  lgbDropoutRiskPercent: number;
  lgbUpdatedAt: string | null;
  lastSubmissionAt: string | null;
  hasHistoricalData: boolean;
}

export interface AiInferences {
  level: 1 | 2 | 3 | 4;
  levelLabel: string;
  levelName: string;
  signalProfile: string;
  confidence: number;
  confidencePercent: number;
  rootCauseDiagnosis: string;
  pedagogicalGoal: string;
  trend: string;
}

export interface SelectedAction {
  actionName: string;
  actionType: string;
  actionTitle: string;
  rationale: string;
  learningGoal: string;
  rootCauseDiagnosis?: string;
  errorPattern?: string;
  confidence?: number;
  currentHintLevel?: string;
  contentPayload: {
    optimizationChallenge?: string;
    hints?: string[];
    socraticQuestions?: string[];
    pseudocode?: string;
    codeSkeleton?: string;
    subProblemDecomposition?: Array<{ step: number; title: string; instruction: string }>;
    theoryRemedial?: string;
    candidateRemedial?: {
      id: string;
      title: string;
      skillTag: string;
      description?: string;
      difficulty?: string;
      points?: number;
      source?: string;
    };
  };
}

export interface AdaptationCycle {
  status: 'ACTIVE' | 'ADAPTING' | 'RESOLVED_IMPROVED' | 'INEFFECTIVE';
  activeDecisionId: string | null;
  cycleCount: number;
  reassessedAt: string | null;
  lastOutcome?: any;
}

export interface StudentScaffoldingData {
  problemId: string;
  studentId: string;
  problemTitle: string;
  skillTag: string;
  level: 1 | 2 | 3 | 4;
  levelLabel: string;
  levelName: string;
  masteryScore: number;
  masteryPercent: number;
  consecutiveFailures: number;
  dropoutRisk: number;
  dropoutRiskPercent: number;
  signalProfile: string;
  pedagogicalGoal: string;

  evidence?: {
    measuredData: MeasuredTelemetry;
    aiInferences: AiInferences;
  };
  selectedAction?: SelectedAction;
  adaptationCycle?: AdaptationCycle;

  recurringErrorSynthesis?: {
    hasRecurringErrors: boolean;
    totalAttempts: number;
    dominantVerdict: string | null;
    patternName: string;
    symptom: string;
    rootCause: string;
    badExample: string;
    goodExample: string;
    explanation: string;
    recentVerdicts: Array<{ verdict: string; score: number; createdAt: string }>;
  };
  scaffolding: {
    tier: 'M1_DIRECTIONAL' | 'M2_ALGORITHMIC' | 'M3_CODE_SKELETON' | 'M4_STEP_BY_STEP';
    tierName: string;
    headline: string;
    summary: string;
    hints?: string[];
    optimizationChallenge?: string;
    pseudocode?: string;
    codeSkeleton?: string;
    subProblemDecomposition?: Array<{
      step: number;
      title: string;
      instruction: string;
    }>;
    theoryRemedial?: string;
  };
  teacherAlert?: {
    id: string;
    status: string;
    priority: string;
    message: string;
  } | null;
  latestDecisionId?: string | null;
  llmMetadata?: {
    sessionId?: string;
    model: string;
    latencyMs: number;
    createdAt: string;
    submissionsAnalyzed: number;
  };
  sessionHistory?: AgentSessionRecord[];
  totalSessions?: number;
}

interface AdaptiveScaffoldingDrawerProps {
  problemId: string;
  isOpen: boolean;
  onClose: () => void;
  currentCode?: string;
  language?: string;
  onInjectCodeSkeleton?: (skeletonCode: string) => void;
  onOpenFullChatbot?: (prompt?: string) => void;
  toolConfigs?: {
    scaffoldingAgent?: boolean;
    submissionFeedback?: boolean;
    remedialProblems?: boolean;
    diagnosticDossier?: boolean;
    aiChatbot?: boolean;
  };
}

export const AdaptiveScaffoldingDrawer: React.FC<AdaptiveScaffoldingDrawerProps> = ({
  problemId,
  isOpen,
  onClose,
  currentCode,
  language = 'cpp',
  onInjectCodeSkeleton,
  onOpenFullChatbot,
  toolConfigs,
}) => {
  const [data, setData] = useState<StudentScaffoldingData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const [layoutMode, setLayoutMode] = useState<'center' | 'drawer'>('center');

  const [analyzingCode, setAnalyzingCode] = useState<boolean>(false);
  const [deepAnalysis, setDeepAnalysis] = useState<string | null>(null);

  const [executingAction, setExecutingAction] = useState<string | null>(null);
  const [deliveredHint, setDeliveredHint] = useState<{
    hintLevel: string;
    hintLevelName: string;
    hintContent: string;
    deliveredAt: string;
  } | null>(null);
  const [assignedRemedial, setAssignedRemedial] = useState<{
    id: string;
    title: string;
    skillTag: string;
    description?: string;
    link: string;
    message: string;
  } | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [feedbackInput, setFeedbackInput] = useState<string>('');
  const [showFeedbackDialog, setShowFeedbackDialog] = useState<boolean>(false);
  const [alertSuccess, setAlertSuccess] = useState<string | null>(null);

  const [remedialExercises, setRemedialExercises] = useState<RemedialExerciseItem[]>([]);
  const [loadingRemedials, setLoadingRemedials] = useState<boolean>(false);
  const [showRemedialDropdown, setShowRemedialDropdown] = useState<boolean>(false);

  const [generatingNextAction, setGeneratingNextAction] = useState<boolean>(false);
  const [openSessionsModal, setOpenSessionsModal] = useState<boolean>(false);
  const [showQuickDetails, setShowQuickDetails] = useState<boolean>(false);
  const navigate = useNavigate();

  const fetchScaffolding = async () => {
    if (!problemId) return;
    setLoading(true);
    try {
      const res = await api.get(`/ai-agent/student/scaffolding/${problemId}`);
      setData(res.data);
    } catch (err) {
      console.error('Failed to fetch scaffolding:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchRemedialExercises = async () => {
    if (!problemId) return;
    setLoadingRemedials(true);
    try {
      const res = await api.get(`/ai-agent/student/remedial-exercises/${problemId}`);
      if (res.data?.exercises) {
        setRemedialExercises(res.data.exercises);
      }
    } catch (err) {
      console.error('Failed to fetch remedial exercises:', err);
    } finally {
      setLoadingRemedials(false);
    }
  };

  useEffect(() => {
    if (isOpen && problemId) {
      fetchScaffolding();
      fetchRemedialExercises();
      setDeepAnalysis(null);
      setDeliveredHint(null);
      setAssignedRemedial(null);
      setFeedbackSuccess(null);
      setAlertSuccess(null);
      setShowRemedialDropdown(false);
    }
  }, [isOpen, problemId]);

  const handleRegenerateNextAction = async () => {
    if (!problemId || generatingNextAction) return;
    setGeneratingNextAction(true);
    try {
      const res = await api.post(`/ai-agent/student/generate-next-action/${problemId}`, {
        code: currentCode || '',
        language,
      });
      if (res.data?.success && res.data.session) {
        const newSession = res.data.session;
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            selectedAction: newSession.selectedAction,
            llmMetadata: {
              sessionId: newSession.id,
              model: newSession.llmModel,
              latencyMs: newSession.latencyMs,
              createdAt: newSession.createdAt,
              submissionsAnalyzed: newSession.submissionsAnalyzed,
            },
            sessionHistory: res.data.sessionHistory || prev.sessionHistory,
            totalSessions: res.data.totalSessions || (prev.totalSessions ? prev.totalSessions + 1 : 1),
            latestDecisionId: newSession.decisionId || prev.latestDecisionId,
          };
        });
      } else {
        await fetchScaffolding();
      }
    } catch (err: any) {
      console.error('Failed to regenerate next action:', err);
      alert(err.response?.data?.message || 'Không thể tạo lại hành động bằng LLM lúc này.');
    } finally {
      setGeneratingNextAction(false);
    }
  };

  const handleApplyHistoricSession = (session: AgentSessionRecord) => {
    if (!session) return;
    const action = session.selectedAction || session.outcomeJson?.selectedAction;
    if (!action) return;
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        selectedAction: action,
        llmMetadata: {
          sessionId: session.id,
          model: session.llmModel,
          latencyMs: session.latencyMs,
          createdAt: session.createdAt,
          submissionsAnalyzed: session.submissionsAnalyzed,
        },
        latestDecisionId: session.id,
      };
    });
  };

  const handleDeliverNextHint = async () => {
    if (!problemId || executingAction) return;
    setExecutingAction('HINT');
    try {
      const res = await api.post('/ai-agent/student/execute-action', {
        problemId,
        actionType: 'DELIVER_NEXT_HINT',
        currentHintLevel: data?.selectedAction?.currentHintLevel,
        studentCode: currentCode || '',
      });
      if (res.data?.success) {
        setDeliveredHint({
          hintLevel: res.data.hintLevel,
          hintLevelName: res.data.hintLevelName,
          hintContent: res.data.hintContent,
          deliveredAt: res.data.deliveredAt,
        });
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể nhận gợi ý tiếp theo lúc này.');
    } finally {
      setExecutingAction(null);
    }
  };

  const handleRequestRemedial = async () => {
    if (!problemId || executingAction) return;
    setExecutingAction('REMEDIAL');
    try {
      const res = await api.post('/ai-agent/student/execute-action', {
        problemId,
        actionType: 'REQUEST_REMEDIAL',
      });
      if (res.data?.isExhausted) {
        alert(res.data.message || 'Toàn bộ bài tập bổ trợ trong kho cho kỹ năng này đã được giao đầy đủ.');
        return;
      }
      if (res.data?.success && res.data.remedialProblem) {
        setAssignedRemedial({
          id: res.data.remedialProblem.id,
          title: res.data.remedialProblem.title,
          skillTag: res.data.remedialProblem.skillTag,
          description: res.data.remedialProblem.description,
          link: res.data.remedialProblem.link || `/subject-practice/${res.data.remedialProblem.id}`,
          message: res.data.message,
        });
        setShowRemedialDropdown(true);
        fetchRemedialExercises();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể kích hoạt bài tập bổ trợ lúc này.');
    } finally {
      setExecutingAction(null);
    }
  };

  const handleSubmitFeedback = async () => {
    if (!problemId || executingAction) return;
    setExecutingAction('FEEDBACK');
    try {
      const res = await api.post('/ai-agent/student/execute-action', {
        problemId,
        actionType: 'SUBMIT_FEEDBACK',
        feedbackText: feedbackInput || 'Tôi chưa hiểu cách giải, yêu cầu đổi phương pháp hỗ trợ.',
      });
      if (res.data?.success) {
        setFeedbackSuccess(res.data.adaptedPlan?.guidance || res.data.message);
        setShowFeedbackDialog(false);
        fetchScaffolding();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể gửi phản hồi lúc này.');
    } finally {
      setExecutingAction(null);
    }
  };

  const handleAlertInstructor = async () => {
    if (!problemId || executingAction) return;
    setExecutingAction('ALERT');
    try {
      const res = await api.post('/ai-agent/student/execute-action', {
        problemId,
        actionType: 'ALERT_INSTRUCTOR',
      });
      if (res.data?.success) {
        setAlertSuccess(res.data.message);
        fetchScaffolding();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể gửi cảnh báo lúc này.');
    } finally {
      setExecutingAction(null);
    }
  };

  const handleRequestDeepAnalysis = async () => {
    if (!problemId || analyzingCode) return;
    setAnalyzingCode(true);
    try {
      const res = await api.post('/ai-agent/student/request-scaffolding', {
        problemId,
        code: currentCode || '',
        language,
      });
      if (res.data?.agentAnalysis) {
        setDeepAnalysis(res.data.agentAnalysis);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể yêu cầu Agent phân tích code lúc này.');
    } finally {
      setAnalyzingCode(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const formatTimestamp = (isoString?: string | null) => {
    if (!isoString) return 'Chưa ghi nhận';
    try {
      const d = new Date(isoString);
      return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} - ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;
    } catch {
      return isoString;
    }
  };

  if (!isOpen) return null;

  const level = data?.level || 3;

  const levelTheme = {
    1: {
      badgeBg: 'bg-emerald-500 text-white',
      badgeBorder: 'border-emerald-300',
      cardBg: 'bg-emerald-50/70 border-emerald-200',
      accent: 'text-emerald-700',
      icon: <Award className="w-5 h-5 text-emerald-600" />,
      tag: 'Mức 1: Giỏi / Tốt (Tối ưu hóa)',
    },
    2: {
      badgeBg: 'bg-blue-500 text-white',
      badgeBorder: 'border-blue-300',
      cardBg: 'bg-blue-50/70 border-blue-200',
      accent: 'text-blue-700',
      icon: <TrendingUp className="w-5 h-5 text-blue-600" />,
      tag: 'Mức 2: Khá (Chiến lược giải)',
    },
    3: {
      badgeBg: 'bg-amber-500 text-white',
      badgeBorder: 'border-amber-300',
      cardBg: 'bg-amber-50/70 border-amber-200',
      accent: 'text-amber-800',
      icon: <AlertCircle className="w-5 h-5 text-amber-600" />,
      tag: 'Mức 3: Trung bình (Khung code giàn giáo)',
    },
    4: {
      badgeBg: 'bg-rose-500 text-white',
      badgeBorder: 'border-rose-300',
      cardBg: 'bg-rose-50/70 border-rose-200',
      accent: 'text-rose-700',
      icon: <AlertTriangle className="w-5 h-5 text-rose-600" />,
      tag: 'Mức 4: Yếu / Kém (Chia nhỏ bài toán)',
    },
  }[level];

  const telemetry = data?.evidence?.measuredData || {
    skillTag: data?.skillTag || 'Basic Code',
    lastScore: 0,
    lastVerdict: 'FAIL',
    errorExcerpt: 'Chưa có thông tin lỗi chi tiết',
    consecutiveFailures: data?.consecutiveFailures || 0,
    totalAttempts: data?.recurringErrorSynthesis?.totalAttempts || data?.consecutiveFailures || 0,
    dktMasteryPercent: data?.masteryPercent || 50,
    dktLastAssessedAt: null,
    lgbDropoutRiskPercent: data?.dropoutRiskPercent || 25,
    lgbUpdatedAt: null,
    lastSubmissionAt: null,
    hasHistoricalData: true,
  };

  const inferences = data?.evidence?.aiInferences || {
    level,
    levelLabel: data?.levelLabel || 'WEAK',
    levelName: data?.levelName || 'Mức 4: Yếu / Kém',
    signalProfile: data?.signalProfile || 'REPEATED_FAILURES',
    confidence: 0.92,
    confidencePercent: 92,
    rootCauseDiagnosis: data?.recurringErrorSynthesis?.rootCause || 'Người học gặp khó khăn lặp lại trên cú pháp và cấu trúc bài.',
    pedagogicalGoal: data?.pedagogicalGoal || 'Phục hồi kiến thức nền tảng và chia nhỏ bài toán con.',
    trend: 'STABLE',
  };

  const selectedAction = data?.selectedAction;
  const adaptation = data?.adaptationCycle;

  const getCleanErrorExcerpt = (raw?: string | null) => {
    if (!raw) return 'Không có log chi tiết từ trình chấm';
    let clean = raw;
    if (clean.includes('=== AI_FEEDBACK ===')) {
      clean = clean.split('=== AI_FEEDBACK ===')[0].trim();
    } else if (clean.includes('--- AI_FEEDBACK ---')) {
      clean = clean.split('--- AI_FEEDBACK ---')[0].trim();
    } else if (clean.includes('AI_FEEDBACK')) {
      clean = clean.split(/[-=]+\s*AI_FEEDBACK\s*[-=]+/i)[0].trim();
    }
    if (clean.startsWith('{') && clean.includes('"overview"')) {
      clean = '';
    }
    return clean || 'Trình chấm không ghi nhận lỗi biên dịch (Wrong Answer hoặc lỗi thời gian chạy).';
  };

  const getSignalProfileBadge = (profile: string) => {
    switch (profile) {
      case 'REPEATED_FAILURES':
        return {
          label: 'Lỗi lặp lại (Repeated Failures)',
          badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
          dotClass: 'bg-amber-500',
        };
      case 'RAPID_GUESSING':
        return {
          label: 'Thử đoán nhanh (Rapid Guessing)',
          badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
          dotClass: 'bg-rose-500',
        };
      case 'PROLONGED_STRUGGLE':
        return {
          label: 'Bế tắc kéo dài (Prolonged Struggle)',
          badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
          dotClass: 'bg-orange-500',
        };
      case 'DISENGAGED':
        return {
          label: 'Mất tập trung (Disengaged)',
          badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
          dotClass: 'bg-purple-500',
        };
      case 'NORMAL':
      default:
        return {
          label: 'Bình thường (Normal Learning)',
          badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          dotClass: 'bg-emerald-500',
        };
    }
  };

  const renderFormattedJudgeResult = () => {
    const raw = getCleanErrorExcerpt(telemetry.errorExcerpt);
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);

    const testCaseLines = lines.filter((l) => /^(?:❯|\*|-)?\s*Test\s+case/i.test(l));
    const isTestCases = testCaseLines.length > 0;

    const isCompilerError =
      telemetry.lastVerdict.includes('COMPILATION') ||
      telemetry.lastVerdict.includes('COMPILE') ||
      raw.includes('undefined reference') ||
      raw.includes('error: ld returned') ||
      raw.includes('fatal error') ||
      raw.includes('syntax error');

    if (isTestCases) {
      const parsedCases = testCaseLines.map((line) => {
        const numMatch = line.match(/Test\s+case\s*#?(\d+)/i);
        const testNum = numMatch ? numMatch[1] : '1';

        const isPass = /AC|đúng|accepted/i.test(line) && !/không đúng|sai|failed/i.test(line);
        const resourceMatch = line.match(/\[(.*?)\]/);
        const resource = resourceMatch ? resourceMatch[1] : '';

        let statusLabel = isPass ? 'AC (Đúng)' : 'WA (Sai)';
        if (/TLE|thời gian/i.test(line)) statusLabel = 'TLE (Quá giờ)';
        if (/RTE|runtime|thực thi/i.test(line)) statusLabel = 'RTE (Lỗi chạy)';

        return { testNum, isPass, resource, statusLabel };
      });

      const resourceLine = lines.find((l) => /tài nguyên/i.test(l));
      const finalScoreLine = lines.find((l) => /điểm cuối cùng/i.test(l));

      return (
        <div className="space-y-2">
          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
            {parsedCases.map((tc, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-2 rounded-xl bg-white border border-stone-200/90 shadow-2xs hover:border-stone-300 transition-all"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${tc.isPass ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'
                      }`}
                  >
                    {tc.isPass ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  </div>
                  <span className="font-bold text-[11px] text-stone-800">
                    Test case #{tc.testNum}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {tc.resource && (
                    <span className="text-[9.5px] font-mono text-stone-500 bg-stone-50 border border-stone-200/60 px-1.5 py-0.5 rounded">
                      {tc.resource}
                    </span>
                  )}
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold ${tc.isPass
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                  >
                    {tc.statusLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="p-2 rounded-xl bg-white border border-stone-200/80 flex items-center justify-between text-[10.5px] text-stone-600">
            <div className="flex items-center gap-1.5">
              <span className="text-stone-400 font-medium">Kết quả:</span>
              <strong className="text-stone-800 font-mono font-bold">
                {finalScoreLine ? finalScoreLine.replace(/Điểm cuối cùng:\s*/i, '') : `${telemetry.lastScore}/100đ`}
              </strong>
            </div>
            {resourceLine && (
              <span className="text-stone-500 font-mono text-[10px]">
                {resourceLine.replace(/Tài nguyên:\s*/i, '')}
              </span>
            )}
          </div>
        </div>
      );
    }

    if (isCompilerError) {
      return (
        <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-2">
          <div className="flex items-center justify-between text-rose-700">
            <div className="flex items-center gap-1.5 font-bold text-[11px]">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Lỗi trình biên dịch (Compilation Error)</span>
            </div>
            <span className="text-[9px] px-1.5 py-0.5 bg-rose-100 text-rose-800 rounded font-mono font-bold">
              0/100đ
            </span>
          </div>

          <div className="p-2.5 bg-white border border-rose-200 rounded-lg text-rose-950 text-[11px] font-mono leading-relaxed max-h-32 overflow-y-auto select-all whitespace-pre-wrap shadow-inner">
            {raw}
          </div>

          <div className="text-[10px] text-rose-600 font-medium flex items-center gap-1">
            <span>• Vui lòng kiểm tra điểm bắt đầu của chương trình `int main()` và các cú pháp khai báo thư viện.</span>
          </div>
        </div>
      );
    }

    return (
      <div className="p-3 rounded-xl bg-white border border-stone-200/90 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${telemetry.lastVerdict === 'AC' || telemetry.lastVerdict === 'ACCEPTED'
                ? 'bg-emerald-100 text-emerald-600'
                : 'bg-rose-100 text-rose-600'
                }`}
            >
              {telemetry.lastVerdict === 'AC' || telemetry.lastVerdict === 'ACCEPTED' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
            </div>
            <div>
              <span className="font-bold text-xs text-stone-800 block">
                {telemetry.lastVerdict === 'AC' || telemetry.lastVerdict === 'ACCEPTED'
                  ? 'Đạt toàn bộ kiểm thử'
                  : `Kết quả: ${telemetry.lastVerdict}`}
              </span>
              <span className="text-[10.5px] text-stone-500 font-mono">
                Điểm số: {telemetry.lastScore}/100đ
              </span>
            </div>
          </div>
        </div>

        {raw && raw !== telemetry.lastVerdict && (
          <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200/60 text-stone-700 text-[11px] leading-relaxed font-sans max-h-28 overflow-y-auto">
            {raw}
          </div>
        )}
      </div>
    );
  };

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-[99999999] bg-black/60 backdrop-blur-xs transition-all duration-200 ${layoutMode === 'center'
        ? 'flex items-center justify-center p-2 sm:p-3 md:p-4 overflow-y-auto'
        : 'flex justify-end animate-in fade-in'
        }`}
    >
      <div
        className={`bg-white shadow-2xl flex flex-col overflow-hidden transition-all duration-300 ${layoutMode === 'center'
          ? 'w-full max-w-4xl lg:max-w-5xl rounded-2xl border border-stone-200/90 h-[92vh] max-h-[94vh] my-auto animate-in zoom-in-95'
          : 'w-full max-w-xl lg:max-w-2xl h-full min-h-0 animate-in slide-in-from-right'
          }`}
      >
        <div className="p-3 sm:p-4 bg-gradient-to-r from-orange-600 via-amber-600 to-orange-500 text-white flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-white/20 border border-white/30 text-white flex items-center justify-center shrink-0 shadow-xs backdrop-blur-xs">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-xs sm:text-base tracking-wide text-white flex items-center gap-1.5 drop-shadow-2xs">
                  CodeAdapt Pedagogical
                </h3>
              </div>
              <p className="text-[11px] sm:text-[11.5px] text-orange-100 font-medium mt-0.5 drop-shadow-2xs">
                Chẩn đoán có bằng chứng ➔ Chọn hành động ➔ Thực thi thực tế ➔ Tự điều chỉnh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => {
                window.open(`/practice/${problemId}/adaptive-lesson`, '_blank');
              }}
              className="px-2.5 sm:px-3 py-1.5 bg-white text-orange-700 hover:bg-orange-50 rounded-xl transition-all cursor-pointer font-black text-xs shadow-sm flex items-center gap-1.5 active:scale-95 border-none"
              title="Mở Không Gian Học Tập Thu Nhỏ Cá Nhân Hóa (Chuẩn 4 Mục Sư Phạm) ở thẻ mới"
            >
              <GraduationCap className="w-3.5 h-3.5 text-orange-600" />
              <span className="hidden sm:inline">Mở Bài Học Tóm Tắt</span>
              <span className="sm:hidden text-[11px]">Bài học</span>
              <ExternalLink className="w-3 h-3 text-orange-500" />
            </button>

            <button
              onClick={() => setLayoutMode(layoutMode === 'center' ? 'drawer' : 'center')}
              className="px-2 sm:px-2.5 py-1.5 hover:bg-white/25 rounded-xl text-white transition-all cursor-pointer border border-white/30 bg-white/15 flex items-center gap-1.5 text-xs font-bold active:scale-95 shadow-2xs backdrop-blur-xs"
              title={layoutMode === 'center' ? 'Chuyển sang dạng trượt bên phải' : 'Chuyển vào chính giữa màn hình'}
            >
              {layoutMode === 'center' ? (
                <>
                  <Sidebar className="w-3.5 h-3.5 text-white" />
                  <span className="hidden sm:inline text-[11px]">Trượt phải</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="w-3.5 h-3.5 text-white" />
                  <span className="hidden sm:inline text-[11px]">Giữa màn hình</span>
                </>
              )}
            </button>

            <button
              onClick={onClose}
              className="p-1.5 hover:bg-white/20 rounded-xl text-white/90 hover:text-white transition-colors cursor-pointer border-none bg-transparent"
              title="Đóng form"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 text-left font-sans">
          {loading ? (
            <div className="py-28 flex flex-col items-center justify-center gap-2 text-stone-400">
              <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
              <span className="text-xs font-bold">Agent đang đọc bằng chứng đo lường và quyết định hành động...</span>
            </div>
          ) : !data ? (
            <div className="text-center py-24 text-stone-400 text-xs">
              Chưa thể tải dữ liệu giàn giáo từ AI Agent.
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                      <Activity className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-xs text-stone-800 uppercase tracking-wider">
                        Khu vực A: Chẩn đoán có bằng chứng
                      </h4>
                    </div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 bg-stone-100 text-stone-600 rounded-full font-mono font-semibold">
                    Bằng chứng xác thực
                  </span>
                </div>

                <div className="bg-stone-50/90 border border-stone-200/90 rounded-2xl p-4 space-y-3 shadow-2xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div
                      className={`relative overflow-hidden p-3 rounded-2xl border transition-all duration-200 shadow-2xs hover:shadow-xs ${telemetry.consecutiveFailures >= 3
                        ? 'bg-gradient-to-br from-rose-50/80 via-white to-white border-rose-200'
                        : telemetry.consecutiveFailures > 0
                          ? 'bg-gradient-to-br from-amber-50/70 via-white to-white border-amber-200'
                          : 'bg-gradient-to-br from-emerald-50/70 via-white to-white border-emerald-200'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 pb-1">
                        <div className="flex items-center gap-1.5">
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${telemetry.consecutiveFailures >= 3
                              ? 'bg-rose-100 text-rose-600'
                              : telemetry.consecutiveFailures > 0
                                ? 'bg-amber-100 text-amber-600'
                                : 'bg-emerald-100 text-emerald-600'
                              }`}
                          >
                            <AlertTriangle className="w-3 h-3" />
                          </div>
                          <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                            Chuỗi sai thực tế
                          </span>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black font-mono uppercase tracking-tight ${telemetry.consecutiveFailures >= 3
                            ? 'bg-rose-100 text-rose-700 border border-rose-200'
                            : telemetry.consecutiveFailures > 0
                              ? 'bg-amber-100 text-amber-700 border border-amber-200'
                              : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                            }`}
                        >
                          {telemetry.consecutiveFailures >= 3
                            ? 'Báo động'
                            : telemetry.consecutiveFailures > 0
                              ? 'Lỗi lặp lại'
                              : 'An toàn'}
                        </span>
                      </div>

                      <div className="flex items-baseline gap-1.5 my-1">
                        <strong
                          className={`text-2xl font-black font-mono tracking-tight ${telemetry.consecutiveFailures >= 3
                            ? 'text-rose-600'
                            : telemetry.consecutiveFailures > 0
                              ? 'text-amber-600'
                              : 'text-stone-700'
                            }`}
                        >
                          {telemetry.consecutiveFailures}
                        </strong>
                        <span className="text-[11px] font-bold text-stone-400 font-mono">
                          / {telemetry.totalAttempts} lần nộp
                        </span>
                      </div>

                      <div className="w-full bg-stone-100 rounded-full h-1 mt-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${telemetry.consecutiveFailures >= 3
                            ? 'bg-rose-500'
                            : telemetry.consecutiveFailures > 0
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                            }`}
                          style={{
                            width: `${Math.min(100, Math.max(10, Math.round((telemetry.consecutiveFailures / 5) * 100)))}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="relative overflow-hidden p-3 rounded-2xl border border-orange-200/90 bg-gradient-to-br from-orange-50/70 via-white to-white transition-all duration-200 shadow-2xs hover:shadow-xs">
                      <div className="flex items-center justify-between gap-1.5 pb-1">
                        <div className="flex items-center gap-1.5">
                          <div className="w-5 h-5 rounded-md bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                            <BrainCircuit className="w-3 h-3" />
                          </div>
                          <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                            Điểm thành thạo
                          </span>
                        </div>
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] font-black font-mono bg-orange-100 text-orange-800 border border-orange-200 truncate max-w-[100px]"
                          title={telemetry.skillTag}
                        >
                          {telemetry.skillTag}
                        </span>
                      </div>

                      <div className="flex items-baseline gap-2 my-1">
                        <strong className="text-2xl font-black font-mono tracking-tight text-orange-600">
                          {telemetry.dktMasteryPercent}%
                        </strong>
                        <span className="text-[10.5px] font-bold text-stone-500">
                          {telemetry.dktMasteryPercent >= 70
                            ? 'Vững vàng'
                            : telemetry.dktMasteryPercent >= 40
                              ? 'Cần bổ trợ'
                              : 'Mức yếu'}
                        </span>
                      </div>

                      <div className="w-full bg-stone-100 rounded-full h-1 mt-1.5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-orange-400 to-amber-500 transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(5, telemetry.dktMasteryPercent))}%` }}
                        />
                      </div>
                    </div>

                    <div
                      className={`relative overflow-hidden p-3 rounded-2xl border transition-all duration-200 shadow-2xs hover:shadow-xs ${telemetry.lgbDropoutRiskPercent >= 60
                        ? 'bg-gradient-to-br from-rose-50/80 via-white to-white border-rose-200'
                        : telemetry.lgbDropoutRiskPercent >= 35
                          ? 'bg-gradient-to-br from-amber-50/70 via-white to-white border-amber-200'
                          : 'bg-gradient-to-br from-emerald-50/70 via-white to-white border-emerald-200'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 pb-1">
                        <div className="flex items-center gap-1.5">
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${telemetry.lgbDropoutRiskPercent >= 60
                              ? 'bg-rose-100 text-rose-600'
                              : telemetry.lgbDropoutRiskPercent >= 35
                                ? 'bg-amber-100 text-amber-600'
                                : 'bg-emerald-100 text-emerald-600'
                              }`}
                          >
                            <Activity className="w-3 h-3" />
                          </div>
                          <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                            Rủi ro bỏ học
                          </span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-black font-mono bg-stone-100 text-stone-700 border border-stone-200">
                          LightGBM
                        </span>
                      </div>

                      <div className="flex items-baseline gap-2 my-1">
                        <strong
                          className={`text-2xl font-black font-mono tracking-tight ${telemetry.lgbDropoutRiskPercent >= 60
                            ? 'text-rose-600'
                            : telemetry.lgbDropoutRiskPercent >= 35
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                            }`}
                        >
                          {telemetry.lgbDropoutRiskPercent}%
                        </strong>
                        <span
                          className={`text-[10.5px] font-bold ${telemetry.lgbDropoutRiskPercent >= 60
                            ? 'text-rose-600'
                            : telemetry.lgbDropoutRiskPercent >= 35
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                            }`}
                        >
                          {telemetry.lgbDropoutRiskPercent >= 60
                            ? 'Mức nguy cơ'
                            : telemetry.lgbDropoutRiskPercent >= 35
                              ? 'Trung bình'
                              : 'An toàn'}
                        </span>
                      </div>

                      <div className="w-full bg-stone-100 rounded-full h-1 mt-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${telemetry.lgbDropoutRiskPercent >= 60
                            ? 'bg-rose-500'
                            : telemetry.lgbDropoutRiskPercent >= 35
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                            }`}
                          style={{ width: `${Math.min(100, Math.max(5, telemetry.lgbDropoutRiskPercent))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 py-2.5 px-3 bg-white/70 border border-stone-200/70 rounded-xl">
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-stone-500 font-medium text-[11px]">Kỹ năng:</span>
                        <strong className="text-stone-900 font-mono bg-white px-2 py-0.5 rounded-md border border-stone-200 text-[11px] shadow-2xs">
                          {telemetry.skillTag}
                        </strong>
                      </div>

                      <div className="h-3 w-px bg-stone-300 hidden sm:block" />

                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-stone-500 font-medium text-[11px]">Lỗi nộp gần nhất:</span>
                        <span
                          className={`px-2 py-0.5 rounded font-mono font-bold text-[11px] ${telemetry.lastVerdict === 'AC'
                            ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-100 text-rose-700 border border-rose-200'
                            }`}
                        >
                          {telemetry.lastVerdict} ({telemetry.lastScore}/100đ)
                        </span>
                      </div>

                      {telemetry.lastSubmissionAt && (
                        <span className="text-[10.5px] text-stone-400 font-mono hidden lg:inline">
                          • {formatTimestamp(telemetry.lastSubmissionAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-stone-200 shadow-2xs">
                        <div className="p-0.5 rounded bg-stone-50">
                          {levelTheme.icon}
                        </div>
                        <span className="text-xs font-black text-stone-800">
                          {inferences.levelName}
                        </span>
                        <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-black uppercase ${levelTheme.badgeBg}`}>
                          MỨC {inferences.level}
                        </span>
                      </div>

                      <span className="text-[10px] px-2 py-1 bg-blue-50 text-blue-700 rounded-xl border border-blue-200 font-mono font-bold">
                        Tin cậy: {inferences.confidencePercent}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 bg-stone-50/70 border border-stone-200/80 rounded-xl space-y-2.5 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between pb-1.5 border-b border-stone-200/60">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                              Hồ sơ tín hiệu học tập:
                            </span>
                          </div>
                          {(() => {
                            const sig = getSignalProfileBadge(inferences.signalProfile);
                            return (
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[9.5px] font-bold font-mono border ${sig.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${sig.dotClass}`} />
                                <span>{sig.label}</span>
                              </span>
                            );
                          })()}
                        </div>

                        <div className="p-2.5 rounded-xl bg-white border border-stone-200/90 shadow-2xs space-y-1">
                          <div className="flex items-center gap-1.5 text-stone-500">
                            <AlertCircle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700">
                              Chẩn đoán gốc rễ:
                            </span>
                          </div>
                          <p className="text-stone-800 text-[11.5px] leading-relaxed font-medium pl-5">
                            {inferences.rootCauseDiagnosis}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-white border border-stone-200/90 shadow-2xs space-y-1">
                          <div className="flex items-center gap-1.5 text-stone-500">
                            <Target className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                              Mục tiêu sư phạm hướng tới:
                            </span>
                          </div>
                          <p className="text-stone-700 text-[11.5px] leading-relaxed font-medium pl-5">
                            {inferences.pedagogicalGoal}
                          </p>
                        </div>
                      </div>

                    </div>

                    <div className="p-3 bg-stone-50/70 border border-stone-200/80 rounded-xl space-y-2 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between pb-1.5">
                          <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                            Kết quả từ Trình chấm:
                          </span>
                          <span
                            className={`text-[9.5px] px-2 py-0.5 rounded font-mono font-bold ${telemetry.lastVerdict === 'AC' || telemetry.lastVerdict === 'ACCEPTED'
                              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-100 text-rose-700 border border-rose-200'
                              }`}
                          >
                            {telemetry.lastVerdict} ({telemetry.lastScore}/100đ)
                          </span>
                        </div>

                        {renderFormattedJudgeResult()}
                      </div>
                    </div>
                  </div>

                  {toolConfigs?.diagnosticDossier !== false && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(`/practice/${problemId}/submissions-dossier`, '_blank');
                      }}
                      className="w-full p-2.5 bg-white hover:bg-orange-50/50 text-stone-800 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer border border-stone-200/90 hover:border-orange-300 group active:scale-[0.99] shadow-2xs"
                      title="Mở Trang Hồ Sơ Toàn Bộ Lịch Sử Nộp Bài & Báo Cáo Chẩn Đoán AI ở thẻ mới"
                    >
                      <span className="flex items-center gap-2.5">
                        <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                          <History className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-[11.5px] font-bold text-stone-800">
                          Hồ sơ bằng chứng toàn bộ <strong className="text-orange-600 font-mono">{telemetry.totalAttempts}</strong> lần nộp thực tế
                        </span>
                      </span>
                      <span className="text-[10.5px] px-2.5 py-1 rounded-lg bg-orange-100 text-orange-700 font-mono font-bold flex items-center gap-1 group-hover:bg-orange-600 group-hover:text-white transition-all shadow-2xs">
                        <Eye className="w-3 h-3" />
                        <span>Xem chi tiết lịch sử ➔</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {selectedAction && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-xs text-stone-800 uppercase tracking-wider">
                          Khu vực B: Hành động tiếp theo được cá nhân hóa
                        </h4>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-stone-100/80 p-2 rounded-xl border border-stone-200 text-xs">
                    <div className="flex items-center gap-2 text-stone-600 text-[11px]">
                      <span className="font-medium">
                        Phân tích từ: <strong className="text-stone-800 font-mono">{data.llmMetadata?.submissionsAnalyzed || telemetry.totalAttempts} bài nộp</strong>
                      </span>
                      {data.llmMetadata?.createdAt && (
                        <span className="text-stone-400 hidden sm:inline">
                          • {formatTimestamp(data.llmMetadata.createdAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleRegenerateNextAction}
                        disabled={generatingNextAction}
                        className="px-2.5 py-1 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-lg text-[11px] font-bold transition-all cursor-pointer shadow-2xs flex items-center gap-1.5 disabled:opacity-60 active:scale-95"
                        title="Gửi toàn bộ submissions và code hiện tại cho Gemini Flash phân tích lại và lưu phiên mới"
                      >
                        {generatingNextAction ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Gemini Flash đang phân tích...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                            <span>Phân tích lại bằng AI</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenSessionsModal(true);
                        }}
                        className="px-2.5 py-1 bg-white hover:bg-stone-50 text-stone-700 hover:text-stone-900 border border-stone-200 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 shadow-2xs"
                        title="Xem lại lịch sử tất cả các phiên nhận xét sư phạm đã lưu trong Database"
                      >
                        <History className="w-3.5 h-3.5 text-amber-600" />
                        <span>Lịch sử ({data.totalSessions || data.sessionHistory?.length || 1} phiên)</span>
                      </button>
                    </div>
                  </div>

                  <div className={`p-4 rounded-2xl border ${levelTheme.cardBg} space-y-3.5 shadow-xs`}>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <h4 className="font-extrabold text-sm text-stone-900 flex items-center gap-2">
                        <span>{selectedAction.actionTitle}</span>
                      </h4>

                      {selectedAction.currentHintLevel && (
                        <span className="px-2 py-0.5 rounded-md bg-stone-900 text-amber-300 font-mono text-[10px] font-bold">
                          Thang: {selectedAction.currentHintLevel}
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-amber-500/5 rounded-2xl border border-amber-300/80 space-y-2.5 text-xs">
                      <div className="flex items-start gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                          <BrainCircuit className="w-4 h-4" />
                        </div>
                        <div className="space-y-1">
                          <strong className="text-stone-900 font-extrabold text-xs block">
                            Định hướng sư phạm từ Agent:
                          </strong>
                          <p className="text-stone-700 leading-relaxed text-[11.5px] font-medium">
                            {selectedAction.rationale || `Agent đã phân tích ${telemetry.consecutiveFailures} lần nộp chưa đạt của bạn và nhận diện được điểm mấu chốt cần khắc phục.`}
                          </p>
                          <div className="text-[11px] text-stone-600 flex items-center gap-1.5 pt-0.5">
                            <Target className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                            <span><strong>Mục tiêu:</strong> {selectedAction.learningGoal || 'Làm chủ lý thuyết mấu chốt và phương pháp giải quyết.'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-amber-200/60 flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-1 text-[11px] text-amber-950 font-bold">
                          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                          <span>Gồm: Tóm tắt lý thuyết • Chỉ ra lỗi của bạn • Câu hỏi gợi mở có chấm điểm</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              window.open(`/practice/${problemId}/adaptive-lesson`, '_blank');
                            }}
                            className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-black transition-all cursor-pointer shadow-sm flex items-center gap-1.5 active:scale-95"
                          >
                            <GraduationCap className="w-4 h-4 text-yellow-200" />
                            <span>Mở Bài Học Tóm Tắt</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="pt-0.5">
                      <button
                        onClick={() => setShowQuickDetails(!showQuickDetails)}
                        className="text-[11px] font-bold text-stone-500 hover:text-stone-800 flex items-center gap-1 cursor-pointer bg-transparent border-none py-1"
                      >
                        {showQuickDetails ? <ChevronRight className="w-3.5 h-3.5 rotate-90 transition-transform" /> : <ChevronRight className="w-3.5 h-3.5 transition-transform" />}
                        <span>{showQuickDetails ? 'Thu gọn xem nhanh khung code' : 'Hoặc xem nhanh khung sườn giàn giáo tại đây'}</span>
                      </button>

                      {showQuickDetails && (
                        <div className="mt-2.5 space-y-3 pt-2 border-t border-stone-200/60 animate-in fade-in">

                          {selectedAction.rootCauseDiagnosis && (
                            <div className="p-2.5 rounded-xl bg-white border border-rose-200/80 space-y-1 text-xs">
                              <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">
                                Chẩn đoán nguyên nhân gốc rễ (Root Cause):
                              </span>
                              <p className="text-stone-800 leading-relaxed font-medium text-[11px]">
                                {selectedAction.rootCauseDiagnosis}
                              </p>
                            </div>
                          )}

                          {selectedAction.contentPayload?.socraticQuestions && selectedAction.contentPayload.socraticQuestions.length > 0 && (
                            <div className="p-3 bg-white border border-indigo-200 rounded-xl space-y-1.5 text-xs">
                              <span className="font-extrabold text-indigo-900 text-[11px] uppercase tracking-wider block flex items-center gap-1">
                                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                                <span>Câu hỏi gợi mở tư duy Socrates:</span>
                              </span>
                              <ul className="space-y-1 text-xs text-stone-800">
                                {selectedAction.contentPayload.socraticQuestions.map((q: string, i: number) => (
                                  <li key={i} className="flex items-start gap-2 bg-indigo-50/50 p-2 rounded-lg border border-indigo-100">
                                    <span className="text-indigo-600 font-black">•</span>
                                    <span className="font-medium text-[11.5px] text-stone-850">{q}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {selectedAction.contentPayload?.subProblemDecomposition && selectedAction.contentPayload.subProblemDecomposition.length > 0 && (
                            <div className="space-y-1.5">
                              <span className="text-[10.5px] font-bold text-rose-800 uppercase tracking-wider block">
                                Phân rã các bước giải bài toán con:
                              </span>
                              <div className="space-y-1.5">
                                {selectedAction.contentPayload.subProblemDecomposition.map((sub: any, i: number) => (
                                  <div key={i} className="p-2.5 bg-white border border-rose-100 rounded-xl space-y-0.5 text-xs">
                                    <h6 className="font-bold text-rose-900 text-[11.5px] flex items-center gap-1.5">
                                      <span className="w-4 h-4 rounded-full bg-rose-100 text-rose-700 font-black text-[9.5px] flex items-center justify-center">
                                        {sub.step || i + 1}
                                      </span>
                                      <span>{sub.title}</span>
                                    </h6>
                                    <p className="text-stone-700 pl-5.5 leading-relaxed font-medium text-[11px]">
                                      {sub.instruction}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {selectedAction.contentPayload?.hints && selectedAction.contentPayload.hints.length > 0 && (
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                                Gợi ý và kiểm tra biên (Edge Cases):
                              </span>
                              <ul className="space-y-1 text-xs text-stone-800">
                                {selectedAction.contentPayload.hints.map((h: string, i: number) => (
                                  <li key={i} className="flex items-start gap-2 bg-white/80 p-2 rounded-lg border border-stone-200">
                                    <span className="text-amber-500 font-black">•</span>
                                    <span className="font-medium text-[11.5px]">{h}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {selectedAction.contentPayload?.pseudocode && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                                  Mã giả chiến lược giải thuật:
                                </span>
                                <button
                                  onClick={() => handleCopyCode(selectedAction.contentPayload?.pseudocode || '')}
                                  className="text-[10.5px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer border-none bg-transparent"
                                >
                                  {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                  <span>{copiedCode ? 'Đã chép' : 'Sao chép mã giả'}</span>
                                </button>
                              </div>
                              <pre className="p-3 bg-stone-900 text-stone-100 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed shadow-inner max-h-48">
                                {selectedAction.contentPayload.pseudocode}
                              </pre>
                            </div>
                          )}

                          {selectedAction.contentPayload?.codeSkeleton && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                                  Khung sườn giàn giáo (Code Skeleton):
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => handleCopyCode(selectedAction.contentPayload?.codeSkeleton || '')}
                                    className="px-2 py-1 bg-white hover:bg-stone-100 border border-stone-200 rounded-lg text-[10.5px] font-bold text-stone-600 transition-all cursor-pointer flex items-center gap-1"
                                  >
                                    {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                    <span>{copiedCode ? 'Đã chép' : 'Chép'}</span>
                                  </button>

                                  {onInjectCodeSkeleton && (
                                    <button
                                      onClick={() => onInjectCodeSkeleton(selectedAction.contentPayload?.codeSkeleton || '')}
                                      className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[11px] font-extrabold transition-all cursor-pointer shadow-xs flex items-center gap-1 active:scale-95"
                                      title="Chèn khung code này vào trình soạn thảo Monaco của bạn"
                                    >
                                      <Zap className="w-3 h-3" />
                                      <span>Chèn vào Monaco Editor</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              <pre className="p-3 bg-stone-900 text-amber-200 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed shadow-inner max-h-52">
                                {selectedAction.contentPayload.codeSkeleton}
                              </pre>
                              <p className="text-[10.5px] text-stone-500 italic">
                                💡 Hãy giữ nguyên khung chương trình và hoàn thành các phần có chú thích <strong className="text-amber-700 font-mono"></strong>.
                              </p>
                            </div>
                          )}

                          {selectedAction.contentPayload?.optimizationChallenge && (
                            <div className="p-3 bg-white border border-emerald-200 rounded-xl space-y-1 text-xs">
                              <span className="font-extrabold text-emerald-800 text-[11px] uppercase tracking-wider block">
                                🎯 Thử thách Tối ưu hóa:
                              </span>
                              <p className="text-stone-800 font-semibold leading-relaxed">
                                {selectedAction.contentPayload.optimizationChallenge}
                              </p>
                            </div>
                          )}

                          {selectedAction.contentPayload?.theoryRemedial && (
                            <div className="p-2.5 bg-white border border-rose-200 rounded-xl space-y-1 text-xs">
                              <span className="font-bold text-stone-500 text-[10px] uppercase tracking-wider block">
                                📖 Nhắc lại Lý thuyết Tiên quyết:
                              </span>
                              <p className="text-stone-800 leading-relaxed font-medium text-[11px]">
                                {selectedAction.contentPayload.theoryRemedial}
                              </p>
                            </div>
                          )}

                          {selectedAction.contentPayload?.candidateRemedial && (
                            <div className="p-2.5 bg-amber-50/80 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                              <div>
                                <span className="text-[9.5px] font-bold text-amber-800 uppercase tracking-wider block">
                                  Bài bổ trợ đề xuất từ Hệ thống:
                                </span>
                                <strong className="text-stone-900 font-bold text-[11.5px]">
                                  {selectedAction.contentPayload.candidateRemedial.title}
                                </strong>
                                <span className="text-[10px] text-stone-500 block">
                                  Kỹ năng: {selectedAction.contentPayload.candidateRemedial.skillTag}
                                </span>
                              </div>

                              <button
                                onClick={handleRequestRemedial}
                                disabled={executingAction === 'REMEDIAL'}
                                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10.5px] font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1 active:scale-95"
                              >
                                {executingAction === 'REMEDIAL' ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <BookOpen className="w-3 h-3" />
                                )}
                                <span>Nhận bài này</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                      <Zap className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-xs text-stone-800 uppercase tracking-wider">
                        Khu vực C: Bảng tương tác
                      </h4>
                      <p className="text-[10.5px] text-stone-400">
                        Thực thi nghiệp vụ thật trên Backend, ghi nhận lịch sử và kích hoạt điều chỉnh
                      </p>
                    </div>
                  </div>

                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-mono font-bold border border-orange-200">
                    52 Action Tools Ready
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-4 space-y-3.5 border border-stone-200/90 shadow-xs text-stone-800">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      onClick={() => {
                        const next = !showRemedialDropdown;
                        setShowRemedialDropdown(next);
                        if (next && remedialExercises.length === 0) {
                          fetchRemedialExercises();
                        }
                      }}
                      className={`p-3 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer active:scale-95 border ${showRemedialDropdown
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white border-orange-400 shadow-sm'
                        : 'bg-stone-50 hover:bg-orange-50/60 text-stone-800 hover:text-orange-950 border-stone-200/90 hover:border-orange-300 shadow-2xs'
                        }`}
                      title={showRemedialDropdown ? 'Đóng danh sách bài tập bổ trợ' : 'Mở danh sách bài tập bổ trợ'}
                    >
                      <BookOpen className={`w-4 h-4 ${showRemedialDropdown ? 'text-yellow-200' : 'text-orange-600'}`} />
                      <span className="text-[11.5px] text-center font-bold">
                        {showRemedialDropdown ? 'Thu gọn bài bổ trợ' : 'Làm bài bổ trợ'}
                      </span>
                    </button>

                    <button
                      onClick={() => {
                        window.open(`/practice/${problemId}/adaptive-lesson`, '_blank');
                      }}
                      className="p-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-sm border border-orange-400/50"
                    >
                      <GraduationCap className="w-4 h-4 text-yellow-200" />
                      <span className="text-[11.5px] text-center font-bold">Mở bài học tóm tắt</span>
                    </button>

                    <button
                      onClick={() => {
                        if (data?.scaffolding?.codeSkeleton && onInjectCodeSkeleton) {
                          onInjectCodeSkeleton(data.scaffolding.codeSkeleton);
                        }
                        onClose();
                      }}
                      className="p-3 bg-stone-50 hover:bg-emerald-50/60 text-stone-800 hover:text-emerald-950 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer active:scale-95 border border-stone-200/90 hover:border-emerald-300 shadow-2xs"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span className="text-[11.5px] text-center font-bold">Thử lại bài này</span>
                    </button>
                  </div>

                  {showRemedialDropdown && (
                    <div className="p-3.5 bg-gradient-to-br from-orange-50/40 via-amber-50/20 to-white border border-orange-200/90 rounded-2xl space-y-3 shadow-2xs animate-in slide-in-from-top-2 duration-200">
                      <div className="flex items-center justify-between pb-2 border-b border-orange-200/70">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                            <BookOpen className="w-3.5 h-3.5" />
                          </div>
                          <span className="font-extrabold text-stone-900 text-xs">
                            Danh sách bài tập bổ trợ cá nhân hóa
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={handleRequestRemedial}
                            disabled={executingAction === 'REMEDIAL'}
                            className="px-2.5 py-1 bg-white hover:bg-orange-50 text-orange-700 border border-orange-300/80 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all active:scale-95 disabled:opacity-50 shadow-2xs"
                            title="Yêu cầu Agent trích xuất hoặc giao thêm bài tập bổ trợ mới"
                          >
                            {executingAction === 'REMEDIAL' ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3 text-orange-600" />
                            )}
                            <span>Giao thêm bài mới</span>
                          </button>

                          <button
                            onClick={() => setShowRemedialDropdown(false)}
                            className="p-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 cursor-pointer transition-colors"
                            title="Đóng danh sách"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {loadingRemedials && (
                        <div className="py-6 flex flex-col items-center justify-center gap-2 text-stone-500 text-xs">
                          <Loader2 className="w-5 h-5 animate-spin text-orange-500" />
                          <span>Đang tải danh sách bài tập bổ sung phù hợp...</span>
                        </div>
                      )}

                      {!loadingRemedials && remedialExercises.length === 0 && (
                        <div className="py-5 px-4 bg-white rounded-xl border border-stone-200 text-center space-y-2 shadow-2xs">
                          <p className="text-xs text-stone-600 font-medium">
                            Chưa có bài tập bổ trợ nào được giao cho kỹ năng này.
                          </p>
                          <button
                            onClick={handleRequestRemedial}
                            disabled={executingAction === 'REMEDIAL'}
                            className="px-3.5 py-1.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 active:scale-95 disabled:opacity-50 shadow-xs"
                          >
                            {executingAction === 'REMEDIAL' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BookOpen className="w-3.5 h-3.5 text-yellow-200" />
                            )}
                            <span>Kích hoạt giao bài tập bổ trợ ngay</span>
                          </button>
                        </div>
                      )}

                      {!loadingRemedials && remedialExercises.length > 0 && (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {remedialExercises.map((ex, idx) => {
                            const isDone = Boolean(ex.isCompleted);
                            const cleanTitle = ex.title.replace(/^\[(Giao bài AI|Bài Bổ Trợ DKT|Bài Bổ Trợ AI)\]\s*/i, '').trim();
                            const targetLink = ex.link || `/subject-practice/${ex.id}`;

                            return (
                              <div
                                key={ex.id || idx}
                                className={`p-3 rounded-xl border transition-all ${isDone
                                  ? 'bg-emerald-50/40 border-emerald-200'
                                  : 'bg-white hover:bg-stone-50/80 border-stone-200 hover:border-orange-300 shadow-2xs'
                                  }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="space-y-1 flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-bold text-xs text-stone-900 truncate">
                                        {cleanTitle}
                                      </span>
                                      {ex.skillTag && (
                                        <span className="px-1.5 py-0.2 rounded text-[9.5px] font-mono bg-stone-100 text-stone-700 border border-stone-200">
                                          {ex.skillTag}
                                        </span>
                                      )}
                                      <span className="px-1.5 py-0.2 rounded text-[9.5px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                        {ex.difficulty || 'EASY'}
                                      </span>
                                      {isDone && (
                                        <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-0.5">
                                          <Check className="w-3 h-3 text-emerald-600" />
                                          <span>Đã hoàn thành</span>
                                        </span>
                                      )}
                                    </div>
                                    {ex.description && (
                                      <p className="text-[10.5px] text-stone-600 line-clamp-2 leading-relaxed">
                                        {ex.description}
                                      </p>
                                    )}
                                  </div>

                                  <div className="shrink-0 flex items-center">
                                    <button
                                      onClick={() => {
                                        window.open(targetLink, '_blank');
                                      }}
                                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95 ${isDone
                                        ? 'bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200'
                                        : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-xs'
                                        }`}
                                    >
                                      <span>{isDone ? 'Luyện lại' : 'Làm bài ngay'}</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {feedbackSuccess && (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-1 text-xs animate-in slide-in-from-top-1 text-blue-900">
                      <span className="font-bold text-blue-800 block flex items-center gap-1">
                        <RotateCcw className="w-3 h-3 text-blue-600" />
                        <span>Agent đã chuyển đổi chiến lược sư phạm thích ứng:</span>
                      </span>
                      <p className="text-blue-700 text-[11px] leading-relaxed font-medium">
                        {feedbackSuccess}
                      </p>
                    </div>
                  )}

                  {alertSuccess && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1 text-xs animate-in slide-in-from-top-1 text-rose-900">
                      <span className="font-bold text-rose-800 block flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-rose-600" />
                        <span>Cơ chế Giảng viên:</span>
                      </span>
                      <p className="text-rose-700 text-[11px] leading-relaxed font-medium">
                        {alertSuccess}
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-stone-200 text-xs">
                    {toolConfigs?.diagnosticDossier !== false ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.open(`/practice/${problemId}/submissions-dossier`, '_blank');
                        }}
                        className="text-stone-600 hover:text-stone-900 inline-flex items-center gap-1 cursor-pointer bg-transparent border-none text-[11px] font-semibold"
                        title="Mở Trang Hồ Sơ Toàn Bộ Lịch Sử Nộp Bài & Báo Cáo Chẩn Đoán AI"
                      >
                        <Eye className="w-3.5 h-3.5 text-orange-500" />
                        <span>Xem bằng chứng các lần nộp</span>
                      </button>
                    ) : <div />}

                    {(level === 4 || telemetry.consecutiveFailures >= 3) && (
                      <button
                        onClick={handleAlertInstructor}
                        disabled={executingAction === 'ALERT'}
                        className="text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer bg-transparent border-none text-[11px] font-bold"
                      >
                        {executingAction === 'ALERT' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        )}
                        <span>Gửi hồ sơ báo Giảng viên</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

            </>
          )}
        </div>

        <div className="p-3 sm:px-5 sm:py-3 bg-stone-50 border-t border-stone-200/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-semibold text-[11.5px] text-stone-600 hidden sm:inline">CodeAdapt Pedagogical Agent sẵn sàng</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                window.open(`/practice/${problemId}/adaptive-lesson`, '_blank');
              }}
              className="px-3.5 py-1.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-black transition-all cursor-pointer shadow-sm flex items-center gap-1.5 active:scale-95 border-none"
            >
              <GraduationCap className="w-3.5 h-3.5 text-yellow-200" />
              <span>Mở Bài Học Tóm Tắt</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onClose}
              className="px-3.5 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 border-none"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>

      <AgentSessionsHistoryModal
        problemId={problemId}
        problemTitle={data?.problemTitle}
        isOpen={openSessionsModal}
        onClose={() => setOpenSessionsModal(false)}
        onApplySession={handleApplyHistoricSession}
        onInjectCode={onInjectCodeSkeleton}
      />
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};

export default AdaptiveScaffoldingDrawer;
