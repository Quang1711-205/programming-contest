import React, { useState } from 'react';
import { Plus, Layout } from 'lucide-react';

interface WebCustomProblemFormProps {
  onAddCustomPractice: (questionObj: any) => void;
}

export const WebCustomProblemForm: React.FC<WebCustomProblemFormProps> = ({
  onAddCustomPractice,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [webTemplateCode, setWebTemplateCode] = useState('');
  const [notes, setNotes] = useState('');
  const [points, setPoints] = useState<number>(1);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      alert('Vui lòng nhập Tên bài tập Web Frontend.');
      return;
    }

    const newCustomProb = {
      id: `custom_web_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'CUSTOM_PRACTICE',
      practiceType: 'WEB_FRONTEND',
      title: title.trim(),
      description: description.trim(),
      webTemplateCode: webTemplateCode.trim(),
      notes: notes.trim(),
      points: Number(points) || 1,
    };

    onAddCustomPractice(newCustomProb);

    setTitle('');
    setDescription('');
    setWebTemplateCode('');
    setNotes('');
    setPoints(1);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-1 text-xs">
      <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-xl text-[11px] text-purple-900 flex items-center gap-2">
        <Layout className="w-4 h-4 text-purple-600 shrink-0" />
        <span>⚡ <strong>Cấu hình Bài tập Web Frontend Riêng:</strong> Chỉ lưu trong Đề kiểm tra chương này.</span>
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Tên bài tập Web Frontend*</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: Thiết kế giao diện Card sản phẩm bằng HTML & CSS Flexbox"
          className="w-full px-3 py-2 border border-stone-200 rounded-xl outline-none focus:border-purple-500 font-bold"
        />
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Mô tả đề bài & Yêu cầu thực hành*</label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Tạo thẻ sản phẩm gồm hình ảnh, tên, giá và nút Thêm vào giỏ hàng..."
          className="w-full px-3 py-2 border border-stone-200 rounded-xl outline-none focus:border-purple-500"
        />
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Mẫu Code Ban Đầu (Template Code HTML/CSS)</label>
        <textarea
          rows={4}
          value={webTemplateCode}
          onChange={(e) => setWebTemplateCode(e.target.value)}
          placeholder="<!DOCTYPE html><html><head><style>/* CSS here */</style></head><body>...</body></html>"
          className="w-full px-3 py-2 border border-purple-200 bg-slate-900 text-purple-300 font-mono text-[11px] rounded-xl outline-none focus:border-purple-500"
        />
      </div>

      <div className="space-y-1">
        <label className="font-bold text-stone-800 block">Lưu ý / Ghi chú cho học viên</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ví dụ: Sử dụng thuộc tính display: flex; align-items: center;..."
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

      <button
        type="submit"
        className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-extrabold rounded-xl shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 mt-2"
      >
        <Plus className="w-4 h-4" />
        <span>+ Thêm Bài Tập Web Riêng Này</span>
      </button>
    </form>
  );
};
