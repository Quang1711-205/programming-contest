import React, { useState } from 'react';
import {
  Database,
  ChevronDown,
  ChevronUp,
  History,
  RotateCcw,
  TrendingUp,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Clock,
  Flag,
} from 'lucide-react';
import type { LivingMemoryDto, LearningEventDto } from '../types/agentWorkspace.types';
import { SkillMasteryCard } from './SkillMasteryCard';
import { LearningStyleCard } from './LearningStyleCard';
import { BehaviorPaceCard } from './BehaviorPaceCard';

interface LivingMemoryPanelProps {
  memory: LivingMemoryDto;
  isHistoricalSnapshot: boolean;
  historicalEventIndex?: number;
  onReturnToLatest?: () => void;
  events?: LearningEventDto[];
  selectedEventId?: string;
  onSelectEvent?: (eventId: string) => void;
}

export const LivingMemoryPanel: React.FC<LivingMemoryPanelProps> = ({
  memory,
  isHistoricalSnapshot,
  historicalEventIndex,
  onReturnToLatest,
  events = [],
  selectedEventId,
  onSelectEvent,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showMemoryExplorer, setShowMemoryExplorer] = useState(false);

  const trajectoryEvents = [...events].slice(0, 6).reverse();
  const activeEvent = events.find((e) => e.id === selectedEventId) || events[0];

  const getShortVerdict = (v?: string) => {
    const u = (v || '').toUpperCase();
    if (u.includes('ACCEPT') || u === 'AC')
      return { code: 'AC', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
    if (u.includes('TIME_LIMIT') || u === 'TLE')
      return { code: 'TLE', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    if (u.includes('COMPIL') || u === 'CE')
      return { code: 'CE', cls: 'bg-rose-100 text-rose-900 border-rose-300' };
    if (u.includes('RUNTIME') || u === 'RE')
      return { code: 'RE', cls: 'bg-purple-100 text-purple-900 border-purple-300' };
    return { code: 'WA', cls: 'bg-orange-100 text-orange-900 border-orange-300' };
  };

  const verdictUpper = (activeEvent?.verdict || memory.skillMastery.eventPerformanceLabel || '').toUpperCase();
  const isCompileError = verdictUpper.includes('COMPIL') || verdictUpper === 'CE';
  const isAc = verdictUpper.includes('ACCEPT') || verdictUpper === 'AC';
  const isTle = verdictUpper.includes('TIME_LIMIT') || verdictUpper === 'TLE';
  const passedCases = activeEvent?.passedCases ?? 0;
  const totalCases = activeEvent?.totalCases ?? 0;

  const milestones = [
    {
      step: 1,
      title: 'Khắc phục lỗi cú pháp & biên dịch',
      status: isCompileError ? ('in_progress' as const) : ('completed' as const),
      statusLabel: isCompileError ? 'Đang thực hiện' : 'Hoàn thành',
      desc: isCompileError
        ? 'Hoàn thiện cấu trúc chương trình và sửa lỗi cú pháp để biên dịch thành công.'
        : 'Đã vượt qua bước kiểm tra cú pháp và thực thi được chương trình.',
    },
    {
      step: 2,
      title: 'Vượt qua bộ kiểm thử cơ bản',
      status: isCompileError
        ? ('upcoming' as const)
        : isAc
          ? ('completed' as const)
          : ('in_progress' as const),
      statusLabel: isCompileError ? 'Tiếp theo' : isAc ? 'Hoàn thành' : 'Đang thực hiện',
      desc: isCompileError
        ? 'Kiểm tra tính đúng đắn của thuật toán với các bộ dữ liệu đầu vào chuẩn.'
        : isAc
          ? `Đã vượt qua toàn bộ ${totalCases > 0 ? `${totalCases}/${totalCases}` : ''} bộ kiểm thử của bài toán.`
          : totalCases > 0
            ? `Đạt ${passedCases}/${totalCases} bộ kiểm thử. Còn ${Math.max(1, totalCases - passedCases)} trường hợp cần xử lý.`
            : 'Đang đối chiếu kết quả đầu ra với các bộ kiểm thử của bài toán.',
    },
    {
      step: 3,
      title: 'Tối ưu thuật toán & trường hợp biên',
      status: isAc
        ? ('completed' as const)
        : !isCompileError && (isTle || passedCases > 0)
          ? ('in_progress' as const)
          : ('upcoming' as const),
      statusLabel: isAc
        ? 'Hoàn thành'
        : !isCompileError && (isTle || passedCases > 0)
          ? 'Trọng tâm hiện tại'
          : 'Đích đến',
      desc: isAc
        ? 'Chương trình đã đạt độ chính xác và hiệu năng thời gian tối ưu.'
        : isTle
          ? 'Tập trung giảm độ phức tạp vòng lặp và xử lý giới hạn thời gian thực thi (TLE).'
          : 'Kiểm soát các giá trị biên đặc biệt và tối ưu độ phức tạp thuật toán.',
    },
  ];

  return (
    <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xs overflow-hidden">
      {isHistoricalSnapshot && (
        <div className="bg-amber-50 border-b border-amber-200 px-5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-amber-950 font-bold">
            <History className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Đang xem <strong>Trạng thái Bộ nhớ (Snapshot)</strong> tại thời điểm{' '}
              <strong>Sự kiện #{historicalEventIndex}</strong>.
            </span>
          </div>
          {onReturnToLatest && (
            <button
              type="button"
              onClick={onReturnToLatest}
              className="px-3 py-1 rounded-xl bg-amber-900 hover:bg-amber-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer border-none transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Quay về Trạng thái Hiện tại</span>
            </button>
          )}
        </div>
      )}

      <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
            05
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide m-0">
                Chi tiết Hồ sơ 3 Trụ cột & Nhật ký Phiên bản Bộ nhớ Sống
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Database className="w-3 h-3 text-emerald-600" />
                {memory.syncedHistoricalCount} bài lịch sử + 1 sự kiện mới
              </span>
            </div>
            <p className="text-xs text-stone-500 m-0 mt-0.5">
              Đào sâu chi tiết: Năng lực đã kiểm chứng qua bài tập · Suy luận xác suất của AI · Số liệu quan sát thực tế
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-indigo-200 transition"
        >
          <span>{expanded ? 'Thu gọn Chi tiết 3 Trụ cột' : 'Mở rộng Chi tiết 3 Trụ cột'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {expanded && (
        <div className="p-5 bg-stone-50/50 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            <SkillMasteryCard data={memory.skillMastery} />
            <LearningStyleCard data={memory.learningStyle} />
            <BehaviorPaceCard data={memory.behaviorAndPace} />
          </div>

          <div className="p-4 rounded-2xl bg-white border border-stone-200/90 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Flag className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-black uppercase tracking-wider text-stone-800">
                  Hành trình chinh phục kỹ năng ({memory.skillMastery.skillTag})
                </span>
              </div>

              {trajectoryEvents.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowMemoryExplorer((prev) => !prev)}
                  className="px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                  <span>
                    {showMemoryExplorer
                      ? 'Ẩn chi tiết lịch sử bộ nhớ'
                      : `Khám phá lịch sử bộ nhớ (${trajectoryEvents.length} sự kiện · v${memory.version})`}
                  </span>
                  {showMemoryExplorer ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {milestones.map((ms) => {
                const isDone = ms.status === 'completed';
                const isCurrent = ms.status === 'in_progress';

                return (
                  <div
                    key={ms.step}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-2 ${isDone
                      ? 'bg-emerald-50/60 border-emerald-200/90'
                      : isCurrent
                        ? 'bg-indigo-50/70 border-indigo-300 ring-1 ring-indigo-200 shadow-2xs'
                        : 'bg-stone-50/70 border-stone-200/80 opacity-80'
                      }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-stone-900 flex items-center gap-1.5">
                          <span
                            className={`w-5 h-5 rounded-lg text-[10.5px] font-black flex items-center justify-center shrink-0 ${isDone
                              ? 'bg-emerald-600 text-white'
                              : isCurrent
                                ? 'bg-indigo-600 text-white'
                                : 'bg-stone-200 text-stone-700'
                              }`}
                          >
                            {ms.step}
                          </span>
                          <span>{ms.title}</span>
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${isDone
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : isCurrent
                              ? 'bg-indigo-600 text-white border-indigo-700'
                              : 'bg-stone-200/80 text-stone-600 border-stone-300'
                            }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : isCurrent ? (
                            <Sparkles className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{ms.statusLabel}</span>
                        </span>
                      </div>

                      <p className="text-xs text-stone-700 leading-snug m-0 font-medium">
                        {ms.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {showMemoryExplorer && trajectoryEvents.length > 1 && (
              <div className="pt-3 border-t border-stone-200/80 space-y-2.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-black uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-indigo-600" />
                    Lịch sử biến đổi trạng thái qua {trajectoryEvents.length} sự kiện gần nhất
                  </span>
                  <span className="text-[11px] text-stone-500 font-medium">
                    Bấm vào một sự kiện để xem lại Snapshot bộ nhớ tại thời điểm đó
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {trajectoryEvents.map((ev, idx) => {
                    const snap = ev.memorySnapshot?.skillMastery;
                    const mVal = Math.round((snap?.masteryAfter ?? 50) * 10) / 10;
                    const rVal = Math.round((snap?.riskAfter ?? 45) * 10) / 10;
                    const vBadge = getShortVerdict(ev.verdict);
                    const isSelected = selectedEventId === ev.id;
                    const isNewest = idx === trajectoryEvents.length - 1;

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onSelectEvent?.(ev.id)}
                        className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${isSelected
                          ? 'bg-indigo-50/90 border-indigo-500 ring-2 ring-indigo-300/60 shadow-2xs'
                          : 'bg-stone-50/70 hover:bg-stone-100/80 border-stone-200/90'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-black text-stone-900 flex items-center gap-1">
                            <span>Sự kiện #{ev.eventIndex}</span>
                            {isNewest && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-indigo-600 inline-block"
                                title="Mới nhất"
                              />
                            )}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9.5px] font-mono font-black border ${vBadge.cls}`}
                          >
                            {vBadge.code}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-stone-500 font-sans font-semibold">Thành thạo:</span>
                            <span className="font-black text-indigo-900">{mVal}%</span>
                          </div>
                          <div className="w-full h-1 bg-stone-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-indigo-500 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(5, mVal))}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between text-[10px] font-mono pt-0.5">
                            <span className="text-stone-500 font-sans font-semibold">Nguy cơ lặp:</span>
                            <span className="font-bold text-rose-700">{rVal}%</span>
                          </div>
                        </div>

                        {idx < trajectoryEvents.length - 1 && (
                          <ArrowRight className="hidden lg:block w-3 h-3 text-stone-300 absolute -right-2 top-1/2 -translate-y-1/2 z-10" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
