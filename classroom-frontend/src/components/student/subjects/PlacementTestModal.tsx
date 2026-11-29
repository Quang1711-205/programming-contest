import React, { useState, useEffect } from 'react';
import { personalizationService } from '../../../services/personalizationService';
import { Sparkles, CheckCircle2, AlertCircle, ArrowRight, ShieldCheck, RefreshCw, X, Award } from 'lucide-react';

interface PlacementTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjectId: string;
  subjectTitle: string;
  topics: any[];
  onCompleted: (skippedLessonIds: string[]) => void;
}

export const PlacementTestModal: React.FC<PlacementTestModalProps> = ({
  isOpen,
  onClose,
  subjectId,
  subjectTitle,
  topics,
  onCompleted,
}) => {
  const [step, setStep] = useState<'SELF_ASSESS' | 'TEST' | 'RESULT'>('SELF_ASSESS');
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [testQuestions, setTestQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<any>(null);

  if (!isOpen) return null;

  const allLessons = topics.flatMap((t) => (t.lessons || []).map((l: any) => ({ ...l, topicName: t.name })));

  const toggleLesson = (id: string) => {
    setSelectedLessonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAll = () => {
    setSelectedLessonIds(allLessons.map((l) => l.id));
  };

  const clearAll = () => {
    setSelectedLessonIds([]);
  };

  const handleStartTest = async () => {
    if (selectedLessonIds.length === 0) {
      alert('Vui lòng chọn ít nhất 1 bài học bạn đã nắm vững.');
      return;
    }

    setLoading(true);
    try {
      const data = await personalizationService.generatePlacementTest(subjectId, selectedLessonIds);
      if (!data.questions || data.questions.length === 0) {
        const submitData = await personalizationService.submitPlacementTest(subjectId, selectedLessonIds, {});
        setResult(submitData);
        setStep('RESULT');
      } else {
        setTestQuestions(data.questions);
        setStep('TEST');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tạo bài test kiểm chứng.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitTest = async () => {
    setLoading(true);
    try {
      const submitData = await personalizationService.submitPlacementTest(subjectId, selectedLessonIds, answers);
      setResult(submitData);
      setStep('RESULT');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi chấm bài test.');
    } finally {
      setLoading(false);
    }
  };

  const handleFinish = () => {
    onCompleted(result?.skippedLessonIds || []);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
      <div className="bg-white border border-stone-200 rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl space-y-0 my-8">
        <div className="p-6 bg-gradient-to-r from-orange-500 via-amber-500 to-yellow-500 text-white flex items-center justify-between">
          <div className="space-y-1">
            <span className="px-2.5 py-0.5 bg-white/20 text-white rounded-full text-[10px] font-black uppercase tracking-wider">
              Cá Nhân Hóa Lộ Trình
            </span>
            <h2 className="text-xl font-black flex items-center gap-2">
              <Sparkles className="w-5 h-5" />
              <span>Đánh Giá Năng Lực Đầu Vào (Placement Test)</span>
            </h2>
            <p className="text-xs text-white/90 font-medium">Môn học: {subjectTitle}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/20 rounded-2xl transition-colors cursor-pointer text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'SELF_ASSESS' && (
          <div className="p-6 space-y-6">
            <div className="p-4 bg-orange-50 border border-orange-200 rounded-2xl space-y-2 text-xs text-stone-700">
              <div className="flex items-center gap-2 font-bold text-orange-950">
                <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0" />
                <span>Hướng dẫn cá nhân hóa điểm xuất phát:</span>
              </div>
              <p className="leading-relaxed">
                Tích chọn các bài học bạn <strong>đã từng học hoặc nắm vững</strong> từ trước. Hệ thống sẽ tạo bài test kiểm chứng ngắn để bỏ qua các bài đã biết, giúp bạn tiết kiệm thời gian và rút ngắn lộ trình học tập!
              </p>
            </div>

            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-stone-700">
                Đã chọn: <strong className="text-orange-600 font-mono">{selectedLessonIds.length}</strong> / {allLessons.length} bài
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={selectAll}
                  className="px-3 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Chọn tất cả
                </button>
                <button
                  onClick={clearAll}
                  className="px-3 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-4 pr-1">
              {topics.map((t) => (
                <div key={t.id} className="space-y-2">
                  <h4 className="text-xs font-black text-stone-800 bg-stone-100 px-3 py-1.5 rounded-xl flex items-center justify-between">
                    <span>Chương: {t.name}</span>
                    <span className="text-[10px] font-mono text-stone-500">{t.lessons?.length || 0} bài</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-2">
                    {(t.lessons || []).map((l: any) => {
                      const isChecked = selectedLessonIds.includes(l.id);
                      return (
                        <label
                          key={l.id}
                          onClick={() => toggleLesson(l.id)}
                          className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-3 ${
                            isChecked
                              ? 'bg-orange-50 border-orange-300 text-orange-950 shadow-2xs'
                              : 'bg-white border-stone-200 hover:bg-stone-50 text-stone-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            className="w-4 h-4 text-orange-500 rounded border-stone-300 focus:ring-orange-400"
                          />
                          <span className="truncate">{l.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-stone-200">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-extrabold text-xs rounded-xl cursor-pointer"
              >
                Hủy bỏ
              </button>

              <button
                onClick={handleStartTest}
                disabled={loading}
                className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Đang khởi tạo bài test...</span>
                  </>
                ) : (
                  <>
                    <span>Tạo bài test kiểm chứng ({selectedLessonIds.length} bài)</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {step === 'TEST' && (
          <div className="p-6 space-y-6">
            <div className="flex items-center justify-between text-xs font-bold text-stone-700 bg-stone-100 p-3 rounded-xl">
              <span>Bài test kiểm chứng ({testQuestions.length} câu trắc nghiệm)</span>
              <span className="text-orange-600 font-mono">Đạt &gt;= 80% để bỏ qua bài đã tích</span>
            </div>

            <div className="max-h-96 overflow-y-auto space-y-6 pr-1">
              {testQuestions.map((q, idx) => (
                <div key={q.id || idx} className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3">
                  <div className="flex items-start gap-2">
                    <span className="px-2 py-0.5 bg-orange-500 text-white rounded text-[10px] font-mono font-bold">
                      Câu {idx + 1}
                    </span>
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-stone-500 font-bold block">Bài: {q.lessonTitle}</span>
                      <h4 className="text-xs font-black text-stone-900">{q.question}</h4>
                    </div>
                  </div>

                  <div className="space-y-2 pl-6">
                    {(q.options || []).map((opt: string, oIdx: number) => {
                      const isSelected = answers[q.id] === oIdx;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                          className={`w-full text-left p-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-orange-500 text-white border-orange-600 font-bold shadow-2xs'
                              : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          <span className="font-mono mr-2">{String.fromCharCode(65 + oIdx)}.</span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-stone-200">
              <button
                onClick={() => setStep('SELF_ASSESS')}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-extrabold text-xs rounded-xl cursor-pointer"
              >
                Quay lại chọn bài
              </button>

              <button
                onClick={handleSubmitTest}
                disabled={loading}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Đang chấm điểm...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Nộp bài & Hoàn tất Đánh Giá</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {step === 'RESULT' && (
          <div className="p-8 space-y-6 text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center shadow-inner">
              <Award className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-black text-stone-900">Đã Thiết Lập Lộ Trình Cá Nhân Hóa!</h3>
              <p className="text-xs text-stone-500 max-w-md mx-auto">
                Dựa vào bài test kiểm chứng đầu vào, hệ thống đã tối ưu hóa danh sách bài học dành riêng cho bạn.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 max-w-md mx-auto text-left">
              <div className="p-4 bg-orange-50 border border-orange-200 rounded-2xl space-y-1">
                <span className="text-[10px] font-bold text-orange-700 uppercase">Điểm kiểm chứng</span>
                <div className="text-2xl font-black text-orange-950 font-mono">{result?.testScore || 0}%</div>
              </div>

              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1">
                <span className="text-[10px] font-bold text-emerald-700 uppercase">Số bài được bỏ qua</span>
                <div className="text-2xl font-black text-emerald-950 font-mono">
                  {result?.skippedLessonCount || 0} bài
                </div>
              </div>
            </div>

            <button
              onClick={handleFinish}
              className="px-8 py-3 bg-orange-500 hover:bg-orange-600 text-white font-black text-xs rounded-2xl shadow-lg transition-all cursor-pointer inline-flex items-center gap-2"
            >
              <span>Vào Lộ Trình Cá Nhân Hóa Ngay</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
