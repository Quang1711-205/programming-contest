import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  History,
  FileCode,
  Sparkles,
  RefreshCw,
  Check,
  Copy,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Database,
  Terminal,
  Zap,
  ArrowRight,
  Loader2,
  Calendar,
  Layers,
  Code2,
} from 'lucide-react';
import api from '../../services/api';

export interface SubmissionDossierItem {
  id: string;
  attemptNumber: number;
  createdAt: string;
  verdict: string;
  score: number;
  passedCases: number;
  totalCases: number;
  runtimeMs: number;
  language: string;
  code: string;
  detailedLogs?: string | null;
}

export interface CachedDossierReport {
  analysis: string;
  compressedTelemetry: {
    totalAttemptsAnalyzed: number;
    verdictsSummary: string;
    compressedAt: string;
  };
  generatedAt: string;
  persistedInDb: boolean;
  cachedAt?: string;
}

interface SubmissionsDiagnosticDossierModalProps {
  problemId: string;
  problemTitle?: string;
  isOpen: boolean;
  onClose: () => void;
  onInjectCode?: (code: string) => void;
}

export const SubmissionsDiagnosticDossierModal: React.FC<SubmissionsDiagnosticDossierModalProps> = ({
  problemId,
  problemTitle,
  isOpen,
  onClose,
  onInjectCode,
}) => {
  const [activeTab, setActiveTab] = useState<'submissions' | 'llmReport'>('submissions');
  const [loading, setLoading] = useState<boolean>(false);
  const [generatingReport, setGeneratingReport] = useState<boolean>(false);
  const [submissions, setSubmissions] = useState<SubmissionDossierItem[]>([]);
  const [dossierReport, setDossierReport] = useState<CachedDossierReport | null>(null);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchDossierData = async () => {
    if (!problemId) return;
    setLoading(true);
    try {
      const res = await api.get(`/ai-agent/student/submissions-dossier/${problemId}`);
      if (res.data) {
        setSubmissions(res.data.submissions || []);
        if (res.data.cachedDossier) {
          setDossierReport(res.data.cachedDossier);
        }
      }
    } catch (err) {
      console.error('Failed to fetch submissions dossier:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && problemId) {
      fetchDossierData();
      setExpandedIndex(0);
    }
  }, [isOpen, problemId]);

  const handleGenerateOrRefreshReport = async () => {
    if (!problemId || generatingReport) return;
    setGeneratingReport(true);
    try {
      const res = await api.post(`/ai-agent/student/generate-dossier/${problemId}`);
      if (res.data?.dossierReport) {
        setDossierReport(res.data.dossierReport);
        setActiveTab('llmReport');
      }
    } catch (err: any) {
      console.error('Failed to generate dossier:', err);
      alert(err.response?.data?.message || 'Không thể tạo báo cáo chẩn đoán lúc này.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (!isOpen) return null;

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[100000001] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
    >
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-stone-200 animate-in zoom-in-95 duration-200">
        <div className="p-5 bg-gradient-to-r from-orange-600 via-amber-600 to-orange-500 text-white flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/30 text-white flex items-center justify-center shrink-0 shadow-xs backdrop-blur-xs">
              <History className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base text-white tracking-tight drop-shadow-2xs">
                  Hồ Sơ Toàn Bộ Lịch Sử Nộp Bài & Báo Cáo Chẩn Đoán AI
                </h3>
                {dossierReport?.persistedInDb && (
                  <span className="px-2 py-0.5 rounded-full bg-white/20 border border-white/30 text-white text-[10px] font-mono font-bold flex items-center gap-1 backdrop-blur-xs">
                    <Database className="w-3 h-3 text-white" />
                    <span>Đã lưu DB</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-orange-100 font-medium mt-0.5 drop-shadow-2xs">
                Bài tập: <strong className="text-white underline">{problemTitle || 'Đang làm bài'}</strong> • Truy vết chi tiết từng lần nộp & phân tích prompt nén
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleGenerateOrRefreshReport}
              disabled={generatingReport || submissions.length === 0}
              className="px-3 py-1.5 bg-white/20 hover:bg-white/30 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs flex items-center gap-1.5 active:scale-95 border border-white/30 backdrop-blur-xs"
              title="Tổng hợp và nén dữ liệu từ các lần nộp gửi tới Gemini LLM"
            >
              {generatingReport ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                  <span>LLM đang tạo báo cáo...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                  <span>{dossierReport ? 'Cập nhật Phân tích LLM' : 'Sinh Báo Cáo LLM'}</span>
                </>
              )}
            </button>

            <button
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-xl text-white/80 hover:text-white transition-colors cursor-pointer border-none bg-transparent"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-6 pt-3 border-b border-stone-200 bg-stone-50/70 flex items-center justify-between shrink-0">
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('submissions')}
              className={`px-4 py-2.5 font-bold text-xs rounded-t-xl transition-all cursor-pointer border-b-2 flex items-center gap-2 ${
                activeTab === 'submissions'
                  ? 'border-orange-500 text-orange-600 bg-white shadow-2xs'
                  : 'border-transparent text-stone-500 hover:text-stone-800 bg-transparent'
              }`}
            >
              <FileCode className="w-4 h-4" />
              <span>Toàn bộ {submissions.length} Lần Nộp Bài</span>
              <span className="px-1.5 py-0.2 bg-stone-200 text-stone-700 rounded-full text-[10px] font-mono">
                {submissions.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('llmReport')}
              className={`px-4 py-2.5 font-bold text-xs rounded-t-xl transition-all cursor-pointer border-b-2 flex items-center gap-2 ${
                activeTab === 'llmReport'
                  ? 'border-orange-500 text-orange-600 bg-white shadow-2xs'
                  : 'border-transparent text-stone-500 hover:text-stone-800 bg-transparent'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Báo Cáo Chẩn Đoán Gemini LLM (Từ Prompt Nén)</span>
              {dossierReport && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </button>
          </div>

          <div className="text-[11px] text-stone-400 font-medium pb-2">
            {dossierReport?.generatedAt && (
              <span>Lưu lúc: {new Date(dossierReport.generatedAt).toLocaleTimeString('vi-VN')}</span>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 font-sans">
          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center gap-3 text-stone-400">
              <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
              <span className="text-xs font-bold">Đang nạp toàn bộ hồ sơ nộp bài từ cơ sở dữ liệu...</span>
            </div>
          ) : activeTab === 'submissions' ? (
            <div className="space-y-4">
              {submissions.length === 0 ? (
                <div className="text-center py-16 text-stone-400 text-xs">
                  Chưa có lần nộp bài nào được ghi nhận cho bài tập này.
                </div>
              ) : (
                submissions.map((sub, idx) => {
                  const isExpanded = expandedIndex === idx;
                  const isAc = sub.verdict === 'AC' || sub.score === 100;
                  const isCE = sub.verdict.includes('COMPILATION') || sub.verdict === 'CTE' || sub.verdict === 'CE';
                  const isTLE = sub.verdict.includes('TIME') || sub.verdict === 'TLE';
                  const isWA = sub.verdict.includes('WRONG') || sub.verdict === 'WA';

                  const badgeStyle = isAc
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : isCE
                    ? 'bg-purple-100 text-purple-800 border-purple-300'
                    : isTLE
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-rose-100 text-rose-800 border-rose-300';

                  return (
                    <div
                      key={sub.id}
                      className="border border-stone-200 rounded-2xl overflow-hidden shadow-2xs transition-all bg-white"
                    >
                      <div
                        onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                        className="p-4 bg-stone-50/70 hover:bg-stone-100/70 flex items-center justify-between cursor-pointer transition-colors border-b border-stone-200/60"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-xl bg-white border border-stone-200 flex items-center justify-center text-xs font-mono font-black text-stone-700 shadow-2xs">
                            #{sub.attemptNumber}
                          </span>

                          <span
                            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-black border ${badgeStyle}`}
                          >
                            {sub.verdict}
                          </span>

                          <div className="text-xs text-stone-600 flex items-center gap-2">
                            <span>Điểm: <strong className="font-mono text-stone-900">{sub.score}</strong></span>
                            <span>•</span>
                            <span>Thời gian: <strong className="font-mono text-stone-900">{sub.runtimeMs}ms</strong></span>
                            <span>•</span>
                            <span className="text-stone-400 font-mono text-[11px]">
                              {new Date(sub.createdAt).toLocaleTimeString('vi-VN')} {new Date(sub.createdAt).toLocaleDateString('vi-VN')}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-stone-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-stone-400" />
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="p-4 space-y-4 bg-white animate-in slide-in-from-top-1 duration-150">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5">
                                <Code2 className="w-3.5 h-3.5 text-orange-500" />
                                <span>Mã Nguồn Đã Nộp (Lần #{sub.attemptNumber}):</span>
                              </span>

                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleCopyCode(sub.id, sub.code)}
                                  className="px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all border-none"
                                >
                                  {copiedId === sub.id ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span>Đã chép</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>Sao chép</span>
                                    </>
                                  )}
                                </button>

                                {onInjectCode && (
                                  <button
                                    onClick={() => {
                                      onInjectCode(sub.code);
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all border-none"
                                    title="Nạp lại đoạn mã của lần nộp này vào Monaco Editor"
                                  >
                                    <Zap className="w-3 h-3" />
                                    <span>Nạp vào Editor</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <pre className="p-3.5 bg-stone-900 text-stone-100 rounded-xl font-mono text-xs overflow-x-auto max-h-60 leading-relaxed shadow-inner">
                              {sub.code}
                            </pre>
                          </div>

                          {sub.detailedLogs ? (
                            <div className="space-y-1.5">
                              <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider flex items-center gap-1.5">
                                <Terminal className="w-3.5 h-3.5" />
                                <span>Log Lỗi Biên Dịch / Chấm Bài (System Output):</span>
                              </span>
                              <pre className="p-3 bg-rose-950/20 border border-rose-200 text-rose-900 rounded-xl font-mono text-[11px] overflow-x-auto max-h-40 leading-relaxed">
                                {sub.detailedLogs}
                              </pre>
                            </div>
                          ) : (
                            <div className="text-[11px] text-stone-400 italic">
                              Hệ thống không ghi nhận log lỗi biên dịch đặc biệt cho lần nộp này.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {dossierReport ? (
                <>
                  <div className="p-4 bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200 rounded-2xl flex items-start gap-3 shadow-2xs">
                    <Zap className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1">
                      <h5 className="font-extrabold text-orange-950 flex items-center gap-2">
                        <span>Đã Nén {dossierReport.compressedTelemetry.totalAttemptsAnalyzed} Lần Nộp Bài Cho Gemini 3.1 Flash-Lite</span>
                        <span className="px-2 py-0.2 bg-orange-600 text-white rounded text-[9px] font-mono font-bold uppercase">
                          Prompt Compressed
                        </span>
                      </h5>
                      <p className="text-orange-900 leading-relaxed font-medium">
                        Chuỗi nộp: <strong className="font-mono">{dossierReport.compressedTelemetry.verdictsSummary}</strong>.
                        Mã nguồn và log lỗi được nén thành vector chẩn đoán, loại bỏ boilerplate trước khi LLM suy luận sư phạm.
                      </p>
                    </div>
                  </div>

                  <div className="p-6 bg-white border border-stone-200 rounded-2xl shadow-sm text-xs leading-relaxed text-stone-850 space-y-4 whitespace-pre-wrap font-sans">
                    {dossierReport.analysis}
                  </div>

                  <div className="flex items-center justify-between text-[11.5px] text-stone-500 font-medium px-1">
                    <span className="flex items-center gap-1.5 text-emerald-700">
                      <Database className="w-4 h-4 text-emerald-600" />
                      <span>Báo cáo này đã được lưu vĩnh viễn trong Database (`pedagogical_decisions`) để bạn và Giảng viên tra cứu lại bất cứ lúc nào.</span>
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-center py-20 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 border border-orange-200 flex items-center justify-center mx-auto">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <h4 className="font-extrabold text-sm text-stone-900">
                    Chưa có Báo cáo Chẩn đoán LLM cho bài tập này
                  </h4>
                  <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                    Hệ thống sẽ nén dữ liệu từ {submissions.length} lần nộp bài của bạn và gửi tới Gemini 3.1 Flash-Lite để phân tích sâu chuỗi sai lầm và lưu vào cơ sở dữ liệu.
                  </p>
                  <button
                    onClick={handleGenerateOrRefreshReport}
                    disabled={generatingReport || submissions.length === 0}
                    className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs rounded-xl shadow-sm transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {generatingReport ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang xử lý nén và phân tích...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Tạo Báo Cáo Chẩn Đoán Ngay</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};

export default SubmissionsDiagnosticDossierModal;
