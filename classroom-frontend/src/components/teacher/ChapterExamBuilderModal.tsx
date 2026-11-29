import React, { useState, useEffect } from 'react';
import type { SubjectTopic, Subject } from '../../services/subjectService';
import { isSqlSubject } from '../../pages/teacher/SubjectManagementPage';
import {
  X, CheckSquare, Plus, Trash2, Save, FileText, Code2, Sparkles,
  Square, AlertCircle, HelpCircle, Layers, ArrowRight, Database, Layout, Upload, Download, Edit
} from 'lucide-react';
import { QuizQuestionForm } from './exam/QuizQuestionForm';
import { BankProblemSelector } from './exam/BankProblemSelector';
import { SqlCustomProblemForm } from './exam/SqlCustomProblemForm';
import { AlgoCustomProblemForm } from './exam/AlgoCustomProblemForm';
import { WebCustomProblemForm } from './exam/WebCustomProblemForm';
import { ExamFileImportModal } from './exam/ExamFileImportModal';

interface ChapterExamBuilderModalProps {
  topic: SubjectTopic;
  subject: Subject;
  subjectProblems: any[];
  isOpen: boolean;
  onClose: () => void;
  onSaveExam: (data: {
    examPassScore: number;
    examDurationMinutes: number;
    examQuestionsJson: string;
    examProblemIdsJson: string;
  }) => Promise<void>;
}

export const ChapterExamBuilderModal: React.FC<ChapterExamBuilderModalProps> = ({
  topic,
  subject,
  subjectProblems,
  isOpen,
  onClose,
  onSaveExam,
}) => {
  const [examPassScore, setExamPassScore] = useState<number>(70);
  const [examDurationMinutes, setExamDurationMinutes] = useState<number>(30);
  const [questions, setQuestions] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'QUIZ' | 'BANK_PRACTICE' | 'CUSTOM_PRACTICE'>('QUIZ');
  const [saving, setSaving] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);

  const editingQuestion = questions.find((q) => q.id === editingQuestionId);

  const handleSaveQuestion = (questionObj: any) => {
    setQuestions((prev) => {
      const exists = prev.some((q) => q.id === questionObj.id);
      if (exists) {
        return prev.map((q) => (q.id === questionObj.id ? questionObj : q));
      } else {
        return [...prev, questionObj];
      }
    });
    setEditingQuestionId(null);
  };

  const handleEditQuestion = (q: any) => {
    setEditingQuestionId(q.id);
    if (q.type === 'QUIZ') {
      setActiveTab('QUIZ');
    } else if (q.type === 'CUSTOM_PRACTICE') {
      setActiveTab('CUSTOM_PRACTICE');
    } else if (q.type === 'BANK_PRACTICE') {
      setActiveTab('BANK_PRACTICE');
    }
  };

  const handleExportFile = (mode: 'SAMPLE_JSON' | 'SAMPLE_CSV' | 'CURRENT_EXAM') => {
    setShowExportMenu(false);
    if (mode === 'CURRENT_EXAM') {
      if (questions.length === 0) {
        alert('Đề thi hiện tại chưa có câu hỏi nào để xuất file.');
        return;
      }
      const dataStr = JSON.stringify(questions, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `De_Thi_${subject.code}_Topic_${topic.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } else if (mode === 'SAMPLE_JSON') {
      const sampleData = isSql
        ? [
            {
              type: 'QUIZ',
              skillTag: 'Database_SQL',
              question: 'Mệnh đề SQL nào dùng để lọc dữ liệu theo điều kiện?',
              options: ['SELECT', 'WHERE', 'GROUP BY', 'ORDER BY'],
              correctOption: 1,
              points: 1,
              explanation: 'Mệnh đề WHERE được dùng để chọn lọc các dòng thỏa mãn điều kiện.'
            },
            {
              type: 'CUSTOM_PRACTICE',
              practiceType: 'SQL',
              skillTag: 'Database_SQL',
              title: 'Truy vấn sinh viên có điểm trung bình >= 8.0',
              description: 'Viết câu lệnh SELECT lấy ho_ten, diem_tb từ bảng sinh_vien sắp xếp giảm dần theo diem_tb.',
              sqlInitScript: 'CREATE TABLE sinh_vien (id INT, ho_ten VARCHAR(100), diem_tb FLOAT);\nINSERT INTO sinh_vien VALUES (1, "Nguyen Van A", 8.5), (2, "Tran Thi B", 7.0);',
              sqlSolutionQuery: 'SELECT ho_ten, diem_tb FROM sinh_vien WHERE diem_tb >= 8.0 ORDER BY diem_tb DESC;',
              notes: 'Chú ý chỉ chọn 2 cột ho_ten và diem_tb, sắp xếp DESC.',
              points: 2
            }
          ]
        : [
            {
              type: 'QUIZ',
              skillTag: 'Basic Code',
              question: 'Trong C++, lệnh nào dùng để xuất dữ liệu ra màn hình?',
              options: ['cout << x;', 'cin >> x;', 'printf(x);', 'scanf(x);'],
              correctOption: 0,
              points: 1,
              explanation: 'Lệnh cout trong thư viện iostream dùng để in dữ liệu ra màn hình.'
            },
            {
              type: 'CUSTOM_PRACTICE',
              practiceType: 'ALGO',
              skillTag: 'Loop Program',
              title: 'Tính tổng các số nguyên dương từ 1 đến N',
              description: 'Viết chương trình C++ nhập vào số nguyên dương N. Tính và in ra tổng S = 1 + 2 + ... + N.',
              input: '5',
              expectedOutput: '15',
              notes: 'Chú ý trường hợp N lớn sử dụng kiểu dữ liệu long long.',
              points: 2
            }
          ];
      const blob = new Blob([JSON.stringify(sampleData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mau_de_kiem_tra_${isSql ? 'sql' : 'cpp_algo'}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } else if (mode === 'SAMPLE_CSV') {
      const csvContent = isSql
        ? `DKT Skill Tag,Câu hỏi,Đáp án A,Đáp án B,Đáp án C,Đáp án D,Đáp án Đúng (A/B/C/D),Điểm,Giải thích\n` +
          `"Database_SQL","Mệnh đề nào dùng để lọc dòng trong SQL?","SELECT","WHERE","GROUP BY","ORDER BY","B",1,"Mệnh đề WHERE dùng lọc dòng"\n` +
          `"Database_SQL","Mệnh đề nào dùng sắp xếp kết quả?","ORDER BY","GROUP BY","HAVING","WHERE","A",1,"ORDER BY sắp xếp tăng/giảm"`
        : `DKT Skill Tag,Câu hỏi,Đáp án A,Đáp án B,Đáp án C,Đáp án D,Đáp án Đúng (A/B/C/D),Điểm,Giải thích\n` +
          `"Basic Code","Lệnh nào trong C++ dùng xuất dữ liệu ra màn hình?","cout << x;","cin >> x;","printf();","scanf();","A",1,"cout dùng để in dữ liệu"\n` +
          `"Loop Program","Cú pháp vòng lặp for nào sau đây là đúng trong C++?","for(i=0; i<n; i++)","for i in range(n)","loop(n)","repeat(n)","A",1,"Cú pháp for C++ chuẩn"`;

      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mau_trac_nghiem_${isSql ? 'sql' : 'cpp'}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const isSql = isSqlSubject(subject);
  const isWeb = (subject?.code || '').toUpperCase().includes('WEB') || (subject?.name || '').toLowerCase().includes('web');

  useEffect(() => {
    if (!isOpen || !topic) return;

    setExamPassScore(topic.examPassScore || 70);
    setExamDurationMinutes(topic.examDurationMinutes || 30);

    let loadedQuestions: any[] = [];
    if (topic.examQuestionsJson) {
      try {
        loadedQuestions = JSON.parse(topic.examQuestionsJson);
      } catch (e) {
        loadedQuestions = [];
      }
    } else if (topic.examProblemIdsJson) {
      try {
        const probIds: string[] = JSON.parse(topic.examProblemIdsJson);
        loadedQuestions = probIds.map((pid, idx) => {
          const matched = subjectProblems.find((p) => p.id === pid);
          return {
            id: `prac_${idx}_${pid}`,
            type: 'BANK_PRACTICE',
            problemId: pid,
            problemTitle: matched ? matched.title : pid,
            points: matched ? matched.points || 1 : 1,
          };
        });
      } catch (e) {
        loadedQuestions = [];
      }
    }

    setQuestions(loadedQuestions);
  }, [isOpen, topic?.id]);

  if (!isOpen || !topic) return null;

  const handleToggleBankProblem = (prob: any) => {
    const exists = questions.some((q) => q.type === 'BANK_PRACTICE' && q.problemId === prob.id);
    if (exists) {
      setQuestions((prev) => prev.filter((q) => !(q.type === 'BANK_PRACTICE' && q.problemId === prob.id)));
    } else {
      setQuestions((prev) => [
        ...prev,
        {
          id: `prac_${prob.id}`,
          type: 'BANK_PRACTICE',
          problemId: prob.id,
          problemTitle: prob.title,
          points: prob.points || 1,
        },
      ]);
    }
  };

  const handleRemoveQuestion = (qId: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== qId));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const bankProblemIds = questions
        .filter((q) => q.type === 'BANK_PRACTICE' && q.problemId)
        .map((q) => q.problemId);

      await onSaveExam({
        examPassScore: Number(examPassScore),
        examDurationMinutes: Number(examDurationMinutes),
        examQuestionsJson: JSON.stringify(questions),
        examProblemIdsJson: JSON.stringify(bankProblemIds),
      });

      onClose();
    } catch (err: any) {
      alert(err.message || 'Có lỗi xảy ra khi lưu đề kiểm tra.');
    } finally {
      setSaving(false);
    }
  };

  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 1), 0);

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-white border border-stone-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-fadeIn">
        <div
          style={{
            background: 'linear-gradient(135deg, #FFF5EE 0%, #FFEFE6 55%, #FEE5D7 100%)',
            borderColor: '#FDD7C2',
          }}
          className="p-6 border-b text-slate-900 flex items-center justify-between shrink-0 shadow-2xs relative z-20 overflow-visible"
        >
          <div className="flex items-center gap-3.5 relative z-10">
            <div
              style={{ background: '#FFDDD0', borderColor: '#FFC4B0' }}
              className="w-11 h-11 rounded-2xl border text-orange-600 flex items-center justify-center font-bold shadow-2xs shrink-0"
            >
              <CheckSquare className="w-5.5 h-5.5 text-[#EA580C]" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider font-extrabold text-slate-600">
                <span>Chương: {topic.name}</span>
              </div>
              <h2 className="text-lg font-black text-[#1E2B37] mt-0.5 tracking-tight">
                Soạn đề kiểm tra chương
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3 relative z-10">
            <div className="relative z-30">
              <button
                type="button"
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="px-3.5 py-1.5 bg-white hover:bg-orange-50 border border-orange-200 text-orange-700 font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <Download className="w-4 h-4 text-orange-600" />
                <span>Export / Tải File Mẫu</span>
              </button>

              {showExportMenu && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-stone-200 rounded-2xl shadow-2xl z-[100] p-2 space-y-1 text-xs animate-fadeIn">
                  <span className="text-[10px] font-black uppercase text-stone-400 px-2 py-1 block">
                    Tải File Mẫu Chuẩn:
                  </span>
                  <button
                    type="button"
                    onClick={() => handleExportFile('SAMPLE_JSON')}
                    className="w-full text-left px-3 py-2 hover:bg-orange-50 rounded-xl font-bold text-stone-800 flex items-center gap-2 cursor-pointer"
                  >
                    <span>📄 Tải File Mẫu (.JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportFile('SAMPLE_CSV')}
                    className="w-full text-left px-3 py-2 hover:bg-orange-50 rounded-xl font-bold text-stone-800 flex items-center gap-2 cursor-pointer"
                  >
                    <span>📊 Tải File Mẫu (.CSV Trắc nghiệm)</span>
                  </button>
                  <div className="border-t border-stone-100 my-1"></div>
                  <span className="text-[10px] font-black uppercase text-stone-400 px-2 py-1 block">
                    Xuất Đề Thi Đang Soạn:
                  </span>
                  <button
                    type="button"
                    onClick={() => handleExportFile('CURRENT_EXAM')}
                    className="w-full text-left px-3 py-2 hover:bg-emerald-50 text-emerald-800 rounded-xl font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <span>💾 Xuất Đề Thi Hiện Tại Out (.JSON)</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              style={{ background: '#EA580C' }}
              className="px-3.5 py-1.5 hover:opacity-90 text-white font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
            >
              <Upload className="w-4 h-4" />
              <span>Import File Đề Thi</span>
            </button>

            <div
              style={{ background: 'rgba(255, 255, 255, 0.75)', borderColor: '#FCD4C1' }}
              className="flex items-center gap-2 border px-3 py-1.5 rounded-2xl text-xs shadow-2xs"
            >
              <span className="text-slate-700 font-bold">Thời gian:</span>
              <input
                type="number"
                min={1}
                max={180}
                value={examDurationMinutes}
                onChange={(e) => setExamDurationMinutes(Number(e.target.value))}
                style={{ borderColor: '#FFBA9E', color: '#EA580C' }}
                className="w-14 px-2 py-0.5 bg-white border rounded-lg font-black text-center outline-none focus:border-orange-500 shadow-2xs"
              />
              <span className="font-bold text-[#EA580C]">Phút</span>
            </div>

            <div
              style={{ background: 'rgba(255, 255, 255, 0.75)', borderColor: '#FCD4C1' }}
              className="flex items-center gap-2 border px-3 py-1.5 rounded-2xl text-xs shadow-2xs"
            >
              <span className="text-slate-700 font-bold">Điểm đạt:</span>
              <input
                type="number"
                min={10}
                max={100}
                value={examPassScore}
                onChange={(e) => setExamPassScore(Number(e.target.value))}
                style={{ borderColor: '#FFBA9E', color: '#EA580C' }}
                className="w-14 px-2 py-0.5 bg-white border rounded-lg font-black text-center outline-none focus:border-orange-500 shadow-2xs"
              />
              <span className="font-black text-[#EA580C]">%</span>
            </div>

            <button
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-[#FFDDD0]/70 rounded-2xl transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-4 bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs">
            <div className="grid grid-cols-3 bg-stone-100 p-1 rounded-xl gap-1 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={() => setActiveTab('QUIZ')}
                className={`py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 truncate ${
                  activeTab === 'QUIZ' ? 'bg-white text-orange-600 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">1. Trắc Nghiệm</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('BANK_PRACTICE')}
                className={`py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 truncate ${
                  activeTab === 'BANK_PRACTICE' ? 'bg-white text-emerald-600 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Code2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">2. Ngân Hàng Bài</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('CUSTOM_PRACTICE')}
                className={`py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 truncate ${
                  activeTab === 'CUSTOM_PRACTICE'
                    ? isSql
                      ? 'bg-white text-blue-600 shadow-2xs'
                      : isWeb
                      ? 'bg-white text-purple-600 shadow-2xs'
                      : 'bg-white text-emerald-600 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isSql ? '3. Tạo Bài SQL' : '3. Tạo Bài Riêng'}</span>
              </button>
            </div>

            {activeTab === 'QUIZ' && (
              <QuizQuestionForm
                onAddQuiz={handleSaveQuestion}
                editingQuestion={editingQuestion}
                onCancelEdit={() => setEditingQuestionId(null)}
              />
            )}

            {activeTab === 'BANK_PRACTICE' && (
              <BankProblemSelector
                subject={subject}
                subjectProblems={subjectProblems}
                examQuestions={questions}
                onToggleProblem={handleToggleBankProblem}
              />
            )}

            {activeTab === 'CUSTOM_PRACTICE' && (
              <>
                {isSql ? (
                  <SqlCustomProblemForm
                    onAddCustomPractice={handleSaveQuestion}
                    editingQuestion={editingQuestion}
                    onCancelEdit={() => setEditingQuestionId(null)}
                  />
                ) : isWeb ? (
                  <WebCustomProblemForm onAddCustomPractice={handleSaveQuestion} />
                ) : (
                  <AlgoCustomProblemForm
                    onAddCustomPractice={handleSaveQuestion}
                    editingQuestion={editingQuestion}
                    onCancelEdit={() => setEditingQuestionId(null)}
                  />
                )}
              </>
            )}
          </div>

          <div className="lg:col-span-6 space-y-4 bg-stone-50/80 border border-stone-200/90 rounded-2xl p-5 shadow-2xs flex flex-col h-full">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 shrink-0">
              <h4 className="font-extrabold text-xs text-stone-800 uppercase tracking-wider flex items-center gap-2">
                <span>Danh Sách Đề Kiểm Tra ({questions.length} câu)</span>
              </h4>
              <span className="text-xs font-mono font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                Tổng: {totalPoints} điểm
              </span>
            </div>

            <div className="flex-1 space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {questions.length > 0 ? (
                questions.map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className={`bg-white border rounded-2xl p-3.5 space-y-2 shadow-2xs relative group transition-all ${
                      editingQuestionId === q.id ? 'border-orange-500 ring-2 ring-orange-200 bg-orange-50/20' : 'border-stone-200/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="w-5 h-5 rounded-md bg-stone-200 text-stone-700 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>

                        {q.type === 'QUIZ' && (
                          <span className="px-2 py-0.5 bg-orange-50 text-orange-700 border border-orange-200 rounded text-[9px] font-black uppercase">
                            ✍️ TRẮC NGHIỆM ({q.points || 1}Đ)
                          </span>
                        )}

                        {q.type === 'BANK_PRACTICE' && (
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[9px] font-black uppercase">
                            💻 THỰC HÀNH NGÂN HÀNG ({q.points || 1}Đ)
                          </span>
                        )}

                        {q.type === 'CUSTOM_PRACTICE' && (
                          <span className={`px-2 py-0.5 border rounded text-[9px] font-black uppercase ${
                            q.practiceType === 'SQL' || isSql
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : q.practiceType === 'WEB_FRONTEND'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}>
                            ⚡ {q.practiceType === 'SQL' || isSql ? 'THỰC HÀNH SQL' : 'THỰC HÀNH RIÊNG'} ({q.points || 1}Đ)
                          </span>
                        )}

                        {q.skillTag && (
                          <span className="px-2 py-0.5 bg-amber-100/80 text-amber-900 border border-amber-300/80 rounded text-[9px] font-mono font-bold">
                            🏷️ {q.skillTag}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditQuestion(q)}
                          className="p-1 text-stone-400 hover:text-blue-600 rounded transition-colors cursor-pointer"
                          title="Chỉnh sửa câu hỏi này"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveQuestion(q.id)}
                          className="p-1 text-stone-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                          title="Xóa câu hỏi này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {q.type === 'QUIZ' && (
                      <div className="space-y-1 text-xs">
                        <p className="font-bold text-stone-900">{q.question}</p>
                        <div className="grid grid-cols-2 gap-1 text-[11px] text-stone-600 pl-2">
                          {(q.options || []).map((opt: string, oIdx: number) => (
                            <span
                              key={oIdx}
                              className={oIdx === q.correctOption ? 'font-bold text-emerald-700' : ''}
                            >
                              {String.fromCharCode(65 + oIdx)}. {opt} {oIdx === q.correctOption ? '✓' : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {q.type === 'BANK_PRACTICE' && (
                      <div className="text-xs font-bold text-stone-800">
                        <span>Bài tập: {q.problemTitle || q.problemId}</span>
                      </div>
                    )}

                    {q.type === 'CUSTOM_PRACTICE' && (
                      <div className="text-xs space-y-1">
                        <span className="font-extrabold text-stone-900 block">{q.title}</span>
                        {q.description && (
                          <p className="text-[11px] text-stone-500 truncate">{q.description}</p>
                        )}
                        <div className="flex items-center gap-2 flex-wrap pt-0.5">
                          {q.testCases && Array.isArray(q.testCases) && q.testCases.length > 0 && (
                            <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60 inline-block font-mono font-bold">
                              🧪 {q.testCases.length} Test Cases
                            </span>
                          )}
                          {q.notes && (
                            <span className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/60 inline-block">
                              💡 Lưu ý: {q.notes}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-10 text-center text-stone-400 text-xs italic bg-white rounded-2xl border border-dashed border-stone-200 space-y-2">
                  <p className="font-bold">Đề kiểm tra hiện chưa có câu hỏi nào.</p>
                  <p className="text-[11px] font-normal text-stone-500 leading-relaxed">
                    Sử dụng các tab bên trái để thêm câu hỏi trắc nghiệm lý thuyết, chọn bài tập từ ngân hàng hoặc tự tạo bài tập thực hành theo môn.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="p-5 bg-stone-50 border-t border-stone-200 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 font-extrabold text-xs rounded-xl transition-all cursor-pointer shadow-2xs"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50 active:scale-95"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'ĐANG LƯU ĐỀ THI...' : 'LƯU ĐỀ KIỂM TRA CHƯƠNG'}</span>
          </button>
        </div>
      </div>

      <ExamFileImportModal
        subject={subject}
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImportQuestions={(imported) => {
          setQuestions((prev) => [...prev, ...imported]);
        }}
      />
    </div>
  );
};
