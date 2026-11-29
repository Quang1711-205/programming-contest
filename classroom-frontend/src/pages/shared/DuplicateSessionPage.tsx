import React from 'react';
import { AlertOctagon, Undo2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const DuplicateSessionPage: React.FC = () => {
  const navigate = useNavigate();

  const handleReturn = () => {
    localStorage.removeItem('session_token');
    localStorage.removeItem('student_persist');
    localStorage.removeItem('contest_persist');
    sessionStorage.removeItem('lobby_token');
    sessionStorage.removeItem('student');
    sessionStorage.removeItem('contest');
    navigate('/');
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-darkBg px-4 overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-danger/10 blur-3xl" />

      <div className="w-full max-w-md glass-card rounded-2xl p-8 border border-danger/30 text-center shadow-2xl">
        <div className="w-14 h-14 rounded-xl bg-danger/10 border border-danger/30 flex items-center justify-center text-danger mx-auto mb-4 animate-bounce">
          <AlertOctagon className="w-8 h-8" />
        </div>

        <h1 className="text-xl font-bold text-danger mb-2">PHÁT HIỆN HÀNH VI ĐA TAB (MULTIPLE TAB)</h1>
        
        <p className="text-slate-300 text-sm leading-relaxed mb-6">
          Hệ thống giám sát thi cử phát hiện bạn đang cố gắng mở nhiều cửa sổ/tab làm bài thi đồng thời. Hành vi này đã bị ghi nhận và gửi báo cáo về bảng giám thị.
        </p>

        <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800 text-xs text-slate-400 text-left space-y-2 mb-6">
          <p>⚠️ <strong>Quy tắc thi cử:</strong></p>
          <ul className="list-disc list-inside space-y-1 pl-1">
            <li>Mỗi thí sinh chỉ được phép mở 1 cửa sổ thi đấu duy nhất.</li>
            <li>Tuyệt đối không chia sẻ mã tham gia hoặc tài khoản.</li>
            <li>Mọi hành động chuyển trang đều được log tự động.</li>
          </ul>
        </div>

        <button
          onClick={handleReturn}
          className="w-full py-3 bg-slate-800 hover:bg-slate-700 active:scale-[0.99] text-slate-200 font-semibold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all border border-slate-700"
        >
          <Undo2 className="w-4 h-4" />
          Rời khỏi phòng thi đấu
        </button>
      </div>
    </div>
  );
};
export default DuplicateSessionPage;
