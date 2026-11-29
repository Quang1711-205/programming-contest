import React, { useState } from 'react';
import { Zap, Info, Check, X, ShieldAlert, Clock, ArrowRight, Award, Sparkles, History } from 'lucide-react';
import type { ChallengeStatus } from '../../../services/personalizationService';
import { ChallengeHistoryModal } from './ChallengeHistoryModal';

interface ChallengeNotificationProps {
  status: ChallengeStatus | null;
  lessonId: string;
  lessonTitle: string;
  onOpenTest: () => void;
}

export const ChallengeNotification: React.FC<ChallengeNotificationProps> = ({
  status,
  lessonId,
  lessonTitle,
  onOpenTest,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  if (!status || !status.hasTest) return null;

  const formatCooldown = (secs: number) => {
    const hours = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const remainingSecs = Math.floor(secs % 60);
    if (hours > 0) return `${hours} giờ ${mins} phút`;
    if (mins > 0) return `${mins} phút ${remainingSecs} giây`;
    return `${remainingSecs} giây`;
  };

  const isPassed = status.isPassed;
  const isCooldown = status.cooldownLeftSeconds > 0;
  const isOutOfAttempts = status.attemptsUsed >= status.maxAttempts && !isPassed;
  const hasHistory = Boolean(
    (Array.isArray(status.attempts) && status.attempts.length > 0) ||
    (typeof status.attemptsUsed === 'number' && status.attemptsUsed > 0)
  );

  return (
    <>
      <div className="fixed bottom-0.5 left-5 z-40 transition-all duration-300">
        {isCollapsed ? (
          <button
            onClick={() => setIsCollapsed(false)}
            className="flex items-center gap-2 px-3.5 py-2 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white rounded-2xl shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer active:scale-95 border border-amber-300/40"
            title="Mở lại thông báo thử thách"
          >
            <Zap className="w-4 h-4 text-amber-200" />
            <span className="text-xs font-black tracking-wide">Thử thách rút ngắn</span>
            <span className="w-2 h-2 bg-emerald-400 rounded-full" />
          </button>
        ) : (
          <div className="w-80 sm:w-96 bg-white/95 backdrop-blur-md border border-amber-300/80 rounded-3xl p-4 shadow-2xl space-y-3 animate-in fade-in slide-in-from-bottom-5 duration-300">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-xs">
                  <Zap className="w-4 h-4 text-amber-100" />
                </div>
                <span className="text-xs font-black uppercase tracking-wider text-amber-900">
                  THỬ THÁCH RÚT NGẮN THỜI GIAN
                </span>
              </div>
              <button
                onClick={() => setIsCollapsed(true)}
                className="p-1 text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 rounded-lg transition-colors cursor-pointer"
                title="Thu gọn thông báo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isPassed ? (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-2 text-emerald-900 text-xs">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span className="font-bold">Bạn đã vượt qua bài test Thử thách!</span>
                </div>
              </div>
            ) : isCooldown ? (
              <div className="p-2.5 bg-amber-100/80 border border-amber-300 rounded-2xl flex items-center gap-2 text-amber-950 text-xs font-semibold">
                <Clock className="w-4 h-4 text-amber-700 shrink-0 animate-pulse" />
                <span>
                  Thời gian chờ lượt tiếp theo: <strong>{formatCooldown(status.cooldownLeftSeconds)}</strong>
                </span>
              </div>
            ) : isOutOfAttempts ? (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-2 text-rose-900 text-xs font-semibold">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Bạn đã dùng hết {status.maxAttempts} lượt thử thách. Hãy học theo lộ trình nhé!</span>
              </div>
            ) : (
              <p className="text-xs font-bold text-stone-800 leading-relaxed">
                Nếu bạn tự tin thì có thể tham gia thử thách để rút ngắn thời gian học!
              </p>
            )}

            <div className="flex items-center gap-2 pt-1 flex-wrap">
              {hasHistory && (
                <button
                  onClick={() => setShowHistoryModal(true)}
                  className="py-2 px-3 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold rounded-xl shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1 active:scale-95"
                >
                  <History className="w-3.5 h-3.5 text-amber-700" />
                  <span>Lịch sử ({status.attempts.length})</span>
                </button>
              )}

              {!isPassed && !isCooldown && !isOutOfAttempts && (
                <>
                  <button
                    onClick={() => setShowDetailModal(true)}
                    className="flex-1 py-2 px-3 bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-bold rounded-xl shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1 active:scale-95"
                  >
                    <Info className="w-3.5 h-3.5 text-amber-600" />
                    <span>Chi tiết</span>
                  </button>

                  <button
                    onClick={onOpenTest}
                    className="flex-1 py-2 px-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white text-xs font-extrabold rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1 active:scale-95"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Đồng ý</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {showDetailModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 space-y-5 relative">
            <div className="flex items-center justify-between border-b border-stone-150 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center shadow-2xs">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-900 tracking-tight">
                    HƯỚNG DẪN THAM GIA THỬ THÁCH
                  </h3>
                  <p className="text-xs font-bold text-amber-700">Rút ngắn thời gian học cho người có sẵn kiến thức</p>
                </div>
              </div>
              <button
                onClick={() => setShowDetailModal(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-stone-700 leading-relaxed">
              <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-1.5">
                <h4 className="font-extrabold text-amber-950 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>Quyền lợi khi hoàn thành thử thách:</span>
                </h4>
                <p className="text-stone-700">
                  Nếu đạt từ <strong>{status.passThreshold}% điểm số</strong> trở lên trong bài test, bạn được đánh dấu <strong>"Đã hoàn thành"</strong> bài học ngay lập tức mà <strong>không cần xem video</strong> và <strong>không bắt buộc làm bài tập có sẵn</strong>.
                </p>
              </div>

              {status.learningObjectives && status.learningObjectives.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-extrabold text-stone-900 uppercase tracking-wider text-[11px]">
                    MỤC TIÊU CẦN ĐẠT TRONG BÀI HỌC NÀY:
                  </h4>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {status.learningObjectives.map((lo, idx) => (
                      <div
                        key={lo.id || idx}
                        className="p-2.5 bg-stone-50 border border-stone-200 rounded-xl flex items-start gap-2 text-xs"
                      >
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold text-stone-900">{lo.title}</span>
                          {lo.description && <p className="text-[11px] text-stone-500 mt-0.5">{lo.description}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 bg-stone-100 rounded-xl flex items-center justify-between text-stone-600 font-semibold text-[11.5px]">
                <span>Lượt tham gia: {status.attemptsUsed}/{status.maxAttempts} lượt</span>
                <span>Thời gian chờ: {status.cooldownHours < 1 ? `${Math.round(status.cooldownHours * 60)} phút` : `${status.cooldownHours} giờ`} giữa các lần</span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2 border-t border-stone-150">
              <button
                onClick={() => setShowDetailModal(false)}
                className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-2xl transition-all cursor-pointer"
              >
                Đóng
              </button>

              <button
                onClick={() => {
                  setShowDetailModal(false);
                  onOpenTest();
                }}
                className="flex-1 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Zap className="w-4 h-4" />
                <span>Bắt đầu làm bài test</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ChallengeHistoryModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        lessonId={lessonId}
        lessonTitle={lessonTitle}
      />
    </>
  );
};
