import React from 'react';
import { User, ShieldAlert, CheckCircle2 } from 'lucide-react';

interface StudentSessionState {
  studentId: string;
  sbd: string;
  name: string;
  class: string;
  school: string;
  status: 'ONLINE' | 'INACTIVE' | 'DISCONNECTED';
  sessionStatus: 'JOINED' | 'STARTED' | 'COMPLETED' | 'EXPIRED';
  solvedCount: number;
  totalProblems: number;
  warningCount: number;
  ipAddress?: string;
  lastActive?: string;
  email?: string;
  phone?: string;
  avatar?: {
    id: string;
    url: string;
  } | null;
  cccd?: {
    id: string;
    url: string;
  } | null;
}

interface ClassroomGridCardProps {
  session: StudentSessionState;
  onSelectDetails?: (studentId: string) => void;
}

export const ClassroomGridCard: React.FC<ClassroomGridCardProps> = ({
  session,
  onSelectDetails,
}) => {
  const getStatusBadge = () => {
    switch (session.status) {
      case 'ONLINE':
        return (
          <div className="relative flex items-center justify-center w-3 h-3 shrink-0" title="Đang kết nối (Online)">
            <span className="absolute inline-flex h-full w-full rounded-full bg-primary/45 animate-ping" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary" />
          </div>
        );
      case 'INACTIVE':
        return (
          <div className="relative flex items-center justify-center w-3 h-3 shrink-0" title="Lệch Tab (Inactive)">
            <span className="absolute inline-flex h-full w-full rounded-full bg-warning/45 animate-ping" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-warning" />
          </div>
        );
      case 'DISCONNECTED':
      default:
        return (
          <div className="relative flex items-center justify-center w-3 h-3 shrink-0" title="Mất kết nối (Disconnected)">
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-danger" />
          </div>
        );
    }
  };

  const getSessionStatusBadge = () => {
    switch (session.sessionStatus) {
      case 'JOINED':
        return <span className="px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-700 rounded text-[9px] font-bold">Đợi ở sảnh</span>;
      case 'STARTED':
        return <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-250 text-emerald-700 rounded text-[9px] font-bold">Đang làm bài</span>;
      case 'COMPLETED':
        return <span className="px-2 py-0.5 bg-blue-50 border border-blue-200 text-blue-700 rounded text-[9px] font-bold">Đã nộp bài</span>;
      case 'EXPIRED':
        return <span className="px-2 py-0.5 bg-stone-100 border border-stone-250 text-stone-600 rounded text-[9px] font-bold">Hết giờ</span>;
      default:
        return <span className="px-2 py-0.5 bg-stone-50 border border-stone-200 text-stone-600 rounded text-[9px] font-bold">{session.sessionStatus}</span>;
    }
  };

  return (
    <div className={`light-glass-card p-4 transition-all flex flex-col justify-between w-full max-w-[300px] ${
      session.warningCount > 3 
        ? 'border-danger/30 hover:border-danger/50 shadow-danger/5 shadow-md bg-red-50/20' 
        : session.status === 'INACTIVE'
        ? 'border-warning/30 hover:border-warning/50 shadow-warning/5 shadow-md bg-amber-50/10'
        : 'border-stone-200/60 hover:border-orange-500/30 hover:shadow-orange-500/5 shadow-sm'
    }`}>
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-8.5 h-8.5 rounded-full flex items-center justify-center border overflow-hidden transition-all shrink-0 ${
              session.warningCount > 3
                ? 'border-danger/40'
                : 'border-stone-200'
            }`}>
              {session.avatar ? (
                <img 
                  src={session.avatar.url} 
                  alt={session.name} 
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-stone-50 flex items-center justify-center">
                  <User className="w-4 h-4 text-stone-400" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-xs text-stone-800 truncate" title={session.name}>{session.name}</h3>
              <p className="text-[10px] text-stone-500 font-semibold font-mono uppercase tracking-wider truncate">
                SBD: {session.sbd}
              </p>
            </div>
          </div>

          {getStatusBadge()}
        </div>

        <div className="flex items-center justify-between gap-1.5 pt-2.5 border-t border-stone-200/40">
          <div className="flex items-center gap-1 shrink-0">
            {getSessionStatusBadge()}
          </div>
          
          <div className="flex items-center gap-3 text-[11px] text-stone-600 font-medium">
            <div className="flex items-center gap-1 shrink-0" title="Bài giải được">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span className="font-mono font-bold text-stone-800">{session.solvedCount}/{session.totalProblems}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0" title="Số vi phạm">
              <ShieldAlert className={`w-3.5 h-3.5 ${session.warningCount > 0 ? 'text-red-500 animate-pulse' : 'text-stone-400'}`} />
              <span className={`font-mono font-bold ${session.warningCount > 0 ? 'text-red-650' : 'text-stone-550'}`}>{session.warningCount}</span>
            </div>
          </div>
        </div>
      </div>

      {onSelectDetails && (
        <button
          onClick={() => onSelectDetails(session.studentId)}
          className="w-full mt-3 py-1.5 bg-white hover:bg-stone-50 hover:text-orange-500 active:scale-98 border border-stone-200 text-[10px] font-bold uppercase text-stone-700 rounded-lg cursor-pointer transition-all shadow-sm flex items-center justify-center"
        >
          Xem chi tiết
        </button>
      )}
    </div>
  );
};
export default ClassroomGridCard;
