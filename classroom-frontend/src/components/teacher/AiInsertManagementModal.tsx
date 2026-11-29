import React, { useState, useEffect } from 'react';
import {
  FileText,
  Edit,
  Check,
  X,
  Trash2,
  Save,
  Search,
  Plus,
  ChevronDown,
  ChevronUp,
  Sparkles,
  AlertCircle,
  CheckCircle,
  HelpCircle,
  User,
  BookOpen,
  Calendar,
} from 'lucide-react';
import { subjectService } from '../../services/subjectService';

interface AiInsertManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjectId: string;
  subjectName?: string;
  subjectCode?: string;
  onDataChanged?: () => void;
}

export const AiInsertManagementModal: React.FC<AiInsertManagementModalProps> = ({
  isOpen,
  onClose,
  subjectId,
  subjectName,
  subjectCode,
  onDataChanged,
}) => {
  const [activeTab, setActiveTab] = useState<'QUIZ' | 'PRACTICE'>('QUIZ');
  const [loading, setLoading] = useState<boolean>(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [exercises, setExercises] = useState<any[]>([]);
  const [fetchedSubjectCode, setFetchedSubjectCode] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [expandedQuizIds, setExpandedQuizIds] = useState<Record<string, boolean>>({});
  const [expandedExIds, setExpandedExIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen && subjectId) {
      loadAiInsertData();
    }
  }, [isOpen, subjectId]);

  const loadAiInsertData = async () => {
    setLoading(true);
    try {
      const res = await subjectService.getTeacherSubjectAiInsertList(subjectId);
      setQuizzes(res.quizzes || []);
      setExercises(res.exercises || []);
      if (res.subjectCode) setFetchedSubjectCode(res.subjectCode);
      
      if (res.quizzes?.length > 0) setExpandedQuizIds({ [res.quizzes[0].id]: true });
      if (res.exercises?.length > 0) setExpandedExIds({ [res.exercises[0].id]: true });
    } catch (err) {
      console.error('Error loading AI insert list:', err);
      showToast('error', 'Không thể tải danh sách bài AI Insert.');
    } finally {
      setLoading(false);
    }
  };

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const effectiveCode = (fetchedSubjectCode || subjectCode || '').toUpperCase();
  const effectiveName = (subjectName || '').toLowerCase();
  const isSql = effectiveCode.includes('SQL') || effectiveCode.includes('CSDL') || effectiveName.includes('cơ sở dữ liệu') || effectiveName.includes('sql');

  if (!isOpen) return null;

  const filteredQuizzes = quizzes.filter(
    (q) =>
      q.lessonTitle?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.student?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.student?.sbd?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const filteredExercises = exercises.filter(
    (ex) =>
      ex.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ex.lessonTitle?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ex.student?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ex.student?.sbd?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleUpdateQuestion = (quizId: string, qIdx: number, field: string, value: any) => {
    setQuizzes((prev) =>
      prev.map((q) => {
        if (q.id !== quizId) return q;
        const newQuestions = [...(q.questions || [])];
        newQuestions[qIdx] = { ...newQuestions[qIdx], [field]: value };
        return { ...q, questions: newQuestions };
      }),
    );
  };

  const handleUpdateOption = (quizId: string, qIdx: number, optIdx: number, value: string) => {
    setQuizzes((prev) =>
      prev.map((q) => {
        if (q.id !== quizId) return q;
        const newQuestions = [...(q.questions || [])];
        const options = [...(newQuestions[qIdx].options || [])];
        options[optIdx] = value;
        newQuestions[qIdx] = { ...newQuestions[qIdx], options };
        return { ...q, questions: newQuestions };
      }),
    );
  };

  const handleAddQuestion = (quizId: string) => {
    setQuizzes((prev) =>
      prev.map((q) => {
        if (q.id !== quizId) return q;
        const newQuestions = [
          ...(q.questions || []),
          {
            id: `q_new_${Date.now()}`,
            question: 'Câu hỏi mới do Giảng viên thêm',
            options: ['Đáp án A', 'Đáp án B', 'Đáp án C', 'Đáp án D'],
            correctIndex: 0,
            explanation: '',
          },
        ];
        return { ...q, questions: newQuestions };
      }),
    );
  };

  const handleDeleteQuestion = (quizId: string, qIdx: number) => {
    setQuizzes((prev) =>
      prev.map((q) => {
        if (q.id !== quizId) return q;
        const newQuestions = (q.questions || []).filter((_: any, idx: number) => idx !== qIdx);
        return { ...q, questions: newQuestions };
      }),
    );
  };

  const handleSaveQuiz = async (quizId: string) => {
    const targetQuiz = quizzes.find((q) => q.id === quizId);
    if (!targetQuiz) return;

    setSavingId(quizId);
    try {
      await subjectService.updateTeacherAiInsertQuiz(quizId, {
        questions: targetQuiz.questions,
      });
      showToast('success', 'Đã lưu thành công nội dung bài Quiz!');
      if (onDataChanged) onDataChanged();
    } catch (err) {
      console.error('Save quiz error:', err);
      showToast('error', 'Lỗi khi lưu bài Quiz!');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa bộ Quiz AI này không?')) return;
    try {
      await subjectService.deleteTeacherAiInsertQuiz(quizId);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      showToast('success', 'Đã xóa bộ Quiz thành công!');
      if (onDataChanged) onDataChanged();
    } catch (err) {
      showToast('error', 'Lỗi khi xóa bài Quiz!');
    }
  };

  const handleUpdateExerciseField = (exId: string, field: string, value: any) => {
    setExercises((prev) =>
      prev.map((ex) => (ex.id === exId ? { ...ex, [field]: value } : ex)),
    );
  };

  const handleUpdateExerciseHint = (exId: string, hIdx: number, value: string) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exId) return ex;
        const hints = [...(ex.hints || [])];
        hints[hIdx] = value;
        return { ...ex, hints };
      }),
    );
  };

  const handleAddExerciseHint = (exId: string) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exId) return ex;
        return { ...ex, hints: [...(ex.hints || []), 'Gợi ý mới'] };
      }),
    );
  };

  const handleDeleteExerciseHint = (exId: string, hIdx: number) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exId) return ex;
        return { ...ex, hints: (ex.hints || []).filter((_: any, idx: number) => idx !== hIdx) };
      }),
    );
  };

  const handleSaveExercise = async (exId: string) => {
    const targetEx = exercises.find((ex) => ex.id === exId);
    if (!targetEx) return;

    setSavingId(exId);
    try {
      await subjectService.updateTeacherAiInsertExercise(exId, {
        title: targetEx.title,
        description: targetEx.description,
        difficulty: targetEx.difficulty,
        knowledgeTag: targetEx.knowledgeTag,
        sampleInput: targetEx.sampleInput,
        sampleOutput: targetEx.sampleOutput,
        hints: targetEx.hints,
      });
      showToast('success', 'Đã lưu bài tập thực hành thành công!');
      if (onDataChanged) onDataChanged();
    } catch (err) {
      console.error('Save exercise error:', err);
      showToast('error', 'Lỗi khi lưu bài tập thực hành!');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteExercise = async (exId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa bài tập thực hành này không?')) return;
    try {
      await subjectService.deleteTeacherAiInsertExercise(exId);
      setExercises((prev) => prev.filter((ex) => ex.id !== exId));
      showToast('success', 'Đã xóa bài tập thành công!');
      if (onDataChanged) onDataChanged();
    } catch (err) {
      showToast('error', 'Lỗi khi xóa bài tập!');
    }
  };

  const totalQuestionsCount = quizzes.reduce((acc, q) => acc + (q.questions?.length || 0), 0);

  return (
    <div className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 sm:p-6 animate-fadeIn">
      <div className="bg-white border border-stone-200 rounded-3xl w-full max-w-5xl h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-100 bg-stone-50/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-black text-stone-900 flex items-center gap-2 flex-wrap">
                <span>Quản lý & Chỉnh sửa nội dung AI Insert</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-extrabold">
                  {subjectName || 'Học phần'}
                </span>
                {isSql && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-black border border-indigo-200">
                    ⚡ CSDL SQL
                  </span>
                )}
              </h2>
              <p className="text-xs text-stone-500 font-medium">
                Xem lại, kiểm duyệt và chỉnh sửa các bài Quiz lý thuyết & Bài thực hành do AI tạo tự động.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 hover:text-stone-800 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {toastMsg && (
          <div
            className={`px-6 py-2.5 text-xs font-bold flex items-center gap-2 transition-all ${
              toastMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200' : 'bg-rose-50 text-rose-800 border-b border-rose-200'
            }`}
          >
            {toastMsg.type === 'success' ? <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
            <span>{toastMsg.text}</span>
          </div>
        )}

        <div className="px-6 py-3 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-2 p-1 bg-stone-100/80 rounded-2xl">
            <button
              onClick={() => setActiveTab('QUIZ')}
              className={`px-4 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'QUIZ' ? 'bg-white text-rose-600 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <FileText className="w-4 h-4 text-rose-500" />
              <span>Quiz lý thuyết ({quizzes.length} đề / {totalQuestionsCount} câu)</span>
            </button>

            <button
              onClick={() => setActiveTab('PRACTICE')}
              className={`px-4 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'PRACTICE' ? 'bg-white text-amber-600 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Edit className="w-4 h-4 text-amber-500" />
              <span>Bài thực hành ({exercises.length} bài)</span>
            </button>
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo tên bài học, sinh viên..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-800 focus:outline-none focus:border-purple-500 transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-stone-50/30">
          {loading ? (
            <div className="p-12 text-center text-xs font-bold text-stone-400 space-y-2">
              <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p>Đang tải danh sách bài AI Insert từ cơ sở dữ liệu...</p>
            </div>
          ) : activeTab === 'QUIZ' ? (
            filteredQuizzes.length === 0 ? (
              <div className="p-12 text-center text-xs font-bold text-stone-400 bg-white border border-stone-200 rounded-2xl">
                Không tìm thấy bài Quiz AI Insert nào.
              </div>
            ) : (
              filteredQuizzes.map((quiz, qIndex) => {
                const isExpanded = Boolean(expandedQuizIds[quiz.id]);
                const questions = quiz.questions || [];

                return (
                  <div key={quiz.id} className="bg-white border border-stone-200 rounded-2xl shadow-2xs overflow-hidden transition-all">
                    <div
                      onClick={() => setExpandedQuizIds((prev) => ({ ...prev, [quiz.id]: !prev[quiz.id] }))}
                      className="p-4 bg-stone-50/60 hover:bg-stone-50 flex items-center justify-between cursor-pointer border-b border-stone-100 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-xl bg-rose-100 text-rose-700 font-extrabold text-xs flex items-center justify-center shrink-0">
                          #{qIndex + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-extrabold text-stone-900 flex items-center gap-2 min-w-0">
                            <span className="truncate max-w-xs sm:max-w-md" title={quiz.lessonTitle}>{quiz.lessonTitle}</span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold shrink-0">
                              {questions.length} câu hỏi
                            </span>
                          </h4>
                          <div className="flex items-center gap-3 text-[11px] text-stone-500 font-medium mt-0.5">
                            <span className="flex items-center gap-1">
                              <User className="w-3 h-3 text-stone-400" />
                              <strong className="text-stone-700">{quiz.student?.name || 'Sinh viên'}</strong> ({quiz.student?.sbd || 'SV'})
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-stone-400" />
                              {new Date(quiz.createdAt).toLocaleDateString('vi-VN')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleSaveQuiz(quiz.id)}
                          disabled={savingId === quiz.id}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{savingId === quiz.id ? 'Đang lưu...' : 'Lưu Quiz'}</span>
                        </button>

                        <button
                          onClick={() => handleDeleteQuiz(quiz.id)}
                          className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-colors cursor-pointer"
                          title="Xóa bộ Quiz này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setExpandedQuizIds((prev) => ({ ...prev, [quiz.id]: !prev[quiz.id] }))}
                          className="p-1.5 text-stone-400 hover:text-stone-600 transition-colors"
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-5 space-y-6 bg-white">
                        {questions.map((q: any, qIdx: number) => (
                          <div key={qIdx} className="p-4 bg-stone-50/50 border border-stone-200 rounded-2xl space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-black text-rose-600 uppercase tracking-wider">
                                Câu hỏi #{qIdx + 1}
                              </span>
                              <button
                                onClick={() => handleDeleteQuestion(quiz.id, qIdx)}
                                className="text-xs text-rose-500 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Xóa câu này</span>
                              </button>
                            </div>

                            <div>
                              <label className="text-[11px] font-bold text-stone-600 block mb-1">Nội dung câu hỏi:</label>
                              <textarea
                                rows={2}
                                value={q.question || ''}
                                onChange={(e) => handleUpdateQuestion(quiz.id, qIdx, 'question', e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs font-semibold text-stone-900 focus:outline-none focus:border-purple-500"
                              />
                            </div>

                            <div>
                              <label className="text-[11px] font-bold text-stone-600 block mb-1.5">
                                Các đáp án lựa chọn (Tích tròn chọn đáp án đúng):
                              </label>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {(q.options || ['A', 'B', 'C', 'D']).map((opt: string, optIdx: number) => (
                                  <div
                                    key={optIdx}
                                    className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                                      Number(q.correctIndex) === optIdx ? 'bg-emerald-50/70 border-emerald-300' : 'bg-white border-stone-200'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={`correct_${quiz.id}_${qIdx}`}
                                      checked={Number(q.correctIndex) === optIdx}
                                      onChange={() => handleUpdateQuestion(quiz.id, qIdx, 'correctIndex', optIdx)}
                                      className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                                    />
                                    <span className="font-mono text-xs font-extrabold text-stone-500 w-4 shrink-0">
                                      {String.fromCharCode(65 + optIdx)}.
                                    </span>
                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={(e) => handleUpdateOption(quiz.id, qIdx, optIdx, e.target.value)}
                                      className="flex-1 px-2 py-1 bg-transparent text-xs font-medium text-stone-800 focus:outline-none"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div>
                              <label className="text-[11px] font-bold text-stone-600 block mb-1">Giải thích chi tiết (nếu có):</label>
                              <input
                                type="text"
                                value={q.explanation || ''}
                                onChange={(e) => handleUpdateQuestion(quiz.id, qIdx, 'explanation', e.target.value)}
                                placeholder="Nhập giải thích cho đáp án đúng..."
                                className="w-full px-3 py-1.5 bg-white border border-stone-200 rounded-xl text-xs text-stone-700 focus:outline-none focus:border-purple-500"
                              />
                            </div>
                          </div>
                        ))}

                        <button
                          onClick={() => handleAddQuestion(quiz.id)}
                          className="w-full py-2 bg-stone-50 hover:bg-stone-100 border border-dashed border-stone-300 text-stone-700 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-4 h-4 text-stone-500" />
                          <span>Thêm câu hỏi mới vào bộ Quiz</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : (
            filteredExercises.length === 0 ? (
              <div className="p-12 text-center text-xs font-bold text-stone-400 bg-white border border-stone-200 rounded-2xl">
                Không tìm thấy bài tập thực hành AI Insert nào.
              </div>
            ) : (
              filteredExercises.map((ex, exIndex) => {
                const isExpanded = Boolean(expandedExIds[ex.id]);

                return (
                  <div key={ex.id} className="bg-white border border-stone-200 rounded-2xl shadow-2xs overflow-hidden transition-all">
                    <div
                      onClick={() => setExpandedExIds((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))}
                      className="p-4 bg-stone-50/60 hover:bg-stone-50 flex items-center justify-between cursor-pointer border-b border-stone-100 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-xl bg-amber-100 text-amber-700 font-extrabold text-xs flex items-center justify-center shrink-0">
                          #{exIndex + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-extrabold text-stone-900 flex items-center gap-2 min-w-0">
                            <span className="truncate max-w-xs sm:max-w-md" title={ex.title}>{ex.title}</span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-bold shrink-0">
                              {ex.difficulty || 'EASY'}
                            </span>
                          </h4>
                          <div className="flex items-center gap-3 text-[11px] text-stone-500 font-medium mt-0.5 min-w-0">
                            <span className="flex items-center gap-1 truncate max-w-xs" title={ex.lessonTitle}>
                              <BookOpen className="w-3 h-3 text-stone-400 shrink-0" />
                              <span className="truncate">{ex.lessonTitle}</span>
                            </span>
                            <span className="shrink-0">•</span>
                            <span className="flex items-center gap-1 shrink-0">
                              <User className="w-3 h-3 text-stone-400" />
                              {ex.student?.name || 'Sinh viên'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleSaveExercise(ex.id)}
                          disabled={savingId === ex.id}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{savingId === ex.id ? 'Đang lưu...' : 'Lưu bài tập'}</span>
                        </button>

                        <button
                          onClick={() => handleDeleteExercise(ex.id)}
                          className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-colors cursor-pointer"
                          title="Xóa bài tập này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setExpandedExIds((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))}
                          className="p-1.5 text-stone-400 hover:text-stone-600 transition-colors"
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-5 space-y-4 bg-white">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="text-[11px] font-bold text-stone-600 block mb-1">Tên tiêu đề bài tập:</label>
                            <input
                              type="text"
                              value={ex.title || ''}
                              onChange={(e) => handleUpdateExerciseField(ex.id, 'title', e.target.value)}
                              className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-extrabold text-stone-900 focus:outline-none focus:border-amber-500"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-bold text-stone-600 block mb-1">Mức độ khó:</label>
                            <select
                              value={ex.difficulty || 'EASY'}
                              onChange={(e) => handleUpdateExerciseField(ex.id, 'difficulty', e.target.value)}
                              className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-800 focus:outline-none focus:border-amber-500"
                            >
                              <option value="EASY">EASY (Dễ)</option>
                              <option value="MEDIUM">MEDIUM (Vừa)</option>
                              <option value="HARD">HARD (Khó)</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-stone-600 block mb-1">Nội dung đề bài / Yêu cầu thực hành:</label>
                          <textarea
                            rows={4}
                            value={ex.description || ''}
                            onChange={(e) => handleUpdateExerciseField(ex.id, 'description', e.target.value)}
                            className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-800 focus:outline-none focus:border-amber-500"
                          />
                        </div>

                        {isSql ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-indigo-50/50 border border-indigo-150 rounded-2xl">
                            <div>
                              <label className="text-[11px] font-extrabold text-indigo-900 flex items-center gap-1.5 mb-1">
                                <span>Cấu hình bài tập SQL (Mã khởi tạo CSDL mẫu - SQL Init Script):</span>
                              </label>
                              <textarea
                                rows={4}
                                value={ex.sampleInput || ''}
                                onChange={(e) => handleUpdateExerciseField(ex.id, 'sampleInput', e.target.value)}
                                className="w-full px-3 py-2 bg-slate-900 text-slate-100 border border-slate-700 rounded-xl text-xs font-mono focus:outline-none focus:border-indigo-500 leading-relaxed"
                                placeholder={`CREATE TABLE sinh_vien (\n  id INT PRIMARY KEY,\n  ho_ten VARCHAR(50),\n  diem_tb FLOAT\n);\n\nINSERT INTO sinh_vien VALUES (1, 'Nguyen Van A', 8.5);`}
                              />
                              <span className="text-[10px] text-indigo-700 font-medium mt-1 block">
                                Mã SQL khởi tạo bảng & chèn dữ liệu mẫu cho bài tập SQL của học sinh.
                              </span>
                            </div>

                            <div>
                              <label className="text-[11px] font-extrabold text-indigo-900 block mb-1">Kết quả truy vấn kỳ vọng / Ghi chú SQL:</label>
                              <textarea
                                rows={4}
                                value={ex.sampleOutput || ''}
                                onChange={(e) => handleUpdateExerciseField(ex.id, 'sampleOutput', e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs font-mono text-stone-800 focus:outline-none focus:border-indigo-500"
                                placeholder="Mô tả kết quả truy vấn kỳ vọng..."
                              />
                              <span className="text-[10px] text-indigo-700 font-medium mt-1 block">
                                Mô tả dữ liệu / kết quả truy vấn kỳ vọng học sinh cần truy vấn được.
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-[11px] font-bold text-stone-600 block mb-1">Đầu vào mẫu (Sample Input):</label>
                              <textarea
                                rows={2}
                                value={ex.sampleInput || ''}
                                onChange={(e) => handleUpdateExerciseField(ex.id, 'sampleInput', e.target.value)}
                                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono text-stone-800 focus:outline-none focus:border-amber-500"
                                placeholder="N/A"
                              />
                            </div>

                            <div>
                              <label className="text-[11px] font-bold text-stone-600 block mb-1">Đầu ra mẫu (Sample Output):</label>
                              <textarea
                                rows={2}
                                value={ex.sampleOutput || ''}
                                onChange={(e) => handleUpdateExerciseField(ex.id, 'sampleOutput', e.target.value)}
                                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono text-stone-800 focus:outline-none focus:border-amber-500"
                                placeholder="N/A"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[11px] font-bold text-stone-600">Gợi ý bài tập (Hints):</label>
                            <button
                              onClick={() => handleAddExerciseHint(ex.id)}
                              className="text-xs text-amber-600 hover:text-amber-700 font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Thêm gợi ý</span>
                            </button>
                          </div>

                          <div className="space-y-2">
                            {(ex.hints || []).map((h: string, hIdx: number) => (
                              <div key={hIdx} className="flex items-center gap-2">
                                <span className="text-xs font-bold text-stone-400 shrink-0">#{hIdx + 1}</span>
                                <input
                                  type="text"
                                  value={h}
                                  onChange={(e) => handleUpdateExerciseHint(ex.id, hIdx, e.target.value)}
                                  className="flex-1 px-3 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-none focus:border-amber-500"
                                />
                                <button
                                  onClick={() => handleDeleteExerciseHint(ex.id, hIdx)}
                                  className="p-1 text-stone-400 hover:text-rose-600 transition-colors"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )
          )}
        </div>

        <div className="px-6 py-3 border-t border-stone-100 bg-stone-50/50 flex items-center justify-between shrink-0">
          <span className="text-xs font-bold text-stone-500">
            Mẹo: Các bài AI Insert sau khi chỉnh sửa sẽ được lưu trực tiếp vào cơ sở dữ liệu và hiển thị tương ứng cho Sinh viên.
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-stone-900 hover:bg-stone-800 text-white font-extrabold text-xs rounded-xl shadow-2xs transition-colors cursor-pointer"
          >
            Đóng cửa sổ
          </button>
        </div>
      </div>
    </div>
  );
};
