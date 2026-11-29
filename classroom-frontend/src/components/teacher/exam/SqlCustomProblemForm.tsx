import React, { useState, useEffect } from 'react';
import { Plus, Database, Code, HelpCircle, Save, XCircle, Tag } from 'lucide-react';
import { DKT_SKILL_TAGS } from '../../../pages/teacher/SubjectManagementPage';

interface SqlCustomProblemFormProps {
  onAddCustomPractice: (questionObj: any) => void;
  editingQuestion?: any;
  onCancelEdit?: () => void;
}

export const SqlCustomProblemForm: React.FC<SqlCustomProblemFormProps> = ({
  onAddCustomPractice,
  editingQuestion,
  onCancelEdit,
}) => {
  const [skillTag, setSkillTag] = useState<string>('Database_SQL');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sqlInitScript, setSqlInitScript] = useState('');
  const [sqlSolutionQuery, setSqlSolutionQuery] = useState('');
  const [notes, setNotes] = useState('');
  const [points, setPoints] = useState<number>(1);

  useEffect(() => {
    if (editingQuestion && editingQuestion.type === 'CUSTOM_PRACTICE') {
      setTitle(editingQuestion.title || '');
      setDescription(editingQuestion.description || '');
      setSqlInitScript(editingQuestion.sqlInitScript || '');
      setSqlSolutionQuery(editingQuestion.sqlSolutionQuery || '');
      setNotes(editingQuestion.notes || '');
      setPoints(Number(editingQuestion.points) || 1);
      if (editingQuestion.skillTag) setSkillTag(editingQuestion.skillTag);
    }
  }, [editingQuestion?.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      alert('Vui lòng nhập Tên bài tập SQL.');
      return;
    }

    const newCustomProb = {
      id: editingQuestion?.id || `custom_sql_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'CUSTOM_PRACTICE',
      practiceType: 'SQL',
      skillTag: skillTag || 'Database_SQL',
      title: title.trim(),
      description: description.trim(),
      sqlInitScript: sqlInitScript.trim(),
      sqlSolutionQuery: sqlSolutionQuery.trim(),
      notes: notes.trim(),
      points: Number(points) || 1,
    };

    onAddCustomPractice(newCustomProb);

    setTitle('');
    setDescription('');
    setSqlInitScript('');
    setSqlSolutionQuery('');
    setNotes('');
    setPoints(1);
    if (onCancelEdit) onCancelEdit();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-1 text-xs">
      <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 flex items-center gap-2">
        <Database className="w-4 h-4 text-blue-600 shrink-0" />
        <span>⚡ <strong>Cấu hình Bài tập SQL Riêng:</strong> Bài tập SQL này chỉ lưu trong Đề kiểm tra chương này, không lưu vào Ngân hàng bài tập chung.</span>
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
        <label className="font-bold text-stone-800 block">Tên bài tập SQL*</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: Truy vấn danh sách Sinh viên có điểm từ 8.0 trở lên"
          className="w-full px-3 py-2 border border-stone-200 rounded-xl outline-none focus:border-blue-500 font-bold"
        />
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Mô tả đề bài & Yêu cầu thực hành SQL*</label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Ví dụ: Viết câu lệnh SELECT lấy ho_ten, diem_tb từ bảng sinh_vien sắp xếp giảm dần theo diem_tb..."
          className="w-full px-3 py-2 border border-stone-200 rounded-xl outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="font-bold text-stone-800 block">Script Khởi Tạo CSDL (DDL & DML mẫu)</label>
          <span className="text-[10px] text-stone-400">CREATE TABLE & INSERT Data</span>
        </div>
        <textarea
          rows={3}
          value={sqlInitScript}
          onChange={(e) => setSqlInitScript(e.target.value)}
          placeholder="CREATE TABLE sinh_vien (id INT, ho_ten VARCHAR(100), diem_tb FLOAT); INSERT INTO sinh_vien VALUES (1, 'Nguyen Van A', 8.5);"
          className="w-full px-3 py-2 border border-blue-200 bg-slate-900 text-emerald-400 font-mono text-[11px] rounded-xl outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="font-bold text-stone-800 block">Câu Lệnh SQL Đáp Án Mẫu (Query chuẩn)</label>
          <span className="text-[10px] text-stone-400">Dùng chấm bài tự động</span>
        </div>
        <textarea
          rows={2}
          value={sqlSolutionQuery}
          onChange={(e) => setSqlSolutionQuery(e.target.value)}
          placeholder="SELECT ho_ten, diem_tb FROM sinh_vien WHERE diem_tb >= 8.0 ORDER BY diem_tb DESC;"
          className="w-full px-3 py-1.5 border border-blue-200 bg-slate-900 text-blue-300 font-mono text-[11px] rounded-xl outline-none focus:border-blue-500"
        />
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Lưu ý / Ghi chú cho học viên</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ví dụ: Chú ý tên bảng viết thường, sắp xếp đúng thứ tự yêu cầu..."
          className="w-full px-3 py-1.5 border border-amber-200 bg-amber-50/40 rounded-xl text-xs outline-none focus:border-amber-400 text-stone-800"
        />
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Số điểm cho bài tập này</label>
        <input
          type="number"
          min={1}
          max={10}
          value={points}
          onChange={(e) => setPoints(Number(e.target.value))}
          className="w-32 px-3 py-1.5 border border-stone-200 rounded-xl font-bold"
        />
      </div>

      <div className="flex items-center gap-2 mt-2">
        {editingQuestion && (
          <button
            type="button"
            onClick={() => {
              setTitle('');
              setDescription('');
              setSqlInitScript('');
              setSqlSolutionQuery('');
              setNotes('');
              setPoints(1);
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
            editingQuestion ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
          } text-white font-extrabold rounded-xl shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95`}
        >
          {editingQuestion ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{editingQuestion ? 'Lưu Thay Đổi Bài Tập SQL' : '+ Thêm Bài Tập SQL Riêng Này'}</span>
        </button>
      </div>
    </form>
  );
};
