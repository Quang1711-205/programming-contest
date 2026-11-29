import React, { useState, useEffect, useMemo } from 'react';
import api from '../../../services/api';
import {
  Bell,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  ShieldAlert,
  BookOpen,
  HelpCircle,
  Lightbulb,
  Check,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Sparkles,
  BarChart3,
  Layers,
  ArrowUpRight,
  Code2,
  Copy,
  Terminal,
  Bot,
} from 'lucide-react';

interface ReasonItem {
  type?: string;
  value?: number;
  threshold?: number;
  text?: string;
}

interface SubmissionMeta {
  id: string;
  code: string;
  language: string;
  verdict: string;
  score: number | null;
  passedCases: number | null;
  totalCases: number | null;
  runtimeMs: number | null;
  aiComment: string | null;
}

interface NotificationMeta {
  skillTag?: string;
  alertLevel?: 'HIGH' | 'MEDIUM_HIGH';
  riskScore?: number;
  masteryScore?: number;
  problemId?: string;
  problemTitle?: string;
  submissionId?: string;
  reasons?: Array<ReasonItem | string>;
  teacherNotes?: Array<{
    id: string;
    teacherId: string;
    teacherName: string;
    text: string;
    createdAt: string;
  }>;
  submission?: SubmissionMeta | null;
  noteId?: string;
  noteTitle?: string;
  isSocratic?: boolean;
  questionText?: string;
  questionType?: string;
  studentAnswer?: string;
  fullFeedback?: string;
}

interface NotificationItem {
  id: string;
  studentId: string;
  groupId: string;
  type: string;
  refId: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
  category?: 'SKILL_ALERT' | 'THEORY_FEEDBACK' | 'GENERAL';
  meta?: NotificationMeta;
}

interface Props {
  groupId: string;
  onOpenNotebook?: (noteId?: string, problemId?: string) => void;
  onOpenSkills?: (skillTag?: string) => void;
}

type FilterTab = 'all' | 'skill_alert' | 'theory' | 'unread';

export const GroupNotificationsTab: React.FC<Props> = ({
  groupId,
  onOpenNotebook,
  onOpenSkills,
}) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/theory/notifications`);
      if (res.data?.success) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err: any) {
      console.error('Lỗi khi tải thông báo nhóm:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (groupId) {
      fetchNotifications();
    }
  }, [groupId]);

  const markAsRead = async (nid: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await api.patch(`/groups/${groupId}/theory/notifications/${nid}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === nid ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.error('Lỗi khi đánh dấu đã đọc:', err);
    }
  };

  const markAllAsRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    try {
      await Promise.all(
        unread.map((n) =>
          api.patch(`/groups/${groupId}/theory/notifications/${n.id}/read`),
        ),
      );
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Lỗi khi đánh dấu tất cả đã đọc:', err);
    }
  };

  const skillCount = useMemo(
    () =>
      notifications.filter(
        (n) => n.category === 'SKILL_ALERT' || n.type === 'TEACHER_ACTIVITY_NOTE',
      ).length,
    [notifications],
  );

  const theoryCount = useMemo(
    () =>
      notifications.filter(
        (n) => n.category === 'THEORY_FEEDBACK' || n.type === 'THEORY_FEEDBACK',
      ).length,
    [notifications],
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      const isSkill =
        n.category === 'SKILL_ALERT' || n.type === 'TEACHER_ACTIVITY_NOTE';
      const isTheory =
        n.category === 'THEORY_FEEDBACK' || n.type === 'THEORY_FEEDBACK';

      if (activeFilter === 'unread') return !n.isRead;
      if (activeFilter === 'skill_alert') return isSkill;
      if (activeFilter === 'theory') return isTheory;
      return true;
    });
  }, [notifications, activeFilter]);

  return (
    <div className="space-y-4 font-sans text-left mx-auto">
      <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0 shadow-xs ring-4 ring-orange-50">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-stone-900 flex items-center gap-2">
              <span>Hộp thông báo & Phản hồi từ Giảng viên</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-orange-500 text-white shadow-xs">
                  {unreadCount} chưa đọc
                </span>
              )}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Phân tách rõ ràng giữa <b>Cảnh báo rủi ro kỹ năng khi làm bài</b> và{' '}
              <b>Phản hồi câu hỏi gợi mở Sổ tay lý thuyết</b>.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 text-stone-600" />
              <span>Đã xem tất cả</span>
            </button>
          )}

          <button
            onClick={fetchNotifications}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveFilter('all')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeFilter === 'all'
              ? 'bg-stone-900 text-white shadow-xs'
              : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-50'
          }`}
        >
          <span>Tất cả</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeFilter === 'all'
                ? 'bg-stone-800 text-stone-200'
                : 'bg-stone-100 text-stone-500'
            }`}
          >
            {notifications.length}
          </span>
        </button>

        <button
          onClick={() => setActiveFilter('skill_alert')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeFilter === 'skill_alert'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'bg-white border border-stone-200 text-stone-700 hover:border-amber-300 hover:bg-amber-50/40'
          }`}
        >
          <AlertTriangle
            className={`w-3.5 h-3.5 ${
              activeFilter === 'skill_alert' ? 'text-amber-200' : 'text-amber-500'
            }`}
          />
          <span>Cảnh báo & Góp ý kỹ năng</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeFilter === 'skill_alert'
                ? 'bg-amber-700 text-amber-100'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {skillCount}
          </span>
        </button>

        <button
          onClick={() => setActiveFilter('theory')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeFilter === 'theory'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white border border-stone-200 text-stone-700 hover:border-sky-300 hover:bg-sky-50/40'
          }`}
        >
          <BookOpen
            className={`w-3.5 h-3.5 ${
              activeFilter === 'theory' ? 'text-sky-200' : 'text-sky-500'
            }`}
          />
          <span>Phản hồi Sổ tay lý thuyết</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeFilter === 'theory'
                ? 'bg-sky-700 text-sky-100'
                : 'bg-sky-100 text-sky-800'
            }`}
          >
            {theoryCount}
          </span>
        </button>

        <button
          onClick={() => setActiveFilter('unread')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeFilter === 'unread'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'bg-white border border-stone-200 text-stone-700 hover:border-orange-300 hover:bg-orange-50/40'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              activeFilter === 'unread' ? 'bg-white' : 'bg-orange-500'
            }`}
          />
          <span>Chưa đọc</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeFilter === 'unread'
                ? 'bg-orange-600 text-white'
                : 'bg-orange-100 text-orange-700'
            }`}
          >
            {unreadCount}
          </span>
        </button>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 bg-white border border-stone-200 rounded-2xl">
          <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
          <span className="text-xs font-bold text-stone-500">Đang nạp thông báo...</span>
        </div>
      ) : filteredNotifications.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center gap-2 bg-white border border-stone-200 rounded-2xl text-stone-400">
          <Bell className="w-10 h-10 stroke-[1.2] text-stone-300" />
          <p className="text-xs font-bold">
            {activeFilter === 'unread'
              ? 'Bạn đã đọc hết mọi thông báo.'
              : 'Không có thông báo nào trong mục này.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredNotifications.map((n) => {
            const isSkillAlert =
              n.category === 'SKILL_ALERT' || n.type === 'TEACHER_ACTIVITY_NOTE';
            const isTheoryFeedback =
              n.category === 'THEORY_FEEDBACK' || n.type === 'THEORY_FEEDBACK';

            if (isSkillAlert) {
              return (
                <SkillAlertCard
                  key={n.id}
                  item={n}
                  onMarkRead={(e) => markAsRead(n.id, e)}
                  onOpenSkills={onOpenSkills}
                />
              );
            }

            if (isTheoryFeedback) {
              return (
                <TheoryFeedbackCard
                  key={n.id}
                  item={n}
                  onMarkRead={(e) => markAsRead(n.id, e)}
                  onOpenNotebook={onOpenNotebook}
                />
              );
            }

            return (
              <GeneralNotificationCard
                key={n.id}
                item={n}
                onMarkRead={(e) => markAsRead(n.id, e)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

const SkillAlertCard: React.FC<{
  item: NotificationItem;
  onMarkRead: (e: React.MouseEvent) => void;
  onOpenSkills?: (skillTag?: string) => void;
}> = ({ item, onMarkRead, onOpenSkills }) => {
  const [isCodeExpanded, setIsCodeExpanded] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const isHighRisk = item.meta?.alertLevel === 'HIGH';
  const riskPercent = item.meta?.riskScore != null ? Math.round(item.meta.riskScore) : null;
  const masteryPercent = item.meta?.masteryScore != null ? Math.round(item.meta.masteryScore) : null;
  const submission = item.meta?.submission;

  const getVerdictBadge = (verdict?: string) => {
    const v = (verdict || '').toUpperCase();
    if (v.includes('ACCEPT') || v === 'AC') {
      return { text: 'ACCEPTED', bg: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
    }
    if (v.includes('WRONG') || v === 'WA') {
      return { text: 'WRONG ANSWER', bg: 'bg-rose-100 text-rose-800 border-rose-300' };
    }
    if (v.includes('COMPIL') || v === 'CE') {
      return { text: 'COMPILATION ERROR', bg: 'bg-amber-100 text-amber-800 border-amber-300' };
    }
    if (v.includes('TIME') || v === 'TLE') {
      return { text: 'TIME LIMIT EXCEEDED', bg: 'bg-orange-100 text-orange-800 border-orange-300' };
    }
    if (v.includes('MEMORY') || v === 'MLE') {
      return { text: 'MEMORY LIMIT EXCEEDED', bg: 'bg-purple-100 text-purple-800 border-purple-300' };
    }
    return { text: v || 'PENDING', bg: 'bg-stone-100 text-stone-700 border-stone-300' };
  };

  return (
    <div
      className={`rounded-2xl border transition-all text-left overflow-hidden ${
        item.isRead
          ? 'bg-white border-stone-200/90 hover:border-amber-300 shadow-xs'
          : isHighRisk
          ? 'bg-gradient-to-r from-rose-50/40 via-white to-white border-rose-300 shadow-xs ring-1 ring-rose-500/20'
          : 'bg-gradient-to-r from-amber-50/40 via-white to-white border-amber-300 shadow-xs ring-1 ring-amber-500/20'
      }`}
    >
      <div
        className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b ${
          isHighRisk
            ? 'bg-rose-50/80 border-rose-200/60 text-rose-900'
            : 'bg-amber-50/80 border-amber-200/60 text-amber-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10.5px] font-black uppercase tracking-wider ${
              isHighRisk
                ? 'bg-rose-600 text-white'
                : 'bg-amber-600 text-white'
            }`}
          >
            <ShieldAlert className="w-3 h-3" />
            <span>Cảnh báo & Góp ý kỹ năng</span>
          </span>

          {item.meta?.alertLevel && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold ${
                isHighRisk
                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                  : 'bg-amber-100 text-amber-800 border-amber-300'
              }`}
            >
              <span>{isHighRisk ? 'RỦI RO CAO' : 'RỦI RO TB-CAO'}</span>
              {riskPercent != null && <span>• R: {riskPercent}%</span>}
            </span>
          )}

          {masteryPercent != null && (
            <span className="px-2 py-0.5 rounded-lg text-[10.5px] font-medium bg-stone-100 text-stone-700 border border-stone-200">
              Thành thạo M: {masteryPercent}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-stone-500 font-medium">
          <Clock className="w-3 h-3 text-stone-400" />
          <span>{new Date(item.createdAt).toLocaleString('vi-VN')}</span>
          {!item.isRead && (
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" title="Chưa đọc" />
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-3.5">
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-xs font-bold text-stone-500 uppercase tracking-wide">
              Kỹ năng trọng tâm:
            </span>
            <h4 className="text-sm sm:text-base font-black text-stone-900">
              {item.meta?.skillTag || item.title.replace('Nhận xét từ Giảng viên về kỹ năng: ', '')}
            </h4>
          </div>

          {item.meta?.problemTitle && (
            <div className="flex items-center gap-1.5 text-xs text-stone-600 bg-stone-50 px-2.5 py-1.5 rounded-lg border border-stone-200/80 w-fit">
              <span className="font-semibold text-stone-500">Bài tập kích hoạt:</span>
              <span className="font-bold text-stone-800">{item.meta.problemTitle}</span>
            </div>
          )}

          {item.meta?.reasons && item.meta.reasons.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11.5px] font-bold text-stone-500">Lý do phát hiện:</span>
              {item.meta.reasons.map((r, rIdx) => {
                let displayText = '';
                if (typeof r === 'string') {
                  displayText = r;
                } else if (r && typeof r === 'object') {
                  displayText =
                    r.text ||
                    (r.type === 'RISK'
                      ? `Rủi ro: ${r.value}% (Ngưỡng: ${r.threshold}%)`
                      : `Thành thạo: ${r.value}% (Dưới ngưỡng: ${r.threshold}%)`);
                }
                return (
                  <span
                    key={rIdx}
                    className="px-2 py-0.5 rounded-md bg-stone-100 border border-stone-200 text-[11px] font-semibold text-stone-700 shadow-2xs"
                  >
                    {displayText}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {submission && (
          <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs text-stone-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-stone-700 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-stone-500" />
                  <span>Kết quả chấm bài nộp:</span>
                </span>
                {(() => {
                  const vb = getVerdictBadge(submission.verdict);
                  return (
                    <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-black border ${vb.bg}`}>
                      {vb.text}
                    </span>
                  );
                })()}
                {submission.passedCases != null && submission.totalCases != null && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10.5px] font-bold text-stone-700 shadow-2xs">
                    Test case: {submission.passedCases}/{submission.totalCases}
                  </span>
                )}
                {submission.score != null && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10.5px] font-bold text-stone-700 shadow-2xs">
                    Điểm: {submission.score} đ
                  </span>
                )}
                {submission.runtimeMs != null && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10.5px] font-medium text-stone-500 shadow-2xs">
                    Thời gian: {submission.runtimeMs}ms
                  </span>
                )}
              </div>

              {submission.language && (
                <span className="px-2 py-0.5 rounded-md bg-stone-200 text-stone-800 text-[10px] font-black uppercase tracking-wider">
                  {submission.language}
                </span>
              )}
            </div>

            {submission.code && (
              <div className="rounded-xl border border-stone-200 bg-stone-100/90 overflow-hidden">
                <div className="px-3 py-1.5 bg-stone-200/70 border-b border-stone-200 flex items-center justify-between text-[11px] font-bold text-stone-600">
                  <div className="flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-stone-500" />
                    <span>Đoạn mã đã nộp ({submission.code.split('\n').length} dòng)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigator.clipboard.writeText(submission.code);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2000);
                      }}
                      className="hover:text-stone-900 transition-colors flex items-center gap-1 bg-transparent border-none cursor-pointer text-stone-600"
                    >
                      {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCode ? 'Đã chép' : 'Sao chép'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsCodeExpanded(!isCodeExpanded);
                      }}
                      className="hover:text-stone-900 transition-colors flex items-center gap-0.5 bg-transparent border-none cursor-pointer text-stone-700 font-bold"
                    >
                      <span>{isCodeExpanded ? 'Thu gọn' : 'Xem toàn bộ code'}</span>
                      {isCodeExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
                <pre
                  className={`p-3 text-[11px] font-mono text-stone-800 overflow-x-auto leading-relaxed bg-white/70 select-text ${
                    isCodeExpanded ? 'max-h-96 overflow-y-auto' : 'max-h-28 overflow-y-hidden'
                  }`}
                >
                  <code>{submission.code}</code>
                </pre>
              </div>
            )}

            {submission.aiComment && (
              <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-3 space-y-1 text-xs">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-purple-900 uppercase tracking-wide">
                  <Bot className="w-3.5 h-3.5 text-purple-600" />
                  <Sparkles className="w-3 h-3 text-purple-500" />
                  <span>Nhận xét tự động từ AI (AI Scaffolding / AI Review):</span>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed text-stone-800 font-medium text-[11.5px] pl-1 border-l-2 border-purple-400">
                  {submission.aiComment}
                </p>
              </div>
            )}
          </div>
        )}

        <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50/30 to-stone-50/50 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-amber-900 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
              <span>Góp ý & Lời dặn từ Giảng viên:</span>
            </span>
            <span className="text-[10.5px] font-bold text-stone-500">Giảng viên phụ trách</span>
          </div>
          <p className="text-xs sm:text-sm text-stone-800 leading-relaxed font-medium whitespace-pre-wrap pl-1 border-l-2 border-amber-400">
            {item.body}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-stone-100">
          <div className="flex items-center gap-2">
            {onOpenSkills && (
              <button
                type="button"
                onClick={() => onOpenSkills(item.meta?.skillTag)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Xem phân tích Kỹ năng</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onMarkRead}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
              item.isRead
                ? 'bg-stone-100 text-stone-500 hover:bg-stone-200'
                : 'bg-stone-100 hover:bg-emerald-100 text-stone-700 hover:text-emerald-700'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{item.isRead ? 'Đã hiểu' : 'Đánh dấu đã hiểu'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const TheoryFeedbackCard: React.FC<{
  item: NotificationItem;
  onMarkRead: (e: React.MouseEvent) => void;
  onOpenNotebook?: (noteId?: string, problemId?: string) => void;
}> = ({ item, onMarkRead, onOpenNotebook }) => {
  const isSocratic = item.meta?.isSocratic ?? false;

  return (
    <div
      className={`rounded-2xl border transition-all text-left overflow-hidden ${
        item.isRead
          ? 'bg-white border-stone-200/90 hover:border-sky-300 shadow-xs'
          : 'bg-gradient-to-r from-sky-50/40 via-white to-white border-sky-300 shadow-xs ring-1 ring-sky-500/20'
      }`}
    >
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b bg-sky-50/80 border-sky-200/60 text-sky-900">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10.5px] font-black uppercase tracking-wider bg-sky-600 text-white">
            <BookOpen className="w-3 h-3" />
            <span>Phản hồi Sổ tay lý thuyết</span>
          </span>

          {isSocratic && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold bg-indigo-100 text-indigo-800 border border-indigo-200">
              <Lightbulb className="w-3 h-3 text-indigo-600" />
              <span>Câu hỏi gợi mở (Socratic)</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-stone-500 font-medium">
          <Clock className="w-3 h-3 text-stone-400" />
          <span>{new Date(item.createdAt).toLocaleString('vi-VN')}</span>
          {!item.isRead && (
            <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" title="Chưa đọc" />
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-3.5">
        <div className="space-y-1">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-xs font-bold text-stone-500 uppercase tracking-wide">
              Chủ đề lý thuyết:
            </span>
            <h4 className="text-sm sm:text-base font-black text-stone-900">
              {item.meta?.noteTitle || item.title}
            </h4>
          </div>

          {item.meta?.questionText && (
            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/80 space-y-2 mt-2">
              <div className="text-xs text-stone-700">
                <span className="font-bold text-stone-900 flex items-center gap-1">
                  <HelpCircle className="w-3.5 h-3.5 text-indigo-600" />
                  Câu hỏi gợi mở đã làm:
                </span>
                <p className="mt-0.5 text-stone-800 italic">"{item.meta.questionText}"</p>
              </div>

              {item.meta.studentAnswer && (
                <div className="text-xs text-stone-600 pt-1.5 border-t border-stone-200/60">
                  <span className="font-semibold text-stone-500">Câu trả lời của bạn: </span>
                  <span className="font-medium text-stone-800">"{item.meta.studentAnswer}"</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50/30 to-stone-50/50 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-sky-900 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-sky-600" />
              <span>Nhận xét & Hướng dẫn của Giảng viên:</span>
            </span>
            <span className="text-[10.5px] font-bold text-stone-500">Giảng viên</span>
          </div>
          <p className="text-xs sm:text-sm text-stone-800 leading-relaxed font-medium whitespace-pre-wrap pl-1 border-l-2 border-sky-400">
            {item.body}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-stone-100">
          <div className="flex items-center gap-2">
            {onOpenNotebook && (
              <button
                type="button"
                onClick={() => onOpenNotebook(item.meta?.noteId, item.meta?.problemId)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Mở Sổ tay lý thuyết</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onMarkRead}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
              item.isRead
                ? 'bg-stone-100 text-stone-500 hover:bg-stone-200'
                : 'bg-stone-100 hover:bg-emerald-100 text-stone-700 hover:text-emerald-700'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{item.isRead ? 'Đã xem' : 'Đánh dấu đã xem'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const GeneralNotificationCard: React.FC<{
  item: NotificationItem;
  onMarkRead: (e: React.MouseEvent) => void;
}> = ({ item, onMarkRead }) => {
  return (
    <div
      className={`p-4 rounded-2xl border transition-all text-left flex items-start justify-between gap-4 ${
        item.isRead
          ? 'bg-white border-stone-200 hover:border-stone-300'
          : 'bg-stone-50/70 border-stone-300 shadow-xs'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
            item.isRead
              ? 'bg-stone-100 text-stone-500'
              : 'bg-stone-900 text-white shadow-xs'
          }`}
        >
          <Bell className="w-4 h-4" />
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-extrabold text-stone-900">{item.title}</h4>
            {!item.isRead && <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />}
          </div>
          <p className="text-xs text-stone-700 leading-relaxed whitespace-pre-wrap">
            {item.body}
          </p>
          <div className="flex items-center gap-1.5 text-[10px] text-stone-400 font-medium pt-1">
            <Clock className="w-3 h-3" />
            <span>{new Date(item.createdAt).toLocaleString('vi-VN')}</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onMarkRead}
        className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0"
      >
        <CheckCircle2 className="w-3 h-3" />
        <span>{item.isRead ? 'Đã xem' : 'Đánh dấu đã xem'}</span>
      </button>
    </div>
  );
};
