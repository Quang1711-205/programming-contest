import React, { useState, useEffect } from 'react';
import { Upload, FileSpreadsheet, CheckCircle, AlertCircle, RefreshCw, Download } from 'lucide-react';
import api from '../../services/api';

interface Contest {
  id: string;
  title: string;
  status: string;
}

interface StudentExcelImporterProps {
  onImportSuccess?: () => void;
}

export const StudentExcelImporter: React.FC<StudentExcelImporterProps> = ({ onImportSuccess }) => {
  const [contests, setContests] = useState<Contest[]>([]);
  const [selectedContestId, setSelectedContestId] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [status, setStatus] = useState<{
    type: 'success' | 'error' | null;
    message: string;
    details?: string[];
  }>({ type: null, message: '' });

  useEffect(() => {
    fetchContests();
  }, []);

  const fetchContests = async () => {
    try {
      const response = await api.get('/teacher/contests?limit=100');
      const contestList = response.data.data || response.data || [];
      setContests(contestList);
      if (contestList.length > 0) {
        setSelectedContestId(contestList[0].id);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách cuộc thi:', err);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.name.endsWith('.csv')) {
        setFile(droppedFile);
        setStatus({ type: null, message: '' });
      } else {
        setStatus({
          type: 'error',
          message: 'Chỉ hỗ trợ tệp định dạng CSV. Vui lòng xuất dữ liệu từ Excel thành CSV.',
        });
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.name.endsWith('.csv')) {
        setFile(selectedFile);
        setStatus({ type: null, message: '' });
      } else {
        setStatus({
          type: 'error',
          message: 'Chỉ hỗ trợ tệp định dạng CSV. Vui lòng xuất dữ liệu từ Excel thành CSV.',
        });
      }
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setStatus({ type: 'error', message: 'Vui lòng chọn hoặc kéo thả tệp CSV trước.' });
      return;
    }
    if (!selectedContestId) {
      setStatus({ type: 'error', message: 'Vui lòng lựa chọn cuộc thi để phân phối mã tham gia.' });
      return;
    }

    setLoading(true);
    setStatus({ type: null, message: '' });

    const formData = new FormData();
    formData.append('file', file);
    formData.append('contestId', selectedContestId);

    try {
      const response = await api.post('/admin/students/import', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setStatus({
        type: 'success',
        message: response.data.message || `Đã nhập thành công ${response.data.count || ''} thí sinh vào hệ thống.`,
        details: response.data.errors && response.data.errors.length > 0 ? response.data.errors : undefined,
      });

      setFile(null);
      if (onImportSuccess) {
        onImportSuccess();
      }
    } catch (err: any) {
      const errMsg = err.response?.data?.message || 'Có lỗi xảy ra khi tải dữ liệu lên hệ thống.';
      setStatus({
        type: 'error',
        message: errMsg,
      });
    } finally {
      setLoading(false);
    }
  };

  const downloadCsvTemplate = () => {
    const csvContent = "data:text/csv;charset=utf-8,sbd,name,email,school,class\nSBD001,Nguyen Van A,nva@school.edu.vn,THPT Chuyen Nguyen Hue,12 Tin\nSBD002,Tran Thi B,ttb@school.edu.vn,THPT Chuyen Nguyen Hue,12 Tin\n";
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "danh_sach_thi_sinh_mau.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="light-glass-card p-6 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 admin-glow-warm rounded-full pointer-events-none" />

      <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2 mb-2">
        <FileSpreadsheet className="w-5 h-5 text-orange-500" />
        Nhập Danh Sách Thí Sinh từ CSV (Excel)
      </h3>
      <p className="text-xs text-stone-505 mb-6">
        Tải lên danh sách học sinh hàng loạt. Hệ thống sẽ tự động tạo hồ sơ thí sinh và cấp mã dự thi (Join Code) 12 ký tự cho cuộc thi tương ứng.
      </p>

      <form onSubmit={handleUpload} className="space-y-5">
        <div>
          <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wider mb-2">
            Chọn cuộc thi đích
          </label>
          <select
            value={selectedContestId}
            onChange={(e) => setSelectedContestId(e.target.value)}
            className="w-full bg-white border border-stone-200 rounded-xl px-4 py-3 text-sm text-stone-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-colors"
          >
            <option value="" disabled>-- Lựa chọn cuộc thi --</option>
            {contests.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.status === 'ACTIVE' ? 'Đang thi' : c.status === 'PENDING' ? 'Chờ thi' : 'Đã kết thúc'})
              </option>
            ))}
          </select>
        </div>

        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center transition-all cursor-pointer ${dragActive
              ? 'border-orange-400 bg-orange-500/5 scale-[0.99]'
              : file
                ? 'border-orange-500/40 bg-stone-50/50'
                : 'border-stone-200 hover:border-stone-300 bg-stone-50/20'
            }`}
        >
          <input
            type="file"
            id="csv-file-input"
            accept=".csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <label htmlFor="csv-file-input" className="cursor-pointer flex flex-col items-center justify-center w-full h-full text-center">
            {file ? (
              <>
                <FileSpreadsheet className="w-12 h-12 text-orange-500 mb-3" />
                <span className="text-sm font-semibold text-stone-900 mb-1">{file.name}</span>
                <span className="text-xs text-stone-500">
                  {(file.size / 1024).toFixed(1)} KB • Sẵn sàng tải lên
                </span>
              </>
            ) : (
              <>
                <Upload className="w-10 h-10 text-stone-400 mb-3 group-hover:text-orange-500 transition-colors" />
                <span className="text-sm font-semibold text-stone-700 mb-1">
                  Kéo thả tệp CSV tại đây hoặc click để duyệt tệp
                </span>
                <span className="text-xs text-stone-400 mt-1">
                  Chấp nhận tệp .csv (Xuất từ Excel / UTF-8)
                </span>
              </>
            )}
          </label>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="w-full sm:w-auto px-4 py-2 bg-white hover:bg-stone-50 text-xs font-semibold text-orange-600 hover:text-orange-700 border border-stone-200 hover:border-stone-300 rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm"
          >
            <Download className="w-4 h-4" />
            Tải File Excel/CSV Mẫu
          </button>

          <button
            type="submit"
            disabled={loading || !file || !selectedContestId}
            className="w-full sm:w-auto px-6 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:bg-stone-100 disabled:text-stone-400 font-semibold text-sm text-white rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md hover:shadow-orange-500/10"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Đang xử lý import...
              </>
            ) : (
              <>
                <CheckCircle className="w-4 h-4" />
                Bắt Đầu Tải Lên & Nhập
              </>
            )}
          </button>
        </div>
      </form>

      {status.type && (
        <div
          className={`mt-6 p-4 rounded-xl flex items-start gap-3 border ${status.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
            }`}
        >
          {status.type === 'success' ? (
            <CheckCircle className="w-5 h-5 mt-0.5 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-red-650" />
          )}
          <div className="text-xs space-y-1">
            <span className="font-semibold block">{status.message}</span>
            {status.details && status.details.length > 0 && (
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-red-750/80">
                {status.details.slice(0, 5).map((detail, idx) => (
                  <li key={idx}>{detail}</li>
                ))}
                {status.details.length > 5 && (
                  <li>Và {status.details.length - 5} cảnh báo khác...</li>
                )}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
