import React, { useEffect, useState } from 'react';
import { Sparkles, ArrowRight, ArrowLeft, X, CheckCircle2, ShieldCheck, Zap } from 'lucide-react';

interface GamifiedSpotlightTourProps {
  step: number;
  totalSteps: number;
  targetId: string;
  title: string;
  description: string;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
}

export const GamifiedSpotlightTour: React.FC<GamifiedSpotlightTourProps> = ({
  step,
  totalSteps,
  targetId,
  title,
  description,
  onNext,
  onPrev,
  onSkip,
}) => {
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    const updatePosition = () => {
      const el = document.getElementById(targetId);
      if (el) {
        const rect = el.getBoundingClientRect();
        setTargetRect(rect);

        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        setTargetRect(null);
      }
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition);

    const timer = setTimeout(updatePosition, 300);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition);
      clearTimeout(timer);
    };
  }, [targetId, step]);

  if (step > totalSteps) return null;

  return (
    <div className="fixed inset-0 z-50 pointer-events-none select-none overflow-hidden animate-fadeIn">
      {targetRect ? (
        <div
          style={{
            top: `${Math.max(0, targetRect.top - 8)}px`,
            left: `${Math.max(0, targetRect.left - 8)}px`,
            width: `${targetRect.width + 16}px`,
            height: `${targetRect.height + 16}px`,
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.82)',
          }}
          className="absolute rounded-2xl border-2 border-orange-500 pointer-events-none"
        />
      ) : (
        <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-xs pointer-events-auto" />
      )}

      <div
        style={{
          top: targetRect ? `${Math.min(window.innerHeight - 240, Math.max(20, targetRect.bottom + 20))}px` : '50%',
          left: targetRect ? `${Math.min(window.innerHeight > 600 ? window.innerWidth - 440 : window.innerWidth - 320, Math.max(20, targetRect.left))}px` : '50%',
          transform: !targetRect ? 'translate(-50%, -50%)' : 'none',
        }}
        className="absolute z-50 pointer-events-auto w-full max-w-md bg-white border-2 border-orange-400 rounded-3xl p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-orange-500 text-white font-mono font-black text-xs flex items-center justify-center shadow-md">
              {step}/{totalSteps}
            </span>
            <span className="text-[10px] font-black uppercase tracking-wider text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
              <Zap className="w-3 h-3 text-orange-500" />
              <span>HƯỚNG DẪN AI AGENT</span>
            </span>
          </div>

          <button
            onClick={onSkip}
            className="text-stone-400 hover:text-stone-700 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-stone-100"
          >
            <span>Bỏ qua</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          <h4 className="text-sm font-black text-stone-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-orange-500 shrink-0" />
            <span>{title}</span>
          </h4>
          <p className="text-xs text-stone-600 leading-relaxed font-medium">
            {description}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1">
          {step > 1 ? (
            <button
              onClick={onPrev}
              className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl border border-stone-200 transition-all cursor-pointer flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại</span>
            </button>
          ) : (
            <div />
          )}

          <button
            onClick={onNext}
            className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 ml-auto"
          >
            <span>{step === totalSteps ? 'Hoàn tất & Làm bài' : 'Tiếp theo'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
