import React, { useState, useEffect } from 'react';
import {
  X, Sparkles, Plus, Trash2, Check, RefreshCw, Save, Zap, HelpCircle,
  FileText, Code2, AlertCircle, CheckCircle2, Copy, Layers, ListFilter
} from 'lucide-react';
import { personalizationService, type LearningObjective } from '../../services/personalizationService';

interface TeacherLessonPersonalizationModalProps {
  lessonId: string;
  lessonTitle: string;
  isOpen: boolean;
  onClose: () => void;
}

export const TeacherLessonPersonalizationModal: React.FC<TeacherLessonPersonalizationModalProps> = ({
  lessonId,
  lessonTitle,
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'objectives' | 'challenge'>('objectives');

  const [objectives, setObjectives] = useState<LearningObjective[]>([]);
  const [loPrompt, setLoPrompt] = useState('');
  const [loadingLOs, setLoadingLOs] = useState(false);
  const [savingLOs, setSavingLOs] = useState(false);

  const [questions, setQuestions] = useState<any[]>([]);
  const [selectedQIndex, setSelectedQIndex] = useState<number | null>(null);
  const [passThreshold, setPassThreshold] = useState(90);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(15);
  const [maxAttempts, setMaxAttempts] = useState(2);
  const [cooldownHours, setCooldownHours] = useState(24);
  const [challengePrompt, setChallengePrompt] = useState('');
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [savingChallenge, setSavingChallenge] = useState(false);

  useEffect(() => {
    if (!isOpen || !lessonId) return;

    personalizationService.getTeacherChallengeTest(lessonId).then((data) => {
      setPassThreshold(data.passThreshold || 90);
      setTimeLimitMinutes(data.timeLimitMinutes || 15);
      setMaxAttempts(data.maxAttempts || 2);
      setCooldownHours(data.cooldownHours || 24);
      if (data.learningObjectives && data.learningObjectives.length > 0) {
        setObjectives(data.learningObjectives);
      }
      if (data.questions && data.questions.length > 0) {
        setQuestions(data.questions);
        setSelectedQIndex(0);
      }
    }).catch(() => {});
  }, [isOpen, lessonId]);

  if (!isOpen) return null;

  const handleAddObjective = () => {
    const newId = `LO${objectives.length + 1}`;
    setObjectives([...objectives, { id: newId, title: '', description: '' }]);
  };

  const handleRemoveObjective = (index: number) => {
    setObjectives(objectives.filter((_, idx) => idx !== index));
  };

  const handleUpdateObjective = (index: number, key: keyof LearningObjective, value: string) => {
    const updated = [...objectives];
    updated[index] = { ...updated[index], [key]: value };
    setObjectives(updated);
  };

  const handleAiGenerateLOs = async () => {
    setLoadingLOs(true);
    try {
      const res = await personalizationService.generateTeacherLearningObjectives(lessonId, loPrompt);
      if (res && res.objectives) {
        setObjectives(res.objectives);
      }
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Lỗi khi AI sinh Chuẩn đầu ra.');
    } finally {
      setLoadingLOs(false);
    }
  };

  const handleSaveLOs = async () => {
    setSavingLOs(true);
    try {
      await personalizationService.saveTeacherLearningObjectives(lessonId, objectives);
      alert('Đã lưu danh sách Chuẩn đầu ra bài học thành công!');
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Lỗi khi lưu Chuẩn đầu ra.');
    } finally {
      setSavingLOs(false);
    }
  };

  const handleAiGenerateChallenge = async () => {
    setLoadingChallenge(true);
    try {
      const res = await personalizationService.generateTeacherChallengeTest(lessonId, challengePrompt);
      if (res && res.questions) {
        setQuestions(res.questions);
        if (res.questions.length > 0) setSelectedQIndex(0);
      }
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Lỗi khi AI sinh đề test thử thách.');
    } finally {
      setLoadingChallenge(false);
    }
  };

  const handleSaveChallenge = async () => {
    setSavingChallenge(true);
    try {
      await personalizationService.saveTeacherChallengeTest(lessonId, {
        questionsJson: JSON.stringify(questions),
        passThreshold,
        timeLimitMinutes,
        maxAttempts,
        cooldownHours,
        isActive: true,
      });
      alert('Đã lưu bài test Thử thách cho bài học thành công!');
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Lỗi khi lưu bài test thử thách.');
    } finally {
      setSavingChallenge(false);
    }
  };

  const handleAddQuestion = (type: 'QUIZ' | 'CODING') => {
    const newQ = type === 'QUIZ' ? {
      id: `q_${Date.now()}`,
      type: 'QUIZ',
      question: 'Câu hỏi mới trắc nghiệm?',
      options: ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D'],
      correctIndex: 0,
      knowledgeTag: 'Cơ bản',
      learningObjectiveId: objectives[0]?.id || 'LO1',
      points: 1,
    } : {
      id: `c_${Date.now()}`,
      type: 'CODING',
      title: 'Bài tập thực hành mới',
      problemDescription: 'Mô tả bài tập thực hành...',
      sampleInput: '1',
      sampleOutput: '1',
      knowledgeTag: 'Thực hành',
      learningObjectiveId: objectives[0]?.id || 'LO1',
      points: 2,
    };

    const newArr = [...questions, newQ];
    setQuestions(newArr);
    setSelectedQIndex(newArr.length - 1);
  };

  const handleRemoveQuestion = (index: number) => {
    const newArr = questions.filter((_, idx) => idx !== index);
    setQuestions(newArr);
    if (selectedQIndex === index) {
      setSelectedQIndex(newArr.length > 0 ? Math.max(0, index - 1) : null);
    } else if (selectedQIndex !== null && selectedQIndex > index) {
      setSelectedQIndex(selectedQIndex - 1);
    }
  };

  const handleUpdateQuestion = (index: number, patch: Partial<any>) => {
    const newArr = [...questions];
    newArr[index] = { ...newArr[index], ...patch };
    setQuestions(newArr);
  };

  const handleUpdateOption = (qIndex: number, optIndex: number, text: string) => {
    const newArr = [...questions];
    const opts = [...(newArr[qIndex].options || [])];
    opts[optIndex] = text;
    newArr[qIndex] = { ...newArr[qIndex], options: opts };
    setQuestions(newArr);
  };

  const selectedQ = selectedQIndex !== null && questions[selectedQIndex] ? questions[selectedQIndex] : null;

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-6xl w-full h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden">
        <div className="h-16 px-6 bg-stone-50 border-b border-stone-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold shadow-2xs">
              <Zap className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h3 className="text-base font-black text-stone-900 leading-tight">
                QUẢN LÝ CÁ NHÂN HÓA — BÀI HỌC
              </h3>
              <p className="text-xs font-bold text-stone-500 truncate max-w-xs sm:max-w-md">{lessonTitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-stone-200/80 rounded-2xl">
              <button
                onClick={() => setActiveTab('objectives')}
                className={`px-4 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  activeTab === 'objectives' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                🎯 Chuẩn đầu ra (LOs)
              </button>
              <button
                onClick={() => setActiveTab('challenge')}
                className={`px-4 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  activeTab === 'challenge' ? 'bg-white text-amber-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                ⚡ Bài test Thử thách
              </button>
            </div>

            <button onClick={onClose} className="p-2 text-stone-400 hover:text-stone-700 rounded-xl transition-colors cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col">
          {activeTab === 'objectives' && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="p-4 bg-orange-50/70 border border-orange-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-orange-950 font-extrabold text-xs">
                    <Sparkles className="w-4 h-4 text-orange-600" />
                    <span>Hỗ trợ sinh gợi ý Chuẩn đầu ra (LOs) bằng AI</span>
                  </div>
                  <button
                    onClick={handleAiGenerateLOs}
                    disabled={loadingLOs}
                    className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {loadingLOs ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Sinh gợi ý từ AI</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={loPrompt}
                    onChange={(e) => setLoPrompt(e.target.value)}
                    placeholder="Nhập yêu cầu tùy chỉnh thêm cho AI (ví dụ: Bổ sung thêm chuẩn về tối ưu thuật toán...)"
                    className="flex-1 px-3.5 py-2 bg-white border border-orange-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-orange-300"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider">
                    DANH SÁCH CHUẨN ĐẦU RA BÀI HỌC ({objectives.length})
                  </h4>
                  <button
                    onClick={handleAddObjective}
                    className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm LO</span>
                  </button>
                </div>

                {objectives.map((lo, idx) => (
                  <div key={lo.id || idx} className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3 relative group">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-black text-orange-600 text-xs">{lo.id || `LO${idx + 1}`}</span>
                      <button
                        onClick={() => handleRemoveObjective(idx)}
                        className="p-1 text-stone-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={lo.title}
                        onChange={(e) => handleUpdateObjective(idx, 'title', e.target.value)}
                        placeholder="Tên ngắn gọn chuẩn đầu ra (vd: Hiểu cấu trúc thẻ list)"
                        className="px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs outline-none font-bold text-stone-900 focus:border-orange-400"
                      />
                      <input
                        type="text"
                        value={lo.description || ''}
                        onChange={(e) => handleUpdateObjective(idx, 'description', e.target.value)}
                        placeholder="Mô tả cụ thể kiến thức cần đạt..."
                        className="px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs outline-none text-stone-700 focus:border-orange-400"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={handleSaveLOs}
                disabled={savingLOs || objectives.length === 0}
                className="w-full py-3 bg-stone-900 hover:bg-stone-800 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {savingLOs ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Lưu danh sách Chuẩn đầu ra</span>
              </button>
            </div>
          )}

          {activeTab === 'challenge' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="p-4 bg-stone-50 border-b border-stone-200 shrink-0 space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-bold">
                  <div>
                    <label className="text-stone-500 block mb-1">Ngưỡng đạt (%):</label>
                    <input
                      type="number"
                      value={passThreshold}
                      onChange={(e) => setPassThreshold(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-white border border-stone-300 rounded-xl font-mono text-amber-700 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-stone-500 block mb-1">Thời gian (Phút):</label>
                    <input
                      type="number"
                      value={timeLimitMinutes}
                      onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-white border border-stone-300 rounded-xl font-mono text-stone-900 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-stone-500 block mb-1">Tối đa lượt thi:</label>
                    <input
                      type="number"
                      value={maxAttempts}
                      onChange={(e) => setMaxAttempts(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-white border border-stone-300 rounded-xl font-mono text-stone-900 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-stone-500 block mb-1">Thời gian chờ (h):</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={cooldownHours}
                      onChange={(e) => setCooldownHours(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-1.5 bg-white border border-stone-300 rounded-xl font-mono text-stone-900 outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                  <div className="flex-1 w-full flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                    <input
                      type="text"
                      value={challengePrompt}
                      onChange={(e) => setChallengePrompt(e.target.value)}
                      placeholder="Nhập yêu cầu thêm cho AI (ví dụ: Tập trung 70% trắc nghiệm vào phần vòng lặp...)"
                      className="w-full px-3 py-1.5 bg-white border border-amber-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-amber-300"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                    <button
                      onClick={handleAiGenerateChallenge}
                      disabled={loadingChallenge}
                      className="flex-1 sm:flex-none px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {loadingChallenge ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>Sinh đề bằng AI</span>
                    </button>

                    <button
                      onClick={handleSaveChallenge}
                      disabled={savingChallenge || questions.length === 0}
                      className="flex-1 sm:flex-none px-4 py-1.5 bg-stone-900 hover:bg-stone-800 text-white font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {savingChallenge ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-amber-400" />}
                      <span>Lưu đề thi</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex-1 flex overflow-hidden">
                <div className="w-full md:w-[38%] border-r border-stone-200 bg-stone-50/50 flex flex-col shrink-0">
                  <div className="p-3 bg-stone-100/80 border-b border-stone-200 flex items-center justify-between shrink-0">
                    <span className="text-xs font-black text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                      <ListFilter className="w-3.5 h-3.5 text-amber-600" />
                      <span>Danh sách câu hỏi ({questions.length})</span>
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleAddQuestion('QUIZ')}
                        className="px-2 py-1 bg-blue-100 hover:bg-blue-200 text-blue-800 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center gap-0.5"
                        title="Thêm thủ công 1 câu trắc nghiệm"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Quiz</span>
                      </button>
                      <button
                        onClick={() => handleAddQuestion('CODING')}
                        className="px-2 py-1 bg-purple-100 hover:bg-purple-200 text-purple-800 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center gap-0.5"
                        title="Thêm thủ công 1 bài coding"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Coding</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 space-y-2">
                    {questions.length === 0 ? (
                      <div className="p-8 text-center text-stone-400 space-y-2">
                        <HelpCircle className="w-8 h-8 mx-auto text-stone-300" />
                        <p className="text-xs font-bold">Chưa có câu hỏi nào trong đề thi.</p>
                        <p className="text-[11px]">Nhấn "Sinh đề bằng AI" hoặc tự thêm câu hỏi phía trên.</p>
                      </div>
                    ) : (
                      questions.map((q: any, qIdx: number) => {
                        const isSelected = selectedQIndex === qIdx;
                        const isQuiz = q.type === 'QUIZ';

                        return (
                          <div
                            key={q.id || qIdx}
                            onClick={() => setSelectedQIndex(qIdx)}
                            className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-1.5 relative group ${
                              isSelected
                                ? 'bg-white border-amber-500 shadow-md ring-2 ring-amber-400/30'
                                : 'bg-white/80 hover:bg-white border-stone-200 hover:border-stone-300'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-1.5">
                                <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-black ${
                                  isQuiz ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                                }`}>
                                  #{qIdx + 1} {isQuiz ? 'QUIZ' : 'CODING'}
                                </span>
                                <span className="text-[10px] font-mono text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                  {q.learningObjectiveId || q.knowledgeTag || 'LO1'}
                                </span>
                              </div>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveQuestion(qIdx);
                                }}
                                className="p-1 text-stone-300 hover:text-rose-600 rounded-lg transition-colors cursor-pointer opacity-0 group-hover:opacity-100"
                                title="Xóa câu hỏi này"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <p className="text-xs font-extrabold text-stone-900 line-clamp-2">
                              {isQuiz ? (q.question || 'Nội dung câu hỏi trắc nghiệm?') : (q.title || 'Tiêu đề bài tập thực hành')}
                            </p>

                            {isQuiz && q.options && (
                              <p className="text-[11px] text-stone-500 truncate">
                                Đáp án đúng: A{q.correctIndex + 1}. {q.options[q.correctIndex] || ''}
                              </p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="flex-1 bg-white flex flex-col overflow-y-auto p-5">
                  {!selectedQ ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-stone-400 space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-stone-100 flex items-center justify-center text-stone-400">
                        <FileText className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-stone-700">Chưa chọn câu hỏi nào</h4>
                        <p className="text-xs text-stone-500 mt-1 max-w-xs">
                          Click vào một câu hỏi ở danh sách bên trái để xem và chỉnh sửa thông tin chi tiết.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-5 animate-fadeIn">
                      <div className="pb-3 border-b border-stone-200 flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`px-2.5 py-1 rounded-xl text-xs font-mono font-black whitespace-nowrap inline-flex items-center ${
                            selectedQ.type === 'QUIZ' ? 'bg-blue-100 text-blue-800 border border-blue-200' : 'bg-purple-100 text-purple-800 border border-purple-200'
                          }`}>
                            Câu {selectedQIndex! + 1} - {selectedQ.type === 'QUIZ' ? 'Quiz' : 'Coding'}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-stone-600">
                            <span>Điểm số:</span>
                            <input
                              type="number"
                              value={selectedQ.points || 1}
                              onChange={(e) => handleUpdateQuestion(selectedQIndex!, { points: Number(e.target.value) })}
                              className="w-16 px-2 py-1 bg-stone-50 border border-stone-300 rounded-lg text-center font-mono font-bold outline-none"
                            />
                          </div>

                          <div className="flex items-center gap-1.5 text-xs font-bold text-stone-600">
                            <span className="shrink-0">Gắn LO:</span>
                            <select
                              value={selectedQ.learningObjectiveId || 'LO1'}
                              onChange={(e) => handleUpdateQuestion(selectedQIndex!, { learningObjectiveId: e.target.value })}
                              className="w-48 sm:w-56 px-2.5 py-1 bg-stone-50 border border-stone-300 rounded-lg font-mono text-xs font-bold outline-none truncate"
                              title="Chọn Chuẩn đầu ra (LO)"
                            >
                              {objectives.length === 0 ? (
                                <option value="LO1">LO1</option>
                              ) : (
                                objectives.map((lo) => {
                                  const rawTitle = (lo.title || lo.id).trim();
                                  const cleanTitle = rawTitle.length > 28 ? `${rawTitle.slice(0, 28)}...` : rawTitle;
                                  return (
                                    <option key={lo.id} value={lo.id} title={`${lo.id}: ${rawTitle}`}>
                                      {lo.id}: {cleanTitle}
                                    </option>
                                  );
                                })
                              )}
                            </select>
                          </div>
                        </div>
                      </div>

                      {selectedQ.type === 'QUIZ' && (
                        <div className="space-y-4">
                          <div>
                            <label className="text-xs font-black text-stone-700 block mb-1.5 uppercase tracking-wider">
                              Nội dung câu hỏi trắc nghiệm:
                            </label>
                            <textarea
                              rows={3}
                              value={selectedQ.question || ''}
                              onChange={(e) => handleUpdateQuestion(selectedQIndex!, { question: e.target.value })}
                              placeholder="Nhập nội dung câu hỏi..."
                              className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                            />
                          </div>

                          <div>
                            <label className="text-xs font-black text-stone-700 block mb-2 uppercase tracking-wider flex items-center justify-between">
                              <span>Các đáp án lựa chọn (Tích chọn ô tròn trước đáp án ĐÚNG):</span>
                              <span className="text-[11px] text-emerald-600 font-bold">● Đáp án đúng màu xanh</span>
                            </label>

                            <div className="space-y-2.5">
                              {(selectedQ.options || ['A', 'B', 'C', 'D']).map((opt: string, optIdx: number) => {
                                const isCorrect = selectedQ.correctIndex === optIdx;
                                const label = String.fromCharCode(65 + optIdx);

                                return (
                                  <div
                                    key={optIdx}
                                    className={`flex items-center gap-3 p-2.5 rounded-2xl border transition-all ${
                                      isCorrect
                                        ? 'bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-400/30'
                                        : 'bg-stone-50 border-stone-200'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={`correctOpt_${selectedQIndex}`}
                                      checked={isCorrect}
                                      onChange={() => handleUpdateQuestion(selectedQIndex!, { correctIndex: optIdx })}
                                      className="w-4 h-4 text-emerald-600 cursor-pointer accent-emerald-600"
                                    />
                                    <span className={`w-6 text-center font-mono font-black text-xs ${
                                      isCorrect ? 'text-emerald-700' : 'text-stone-500'
                                    }`}>
                                      {label}.
                                    </span>
                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={(e) => handleUpdateOption(selectedQIndex!, optIdx, e.target.value)}
                                      placeholder={`Nhập nội dung phương án ${label}...`}
                                      className="flex-1 px-3 py-1.5 bg-white border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:border-blue-400"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <label className="text-xs font-bold text-stone-500 block mb-1">
                              Tag kiến thức:
                            </label>
                            <input
                              type="text"
                              value={selectedQ.knowledgeTag || ''}
                              onChange={(e) => handleUpdateQuestion(selectedQIndex!, { knowledgeTag: e.target.value })}
                              placeholder="Ví dụ: Thẻ câu lệnh, Cú pháp cơ bản..."
                              className="w-full px-3.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-800 outline-none"
                            />
                          </div>
                        </div>
                      )}

                      {selectedQ.type === 'CODING' && (() => {
                        const getCodingConfigType = (q: any): 'WEB_FRONTEND' | 'SQL_DATABASE' | 'ALGORITHM_IO' => {
                          if (q.configType) return q.configType;
                          const textLower = `${q.title || ''} ${q.problemDescription || ''} ${lessonTitle || ''}`.toLowerCase();
                          if (textLower.includes('sql') || textLower.includes('truy vấn') || textLower.includes('database') || textLower.includes('cơ sở dữ liệu')) {
                            return 'SQL_DATABASE';
                          }
                          if (textLower.includes('html') || textLower.includes('css') || textLower.includes('web') || textLower.includes('giao diện') || textLower.includes('form') || textLower.includes('thẻ') || textLower.includes('bảng') || textLower.includes('list') || textLower.includes('liên kết')) {
                            return 'WEB_FRONTEND';
                          }
                          return 'ALGORITHM_IO';
                        };

                        const currentConfigType = getCodingConfigType(selectedQ);

                        return (
                          <div className="space-y-4">
                            <div className="p-3 bg-purple-50/60 border border-purple-200 rounded-2xl space-y-2">
                              <label className="text-xs font-black text-purple-950 block uppercase tracking-wider flex items-center justify-between">
                                <span>Loại cấu hình bài tập thực hành:</span>
                                <span className="text-[11px] text-purple-700 font-bold">Chuyển đổi linh hoạt theo môn học</span>
                              </label>

                              <div className="grid grid-cols-3 gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateQuestion(selectedQIndex!, { configType: 'WEB_FRONTEND' })}
                                  className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                                    currentConfigType === 'WEB_FRONTEND'
                                      ? 'bg-purple-600 text-white border-purple-600 shadow-xs ring-2 ring-purple-400/30'
                                      : 'bg-white hover:bg-stone-50 text-stone-700 border-stone-200'
                                  }`}
                                >
                                  <span>🌐 Web Frontend</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleUpdateQuestion(selectedQIndex!, { configType: 'SQL_DATABASE' })}
                                  className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                                    currentConfigType === 'SQL_DATABASE'
                                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs ring-2 ring-blue-400/30'
                                      : 'bg-white hover:bg-stone-50 text-stone-700 border-stone-200'
                                  }`}
                                >
                                  <span>🗄️ Bài tập SQL</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleUpdateQuestion(selectedQIndex!, { configType: 'ALGORITHM_IO' })}
                                  className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                                    currentConfigType === 'ALGORITHM_IO'
                                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs ring-2 ring-amber-400/30'
                                      : 'bg-white hover:bg-stone-50 text-stone-700 border-stone-200'
                                  }`}
                                >
                                  <span>⚡ I/O Thuật toán</span>
                                </button>
                              </div>
                            </div>

                            <div>
                              <label className="text-xs font-black text-stone-700 block mb-1.5 uppercase tracking-wider">
                                Tiêu đề bài tập thực hành:
                              </label>
                              <input
                                type="text"
                                value={selectedQ.title || ''}
                                onChange={(e) => handleUpdateQuestion(selectedQIndex!, { title: e.target.value })}
                                placeholder="Nhập tên bài tập..."
                                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
                              />
                            </div>

                            <div>
                              <label className="text-xs font-black text-stone-700 block mb-1.5 uppercase tracking-wider">
                                Mô tả yêu cầu đề bài:
                              </label>
                              <textarea
                                rows={4}
                                value={selectedQ.problemDescription || ''}
                                onChange={(e) => handleUpdateQuestion(selectedQIndex!, { problemDescription: e.target.value })}
                                placeholder="Mô tả chi tiết yêu cầu bài tập thực hành..."
                                className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
                              />
                            </div>

                            {currentConfigType === 'WEB_FRONTEND' && (
                              <div className="space-y-3 p-3.5 bg-purple-50/40 border border-purple-200/80 rounded-2xl">
                                <div className="flex items-center gap-1.5 text-xs font-black text-purple-900 uppercase tracking-wider">
                                  <span>🌐 Cấu hình Web Frontend (HTML / CSS / JS):</span>
                                </div>

                                <div>
                                  <label className="text-xs font-bold text-stone-700 block mb-1">
                                    Mã HTML / CSS ban đầu (Starter Code Template):
                                  </label>
                                  <textarea
                                    rows={3}
                                    value={selectedQ.starterCode || ''}
                                    onChange={(e) => handleUpdateQuestion(selectedQIndex!, { starterCode: e.target.value })}
                                    placeholder="VD: <!DOCTYPE html><html><body><!-- Viết mã của bạn ở đây --></body></html>"
                                    className="w-full px-3 py-2 bg-white border border-purple-200 rounded-xl font-mono text-xs text-stone-800 outline-none focus:border-purple-400"
                                  />
                                </div>

                                <div>
                                  <label className="text-xs font-bold text-stone-700 block mb-1">
                                    Thẻ HTML & Từ khóa bắt buộc (Phân cách bằng dấu phẩy):
                                  </label>
                                  <input
                                    type="text"
                                    value={selectedQ.requiredTags || ''}
                                    onChange={(e) => handleUpdateQuestion(selectedQIndex!, { requiredTags: e.target.value })}
                                    placeholder="VD: table, tr, th, td, colspan, rowspan"
                                    className="w-full px-3 py-2 bg-white border border-purple-200 rounded-xl text-xs font-mono text-stone-800 outline-none focus:border-purple-400"
                                  />
                                </div>

                                <div>
                                  <label className="text-xs font-bold text-stone-700 block mb-1">
                                    Gợi ý & Quy chuẩn kiểm tra giao diện (Validation Hints):
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={selectedQ.validationRules || ''}
                                    onChange={(e) => handleUpdateQuestion(selectedQIndex!, { validationRules: e.target.value })}
                                    placeholder="VD: Kiểm tra đúng cấu trúc thẻ <table> và gộp cột colspan..."
                                    className="w-full px-3 py-2 bg-white border border-purple-200 rounded-xl text-xs text-stone-800 outline-none focus:border-purple-400"
                                  />
                                </div>
                              </div>
                            )}

                            {currentConfigType === 'SQL_DATABASE' && (
                              <div className="space-y-3 p-3.5 bg-blue-50/40 border border-blue-200/80 rounded-2xl">
                                <div className="flex items-center gap-1.5 text-xs font-black text-blue-900 uppercase tracking-wider">
                                  <span>🗄️ Cấu hình Bài tập SQL (Cơ sở dữ liệu):</span>
                                </div>

                                <div>
                                  <label className="text-xs font-bold text-stone-700 block mb-1">
                                    Cấu trúc Bảng & Dữ liệu mẫu (Initial Schema DDL & Inserts):
                                  </label>
                                  <textarea
                                    rows={3}
                                    value={selectedQ.dbSchema || ''}
                                    onChange={(e) => handleUpdateQuestion(selectedQIndex!, { dbSchema: e.target.value })}
                                    placeholder="VD: CREATE TABLE NhanVien(id INT, ho_ten VARCHAR(100), luong INT); INSERT INTO NhanVien VALUES (1, 'An', 12000000);"
                                    className="w-full px-3 py-2 bg-white border border-blue-200 rounded-xl font-mono text-xs text-stone-800 outline-none focus:border-blue-400"
                                  />
                                </div>

                                <div>
                                  <label className="text-xs font-bold text-stone-700 block mb-1">
                                    Mẫu kết quả truy vấn kỳ vọng (Expected Query Result):
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={selectedQ.expectedResult || ''}
                                    onChange={(e) => handleUpdateQuestion(selectedQIndex!, { expectedResult: e.target.value })}
                                    placeholder="VD: Danh sách các dòng kết quả mong muốn trả về khi thực thi SQL..."
                                    className="w-full px-3 py-2 bg-white border border-blue-200 rounded-xl font-mono text-xs text-stone-800 outline-none focus:border-blue-400"
                                  />
                                </div>

                                <div>
                                  <label className="text-xs font-bold text-stone-700 block mb-1">
                                    Từ khóa SQL bắt buộc (Phân cách bằng dấu phẩy):
                                  </label>
                                  <input
                                    type="text"
                                    value={selectedQ.requiredKeywords || ''}
                                    onChange={(e) => handleUpdateQuestion(selectedQIndex!, { requiredKeywords: e.target.value })}
                                    placeholder="VD: SELECT, WHERE, ORDER BY, GROUP BY"
                                    className="w-full px-3 py-2 bg-white border border-blue-200 rounded-xl text-xs font-mono text-stone-800 outline-none focus:border-blue-400"
                                  />
                                </div>
                              </div>
                            )}

                            {currentConfigType === 'ALGORITHM_IO' && (
                              <div className="space-y-3 p-3.5 bg-amber-50/40 border border-amber-200/80 rounded-2xl">
                                <div className="flex items-center gap-1.5 text-xs font-black text-amber-900 uppercase tracking-wider">
                                  <span>⚡ Cấu hình I/O Thuật toán (C++, Java, Python):</span>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <div>
                                    <label className="text-xs font-bold text-stone-600 block mb-1">
                                      Đầu vào mẫu (Sample Input):
                                    </label>
                                    <textarea
                                      rows={3}
                                      value={selectedQ.sampleInput || ''}
                                      onChange={(e) => handleUpdateQuestion(selectedQIndex!, { sampleInput: e.target.value })}
                                      placeholder="Ví dụ: 5\n1 2 3 4 5"
                                      className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl font-mono text-xs text-stone-800 outline-none focus:border-amber-400"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-xs font-bold text-stone-600 block mb-1">
                                      Đầu ra mẫu (Sample Output):
                                    </label>
                                    <textarea
                                      rows={3}
                                      value={selectedQ.sampleOutput || ''}
                                      onChange={(e) => handleUpdateQuestion(selectedQIndex!, { sampleOutput: e.target.value })}
                                      placeholder="Ví dụ: 15"
                                      className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl font-mono text-xs text-stone-800 outline-none focus:border-amber-400"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            <div>
                              <label className="text-xs font-bold text-stone-500 block mb-1">
                                Tag kiến thức:
                              </label>
                              <input
                                type="text"
                                value={selectedQ.knowledgeTag || ''}
                                onChange={(e) => handleUpdateQuestion(selectedQIndex!, { knowledgeTag: e.target.value })}
                                placeholder="Ví dụ: Cấu trúc HTML, Thẻ Bảng, Cú pháp SQL..."
                                className="w-full px-3.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-800 outline-none"
                              />
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
