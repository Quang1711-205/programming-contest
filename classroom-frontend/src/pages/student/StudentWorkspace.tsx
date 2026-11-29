import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useContestStore } from '../../stores/contestStore';
import { useSocketStore } from '../../stores/socketStore';
import { useCountdown } from '../../hooks/useCountdown';
import { useAntiCheat } from '../../hooks/useAntiCheat';

import { ProblemSelector } from '../../components/student/ProblemSelector';
import { ProblemDescription } from '../../components/student/ProblemDescription';
import { MonacoWrapper } from '../../components/shared/MonacoWrapper';
import { ConsoleTabs } from '../../components/student/ConsoleTabs';
import '../../styles/student-theme.css';

import { 
  Code, Clock, Wifi, WifiOff, LogOut, 
  AlertOctagon, Maximize2, Loader2,
  Sun, Moon, PanelLeftOpen, Trophy,
  Columns, ChevronUp, ChevronDown
} from 'lucide-react';
import api from '../../services/api';

export const StudentWorkspace: React.FC = () => {
  const navigate = useNavigate();
  
  const { student, currentContest } = useAuthStore();
  const {
    problems,
    activeProblem,
    drafts,
    isLocked,
    scoreboard,
    setContest,
    fetchProblems,
    selectProblem,
    updateDraft,
    initializeDrafts,
    fetchScoreboard,
    lockWorkspace,
  } = useContestStore();
  const { isConnected, connectSocket, disconnectSocket } = useSocketStore();

  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [sessionId, setSessionId] = useState<string>('');
  const [showQuitConfirmModal, setShowQuitConfirmModal] = useState(false);
  const [isQuitProcessing, setIsQuitProcessing] = useState(false);
  const [editorTheme, setEditorTheme] = useState<'vs' | 'vs-dark'>('vs');
  const [isProblemSelectorOpen, setIsProblemSelectorOpen] = useState(true);
  const [workspaceLayout, setWorkspaceLayout] = useState<'split' | 'expand-editor' | 'expand-console'>('split');

  const isContestRunning = (currentContest?.status === 'ACTIVE' || !!currentContest?.isVirtual) && !isLocked;
  const { formattedTime } = useCountdown(isContestRunning);

  useEffect(() => {
    if (!student || !currentContest) {
      navigate('/');
      return;
    }

    const initWorkspace = async () => {
      try {
        setContest(currentContest);

        await api.get(`/arena/contests/${currentContest.id}/problems`);
        
        const sessionMetaRes = currentContest.isVirtual
          ? await api.post('/arena/virtual/start', { contestId: currentContest.id, isNew: false })
          : await api.post('/arena/start');
        
        if (sessionMetaRes.data.contest) {
          setContest(sessionMetaRes.data.contest);
          useAuthStore.setState({ currentContest: sessionMetaRes.data.contest });
        }
        setSessionId(sessionMetaRes.data.sessionId || 'session-id');

        await fetchProblems();
        await fetchScoreboard();
        initializeDrafts();
      } catch (err) {
        console.error('Failed to initialize workspace data:', err);
        navigate('/');
      }
    };

    initWorkspace();

    connectSocket(currentContest.id, 'STUDENT', student.id);

    return () => {
      disconnectSocket();
    };
  }, [student?.id, currentContest?.id, navigate, connectSocket, disconnectSocket]);

  useEffect(() => {
    const handleShortcuts = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowQuitConfirmModal(false);
      }
      
      if (isLocked) return;
      
      const isSubmitCombo = e.ctrlKey && e.key === 'Enter';
      const isRunCombo = e.ctrlKey && e.shiftKey && e.key === 'Enter';

      if (isRunCombo) {
        e.preventDefault();
        const btn = document.querySelector('[data-action="run-test"]') as HTMLButtonElement;
        btn?.click();
      } else if (isSubmitCombo) {
        e.preventDefault();
        const btn = document.querySelector('[data-action="submit-code"]') as HTMLButtonElement;
        btn?.click();
      }
    };

    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, [isLocked]);

  useEffect(() => {
    if (isLocked && sessionId && !isQuitProcessing) {
      console.log('Contest timer expired. Auto-submitting and completing contest session...');
      handleQuitContest();
    }
  }, [isLocked, sessionId]);

  useAntiCheat({
    contestId: currentContest?.id || '',
    studentId: student?.id || '',
    sessionId: sessionId || 'session-placeholder',
    isWorkspaceActive: isContestRunning && !!sessionId,
    onWarning: (msg) => {
      setWarningMessage(msg);
      setTimeout(() => setWarningMessage(null), 6000);
    },
    onScreenFullChange: (isFull) => {
      setIsFullScreen(isFull);
    },
  });

  const requestFullscreen = () => {
    const docElm = document.documentElement;
    if (docElm.requestFullscreen) {
      docElm.requestFullscreen().then(() => setIsFullScreen(true));
    }
  };

  const handleQuitContest = async () => {
    setIsQuitProcessing(true);
    lockWorkspace();

    try {
      await api.post('/arena/quit');
      setShowQuitConfirmModal(false);
      navigate(`/results/${currentContest?.id}`);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi nộp bài thi rời phòng.');
    } finally {
      setIsQuitProcessing(false);
    }
  };

  const isProblemSolved = () => {
    if (!activeProblem || !student || !scoreboard) return false;
    const record = scoreboard.find(e => e.studentId === student.id);
    if (!record) return false;
    const probRecord = record.problems.find(p => p.id === activeProblem.id);
    return !!(probRecord?.isSolved || probRecord?.bestScore === 100);
  };

  const isAllProblemsSolved = () => {
    if (!problems.length || !student || !scoreboard) return false;
    const record = scoreboard.find(e => e.studentId === student.id);
    if (!record) return false;
    return problems.every(prob => {
      const probRecord = record.problems.find(p => p.id === prob.id);
      return !!(probRecord?.isSolved || probRecord?.bestScore === 100);
    });
  };

  if (!student || !currentContest || !activeProblem) {
    return (
      <div className="student-theme min-h-screen flex flex-col items-center justify-center text-stone-550 font-sans">
        <div className="p-8 bg-white/85 border border-stone-200/80 rounded-2xl shadow-xl flex flex-col items-center text-center max-w-sm space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
          <div className="space-y-1.5">
            <h3 className="font-bold text-stone-900 text-sm uppercase">Đang tải đấu trường</h3>
            <p className="text-xs text-stone-500 leading-relaxed">Hệ thống đang đồng bộ và chuẩn bị đề thi, vui lòng đợi trong giây lát...</p>
          </div>
        </div>
      </div>
    );
  }

  const currentDraft = drafts[activeProblem.id] || { code: '', language: 'cpp' };
  const readOnlyMode = isLocked || isProblemSolved() || (!isFullScreen && isContestRunning);

  return (
    <div className="student-theme h-screen flex flex-col text-stone-850 font-sans">
      {isLocked && (
        <div className="bg-red-50 border-b border-red-150 px-6 py-2 flex items-center justify-between text-xs text-red-800 select-none z-30 shadow-md">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4.5 h-4.5 animate-pulse text-red-500" />
            <span><strong>CUỘC THI ĐÃ KẾT THÚC!</strong> Trình soạn thảo đã bị khóa cứng. Hãy xem kết quả thi đấu.</span>
          </div>
          <button
            onClick={() => navigate(`/results/${currentContest.id}`)}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer transition-all active:scale-95 text-[10px] uppercase tracking-wider"
          >
            Xem kết quả thi đấu
          </button>
        </div>
      )}
      <header className="h-14 border-b border-stone-200/60 bg-white/60 backdrop-blur-md flex items-center justify-between px-4 select-none z-20 flex-shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600">
            <Code className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm tracking-wider text-stone-900">
            ARENA<span className="text-orange-500 font-light">WORKSPACE</span>
          </span>
          
          {!isProblemSelectorOpen && (
            <button
              onClick={() => setIsProblemSelectorOpen(true)}
              className="p-1.5 hover:bg-stone-100 hover:text-orange-500 border border-stone-200 rounded-lg text-stone-600 transition-all active:scale-95 flex items-center justify-center"
              title="Hiện danh sách đề thi"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          <span className="text-xs px-2.5 py-0.5 bg-stone-100 border border-stone-200 text-stone-600 rounded-full font-mono font-semibold uppercase">
            ID: {student.sbd} • {student.name}
          </span>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-1.5 text-xs font-semibold font-mono">
            {isConnected ? (
              <span className="text-emerald-600 flex items-center gap-1">
                <Wifi className="w-4 h-4" />
                ONLINE
              </span>
            ) : (
              <span className="text-red-500 flex items-center gap-1 animate-pulse">
                <WifiOff className="w-4 h-4" />
                DISCONNECTED
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 px-3 py-1 bg-stone-100 border border-stone-200 rounded-xl">
            <Clock className="w-4 h-4 text-amber-600" />
            <span className={`font-mono text-sm font-bold ${isLocked ? 'text-red-650' : 'text-amber-600 animate-pulse'}`}>
              {formattedTime}
            </span>
          </div>

          {!isFullScreen && isContestRunning && (
            <button
              onClick={requestFullscreen}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-250 text-amber-750 hover:bg-amber-100 rounded-lg text-xs font-bold cursor-pointer transition-all active:scale-95 animate-pulse"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              BẮT BUỘC FULLSCREEN
            </button>
          )}

          {isAllProblemsSolved() ? (
            <button
              type="button"
              onClick={() => navigate(`/results/${currentContest.id}`)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-95 text-white font-bold rounded-lg text-xs cursor-pointer transition-all shadow-md shadow-emerald-500/20 active:scale-95 border-none"
            >
              <Trophy className="w-3.5 h-3.5" />
              XEM KẾT QUẢ
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowQuitConfirmModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 hover:border-red-500 hover:text-red-500 rounded-lg text-xs font-semibold cursor-pointer transition-all bg-white text-stone-700 shadow-sm hover:bg-stone-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              NỘP BÀI & THOÁT
            </button>
          )}
        </div>
      </header>

      {warningMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg px-4 animate-bounce">
          <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl flex items-start gap-3 shadow-2xl">
            <AlertOctagon className="w-5 h-5 flex-shrink-0 mt-0.5 animate-spin text-red-600" />
            <div>
              <p className="font-bold text-xs">CẢNH BÁO HỆ THỐNG GIÁM SÁT GIAN LẬN</p>
              <p className="text-xs text-red-950 mt-1 leading-relaxed">{warningMessage}</p>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 min-h-0 p-4 grid md:grid-cols-12 gap-4">
        {isProblemSelectorOpen && (
          <section className="md:col-span-3 h-full min-h-0">
            <ProblemSelector
              problems={problems}
              activeProblem={activeProblem}
              onSelect={selectProblem}
              onCloseSelector={() => setIsProblemSelectorOpen(false)}
            />
          </section>
        )}

        <section className="md:col-span-4 h-full min-h-0">
          <ProblemDescription problem={activeProblem} />
        </section>

        <section className={`h-full min-h-0 flex flex-col gap-4 ${
          isProblemSelectorOpen ? 'md:col-span-5' : 'md:col-span-8'
        }`}>
          <div className={`${
            workspaceLayout === 'expand-console' ? 'h-10 flex-shrink-0' : 'flex-1 min-h-0'
          } light-glass-card rounded-xl overflow-hidden flex flex-col border border-stone-200/80 shadow-lg bg-white/70 relative`}>
            {!isFullScreen && isContestRunning && (
              <div className="bg-amber-500/10 border-b border-amber-500/20 px-3.5 py-2 flex items-center justify-between text-xs text-amber-900 font-bold select-none z-10 flex-shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertOctagon className="w-4 h-4 text-amber-600 shrink-0 animate-pulse" />
                  <span className="truncate">⚠️ Màn hình chưa đạt 100% (Toàn màn hình)! Trình soạn thảo bị khóa chế độ Chỉ đọc (Read-Only).</span>
                </div>
                <button
                  type="button"
                  onClick={requestFullscreen}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-black cursor-pointer transition-all active:scale-95 shadow-xs whitespace-nowrap border-none font-sans"
                >
                  BẮT BUỘC FULLSCREEN
                </button>
              </div>
            )}
            <div className="h-10 border-b border-stone-200 bg-stone-50/50 flex items-center justify-between px-3 text-xs select-none text-stone-600 flex-shrink-0">
              <span className="font-semibold">Trình soạn thảo mã nguồn</span>
              
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 bg-stone-100 border border-stone-200 rounded-lg p-0.5 select-none">
                  <button
                    onClick={() => setWorkspaceLayout('split')}
                    className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                      workspaceLayout === 'split' 
                        ? 'bg-white text-orange-600 shadow-sm' 
                        : 'text-stone-400 hover:text-stone-750 bg-transparent'
                    }`}
                    title="Giao diện mặc định (Chia đôi)"
                  >
                    <Columns className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setWorkspaceLayout('expand-editor')}
                    className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                      workspaceLayout === 'expand-editor' 
                        ? 'bg-white text-orange-600 shadow-sm' 
                        : 'text-stone-400 hover:text-stone-750 bg-transparent'
                    }`}
                    title="Phóng to Editor"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setWorkspaceLayout('expand-console')}
                    className={`p-1 rounded-md transition-all border-none cursor-pointer flex items-center justify-center ${
                      workspaceLayout === 'expand-console' 
                        ? 'bg-white text-orange-600 shadow-sm' 
                        : 'text-stone-400 hover:text-stone-750 bg-transparent'
                    }`}
                    title="Phóng to Console"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  onClick={() => setEditorTheme(editorTheme === 'vs' ? 'vs-dark' : 'vs')}
                  className="p-1 hover:bg-stone-200/50 rounded-md text-stone-600 transition-all active:scale-95 flex items-center justify-center border-none cursor-pointer"
                  title={editorTheme === 'vs' ? 'Chuyển sang giao diện tối (Dark Mode)' : 'Chuyển sang giao diện sáng (Light Mode)'}
                >
                  {editorTheme === 'vs' ? (
                    <Moon className="w-4 h-4 text-stone-600" />
                  ) : (
                    <Sun className="w-4 h-4 text-amber-500" />
                  )}
                </button>

                <select
                  disabled={readOnlyMode}
                  value={currentDraft.language}
                  onChange={(e) => updateDraft(activeProblem.id, currentDraft.code, e.target.value)}
                  className="student-select px-2.5 py-1 rounded-md outline-none font-mono text-[11px] cursor-pointer"
                >
                  <option value="cpp">C++ (G++ 17)</option>
                  <option value="python">Python (3.10)</option>
                  <option value="javascript">JavaScript (NodeJS 18)</option>
                  <option value="java">Java (OpenJDK 17)</option>
                  <option value="c">C (GCC 9)</option>
                </select>
              </div>
            </div>

            <div className={`flex-1 min-h-0 ${workspaceLayout === 'expand-console' ? 'hidden' : ''}`}>
              <MonacoWrapper
                value={currentDraft.code}
                onChange={(val) => updateDraft(activeProblem.id, val || '', currentDraft.language)}
                language={currentDraft.language}
                readOnly={readOnlyMode}
                theme={editorTheme}
                showLockBanner={isProblemSolved()}
                disableCopyPaste={true}
              />
            </div>
          </div>

          <div className={`${
            workspaceLayout === 'expand-editor' 
              ? 'h-11 flex-shrink-0 overflow-hidden' 
              : workspaceLayout === 'expand-console' 
                ? 'flex-grow flex-1 min-h-0' 
                : 'h-[230px] flex-shrink-0'
          }`}>
            <ConsoleTabs
              problemId={activeProblem.id}
              code={currentDraft.code}
              language={currentDraft.language}
              readOnly={readOnlyMode}
              workspaceLayout={workspaceLayout}
            />
          </div>
        </section>
      </main>

      <button 
        data-action="run-test" 
        onClick={() => {
        }}
        className="hidden"
      />

      {showQuitConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-500 mx-auto animate-bounce">
              <AlertOctagon className="w-6 h-6" />
            </div>
            
            <div className="space-y-2">
              <h3 className="font-extrabold text-sm text-stone-900 uppercase tracking-wider">Xác nhận nộp bài & rời phòng thi</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Hành động này <strong className="text-red-650">không thể hoàn tác</strong>. Toàn bộ mã nguồn bạn đã nộp sẽ được dùng để tính điểm chính thức và tài khoản của bạn sẽ bị khóa khỏi phòng thi này.
              </p>
            </div>

            <div className="flex gap-3 text-xs font-bold pt-2">
              <button
                disabled={isQuitProcessing}
                onClick={() => setShowQuitConfirmModal(false)}
                className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 rounded-xl transition-all cursor-pointer disabled:opacity-40"
              >
                HỦY BỎ
              </button>
              <button
                disabled={isQuitProcessing}
                onClick={handleQuitContest}
                className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 shadow-md shadow-red-500/10"
              >
                {isQuitProcessing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'XÁC NHẬN NỘP'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default StudentWorkspace;
