import React, { useState, useEffect } from 'react';
import { Plus, Code2, Tag, Save, XCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { DKT_SKILL_TAGS } from '../../../pages/teacher/SubjectManagementPage';

interface AlgoCustomProblemFormProps {
  onAddCustomPractice: (questionObj: any) => void;
  editingQuestion?: any;
  onCancelEdit?: () => void;
}

export const AlgoCustomProblemForm: React.FC<AlgoCustomProblemFormProps> = ({
  onAddCustomPractice,
  editingQuestion,
  onCancelEdit,
}) => {
  const [skillTag, setSkillTag] = useState<string>('Input and Output');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [testCases, setTestCases] = useState<Array<{ input: string; output: string; points: number; isSample: boolean }>>([
    { input: '', output: '', points: 5, isSample: true }
  ]);
  const [notes, setNotes] = useState('');
  const [points, setPoints] = useState<number>(2.5);

  useEffect(() => {
    if (editingQuestion && editingQuestion.type === 'CUSTOM_PRACTICE') {
      setTitle(editingQuestion.title || '');
      setDescription(editingQuestion.description || '');
      setNotes(editingQuestion.notes || '');
      setPoints(Number(editingQuestion.points) || 2.5);
      if (editingQuestion.skillTag) setSkillTag(editingQuestion.skillTag);

      if (editingQuestion.testCases && Array.isArray(editingQuestion.testCases) && editingQuestion.testCases.length > 0) {
        setTestCases(editingQuestion.testCases.map((tc: any) => ({
          input: tc.input || '',
          output: tc.output || tc.expectedOutput || '',
          points: Number(tc.points) || 5,
          isSample: tc.isSample !== undefined ? Boolean(tc.isSample) : true
        })));
      } else if (editingQuestion.input || editingQuestion.expectedOutput) {
        setTestCases([{
          input: editingQuestion.input || '',
          output: editingQuestion.expectedOutput || '',
          points: 5,
          isSample: true
        }]);
      }
    }
  }, [editingQuestion?.id]);

  const handleAddTestCase = () => {
    setTestCases(prev => [...prev, { input: '', output: '', points: 5, isSample: false }]);
  };

  const handleRemoveTestCase = (index: number) => {
    if (testCases.length === 1) {
      alert('Bài tập cần có ít nhất 1 Test Case để chấm bài.');
      return;
    }
    setTestCases(prev => prev.filter((_, i) => i !== index));
  };

  const handleTestCaseChange = (index: number, field: string, val: any) => {
    setTestCases(prev => prev.map((tc, i) => i === index ? { ...tc, [field]: val } : tc));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      alert('Vui lòng nhập Tên bài tập Thuật toán.');
      return;
    }

    const firstInput = testCases[0]?.input || '';
    const firstOutput = testCases[0]?.output || '';

    const newCustomProb = {
      id: editingQuestion?.id || `custom_algo_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'CUSTOM_PRACTICE',
      practiceType: 'ALGO',
      skillTag: skillTag || 'Input and Output',
      title: title.trim(),
      description: description.trim(),
      input: firstInput,
      expectedOutput: firstOutput,
      testCases: testCases.map(tc => ({
        input: tc.input.trim(),
        output: tc.output.trim(),
        points: Number(tc.points) || 5,
        isSample: Boolean(tc.isSample)
      })),
      notes: notes.trim(),
      points: Number(points) || 2.5,
    };

    onAddCustomPractice(newCustomProb);

    setTitle('');
    setDescription('');
    setTestCases([{ input: '', output: '', points: 5, isSample: true }]);
    setNotes('');
    setPoints(2.5);
    if (onCancelEdit) onCancelEdit();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-1 text-xs">
      <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-center gap-2">
        <Code2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>⚡ <strong>Cấu hình Bài tập Lập trình / Thuật toán Riêng:</strong> Chỉ lưu trong Đề kiểm tra chương này.</span>
      </div>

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
        <label className="font-bold text-stone-800 block">Tên bài tập Thuật toán*</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: Nhập và định dạng thông tin hóa đơn"
          className="w-full px-3 py-2 border border-stone-200 rounded-xl outline-none focus:border-emerald-500 font-bold text-stone-900"
        />
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Mô tả đề bài & Yêu cầu thực hành*</label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Yêu cầu cụ thể của bài toán lập trình..."
          className="w-full px-3 py-2 border border-stone-200 rounded-xl outline-none focus:border-emerald-500 text-stone-900"
        />
      </div>

      <div className="space-y-2 pt-1 border-t border-stone-200">
        <div className="flex items-center justify-between">
          <label className="font-extrabold text-stone-900 text-xs flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Danh Sách Test Cases Chấm Bài (*) ({testCases.length} bộ test)</span>
          </label>
          <button
            type="button"
            onClick={handleAddTestCase}
            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold text-[11px] rounded-lg border border-emerald-200 flex items-center gap-1 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600" />
            <span>+ Thêm Test Case</span>
          </button>
        </div>

        <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
          {testCases.map((tc, idx) => (
            <div key={idx} className="p-3 bg-stone-50 border border-stone-200 rounded-xl space-y-2 relative">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-black text-stone-700 flex items-center gap-1.5">
                  Test Case #{idx + 1}
                  {tc.isSample && (
                    <span className="px-1.5 py-0.2 bg-blue-100 text-blue-800 rounded font-bold text-[9px]">Mẫu (Sample)</span>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-[10px] text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tc.isSample}
                      onChange={(e) => handleTestCaseChange(idx, 'isSample', e.target.checked)}
                      className="w-3.5 h-3.5 text-emerald-600 rounded cursor-pointer"
                    />
                    <span>Testcase Mẫu</span>
                  </label>
                  {testCases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTestCase(idx)}
                      className="p-1 text-stone-400 hover:text-red-600 transition-colors cursor-pointer"
                      title="Xóa test case này"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-500" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-stone-500 block">Input (Đầu vào)</label>
                  <textarea
                    rows={2}
                    value={tc.input}
                    onChange={(e) => handleTestCaseChange(idx, 'input', e.target.value)}
                    placeholder="Ví dụ: Ao\n3\n150000"
                    className="w-full px-2.5 py-1 bg-white border border-stone-200 rounded-lg font-mono text-[11px] outline-none focus:border-emerald-500 text-stone-900"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-stone-500 block">Expected Output (Đầu ra chuẩn)</label>
                  <textarea
                    rows={2}
                    value={tc.output}
                    onChange={(e) => handleTestCaseChange(idx, 'output', e.target.value)}
                    placeholder="Ví dụ: Ten: Ao, So luong: 3, Thanh tien: 450000"
                    className="w-full px-2.5 py-1 bg-white border border-stone-200 rounded-lg font-mono text-[11px] outline-none focus:border-emerald-500 text-stone-900"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Lưu ý / Ghi chú cho học viên</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ví dụ: Độ phức tạp thời gian O(N log N)..."
          className="w-full px-3 py-1.5 border border-amber-200 bg-amber-50/40 rounded-xl text-xs outline-none focus:border-amber-400 text-stone-800"
        />
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Số điểm cho bài tập này</label>
        <input
          type="number"
          step="0.5"
          min={0.5}
          max={10}
          value={points}
          onChange={(e) => setPoints(Number(e.target.value))}
          className="w-32 px-3 py-1.5 border border-stone-200 rounded-xl font-bold text-stone-900"
        />
      </div>

      <div className="flex items-center gap-2 mt-2">
        {editingQuestion && (
          <button
            type="button"
            onClick={() => {
              setTitle('');
              setDescription('');
              setTestCases([{ input: '', output: '', points: 5, isSample: true }]);
              setNotes('');
              setPoints(2.5);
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
            editingQuestion ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-emerald-600 hover:bg-emerald-700'
          } text-white font-extrabold rounded-xl shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95`}
        >
          {editingQuestion ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{editingQuestion ? 'Lưu Thay Đổi Bài Tập Thuật Toán' : '+ Thêm Bài Tập Thuật Toán Riêng Này'}</span>
        </button>
      </div>
    </form>
  );
};
