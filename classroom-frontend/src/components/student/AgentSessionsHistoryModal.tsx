import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  History,
  Sparkles,
  Bot,
  Zap,
  Check,
  Copy,
  Clock,
  Layers,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Loader2,
  FileCode,
  Target,
  HelpCircle,
  Award,
  BookOpen,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import api from '../../services/api';

export interface AgentSessionRecord {
  id: string;
  createdAt: string;
  decidedBy: string;
  llmModel: string;
  latencyMs: number;
  actionType: string;
  actionTitle: string;
  level: number;
  submissionsAnalyzed: number;
  lastSubmissionId?: string | null;
  selectedAction?: any;
  outcomeJson?: any;
}

interface AgentSessionsHistoryModalProps {
  problemId: string;
  problemTitle?: string;
  isOpen: boolean;
  onClose: () => void;
  onApplySession?: (session: AgentSessionRecord) => void;
  onInjectCode?: (code: string) => void;
}

export const AgentSessionsHistoryModal: React.FC<AgentSessionsHistoryModalProps> = ({
  problemId,
  problemTitle,
  isOpen,
  onClose,
  onApplySession,
  onInjectCode,
}) => {
  const [sessions, setSessions] = useState<AgentSessionRecord[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const fetchSessions = async () => {
    if (!problemId) return;
    setLoading(true);
    try {
      const res = await api.get(`/ai-agent/student/action-sessions/${problemId}?take=30`);
      if (res.data) {
        const list: AgentSessionRecord[] = res.data.sessions || [];
        setSessions(list);
        setTotal(res.data.total || list.length);
        if (list.length > 0 && !selectedSessionId) {
          setSelectedSessionId(list[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch action sessions history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && problemId) {
      fetchSessions();
    }
  }, [isOpen, problemId]);

  if (!isOpen) return null;

  const formatTimestamp = (isoString?: string | null) => {
    if (!isoString) return 'Chưa ghi nhận';
    try {
      const d = new Date(isoString);
      return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} • ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
    } catch {
      return isoString;
    }
  };

  const selectedSession = sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null;
  const actionPayload = selectedSession?.selectedAction || selectedSession?.outcomeJson?.selectedAction || null;

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const getLevelBadge = (level: number) => {
    switch (level) {
      case 1:
        return <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">Mức 1 (Tối ưu)</span>;
      case 2:
        return <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold">Mức 2 (Thuật toán)</span>;
      case 3:
        return <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">Mức 3 (Khung code)</span>;
      case 4:
      default:
        return <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-bold">Mức 4 (Chia nhỏ)</span>;
    }
  };

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[100000001] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 md:p-6 animate-in fade-in"
    >
      <div className="bg-white w-full max-w-5xl rounded-3xl max-h-[92vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-in zoom-in-95">
        <div className="p-4 bg-gradient-to-r from-stone-900 via-stone-850 to-stone-900 text-white flex items-center justify-between shrink-0 border-b border-stone-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0">
              <History className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm sm:text-base text-white tracking-wide flex items-center gap-2">
                  <span>Lịch sử các Phiên Nhận xét & Quyết định Sư phạm</span>
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold border border-amber-500/40">
                  {total} phiên đã lưu DB
                </span>
              </div>
              <p className="text-[11.5px] text-stone-300 font-medium mt-0.5 truncate max-w-md sm:max-w-xl">
                Bài tập: <strong className="text-white">{problemTitle || problemId}</strong> • Toàn bộ quyết định của Gemini Flash và chính sách sư phạm
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchSessions}
              disabled={loading}
              className="p-2 hover:bg-stone-800 text-stone-300 hover:text-white rounded-xl transition-all cursor-pointer border border-stone-700 bg-stone-850 flex items-center gap-1.5 text-xs font-bold"
              title="Làm mới lịch sử phiên"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline text-[11px]">Làm mới</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-stone-800 text-stone-400 hover:text-white rounded-xl transition-colors cursor-pointer border-none bg-transparent"
              title="Đóng cửa sổ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-0 bg-stone-50">
          <div className="md:col-span-5 border-r border-stone-200 overflow-y-auto p-3 space-y-2.5 bg-white">
            <div className="flex items-center justify-between px-1 text-[11px] font-bold text-stone-500 uppercase tracking-wider">
              <span>Danh sách phiên theo thời gian</span>
              <span>{sessions.length} phiên</span>
            </div>

            {loading && sessions.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center text-stone-400 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                <span className="text-xs font-semibold">Đang tải lịch sử phiên từ DB...</span>
              </div>
            ) : sessions.length === 0 ? (
              <div className="py-16 text-center text-stone-400 text-xs px-4">
                Chưa có phiên nhận xét nào được lưu cho bài tập này.
              </div>
            ) : (
              sessions.map((item, idx) => {
                const isSelected = item.id === (selectedSession?.id || selectedSessionId);
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedSessionId(item.id)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer text-left ${
                      isSelected
                        ? 'bg-amber-50/80 border-amber-300 shadow-xs ring-1 ring-amber-300'
                        : 'bg-stone-50/80 hover:bg-stone-100/80 border-stone-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-stone-400 mb-1">
                      <span className="font-mono font-bold text-stone-600 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-stone-400" />
                        <span>{formatTimestamp(item.createdAt)}</span>
                      </span>
                      <span className="font-mono text-[9px] px-1.5 py-0.2 rounded bg-stone-200/70 text-stone-700">
                        #{sessions.length - idx}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-2 mt-1">
                      <h4 className="font-bold text-xs text-stone-900 leading-snug line-clamp-1">
                        {item.actionTitle || 'Hành động can thiệp sư phạm'}
                      </h4>
                      {getLevelBadge(item.level)}
                    </div>

                    <div className="flex items-center justify-between gap-1 mt-2 pt-2 border-t border-stone-200/50 text-[10px] text-stone-500">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-mono font-bold text-[9.5px]">
                          {item.actionType}
                        </span>
                        <span className="font-mono text-stone-400">
                          {item.submissionsAnalyzed} subs
                        </span>
                      </div>

                      <div className="flex items-center gap-1 font-mono text-[9.5px] text-stone-500">
                        <Zap className="w-3 h-3 text-amber-500" />
                        <span>{item.latencyMs}ms</span>
                        <span className="text-stone-300">•</span>
                        <span>{item.llmModel.replace('gemini-', '')}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="md:col-span-7 overflow-y-auto p-4 sm:p-5 space-y-4 bg-stone-50/60">
            {selectedSession ? (
              <>
                <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                        ⚡
                      </div>
                      <div>
                        <h4 className="font-extrabold text-sm text-stone-900">
                          {selectedSession.actionTitle || 'Quyết định can thiệp sư phạm'}
                        </h4>
                        <p className="text-[11px] text-stone-500">
                          Mã phiên: <span className="font-mono text-stone-700">{selectedSession.id}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {getLevelBadge(selectedSession.level)}
                      <span className="px-2 py-0.5 rounded-md bg-stone-900 text-amber-300 font-mono text-[10px] font-bold">
                        {selectedSession.actionType}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-stone-100 text-xs">
                    <div className="bg-stone-50 p-2 rounded-xl border border-stone-200/70">
                      <span className="text-[9.5px] text-stone-400 font-bold block uppercase">Mô hình LLM</span>
                      <strong className="text-[11px] font-mono text-stone-800 truncate block">
                        {selectedSession.llmModel}
                      </strong>
                    </div>

                    <div className="bg-stone-50 p-2 rounded-xl border border-stone-200/70">
                      <span className="text-[9.5px] text-stone-400 font-bold block uppercase">Thời gian phản hồi</span>
                      <strong className="text-[11px] font-mono text-amber-700 block">
                        {selectedSession.latencyMs} ms
                      </strong>
                    </div>

                    <div className="bg-stone-50 p-2 rounded-xl border border-stone-200/70">
                      <span className="text-[9.5px] text-stone-400 font-bold block uppercase">Số bài nộp đã lọc</span>
                      <strong className="text-[11px] font-mono text-stone-800 block">
                        {selectedSession.submissionsAnalyzed} lần
                      </strong>
                    </div>

                    <div className="bg-stone-50 p-2 rounded-xl border border-stone-200/70">
                      <span className="text-[9.5px] text-stone-400 font-bold block uppercase">Người quyết định</span>
                      <strong className="text-[11px] font-mono text-stone-800 block">
                        {selectedSession.decidedBy}
                      </strong>
                    </div>
                  </div>

                  {onApplySession && (
                    <div className="pt-2 flex justify-end">
                      <button
                        onClick={() => {
                          onApplySession(selectedSession);
                          onClose();
                        }}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs active:scale-95"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Nạp nội dung phiên này vào Giàn giáo hiện tại</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {actionPayload?.rationale && (
                      <div className="bg-white p-3 rounded-2xl border border-stone-200 shadow-xs space-y-1">
                        <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block flex items-center gap-1">
                          <HelpCircle className="w-3 h-3" />
                          <span>Lý do chọn hành động (Rationale):</span>
                        </span>
                        <p className="text-stone-700 text-[11px] leading-relaxed font-medium">
                          {actionPayload.rationale}
                        </p>
                      </div>
                    )}

                    {actionPayload?.learningGoal && (
                      <div className="bg-white p-3 rounded-2xl border border-stone-200 shadow-xs space-y-1">
                        <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block flex items-center gap-1">
                          <Target className="w-3 h-3" />
                          <span>Mục tiêu sư phạm (Learning Goal):</span>
                        </span>
                        <p className="text-stone-700 text-[11px] leading-relaxed font-medium">
                          {actionPayload.learningGoal}
                        </p>
                      </div>
                    )}
                  </div>

                  {actionPayload?.rootCauseDiagnosis && (
                    <div className="bg-white p-3 rounded-2xl border border-rose-200/80 shadow-xs space-y-1 text-xs">
                      <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">
                        Chẩn đoán nguyên nhân gốc rễ (Root Cause):
                      </span>
                      <p className="text-stone-800 text-[11.5px] leading-relaxed font-semibold">
                        {actionPayload.rootCauseDiagnosis}
                      </p>
                    </div>
                  )}

                  {actionPayload?.contentPayload?.subProblemDecomposition && (
                    <div className="bg-white p-3.5 rounded-2xl border border-stone-200 shadow-xs space-y-2">
                      <span className="text-[10.5px] font-bold text-stone-700 uppercase tracking-wider block">
                        Các bước phân rã bài toán con:
                      </span>
                      <div className="space-y-2">
                        {actionPayload.contentPayload.subProblemDecomposition.map((sub: any, idx: number) => (
                          <div key={idx} className="p-2.5 bg-stone-50 rounded-xl border border-stone-200/80 space-y-1 text-xs">
                            <h6 className="font-bold text-stone-900 text-[11.5px] flex items-center gap-1.5">
                              <span className="w-4 h-4 rounded-full bg-amber-500 text-white font-black text-[9px] flex items-center justify-center">
                                {sub.step || idx + 1}
                              </span>
                              <span>{sub.title}</span>
                            </h6>
                            <p className="text-stone-600 pl-5.5 text-[11px] leading-relaxed">
                              {sub.instruction}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {actionPayload?.contentPayload?.socraticQuestions && actionPayload.contentPayload.socraticQuestions.length > 0 && (
                    <div className="bg-white p-3.5 rounded-2xl border border-stone-200 shadow-xs space-y-2">
                      <span className="text-[10.5px] font-bold text-indigo-700 uppercase tracking-wider block">
                        💡 Câu hỏi gợi mở tư duy Socrates:
                      </span>
                      <ul className="space-y-1.5 text-xs">
                        {actionPayload.contentPayload.socraticQuestions.map((q: string, idx: number) => (
                          <li key={idx} className="p-2 bg-indigo-50/60 rounded-xl border border-indigo-100 text-indigo-950 font-medium text-[11.5px] flex items-start gap-2">
                            <span className="text-indigo-600 font-bold">•</span>
                            <span>{q}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {actionPayload?.contentPayload?.hints && actionPayload.contentPayload.hints.length > 0 && (
                    <div className="bg-white p-3.5 rounded-2xl border border-stone-200 shadow-xs space-y-2">
                      <span className="text-[10.5px] font-bold text-stone-700 uppercase tracking-wider block">
                        Gợi ý và kiểm tra biên:
                      </span>
                      <ul className="space-y-1.5 text-xs">
                        {actionPayload.contentPayload.hints.map((h: string, idx: number) => (
                          <li key={idx} className="p-2 bg-stone-50 rounded-xl border border-stone-200/70 text-stone-800 font-medium text-[11.5px] flex items-start gap-2">
                            <span className="text-amber-500 font-bold">•</span>
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {actionPayload?.contentPayload?.pseudocode && (
                    <div className="bg-white p-3.5 rounded-2xl border border-stone-200 shadow-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-bold text-stone-700 uppercase tracking-wider">
                          Mã giả giải thuật:
                        </span>
                        <button
                          onClick={() => handleCopy(actionPayload.contentPayload.pseudocode)}
                          className="text-[10.5px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer border-none bg-transparent"
                        >
                          {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedCode ? 'Đã sao chép' : 'Sao chép mã giả'}</span>
                        </button>
                      </div>
                      <pre className="p-3 bg-stone-900 text-stone-100 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed max-h-48">
                        {actionPayload.contentPayload.pseudocode}
                      </pre>
                    </div>
                  )}

                  {actionPayload?.contentPayload?.codeSkeleton && (
                    <div className="bg-white p-3.5 rounded-2xl border border-stone-200 shadow-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-bold text-stone-700 uppercase tracking-wider">
                          Khung code giàn giáo (Code Skeleton):
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleCopy(actionPayload.contentPayload.codeSkeleton)}
                            className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg text-[10.5px] font-bold text-stone-700 transition-all cursor-pointer flex items-center gap-1"
                          >
                            {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedCode ? 'Đã chép' : 'Chép'}</span>
                          </button>
                          {onInjectCode && (
                            <button
                              onClick={() => {
                                onInjectCode(actionPayload.contentPayload.codeSkeleton);
                                onClose();
                              }}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10.5px] font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs active:scale-95"
                            >
                              <Zap className="w-3 h-3" />
                              <span>Chèn vào Monaco Editor</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <pre className="p-3 bg-stone-900 text-amber-200 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed max-h-56">
                        {actionPayload.contentPayload.codeSkeleton}
                      </pre>
                    </div>
                  )}

                  {actionPayload?.contentPayload?.theoryRemedial && (
                    <div className="bg-white p-3.5 rounded-2xl border border-stone-200 shadow-xs space-y-1 text-xs">
                      <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                        Lý thuyết Tiên quyết:
                      </span>
                      <p className="text-stone-800 leading-relaxed font-medium text-[11.5px]">
                        {actionPayload.contentPayload.theoryRemedial}
                      </p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="py-24 text-center text-stone-400 text-xs">
                Chọn một phiên bên trái để xem nội dung chi tiết.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};

export default AgentSessionsHistoryModal;
