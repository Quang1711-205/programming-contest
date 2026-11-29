import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MinusCircle,
  Target,
  GitBranch,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Compass,
  Sparkles,
  Layers,
} from 'lucide-react';
import type { ActionDecision, ActionId, LearningEventDto } from '../types/agentWorkspace.types';

interface ActionDecisionMatrixProps {
  event: LearningEventDto;
  onJumpToAction?: (actionId: ActionId) => void;
}

const STRATEGY_LADDER_LEVELS = [
  {
    level: 0,
    code: 'L0',
    name: 'Tự chủ & Mở rộng',
    desc: 'Bài làm đạt chuẩn, mở thử thách tối ưu hóa',
  },
  {
    level: 1,
    code: 'L1',
    name: 'Gợi mở định hướng',
    desc: 'Chỉ dẫn vị trí lỗi để tự khám phá',
  },
  {
    level: 2,
    code: 'L2',
    name: 'Dẫn dắt Socratic',
    desc: 'Đặt câu hỏi gợi mở tư duy từng bước',
  },
  {
    level: 3,
    code: 'L3',
    name: 'Củng cố cốt lõi',
    desc: 'Ôn tập lý thuyết & kiểm tra trắc nghiệm',
  },
  {
    level: 4,
    code: 'L4',
    name: 'Can thiệp chuyên sâu',
    desc: 'Kết hợp lý thuyết, trắc nghiệm & ví dụ mẫu',
  },
];

export const ActionDecisionMatrix: React.FC<ActionDecisionMatrixProps> = ({
  event,
  onJumpToAction,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [showFullAuditMatrix, setShowFullAuditMatrix] = useState(false);

  const decisions: ActionDecision[] = event.decisions || [];
  const activeDecisions = decisions.filter((d) => d.status === 'active');
  const otherDecisions = decisions.filter((d) => d.status !== 'active');
  const currentLevel = Math.min(4, Math.max(0, Number(event.strategyLevel ?? 1)));

  const cleanPedagogicalText = (text?: string) => {
    if (!text) return '';
    return text
      .replace(/theo\s+(?:đúng\s+)?chỉ\s+thị\s+Guardrail/gi, 'theo nguyên tắc hỗ trợ từng bước')
      .replace(/Guardrail/gi, 'Hệ thống');
  };

  return (
    <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
            04
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide m-0">
                Thang Chiến lược Sư phạm (L0–L4) & Ma trận Quyết định A1–A6
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-indigo-100 text-indigo-900 border border-indigo-300">
                Mức hỗ trợ L{currentLevel}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                {activeDecisions.length} bước đề xuất
              </span>
            </div>
            <p className="text-xs text-stone-500 m-0 mt-0.5">
              Giải thích vì sao Hệ thống chọn lộ trình này và các bước bạn nên thực hiện tiếp theo
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-stone-200 transition"
        >
          <span>{expanded ? 'Thu gọn Chiến lược' : 'Mở rộng Chiến lược'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {expanded && (
        <div className="p-5 space-y-5 bg-stone-50/40">
          <>
          <div className="p-4 rounded-2xl bg-white border border-stone-200/90 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-indigo-600" />
                Mức độ đồng hành của Hệ thống ở lượt nộp này
              </span>
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-lg border border-indigo-200">
                Sự kiện #{event.eventIndex} · Mức L{currentLevel}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {STRATEGY_LADDER_LEVELS.map((step) => {
                const isCurrent = step.level === currentLevel;
                const isPassed = step.level < currentLevel;
                return (
                  <div
                    key={step.code}
                    className={`p-2.5 rounded-xl border transition-all flex flex-col justify-between gap-1 ${
                      isCurrent
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm ring-2 ring-indigo-300'
                        : isPassed
                          ? 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                          : 'bg-stone-50 border-stone-200/80 text-stone-500 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`px-1.5 py-0.5 rounded-md font-mono text-[10.5px] font-black ${
                          isCurrent
                            ? 'bg-white text-indigo-700'
                            : isPassed
                              ? 'bg-indigo-200/80 text-indigo-900'
                              : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {step.code}
                      </span>
                      {isCurrent && (
                        <span className="text-[9.5px] font-extrabold uppercase tracking-wider bg-indigo-500/80 px-1.5 py-0.5 rounded text-white">
                          Đang áp dụng
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-xs font-black mt-1 ${
                        isCurrent ? 'text-white' : 'text-stone-900'
                      }`}
                    >
                      {step.name}
                    </div>
                    <div
                      className={`text-[10.5px] leading-snug line-clamp-2 ${
                        isCurrent ? 'text-indigo-100 font-medium' : 'text-stone-500'
                      }`}
                    >
                      {step.desc}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/80 flex items-start gap-2.5">
                <GitBranch className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div className="text-xs text-stone-800 leading-relaxed">
                  <span className="font-black uppercase tracking-wider text-[10.5px] text-indigo-900 block">
                    Vì sao Hệ thống chọn hướng hỗ trợ này:
                  </span>
                  <span className="font-semibold">
                    {cleanPedagogicalText(
                      event.diagnosis.whyStrategyChanged || event.diagnosis.rationale,
                    )}
                  </span>
                </div>
              </div>

              {event.diagnosis.goal && (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-2.5">
                  <Target className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-950 leading-relaxed">
                    <span className="font-black uppercase tracking-wider text-[10.5px] text-emerald-800 block">
                      Mục tiêu cần đạt ở lần nộp tiếp theo:
                    </span>
                    <span className="font-bold">{event.diagnosis.goal}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Các bước hướng dẫn được thiết kế riêng cho bạn ({activeDecisions.length} bước)
              </span>

              {otherDecisions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowFullAuditMatrix((prev) => !prev)}
                  className="px-2.5 py-1 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Layers className="w-3.5 h-3.5 text-stone-500" />
                  <span>
                    {showFullAuditMatrix
                      ? 'Thu gọn các chiến lược không chọn'
                      : `Xem thêm ${otherDecisions.length} chiến lược Hệ thống đã cân nhắc`}
                  </span>
                  {showFullAuditMatrix ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            {activeDecisions.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {activeDecisions.map((dec, index) => (
                  <div
                    key={dec.actionId}
                    className="p-4 rounded-2xl border bg-emerald-50/70 border-emerald-300 shadow-2xs ring-1 ring-emerald-200/70 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 bg-emerald-600 text-white">
                            {dec.actionId}
                          </span>
                          <div className="min-w-0">
                            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
                              Bước đề xuất #{index + 1}
                            </span>
                            <h5 className="text-xs font-black text-stone-900 m-0 truncate" title={dec.title}>
                              {dec.title}
                            </h5>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 bg-emerald-600 text-white border-emerald-700">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Đề xuất</span>
                        </span>
                      </div>

                      <p className="text-xs text-stone-700 leading-relaxed m-0 font-medium">
                        {dec.reason}
                      </p>
                    </div>

                    {onJumpToAction && (
                      <div className="pt-2.5 border-t border-emerald-200/80 flex items-center justify-between">
                        <span className="text-[10.5px] font-bold text-emerald-900">
                          Sẵn sàng tương tác
                        </span>
                        <button
                          type="button"
                          onClick={() => onJumpToAction(dec.actionId)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer border-none transition shadow-2xs"
                        >
                          <span>Thực hiện ngay</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-white border border-stone-200 text-xs text-stone-600 font-medium">
                Bài làm đã đạt yêu cầu, hiện không cần kích hoạt can thiệp bắt buộc.
              </div>
            )}

            {showFullAuditMatrix && otherDecisions.length > 0 && (
              <div className="pt-3 border-t border-stone-200/80 space-y-2 animate-in fade-in duration-150">
                <span className="text-[11px] font-black uppercase tracking-wider text-stone-600 block">
                  Các phương án khác đã được Hệ thống cân nhắc trong lượt này:
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {otherDecisions.map((dec) => {
                    const isDeferred = dec.status === 'deferred';
                    return (
                      <div
                        key={dec.actionId}
                        className={`p-3 rounded-xl border flex flex-col justify-between space-y-1.5 ${
                          isDeferred
                            ? 'bg-amber-50/50 border-amber-200/90'
                            : 'bg-stone-50/80 border-stone-200/80 opacity-85'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-lg font-black text-[11px] flex items-center justify-center shrink-0 ${
                                isDeferred
                                  ? 'bg-amber-200 text-amber-950'
                                  : 'bg-stone-200 text-stone-700'
                              }`}
                            >
                              {dec.actionId}
                            </span>
                            <span className="text-xs font-bold text-stone-800 truncate">
                              {dec.title}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold border shrink-0 ${
                              isDeferred
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-stone-200/70 text-stone-600 border-stone-300'
                            }`}
                          >
                            {isDeferred ? (
                              <Clock className="w-3 h-3" />
                            ) : (
                              <MinusCircle className="w-3 h-3" />
                            )}
                            <span>{isDeferred ? 'Dự phòng bước sau' : 'Chưa cần dùng'}</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 leading-snug m-0">
                          {dec.reason}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          </>
        </div>
      )}
    </div>
  );
};
