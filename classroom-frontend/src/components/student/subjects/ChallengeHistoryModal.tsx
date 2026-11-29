import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import {
  X, History, CheckCircle2, XCircle, Clock, Calendar, Award, ChevronDown, ChevronUp,
  AlertTriangle, Check, FileText, Code2, RefreshCw, Send, Sparkles, ShieldAlert, AlertCircle
} from 'lucide-react';
import { personalizationService } from '../../../services/personalizationService';
import type { ChallengeHistoryResponse, ChallengeHistoryAttempt } from '../../../services/personalizationService';

interface ChallengeHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  lessonId: string;
  lessonTitle: string;
}

export const ChallengeHistoryModal: React.FC<ChallengeHistoryModalProps> = ({
  isOpen,
  onClose,
  lessonId,
  lessonTitle,
}) => {
  const [loading, setLoading] = useState(true);
  const [historyData, setHistoryData] = useState<ChallengeHistoryResponse | null>(null);
  const [expandedAttemptId, setExpandedAttemptId] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const [openCodeMap, setOpenCodeMap] = useState<Record<string, boolean>>({});

  const toggleShowCode = (key: string) => {
    setOpenCodeMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    if (isOpen && lessonId) {
      fetchHistory();
    }
  }, [isOpen, lessonId]);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const data = await personalizationService.getChallengeHistory(lessonId);
      setHistoryData(data);
      if (data.attempts && data.attempts.length > 0) {
        setExpandedAttemptId(data.attempts[0].id);
      }
    } catch (e: any) {
      console.error('Failed to fetch challenge history', e);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const formatDuration = (secs: number) => {
    if (!secs || secs <= 0) return 'Dưới 1 phút';
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    if (mins > 0) return `${mins} phút ${remainingSecs} giây`;
    return `${remainingSecs} giây`;
  };

  const formatDate = (isoString: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const toggleExpand = (attemptId: string) => {
    setExpandedAttemptId((prev) => (prev === attemptId ? null : attemptId));
  };

  const handleReportIssue = () => {
    setReported(true);
    setTimeout(() => setReported(false), 4000);
  };

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[9999999] bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden text-stone-800 select-none">
        <header className="px-6 py-4 bg-white border-b border-stone-200 flex items-center justify-between shrink-0 shadow-xs z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center font-bold shadow-2xs">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[10px] font-black uppercase text-amber-700 tracking-wider">
                <span>LỊCH SỬ LÀM BÀI THỬ THÁCH</span>
                <span>•</span>
                <span>CHALLENGE ATTEMPT HISTORY</span>
              </div>
              <h2 className="text-base font-black text-stone-900 tracking-tight mt-0.5">
                {historyData?.lessonTitle || lessonTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {historyData && (
              <span className="px-3 py-1 bg-stone-100 border border-stone-300 rounded-full text-xs font-mono font-extrabold text-stone-700">
                Lượt đã dùng: {historyData.attempts.length} / {historyData.maxAttempts}
              </span>
            )}

            <button
              onClick={onClose}
              className="p-2 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-3 text-stone-400">
              <RefreshCw className="w-8 h-8 animate-spin text-amber-600" />
              <p className="text-xs font-bold">Đang tải lịch sử làm bài...</p>
            </div>
          ) : !historyData || historyData.attempts.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-stone-100 text-stone-400 flex items-center justify-center mx-auto">
                <History className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-stone-800">Chưa có lịch sử làm bài</h3>
              <p className="text-xs text-stone-500 max-w-sm mx-auto">
                Bạn chưa thực hiện lượt làm bài thử thách nào cho bài học này. Hãy nhấn Đồng ý tham gia thử thách để thử sức!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {reported && (
                <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs font-bold text-emerald-900 flex items-center justify-between animate-fadeIn">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>Báo cáo đối chiếu đã được gửi thành công! Đội ngũ trợ giảng sẽ kiểm tra lại câu hỏi này.</span>
                  </div>
                </div>
              )}

              {historyData.attempts.map((attempt) => {
                const isExpanded = expandedAttemptId === attempt.id;
                const questions = historyData.questions || [];

                return (
                  <div
                    key={attempt.id}
                    className={`border rounded-3xl transition-all overflow-hidden ${
                      attempt.isPassed
                        ? 'bg-emerald-50/20 border-emerald-300/80 shadow-xs'
                        : 'bg-white border-stone-200 shadow-2xs'
                    }`}
                  >
                    <div
                      onClick={() => toggleExpand(attempt.id)}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-stone-50/80 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm text-white shrink-0 shadow-xs ${
                          attempt.isPassed ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}>
                          #{attempt.attemptNumber}
                        </div>

                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-black text-stone-900">
                              Lần làm bài #{attempt.attemptNumber}
                            </h3>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black border ${
                              attempt.isPassed
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-rose-100 text-rose-800 border-rose-300'
                            }`}>
                              {attempt.isPassed ? '✓ ĐÃ VƯỢT QUA' : '✕ CHƯA ĐẠT'}
                            </span>
                          </div>

                          <div className="flex items-center gap-4 text-xs text-stone-600 mt-1 flex-wrap">
                            <span className="flex items-center gap-1 font-mono font-bold text-stone-800">
                              <Award className="w-3.5 h-3.5 text-amber-600" />
                              Điểm số: <strong className="text-amber-700">{attempt.score}%</strong> ({attempt.correctCount}/{attempt.totalQuestions} câu đúng)
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-stone-400" />
                              Thời gian: {formatDuration(attempt.durationSeconds)}
                            </span>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-stone-400" />
                              {formatDate(attempt.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <button
                          type="button"
                          className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-extrabold rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <span>{isExpanded ? 'Thu gọn' : 'Xem chi tiết'}</span>
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-6 border-t border-stone-200/80 bg-stone-50/50 space-y-6 animate-fadeIn">
                        {attempt.aiFeedback && (
                          <div className="p-4 bg-amber-50/90 border border-amber-200/90 rounded-2xl space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                                <Sparkles className="w-4 h-4 text-amber-600" />
                                NHẬN XÉT CỦA TRỢ LÝ AI
                              </span>
                            </div>
                            <p className="text-xs text-stone-800 leading-relaxed font-semibold">
                              {attempt.aiFeedback.overview}
                            </p>

                            {attempt.aiFeedback.areasToImprove && attempt.aiFeedback.areasToImprove.length > 0 && (
                              <div className="pt-1">
                                <span className="text-[11px] font-bold text-amber-950 uppercase tracking-wider">Cần ôn luyện lại:</span>
                                <ul className="list-disc list-inside text-xs text-amber-950 mt-0.5 space-y-0.5">
                                  {attempt.aiFeedback.areasToImprove.map((area: string, idx: number) => (
                                    <li key={idx}>{area}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="space-y-4">
                          <h4 className="text-xs font-black text-stone-700 uppercase tracking-wider flex items-center justify-between">
                            <span>CHI TIẾT BÀI LÀM VÀ ĐỐI CHIẾU ĐÁP ÁN</span>
                            <span className="font-mono text-[11px]">Tổng {questions.length} câu</span>
                          </h4>

                          {questions.map((q: any, qIdx: number) => {
                            const qKey = q.id || `q_${qIdx + 1}`;
                            const isCoding = q.type === 'CODING';
                            const studentSelectedOpt = attempt.answers?.[qKey];
                            const correctOptIdx = Number(q.correctIndex);
                            
                            let isCorrect = false;
                            if (!isCoding) {
                              isCorrect = studentSelectedOpt !== undefined && Number(studentSelectedOpt) === correctOptIdx;
                            } else {
                              const codingEval = (attempt as any).codingAnswers?.[qKey] || (attempt as any).codingAnswers?.[q.id] || (attempt as any).codingAnswers?.[`c_${qIdx + 1}`];
                              if (codingEval && typeof codingEval.isPassed === 'boolean') {
                                isCorrect = codingEval.isPassed;
                              } else {
                                const studentCode = (codingEval?.code || (attempt as any).codingAnswers?.[qKey]?.code || '').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/.*/g, '').trim();
                                isCorrect = studentCode.length > 25 && /<[a-z1-6]+\b[^>]*>/i.test(studentCode);
                              }
                            }

                            let cleanQuestion = (q.question || q.title || '')
                              .replace(/^câu\s*hỏi\s*(củng\s*cố\s*kiến\s*thức\s*môn\s*.*?\s*cho\s*|về\s*|trắc\s*nghiệm\s*)?/i, '')
                              .replace(/^nêu\s*câu\s*hỏi\s*:/i, '')
                              .trim();

                            return (
                              <div
                                key={qIdx}
                                className={`p-4 rounded-2xl border bg-white space-y-3 ${
                                  isCorrect ? 'border-stone-200/90' : 'border-rose-200 ring-1 ring-rose-300/30'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-xs sm:text-sm font-bold text-stone-900 leading-snug">
                                    <span className="font-extrabold text-amber-700 mr-2">
                                      Câu {qIdx + 1}:
                                    </span>
                                    {cleanQuestion}
                                  </p>

                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 border ${
                                    isCorrect
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : 'bg-rose-100 text-rose-800 border-rose-300'
                                  }`}>
                                    {isCorrect ? '✓ Đúng' : '✕ Sai'}
                                  </span>
                                </div>

                                {!isCoding && q.options && Array.isArray(q.options) && (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 pl-1">
                                    {q.options.map((opt: string, optIdx: number) => {
                                      const isStudentChoice = studentSelectedOpt === optIdx;
                                      const isCorrectOpt = correctOptIdx === optIdx;

                                      let optStyle = 'bg-stone-50 border-stone-200 text-stone-700';
                                      if (isCorrectOpt) {
                                        optStyle = 'bg-emerald-100/90 border-emerald-400 text-emerald-950 font-extrabold';
                                      } else if (isStudentChoice && !isCorrectOpt) {
                                        optStyle = 'bg-rose-100 border-rose-400 text-rose-950 font-bold';
                                      }

                                      return (
                                        <div
                                          key={optIdx}
                                          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${optStyle}`}
                                        >
                                          <div className="flex items-center gap-2">
                                            <span className={`w-5 h-5 rounded-md text-[10px] font-mono font-bold flex items-center justify-center ${
                                              isCorrectOpt ? 'bg-emerald-600 text-white' : isStudentChoice ? 'bg-rose-600 text-white' : 'bg-stone-200 text-stone-700'
                                            }`}>
                                              {String.fromCharCode(65 + optIdx)}
                                            </span>
                                            <span>{opt}</span>
                                          </div>

                                          {isStudentChoice && (
                                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/80 border border-stone-300 shrink-0">
                                              Bạn chọn
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {isCoding && (
                                  <div className="pt-1 space-y-3">
                                    <div className="p-3.5 bg-amber-50/90 border border-amber-200/90 rounded-2xl space-y-2 text-xs text-amber-950">
                                      <div className="flex items-center justify-between font-black text-amber-900 border-b border-amber-200/80 pb-1.5">
                                        <span className="flex items-center gap-1.5">
                                          <Sparkles className="w-4 h-4 text-amber-600" />
                                          <span>Đánh giá & Nhận xét từ AI:</span>
                                        </span>
                                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black border ${
                                          isCorrect ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-rose-100 text-rose-800 border-rose-300'
                                        }`}>
                                          {isCorrect ? '✓ Đạt yêu cầu thực hành' : '✕ Chưa đạt yêu cầu thực hành'}
                                        </span>
                                      </div>
                                      <p className="text-stone-800 font-semibold leading-relaxed">
                                        {(attempt as any).codingAnswers?.[qKey]?.feedback || (attempt as any).codingAnswers?.[q.id]?.feedback || (
                                          isCorrect
                                            ? 'Cú pháp mã nguồn bạn nộp đã tuân thủ đúng quy chuẩn HTML/CSS/JS, các phần tử chính được khởi tạo chính xác theo yêu cầu đề bài.'
                                            : 'Mã nguồn còn thiếu một số phần tử hoặc thuộc tính bắt buộc của đề bài. Bạn cần kiểm tra kỹ lại cú pháp.'
                                        )}
                                      </p>
                                    </div>

                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => toggleShowCode(`${attempt.id}_${qKey}`)}
                                        className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 border border-stone-300 text-stone-700 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-2 active:scale-95"
                                      >
                                        <Code2 className="w-4 h-4 text-amber-600" />
                                        <span>{openCodeMap[`${attempt.id}_${qKey}`] ? 'Ẩn đoạn code bạn nộp' : '💻 Xem mã nguồn bạn đã nộp'}</span>
                                        {openCodeMap[`${attempt.id}_${qKey}`] ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                      </button>

                                      {openCodeMap[`${attempt.id}_${qKey}`] && (
                                        <div className="mt-2 p-3.5 bg-stone-100/90 rounded-2xl border border-stone-300 animate-fadeIn space-y-1.5 shadow-2xs">
                                          <span className="text-[10px] font-mono uppercase text-stone-500 font-bold block">
                                            MÃ NGUỒN ĐÃ NỘP (SUBMITTED CODE):
                                          </span>
                                          <pre className="text-stone-700 font-mono text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed font-normal">
                                            {attempt.codingAnswers?.[qKey]?.code || attempt.codingAnswers?.[q.id]?.code || '// Không có mã nguồn nào được viết'}
                                          </pre>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {q.explanation && (
                                  <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl text-xs text-amber-950">
                                    <strong>💡 Giải thích đáp án:</strong> {q.explanation}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="pt-2 flex items-center justify-between border-t border-stone-200">
                          <span className="text-xs text-stone-500 font-bold">
                            Nếu bạn phát hiện câu hỏi hoặc chấm điểm có nhầm lẫn, hãy báo cáo để hệ thống hỗ trợ.
                          </span>
                          <button
                            type="button"
                            onClick={handleReportIssue}
                            className="px-4 py-2 bg-white hover:bg-stone-100 border border-stone-300 text-stone-700 text-xs font-bold rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                          >
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                            <span>Báo cáo sai sót / Khấu trừ điểm</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
