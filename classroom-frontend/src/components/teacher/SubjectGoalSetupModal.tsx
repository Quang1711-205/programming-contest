import React, { useState, useEffect } from 'react';
import { X, Target, Sparkles, Award, CheckCircle2, Zap, BookOpen, Save, Plus, Tag, Code, Check, Upload, Download, FileText } from 'lucide-react';

export interface SubjectAiGoalConfig {
  pedagogicalFocus: 'FOUNDATIONAL' | 'PRACTICAL_PROJECT' | 'ADVANCED_PERFORMANCE' | 'CUSTOM';
  customFocusTitle?: string;
  keyLearningObjectives: string[];
  targetMasteryPercent: number;
  targetCompletionRate: number;
  examPassThreshold: number;
  interventionStrategy: 'STRICT' | 'BALANCED' | 'SUPPORTIVE';
  targetNotes: string;
}

interface SubjectGoalSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  subject: any;
  onSaveGoals: (goalsData: SubjectAiGoalConfig) => Promise<void>;
}

export const SubjectGoalSetupModal: React.FC<SubjectGoalSetupModalProps> = ({
  isOpen,
  onClose,
  subject,
  onSaveGoals,
}) => {
  const [pedagogicalFocus, setPedagogicalFocus] = useState<'FOUNDATIONAL' | 'PRACTICAL_PROJECT' | 'ADVANCED_PERFORMANCE' | 'CUSTOM'>('PRACTICAL_PROJECT');
  const [customFocusTitle, setCustomFocusTitle] = useState<string>('');
  const [keyLearningObjectives, setKeyLearningObjectives] = useState<string[]>([]);
  const [newObjectiveInput, setNewObjectiveInput] = useState<string>('');
  
  const [targetMasteryPercent, setTargetMasteryPercent] = useState<number>(80);
  const [targetCompletionRate, setTargetCompletionRate] = useState<number>(90);
  const [examPassThreshold, setExamPassThreshold] = useState<number>(70);
  const [interventionStrategy, setInterventionStrategy] = useState<'STRICT' | 'BALANCED' | 'SUPPORTIVE'>('BALANCED');
  const [targetNotes, setTargetNotes] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !subject) return;

    const subjectNameLower = (subject.name || '').toLowerCase();
    let defaultObjectives: string[] = [];
    if (subjectNameLower.includes('web') || subjectNameLower.includes('html') || subjectNameLower.includes('css')) {
      defaultObjectives = ['Cấu trúc HTML5 & CSS Layout', 'Thiết kế Web Responsive Flexbox/Grid', 'Tương tác DOM JavaScript'];
    } else if (subjectNameLower.includes('sql') || subjectNameLower.includes('database') || subjectNameLower.includes('dữ liệu')) {
      defaultObjectives = ['Cú pháp SQL DDL & DML', 'Truy vấn JOIN & GROUP BY', 'Tối ưu Index & Transaction'];
    } else if (subjectNameLower.includes('c++') || subjectNameLower.includes('thuật toán') || subjectNameLower.includes('algo')) {
      defaultObjectives = ['Cú pháp C++ & Vòng lặp/Điều kiện', 'Cấu trúc dữ liệu Mảng/Vector', 'Tư duy thuật toán O(N log N)'];
    } else {
      defaultObjectives = ['Nắm vững kiến thức nền tảng', 'Thực hành bài tập ứng dụng', 'Giải quyết bài toán thực tế'];
    }

    try {
      if (subject.description && subject.description.includes('{') && subject.description.includes('aiGoalConfig')) {
        const parsed = JSON.parse(subject.description);
        if (parsed.aiGoalConfig) {
          const cfg = parsed.aiGoalConfig;
          if (cfg.pedagogicalFocus) setPedagogicalFocus(cfg.pedagogicalFocus);
          if (cfg.customFocusTitle) setCustomFocusTitle(cfg.customFocusTitle);
          if (Array.isArray(cfg.keyLearningObjectives) && cfg.keyLearningObjectives.length > 0) {
            setKeyLearningObjectives(cfg.keyLearningObjectives);
          } else {
            setKeyLearningObjectives(defaultObjectives);
          }
          if (cfg.targetMasteryPercent) setTargetMasteryPercent(Number(cfg.targetMasteryPercent));
          if (cfg.targetCompletionRate) setTargetCompletionRate(Number(cfg.targetCompletionRate));
          if (cfg.examPassThreshold) setExamPassThreshold(Number(cfg.examPassThreshold));
          if (cfg.interventionStrategy) setInterventionStrategy(cfg.interventionStrategy);
          if (cfg.targetNotes) setTargetNotes(cfg.targetNotes);
        } else {
          setKeyLearningObjectives(defaultObjectives);
        }
      } else {
        setKeyLearningObjectives(defaultObjectives);
      }
    } catch (e) {
      console.warn('Could not parse subject AI goal config:', e);
      setKeyLearningObjectives(defaultObjectives);
    }
  }, [isOpen, subject?.id]);

  if (!isOpen || !subject) return null;

  const handleAddObjective = () => {
    const trimmed = newObjectiveInput.trim();
    if (trimmed && !keyLearningObjectives.includes(trimmed)) {
      setKeyLearningObjectives([...keyLearningObjectives, trimmed]);
      setNewObjectiveInput('');
    }
  };

  const handleRemoveObjective = (indexToRemove: number) => {
    setKeyLearningObjectives(keyLearningObjectives.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const goalsData: SubjectAiGoalConfig = {
        pedagogicalFocus,
        customFocusTitle: pedagogicalFocus === 'CUSTOM' ? customFocusTitle.trim() : undefined,
        keyLearningObjectives,
        targetMasteryPercent,
        targetCompletionRate,
        examPassThreshold,
        interventionStrategy,
        targetNotes: targetNotes.trim(),
      };

      await onSaveGoals(goalsData);
      onClose();
    } catch (err: any) {
      alert(err.message || 'Có lỗi xảy ra khi lưu mục tiêu học phần.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportGoalsJson = () => {
    const exportData: SubjectAiGoalConfig = {
      pedagogicalFocus,
      customFocusTitle: pedagogicalFocus === 'CUSTOM' ? customFocusTitle.trim() : undefined,
      keyLearningObjectives,
      targetMasteryPercent,
      targetCompletionRate,
      examPassThreshold,
      interventionStrategy,
      targetNotes: targetNotes.trim(),
    };

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `muc_tieu_hoc_phan_${subject.code || 'config'}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleExportSampleJson = () => {
    const sampleData = {
      pedagogicalFocus: 'PRACTICAL_PROJECT',
      customFocusTitle: '',
      keyLearningObjectives: [
        'Lý thuyết & Khái niệm nền tảng',
        'Thực hành rèn luyện kỹ năng',
        'Tối ưu bài làm & Sửa lỗi logic'
      ],
      targetMasteryPercent: 80,
      targetCompletionRate: 90,
      examPassThreshold: 70,
      interventionStrategy: 'BALANCED',
      targetNotes: 'Học phần này chú trọng rèn luyện thực hành. Khi sinh viên gặp khó khăn, AI Agent hãy đưa ra gợi ý từng bước.'
    };

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(sampleData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `file_mau_muc_tieu_hoc_phan.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportGoalsJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);

        if (parsed.pedagogicalFocus) setPedagogicalFocus(parsed.pedagogicalFocus);
        if (parsed.customFocusTitle !== undefined) setCustomFocusTitle(parsed.customFocusTitle);
        if (Array.isArray(parsed.keyLearningObjectives)) setKeyLearningObjectives(parsed.keyLearningObjectives);
        if (parsed.targetMasteryPercent !== undefined) setTargetMasteryPercent(Number(parsed.targetMasteryPercent));
        if (parsed.targetCompletionRate !== undefined) setTargetCompletionRate(Number(parsed.targetCompletionRate));
        if (parsed.examPassThreshold !== undefined) setExamPassThreshold(Number(parsed.examPassThreshold));
        if (parsed.interventionStrategy) setInterventionStrategy(parsed.interventionStrategy);
        if (parsed.targetNotes !== undefined) setTargetNotes(parsed.targetNotes);

        alert('Đã import tệp mục tiêu học phần thành công!');
      } catch (err) {
        alert('File JSON không hợp lệ hoặc bị lỗi định dạng.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white border border-stone-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-fadeIn">
        <div
          style={{
            background: 'linear-gradient(135deg, #FFF5EE 0%, #FFEFE6 55%, #FEE5D7 100%)',
            borderColor: '#FDD7C2',
          }}
          className="p-5 border-b text-slate-900 flex items-center justify-between shrink-0 shadow-2xs gap-3"
        >
          <div className="flex items-center gap-3.5">
            <div
              style={{ background: '#FFDDD0', borderColor: '#FFC4B0' }}
              className="w-11 h-11 rounded-2xl border text-orange-600 flex items-center justify-center font-bold shadow-2xs shrink-0"
            >
              <Target className="w-5 h-5 text-[#EA580C]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-orange-700 block">
                  ĐỊNH HƯỚNG SƯ PHẠM & AI AGENT
                </span>
                <span className="text-[9px] font-mono font-bold px-2 py-0.5 bg-orange-100 text-orange-800 rounded border border-orange-200">
                  Môn: {subject.name} ({subject.code})
                </span>
              </div>
              <h2 className="text-base font-black text-[#1E2B37] mt-0.5 tracking-tight flex items-center gap-2">
                <span>Mục Tiêu Học Phần & Định Hướng AI</span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="px-3 py-1.5 bg-white hover:bg-stone-50 text-stone-700 font-bold text-xs rounded-xl border border-orange-200/80 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95">
              <Upload className="w-3.5 h-3.5 text-blue-600" />
              <span>Import File</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportGoalsJson}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleExportSampleJson}
              className="px-3 py-1.5 bg-white hover:bg-stone-50 text-stone-700 font-bold text-xs rounded-xl border border-orange-200/80 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
              title="Tải file mẫu định dạng JSON"
            >
              <FileText className="w-3.5 h-3.5 text-amber-600" />
              <span>File Mẫu</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-[#FFDDD0]/70 rounded-2xl transition-all cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          <div className="p-4 bg-orange-50/70 border border-orange-200/90 rounded-2xl space-y-1">
            <div className="flex items-center gap-2 text-orange-900 font-extrabold text-xs">
              <Sparkles className="w-4 h-4 text-orange-600 shrink-0" />
              <span>Thiết Lập Mục Tiêu Học Phần Cho AI Agent</span>
            </div>
            <p className="text-[11px] text-stone-600 leading-relaxed">
              Mỗi học phần có trọng tâm kiến thức và mục tiêu đầu ra riêng. Thiết lập định hướng sư phạm giúp AI Agent phối hợp cùng dữ liệu năng lực của sinh viên để tự động gợi ý bài tập củng cố và đưa ra lời giải thích phù hợp nhất.
            </p>
          </div>

          <div className="space-y-3">
            <label className="font-extrabold text-stone-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
              <BookOpen className="w-4 h-4 text-orange-600" />
              <span>1. Định Hướng Sư Phạm & Trọng Tâm Môn Học (*)</span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  id: 'FOUNDATIONAL',
                  title: '🔰 Lý Thuyết & Khái Niệm Nền Tảng',
                  desc: 'Ưu tiên giúp sinh viên nắm vững lý thuyết và các khái niệm cơ bản. AI Agent hỗ trợ giải thích cặn kẽ và gợi ý bài tập củng cố ZPD hạ độ khó nhẹ nhàng.',
                  badge: 'Nhập môn & Nền tảng',
                  color: 'border-orange-500 bg-orange-50/40 text-orange-950',
                },
                {
                  id: 'PRACTICAL_PROJECT',
                  title: '🛠️ Thực Hành & Bài Tập Thực Chiến',
                  desc: 'Ưu tiên làm bài tập thực hành, rèn luyện kỹ năng thực chiến. AI Agent hỗ trợ phân tích sửa lỗi logic và chuẩn hóa mã nguồn.',
                  badge: 'Thực hành & Đồ án',
                  color: 'border-blue-500 bg-blue-50/40 text-blue-950',
                },
                {
                  id: 'ADVANCED_PERFORMANCE',
                  title: '🏆 Nâng Cao & Tối Ưu Hiệu Năng',
                  desc: 'Ưu tiên bài tập nâng cao, yêu cầu tối ưu thuật toán và cấu trúc bài làm. AI Agent can thiệp khắt khe khi sinh viên làm chưa đạt.',
                  badge: 'Nâng cao & Chuyên sâu',
                  color: 'border-purple-500 bg-purple-50/40 text-purple-950',
                },
                {
                  id: 'CUSTOM',
                  title: '✍️ Tùy Chỉnh Định Hướng Riêng',
                  desc: 'Tự nhập định hướng sư phạm đặc thù riêng cho học phần này.',
                  badge: 'Tùy chỉnh Giáo viên',
                  color: 'border-emerald-500 bg-emerald-50/40 text-emerald-950',
                },
              ].map((item) => (
                <div
                  key={item.id}
                  onClick={() => setPedagogicalFocus(item.id as any)}
                  className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer space-y-2 flex flex-col justify-between ${
                    pedagogicalFocus === item.id ? item.color + ' shadow-xs font-bold' : 'border-stone-200 bg-white hover:bg-stone-50'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-stone-900 text-xs">{item.title}</span>
                      {pedagogicalFocus === item.id && <CheckCircle2 className="w-4 h-4 text-orange-600 shrink-0" />}
                    </div>
                    <p className="text-[11px] text-stone-600 leading-snug">{item.desc}</p>
                  </div>
                  <span className="text-[9px] font-mono font-extrabold px-2 py-0.5 rounded bg-stone-100 border border-stone-200 text-stone-700 w-fit">
                    {item.badge}
                  </span>
                </div>
              ))}
            </div>

            {pedagogicalFocus === 'CUSTOM' && (
              <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-2xl space-y-1.5 animate-fadeIn">
                <label className="font-bold text-emerald-900 text-xs">Tên định hướng sư phạm riêng cho môn học:</label>
                <input
                  type="text"
                  value={customFocusTitle}
                  onChange={(e) => setCustomFocusTitle(e.target.value)}
                  placeholder={`Ví dụ: Thiết Kế Web Responsive Chuẩn UI/UX hoặc Truy Vấn CSDL SQL Nâng Cao...`}
                  className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-xs outline-none focus:border-emerald-500 font-bold"
                />
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-stone-200 pt-4">
            <label className="font-extrabold text-stone-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
              <Tag className="w-4 h-4 text-blue-600" />
              <span>2. Mục Tiêu Kỹ Năng Trọng Tâm Đầu Ra (Key Learning Objectives)</span>
            </label>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newObjectiveInput}
                  onChange={(e) => setNewObjectiveInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddObjective();
                    }
                  }}
                  placeholder={`Thêm mục tiêu kỹ năng... (Ví dụ: Flexbox/Grid, SQL Join, Vòng lặp...)`}
                  className="flex-1 px-3 py-2 border border-stone-200 rounded-xl text-xs outline-none focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={handleAddObjective}
                  className="px-3 py-2 bg-stone-900 hover:bg-stone-800 text-white font-extrabold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm mục tiêu</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {keyLearningObjectives.map((obj, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-900 border border-blue-200 rounded-xl text-xs font-bold"
                  >
                    <span>🎯 {obj}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveObjective(idx)}
                      className="text-blue-500 hover:text-red-600 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-stone-200 pt-4">
            <label className="font-extrabold text-stone-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
              <Award className="w-4 h-4 text-emerald-600" />
              <span>3. Chân Mày Năng Lực Chuẩn Đầu Ra (Target Outcomes)</span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-stone-800 text-xs">Mục tiêu DKT Mastery (%)</span>
                  <span className="font-mono font-black text-orange-600 bg-orange-100 px-2 py-0.5 rounded text-xs">
                    {targetMasteryPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={5}
                  value={targetMasteryPercent}
                  onChange={(e) => setTargetMasteryPercent(Number(e.target.value))}
                  className="w-full accent-orange-600 cursor-pointer"
                />
                <p className="text-[10px] text-stone-500">Mức thành thạo tối thiểu sinh viên cần đạt ở các Skill Tag.</p>
              </div>

              <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-stone-800 text-xs">Tỷ lệ hoàn thành môn (%)</span>
                  <span className="font-mono font-black text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded text-xs">
                    {targetCompletionRate}%
                  </span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={100}
                  step={5}
                  value={targetCompletionRate}
                  onChange={(e) => setTargetCompletionRate(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <p className="text-[10px] text-stone-500">Mục tiêu % học sinh trong lớp đi trọn vẹn lộ trình môn học.</p>
              </div>

              <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-stone-800 text-xs">Điểm đạt Đề Thi Chương (%)</span>
                  <span className="font-mono font-black text-blue-600 bg-blue-100 px-2 py-0.5 rounded text-xs">
                    {examPassThreshold}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={90}
                  step={5}
                  value={examPassThreshold}
                  onChange={(e) => setExamPassThreshold(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <p className="text-[10px] text-stone-500">Ngưỡng điểm tối thiểu để được qua môn/mở khóa chương tiếp theo.</p>
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-stone-200 pt-4">
            <label className="font-extrabold text-stone-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
              <Zap className="w-4 h-4 text-orange-600" />
              <span>4. Chiến Lược Can Thiệp Của AI Agent (Intervention Sensitivity)</span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  id: 'STRICT',
                  title: '⚡ Khắt Khe & Chủ Động',
                  desc: 'AI can thiệp chèn bài củng cố ngay khi Mastery < 75% hoặc nộp bài sai ≥ 2 lần. Phù hợp lớp yêu cầu chuẩn đầu ra cao.',
                },
                {
                  id: 'BALANCED',
                  title: '⚖️ Cân Bằng (Mặc định)',
                  desc: 'AI can thiệp khi Mastery < 70% hoặc nộp sai ≥ 3 lần. Giúp sinh viên tự giải quyết trước khi nhận trợ giúp.',
                },
                {
                  id: 'SUPPORTIVE',
                  title: '🌱 Khuyến Khích / Nhẹ Nhàng',
                  desc: 'AI chỉ gợi ý bài tập ZPD khi sinh viên bế tắc rớt < 60% Mastery hoặc sai ≥ 4 lần. Tránh gây ngợp cho sinh viên.',
                },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setInterventionStrategy(item.id as any)}
                  className={`p-3 text-left rounded-2xl border-2 transition-all cursor-pointer space-y-1 ${
                    interventionStrategy === item.id
                      ? 'border-orange-500 bg-orange-50/50 font-bold'
                      : 'border-stone-200 bg-white hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-stone-900 text-xs">{item.title}</span>
                    {interventionStrategy === item.id && <CheckCircle2 className="w-4 h-4 text-orange-600 shrink-0" />}
                  </div>
                  <p className="text-[10px] text-stone-500 leading-relaxed">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-stone-200 pt-4">
            <label className="font-extrabold text-stone-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
              <Sparkles className="w-4 h-4 text-purple-600" />
              <span>5. Ghi Chú Ngữ Cảnh Đặc Thù Cho AI Agent (Teacher Prompt Context)</span>
            </label>
            <textarea
              rows={3}
              value={targetNotes}
              onChange={(e) => setTargetNotes(e.target.value)}
              placeholder="Ví dụ: Học phần này chú trọng vào việc rèn luyện thực hành và sửa lỗi bài tập. Khi sinh viên gặp khó khăn, hãy đưa ra gợi ý từng bước thay vì cho đáp án ngay..."
              className="w-full px-3 py-2 border border-stone-200 rounded-2xl outline-none focus:border-orange-500 text-xs text-stone-900 leading-relaxed"
            />
            <span className="text-[10px] text-stone-400 block italic">
              * Nội dung này sẽ được AI Agent sử dụng làm System Context khi hướng dẫn sinh viên làm bài học phần này.
            </span>
          </div>
        </div>

        <div className="p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 font-extrabold text-xs rounded-xl transition-all cursor-pointer shadow-2xs"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50 active:scale-95"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'ĐANG LƯU MỤC TIÊU...' : 'LƯU MỤC TIÊU HỌC PHẦN'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
