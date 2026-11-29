import React, { useState, useEffect } from 'react';
import { Plus, Save, XCircle, Tag } from 'lucide-react';
import { DKT_SKILL_TAGS } from '../../../pages/teacher/SubjectManagementPage';

interface QuizQuestionFormProps {
  onAddQuiz: (questionObj: any) => void;
  editingQuestion?: any;
  onCancelEdit?: () => void;
}

export const QuizQuestionForm: React.FC<QuizQuestionFormProps> = ({
  onAddQuiz,
  editingQuestion,
  onCancelEdit,
}) => {
  const [skillTag, setSkillTag] = useState<string>('Input and Output');
  const [quizText, setQuizText] = useState('');
  const [quizOptA, setQuizOptA] = useState('');
  const [quizOptB, setQuizOptB] = useState('');
  const [quizOptC, setQuizOptC] = useState('');
  const [quizOptD, setQuizOptD] = useState('');
  const [quizCorrect, setQuizCorrect] = useState<number>(0);
  const [quizPoints, setQuizPoints] = useState<number>(1);
  const [quizExplanation, setQuizExplanation] = useState('');

  useEffect(() => {
    if (editingQuestion && editingQuestion.type === 'QUIZ') {
      setQuizText(editingQuestion.question || '');
      setQuizOptA(editingQuestion.options?.[0] || '');
      setQuizOptB(editingQuestion.options?.[1] || '');
      setQuizOptC(editingQuestion.options?.[2] || '');
      setQuizOptD(editingQuestion.options?.[3] || '');
      setQuizCorrect(Number(editingQuestion.correctOption) || 0);
      setQuizPoints(Number(editingQuestion.points) || 1);
      setQuizExplanation(editingQuestion.explanation || '');
      if (editingQuestion.skillTag) setSkillTag(editingQuestion.skillTag);
    }
  }, [editingQuestion?.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!quizText.trim()) {
      alert('Vui lòng nhập nội dung câu hỏi trắc nghiệm.');
      return;
    }
    if (!quizOptA.trim() || !quizOptB.trim()) {
      alert('Vui lòng nhập ít nhất 2 đáp án (A và B).');
      return;
    }

    const newQ = {
      id: editingQuestion?.id || `quiz_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'QUIZ',
      skillTag: skillTag || 'Input and Output',
      question: quizText.trim(),
      options: [quizOptA.trim(), quizOptB.trim(), quizOptC.trim(), quizOptD.trim()].filter(Boolean),
      correctOption: Number(quizCorrect),
      points: Number(quizPoints) || 1,
      explanation: quizExplanation.trim(),
    };

    onAddQuiz(newQ);

    setQuizText('');
    setQuizOptA('');
    setQuizOptB('');
    setQuizOptC('');
    setQuizOptD('');
    setQuizCorrect(0);
    setQuizPoints(1);
    setQuizExplanation('');
    if (onCancelEdit) onCancelEdit();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-1 text-xs">
      <div className="space-y-1">
        <label className="font-bold text-stone-800 flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-orange-600 shrink-0" />
          <span>Gán Nhãn DKT Skill Tag (*):</span>
        </label>
        <select
          value={skillTag}
          onChange={(e) => setSkillTag(e.target.value)}
          className="w-full px-3 py-2 border border-orange-200 bg-orange-50/40 rounded-xl outline-none focus:border-orange-500 font-bold text-stone-900"
        >
          {DKT_SKILL_TAGS.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Nội dung câu hỏi lý thuyết*</label>
        <textarea
          rows={3}
          value={quizText}
          onChange={(e) => setQuizText(e.target.value)}
          placeholder="Ví dụ: Mệnh đề nào trong SQL dùng để lọc dữ liệu theo điều kiện?"
          className="w-full px-3 py-2 border border-stone-200 rounded-xl outline-none focus:border-orange-500 text-stone-900"
        />
      </div>

      <div className="space-y-2">
        <label className="font-bold text-stone-800 block">Các đáp án lựa chọn (Tích chọn 1 đáp án ĐÚNG):</label>

        {[
          { label: 'Đáp án A*', val: quizOptA, setVal: setQuizOptA, idx: 0 },
          { label: 'Đáp án B*', val: quizOptB, setVal: setQuizOptB, idx: 1 },
          { label: 'Đáp án C (Tùy chọn)', val: quizOptC, setVal: setQuizOptC, idx: 2 },
          { label: 'Đáp án D (Tùy chọn)', val: quizOptD, setVal: setQuizOptD, idx: 3 },
        ].map((opt) => (
          <div key={opt.idx} className="flex items-center gap-2">
            <input
              type="radio"
              name="quizCorrectOpt"
              checked={quizCorrect === opt.idx}
              onChange={() => setQuizCorrect(opt.idx)}
              className="w-4 h-4 text-emerald-600 cursor-pointer"
              title="Tích chọn nếu đây là đáp án ĐÚNG"
            />
            <input
              type="text"
              value={opt.val}
              onChange={(e) => opt.setVal(e.target.value)}
              placeholder={opt.label}
              className={`flex-1 px-3 py-1.5 border rounded-xl outline-none text-xs ${
                quizCorrect === opt.idx ? 'border-emerald-500 bg-emerald-50/30 font-bold' : 'border-stone-200'
              }`}
            />
            {quizCorrect === opt.idx && (
              <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                ĐÚNG
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="space-y-1">
          <label className="font-bold text-stone-800 block">Điểm cho câu hỏi</label>
          <input
            type="number"
            min={1}
            max={10}
            value={quizPoints}
            onChange={(e) => setQuizPoints(Number(e.target.value))}
            className="w-full px-3 py-1.5 border border-stone-200 rounded-xl font-bold"
          />
        </div>

        <div className="space-y-1">
          <label className="font-bold text-stone-800 block">Giải thích đáp án (Tùy chọn)</label>
          <input
            type="text"
            value={quizExplanation}
            onChange={(e) => setQuizExplanation(e.target.value)}
            placeholder="Lời giải chi tiết..."
            className="w-full px-3 py-1.5 border border-stone-200 rounded-xl text-xs"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 mt-2">
        {editingQuestion && (
          <button
            type="button"
            onClick={() => {
              setQuizText('');
              setQuizOptA('');
              setQuizOptB('');
              setQuizOptC('');
              setQuizOptD('');
              setQuizCorrect(0);
              setQuizPoints(1);
              setQuizExplanation('');
              if (onCancelEdit) onCancelEdit();
            }}
            className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-extrabold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 active:scale-95"
          >
            <XCircle className="w-4 h-4 text-stone-500" />
            <span>Hủy Sửa</span>
          </button>
        )}

        <button
          type="submit"
          className={`flex-1 py-2.5 ${
            editingQuestion ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-orange-500 hover:bg-orange-600'
          } text-white font-extrabold rounded-xl shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95`}
        >
          {editingQuestion ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{editingQuestion ? 'Lưu Thay Đổi Câu Hỏi' : '+ Thêm Câu Hỏi Trắc Nghiệm'}</span>
        </button>
      </div>
    </form>
  );
};
