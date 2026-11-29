import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { BrainCircuit, ArrowRight, FileText, Play, Check, X, Code2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AiPracticeWorkspaceModal } from './AiPracticeWorkspaceModal';
import { personalizationService, type AiQuizItem, type AiExerciseItem } from '../../../services/personalizationService';

interface AiInsertedContentProps {
  lessonId: string;
  lessonTitle: string;
  subjectCode?: string;
  subjectName?: string;
  quizzes: AiQuizItem[];
  exercises: AiExerciseItem[];
  onRefresh: () => void;
  onSelectProblem?: (problemId: string, problemType?: string) => void;
}

export const AiInsertedContent: React.FC<AiInsertedContentProps> = ({
  lessonId,
  lessonTitle,
  subjectCode,
  subjectName,
  quizzes,
  exercises,
  onRefresh,
  onSelectProblem,
}) => {
  const navigate = useNavigate();
  const [showListModal, setShowListModal] = useState(false);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [initialTab, setInitialTab] = useState<'quiz' | 'exercise'>('exercise');
  const [isGenerating, setIsGenerating] = useState(false);

  const safeQuizzes = (quizzes || []).filter((q) => !q.lessonId || q.lessonId === lessonId);
  const rawExercises = (exercises || []).filter((ex) => !ex.lessonId || ex.lessonId === lessonId);
  
  const safeExercises: AiExerciseItem[] = [];
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  for (const ex of rawExercises) {
    const cleanT = ex.title.replace(/^\[Bài Bổ Trợ (AI|DKT)?\]\s*/i, '').trim();
    if (!seenIds.has(ex.id) && !seenTitles.has(cleanT)) {
      seenIds.add(ex.id);
      seenTitles.add(cleanT);
      safeExercises.push(ex);
    }
  }

  useEffect(() => {
    if (showListModal) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showListModal]);

  if (safeQuizzes.length === 0 && safeExercises.length === 0) {
    return null;
  }

  const completedQuizCount = safeQuizzes.filter((q) => q.isCompleted).length;
  const completedExCount = safeExercises.filter((ex) => ex.isCompleted).length;
  const totalItems = safeQuizzes.length + safeExercises.length;
  const totalCompleted = completedQuizCount + completedExCount;
  const isAllDone = totalItems > 0 && totalCompleted === totalItems;

  const handleOpenListModal = async () => {
    if (safeQuizzes.length === 0 && safeExercises.length === 0) {
      setIsGenerating(true);
      try {
        await personalizationService.evaluateStealthCheckpoint(lessonId, []);
        onRefresh();
      } catch (err) {
        console.error('Failed to auto-generate AI content:', err);
      } finally {
        setIsGenerating(false);
      }
    }
    setShowListModal(true);
  };

  const handleDoProblem = (exercise: AiExerciseItem) => {
    setShowListModal(false);
    const codeUpper = (subjectCode || '').toUpperCase();
    const isSql = codeUpper.includes('SQL');
    const isWeb = codeUpper.includes('WEB') || codeUpper.includes('FE');
    const probType = isWeb ? 'WEB_FRONTEND' : isSql ? 'SQL' : 'ALGO';

    if (onSelectProblem) {
      onSelectProblem(exercise.id, probType);
    } else {
      navigate(`/subject-practice/${exercise.id}`);
    }
  };

  return (
    <>
      <div className="bg-white border border-stone-200/90 rounded-3xl p-6 shadow-xs space-y-4 animate-fadeIn select-none">
        <div className="flex items-center justify-between border-b border-stone-150 pb-3 gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 min-w-0">
            <BrainCircuit className="w-5 h-5 text-purple-600 shrink-0" />
            <h3 className="text-sm font-extrabold text-stone-900 truncate">Gói Bài Tập Bổ Trợ</h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-purple-50 text-purple-700 border border-purple-200">
              {completedExCount}/{safeExercises.length > 0 ? safeExercises.length : 1} bài đã nộp
            </span>
            {isAllDone && (
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
                <span>Đã hoàn thành</span>
              </span>
            )}
          </div>
        </div>

        <p className="text-xs text-stone-600 leading-relaxed">
          Bài tập thực hành cá nhân hóa được hệ thống bóc tách từ kho bổ sung, bám sát các kỹ năng bạn còn thiếu, giúp bổ trợ và trau dồi thêm kỹ năng.
        </p>

        <button
          type="button"
          onClick={handleOpenListModal}
          disabled={isGenerating}
          className="w-full py-3 px-4 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold text-xs rounded-2xl shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-98 border-none"
        >
          <Play className="w-4 h-4 fill-white" />
          <span>{isGenerating ? 'Đang tạo bài bổ trợ AI...' : 'LÀM BÀI THỰC HÀNH BỔ TRỢ AI'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {showListModal && createPortal(
        <div className="fixed inset-0 z-[999999] bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 font-sans select-text w-screen h-screen">
          <div className="bg-white border border-stone-200 rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-4 animate-slideUp text-left max-h-[85vh] flex flex-col overflow-hidden my-auto">
            <div className="flex items-start justify-between border-b border-stone-150 pb-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <BrainCircuit className="w-5 h-5 text-purple-200" />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-900 tracking-tight">
                    DANH SÁCH BÀI TẬP BỔ TRỢ AI
                  </h3>
                  <p className="text-xs text-stone-500 font-semibold truncate max-w-sm">
                    Bài học: {lessonTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowListModal(false)}
                className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors border-none cursor-pointer bg-transparent"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {safeExercises.length > 0 ? (
                safeExercises.map((ex, idx) => {
                  const isDone = ex.isCompleted;
                  const displayTitle = ex.title.replace(/^\[Bài Bổ Trợ (AI|DKT)?\]\s*/i, '');
                  return (
                    <div
                      key={ex.id}
                      className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                        isDone
                          ? 'bg-emerald-50/60 border-emerald-200'
                          : 'bg-stone-50 hover:bg-purple-50/40 border-stone-200 hover:border-purple-300'
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-extrabold uppercase font-mono px-2 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-200">
                            Bài #{idx + 1}
                          </span>
                          {isDone ? (
                            <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-0.5">
                              <Check className="w-3 h-3 text-emerald-600" />
                              Đã hoàn thành
                            </span>
                          ) : ex.studentCode ? (
                            <span className="text-[10px] font-extrabold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300 flex items-center gap-0.5">
                              Chưa đạt (Cần nộp lại)
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
                              Chưa nộp
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-bold text-stone-900 line-clamp-1">
                          {displayTitle}
                        </h4>
                        {ex.knowledgeTag && (
                          <p className="text-[10.5px] text-stone-500 font-medium">
                            Kỹ năng: {ex.knowledgeTag}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDoProblem(ex)}
                        className={`px-4 py-2 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 border-none ${
                          isDone ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-purple-600 hover:bg-purple-700'
                        }`}
                      >
                        <span>{isDone ? 'Làm lại' : 'Làm bài'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="p-6 text-center text-xs text-stone-400 font-medium bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                  Đang tổng hợp danh sách bài tập bổ trợ AI cho bài học này...
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-stone-150 flex items-center justify-between gap-3 text-xs shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowListModal(false);
                  setShowWorkspaceModal(true);
                }}
                className="text-purple-700 font-bold hover:underline flex items-center gap-1 cursor-pointer border-none bg-transparent"
              >
                <Code2 className="w-3.5 h-3.5 text-purple-700" />
                <span>Mở không gian IDE AI trực tiếp</span>
              </button>

              <button
                type="button"
                onClick={() => setShowListModal(false)}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl border-none cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <AiPracticeWorkspaceModal
        isOpen={showWorkspaceModal}
        onClose={() => setShowWorkspaceModal(false)}
        lessonTitle={lessonTitle}
        subjectCode={subjectCode}
        subjectName={subjectName}
        quizzes={quizzes}
        exercises={exercises}
        initialTab={initialTab}
        onRefresh={onRefresh}
      />
    </>
  );
};
