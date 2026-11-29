import React from 'react';
import { Play, ShieldAlert, CheckCircle2, Info, ArrowUpRight } from 'lucide-react';

export interface TickerEvent {
  id: string;
  timestamp: string;
  sbd: string;
  name: string;
  action: 'START' | 'SUBMIT' | 'AC' | 'TAB_BLUR' | 'TAB_FOCUS' | 'COPY' | 'PASTE' | 'DEVTOOLS' | 'SCREENSHOT' | 'FULLSCREEN_EXIT' | 'DISCONNECTED' | 'RESIZE' | 'IDLE';
  payload?: string;
}

interface LiveActivityTickerProps {
  events: TickerEvent[];
}

export const LiveActivityTicker: React.FC<LiveActivityTickerProps> = ({ events }) => {
  const getEventIcon = (action: TickerEvent['action']) => {
    switch (action) {
      case 'AC':
        return <CheckCircle2 className="w-3.5 h-3.5 text-primary" />;
      case 'TAB_BLUR':
      case 'DEVTOOLS':
      case 'SCREENSHOT':
      case 'FULLSCREEN_EXIT':
        return <ShieldAlert className="w-3.5 h-3.5 text-danger animate-pulse" />;
      case 'START':
      case 'SUBMIT':
        return <Play className="w-3.5 h-3.5 text-secondary" />;
      default:
        return <Info className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  const getEventLabel = (event: TickerEvent) => {
    const studentInfo = `[${event.sbd}] ${event.name}`;

    switch (event.action) {
      case 'START':
        return (
          <span>
            <strong className="text-stone-850 font-bold">{studentInfo}</strong> vừa <span className="text-secondary font-bold">BẮT ĐẦU LÀM BÀI</span>
          </span>
        );
      case 'SUBMIT':
        return (
          <span>
            <strong className="text-stone-850 font-bold">{studentInfo}</strong> vừa <span className="text-stone-500 font-semibold">NỘP BÀI THI</span> {event.payload ? `(${event.payload})` : ''}
          </span>
        );
      case 'AC':
        return (
          <span>
            <strong className="text-stone-850 font-bold">{studentInfo}</strong> đạt <strong className="text-primary font-bold">ACCEPTED (AC)</strong> bài {event.payload || 'X'}!
          </span>
        );
      case 'TAB_BLUR':
        return (
          <span>
            ⚠️ <strong className="text-stone-850 font-bold">{studentInfo}</strong> bị phát hiện <strong className="text-warning font-bold">LỆCH KHỎI TAB THI (Alt+Tab)</strong>!
          </span>
        );
      case 'TAB_FOCUS':
        return (
          <span>
            <strong className="text-stone-850 font-bold">{studentInfo}</strong> đã quay lại tiêu điểm làm bài.
          </span>
        );
      case 'DEVTOOLS':
        return (
          <span className="text-danger">
            🚨 Mối đe dọa: <strong className="font-bold">{studentInfo}</strong> cố tình truy cập <strong className="font-bold">DEVTOOLS/F12</strong>!
          </span>
        );
      case 'SCREENSHOT':
        return (
          <span className="text-danger">
            🚨 Mối đe dọa: <strong className="font-bold">{studentInfo}</strong> cố tình chụp ảnh màn hình (PrintScreen)!
          </span>
        );
      case 'FULLSCREEN_EXIT':
        return (
          <span>
            ⚠️ <strong className="text-stone-850 font-bold">{studentInfo}</strong> vừa <strong className="text-warning font-bold">THOÁT CHẾ ĐỘ TOÀN MÀN HÌNH</strong>.
          </span>
        );
      case 'COPY':
      case 'PASTE':
        return (
          <span>
            ⚠️ <strong className="text-stone-850 font-bold">{studentInfo}</strong> vi phạm <strong className="text-warning font-semibold">sao chép/dán mã nguồn</strong>.
          </span>
        );
      case 'IDLE':
        return (
          <span>
            <strong className="text-stone-850 font-bold">{studentInfo}</strong> không hoạt động (IDLE) quá 5 phút.
          </span>
        );
      case 'DISCONNECTED':
        return (
          <span className="text-danger">
            ❌ Thí sinh <strong className="font-bold">{studentInfo}</strong> đã bị <strong className="font-bold">NGẮT KẾT NỐI (Mất mạng/Đóng trình duyệt)</strong>.
          </span>
        );
      default:
        return (
          <span>
            {studentInfo}: {event.action} {event.payload ? `(${event.payload})` : ''}
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col h-full light-glass-card overflow-hidden shadow-sm">
      <div className="p-4 border-b border-stone-200/60 bg-white/40 flex items-center justify-between">
        <h3 className="font-bold text-xs tracking-wider text-stone-500 uppercase flex items-center gap-1.5">
          <ActivityIcon />
          Hoạt động lớp học realtime
        </h3>
        <span className="flex h-2 w-2 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 max-h-[280px]">
        {events.map((event) => (
          <div
            key={event.id}
            className="flex items-start gap-2.5 text-xs text-stone-600 font-sans group border-b border-stone-200/30 pb-2.5 last:border-0 last:pb-0"
          >
            <div className="w-5 h-5 rounded bg-white border border-stone-200/80 flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm">
              {getEventIcon(event.action)}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-mono text-stone-500 bg-stone-100 px-1 py-0.5 rounded border border-stone-200/40">
                  {new Date(event.timestamp).toLocaleTimeString()}
                </span>
                {event.action === 'AC' && (
                  <ArrowUpRight className="w-3 h-3 text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
                )}
              </div>
              <p className="leading-relaxed text-stone-600 break-words">{getEventLabel(event)}</p>
            </div>
          </div>
        ))}

        {events.length === 0 && (
          <div className="text-center py-12 text-xs text-stone-400 italic">
            Chưa ghi nhận hoạt động nào của phòng thi.
          </div>
        )}
      </div>
    </div>
  );
};

const ActivityIcon = () => (
  <svg className="w-3.5 h-3.5 text-stone-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
  </svg>
);
