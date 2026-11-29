import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Loader2,
  Terminal,
  Cpu,
  FileCheck2,
  Check,
} from 'lucide-react';
import { socketService } from '../../services/socket';

export interface PracticeJudgeStepItem {
  id: string;
  title: string;
  isDone: boolean;
  isCurrent: boolean;
  icon: any;
}

interface PracticeSubmittingModalProps {
  isOpen: boolean;
  isCompleted?: boolean;
  onComplete?: () => void;
  onClose?: () => void;
}

const INITIAL_PRACTICE_STEPS: PracticeJudgeStepItem[] = [
  {
    id: 'step_compile',
    title: 'Biên dịch mã nguồn',
    isDone: false,
    isCurrent: true,
    icon: Terminal,
  },
  {
    id: 'step_testcases',
    title: 'Thực thi & đối chiếu Test Cases',
    isDone: false,
    isCurrent: false,
    icon: Cpu,
  },
  {
    id: 'step_summary',
    title: 'Tổng hợp kết quả & nhận xét',
    isDone: false,
    isCurrent: false,
    icon: FileCheck2,
  },
];

export const PracticeSubmittingModal: React.FC<PracticeSubmittingModalProps> = ({
  isOpen,
  isCompleted = false,
  onComplete,
}) => {
  const [steps, setSteps] = useState<PracticeJudgeStepItem[]>(INITIAL_PRACTICE_STEPS);
  const [progress, setProgress] = useState(18);
  const [isAllDone, setIsAllDone] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const startTimeRef = useRef<number>(0);
  const hasTriggeredCompleteRef = useRef(false);
  const finishedSignalRef = useRef(false);
  const isCompletedRef = useRef(isCompleted);

  useEffect(() => {
    isCompletedRef.current = isCompleted;
    if (isCompleted) {
      finishedSignalRef.current = true;
    }
  }, [isCompleted]);

  useEffect(() => {
    if (!isOpen) {
      setSteps(INITIAL_PRACTICE_STEPS.map((s) => ({ ...s })));
      setProgress(18);
      setIsAllDone(false);
      setElapsedMs(0);
      hasTriggeredCompleteRef.current = false;
      finishedSignalRef.current = false;
      return;
    }

    startTimeRef.current = Date.now();
    finishedSignalRef.current = isCompleted;
    setSteps(INITIAL_PRACTICE_STEPS.map((s) => ({ ...s })));
    setProgress(22);
    setElapsedMs(0);

    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('session_token');
    if (token) {
      socketService.connect(token);
    }

    const stepTimer = setTimeout(() => {
      setSteps((prev) =>
        prev.map((s) => {
          if (s.id === 'step_compile' && !s.isDone) {
            return { ...s, isDone: true, isCurrent: false };
          }
          if (s.id === 'step_testcases' && !s.isDone && !s.isCurrent) {
            return { ...s, isCurrent: true };
          }
          return s;
        }),
      );
      setProgress((p) => Math.max(p, 52));
    }, 480);

    return () => clearTimeout(stepTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || isAllDone) return;

    const clockInterval = setInterval(() => {
      const diff = Date.now() - startTimeRef.current;
      setElapsedMs(diff);
      setProgress((prev) => {
        if (prev >= 92) return prev;
        return Math.min(92, prev + 0.6);
      });
    }, 100);

    return () => clearInterval(clockInterval);
  }, [isOpen, isAllDone]);

  useEffect(() => {
    if (!isOpen) return;

    const handleLiveEvent = (event: any) => {
      if (!event || !event.step) return;

      if (event.step === 'SANDBOX_START') {
        setSteps((prev) =>
          prev.map((s) =>
            s.id === 'step_compile'
              ? { ...s, isCurrent: true, isDone: false }
              : s,
          ),
        );
        setProgress((p) => Math.max(p, 30));
      } else if (event.step === 'SANDBOX_DONE' || event.step === 'AI_FEEDBACK_START') {
        setSteps((prev) =>
          prev.map((s) => {
            if (s.id === 'step_compile' || s.id === 'step_testcases') {
              return { ...s, isDone: true, isCurrent: false };
            }
            if (s.id === 'step_summary') {
              return { ...s, isCurrent: true, isDone: false };
            }
            return s;
          }),
        );
        setProgress((p) => Math.max(p, 80));
      } else if (
        event.step === 'AI_FEEDBACK_DONE' ||
        event.step === 'DECISION_FINALIZED' ||
        event.step === 'AGENT_COMPLETED'
      ) {
        finishedSignalRef.current = true;
        setSteps((prev) =>
          prev.map((s) => ({
            ...s,
            isDone: true,
            isCurrent: false,
          })),
        );
        setProgress(100);
      }
    };

    const handleSubmissionUpdated = (data: any) => {
      if (data?.status === 'COMPLETED' || data?.status === 'FAILED') {
        finishedSignalRef.current = true;
      }
    };

    socketService.on('agent_live_event', handleLiveEvent);
    socketService.on('submission_updated', handleSubmissionUpdated);

    return () => {
      socketService.off('agent_live_event', handleLiveEvent);
      socketService.off('submission_updated', handleSubmissionUpdated);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || hasTriggeredCompleteRef.current) return;

    const timer = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const isReady = isCompletedRef.current || (finishedSignalRef.current && elapsed > 280);
      const isSafetyTimeout = elapsed > 45000;

      if (isReady || isSafetyTimeout) {
        hasTriggeredCompleteRef.current = true;
        setIsAllDone(true);
        setProgress(100);
        setSteps((prev) =>
          prev.map((item) => ({
            ...item,
            isDone: true,
            isCurrent: false,
          })),
        );

        setTimeout(() => {
          onComplete?.();
        }, 280);
      }
    }, 100);

    return () => clearInterval(timer);
  }, [isOpen, onComplete]);

  if (!isOpen) return null;

  const formattedSeconds = `${(elapsedMs / 1000).toFixed(1)}s`;

  return (
    <div className="fixed inset-0 bg-stone-900/30 backdrop-blur-[2px] z-50 flex items-center justify-center p-4 animate-fadeIn select-none font-sans">
      <style>{`
        @keyframes practiceProgressShimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(220%); }
        }
        .practice-shimmer-bar::after {
          content: '';
          position: absolute;
          inset: 0;
          width: 45%;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55), transparent);
          animation: practiceProgressShimmer 1.35s infinite ease-in-out;
        }
      `}</style>

      <div className="bg-white border border-stone-200/90 ring-1 ring-stone-950/5 rounded-2xl p-5 w-[390px] max-w-[92vw] shadow-2xl relative overflow-hidden space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative flex items-center justify-center w-5 h-5 shrink-0">
                {isAllDone ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : (
                  <>
                    <span className="absolute inset-0 rounded-full bg-orange-500/20 animate-ping" />
                    <span className="relative w-2.5 h-2.5 rounded-full bg-orange-500" />
                  </>
                )}
              </div>
              <h3 className="text-[14.5px] font-extrabold text-stone-900 tracking-tight truncate">
                {isAllDone ? 'Chấm bài hoàn tất' : 'Đang chấm điểm bài nộp'}
              </h3>
            </div>

            <div className="flex items-center gap-2 shrink-0 font-mono">
              <span className="text-[11px] font-semibold text-stone-400">
                {formattedSeconds}
              </span>
              <span
                className={`text-xs font-extrabold px-2 py-0.5 rounded-md border ${
                  isAllDone
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-orange-50 text-orange-600 border-orange-200/80'
                }`}
              >
                {Math.round(progress)}%
              </span>
            </div>
          </div>

          <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
            <div
              className={`relative h-full overflow-hidden rounded-full transition-all duration-200 ease-out ${
                isAllDone
                  ? 'bg-emerald-500'
                  : 'bg-gradient-to-r from-orange-500 to-amber-500 practice-shimmer-bar'
              }`}
              style={{ width: `${Math.round(progress)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-stone-200/80 bg-stone-50/40 divide-y divide-stone-200/60 overflow-hidden">
          {steps.map((step, index) => {
            const StepIcon = step.icon;
            return (
              <div
                key={step.id}
                className={`relative px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors duration-200 ${
                  step.isCurrent
                    ? 'bg-orange-50/65'
                    : step.isDone
                      ? 'bg-white'
                      : 'bg-stone-50/40 opacity-50'
                }`}
              >
                {step.isCurrent && (
                  <span className="absolute left-0 top-0 bottom-0 w-1 bg-orange-500" />
                )}

                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`shrink-0 w-6 h-6 rounded-lg flex items-center justify-center transition-all ${
                      step.isDone
                        ? 'bg-emerald-500 text-white shadow-2xs'
                        : step.isCurrent
                          ? 'bg-orange-100/90 text-orange-600 border border-orange-200'
                          : 'bg-stone-100 text-stone-400 border border-stone-200/70'
                    }`}
                  >
                    {step.isDone ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                    ) : step.isCurrent ? (
                      <Loader2 className="w-3.5 h-3.5 text-orange-600 animate-spin" />
                    ) : (
                      <StepIcon className="w-3.5 h-3.5 text-stone-400" />
                    )}
                  </div>

                  <span
                    className={`text-xs truncate ${
                      step.isCurrent
                        ? 'text-stone-950 font-bold'
                        : step.isDone
                          ? 'text-stone-700 font-semibold'
                          : 'text-stone-400 font-medium'
                    }`}
                  >
                    {step.title}
                  </span>
                </div>

                <span
                  className={`font-mono text-[10.5px] font-bold shrink-0 ${
                    step.isDone
                      ? 'text-emerald-600'
                      : step.isCurrent
                        ? 'text-orange-600'
                        : 'text-stone-300'
                  }`}
                >
                  0{index + 1}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default PracticeSubmittingModal;
