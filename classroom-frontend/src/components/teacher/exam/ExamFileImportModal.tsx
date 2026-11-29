import React, { useState } from 'react';
import {
  X, Upload, Download, FileText, CheckCircle2, AlertCircle,
  FileCode, Table, Trash2, Plus, Sparkles, CheckSquare
} from 'lucide-react';

interface ExamFileImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportQuestions: (questions: any[]) => void;
  subject?: any;
}

export const ExamFileImportModal: React.FC<ExamFileImportModalProps> = ({
  isOpen,
  onClose,
  onImportQuestions,
  subject,
}) => {
  const [parsedQuestions, setParsedQuestions] = useState<any[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState(false);

  if (!isOpen) return null;

  const isSql = (subject?.code || '').toUpperCase().includes('SQL') || (subject?.name || '').toLowerCase().includes('sql') || (subject?.name || '').toLowerCase().includes('cơ sở dữ liệu');

  const handleDownloadJsonSample = () => {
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
            title: 'Truy vấn Sinh viên có Điểm trung bình >= 8.0',
            description: 'Viết câu lệnh SELECT lấy ho_ten, diem_tb từ bảng sinh_vien sắp xếp giảm dần theo diem_tb.',
            sqlInitScript: 'CREATE TABLE sinh_vien (id INT, ho_ten VARCHAR(100), diem_tb FLOAT);\nINSERT INTO sinh_vien VALUES (1, "Nguyen Van A", 8.5), (2, "Tran Thi B", 7.0), (3, "Le Van C", 9.0);',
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
            explanation: 'Lệnh cout trong thư viện iostream dùng để in xuất dữ liệu ra màn hình.'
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
  };

  const handleDownloadCsvSample = () => {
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
  };

  const processFile = (file: File) => {
    setErrorMsg('');
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      if (!text) {
        setErrorMsg('File rỗng hoặc không thể đọc nội dung.');
        return;
      }

      try {
        if (file.name.endsWith('.json')) {
          const json = JSON.parse(text);
          if (!Array.isArray(json)) {
            setErrorMsg('File JSON phải chứa một mảng danh sách các câu hỏi.');
            return;
          }

          const normalized = json.map((q: any, idx: number) => ({
            ...q,
            id: q.id || `imported_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
            type: q.type || 'QUIZ',
            skillTag: q.skillTag || q.skill || 'Input and Output',
            points: Number(q.points) || 1,
            testCases: q.testCases && Array.isArray(q.testCases)
              ? q.testCases
              : (q.input || q.expectedOutput ? [{ input: q.input || '', output: q.expectedOutput || '', points: 5, isSample: true }] : undefined)
          }));

          setParsedQuestions(normalized);
        } else if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
          const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
          if (lines.length < 2) {
            setErrorMsg('File CSV/TXT cần có hàng tiêu đề và ít nhất 1 câu hỏi.');
            return;
          }

          const rows = lines.slice(1);
          const parsed: any[] = [];

          rows.forEach((rowStr, idx) => {
            const cols = rowStr.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || rowStr.split(',');
            const cleanCols = cols.map((c) => c.replace(/^"|"$/g, '').trim());

            if (cleanCols.length >= 3) {
              let skillTag = 'Input and Output';
              let qText = '';
              let optA = '';
              let optB = '';
              let optC = '';
              let optD = '';
              let rawCorrect = 'A';
              let pts = 1;
              let expl = '';

              if (cleanCols.length >= 8) {
                skillTag = cleanCols[0] || 'Input and Output';
                qText = cleanCols[1] || '';
                optA = cleanCols[2] || '';
                optB = cleanCols[3] || '';
                optC = cleanCols[4] || '';
                optD = cleanCols[5] || '';
                rawCorrect = (cleanCols[6] || 'A').toUpperCase();
                pts = Number(cleanCols[7]) || 1;
                expl = cleanCols[8] || '';
              } else {
                qText = cleanCols[0] || '';
                optA = cleanCols[1] || '';
                optB = cleanCols[2] || '';
                optC = cleanCols[3] || '';
                optD = cleanCols[4] || '';
                rawCorrect = (cleanCols[5] || 'A').toUpperCase();
                pts = Number(cleanCols[6]) || 1;
                expl = cleanCols[7] || '';
              }

              let correctIdx = 0;
              if (rawCorrect === 'B' || rawCorrect === '1') correctIdx = 1;
              else if (rawCorrect === 'C' || rawCorrect === '2') correctIdx = 2;
              else if (rawCorrect === 'D' || rawCorrect === '3') correctIdx = 3;

              parsed.push({
                id: `csv_q_${Date.now()}_${idx}`,
                type: 'QUIZ',
                skillTag,
                question: qText,
                options: [optA, optB, optC, optD].filter(Boolean),
                correctOption: correctIdx,
                points: pts,
                explanation: expl,
              });
            }
          });

          if (parsed.length === 0) {
            setErrorMsg('Không thể đọc danh sách câu hỏi từ file CSV/TXT.');
            return;
          }

          setParsedQuestions(parsed);
        } else {
          setErrorMsg('Chỉ hỗ trợ định dạng file .json, .csv hoặc .txt');
        }
      } catch (err: any) {
        setErrorMsg('Lỗi định dạng file: ' + (err.message || 'Không hợp lệ.'));
      }
    };

    reader.readAsText(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleConfirmImport = () => {
    if (parsedQuestions.length === 0) {
      alert('Chưa có câu hỏi nào được đọc từ file.');
      return;
    }

    onImportQuestions(parsedQuestions);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white border border-stone-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-fadeIn">
        <div
          style={{
            background: 'linear-gradient(135deg, #FFF5EE 0%, #FFEFE6 55%, #FEE5D7 100%)',
            borderColor: '#FDD7C2',
          }}
          className="p-6 border-b text-slate-900 flex items-center justify-between shrink-0 shadow-2xs"
        >
          <div className="flex items-center gap-3">
            <div
              style={{ background: '#FFDDD0', borderColor: '#FFC4B0' }}
              className="w-11 h-11 rounded-2xl border text-orange-600 flex items-center justify-center font-bold shadow-2xs shrink-0"
            >
              <Upload className="w-5.5 h-5.5 text-[#EA580C]" />
            </div>
            <div>
              <span style={{ color: '#C2410C' }} className="text-[10px] uppercase font-extrabold tracking-wider block">
                IMPORT ĐỀ THI HÀNG LOẠT
              </span>
              <h3 className="text-base font-black text-[#1E2B37]">
                Nhập Câu Hỏi Kiểm Tra Từ File (.JSON / .CSV)
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-[#FFDDD0]/70 rounded-2xl transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="p-4 bg-orange-50/60 border border-orange-200/80 rounded-2xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-stone-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-orange-600" />
                <span>Tải File Mẫu Chuẩn (Download Template):</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleDownloadJsonSample}
                className="px-3.5 py-2 bg-white hover:bg-orange-100/70 border border-orange-200 text-orange-700 font-extrabold text-xs rounded-xl transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
              >
                <FileCode className="w-4 h-4 text-orange-600" />
                <span>Tải File Mẫu (.JSON - Đầy đủ Trắc nghiệm & Thực hành)</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCsvSample}
                className="px-3.5 py-2 bg-white hover:bg-orange-100/70 border border-orange-200 text-orange-700 font-extrabold text-xs rounded-xl transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
              >
                <Table className="w-4 h-4 text-emerald-600" />
                <span>Tải File Mẫu (.CSV - Danh sách Trắc nghiệm)</span>
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            className={`p-8 border-2 border-dashed rounded-3xl text-center space-y-3 transition-all ${
              isDragOver
                ? 'border-orange-500 bg-orange-50/50 scale-[0.99]'
                : 'border-stone-200 bg-stone-50/60 hover:bg-orange-50/30 hover:border-orange-300'
            }`}
          >
            <Upload className="w-10 h-10 text-orange-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-xs font-extrabold text-stone-800">
                Kéo thả file .JSON hoặc .CSV vào đây, hoặc click để chọn file
              </p>
              <p className="text-[11px] text-stone-400">
                {fileName ? `File đã chọn: ${fileName}` : 'Hỗ trợ định dạng .json, .csv, .txt'}
              </p>
            </div>

            <label className="inline-block px-5 py-2 bg-stone-900 hover:bg-orange-600 text-white font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer active:scale-95">
              <span>Bấm Chọn File Trên Máy</span>
              <input
                type="file"
                accept=".json,.csv,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {parsedQuestions.length > 0 && (
            <div className="space-y-3 border-t border-stone-200 pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Đã đọc thành công {parsedQuestions.length} câu hỏi từ file</span>
                </h4>
                <span className="text-xs font-mono font-bold text-emerald-700">
                  Tổng: {parsedQuestions.reduce((sum, q) => sum + (Number(q.points) || 1), 0)} điểm
                </span>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {parsedQuestions.map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className="p-3 bg-white border border-stone-200 rounded-2xl text-xs flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded bg-stone-100 text-stone-700 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      {q.type === 'QUIZ' ? (
                        <span className="px-1.5 py-0.5 bg-orange-50 text-orange-700 border border-orange-200 rounded text-[9px] font-black shrink-0">
                          ✍️ TRẮC NGHIỆM
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[9px] font-black shrink-0">
                          ⚡ THỰC HÀNH {q.practiceType || 'RIÊNG'}
                        </span>
                      )}

                      {q.skillTag && (
                        <span className="px-1.5 py-0.5 bg-amber-100/80 text-amber-900 border border-amber-300/80 rounded text-[9px] font-mono font-bold shrink-0">
                          🏷️ {q.skillTag}
                        </span>
                      )}

                      <span className="font-bold text-stone-900 truncate">
                        {q.question || q.title || q.problemTitle}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-amber-700 text-[11px]">★ {q.points || 1}Đ</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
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
            onClick={handleConfirmImport}
            disabled={parsedQuestions.length === 0}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm {parsedQuestions.length} Câu Vào Đề Thi</span>
          </button>
        </div>
      </div>
    </div>
  );
};
