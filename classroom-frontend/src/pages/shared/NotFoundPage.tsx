import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center bg-darkBg text-slate-100 px-4 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-red-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="glass-card max-w-md w-full p-8 rounded-3xl border border-slate-800 text-center bg-cardBg relative z-10">
        <div className="w-16 h-16 rounded-2xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400 mx-auto mb-6">
          <AlertCircle className="w-8 h-8" />
        </div>

        <h1 className="text-4xl font-extrabold tracking-tight text-slate-100 font-sans mb-2">404</h1>
        <h2 className="text-lg font-bold text-slate-200 mb-3">Không Tìm Thấy Trang</h2>
        <p className="text-xs text-grayText leading-relaxed mb-8">
          Đường dẫn bạn yêu cầu không tồn tại hoặc đã được thay đổi. Vui lòng quay lại trang chủ hệ thống.
        </p>

        <button
          onClick={() => navigate('/')}
          className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-slate-900 font-extrabold text-xs tracking-wider uppercase rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95 shadow-lg hover:shadow-emerald-500/10 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-slate-900" />
          Quay lại Trang Chủ
        </button>
      </div>
    </div>
  );
};
export default NotFoundPage;
