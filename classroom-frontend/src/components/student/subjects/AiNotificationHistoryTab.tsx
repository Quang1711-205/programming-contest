import React, { useEffect, useState } from 'react';
import { Bell, AlertTriangle, Sparkles, BrainCircuit, Clock, ArrowRight, ShieldAlert, CheckCircle2, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import { personalizationService } from '../../../services/personalizationService';
import type { AiNotificationItem } from '../../../services/personalizationService';

interface AiNotificationHistoryTabProps {
  subjectId: string;
  subjectName?: string;
  onOpenLesson?: (lessonId: string) => void;
}

const ITEMS_PER_PAGE = 10;

const getPaginationRange = (current: number, total: number): (number | string)[] => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | string)[] = [1];
  if (current > 3) pages.push('...');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) {
    if (!pages.includes(i)) pages.push(i);
  }
  if (current < total - 2) pages.push('...');
  if (!pages.includes(total)) pages.push(total);
  return pages;
};

export const AiNotificationHistoryTab: React.FC<AiNotificationHistoryTabProps> = ({
  subjectId,
  subjectName,
  onOpenLesson,
}) => {
  const [notifications, setNotifications] = useState<AiNotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const fetchNotifications = async () => {
    if (!subjectId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await personalizationService.getStudentAiNotifications(subjectId);
      const list = res.notifications || [];
      setNotifications(list);
      setCurrentPage(1);
    } catch (err: any) {
      console.error('Failed to fetch AI notifications:', err);
      setError('Không thể tải lịch sử thông báo AI. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [subjectId]);

  const totalPages = Math.max(1, Math.ceil(notifications.length / ITEMS_PER_PAGE));
  const paginatedNotifications = notifications.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  if (loading) {
    return (
      <div className="w-full py-16 bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs flex flex-col items-center justify-center space-y-3 font-sans">
        <div className="w-9 h-9 border-4 border-amber-200 border-t-amber-600 rounded-full animate-spin" />
        <p className="text-xs text-stone-500 font-extrabold animate-pulse">
          Đang kết nối CSDL và tổng hợp nhật ký thông báo AI Agent...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full py-12 bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs text-center space-y-3 font-sans">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-xs text-stone-600 font-bold">{error}</p>
        <button
          type="button"
          onClick={fetchNotifications}
          className="px-3.5 py-1.5 bg-amber-500 text-white rounded-xl text-xs font-bold shadow-xs hover:bg-amber-600 transition-all cursor-pointer inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Tải lại</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs space-y-6 animate-fadeIn select-none font-sans">
      <div className="flex items-center justify-between border-b border-stone-150 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <Bell className="w-5 h-5 text-amber-100" />
          </div>
          <div>
            <h2 className="text-base font-black text-stone-900 tracking-tight uppercase">
              LỊCH SỬ THÔNG BÁO & CAN THIỆP AI
            </h2>
            <p className="text-xs text-stone-500 font-medium mt-0.5">
              Lưu trữ toàn bộ nhật ký thông báo dự đoán năng lực & hành động cá nhân hóa từ quá trình nộp bài thực tế
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchNotifications}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all cursor-pointer"
            title="Tải lại nhật ký"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <span className="px-3 py-1 bg-amber-100/90 text-amber-900 border border-amber-300 font-mono font-bold text-xs rounded-full">
            {notifications.length} thông báo
          </span>
        </div>
      </div>

      {notifications.length === 0 ? (
        <div className="py-12 text-center text-stone-400 space-y-2">
          <Bell className="w-8 h-8 text-stone-300 mx-auto" />
          <p className="text-xs font-semibold">Chưa có thông báo nào từ AI Agent cho môn học này.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {paginatedNotifications.map((notif) => {
            const isRisk = notif.type === 'HIGH_RISK_REMEDIATION';
            const isExcellence = notif.type === 'FAST_TRACK_EXCELLENCE';

            return (
              <div
                key={notif.id}
                className={`p-5 rounded-2xl border transition-all space-y-3 shadow-2xs ${
                  isRisk
                    ? 'bg-rose-50/60 border-rose-200 hover:border-rose-300'
                    : isExcellence
                    ? 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-300'
                    : 'bg-stone-50/80 border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {isRisk ? (
                      <AlertTriangle className="w-4.5 h-4.5 text-rose-600 shrink-0" />
                    ) : isExcellence ? (
                      <Sparkles className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                    ) : (
                      <BrainCircuit className="w-4.5 h-4.5 text-amber-600 shrink-0" />
                    )}
                    <h3
                      className={`text-xs font-black leading-snug ${
                        isRisk ? 'text-rose-950' : isExcellence ? 'text-emerald-950' : 'text-stone-900'
                      }`}
                    >
                      {notif.title}
                    </h3>
                  </div>

                  <span className="flex items-center gap-1 text-[11px] text-stone-400 font-mono shrink-0">
                    <Clock className="w-3 h-3 text-stone-400" />
                    <span>{notif.timestamp}</span>
                  </span>
                </div>

                <div className="bg-white/80 border border-stone-200/70 p-3.5 rounded-xl text-xs space-y-1.5 text-stone-700">
                  <p className="font-medium leading-relaxed">
                    <strong className="text-stone-900 font-bold">Lý do: </strong>
                    {notif.reason}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono pt-1 text-stone-600 border-t border-stone-150">
                    <span>
                      DKT Skill: <strong className="text-indigo-600">{notif.dktSkill} ({notif.dktScore}%)</strong>
                    </span>
                    <span>
                      Xác suất đỗ P(AC): <strong className="text-emerald-600">{notif.lightgbmPrediction?.successProb ?? 50}%</strong>
                    </span>
                    <span>
                      Rủi ro nản chí: <strong className="text-rose-600">{notif.lightgbmPrediction?.dropoutRisk ?? 0}%</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-0.5">
                  <span className="text-stone-600 font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{notif.aiAction}</span>
                  </span>
                </div>
              </div>
            );
          })}

          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-stone-150 text-xs font-sans">
              <span className="text-stone-500 font-medium">
                Hiển thị <strong className="text-stone-800 font-bold">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</strong> –{' '}
                <strong className="text-stone-800 font-bold">{Math.min(currentPage * ITEMS_PER_PAGE, notifications.length)}</strong> trên tổng số{' '}
                <strong className="text-stone-800 font-bold">{notifications.length}</strong> thông báo
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed text-stone-700 font-bold text-xs transition-all flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Trước</span>
                </button>
                {getPaginationRange(currentPage, totalPages).map((page, idx) => {
                  if (typeof page === 'string') {
                    return (
                      <span key={`ellipsis-${idx}`} className="w-8 h-8 flex items-center justify-center font-bold text-xs text-stone-400">
                        ...
                      </span>
                    );
                  }
                  return (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      className={`w-8 h-8 rounded-xl font-bold text-xs transition-all cursor-pointer border ${
                        currentPage === page
                          ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      {page}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed text-stone-700 font-bold text-xs transition-all flex items-center gap-1 cursor-pointer"
                >
                  <span>Sau</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
