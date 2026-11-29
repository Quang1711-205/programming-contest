import React, { useState, useMemo } from 'react';
import {
  History,
  CheckCircle2,
  Clock,
  ArrowRight,
  Filter,
  Database,
  PlayCircle,
  Eye,
} from 'lucide-react';
import type { LearningEventDto } from '../types/agentWorkspace.types';

interface LearningActivityHistoryProps {
  events: LearningEventDto[];
  selectedEventId: string;
  onSelectEvent: (eventId: string) => void;
}

type FilterMode = 'ALL' | 'IN_PROGRESS' | 'SOCRATIC' | 'QUIZ' | 'CHALLENGE';

export const LearningActivityHistory: React.FC<LearningActivityHistoryProps> = ({
  events,
  selectedEventId,
  onSelectEvent,
}) => {
  const [filter, setFilter] = useState<FilterMode>('ALL');

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} · ${String(
        d.getDate(),
      ).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    } catch {
      return '';
    }
  };

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (filter === 'ALL') return true;
      if (filter === 'IN_PROGRESS') {
        return ev.activities.some((a) => a.status === 'pending' || a.status === 'in_progress');
      }
      if (filter === 'SOCRATIC') {
        return ev.activities.some((a) => a.actionId === 'A3');
      }
      if (filter === 'QUIZ') {
        return ev.activities.some((a) => a.actionId === 'A4');
      }
      if (filter === 'CHALLENGE') {
        return ev.activities.some((a) => a.actionId === 'A6');
      }
      return true;
    });
  }, [events, filter]);

  return (
    <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-stone-900 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
            <History className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-stone-900 uppercase tracking-wide m-0">
                Nhật Ký Sự Kiện & Khôi Phục Hoạt Động Học Tập
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-700 border border-stone-200">
                {events.length} sự kiện đã lưu
              </span>
            </div>
            <p className="text-xs text-stone-500 m-0 mt-0.5">
              Chọn bất kỳ sự kiện nào bên dưới để mở lại Không gian Học tập tại thời điểm đó và tiếp tục câu hỏi/Quiz còn dang dở
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Filter className="w-3.5 h-3.5 text-stone-400 mr-1" />
          {[
            { key: 'ALL', label: 'Tất cả' },
            { key: 'IN_PROGRESS', label: 'Chưa hoàn thành' },
            { key: 'SOCRATIC', label: 'Hỏi đáp (A3)' },
            { key: 'QUIZ', label: 'Quiz (A4)' },
            { key: 'CHALLENGE', label: 'Thử thách (A6)' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key as FilterMode)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition ${
                filter === tab.key
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 bg-stone-50/40">
        {filteredEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500 font-medium">
            Không có sự kiện nào khớp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredEvents.map((ev) => {
              const isSelected = ev.id === selectedEventId;
              const isLatest = events[0]?.id === ev.id;
              const totalActs = ev.activities.length;
              const completedActs = ev.activities.filter(
                (a) => a.status === 'completed' || a.status === 'answered',
              ).length;
              const hasUnfinished = totalActs > completedActs;
              const snap = ev.memorySnapshot?.skillMastery;

              return (
                <div
                  key={ev.id}
                  onClick={() => onSelectEvent(ev.id)}
                  className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isSelected
                      ? 'bg-indigo-50/70 border-indigo-400 ring-2 ring-indigo-500/15 shadow-xs'
                      : 'bg-white border-stone-200/90 hover:border-indigo-300 hover:shadow-2xs'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0 lg:w-4/12">
                    <span className="px-2.5 py-1 rounded-xl bg-stone-900 text-white font-mono text-xs font-black shrink-0">
                      #{ev.eventIndex}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h5 className="text-xs sm:text-sm font-black text-stone-900 m-0 truncate">
                          {ev.problemTitle}
                        </h5>
                        {isLatest && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black border border-indigo-200">
                            Mới nhất
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-stone-500 font-medium block mt-0.5">
                        {formatDate(ev.createdAt)} · {ev.skillTag}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap lg:w-3/12">
                    <span
                      className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-black border ${
                        ev.verdict === 'AC' || ev.verdict === 'ACCEPTED'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-rose-100 text-rose-800 border-rose-300'
                      }`}
                    >
                      {ev.verdict} ({ev.passedCases}/{ev.totalCases})
                    </span>

                    {snap && (
                      <span className="px-2.5 py-1 rounded-lg bg-stone-100 border border-stone-200 text-[11px] font-mono font-bold text-stone-700 flex items-center gap-1">
                        <Database className="w-3 h-3 text-indigo-500" />
                        M: {snap.masteryAfter}% · R: {snap.riskAfter}%
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap lg:w-3/12">
                    {ev.activities.length === 0 ? (
                      ev.hasAgentAnalysis === false ? (
                        <span className="text-[11px] text-stone-500 font-semibold">
                          Đã đồng bộ lịch sử (Không có dữ liệu AI Agent)
                        </span>
                      ) : ev.verdict === 'AC' || ev.verdict === 'ACCEPTED' ? (
                        <span className="text-[11px] text-emerald-700 font-bold">
                          Hoàn thành tốt (Không cần can thiệp)
                        </span>
                      ) : (
                        <span className="text-[11px] text-stone-500 font-semibold">
                          Không có hoạt động được mở
                        </span>
                      )
                    ) : (
                      [...ev.activities]
                        .sort((a, b) => {
                          const ACTION_ORDER: Record<string, number> = {
                            A1: 1,
                            A2: 2,
                            A3: 3,
                            A4: 4,
                            A5: 5,
                            A6: 6,
                          };
                          return (ACTION_ORDER[a.actionId] ?? 99) - (ACTION_ORDER[b.actionId] ?? 99);
                        })
                        .map((a) => {
                          const isDone = a.status === 'completed' || a.status === 'answered';
                          return (
                            <span
                              key={a.id}
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                                isDone
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-stone-100 text-stone-700 border-stone-200'
                              }`}
                              title={`${a.title} (${a.progressSummary})`}
                            >
                              {a.actionId} {isDone ? '✓' : ''}
                            </span>
                          );
                        })
                    )}
                  </div>

                  <div className="flex items-center justify-between lg:justify-end gap-3 lg:w-2/12 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${
                        hasUnfinished ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {hasUnfinished ? (
                        <>
                          <Clock className="w-3.5 h-3.5" />
                          <span>
                            {completedActs}/{totalActs}
                          </span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {completedActs}/{totalActs}
                          </span>
                        </>
                      )}
                    </span>

                    <span className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-black flex items-center gap-1 transition">
                      {isSelected ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Đang mở</span>
                        </>
                      ) : hasUnfinished ? (
                        <>
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Làm tiếp</span>
                        </>
                      ) : (
                        <>
                          <span>Xem lại</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
