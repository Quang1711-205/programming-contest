import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useSocketStore } from '../../stores/socketStore';
import { socketService } from '../../services/socket';
import '../../styles/student-theme.css';
import { 
  User, School, GraduationCap, Calendar, Clock, 
  Play, AlertTriangle, LogOut, Loader2 
} from 'lucide-react';

export const JoinLobbyPage: React.FC = () => {
  const navigate = useNavigate();
  const { student, currentContest, startContest, logout } = useAuthStore();
  const { connectSocket, disconnectSocket } = useSocketStore();
  
  const [isStarting, setIsStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  
  const [isContestActive, setIsContestActive] = useState(() => {
    if (!currentContest) return false;
    if (currentContest.status === 'ACTIVE') return true;
    const startTimeMs = new Date(currentContest.startTime).getTime();
    return Date.now() >= startTimeMs;
  });

  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (!currentContest) return 0;
    const startTimeMs = new Date(currentContest.startTime).getTime();
    return Math.max(0, Math.floor((startTimeMs - Date.now()) / 1000));
  });

  const formatLobbyTime = (totalSeconds: number) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (num: number) => String(num).padStart(2, '0');
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  };

  const formattedTime = formatLobbyTime(secondsLeft);

  useEffect(() => {
    if (!currentContest || !student) {
      navigate('/');
      return;
    }

    connectSocket(currentContest.id, 'STUDENT', student.id);

    const handleContestStarted = (data: any) => {
      console.log('Teacher triggered contest start:', data);
      if (data.contestId === currentContest.id) {
        setIsContestActive(true);
        setSecondsLeft(0);
      }
    };
    socketService.on('contest_started', handleContestStarted);

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'Chú ý: Việc thoát hoặc đóng tab sảnh chờ sẽ làm mất phiên tham gia hiện tại của bạn!';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      socketService.off('contest_started', handleContestStarted);
      disconnectSocket();
    };
  }, [currentContest?.id, student?.id, navigate, connectSocket, disconnectSocket]);

  useEffect(() => {
    if (secondsLeft <= 0) {
      setIsContestActive(true);
      return;
    }

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsContestActive(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [secondsLeft]);

  const handleStartContest = async () => {
    setIsStarting(true);
    setErrorMessage('');
    try {
      await startContest();
      navigate('/arena');
    } catch (err: any) {
      console.error(err);
      setErrorMessage(
        err.response?.data?.message || 
        'Không thể khởi động phiên làm bài. Cuộc thi có thể chưa kích hoạt.'
      );
    } finally {
      setIsStarting(false);
    }
  };

  const handleLeaveLobby = () => {
    if (confirm('Bạn có chắc chắn muốn rời sảnh chờ? Phiên đăng nhập sẽ bị xóa.')) {
      logout();
      navigate('/');
    }
  };

  if (!student || !currentContest) return null;

  return (
    <div className="student-theme relative min-h-screen flex flex-col justify-between overflow-hidden text-stone-850">
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-orange-500/5 blur-[100px]" />

      <header className="w-full px-6 py-4 flex items-center justify-between border-b border-stone-200/60 bg-white/60 backdrop-blur-md z-10 shadow-sm">
        <span className="font-sans font-bold text-lg tracking-wider text-stone-900">
          SẢNH CHỜ THI ĐẤU
        </span>
        <button
          onClick={handleLeaveLobby}
          className="flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 hover:border-red-500 hover:text-red-500 rounded-lg text-xs font-semibold cursor-pointer transition-all bg-white text-stone-700 shadow-sm hover:bg-stone-50"
        >
          <LogOut className="w-3.5 h-3.5 text-stone-500" />
          RỜI PHÒNG CHỜ
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 z-10 my-6">
        <div className="w-full max-w-4xl grid md:grid-cols-5 gap-6">
          <div className="md:col-span-2 light-glass-card p-6 flex flex-col justify-between shadow-xl">
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full border border-stone-200 bg-stone-50 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                  {student.avatar ? (
                    <img 
                      src={student.avatar.url} 
                      alt="Portrait" 
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-6 h-6 text-stone-400" />
                  )}
                </div>
                <div>
                  <h2 className="font-bold text-stone-900">THÔNG TIN THÍ SINH</h2>
                  <p className="text-[10px] text-orange-600 tracking-wider font-semibold">MÃ HỌC SINH (ID): {student.sbd}</p>
                </div>
              </div>

              <div className="space-y-3.5 text-sm">
                <div className="flex items-center gap-3 p-2.5 bg-white/60 rounded-xl border border-stone-200/60 shadow-sm">
                  <User className="w-4 h-4 text-stone-400" />
                  <div>
                    <p className="text-[9px] text-stone-400 uppercase leading-none">Họ và Tên</p>
                    <p className="font-medium text-stone-800 mt-1">{student.name}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-2.5 bg-white/60 rounded-xl border border-stone-200/60 shadow-sm">
                  <GraduationCap className="w-4 h-4 text-stone-400" />
                  <div>
                    <p className="text-[9px] text-stone-400 uppercase leading-none">Lớp học</p>
                    <p className="font-medium text-stone-800 mt-1">{student.class}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-2.5 bg-white/60 rounded-xl border border-stone-200/60 shadow-sm">
                  <School className="w-4 h-4 text-stone-400" />
                  <div>
                    <p className="text-[9px] text-stone-400 uppercase leading-none">Trường học</p>
                    <p className="font-medium text-stone-800 mt-1">{student.school}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-2.5 bg-white/60 rounded-xl border border-stone-200/60 shadow-sm">
                  <svg className="w-4 h-4 text-stone-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  <div>
                    <p className="text-[9px] text-stone-400 uppercase leading-none">Địa chỉ Email</p>
                    <p className="font-medium text-stone-800 mt-1 font-mono text-[11px] break-all">{student.email}</p>
                  </div>
                </div>

                <div className="p-3 bg-white/60 rounded-xl border border-stone-200/60 space-y-1.5 select-none shadow-sm">
                  <span className="text-[9px] text-stone-400 font-bold uppercase block">Ảnh CCCD Đối Soát</span>
                  <div className="w-full h-24 rounded-lg border border-stone-200 bg-stone-50 flex items-center justify-center overflow-hidden shadow-inner">
                    {student.cccd ? (
                      <img 
                        src={student.cccd.url} 
                        alt="CCCD" 
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[9px] text-stone-400 font-bold font-mono">CHƯA CUNG CẤP CCCD</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-700 leading-relaxed shadow-sm">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-500" />
              <span>Cấm tắt Tab trình duyệt hoặc tắt nguồn máy để tránh mất thông tin sảnh.</span>
            </div>
          </div>

          <div className="md:col-span-3 light-glass-card p-6 flex flex-col justify-center items-center text-center shadow-xl relative overflow-hidden">
            <div className="space-y-6 w-full">
              <div className="space-y-1">
                <h1 className="text-xl font-extrabold tracking-tight text-stone-900">
                  {currentContest.title.toUpperCase()}
                </h1>
                <p className="text-xs text-stone-500 font-mono flex items-center justify-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-stone-400" />
                  Hình thức chấm điểm: <span className="text-orange-600 font-bold">{currentContest.scoringMode}</span>
                </p>
              </div>

              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-650 text-xs max-w-sm mx-auto font-bold">
                  {errorMessage}
                </div>
              )}

              {!isContestActive ? (
                <div className="p-6 bg-white/60 rounded-2xl border border-stone-200/60 max-w-sm mx-auto space-y-3 shadow-sm">
                  <div className="flex justify-center text-stone-400">
                    <Clock className="w-6 h-6 animate-pulse text-amber-500" />
                  </div>
                  <p className="text-xs text-stone-400 font-medium">CUỘC THI SẼ BẮT ĐẦU TRONG</p>
                  <p className="text-3xl font-mono font-bold tracking-widest text-amber-600">
                    {formattedTime}
                  </p>
                  <p className="text-[10px] text-stone-500">Đồng hồ tự động đồng bộ khi giám thị kích hoạt sớm.</p>
                </div>
              ) : (
                <div className="p-6 bg-orange-50/50 rounded-2xl border border-orange-200/60 max-w-sm mx-auto space-y-2 shadow-sm">
                  <div className="w-10 h-10 rounded-full bg-orange-500/10 flex items-center justify-center text-orange-600 mx-auto animate-bounce">
                    <Play className="w-5 h-5 fill-orange-500" />
                  </div>
                  <h3 className="text-orange-600 font-bold text-sm">PHÒNG THI ĐÃ MỞ!</h3>
                  <p className="text-xs text-stone-600">Đã đến thời gian làm bài, hãy bấm vào nút bên dưới để bắt đầu làm bài.</p>
                </div>
              )}

              <div className="max-w-sm mx-auto">
                <button
                  disabled={!isContestActive || isStarting}
                  onClick={handleStartContest}
                  className="w-full py-4 bg-gradient-to-r from-orange-500 to-red-500 hover:opacity-95 active:scale-[0.99] disabled:opacity-30 disabled:pointer-events-none text-white font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-lg hover:shadow-orange-500/10 transition-all uppercase"
                >
                  {isStarting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-white" />
                      BẮT ĐẦU LÀM BÀI THI
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full py-4 text-center border-t border-stone-200/60 text-xs text-stone-500 z-10 bg-white/30 backdrop-blur-sm select-none">
        <p>Hệ thống thi lập trình chống gian lận Arena • Server Time: {new Date().toLocaleTimeString()}</p>
      </footer>
    </div>
  );
};
export default JoinLobbyPage;
