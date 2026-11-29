import { useEffect, useRef } from 'react';
import api from '../services/api';
import { socketService } from '../services/socket';

interface AntiCheatProps {
  contestId: string;
  studentId: string;
  sessionId: string;
  isWorkspaceActive: boolean;
  onWarning: (message: string) => void;
  onScreenFullChange?: (isFull: boolean) => void;
}

export const useAntiCheat = ({
  contestId,
  studentId,
  sessionId,
  isWorkspaceActive,
  onWarning,
  onScreenFullChange,
}: AntiCheatProps) => {
  const idleTimerRef = useRef<any>(null);
  const lastLogRef = useRef<{ action: string; time: number }>({ action: '', time: 0 });

  const logViolation = async (action: string, payload?: string) => {
    const now = Date.now();
    if (lastLogRef.current.action === action && now - lastLogRef.current.time < 1200) {
      return;
    }
    lastLogRef.current = { action, time: now };

    try {
      await api.post('/logs/activity', {
        sessionId,
        action,
        payload: payload?.slice(0, 200) || '',
      });

      socketService.emit('activity_created', {
        contestId,
        studentId,
        action,
        payload: payload?.slice(0, 200) || '',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to report anti-cheat violation:', err);
    }
  };

  useEffect(() => {
    if (!isWorkspaceActive) return;

    const handleBlur = () => {
      onWarning('CẢNH BÁO GIAN LẬN: Bạn đã rời khỏi màn hình làm bài! Hành vi này sẽ được báo cáo cho Giám thị.');
      logViolation('TAB_BLUR');
    };

    const handleFocus = () => {
      logViolation('TAB_FOCUS');
    };

    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      onWarning('Tính năng click chuột phải bị khóa để đảm bảo môi trường thi công bằng.');
      logViolation('RIGHT_CLICK');
    };
    window.addEventListener('contextmenu', handleContextMenu);

    const handleKeyDown = (e: KeyboardEvent) => {
      const isF12 = e.key === 'F12';
      const isDevToolsCombo = 
        (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'C' || e.key === 'J')) || 
        (e.ctrlKey && e.key === 'u');

      if (isF12 || isDevToolsCombo) {
        e.preventDefault();
        onWarning('Truy cập Công cụ phát triển (DevTools) bị cấm trong phòng thi!');
        logViolation('DEVTOOLS', `Phím nhấn: ${e.key}`);
        return;
      }

      const keyLower = (e.key || '').toLowerCase();
      const isCopyCombo = (e.ctrlKey || e.metaKey) && keyLower === 'c';
      const isPasteCombo = (e.ctrlKey || e.metaKey) && keyLower === 'v';
      const isCutCombo = (e.ctrlKey || e.metaKey) && keyLower === 'x';

      if (isCopyCombo || isPasteCombo || isCutCombo) {
        e.preventDefault();
        e.stopPropagation();
        const actionType = isCopyCombo ? 'COPY' : isPasteCombo ? 'PASTE' : 'COPY';
        const label = isCopyCombo ? 'Sao chép (Ctrl+C)' : isPasteCombo ? 'Dán (Ctrl+V)' : 'Cắt (Ctrl+X)';
        onWarning(`CẢNH BÁO VI PHẠM: Thao tác ${label} bị cấm trong phòng thi! Hành vi đã được báo cáo cho Giám thị.`);
        logViolation(actionType, `Thử phím tắt ${label}`);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        onWarning('Chụp ảnh màn hình bị cấm! Mọi hành động của bạn đều được ghi nhận.');
        logViolation('SCREENSHOT');
      }
    };
    window.addEventListener('keyup', handleKeyUp);

    const checkScreenFull = () => {
      const isFull = Boolean(document.fullscreenElement) || (window.innerWidth >= screen.width * 0.98);
      if (onScreenFullChange) {
        onScreenFullChange(isFull);
      }
      if (!isFull) {
        onWarning('⚠️ MÀN HÌNH CHƯA ĐẠT 100% (TOÀN MÀN HÌNH)! Trình soạn thảo bị chuyển sang chế độ Chỉ đọc (Read-Only). Vui lòng bật Toàn màn hình.');
        logViolation('SPLIT_SCREEN', `Co nhỏ màn hình: W=${window.innerWidth}px / Screen=${screen.width}px`);
      }
    };

    const handleFullscreenChange = () => {
      checkScreenFull();
    };

    const handleResize = () => {
      checkScreenFull();
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('resize', handleResize);

    checkScreenFull();

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onWarning('CẢNH BÁO VI PHẠM: Thao tác Sao chép (Copy) bị cấm trong phòng thi! Hành vi đã được báo cáo cho Giám thị.');
      logViolation('COPY', 'Phát hiện thao tác Sao chép (Copy)');
    };

    const handlePaste = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onWarning('CẢNH BÁO VI PHẠM: Thao tác Dán (Paste) bị cấm trong phòng thi! Hành vi đã được báo cáo cho Giám thị.');
      logViolation('PASTE', 'Phát hiện thao tác Dán (Paste)');
    };

    const handleCut = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onWarning('CẢNH BÁO VI PHẠM: Thao tác Cắt (Cut) bị cấm trong phòng thi! Hành vi đã được báo cáo cho Giám thị.');
      logViolation('COPY', 'Phát hiện thao tác Cắt (Cut)');
    };

    window.addEventListener('copy', handleCopy, true);
    window.addEventListener('paste', handlePaste, true);
    window.addEventListener('cut', handleCut, true);

    const resetIdleTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        logViolation('IDLE');
        onWarning('Hệ thống phát hiện bạn không hoạt động trong 5 phút vừa qua.');
      }, 300000);
    };

    const activityEvents = ['mousemove', 'keydown', 'mousedown', 'scroll', 'touchstart'];
    activityEvents.forEach((event) => {
      window.addEventListener(event, resetIdleTimer);
    });

    resetIdleTimer();

    const channel = new BroadcastChannel(`contest_session_${studentId}`);
    channel.postMessage({ type: 'NEW_TAB_OPENED' });

    channel.onmessage = (e) => {
      if (e.data.type === 'NEW_TAB_OPENED') {
        channel.postMessage({ type: 'BLOCKED_DUPLICATE_TAB' });
      } else if (e.data.type === 'BLOCKED_DUPLICATE_TAB') {
        onWarning('CẢNH BÁO NGHIÊM TRỌNG: Bạn chỉ được mở 1 Tab thi đấu duy nhất! Tab này đã bị khóa.');
        logViolation('MULTIPLE_TAB');
        window.location.href = '/duplicate-session';
      }
    };

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('copy', handleCopy, true);
      window.removeEventListener('paste', handlePaste, true);
      window.removeEventListener('cut', handleCut, true);
      
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      activityEvents.forEach((event) => {
        window.removeEventListener(event, resetIdleTimer);
      });

      channel.close();
    };
  }, [contestId, studentId, sessionId, isWorkspaceActive, onWarning, onScreenFullChange]);
};
