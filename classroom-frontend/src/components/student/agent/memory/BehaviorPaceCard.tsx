import React from 'react';
import { Clock, Zap, Timer, History, Calendar, Compass } from 'lucide-react';
import type { LivingMemoryDto } from '../types/agentWorkspace.types';

interface BehaviorPaceCardProps {
  data: LivingMemoryDto['behaviorAndPace'];
}

export const BehaviorPaceCard: React.FC<BehaviorPaceCardProps> = ({ data }) => {
  const m = data.observedMetrics;
  const curSec = m.currentDurationSec ?? 0;
  const histAvgSec = m.historicalAvgDurationSec ?? 180;
  const consecAttempts = m.consecutiveAttemptsOnProblem ?? 1;

  const isRepeatedRapidRetry =
    curSec <= 25 && consecAttempts >= 3 && (histAvgSec <= 0 || curSec < histAvgSec * 0.35);

  const paceProfile =
    curSec <= 25
      ? isRepeatedRapidRetry
        ? {
            zoneIndex: 0,
            badge: 'Nộp nhanh liên tiếp',
            badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
            statusTitle: 'Chỉnh sửa & Gửi bài liên tục',
            actionTip:
              'Bạn vừa chỉnh sửa và nộp lại khá nhanh qua nhiều lượt; hãy thử chạy bộ test biên trước khi gửi.',
          }
        : {
            zoneIndex: 0,
            badge: 'Tốc độ nhanh',
            badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
            statusTitle: 'Thao tác & Hoàn thiện nhanh',
            actionTip:
              'Thời gian thực hiện ngắn; hãy đảm bảo bạn đã kiểm tra kỹ các ràng buộc dữ liệu của đề bài.',
          }
      : curSec <= 600
        ? {
            zoneIndex: 1,
            badge: 'Nhịp độ cân bằng',
            badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
            statusTitle: 'Thời gian phân tích & kiểm thử ổn định',
            actionTip: 'Duy trì nhịp độ đọc kỹ yêu cầu đề và tự kiểm thử với các trường hợp mẫu.',
          }
        : {
            zoneIndex: 2,
            badge: 'Ngẫm nghĩ sâu',
            badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
            statusTitle: 'Đầu tư thời gian thiết kế giải thuật',
            actionTip: 'Nếu gặp vướng mắc lâu, bạn có thể mở từng gợi ý dẫn dắt để tháo gỡ dần.',
          };

  return (
    <div className="bg-white rounded-2xl border border-stone-200/90 p-4 shadow-2xs flex flex-col justify-between space-y-3.5">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">
                Trụ cột 3 · Số liệu quan sát thực tế
              </span>
              <h4 className="text-xs sm:text-sm font-black text-stone-900 m-0 truncate" title={paceProfile.statusTitle}>
                {paceProfile.statusTitle}
              </h4>
            </div>
          </div>
          <span
            className={`text-[10px] font-black px-2 py-0.5 rounded-full border shrink-0 ${paceProfile.badgeClass}`}
          >
            {paceProfile.badge}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-stone-50/90 border border-stone-200/80 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[11px] font-black uppercase tracking-wide text-stone-700 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              Thời gian thực hiện lượt này
            </span>
            <span className="font-mono text-xs font-black text-stone-900">
              {m.currentDurationFormatted}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 pt-0.5">
            <div
              className={`h-2 rounded-l-full transition-all ${
                paceProfile.zoneIndex === 0
                  ? isRepeatedRapidRetry
                    ? 'bg-amber-500 ring-2 ring-amber-300'
                    : 'bg-sky-500 ring-2 ring-sky-300'
                  : 'bg-stone-200'
              }`}
            />
            <div
              className={`h-2 transition-all ${
                paceProfile.zoneIndex === 1 ? 'bg-emerald-500 ring-2 ring-emerald-300' : 'bg-stone-200'
              }`}
            />
            <div
              className={`h-2 rounded-r-full transition-all ${
                paceProfile.zoneIndex === 2 ? 'bg-indigo-500 ring-2 ring-indigo-300' : 'bg-stone-200'
              }`}
            />
          </div>

          <div className="grid grid-cols-3 text-[9.5px] font-bold text-stone-400">
            <span className={paceProfile.zoneIndex === 0 ? 'text-stone-900 font-black' : ''}>
              Ngắn (&lt;30s)
            </span>
            <span
              className={`text-center ${
                paceProfile.zoneIndex === 1 ? 'text-emerald-800 font-black' : ''
              }`}
            >
              Cân bằng (30s–10p)
            </span>
            <span
              className={`text-right ${
                paceProfile.zoneIndex === 2 ? 'text-indigo-800 font-black' : ''
              }`}
            >
              Chuyên sâu (&gt;10p)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 rounded-xl bg-amber-50/50 border border-amber-200/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
              <Timer className="w-3 h-3 text-amber-600" />
              Lần nộp này
            </span>
            <div className="mt-1 font-mono text-sm font-black text-stone-900">
              {m.currentDurationFormatted}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1">
              <History className="w-3 h-3 text-stone-400" />
              Trung bình lịch sử
            </span>
            <div className="mt-1 font-mono text-sm font-black text-stone-800">
              {m.historicalAvgDurationFormatted}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
              Biên độ 5 bài gần nhất
            </span>
            <div className="mt-1 font-mono text-xs font-extrabold text-stone-800 truncate" title={m.recent5RangeFormatted}>
              {m.recent5RangeFormatted}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-stone-400" />
              Cường độ rèn luyện
            </span>
            <div className="mt-1 font-mono text-xs font-black text-amber-900">
              ~{m.submissionsPerDayAvg} bài/ngày
            </div>
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-stone-100 flex items-start gap-2 text-xs">
        <Compass className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-stone-700 font-semibold leading-snug line-clamp-2">
          <span className="font-black text-amber-950">Gợi ý nhịp độ: </span>
          {data.agentInference || paceProfile.actionTip}
        </div>
      </div>
    </div>
  );
};
