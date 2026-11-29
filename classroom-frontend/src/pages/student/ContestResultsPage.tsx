import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useContestStore } from '../../stores/contestStore';
import { useSocketStore } from '../../stores/socketStore';
import { socketService } from '../../services/socket';
import api from '../../services/api';
import '../../styles/student-theme.css';
import { 
  Trophy, RefreshCw, LogOut, 
  CheckCircle2, Eye, Code, Clock, X,
  BarChart2, BookOpen
} from 'lucide-react';
import { StructuredFeedbackView } from '../../components/student/StructuredFeedbackView';
import { ContestStatsCharts } from '../../components/student/ContestStatsCharts';

export const ContestResultsPage: React.FC = () => {
  const navigate = useNavigate();
  const contestId = useParams<{ contestId: string }>().contestId;
  const { student, currentContest, logout, leaveContest } = useAuthStore();
  const { 
    scoreboard, fetchScoreboard, 
    submissions, fetchSubmissions,
    problems, setContest
  } = useContestStore();
  const { connectSocket, disconnectSocket } = useSocketStore();

  const [loading, setLoading] = useState(true);
  const [selectedSubmission, setSelectedSubmission] = useState<any | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'scoreboard' | 'submissions' | 'stats' | 'info'>('info');
  const [subFilter, setSubFilter] = useState<'ALL' | 'OFFICIAL' | 'VIRTUAL'>('ALL');
  const [chartsData, setChartsData] = useState<any | null>(null);
  const [loadingCharts, setLoadingCharts] = useState(false);

  const filteredSubmissions = React.useMemo(() => {
    if (subFilter === 'OFFICIAL') {
      return submissions.filter(s => !s.isVirtual);
    }
    if (subFilter === 'VIRTUAL') {
      return submissions.filter(s => Boolean(s.isVirtual));
    }
    return submissions;
  }, [submissions, subFilter]);

  const fetchChartsData = async () => {
    if (chartsData) return;
    setLoadingCharts(true);
    try {
      const res = await api.get(`/arena/contests/${contestId}/charts`);
      setChartsData(res.data);
    } catch (err) {
      console.error('Failed to retrieve contest charts:', err);
    } finally {
      setLoadingCharts(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'stats') {
      fetchChartsData();
    }
    if (activeTab === 'submissions' && (!student || submissions.length === 0)) {
      setActiveTab('info');
    }
  }, [activeTab, student, submissions]);

  const scoringMode = currentContest?.scoringMode || 'ICPC';

  const formatTimeRemaining = (totalSec: number) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (num: number) => String(num).padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  };

  const getContestTime = (createdAtStr: string, startTimeStr: string, subObj?: any) => {
    let startMs = new Date(startTimeStr).getTime();

    if (subObj) {
      const isVirtualSub = subObj.isVirtual || subObj.session?.isVirtual;
      if (isVirtualSub) {
        const virtualStart = subObj.session?.startedAt || subObj.session?.joinedAt;
        if (virtualStart) {
          startMs = new Date(virtualStart).getTime();
        }
      }
    }

    const elapsedMs = new Date(createdAtStr).getTime() - startMs;
    if (elapsedMs < 0) return '00:00:00';
    const totalSec = Math.floor(elapsedMs / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (num: number) => String(num).padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  };

  const getScoreboardTime = (solvedAt?: string | null, penaltyMinutes?: number, sessionStart?: string) => {
    if (solvedAt) {
      const startTime = (currentContest?.isVirtual || subFilter === 'VIRTUAL') && sessionStart
        ? sessionStart
        : currentContest?.startTime;
      if (startTime) {
        return getContestTime(solvedAt, startTime);
      }
    }
    if (penaltyMinutes !== undefined && penaltyMinutes !== null && penaltyMinutes > 0) {
      const hrs = Math.floor(penaltyMinutes / 60);
      const mins = penaltyMinutes % 60;
      const pad = (num: number) => String(num).padStart(2, '0');
      return `${pad(hrs)}:${pad(mins)}:00`;
    }
    return '';
  };

  const formatTotalTime = (totalSeconds: number) => {
    if (!totalSeconds) return '00:00:00';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const pad = (num: number) => String(num).padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const getAvatarGradient = (name: string) => {
    const styles = [
      'bg-slate-100 text-slate-700 border border-slate-200',
      'bg-orange-50 text-orange-700 border border-orange-200',
      'bg-blue-50 text-blue-700 border border-blue-200',
      'bg-emerald-50 text-emerald-700 border border-emerald-250',
      'bg-indigo-50 text-indigo-700 border border-indigo-200',
      'bg-purple-50 text-purple-700 border border-purple-200',
      'bg-rose-50 text-rose-700 border border-rose-200',
    ];
    let sum = 0;
    for (let i = 0; i < name.length; i++) {
      sum += name.charCodeAt(i);
    }
    return styles[sum % styles.length];
  };

  const getProblemLabel = (problemId: string) => {
    const sortedProbs = [...problems].sort((a, b) => a.orderIndex - b.orderIndex);
    const index = sortedProbs.findIndex(p => p.id === problemId);
    if (index === -1) return 'Bài';
    return String.fromCharCode(65 + index);
  };

  const getShortSubmissionId = (subId: string) => {
    const sorted = [...submissions].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const idx = sorted.findIndex(s => s.id === subId);
    return idx === -1 ? subId.slice(0, 8) : String(101 + idx);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSubmission(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!contestId) {
      navigate('/');
      return;
    }

    const initResultsPage = async () => {
      try {
        let contestToUse = currentContest;
        if (!contestToUse || contestToUse.id !== contestId || contestToUse.isVirtual) {
          const res = await api.get(`/arena/contests/${contestId}`);
          contestToUse = { ...res.data.contest, isVirtual: false };
          useAuthStore.setState({ currentContest: contestToUse });
        }

        setContest(contestToUse!);

        if (student) {
          connectSocket(contestId, 'STUDENT', student.id);
        }

        const fetchPromises: Promise<any>[] = [
          fetchScoreboard(),
          useContestStore.getState().fetchProblems()
        ];
        if (student) {
          fetchPromises.push(
            fetchSubmissions().catch(err => {
              console.warn('Failed to fetch personal submissions:', err);
              return [];
            })
          );
        }
        await Promise.all(fetchPromises);
      } catch (err) {
        console.error('Failed to retrieve results board:', err);
        navigate('/');
      } finally {
        setLoading(false);
      }
    };

    initResultsPage();

    const handleScoreboardUpdated = () => {
      fetchScoreboard();
    };

    const handleContestEnded = () => {
      setTimeRemaining(0);
      fetchScoreboard();
      fetchSubmissions();
    };

    const handleContestExtended = (data: { newEndTime: string }) => {
      if (data?.newEndTime) {
        const remaining = Math.max(0, Math.floor((new Date(data.newEndTime).getTime() - Date.now()) / 1000));
        setTimeRemaining(remaining);
      }
      fetchScoreboard();
    };

    socketService.on('scoreboard_updated', handleScoreboardUpdated);
    socketService.on('contest_ended', handleContestEnded);
    socketService.on('contest_extended', handleContestExtended);

    const syncOnFocus = () => {
      fetchScoreboard();
      fetchSubmissions();
    };
    window.addEventListener('focus', syncOnFocus);

    return () => {
      socketService.off('scoreboard_updated', handleScoreboardUpdated);
      socketService.off('contest_ended', handleContestEnded);
      socketService.off('contest_extended', handleContestExtended);
      window.removeEventListener('focus', syncOnFocus);
      disconnectSocket();
    };
  }, [student?.id, currentContest?.id, navigate, connectSocket, disconnectSocket, fetchScoreboard, fetchSubmissions, setContest]);

  useEffect(() => {
    if (!currentContest?.endTime) return;
    const calculateTimeRemaining = () => {
      const remaining = Math.max(0, Math.floor((new Date(currentContest.endTime).getTime() - Date.now()) / 1000));
      setTimeRemaining(remaining);
    };

    calculateTimeRemaining();
    const timer = setInterval(calculateTimeRemaining, 1000);

    return () => clearInterval(timer);
  }, [currentContest?.endTime]);

  const handleSignOut = () => {
    logout();
    navigate('/');
  };

  const handleLeaveContest = () => {
    leaveContest();
    navigate('/?tab=contests');
  };

  const getPersonalScoreDetails = () => {
    if (!student || !scoreboard) return { rank: '-', score: 0, penalty: 0 };
    const myRankIndex = scoreboard.findIndex(e => e.studentId === student.id);
    const myEntry = scoreboard[myRankIndex];
    
    return {
      rank: myRankIndex !== -1 ? (myRankIndex + 1).toString() : '-',
      score: scoringMode === 'ICPC' 
        ? myEntry?.solvedCount || 0 
        : myEntry?.totalBestScore || 0,
      penalty: myEntry?.totalPenalty || 0
    };
  };

  const myStats = getPersonalScoreDetails();
  if (!currentContest) return null;

  return (
    <div className="student-theme min-h-screen flex flex-col justify-between text-stone-850 font-sans overflow-y-auto relative">
      <div className="absolute top-0 left-1/4 w-[30rem] h-[30rem] bg-orange-500/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[30rem] h-[30rem] bg-emerald-500/5 rounded-full blur-[120px] pointer-events-none" />

      <header className="w-full px-6 py-4 flex items-center justify-between border-b border-stone-200/60 bg-white/60 backdrop-blur-md z-10 flex-shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600">
            <Trophy className="w-4.5 h-4.5" />
          </div>
          <span className="font-sans font-bold text-sm tracking-wider text-stone-800">
            {timeRemaining > 0 ? 'LIVE LEADERBOARD' : 'KẾT QUẢ CUỘC THI'} <span className="text-orange-500">ARENA</span>
          </span>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-white/80 border border-stone-200 rounded-xl text-xs font-semibold select-none shadow-sm">
            {timeRemaining > 0 ? (
              <>
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-emerald-600 font-sans text-[10px] font-bold tracking-wider">CUỘC THI ĐANG DIỄN RA</span>
                <span className="text-stone-300 font-light">|</span>
                <span className="text-amber-600 font-sans font-bold text-[11px] tracking-wider">Còn lại: {formatTimeRemaining(timeRemaining)}</span>
              </>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-red-500"></span>
                <span className="text-red-655 font-sans text-[10px] font-bold tracking-wider">ĐÃ KẾT THÚC</span>
              </>
            )}
          </div>

          <button
            onClick={handleLeaveContest}
            className="flex items-center gap-1.5 px-3.5 py-2 border border-stone-200 hover:border-orange-500 hover:text-orange-600 rounded-xl text-xs font-bold cursor-pointer transition-all bg-white text-stone-700 hover:bg-stone-50 active:scale-95 shadow-sm uppercase tracking-wider font-semibold"
          >
            Quay lại trang chủ
          </button>

          {student ? (
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-stone-200 hover:border-red-500 hover:text-red-500 rounded-xl text-xs font-bold cursor-pointer transition-all bg-white text-stone-700 hover:bg-stone-50 active:scale-95 shadow-sm uppercase tracking-wider"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất / Thoát
            </button>
          ) : (
            <button
              onClick={() => navigate('/login')}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-orange-500 text-orange-600 hover:bg-orange-50 rounded-xl text-xs font-bold cursor-pointer transition-all bg-white active:scale-95 shadow-sm uppercase tracking-wider"
            >
              Đăng nhập
            </button>
          )}
        </div>
      </header>

      <main className="flex-grow p-6 z-10 max-w-6xl w-full mx-auto space-y-6">
        {student && submissions.length > 0 && myStats.rank === '-' ? (
          <div className="light-glass-card rounded-2xl p-6 border border-orange-200/80 shadow-xl flex flex-col md:flex-row justify-between items-center gap-6 relative overflow-hidden bg-gradient-to-r from-orange-50/70 via-amber-50/50 to-white/70">
            <div className="flex items-center gap-4 text-center md:text-left">
              <div className="w-14 h-14 rounded-2xl border flex items-center justify-center bg-orange-500 text-white border-orange-400 shadow-md">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-stone-900 tracking-tight uppercase flex items-center gap-2">
                  <span>🚀 KẾT QUẢ THAM GIA ẢO (VIRTUAL RUN)</span>
                </h1>
                <div className="text-xs text-stone-600 mt-1 leading-relaxed">
                  <span>
                    Học sinh <strong className="text-stone-900 font-bold">{student.name} (SBD: {student.sbd})</strong> đã hoàn thành lượt làm bài thi ảo cho kỳ thi <strong className="text-stone-900 font-bold">{currentContest.title}</strong>.
                  </span>
                  <br />
                  <span className="text-stone-500 italic text-[11px]">
                    * Kết quả làm bài ảo được lưu trữ riêng biệt để bạn tự đánh giá năng lực và không tính vào Bảng xếp hạng / Thống kê kỳ thi thật.
                  </span>
                </div>
              </div>
            </div>

            <div className="shrink-0 ml-auto">
              <div className="px-6 py-3.5 bg-white/90 rounded-2xl border border-orange-200/90 text-center min-w-[140px] flex flex-col justify-center items-center shadow-sm hover:shadow transition-all">
                <p className="text-[10px] text-stone-500 font-extrabold uppercase tracking-wider">Tổng lượt nộp bài</p>
                <p className="text-2xl font-mono font-black text-orange-600 mt-0.5">{submissions.length} bài</p>
              </div>
            </div>
          </div>
        ) : student && myStats.rank !== '-' ? (
          <div className="light-glass-card rounded-2xl p-6 border border-stone-200/80 shadow-xl flex flex-col md:flex-row justify-between items-center gap-6 relative overflow-hidden bg-white/70">
            <div className="flex items-center gap-4 text-center md:text-left">
              <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${timeRemaining > 0 ? 'bg-emerald-50 border-emerald-250 text-emerald-600' : 'bg-orange-100 border-orange-200 text-orange-600'}`}>
                {timeRemaining > 0 ? (
                  <CheckCircle2 className="w-7 h-7" />
                ) : (
                  <Trophy className="w-7 h-7" />
                )}
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-stone-900 tracking-tight uppercase">
                  {timeRemaining > 0 ? '✓ Nộp bài thành công' : '🏆 Kết quả cuộc thi chung cuộc!'}
                </h1>
                <div className="text-xs text-stone-650 mt-0.5 leading-relaxed">
                  {timeRemaining > 0 ? (
                    <span>
                      Bạn đã nộp bài thành công. Hãy theo dõi bảng xếp hạng trực tiếp cho đến khi thời gian kết thúc.
                    </span>
                  ) : (
                    <span>
                      Cuộc thi đã kết thúc chính thức. Cảm ơn học sinh <strong className="text-stone-850 font-bold">{student.name} (ID: {student.sbd})</strong> đã tham gia tranh tài ở phòng đấu <strong className="text-stone-900 font-bold">{currentContest.title}</strong>.
                    </span>
                  )}
                </div>
              </div>
            </div>
            
            <div className="flex gap-4 shrink-0">
              <div className="px-5 py-3 bg-white/80 rounded-xl border border-stone-200 text-center w-36 flex flex-col justify-center items-center shadow-sm">
                <p className="text-[9px] text-stone-500 font-bold uppercase tracking-wider">
                  {timeRemaining > 0 ? 'Thứ hạng hiện tại' : 'Thứ hạng chung cuộc'}
                </p>
                <p className="text-xl font-mono font-black text-amber-600 mt-1">#{myStats.rank}</p>
                {timeRemaining > 0 && (
                  <p className="text-[9px] text-stone-400 font-bold tracking-wide mt-0.5 uppercase">(Tạm thời)</p>
                )}
              </div>
              <div className="px-5 py-3 bg-white/80 rounded-xl border border-stone-200 text-center w-36 flex flex-col justify-center items-center shadow-sm">
                <p className="text-[9px] text-stone-500 font-bold uppercase tracking-wider">
                  {scoringMode === 'ICPC' ? 'Số câu AC' : (timeRemaining > 0 ? 'Điểm tạm thời' : 'Tổng điểm chung cuộc')}
                </p>
                <p className="text-xl font-mono font-black text-orange-500 mt-1">
                  {myStats.score}
                  {scoringMode === 'ICPC' ? ` / ${scoreboard[0]?.problems.length || ''}` : 'đ'}
                </p>
              </div>
              {scoringMode === 'ICPC' && (
                <div className="px-5 py-3 bg-white/80 rounded-xl border border-stone-200 text-center w-28 flex flex-col justify-center items-center shadow-sm">
                  <p className="text-[9px] text-stone-500 font-bold uppercase tracking-wider">Penalty</p>
                  <p className="text-xl font-mono font-black text-stone-600 mt-1">{myStats.penalty}m</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="light-glass-card rounded-2xl p-6 border border-stone-200/80 shadow-xl flex flex-col md:flex-row justify-between items-center gap-6 relative overflow-hidden bg-white/70">
            <div className="flex items-center gap-4 text-center md:text-left">
              <div className="w-14 h-14 rounded-2xl border flex items-center justify-center bg-orange-100 border-orange-200 text-orange-600">
                <Trophy className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-stone-900 tracking-tight uppercase">
                  🏆 BẢNG XẾP HẠNG CHUNG CUỘC KỲ THI
                </h1>
                <div className="text-xs text-stone-650 mt-0.5 leading-relaxed">
                  <span>
                    Cuộc thi <strong className="text-stone-900 font-bold">{currentContest.title}</strong> đã kết thúc. Bạn đang xem kết quả và bảng xếp hạng công khai.
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex border-b border-stone-200/80 mb-6 gap-2 select-none">
          <button
            onClick={() => setActiveTab('info')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 hover:text-orange-600 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'info'
                ? 'border-orange-500 text-orange-600 font-bold'
                : 'border-transparent text-stone-500 font-medium'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            THÔNG TIN
          </button>
          <button
            onClick={() => setActiveTab('scoreboard')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 hover:text-orange-600 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'scoreboard'
                ? 'border-orange-500 text-orange-600 font-bold'
                : 'border-transparent text-stone-500 font-medium'
            }`}
          >
            <Trophy className="w-4 h-4" />
            BẢNG XẾP HẠNG
          </button>
          <button
            onClick={() => setActiveTab('stats')}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 hover:text-orange-600 cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'stats'
                ? 'border-orange-500 text-orange-600 font-bold'
                : 'border-transparent text-stone-500 font-medium'
            }`}
          >
            <BarChart2 className="w-4 h-4" />
            THỐNG KÊ KỲ THI
          </button>
          {student && submissions.length > 0 && (
            <button
              onClick={() => setActiveTab('submissions')}
              className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 hover:text-orange-600 cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'submissions'
                  ? 'border-orange-500 text-orange-600 font-bold'
                  : 'border-transparent text-stone-500 font-medium'
              }`}
            >
              <Code className="w-4 h-4" />
              LỊCH SỬ NỘP BÀI ({submissions.length})
            </button>
          )}
        </div>

        {activeTab === 'scoreboard' && (
          <div className="w-full light-glass-card rounded-2xl border border-stone-200/80 shadow-xl overflow-hidden flex flex-col bg-white/70">
            <div className="p-4 border-b border-stone-200 bg-stone-50/50 flex justify-between items-center">
              <h3 className="font-sans font-bold text-xs tracking-wider text-stone-850 uppercase flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-500" />
                {timeRemaining > 0 ? 'LIVE RANKING' : 'HONOR BOARD'} ({scoringMode})
              </h3>
              <button 
                onClick={fetchScoreboard}
                className="p-1.5 hover:bg-stone-100 rounded-lg text-stone-500 hover:text-stone-800 transition-colors animate-none"
                title="Làm mới bảng điểm"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              {loading ? (
                <div className="space-y-4 p-4">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="flex items-center gap-4 py-2 border-b border-stone-100 last:border-0 animate-pulse">
                      <div className="w-8 h-8 rounded-lg student-skeleton-line shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-1/3 student-skeleton-line" />
                        <div className="h-3 w-1/4 student-skeleton-line" />
                      </div>
                      <div className="w-12 h-6 student-skeleton-line shrink-0" />
                      <div className="w-12 h-6 student-skeleton-line shrink-0" />
                    </div>
                  ))}
                </div>
              ) : scoreboard.length === 0 ? (
                <div className="text-center py-16 text-xs text-stone-500 font-sans">
                  Không tìm thấy dữ liệu cuộc thi.
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse font-sans">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/30 text-stone-600 font-bold uppercase tracking-wider select-none font-sans">
                      <th className="px-4 py-3 text-center w-12 font-sans">TT</th>
                      <th className="px-4 py-3 font-sans w-full">Thí sinh</th>
                      {scoreboard[0]?.problems.map((_, i) => (
                        <th key={i} className="px-3 py-3 text-center w-20 font-sans">{String.fromCharCode(65 + i)}</th>
                      ))}
                      <th className="px-4 py-3 text-center w-24 font-sans">Tổng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                    {scoreboard.map((entry, idx) => {
                      const isMe = student ? entry.studentId === student.id : false;
                      return (
                        <tr 
                          key={entry.studentId} 
                          className={`transition-colors select-none font-sans ${
                            isMe 
                              ? 'bg-orange-50/40 hover:bg-orange-50/60 font-bold border-l-2 border-orange-500' 
                              : 'hover:bg-stone-50/50'
                          }`}
                        >
                          <td className="px-4 py-3.5 text-center font-sans">
                            {idx === 0 ? (
                              <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center font-black mx-auto shadow-sm text-xs border border-amber-200 select-none">
                                🥇
                              </div>
                            ) : idx === 1 ? (
                              <div className="w-6 h-6 rounded-full bg-stone-150 text-stone-700 flex items-center justify-center font-black mx-auto shadow-sm text-xs border border-stone-250 select-none">
                                🥈
                              </div>
                            ) : idx === 2 ? (
                              <div className="w-6 h-6 rounded-full bg-orange-100 text-amber-800 flex items-center justify-center font-black mx-auto shadow-sm text-xs border border-orange-200 select-none">
                                🥉
                              </div>
                            ) : (
                              <span className="text-stone-500 font-mono font-bold text-xs select-none">
                                #{idx + 1}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-sans">
                            <div className="flex items-center gap-3">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-black shadow-sm uppercase select-none shrink-0 ${getAvatarGradient(entry.name)}`}>
                                {getInitials(entry.name)}
                              </div>
                              <div>
                                <p className="font-bold text-stone-800 font-sans leading-tight flex items-center gap-1.5 select-none">
                                  {entry.name}
                                  {isMe && (
                                    <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-600 text-[8px] font-black uppercase tracking-wider">
                                      Bạn
                                    </span>
                                  )}
                                </p>
                                <p className="text-[10px] text-stone-500 font-mono font-bold select-none">SBD: {entry.sbd}</p>
                              </div>
                            </div>
                          </td>
                          {entry.problems.map((prob, pIdx) => {
                            const isAttempted = prob.attemptCount > 0;
                            const solvedTime = getScoreboardTime(prob.solvedAt, prob.penaltyMinutes, entry.startedAt);
                            
                            if (scoringMode === 'ICPC') {
                              const isAC = prob.isSolved;
                              return (
                                <td key={pIdx} className="px-3 py-3 text-center font-sans">
                                  {isAC ? (
                                    <div className="w-16 h-11 rounded-lg bg-emerald-50 border border-emerald-250 text-emerald-700 flex flex-col items-center justify-center font-sans shadow-sm select-none mx-auto">
                                      <span className="font-extrabold text-[11px] leading-tight">
                                        {prob.attemptCount === 1 ? '+' : `+${prob.attemptCount - 1}`}
                                      </span>
                                      {solvedTime && (
                                        <span className="text-[8.5px] text-emerald-600 font-mono font-bold leading-tight mt-0.5">
                                          {solvedTime}
                                        </span>
                                      )}
                                    </div>
                                  ) : isAttempted ? (
                                    <div className="w-16 h-11 rounded-lg bg-red-50 border border-red-200 text-red-750 flex flex-col items-center justify-center font-sans shadow-sm select-none mx-auto">
                                      <span className="font-extrabold text-[11px] leading-tight">
                                        -{prob.attemptCount}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-stone-300 font-sans font-bold text-sm select-none">.</span>
                                  )}
                                </td>
                              );
                            } else {
                              const score = prob.bestScore || 0;
                              const isFullScore = score === 100;
                              const isPartialScore = score > 0 && score < 100;
                              return (
                                <td key={pIdx} className="px-3 py-3 text-center font-sans">
                                  {isFullScore ? (
                                    <div className="w-16 h-11 rounded-lg bg-emerald-50 border border-emerald-250 text-emerald-700 flex flex-col items-center justify-center font-sans shadow-sm select-none mx-auto">
                                      <span className="font-extrabold text-[11px] leading-tight">100</span>
                                      {solvedTime && (
                                        <span className="text-[8.5px] text-emerald-600 font-mono font-bold leading-tight mt-0.5">
                                          {solvedTime}
                                        </span>
                                      )}
                                    </div>
                                  ) : isPartialScore ? (
                                    <div className="w-16 h-11 rounded-lg bg-amber-50 border border-amber-250 text-amber-700 flex flex-col items-center justify-center font-sans shadow-sm select-none mx-auto">
                                      <span className="font-extrabold text-[11px] leading-tight">{score}</span>
                                      {solvedTime && (
                                        <span className="text-[8.5px] text-amber-600 font-mono font-bold leading-tight mt-0.5">
                                          {solvedTime}
                                        </span>
                                      )}
                                    </div>
                                  ) : isAttempted ? (
                                    <div className="w-16 h-11 rounded-lg bg-red-50 border border-red-200 text-red-750 flex flex-col items-center justify-center font-sans shadow-sm select-none mx-auto">
                                      <span className="font-extrabold text-[11px] leading-tight">0</span>
                                    </div>
                                  ) : (
                                    <span className="text-stone-300 font-sans font-bold text-sm select-none">.</span>
                                  )}
                                </td>
                              );
                            }
                          })}
                          <td className="px-4 py-3.5 text-center font-sans">
                            <div className="w-20 h-11 rounded-lg bg-orange-50 border border-orange-200 text-orange-700 flex flex-col items-center justify-center font-sans shadow-sm select-none mx-auto">
                              <span className="font-extrabold text-[11px] leading-tight">
                                {scoringMode === 'ICPC' ? `${entry.solvedCount ?? 0} AC` : `${entry.totalBestScore ?? 0}đ`}
                              </span>
                              {scoringMode === 'ICPC' ? (
                                (entry.solvedCount ?? 0) > 0 && (
                                  <span className="text-[8.5px] text-orange-600 font-mono font-bold leading-tight mt-0.5">
                                    {entry.totalPenalty}m
                                  </span>
                                )
                              ) : (
                                (entry.totalBestScore ?? 0) > 0 && entry.totalPenalty !== undefined && (
                                  <span className="text-[8.5px] text-orange-600 font-mono font-bold leading-tight mt-0.5">
                                    {formatTotalTime(entry.totalPenalty)}
                                  </span>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === 'submissions' && (
          <div className="w-full light-glass-card rounded-2xl border border-stone-200/80 shadow-xl overflow-hidden flex flex-col bg-white/70">
            <div className="p-4 border-b border-stone-200 bg-stone-50/50 flex flex-wrap justify-between items-center gap-3 select-none">
              <h3 className="font-sans font-bold text-xs tracking-wider text-stone-850 uppercase flex items-center gap-1.5">
                <Code className="w-4 h-4 text-orange-500" />
                Lịch sử nộp bài của tôi
              </h3>

              <div className="flex items-center gap-1.5 bg-stone-200/60 p-1 rounded-xl text-xs font-bold font-sans">
                <button
                  type="button"
                  onClick={() => setSubFilter('ALL')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    subFilter === 'ALL'
                      ? 'bg-white text-stone-900 shadow-xs font-extrabold'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Tất cả ({submissions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubFilter('OFFICIAL')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                    subFilter === 'OFFICIAL'
                      ? 'bg-blue-600 text-white shadow-xs font-extrabold'
                      : 'text-stone-600 hover:text-blue-600'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-blue-400" />
                  Thi thật ({submissions.filter(s => !s.isVirtual).length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubFilter('VIRTUAL')}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                    subFilter === 'VIRTUAL'
                      ? 'bg-orange-500 text-white shadow-xs font-extrabold'
                      : 'text-stone-600 hover:text-orange-600'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-orange-400" />
                  Tham gia ảo ({submissions.filter(s => Boolean(s.isVirtual)).length})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              {loading ? (
                <div className="space-y-4 p-4 animate-pulse">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-10 w-full student-skeleton-line rounded-lg" />
                  ))}
                </div>
              ) : filteredSubmissions.length === 0 ? (
                <div className="text-center py-16 text-xs text-stone-500 font-sans">
                  Không có lượt nộp bài nào phù hợp với bộ lọc đã chọn
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse font-sans">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/30 text-stone-600 font-bold uppercase tracking-wider select-none font-sans">
                      <th className="px-4 py-3 w-16 font-sans">Mã</th>
                      <th className="px-4 py-3 font-sans">Bài tập</th>
                      <th className="px-4 py-3 font-sans">Thời điểm</th>
                      <th className="px-4 py-3 text-center font-sans">Trạng thái</th>
                      <th className="px-4 py-3 text-center font-sans">Thời gian</th>
                      <th className="px-4 py-3 text-center font-sans">Ngôn ngữ</th>
                      <th className="px-4 py-3 text-center w-28 font-sans">Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                    {filteredSubmissions.map((sub) => {
                      const isAC = sub.result?.verdict === 'AC' || sub.result?.verdict === 'ACCEPTED';
                      const rawVerdict = sub.result?.verdict || '';
                      const vLabel = rawVerdict === 'ACCEPTED' ? 'AC' : (rawVerdict === 'WRONG_ANSWER' ? 'WA' : rawVerdict);
                      
                      let verdictBadgeClass = 'text-stone-600 border-stone-200 bg-stone-50';
                      if (isAC) {
                        verdictBadgeClass = 'text-emerald-700 border-emerald-250 bg-emerald-50';
                      } else if (vLabel === 'PENDING' || vLabel === 'JUDGING') {
                        verdictBadgeClass = 'text-amber-700 border-amber-250 bg-amber-50 animate-pulse';
                      } else {
                        verdictBadgeClass = 'text-red-700 border-red-250 bg-red-50';
                      }

                      const probTitle = problems.find(p => p.id === sub.problemId)?.title || 'Chưa rõ';
                      const probLabel = getProblemLabel(sub.problemId);
                      const shortId = getShortSubmissionId(sub.id);
                      const isVirtualSub = Boolean(sub.isVirtual);
                      
                      return (
                        <tr key={sub.id} className="hover:bg-stone-50/50 transition-colors font-sans select-none">
                          <td className="px-4 py-3.5 font-mono font-bold text-stone-500">
                            #{shortId}
                          </td>
                          <td className="px-4 py-3.5 font-sans">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 font-extrabold text-[10px] mr-2">
                              {probLabel}
                            </span>
                            <span className="font-semibold text-stone-800">{probTitle}</span>
                          </td>
                          <td className="px-4 py-3.5 font-sans">
                            <span className="text-[10px] text-stone-600 font-mono font-bold flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-stone-400" />
                              {getContestTime(sub.createdAt, currentContest.startTime, sub)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-center font-sans">
                            <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${verdictBadgeClass}`}>
                              {vLabel || 'PENDING'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-center font-mono text-stone-800 font-bold">
                            {sub.result ? sub.result.runtimeMs ? `${(sub.result.runtimeMs / 1000).toFixed(3)}s` : '-' : '-'}
                          </td>
                          <td className="px-4 py-3.5 text-center font-mono font-extrabold text-stone-600 uppercase">
                            {sub.language}
                          </td>
                          <td className="px-4 py-3.5 text-center font-sans">
                            <button
                              onClick={() => setSelectedSubmission(sub)}
                              className="mx-auto py-1 px-3 bg-white hover:bg-stone-50 text-[10px] font-bold text-orange-600 hover:text-orange-700 rounded-lg border border-stone-200 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              XEM CODE
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="w-full">
            {loadingCharts ? (
              <div className="flex flex-col justify-center items-center py-24 gap-3 bg-white/40 backdrop-blur-md border border-stone-200/80 rounded-2xl shadow-xl">
                <div className="w-8 h-8 border-4 border-stone-200 border-t-orange-500 rounded-full animate-spin" />
                <span className="text-xs text-stone-500 font-bold uppercase tracking-wider">Đang tải biểu đồ thống kê...</span>
              </div>
            ) : chartsData ? (
              <ContestStatsCharts data={chartsData} />
            ) : (
              <div className="text-center py-20 bg-white/40 backdrop-blur-md border border-stone-200/80 rounded-2xl shadow-xl text-stone-400 text-xs font-bold uppercase tracking-wider">
                Lỗi tải dữ liệu thống kê kỳ thi.
              </div>
            )}
          </div>
        )}

        {activeTab === 'info' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
            <div className="md:col-span-1 space-y-4">
              <div className="light-glass-card rounded-2xl border border-stone-200/80 p-5 bg-white/70 shadow-xl space-y-4">
                <div className="border-b border-stone-200/60 pb-3">
                  <h3 className="font-sans font-bold text-xs tracking-wider text-stone-850 uppercase">
                    Thông tin kỳ thi
                  </h3>
                </div>

                <div className="space-y-3.5 text-xs">
                  <div>
                    <label className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Tên kỳ thi</label>
                    <p className="font-bold text-stone-800 mt-0.5">{currentContest.title}</p>
                  </div>

                  <div>
                    <label className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Mô tả / Thể lệ</label>
                    <p className="text-stone-600 mt-1 leading-relaxed whitespace-pre-wrap">
                      {currentContest.description || 'Không có mô tả chi tiết cho kỳ thi này.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2 border-t border-stone-100">
                    <div>
                      <label className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Bắt đầu</label>
                      <p className="font-mono font-bold text-stone-700 mt-0.5">
                        {new Date(currentContest.startTime).toLocaleString('vi-VN')}
                      </p>
                    </div>
                    <div>
                      <label className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Kết thúc</label>
                      <p className="font-mono font-bold text-stone-700 mt-0.5">
                        {new Date(currentContest.endTime).toLocaleString('vi-VN')}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2 border-t border-stone-100">
                    <div>
                      <label className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Thời lượng</label>
                      <p className="font-bold text-stone-700 mt-0.5">
                        {Math.round((new Date(currentContest.endTime).getTime() - new Date(currentContest.startTime).getTime()) / 60000)} phút
                      </p>
                    </div>
                    <div>
                      <label className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Chế độ chấm</label>
                      <span className="inline-block px-2 py-0.5 bg-orange-50 border border-orange-200 text-orange-600 rounded-lg font-black text-[10px] uppercase mt-1">
                        {scoringMode}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="md:col-span-2 space-y-4">
              <div className="light-glass-card rounded-2xl border border-stone-200/80 bg-white/70 shadow-xl overflow-hidden flex flex-col">
                <div className="p-4 border-b border-stone-200 bg-stone-50/50">
                  <h3 className="font-sans font-bold text-xs tracking-wider text-stone-850 uppercase">
                    Danh sách các bài
                  </h3>
                </div>

                <div className="overflow-x-auto">
                  {problems.length === 0 ? (
                    <div className="text-center py-16 text-xs text-stone-500 font-sans">
                      Không có bài tập nào trong kỳ thi này.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs border-collapse font-sans">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50/30 text-stone-600 font-bold uppercase tracking-wider select-none font-sans">
                          <th className="px-4 py-3 text-center w-16 font-sans">Mã</th>
                          <th className="px-4 py-3 font-sans">Tên bài tập</th>
                          <th className="px-4 py-3 text-center w-40 font-sans">Giới hạn</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                        {[...problems]
                          .sort((a, b) => a.orderIndex - b.orderIndex)
                          .map((prob, idx) => {
                            const probLabel = String.fromCharCode(65 + idx);
                            return (
                              <tr key={prob.id} className="hover:bg-stone-50/50 transition-colors font-sans select-none">
                                <td className="px-4 py-3.5 text-center font-bold text-stone-500">
                                  {probLabel}
                                </td>
                                <td className="px-4 py-3.5 font-bold text-stone-800">
                                  {prob.title}
                                </td>
                                <td className="px-4 py-3.5 text-center font-semibold text-stone-500">
                                  {prob.timeLimitMs}ms / {prob.memoryLimitMb}MB
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {selectedSubmission && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 select-none">
          <div className="w-full max-w-3xl bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col max-h-[85vh] shadow-2xl animate-in fade-in zoom-in-95">
            <div className="p-4 border-b border-stone-200 bg-stone-50/50 flex items-center justify-between text-xs select-none">
              <div className="flex flex-wrap items-center gap-4 text-stone-600">
                <div>
                  <span className="text-stone-500 font-semibold">Mã bài nộp: </span>
                  <span className="font-mono font-bold text-stone-800">{selectedSubmission.id}</span>
                </div>
                <div className="hidden sm:block text-stone-300">|</div>
                <div>
                  <span className="text-stone-500 font-semibold">Thời gian: </span>
                  <span className="font-semibold text-stone-800">{new Date(selectedSubmission.createdAt).toLocaleString('vi-VN')}</span>
                </div>
                <div className="hidden sm:block text-stone-300">|</div>
                <div>
                  <span className="text-stone-500 font-semibold">Ngôn ngữ: </span>
                  <span className="font-mono font-bold text-orange-600 uppercase">{selectedSubmission.language}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedSubmission(null)}
                className="text-stone-550 hover:text-stone-800 text-xs font-extrabold cursor-pointer transition-colors p-1 ml-4 shrink-0 flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-left">
              {selectedSubmission.result && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-sm">
                    <p className="text-[10px] text-stone-550 uppercase font-bold">Phán quyết (Verdict)</p>
                    <p className="font-extrabold text-stone-850 mt-1 uppercase text-sm">{selectedSubmission.result.verdict}</p>
                  </div>
                  <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-sm">
                    <p className="text-[10px] text-stone-550 uppercase font-bold">Điểm số</p>
                    <p className="font-extrabold text-stone-850 mt-1 text-sm">{selectedSubmission.result.score} điểm</p>
                  </div>
                  <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-sm">
                    <p className="text-[10px] text-stone-550 uppercase font-bold">Thời gian chạy</p>
                    <p className="font-extrabold text-stone-850 mt-1 text-sm">{selectedSubmission.result.runtimeMs} ms</p>
                  </div>
                  <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-sm">
                    <p className="text-[10px] text-stone-550 uppercase font-bold">Số testcase đạt</p>
                    <p className="font-extrabold text-stone-850 mt-1 text-sm">{selectedSubmission.result.passedCases} / {selectedSubmission.result.totalCases}</p>
                  </div>
                </div>
              )}

              {selectedSubmission.result && (
                <div className="space-y-1.5">
                  <StructuredFeedbackView submission={selectedSubmission} />
                </div>
              )}

              <div className="space-y-1">
                <p className="text-[10px] text-stone-500 uppercase font-bold">Mã nguồn đã nộp:</p>
                <pre className="p-4 bg-stone-50 border border-stone-200 rounded-xl text-stone-855 overflow-x-auto whitespace-pre font-mono font-medium text-[11px] leading-relaxed max-h-80 select-text">
                  {selectedSubmission.code}
                </pre>
              </div>
            </div>

            <div className="p-4 border-t border-stone-200 bg-stone-50/50 flex justify-end">
              <button
                onClick={() => setSelectedSubmission(null)}
                className="px-4 py-2 bg-stone-150 hover:bg-stone-200 active:scale-95 text-xs font-bold text-stone-700 hover:text-stone-850 rounded-xl transition-all cursor-pointer shadow-sm"
              >
                Đóng lại
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="w-full py-4 text-center border-t border-stone-200 text-xs text-stone-500 flex-shrink-0 bg-white/20">
        <p>Hệ thống thi lập trình chống gian lận Arena • Kết quả Xếp hạng Danh dự</p>
      </footer>
    </div>
  );
};
export default ContestResultsPage;
