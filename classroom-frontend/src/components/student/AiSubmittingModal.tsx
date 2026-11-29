import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Loader2,
  Code2,
  Brain,
  Layers,
  Check,
  ChevronDown,
} from 'lucide-react';
import { socketService } from '../../services/socket';

export interface LiveAgentStepItem {
  id: string;
  stepType: 'SANDBOX' | 'TOOL_CALL' | 'TOOL_RESULT' | 'REASONING' | 'PLAN' | 'DONE';
  toolName?: string;
  title: string;
  description: string;
  resultSnippet?: string;
  isDone: boolean;
  isCurrent: boolean;
  icon?: any;
}

interface AiSubmittingModalProps {
  isOpen: boolean;
  isAgentDisabled?: boolean;
  title?: string;
  badgeText?: string;
  footerText?: string;
  isCompleted?: boolean;
  onComplete?: () => void;
  onViewAgentDrawer?: () => void;
  onClose?: () => void;
  steps?: any[];
}

const INITIAL_PEDAGOGICAL_STEPS: LiveAgentStepItem[] = [
  {
    id: 'step_sandbox',
    stepType: 'SANDBOX',
    toolName: 'sandbox',
    title: 'Biên dịch & kiểm thử bài làm',
    description: 'Đang chạy thử nghiệm bài làm với các bộ dữ liệu kiểm thử...',
    isDone: false,
    isCurrent: true,
    icon: Code2,
  },
  {
    id: 'step_perception',
    stepType: 'TOOL_CALL',
    toolName: 'perception',
    title: 'Phân tích mã nguồn & biến đổi bài nộp',
    description: 'Chờ kiểm tra cấu trúc cú pháp, vị trí lỗi và thay đổi so với lần nộp trước...',
    isDone: false,
    isCurrent: false,
    icon: Code2,
  },
  {
    id: 'step_memory',
    stepType: 'TOOL_CALL',
    toolName: 'memory',
    title: 'Đồng bộ hồ sơ năng lực & lịch sử rèn luyện',
    description: 'Chờ cập nhật độ thành thạo, chỉ số rủi ro và nhịp độ làm bài tích lũy...',
    isDone: false,
    isCurrent: false,
    icon: Brain,
  },
  {
    id: 'step_reasoning',
    stepType: 'REASONING',
    toolName: 'reasoning',
    title: 'Đối chiếu ngữ cảnh đề bài & suy luận sư phạm',
    description: 'Chờ đối chiếu yêu cầu bài toán, rà soát tài liệu và chọn chiến lược hỗ trợ...',
    isDone: false,
    isCurrent: false,
    icon: Layers,
  },
  {
    id: 'step_finalize',
    stepType: 'PLAN',
    toolName: 'submit_pedagogical_plan',
    title: 'Khởi tạo không gian học tập cá nhân hóa',
    description: 'Chờ tổng hợp hướng dẫn, câu hỏi gợi mở và hoạt động rèn luyện phù hợp...',
    isDone: false,
    isCurrent: false,
    icon: Sparkles,
  },
];

const getFriendlyToolCallDescription = (toolName?: string): string => {
  switch (toolName) {
    case 'get_learner_living_memory':
    case 'get_skill_state':
      return 'Đang truy xuất hồ sơ năng lực 3 trụ cột và kiểm tra chuỗi lỗi lịch sử...';
    case 'get_problem_and_skill_context':
    case 'get_submission_detail':
      return 'Đang đối chiếu yêu cầu đề bài, giới hạn đầu vào và chuẩn kiến thức kỹ năng...';
    case 'inspect_code_diff_and_behavior':
    case 'get_attempt_history':
      return 'Đang phân tích sự thay đổi mã nguồn và đánh giá tiến triển qua các lần nộp...';
    case 'find_similar_problem':
      return 'Đang tìm kiếm bài toán tương tự phù hợp để làm ví dụ minh họa trực quan...';
    case 'get_theory_reference':
      return 'Đang trích xuất kiến thức cốt lõi và mẫu cú pháp chuẩn cho kỹ năng này...';
    case 'submit_pedagogical_plan':
      return 'Đang hoàn thiện ma trận quyết định sư phạm và nội dung hướng dẫn cá nhân hóa...';
    default:
      return 'Đang đối chiếu dữ liệu bài làm và ngữ cảnh sư phạm chuyên sâu...';
  }
};

const getFriendlyToolResultSnippet = (toolName?: string, toolResult?: any): string => {
  switch (toolName) {
    case 'get_learner_living_memory':
    case 'get_skill_state': {
      const m = toolResult?.skillMastery || toolResult;
      const mastery = Math.round(m?.masteryAfter ?? m?.masteryScore ?? m?.masteryPercent ?? 50);
      const risk = Math.round(m?.riskAfter ?? m?.riskScore ?? 45);
      return `Đã đối chiếu hồ sơ năng lực: Thành thạo ${mastery}% • Rủi ro tái phạm ${risk}%.`;
    }
    case 'get_problem_and_skill_context':
    case 'get_submission_detail':
      return 'Đã nắm bắt đầy đủ yêu cầu bài toán, ràng buộc dữ liệu và trọng tâm kỹ năng.';
    case 'inspect_code_diff_and_behavior':
    case 'get_attempt_history':
      return 'Đã phân tích chi tiết biến đổi mã nguồn và nhịp độ thực hiện bài làm.';
    case 'find_similar_problem':
      return 'Đã chọn lọc bài toán tương tự để minh họa phương pháp giải.';
    case 'get_theory_reference':
      return 'Đã chuẩn bị tài liệu giải thích khái niệm cốt lõi và khung mã nguồn chuẩn.';
    default:
      return 'Đã hoàn tất đối chiếu ngữ cảnh đề bài và chiến lược hỗ trợ.';
  }
};

export const AiSubmittingModal: React.FC<AiSubmittingModalProps> = ({
  isOpen,
  isAgentDisabled = false,
  title = 'Đang nhận xét & Phân tích bài làm',
  badgeText = 'TRỢ LÝ ĐỒNG HÀNH THÔNG MINH',
  isCompleted = false,
  onComplete,
}) => {
  const initialStepsForMode = isAgentDisabled
    ? INITIAL_PEDAGOGICAL_STEPS.slice(0, 1)
    : INITIAL_PEDAGOGICAL_STEPS;

  const [liveSteps, setLiveSteps] = useState<LiveAgentStepItem[]>(initialStepsForMode);
  const [progress, setProgress] = useState(15);
  const [isAllDone, setIsAllDone] = useState(false);
  const [isWaitingLlmResponse, setIsWaitingLlmResponse] = useState(false);
  const [expandedStepId, setExpandedStepId] = useState<string | null>('step_sandbox');

  const startTimeRef = useRef<number>(0);
  const hasTriggeredCompleteRef = useRef(false);
  const agentFinishedSignalRef = useRef(false);
  const eventQueueRef = useRef<any[]>([]);

  useEffect(() => {
    const currentStep = liveSteps.find((s) => s.isCurrent);
    if (currentStep) {
      setExpandedStepId(currentStep.id);
    } else if (isAllDone) {
      setExpandedStepId(isAgentDisabled ? 'step_sandbox' : 'step_finalize');
    }
  }, [liveSteps, isAllDone, isAgentDisabled]);

  useEffect(() => {
    const stepsTemplate = isAgentDisabled
      ? INITIAL_PEDAGOGICAL_STEPS.slice(0, 1)
      : INITIAL_PEDAGOGICAL_STEPS;

    if (!isOpen) {
      setLiveSteps(stepsTemplate);
      setProgress(15);
      setIsAllDone(false);
      setIsWaitingLlmResponse(false);
      setExpandedStepId('step_sandbox');
      hasTriggeredCompleteRef.current = false;
      agentFinishedSignalRef.current = false;
      eventQueueRef.current = [];
      return;
    }

    startTimeRef.current = Date.now();
    agentFinishedSignalRef.current = isCompleted;

    setLiveSteps(stepsTemplate.map((s) => ({ ...s })));
    setProgress(18);
    setExpandedStepId('step_sandbox');

    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('session_token');
    if (token) {
      socketService.connect(token);
    }
  }, [isOpen, isAgentDisabled]);

  const applyLiveEventToUi = (event: any) => {
    if (!event || !event.step) return;

    if (event.step === 'SANDBOX_START') {
      setLiveSteps((prev) =>
        prev.map((s) =>
          s.id === 'step_sandbox'
            ? {
                ...s,
                isCurrent: true,
                isDone: false,
                description: 'Đang biên dịch mã nguồn và kiểm tra với các bộ dữ liệu kiểm thử...',
              }
            : s
        )
      );
      setProgress((p) => Math.max(p, 24));
      setExpandedStepId('step_sandbox');
    } else if (event.step === 'SANDBOX_DONE') {
      setLiveSteps((prev) =>
        prev.map((s) => {
          if (s.id === 'step_sandbox') {
            const isFull = event.score === 100;
            const verdictText = isFull
              ? 'Vượt qua toàn bộ kiểm thử'
              : event.verdict === 'COMPILATION_ERROR'
              ? 'Cần chỉnh sửa cú pháp biên dịch'
              : 'Chưa vượt qua toàn bộ kiểm thử';
            return {
              ...s,
              isDone: true,
              isCurrent: false,
              resultSnippet: `Kết quả: ${verdictText} • ${event.score ?? 0}/100 điểm (${event.passedCases ?? 0}/${event.totalCases ?? 0} bộ kiểm thử đúng).`,
            };
          }
          if (s.id === 'step_perception') {
            return {
              ...s,
              isCurrent: true,
              isDone: false,
              description: 'Đang phân tích cấu trúc mã nguồn, vị trí lỗi và biến đổi bài nộp...',
            };
          }
          return s;
        })
      );
      setProgress((p) => Math.max(p, 36));
      setExpandedStepId('step_perception');
    }

    else if (event.step === 'AGENT_START' || event.step === 'PERCEPTION_START') {
      setLiveSteps((prev) =>
        prev.map((s) => {
          if (s.id === 'step_sandbox' && !s.isDone) {
            return { ...s, isDone: true, isCurrent: false };
          }
          if (s.id === 'step_perception') {
            return {
              ...s,
              isCurrent: true,
              isDone: false,
              description:
                event.message ||
                'Đang phân tích cú pháp, đối chiếu thay đổi mã nguồn và kiểm tra tiến triển bài làm...',
            };
          }
          return s;
        })
      );
      setProgress((p) => Math.max(p, 42));
      setExpandedStepId('step_perception');
    } else if (event.step === 'OUTCOME_EVALUATED') {
      setLiveSteps((prev) =>
        prev.map((s) =>
          s.id === 'step_perception'
            ? {
                ...s,
                isCurrent: true,
                description:
                  event.message ||
                  'Đã đối chiếu tiến triển của bạn so với hướng dẫn ở lần nộp trước...',
              }
            : s
        )
      );
      setProgress((p) => Math.max(p, 46));
    } else if (event.step === 'PERCEPTION_DONE') {
      const snippet =
        event.message ||
        'Đã hoàn tất phân tích cấu trúc mã nguồn và xác định trọng tâm cần hỗ trợ.';
      setLiveSteps((prev) =>
        prev.map((s) => {
          if (s.id === 'step_sandbox') {
            return { ...s, isDone: true, isCurrent: false };
          }
          if (s.id === 'step_perception') {
            return {
              ...s,
              isDone: true,
              isCurrent: false,
              resultSnippet: snippet,
            };
          }
          if (s.id === 'step_memory') {
            return {
              ...s,
              isCurrent: true,
              isDone: false,
              description: 'Đang đồng bộ hồ sơ năng lực tích lũy và lịch sử rèn luyện của bạn...',
            };
          }
          return s;
        })
      );
      setProgress((p) => Math.max(p, 54));
      setExpandedStepId('step_memory');
    }

    else if (event.step === 'MEMORY_LOADED') {
      const mem = event.memoryDetails || {};
      const histCount = mem.historicalTotalSubmissions ?? 0;
      const mAfter = mem.masteryAfter ?? 50;
      const rAfter = mem.riskAfter ?? 45;
      const snippet =
        mem.profileSnippet
          ? `Đã đồng bộ ${histCount} bài lịch sử • ${mem.profileSnippet}`
          : event.message || `Đã đồng bộ hồ sơ năng lực (Thành thạo: ${mAfter}% • Rủi ro: ${rAfter}%).`;

      setLiveSteps((prev) =>
        prev.map((s) => {
          if (s.id === 'step_sandbox' || s.id === 'step_perception') {
            return {
              ...s,
              isDone: true,
              isCurrent: false,
              resultSnippet:
                s.resultSnippet ||
                (s.id === 'step_perception'
                  ? 'Đã hoàn tất phân tích cấu trúc mã nguồn và biến đổi bài nộp.'
                  : s.resultSnippet),
            };
          }
          if (s.id === 'step_memory') {
            return {
              ...s,
              isDone: true,
              isCurrent: false,
              resultSnippet: snippet,
            };
          }
          if (s.id === 'step_reasoning') {
            return {
              ...s,
              isCurrent: true,
              isDone: false,
              description: 'Đang đối chiếu yêu cầu đề bài và suy luận chiến lược hướng dẫn phù hợp...',
            };
          }
          return s;
        })
      );
      setProgress((p) => Math.max(p, 68));
      setExpandedStepId('step_reasoning');
    }

    else if (event.step === 'REASONING') {
      setIsWaitingLlmResponse(true);
      setLiveSteps((prev) =>
        prev.map((s) => {
          if (s.id === 'step_sandbox' || s.id === 'step_perception' || s.id === 'step_memory') {
            return { ...s, isDone: true, isCurrent: false };
          }
          if (s.id === 'step_reasoning' && !s.isDone) {
            return {
              ...s,
              isCurrent: true,
              isDone: false,
              description: 'Đang phân tích đa chiều kết quả bài làm, lịch sử lỗi và ngữ cảnh bài toán...',
            };
          }
          return s;
        })
      );
      setProgress((p) => Math.max(p, 74));
      setExpandedStepId('step_reasoning');
    } else if (event.step === 'TOOL_CALL' && event.toolName) {
      if (event.toolName === 'submit_pedagogical_plan') {
        setIsWaitingLlmResponse(true);
        setLiveSteps((prev) =>
          prev.map((s) => {
            if (s.id === 'step_reasoning') {
              return {
                ...s,
                isDone: true,
                isCurrent: false,
                resultSnippet:
                  s.resultSnippet ||
                  'Đã hoàn tất đối chiếu ngữ cảnh đề bài và lựa chọn phương pháp hỗ trợ tối ưu.',
              };
            }
            if (s.id === 'step_finalize') {
              return {
                ...s,
                isCurrent: true,
                isDone: false,
                description: getFriendlyToolCallDescription(event.toolName),
              };
            }
            return { ...s, isDone: true, isCurrent: false };
          })
        );
        setProgress((p) => Math.max(p, 90));
        setExpandedStepId('step_finalize');
      } else {
        const friendlyDesc = getFriendlyToolCallDescription(event.toolName);
        setLiveSteps((prev) =>
          prev.map((s) => {
            if (s.id === 'step_sandbox' || s.id === 'step_perception' || s.id === 'step_memory') {
              return { ...s, isDone: true, isCurrent: false };
            }
            if (s.id === 'step_reasoning') {
              return {
                ...s,
                isCurrent: true,
                isDone: false,
                description: friendlyDesc,
              };
            }
            return s;
          })
        );
        setProgress((p) => Math.max(p, 80));
        setExpandedStepId('step_reasoning');
      }
    } else if (event.step === 'TOOL_RESULT' && event.toolName) {
      const snippet = getFriendlyToolResultSnippet(event.toolName, event.toolResult);
      setLiveSteps((prev) =>
        prev.map((s) => {
          if (s.id === 'step_reasoning') {
            return {
              ...s,
              isCurrent: true,
              description: 'Đang tổng hợp dữ kiện để xây dựng nội dung hướng dẫn chi tiết...',
              resultSnippet: snippet,
            };
          }
          return s;
        })
      );
      setProgress((p) => Math.max(p, 85));
      setExpandedStepId('step_reasoning');
    }

    else if (event.step === 'PLAN_SUBMITTED' || event.step === 'AGENT_FALLBACK') {
      setIsWaitingLlmResponse(true);
      const summaryText =
        event.planSummary ||
        'Đã hoàn tất suy luận chiến lược. Đang khởi tạo không gian học tập và hoạt động tương tác...';

      setLiveSteps((prev) =>
        prev.map((s) => {
          if (s.id === 'step_reasoning') {
            return {
              ...s,
              isDone: true,
              isCurrent: false,
              resultSnippet:
                s.resultSnippet ||
                'Đã hoàn tất đối chiếu ngữ cảnh đề bài và lựa chọn phương pháp hỗ trợ phù hợp.',
            };
          }
          if (s.id === 'step_finalize') {
            return {
              ...s,
              isCurrent: true,
              isDone: false,
              description: summaryText,
            };
          }
          return { ...s, isDone: true, isCurrent: false };
        })
      );

      setProgress((p) => Math.max(p, 94));
      setExpandedStepId('step_finalize');
    } else if (event.step === 'DECISION_FINALIZED' || event.step === 'AGENT_COMPLETED') {
      agentFinishedSignalRef.current = true;
      setIsWaitingLlmResponse(false);
      const summaryText =
        event.planSummary || 'Đã chuẩn bị xong không gian hướng dẫn và hoạt động học tập phù hợp cho bạn.';

      setLiveSteps((prev) =>
        prev.map((s) =>
          s.id === 'step_finalize'
            ? {
                ...s,
                isDone: true,
                isCurrent: false,
                resultSnippet: summaryText,
              }
            : {
                ...s,
                isDone: true,
                isCurrent: false,
              }
        )
      );
      setProgress(100);
      setExpandedStepId('step_finalize');
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const dispatchInterval = setInterval(() => {
      if (eventQueueRef.current.length > 0) {
        const nextEvent = eventQueueRef.current.shift();
        applyLiveEventToUi(nextEvent);
      }
    }, 240);

    return () => clearInterval(dispatchInterval);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleAgentLiveEvent = (event: any) => {
      if (!event || !event.step) return;
      if (event.step === 'DECISION_FINALIZED' || event.step === 'AGENT_COMPLETED') {
        agentFinishedSignalRef.current = true;
      }
      eventQueueRef.current.push(event);
    };

    const handleAgentIntervention = () => {
      agentFinishedSignalRef.current = true;
    };

    const handleSubmissionUpdated = (data: any) => {
      if (data?.status === 'COMPLETED') {
        agentFinishedSignalRef.current = true;
      }
    };

    socketService.on('agent_live_event', handleAgentLiveEvent);
    socketService.on('agent_intervention', handleAgentIntervention);
    socketService.on('submission_updated', handleSubmissionUpdated);

    return () => {
      socketService.off('agent_live_event', handleAgentLiveEvent);
      socketService.off('agent_intervention', handleAgentIntervention);
      socketService.off('submission_updated', handleSubmissionUpdated);
    };
  }, [isOpen]);

  const isCompletedRef = useRef(isCompleted);
  useEffect(() => {
    isCompletedRef.current = isCompleted;
  }, [isCompleted]);

  useEffect(() => {
    if (!isOpen || hasTriggeredCompleteRef.current) return;

    const checkTimer = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const isQueueDrained = eventQueueRef.current.length === 0;

      const hasBackendReturnedData = agentFinishedSignalRef.current || isCompletedRef.current;
      const isSafetyTimeout = elapsed > 120000;

      const canComplete = isQueueDrained && (hasBackendReturnedData || isSafetyTimeout);

      if (canComplete) {
        hasTriggeredCompleteRef.current = true;
        setIsWaitingLlmResponse(false);
        setIsAllDone(true);
        setProgress(100);

        setLiveSteps((prev) =>
          prev.map((item) => ({ ...item, isDone: true, isCurrent: false }))
        );

        setTimeout(() => {
          onComplete?.();
        }, 1200);
      }
    }, 250);

    return () => clearInterval(checkTimer);
  }, [isOpen, onComplete]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fadeIn select-none">
      <div className="bg-white border border-orange-100/90 rounded-3xl p-6 sm:p-7 w-[440px] max-w-[94vw] h-[545px] shadow-2xl relative overflow-hidden text-center flex flex-col justify-between">
        
        <div className="absolute -top-10 -right-10 w-28 h-28 bg-orange-400/15 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-amber-400/15 rounded-full blur-2xl pointer-events-none" />

        <div className="shrink-0 space-y-3">
          <div className="relative mx-auto w-14 h-14 sm:w-16 sm:h-16">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-orange-400 via-amber-400 to-rose-400 blur-md opacity-40 animate-pulse" />
            <div className="relative w-full h-full rounded-2xl bg-gradient-to-tr from-orange-500 via-amber-500 to-rose-500 text-white flex items-center justify-center shadow-lg border border-white/30">
              <Sparkles className="w-7 h-7 sm:w-8 sm:h-8 text-white drop-shadow-sm animate-pulse" />
            </div>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 bg-orange-50 text-orange-700 border border-orange-200/80 rounded-full text-[11px] font-bold">
              <Sparkles className="w-3 h-3 text-orange-500" />
              <span>{badgeText}</span>
            </div>

            <h3 className="text-base sm:text-lg font-extrabold text-stone-900 tracking-tight leading-snug">
              {isAllDone ? 'Đã chuẩn bị xong hướng dẫn học tập!' : title}
            </h3>

            <p className="text-[11.5px] text-stone-500 font-medium px-2 h-4 overflow-hidden text-ellipsis whitespace-nowrap">
              {isAllDone
                ? 'Hệ thống đã chuẩn bị đầy đủ nhận xét và bài học gợi ý cho bạn.'
                : isWaitingLlmResponse
                ? 'Đang đúc kết nhận xét sư phạm và soạn gợi ý phù hợp nhất...'
                : 'Đang theo dõi và phân tích bài làm để đồng hành cùng bạn...'}
            </p>
          </div>

          <div className="space-y-1 pt-0.5">
            <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden border border-stone-200/70 p-0.5 shadow-inner">
              <div
                className="h-full bg-gradient-to-r from-orange-500 via-amber-500 to-emerald-500 rounded-full transition-all duration-500 ease-out"
                style={{ width: `${Math.round(progress)}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-[10.5px] text-stone-400 font-medium px-0.5">
              <span>Tiến độ phân tích</span>
              <span className="text-orange-600 font-bold">{Math.round(progress)}%</span>
            </div>
          </div>
        </div>

        <div className="shrink-0 flex flex-col justify-start gap-1.5 text-left h-[285px]">
          {liveSteps.map((step) => {
            const isExpanded = expandedStepId === step.id;

            return (
              <div
                key={step.id}
                className={`rounded-xl border transition-all duration-200 overflow-hidden ${
                  step.isCurrent
                    ? 'bg-orange-50/40 border-orange-200 shadow-2xs'
                    : step.isDone
                    ? 'bg-stone-50/70 border-stone-200/80 hover:bg-stone-50'
                    : 'bg-stone-50/25 border-stone-100 opacity-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedStepId(isExpanded ? null : step.id)}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="shrink-0 flex items-center justify-center w-4 h-4">
                      {step.isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 fill-emerald-50" />
                      ) : step.isCurrent ? (
                        <Loader2 className="w-3.5 h-3.5 text-orange-500 animate-spin" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-stone-300 block" />
                      )}
                    </div>

                    <span
                      className={`text-xs truncate ${
                        step.isCurrent
                          ? 'text-orange-950 font-bold'
                          : step.isDone
                          ? 'text-stone-800 font-semibold'
                          : 'text-stone-400 font-medium'
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>

                  <div className="shrink-0 text-stone-400">
                    <ChevronDown
                      className={`w-3.5 h-3.5 transform transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-orange-600' : ''
                      }`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-3 pb-2.5 pt-0.5 text-xs text-stone-600 space-y-1.5 border-t border-orange-100/60 bg-white/75 animate-fadeIn">
                    <p className="text-[11px] text-stone-500 leading-snug font-normal line-clamp-2">
                      {step.description}
                    </p>

                    {step.resultSnippet && (
                      <div className="p-1.5 bg-emerald-50/90 border border-emerald-200/80 rounded-lg text-[10.5px] text-emerald-900 flex items-start gap-1.5 leading-snug">
                        <Check className="w-3 h-3 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{step.resultSnippet}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

      </div>
    </div>
  );
};

export default AiSubmittingModal;
