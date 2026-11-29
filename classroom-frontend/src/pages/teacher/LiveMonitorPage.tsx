import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, User, ShieldAlert, CheckCircle2, 
  Loader2, RefreshCcw, 
  Activity, FileText, Wifi, WifiOff,
  AlertOctagon, Code, XCircle
} from 'lucide-react';
import api from '../../services/api';
import { socketService } from '../../services/socket';
import '../../styles/teacher-theme.css';
import { StructuredFeedbackView } from '../../components/student/StructuredFeedbackView';

interface ContestMeta {
  id: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
  scoringMode: 'ICPC' | 'IOI';
  isOlympic?: boolean;
}

interface StudentSessionState {
  studentId: string;
  sessionId?: string | null;
  sbd: string;
  name: string;
  class: string;
  school: string;
  email?: string;
  phone?: string;
  avatar?: { id: string; url: string } | null;
  cccd?: { id: string; url: string } | null;
  status: 'ONLINE' | 'INACTIVE' | 'DISCONNECTED';
  sessionStatus: 'JOINED' | 'STARTED' | 'COMPLETED' | 'EXPIRED';
  solvedCount: number;
  attemptedCount: number;
  totalProblems: number;
  warningCount: number;
  ipAddress?: string;
  userAgent?: string;
  inactiveSince?: number | null;
}

interface TickerEvent {
  id: string;
  timestamp: string;
  sbd: string;
  name: string;
  action: 'START' | 'SUBMIT' | 'AC' | 'TAB_BLUR' | 'TAB_FOCUS' | 'DISCONNECTED' | 'COPY' | 'PASTE' | 'RIGHT_CLICK' | 'DEVTOOLS' | 'RESIZE' | 'FULLSCREEN_EXIT';
  payload?: string;
}

interface JoinCodeMeta {
  id: string;
  code: string;
  status: 'UNUSED' | 'USED' | 'EXPIRED';
  student?: {
    sbd: string;
    name: string;
  };
}

interface SubmissionMeta {
  id: string;
  studentId: string;
  problemId: string;
  code: string;
  language: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  createdAt: string;
  problem?: { title: string };
  result?: {
    success: boolean;
    verdict: string;
    score: number;
    passedCases: number;
    totalCases: number;
    runtimeMs: number;
    detailedLogs?: string;
  } | null;
}

export const LiveMonitorPage: React.FC = () => {
  const { contestId } = useParams<{ contestId: string }>();
  const navigate = useNavigate();

  const [contest, setContest] = useState<ContestMeta | null>(null);
  const [joinCodes, setJoinCodes] = useState<JoinCodeMeta[]>([]);
  const [isContestLoading, setIsContestLoading] = useState(false);
  const [showCodesModal, setShowCodesModal] = useState(false);

  const [studentSessions, setStudentSessions] = useState<StudentSessionState[]>([]);
  const [tickerEvents, setTickerEvents] = useState<TickerEvent[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState<StudentSessionState | null>(null);
  const [studentLogs, setStudentLogs] = useState<any[]>([]);
  const [isLogsLoading, setIsLogsLoading] = useState(false);
  const [modalTab, setModalTab] = useState<'info' | 'logs' | 'submissions'>('info');

  const [submissions, setSubmissions] = useState<SubmissionMeta[]>([]);
  const [inspectingSub, setInspectingSub] = useState<SubmissionMeta | null>(null);

  const [now, setNow] = useState<number>(Date.now());

  const tickerEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const clockTimer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(clockTimer);
  }, []);

  const fetchContestData = async () => {
    if (!contestId) return;
    setIsContestLoading(true);
    try {
      const contestRes = await api.get(`/teacher/contests/${contestId}`);
      setContest(contestRes.data.contest || contestRes.data);

      const codesRes = await api.get(`/admin/contests/${contestId}/join-codes`);
      setJoinCodes(codesRes.data.joinCodes || []);

      const subRes = await api.get(`/teacher/contests/${contestId}/submissions`);
      setSubmissions(subRes.data.submissions || []);

      setIsSyncing(true);
      const classroomRes = await api.get(`/teacher/contests/${contestId}/classroom`);
      const rawStudents = classroomRes.data.students || [];
      
      const formatted = rawStudents.map((st: any) => ({
        studentId: st.studentId,
        sessionId: st.sessionId,
        sbd: st.sbd,
        name: st.name,
        class: st.class || 'Lớp mẫu',
        school: st.school || 'Trường mẫu',
        email: st.email || '',
        phone: st.phone || '',
        avatar: st.avatar || null,
        cccd: st.cccd || null,
        status: st.status || 'DISCONNECTED',
        sessionStatus: st.sessionStatus || 'JOINED',
        solvedCount: st.solvedCount || 0,
        attemptedCount: st.attemptedCount || 0,
        totalProblems: st.totalProblems || 0,
        warningCount: st.warningCount || 0,
        ipAddress: st.ipAddress || '',
        userAgent: st.userAgent || '',
        inactiveSince: st.status === 'INACTIVE' ? Date.now() - 5000 : null
      }));
      setStudentSessions(formatted);
    } catch (err) {
      console.error('Failed to load live monitor context:', err);
    } finally {
      setIsContestLoading(false);
      setIsSyncing(false);
    }
  };

  const syncClassroomGrid = React.useCallback(async () => {
    if (!contestId) return;
    try {
      const classroomRes = await api.get(`/teacher/contests/${contestId}/classroom`);
      const rawStudents = classroomRes.data.students || [];
      const formatted = rawStudents.map((st: any) => ({
        studentId: st.studentId,
        sessionId: st.sessionId,
        sbd: st.sbd,
        name: st.name,
        class: st.class || 'Lớp mẫu',
        school: st.school || 'Trường mẫu',
        email: st.email || '',
        phone: st.phone || '',
        avatar: st.avatar || null,
        cccd: st.cccd || null,
        status: st.status || 'DISCONNECTED',
        sessionStatus: st.sessionStatus || 'JOINED',
        solvedCount: st.solvedCount || 0,
        attemptedCount: st.attemptedCount || 0,
        totalProblems: st.totalProblems || 0,
        warningCount: st.warningCount || 0,
        ipAddress: st.ipAddress || '',
        userAgent: st.userAgent || '',
        inactiveSince: st.status === 'INACTIVE' ? Date.now() - 5000 : null
      }));
      setStudentSessions(formatted);
    } catch (err) {
      console.error('Failed to sync classroom grid:', err);
    }
  }, [contestId]);

  useEffect(() => {
    fetchContestData();
  }, [contestId]);

  useEffect(() => {
    if (!contestId) return;

    const teacherToken = localStorage.getItem('access_token');
    socketService.connect(teacherToken || undefined);
    setIsConnected(socketService.isConnected());
    socketService.emit('subscribe_contest', { contestId });

    const syncConn = setInterval(() => {
      setIsConnected(socketService.isConnected());
    }, 4000);

    const pushTicker = (sbd: string, name: string, action: TickerEvent['action'], payload?: string) => {
      const newEvent: TickerEvent = {
        id: Math.random().toString(),
        timestamp: new Date().toISOString(),
        sbd,
        name,
        action,
        payload,
      };
      setTickerEvents((prev) => [newEvent, ...prev.slice(0, 79)]);
    };

    const handleStudentJoined = (data: any) => {
      setStudentSessions((prev) => {
        const exists = prev.some(s => s.studentId === data.studentId);
        if (exists) {
          return prev.map(s => s.studentId === data.studentId ? {
            ...s,
            status: 'ONLINE',
            ipAddress: data.ipAddress || s.ipAddress,
            avatar: data.avatar !== undefined ? data.avatar : s.avatar,
            cccd: data.cccd !== undefined ? data.cccd : s.cccd,
            phone: data.phone !== undefined ? data.phone : s.phone
          } : s);
        }
        return [...prev, {
          studentId: data.studentId,
          sbd: data.sbd,
          name: data.name,
          class: data.class || 'Lớp mẫu',
          school: data.school || 'Trường mẫu',
          email: data.email || '',
          phone: data.phone || '',
          avatar: data.avatar || null,
          cccd: data.cccd || null,
          status: 'ONLINE',
          sessionStatus: 'JOINED',
          solvedCount: 0,
          attemptedCount: 0,
          totalProblems: contest ? studentSessions[0]?.totalProblems || 5 : 5,
          warningCount: 0,
          ipAddress: data.ipAddress || '',
          userAgent: data.userAgent || '',
        }];
      });
      pushTicker(data.sbd, data.name, 'START');
    };

    const handleStudentStarted = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { ...s, sessionStatus: 'STARTED', status: 'ONLINE', inactiveSince: null } : s)
      );
      pushTicker(data.sbd, data.name, 'START');
    };

    const handleSubmissionOutcome = (data: any) => {
      if (!data.studentId) return;
      
      syncClassroomGrid();

      api.get(`/teacher/contests/${contestId}/submissions`).then(res => {
        setSubmissions(res.data.submissions || []);
      }).catch(console.error);

      const isAc = data.verdict === 'AC' || data.verdict === 'ACCEPTED' || data.score === 100;
      pushTicker(data.sbd, data.name, isAc ? 'AC' : 'SUBMIT', isAc ? data.problemTitle : data.verdict);
    };

    const handleStudentBlur = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { 
          ...s, 
          status: 'INACTIVE', 
          warningCount: s.warningCount + 1,
          inactiveSince: s.inactiveSince || Date.now()
        } : s)
      );
      pushTicker(data.sbd, data.name, 'TAB_BLUR');
    };

    const handleStudentFocus = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { ...s, status: 'ONLINE', inactiveSince: null } : s)
      );
      pushTicker(data.sbd, data.name, 'TAB_FOCUS');
    };

    const handleActivityLog = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => {
          if (s.studentId === data.studentId) {
            const isBlur = data.action === 'TAB_BLUR';
            const isFocus = data.action === 'TAB_FOCUS';
            return {
              ...s,
              warningCount: s.warningCount + 1,
              status: isBlur ? 'INACTIVE' : isFocus ? 'ONLINE' : s.status,
              inactiveSince: isBlur ? (s.inactiveSince || Date.now()) : isFocus ? null : s.inactiveSince
            };
          }
          return s;
        })
      );
      pushTicker(data.sbd, data.name, data.action, data.payload);

      if (selectedStudent && selectedStudent.studentId === data.studentId) {
        setStudentLogs(prev => {
          const isDuplicate = prev.some(l => 
            l.action === data.action && 
            (l.payload || '') === (data.payload || '') && 
            Math.abs(Date.now() - new Date(l.timestamp).getTime()) < 2000
          );
          if (isDuplicate) return prev;
          return [{
            id: Math.random().toString(),
            action: data.action,
            payload: data.payload,
            timestamp: new Date().toISOString()
          }, ...prev];
        });
      }
    };

    const handleStudentCompleted = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { ...s, sessionStatus: 'COMPLETED', status: 'ONLINE', inactiveSince: null } : s)
      );
      pushTicker(data.sbd, data.name, 'SUBMIT', 'Nộp toàn bộ bài & rời phòng thi');
    };

    const handleStudentExit = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { ...s, status: 'DISCONNECTED', inactiveSince: null } : s)
      );
      pushTicker(data.sbd, data.name, 'DISCONNECTED');
    };

    socketService.on('student_joined', handleStudentJoined);
    socketService.on('student_started', handleStudentStarted);
    socketService.on('submission_updated', handleSubmissionOutcome);
    socketService.on('student_tab_blur', handleStudentBlur);
    socketService.on('student_tab_focus', handleStudentFocus);
    socketService.on('activity_created', handleActivityLog);
    socketService.on('student_completed', handleStudentCompleted);
    socketService.on('student_exit', handleStudentExit);

    return () => {
      clearInterval(syncConn);
      socketService.off('student_joined', handleStudentJoined);
      socketService.off('student_started', handleStudentStarted);
      socketService.off('submission_updated', handleSubmissionOutcome);
      socketService.off('student_tab_blur', handleStudentBlur);
      socketService.off('student_tab_focus', handleStudentFocus);
      socketService.off('activity_created', handleActivityLog);
      socketService.off('student_completed', handleStudentCompleted);
      socketService.off('student_exit', handleStudentExit);
    };
  }, [contestId, selectedStudent, contest, syncClassroomGrid]);

  const handleOpenStudentDetails = async (session: StudentSessionState) => {
    setSelectedStudent(session);
    setStudentLogs([]);
    setModalTab('info');
    setIsLogsLoading(true);

    try {
      if (session.sessionId) {
        const res = await api.get(`/logs/teacher/sessions/${session.sessionId}`);
        const rawLogs: any[] = res.data.logs || res.data || [];
        const deduplicatedLogs = rawLogs.filter((log, idx, arr) => 
          idx === arr.findIndex((l) => 
            l.action === log.action && 
            (l.payload || '') === (log.payload || '') && 
            Math.abs(new Date(l.timestamp).getTime() - new Date(log.timestamp).getTime()) < 2000
          )
        );
        setStudentLogs(deduplicatedLogs);
      }
    } catch (err) {
      console.error('Failed to fetch detailed logs:', err);
    } finally {
      setIsLogsLoading(false);
    }
  };

  const getCardStatusState = (session: StudentSessionState) => {
    if (session.status === 'INACTIVE') {
      return {
        type: 'VIOLATING' as const,
        bgClass: 'bg-[#FDEDEC] border-red-200 hover:border-red-300 shadow-red-500/5',
        statusText: 'Đang thi',
        statusColor: 'text-red-700',
      };
    }

    if (session.sessionStatus === 'COMPLETED') {
      return {
        type: 'COMPLETED' as const,
        bgClass: 'bg-[#EBF5FB] border-blue-200 hover:border-blue-300 shadow-blue-500/5',
        statusText: 'Đã nộp bài',
        statusColor: 'text-blue-700',
      };
    }

    if (session.sessionStatus === 'STARTED') {
      return {
        type: 'STARTED' as const,
        bgClass: 'bg-[#E9F7EF] border-emerald-200 hover:border-emerald-300 shadow-emerald-500/5',
        statusText: 'Đang thi',
        statusColor: 'text-emerald-700',
      };
    }

    if (session.sessionStatus === 'JOINED') {
      if (session.status === 'ONLINE') {
        return {
          type: 'READY' as const,
          bgClass: 'bg-[#FFF8E7] border-amber-200 hover:border-amber-300 shadow-amber-500/5',
          statusText: 'Sẵn sàng thi',
          statusColor: 'text-amber-700',
        };
      } else {
        return {
          type: 'UNJOINED' as const,
          bgClass: 'bg-white border-stone-200 hover:border-stone-300 hover:shadow-md shadow-sm',
          statusText: 'Chưa nhập mã',
          statusColor: 'text-stone-500',
        };
      }
    }

    return {
      type: 'UNJOINED' as const,
      bgClass: 'bg-white border-stone-200 hover:border-stone-300 hover:shadow-md shadow-sm',
      statusText: 'Chưa nhập mã',
      statusColor: 'text-stone-500',
    };
  };

  const filteredStudents = studentSessions;

  const getUnusedJoinCode = () => {
    const unused = joinCodes.find(jc => jc.status === 'UNUSED');
    return unused ? unused.code : '(Đã dùng hết)';
  };

  if (isContestLoading || !contest) {
    return (
      <div className="teacher-theme min-h-screen flex flex-col items-center justify-center text-stone-500 font-sans">
        <Loader2 className="w-10 h-10 animate-spin text-orange-500 mb-2" />
        <span className="text-xs font-semibold uppercase tracking-wider">Đang tải phòng giám sát chuyên sâu...</span>
      </div>
    );
  }

  const durationMin = Math.round((new Date(contest.endTime).getTime() - new Date(contest.startTime).getTime()) / 60000);

  return (
    <div className="teacher-theme h-screen flex flex-col text-stone-800 font-sans overflow-hidden bg-stone-50/50">
      
      <header className="h-14 border-b border-stone-200 bg-white flex items-center justify-between px-6 flex-shrink-0 z-25 shadow-sm">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => navigate('/teacher')}
            className="p-1.5 hover:bg-stone-100 rounded-lg text-stone-500 hover:text-stone-900 transition-all cursor-pointer flex items-center justify-center border border-stone-200"
            title="Quay lại Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          
          <div className="h-4 w-[1px] bg-stone-300" />
          
          <div>
            <h2 className="font-extrabold text-sm text-stone-855 flex items-center gap-2">
              🖥️ GIÁM SÁT CHUYÊN SÂU: {contest.title.toUpperCase()}
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider shrink-0 ${
                contest.status === 'ACTIVE'
                  ? 'text-emerald-800 border-emerald-250 bg-emerald-100 animate-pulse'
                  : contest.status === 'PENDING'
                    ? 'text-amber-800 border-amber-250 bg-amber-100'
                    : 'text-stone-500 border-stone-200 bg-stone-50'
              }`}>
                {contest.status}
              </span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[10px] font-mono font-bold">
          <button
            disabled={isSyncing}
            onClick={fetchContestData}
            className="flex items-center gap-1.5 px-3 py-1 border border-stone-200 hover:bg-stone-50 rounded-full text-[10px] font-sans font-bold text-stone-600 cursor-pointer bg-white transition-all shadow-sm disabled:opacity-50"
          >
            <RefreshCcw className={`w-3 h-3 text-orange-500 ${isSyncing ? 'animate-spin' : ''}`} />
            LÀM MỚI
          </button>

          {isConnected ? (
            <span className="text-emerald-600 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full flex items-center gap-1">
              <Wifi className="w-3.5 h-3.5" />
              WS CONNECTED
            </span>
          ) : (
            <span className="text-red-500 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full flex items-center gap-1 animate-pulse">
              <WifiOff className="w-3.5 h-3.5" />
              WS DISCONNECTED
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-hidden p-4 grid grid-cols-12 gap-4">
        
        <section className="col-span-3 flex flex-col h-full gap-4 overflow-hidden">
          
          <div className="light-glass-card p-4 border border-stone-200/80 bg-white/70 shadow-sm flex-shrink-0 flex flex-col gap-3.5">
            <h3 className="font-bold text-[10px] text-stone-500 tracking-wider uppercase border-b border-stone-200/55 pb-2">
              THÔNG TIN PHÒNG THI
            </h3>

            <div className="space-y-2.5 text-xs text-stone-700">
              <div className="flex items-center justify-between p-2.5 bg-stone-100/80 border border-stone-200/60 rounded-lg">
                <span className="font-semibold text-stone-500">Mã xác nhận:</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-sm text-orange-600 tracking-wide select-all">
                    {getUnusedJoinCode()}
                  </span>
                  <button 
                    onClick={() => setShowCodesModal(true)}
                    className="p-1 hover:bg-stone-200 text-stone-600 hover:text-stone-900 rounded border border-stone-200/60 cursor-pointer bg-white transition-all text-[9px] font-bold"
                    title="Xem tất cả mã"
                  >
                    Xem mã
                  </button>
                </div>
              </div>

              <div className="flex justify-between border-b border-stone-200/40 pb-1.5">
                <span className="text-stone-500">Thời gian làm bài:</span>
                <span className="font-semibold text-stone-850 font-mono">{durationMin} phút</span>
              </div>
              <div className="flex justify-between border-b border-stone-200/40 pb-1.5">
                <span className="text-stone-500">Giờ mở kíp:</span>
                <span className="font-semibold text-stone-850 font-mono">
                  {new Date(contest.startTime).toLocaleTimeString('vi-VN')} {new Date(contest.startTime).toLocaleDateString('vi-VN')}
                </span>
              </div>
              <div className="flex justify-between border-b border-stone-200/40 pb-1.5">
                <span className="text-stone-500">Giờ đóng kíp:</span>
                <span className="font-semibold text-stone-850 font-mono">
                  {new Date(contest.endTime).toLocaleTimeString('vi-VN')} {new Date(contest.endTime).toLocaleDateString('vi-VN')}
                </span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-stone-500">Số lượng thí sinh:</span>
                <span className="font-bold text-stone-850 font-mono text-sm px-2 py-0.5 bg-orange-50 border border-orange-200 text-orange-600 rounded">
                  {studentSessions.length}
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-0 light-glass-card border border-stone-200/80 bg-white/70 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-stone-200/60 bg-white/40 flex items-center justify-between flex-shrink-0">
              <h3 className="font-bold text-[10px] text-stone-500 tracking-wider uppercase flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-orange-500" />
                SỰ KIỆN PHÒNG THI (REALTIME)
              </h3>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-[11px] leading-relaxed">
              {tickerEvents.map((event) => {
                const getEventStyle = (): { text: string; label: string; borderColor?: string } => {
                  switch (event.action) {
                    case 'TAB_BLUR':
                    case 'FULLSCREEN_EXIT':
                    case 'DEVTOOLS':
                      return { text: 'text-red-700 bg-red-50 border-red-100', label: 'CẢNH BÁO' };
                    case 'AC':
                      return { text: 'text-emerald-700 bg-emerald-50 border-emerald-100', label: 'LÀM ĐÚNG' };
                    case 'SUBMIT':
                      return { text: 'text-blue-700 bg-blue-50 border-blue-100', label: 'NỘP BÀI' };
                    case 'DISCONNECTED':
                      return { text: 'text-stone-600 bg-stone-100 border-stone-200', label: 'RỜI MẠNG' };
                    default:
                      return { text: 'text-stone-800 bg-white', label: 'HOẠT ĐỘNG', borderColor: 'snow' };
                  }
                };

                const style = getEventStyle();
                const time = new Date(event.timestamp).toLocaleTimeString('vi-VN', { hour12: false });

                return (
                  <div 
                    key={event.id} 
                    className={`p-2 border rounded-lg shadow-sm ${style.text} transition-all`}
                    style={style.borderColor ? { borderColor: style.borderColor } : undefined}
                  >
                    <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider mb-1 border-b border-current/10 pb-0.5">
                      <span>{style.label}</span>
                      <span>{time}</span>
                    </div>
                    <p className="font-sans font-semibold">
                      <strong className="font-mono">{event.sbd}</strong> ({event.name})
                    </p>
                    <p className="text-[10px] mt-0.5 font-sans font-medium text-stone-600/90 leading-tight">
                      {event.action === 'TAB_BLUR' && 'Đã thoát khỏi màn hình thi.'}
                      {event.action === 'TAB_FOCUS' && 'Đã quay lại màn hình thi.'}
                      {event.action === 'START' && 'Bắt đầu phiên làm bài.'}
                      {event.action === 'DISCONNECTED' && 'Rời phòng / Mất kết nối.'}
                      {event.action === 'AC' && `Đã giải đúng bài: ${event.payload || ''}`}
                      {event.action === 'SUBMIT' && `Nộp bài giải (Kết quả: ${event.payload || ''})`}
                      {!['TAB_BLUR', 'TAB_FOCUS', 'START', 'DISCONNECTED', 'AC', 'SUBMIT'].includes(event.action) && `${event.action} - ${event.payload || ''}`}
                    </p>
                  </div>
                );
              })}

              {tickerEvents.length === 0 && (
                <div className="text-center py-12 text-stone-400 italic font-sans text-xs">
                  Chưa ghi nhận sự kiện nào của phòng thi.
                </div>
              )}
              <div ref={tickerEndRef} />
            </div>
          </div>
        </section>

        <section className="col-span-9 h-full flex flex-col gap-2 overflow-hidden">

          <div className="flex-1 overflow-y-auto light-glass-card p-3 border border-stone-200/80 bg-white/70 shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredStudents.map((session) => {
                const cardState = getCardStatusState(session);

                let formattedBlurTime = null;
                if (session.status === 'INACTIVE' && session.inactiveSince) {
                  const elapsedMs = now - session.inactiveSince;
                  const elapsedSec = Math.floor(elapsedMs / 1000);
                  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
                  const ss = String(elapsedSec % 60).padStart(2, '0');
                  formattedBlurTime = `${mm}:${ss}`;
                }

                return (
                  <div 
                    key={session.studentId}
                    onClick={() => handleOpenStudentDetails(session)}
                    className={`p-2.5 pb-3.5 border rounded-xl cursor-pointer select-none transition-all flex flex-col justify-between relative shadow-sm hover:shadow-md ${cardState.bgClass} text-xs overflow-hidden`}
                  >
                    
                    {session.status === 'INACTIVE' && formattedBlurTime && (
                      <div className="absolute top-2.5 right-2.5 bg-red-500 text-white font-bold font-mono text-[9px] px-1.5 py-0.5 rounded flex items-center gap-0.5 shadow animate-pulse border border-red-600 z-5">
                        <AlertOctagon className="w-2.5 h-2.5" />
                        ▲ {formattedBlurTime}
                      </div>
                    )}

                    <div className="flex items-center gap-2.5">
                      
                      {!contest.isOlympic && (
                        <div className="w-[40px] h-[52px] rounded-md overflow-hidden border border-stone-200/70 shrink-0 bg-white flex items-center justify-center">
                          {session.avatar ? (
                            <img src={session.avatar.url} alt={session.name} className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-4 h-4 text-stone-400" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 pr-1 flex-1 flex flex-col justify-between py-0.5 self-stretch">
                        <div>
                          <h4 className="font-bold text-[11px] sm:text-xs text-stone-850 truncate flex items-center gap-0.5 leading-snug">
                            {session.name}
                            {['READY', 'STARTED', 'COMPLETED', 'VIOLATING'].includes(cardState.type) && (
                              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 animate-pulse" />
                            )}
                          </h4>
                          <p className="text-[10px] text-stone-500 font-mono mt-0.5">
                            {contest.isOlympic ? 'ID' : 'SBD'}: {session.sbd}
                          </p>
                        </div>
                        
                        {cardState.type !== 'UNJOINED' && (
                          <p className={`text-[10px] font-bold font-sans mt-1 leading-none ${cardState.statusColor} flex items-center gap-1`}>
                            <span>{cardState.statusText}</span>
                            {['STARTED', 'COMPLETED', 'VIOLATING'].includes(cardState.type) && (
                              <>
                                <span className="text-stone-300 font-normal">|</span>
                                <span className="font-mono">Làm: {session.attemptedCount || 0}/{session.totalProblems} bài</span>
                              </>
                            )}
                          </p>
                        )}
                      </div>
                    </div>

                    {['STARTED', 'COMPLETED', 'VIOLATING'].includes(cardState.type) && (
                      <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-stone-200/60 overflow-hidden rounded-b-xl">
                        <div 
                          className={`h-full rounded-full transition-all duration-300 ${
                            cardState.type === 'COMPLETED' ? 'bg-blue-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${session.totalProblems > 0 ? ((session.attemptedCount || 0) / session.totalProblems) * 100 : 0}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredStudents.length === 0 && (
                <div className="col-span-full text-center py-16 text-stone-400 italic text-xs">
                  Không tìm thấy thí sinh nào khớp với bộ lọc tìm kiếm.
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {showCodesModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <h3 className="font-extrabold text-sm text-stone-900 uppercase">DANH SÁCH MÃ THAM GIA PHÒNG THI</h3>
              <button 
                onClick={() => setShowCodesModal(false)}
                className="p-1 hover:bg-stone-100 rounded text-stone-500 hover:text-stone-900 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto border border-stone-200/80 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-stone-50 text-[10px] text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200">
                    <th className="p-3">SBD</th>
                    <th className="p-3">Họ và tên</th>
                    <th className="p-3">Mã tham gia</th>
                    <th className="p-3 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/50 font-mono text-[11px]">
                  {joinCodes.map((jc) => (
                    <tr key={jc.id} className="hover:bg-orange-500/5 text-stone-700">
                      <td className="p-3 font-semibold">{jc.student?.sbd || 'N/A'}</td>
                      <td className="p-3 font-sans font-medium">{jc.student?.name || 'N/A'}</td>
                      <td className="p-3 font-bold text-orange-600 select-all">{jc.code}</td>
                      <td className="p-3 text-center">
                        {jc.status === 'UNUSED' ? (
                          <span className="text-[9px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200 font-bold">CHƯA DÙNG</span>
                        ) : (
                          <span className="text-[9px] bg-stone-100 text-stone-500 px-2 py-0.5 rounded border border-stone-200 font-bold">ĐÃ DÙNG</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {selectedStudent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl flex flex-col h-[80vh] animate-in fade-in zoom-in-95">
            
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 flex-shrink-0">
              <div className="flex gap-2">
                <button
                  onClick={() => setModalTab('info')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                    modalTab === 'info'
                      ? 'bg-orange-500 border-orange-500 text-white shadow'
                      : 'bg-white hover:bg-stone-50 border-stone-200 text-stone-600'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  Thông tin thí sinh
                </button>
                <button
                  onClick={() => setModalTab('logs')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                    modalTab === 'logs'
                      ? 'bg-orange-500 border-orange-500 text-white shadow'
                      : 'bg-white hover:bg-stone-50 border-stone-200 text-stone-600'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Nhật ký giám sát ({studentLogs.length})
                </button>
                <button
                  onClick={() => setModalTab('submissions')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                    modalTab === 'submissions'
                      ? 'bg-orange-500 border-orange-500 text-white shadow'
                      : 'bg-white hover:bg-stone-50 border-stone-200 text-stone-600'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Lịch sử bài nộp ({submissions.filter(s => s.studentId === selectedStudent.studentId).length})
                </button>
              </div>

              <button 
                onClick={() => setSelectedStudent(null)}
                className="px-3.5 py-1.5 border border-stone-200 hover:bg-stone-100 rounded-lg text-xs font-bold cursor-pointer transition-all active:scale-95 text-stone-600 hover:text-stone-900"
              >
                Đóng
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto py-4">
              
              {modalTab === 'info' && (
                <div className="space-y-6">
                  <div className="border border-stone-200 rounded-xl overflow-hidden bg-white shadow-sm">
                    <table className="w-full text-left text-xs border-collapse">
                      <tbody className="divide-y divide-stone-200">
                        <tr className="hover:bg-stone-50/30">
                          <td className="p-3 bg-stone-50/50 border-r border-stone-200 font-bold text-stone-500 w-1/4">
                            {contest.isOlympic ? 'Người dùng' : 'Thí sinh'}
                          </td>
                          <td className="p-3 font-extrabold text-stone-850 text-sm">{selectedStudent.name}</td>
                        </tr>
                        <tr className="hover:bg-stone-50/30">
                          <td className="p-3 bg-stone-50/50 border-r border-stone-200 font-bold text-stone-500">
                            {contest.isOlympic ? 'ID' : 'Số báo danh'}
                          </td>
                          <td className="p-3 font-mono font-bold text-orange-600 text-sm">{selectedStudent.sbd}</td>
                        </tr>
                        {!contest.isOlympic && (
                          <>
                            <tr className="hover:bg-stone-50/30">
                              <td className="p-3 bg-stone-50/50 border-r border-stone-200 font-bold text-stone-500">Số điện thoại</td>
                              <td className="p-3 font-semibold text-stone-750">{selectedStudent.phone || 'Chưa cung cấp'}</td>
                            </tr>
                            <tr className="hover:bg-stone-50/30">
                              <td className="p-3 bg-stone-50/50 border-r border-stone-200 font-bold text-stone-500">Email</td>
                              <td className="p-3 font-semibold text-stone-750">{selectedStudent.email || 'Chưa cung cấp'}</td>
                            </tr>
                            <tr className="hover:bg-stone-50/30">
                              <td className="p-3 bg-stone-50/50 border-r border-stone-200 font-bold text-stone-500">Trường</td>
                              <td className="p-3 font-semibold text-stone-750">{selectedStudent.school}</td>
                            </tr>
                            <tr className="hover:bg-stone-50/30">
                              <td className="p-3 bg-stone-50/50 border-r border-stone-200 font-bold text-stone-500">Lớp</td>
                              <td className="p-3 font-semibold text-stone-750">{selectedStudent.class}</td>
                            </tr>
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {!contest.isOlympic && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="border border-stone-200/80 rounded-xl p-4 bg-white shadow-sm flex flex-col items-center justify-center">
                        <h4 className="font-bold text-xs text-stone-500 uppercase mb-3 tracking-wider">Ảnh hồ sơ</h4>
                        <div className="w-full max-w-[140px] h-[190px] rounded-lg overflow-hidden border border-stone-200 bg-stone-50 flex items-center justify-center shadow-inner">
                          {selectedStudent.avatar ? (
                            <img 
                              src={selectedStudent.avatar.url} 
                              alt="Ảnh hồ sơ" 
                              className="w-full h-full object-cover" 
                            />
                          ) : (
                            <div className="text-center p-4">
                              <User className="w-8 h-8 text-stone-300 mx-auto mb-1" />
                              <span className="text-[10px] text-stone-400 italic font-semibold">Không có ảnh</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="border border-stone-200/80 rounded-xl p-4 bg-white shadow-sm flex flex-col items-center justify-center">
                        <h4 className="font-bold text-xs text-stone-500 uppercase mb-3 tracking-wider">Ảnh CCCD</h4>
                        <div className="w-full max-w-[240px] h-[150px] rounded-lg overflow-hidden border border-stone-200 bg-stone-50 flex items-center justify-center shadow-inner">
                          {selectedStudent.cccd ? (
                            <img 
                              src={selectedStudent.cccd.url} 
                              alt="Ảnh CCCD" 
                              className="w-full h-full object-cover" 
                            />
                          ) : (
                            <div className="text-center p-4">
                              <FileText className="w-8 h-8 text-stone-300 mx-auto mb-1" />
                              <span className="text-[10px] text-stone-400 italic font-semibold">Không có ảnh</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {modalTab === 'logs' && (
                <div className="space-y-2.5">
                  {isLogsLoading ? (
                    <div className="text-center py-12 text-xs text-stone-500 flex justify-center items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                      Đang tải lịch sử hoạt động...
                    </div>
                  ) : studentLogs.map((log) => {
                    const isWarn = ['TAB_BLUR', 'RIGHT_CLICK', 'DEVTOOLS', 'SCREENSHOT', 'FULLSCREEN_EXIT', 'COPY', 'PASTE'].includes(log.action);
                    return (
                      <div 
                        key={log.id} 
                        className={`p-3 border rounded-xl text-xs ${
                          isWarn ? 'bg-red-50/50 border-red-150 text-red-800' : 'bg-stone-50 border-stone-200 text-stone-700'
                        }`}
                      >
                        <div className="flex justify-between items-center font-mono text-[10px] text-stone-400 font-bold mb-1 uppercase">
                          <span className={isWarn ? 'text-red-650' : 'text-stone-500'}>
                            {log.action}
                          </span>
                          <span>
                            {new Date(log.timestamp).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <p className="font-sans font-semibold">
                          {log.action === 'TAB_BLUR' && 'Thí sinh thoát khỏi màn hình ứng dụng thi.'}
                          {log.action === 'TAB_FOCUS' && 'Thí sinh quay lại màn hình thi.'}
                          {log.action === 'START' && 'Thí sinh kích hoạt bắt đầu làm bài.'}
                          {log.action === 'RIGHT_CLICK' && 'Thí sinh cố tình click chuột phải.'}
                          {log.action === 'COPY' && `Thí sinh thực hiện thao tác sao chép mã nguồn.`}
                          {log.action === 'PASTE' && `Thí sinh thực hiện dán văn bản ngoài vào trình soạn thảo.`}
                          {log.action === 'COMPLETE' && 'Phiên thi đấu kết thúc.'}
                          {!['TAB_BLUR', 'TAB_FOCUS', 'START', 'RIGHT_CLICK', 'COPY', 'PASTE', 'COMPLETE'].includes(log.action) && (log.payload || log.action)}
                        </p>
                        {log.payload && (
                          <pre className="mt-2 p-2 bg-white/70 border border-stone-200 rounded text-[10px] font-mono leading-tight whitespace-pre-wrap max-h-24 overflow-y-auto">
                            {log.payload}
                          </pre>
                        )}
                      </div>
                    );
                  })}

                  {studentLogs.length === 0 && !isLogsLoading && (
                    <div className="text-center py-12 text-stone-400 italic text-xs">
                      Không có hoạt động bất thường nào được ghi nhận cho thí sinh này.
                    </div>
                  )}
                </div>
              )}

              {modalTab === 'submissions' && (
                <div className="space-y-3">
                  {submissions
                    .filter(sub => sub.studentId === selectedStudent.studentId)
                    .map((sub) => {
                      const isAc = sub.result?.success || sub.result?.verdict === 'AC';

                      return (
                        <div key={sub.id} className="border border-stone-200/80 rounded-xl overflow-hidden shadow-sm bg-white hover:bg-stone-50/20 transition-all">
                          <div 
                            onClick={() => setInspectingSub(sub)}
                            className="p-3.5 flex items-center justify-between cursor-pointer text-xs"
                          >
                            <div className="flex items-center gap-3.5">
                              <span className={`px-2 py-0.5 border rounded-lg font-bold font-mono ${
                                isAc 
                                  ? 'text-emerald-700 bg-emerald-50 border-emerald-250' 
                                  : 'text-red-700 bg-red-50 border-red-250'
                              }`}>
                                {sub.result?.verdict || sub.status}
                              </span>
                              <span className="font-semibold text-stone-850">
                                Bài: {sub.problem?.title || 'N/A'}
                              </span>
                              <span className="text-stone-400 font-mono">
                                {new Date(sub.createdAt).toLocaleTimeString('vi-VN')}
                              </span>
                            </div>

                            <div className="flex items-center gap-4">
                              <span className="font-semibold font-mono text-stone-800">
                                {sub.result ? `Điểm: ${sub.result.score}/100` : 'Chờ chấm'}
                              </span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setInspectingSub(sub);
                                }}
                                className="text-[10px] font-bold text-orange-500 hover:text-orange-600 uppercase tracking-wide cursor-pointer border-none bg-transparent"
                              >
                                XEM CODE
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                  {submissions.filter(sub => sub.studentId === selectedStudent.studentId).length === 0 && (
                    <div className="text-center py-12 text-stone-400 italic text-xs">
                      Thí sinh chưa nộp bài giải nào cho cuộc thi này.
                    </div>
                  )}
                </div>
              )}
            </div>

            {inspectingSub && (
              <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-6">
                <div className="w-full max-w-7xl bg-stone-100 border border-stone-200 rounded-2xl p-6 shadow-2xl flex flex-col h-[85vh] animate-in fade-in zoom-in-95 font-sans text-stone-800">
                  
                  <div className="flex justify-between items-start border-b border-stone-200 pb-4 flex-shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-orange-100 text-orange-600 rounded-lg flex items-center justify-center border border-orange-200 shadow-sm">
                        <Code className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm text-stone-900 uppercase tracking-wide">
                          CODE INSPECTOR: {selectedStudent.name} ({selectedStudent.sbd})
                        </h3>
                        <p className="text-xs text-stone-500 font-bold uppercase tracking-wider mt-0.5">
                          {inspectingSub.problem?.title || 'N/A'} • NGÔN NGỮ: {inspectingSub.language.toUpperCase()}
                        </p>
                      </div>
                    </div>

                    <button 
                      onClick={() => setInspectingSub(null)}
                      className="text-xs font-bold text-stone-500 hover:text-stone-900 hover:underline cursor-pointer border border-stone-300 px-2.5 py-1 rounded bg-white hover:bg-stone-50 transition-all"
                    >
                      Đóng lại
                    </button>
                  </div>

                  <div className="flex-grow flex-1 min-h-0 py-4 flex flex-col md:flex-row gap-6 overflow-hidden">
                    
                    <div className="flex-1 min-w-0 flex flex-col h-full min-h-0 gap-3">
                      <div className="flex items-center justify-between flex-shrink-0">
                        <h4 className="font-bold text-[10px] text-stone-400 uppercase tracking-wider">
                          MÃ NGUỒN GHI NHẬN HỆ THỐNG
                        </h4>

                        <div className="flex items-center gap-2">
                          {inspectingSub.result?.score === 100 && (
                            <span className="text-[9px] bg-emerald-100 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                              • ĐÃ ĐẠT ĐIỂM TỐI ĐA (ĐÃ KHÓA CODE)
                            </span>
                          )}

                          <button
                            onClick={() => {
                              const extMap: Record<string, string> = {
                                python: 'py', cpp: 'cpp', c: 'c', java: 'java',
                                javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts'
                              };
                              const ext = extMap[inspectingSub.language.toLowerCase()] || 'txt';
                              const safeName = `${selectedStudent.sbd}_${selectedStudent.name.replace(/\s+/g, '')}_${(inspectingSub.problem?.title || 'Code').replace(/\s+/g, '')}.${ext}`;
                              
                              const element = document.createElement("a");
                              const file = new Blob([inspectingSub.code], {type: 'text/plain'});
                              element.href = URL.createObjectURL(file);
                              element.download = safeName;
                              document.body.appendChild(element);
                              element.click();
                              document.body.removeChild(element);
                            }}
                            className="px-2.5 py-1 border border-stone-200 hover:bg-stone-200 text-stone-700 hover:text-stone-900 rounded-lg text-[10px] font-bold cursor-pointer bg-white transition-all shadow-sm"
                          >
                            Tải xuống code
                          </button>
                        </div>
                      </div>

                      <div className="flex font-sans text-[12px] leading-relaxed border border-stone-200/80 rounded-xl overflow-hidden bg-white shadow-inner flex-1 min-h-0">
                        <div className="bg-stone-50/70 text-stone-400 select-none text-right px-3 py-4 border-r border-stone-200 select-none flex flex-col font-bold font-sans">
                          {inspectingSub.code.split('\n').map((_, idx) => (
                            <div key={idx} className="h-[18px]">{idx + 1}</div>
                          ))}
                        </div>
                        <pre className="p-4 overflow-auto flex-1 whitespace-pre text-stone-800 leading-[18px] font-sans">
                          <code>{inspectingSub.code}</code>
                        </pre>
                      </div>
                    </div>
 
                    <div 
                      style={{ width: '45%', minWidth: '380px', maxWidth: '560px' }}
                      className="flex-shrink-0 flex flex-col justify-between h-full min-h-0 gap-5"
                    >
                      
                      <div className="space-y-5 flex-1 overflow-y-auto">
                        <div className="space-y-2">
                          <h4 className="font-bold text-[10px] text-stone-400 uppercase tracking-wider">
                            KẾT QUẢ TỔNG QUAN
                          </h4>
                          <div className="border border-stone-200/80 rounded-2xl p-4 bg-white shadow-sm flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center border shrink-0 ${
                              inspectingSub.result?.success || inspectingSub.result?.verdict === 'AC'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                                : 'bg-red-50 border-red-200 text-red-600'
                            }`}>
                              {inspectingSub.result?.success || inspectingSub.result?.verdict === 'AC' ? (
                                <CheckCircle2 className="w-5 h-5 animate-pulse" />
                              ) : (
                                <XCircle className="w-5 h-5 animate-pulse" />
                              )}
                            </div>
                            <div>
                              <p className={`font-extrabold text-sm ${
                                inspectingSub.result?.success || inspectingSub.result?.verdict === 'AC'
                                  ? 'text-emerald-700'
                                  : 'text-red-700'
                              }`}>
                                {inspectingSub.result?.verdict || inspectingSub.status}
                              </p>
                              <p className="text-xs text-stone-500 font-semibold mt-0.5">
                                Đạt được: <strong className="text-stone-850 font-bold">{inspectingSub.result?.score || 0}</strong> / 100 điểm
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="border border-stone-200/80 rounded-2xl p-3 bg-white shadow-sm">
                            <p className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">⏱ THỜI GIAN CHẠY</p>
                            <p className="text-sm font-extrabold text-stone-750 mt-1 font-mono">{inspectingSub.result?.runtimeMs || 0} ms</p>
                          </div>
                          <div className="border border-stone-200/80 rounded-2xl p-3 bg-white shadow-sm">
                            <p className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">💾 TESTCASES ĐÚNG</p>
                            <p className="text-sm font-extrabold text-stone-750 mt-1 font-mono">
                              {inspectingSub.result?.passedCases || 0} / {inspectingSub.result?.totalCases || 0}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h4 className="font-bold text-[10px] text-stone-400 uppercase tracking-wider">
                            THÔNG SỐ CHẨN ĐOÁN
                          </h4>
                          <div className="max-h-[380px] overflow-y-auto pr-1">
                            <StructuredFeedbackView submission={inspectingSub} compact={true} />
                          </div>
                        </div>
                      </div>

                      <button 
                        onClick={() => setInspectingSub(null)}
                        className="w-full py-2.5 bg-white border border-stone-200 hover:bg-stone-50 rounded-xl font-bold text-xs text-stone-700 hover:text-stone-900 transition-all cursor-pointer shadow-sm text-center flex-shrink-0"
                      >
                        ĐÓNG CODE INSPECTOR
                      </button>
                    </div>

                  </div>

                </div>
              </div>
            )}

          </div>
        </div>
      )}
    </div>
  );
};
export default LiveMonitorPage;
