import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { HeaderNav } from '../../components/shared/HeaderNav';
import api from '../../services/api';
import { StructuredFeedbackView } from '../../components/student/StructuredFeedbackView';
import {
  HelpCircle, Loader2, Trophy,
  KeyRound, ArrowRight, User, Users,
  Search, Clock, Calendar, X,
  Eye, RefreshCw, LogOut, ChevronRight, Check, Play,
  Zap, Shield, BarChart3, Lock, Compass, Map, Award,
  Sparkles, ThumbsUp, AlertCircle, Code2, Terminal, Cpu, Bot,
  Network, CheckCircle2, Star, Flame, BookOpen, Target, TrendingUp,
  Globe, ExternalLink, Sun, Moon, LayoutGrid, List, ChevronLeft, SlidersHorizontal, ArrowUpDown, Activity
} from 'lucide-react';

interface PublicProblem {
  id: string;
  title: string;
  category: string;
  points: number;
  isSolved: boolean;
  acCount: number;
  acRate: string;
  totalSubmissions?: number;
  isAttempted?: boolean;
}

interface PublicContest {
  id: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
  scoringMode: 'ICPC' | 'IOI';
  isOlympic: boolean;
  hasPassword: boolean;
  hasParticipated?: boolean;
  participantCount?: number;
}

interface SubmissionHistoryItem {
  id: string;
  code: string;
  language: string;
  status: string;
  createdAt: string;
  result?: {
    success: boolean;
    verdict: string;
    score: number;
    passedCases: number;
    totalCases: number;
    runtimeMs: number;
    detailedLogs?: string;
  };
}

interface TopicPrerequisite {
  topicId: string;
  minMastery: number;
}

interface TopicRecommendation {
  id: string;
  name: string;
  level: number;
  mastery: number;
  confidence: number;
  unlocked: boolean;
  hasProblems: boolean;
  prerequisites: TopicPrerequisite[];
  reason: string;
  lastSolvedAt: string | null;
}

interface NextTopic {
  id: string;
  name: string;
  reason: string;
}

interface RecommendedProblem {
  id: string;
  title: string;
  category: string;
  points: number;
  acCount: number;
  totalSubmissions: number;
  isAttempted: boolean;
  priorityScore: number;
  reason: string;
}


export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    student,
    user,
    isAuthenticated,
    role,
    logout,
    joinContest,
    joinOlympicContest,
    startVirtualContest
  } = useAuthStore();

  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as 'home' | 'problems' | 'contests') || 'home';
  const setActiveTab = (tab: 'home' | 'problems' | 'contests') => {
    setSearchParams({ tab });
  };

  const [joinCode, setJoinCode] = useState('');
  const [isJoinLoading, setIsJoinLoading] = useState(false);
  const [joinErrorMessage, setJoinErrorMessage] = useState('');

  const [stats, setStats] = useState({ s1: 0, s2: 0, s3: 0, s4: 0 });

  const [problems, setProblems] = useState<PublicProblem[]>([]);
  const [problemsLoading, setProblemsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const [recommendations, setRecommendations] = useState<RecommendedProblem[]>([]);
  const [topics, setTopics] = useState<TopicRecommendation[]>([]);
  const [currentTopic, setCurrentTopic] = useState<NextTopic | null>(null);
  const [nextUnlockTopic, setNextUnlockTopic] = useState<NextTopic | null>(null);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [learningInsights, setLearningInsights] = useState<any[]>([]);
  const [closedInsights, setClosedInsights] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('arena_closed_insights');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  const handleCloseInsight = (key: string) => {
    setClosedInsights(prev => {
      const updated = { ...prev, [key]: true };
      try {
        localStorage.setItem('arena_closed_insights', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };
  const [selectedDifficulty, setSelectedDifficulty] = useState('');

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory]);

  const [contests, setContests] = useState<PublicContest[]>([]);
  const [contestsLoading, setContestsLoading] = useState(false);


  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [selectedContest, setSelectedContest] = useState<PublicContest | null>(null);
  const [contestPassword, setContestPassword] = useState('');
  const [passwordJoinLoading, setPasswordJoinLoading] = useState(false);
  const [passwordJoinError, setPasswordJoinError] = useState('');
  const [passwordJoinType, setPasswordJoinType] = useState<'official' | 'virtual'>('official');

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyProblemId, setHistoryProblemId] = useState('');
  const [historyProblemTitle, setHistoryProblemTitle] = useState('');
  const [historySubmissions, setHistorySubmissions] = useState<SubmissionHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedHistorySub, setSelectedHistorySub] = useState<SubmissionHistoryItem | null>(null);
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<'editor' | 'judge' | 'leaderboard' | 'ai'>('editor');
  const [ideTheme, setIdeTheme] = useState<'dark' | 'light'>('dark');
  const [liveLeaderboard, setLiveLeaderboard] = useState<any[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const [contestSearchQuery, setContestSearchQuery] = useState('');
  const [contestStatusFilter, setContestStatusFilter] = useState<'ALL' | 'ACTIVE' | 'UPCOMING' | 'COMPLETED'>('ALL');
  const [contestTypeFilter, setContestTypeFilter] = useState<'ALL' | 'OLYMPIC' | 'ICPC'>('ALL');
  const [contestSortBy, setContestSortBy] = useState<'NEWEST' | 'OLDEST' | 'MOST_POPULAR'>('NEWEST');
  const [contestViewMode, setContestViewMode] = useState<'GRID' | 'TABLE'>('GRID');
  const [contestCurrentPage, setContestCurrentPage] = useState(1);
  const [contestPageSize, setContestPageSize] = useState(9);

  useEffect(() => {
    setContestCurrentPage(1);
  }, [contestSearchQuery, contestStatusFilter, contestTypeFilter, contestSortBy, contestPageSize]);

  useEffect(() => {
    const targets = { s1: 12840, s2: 3200, s3: 847, s4: 215 };
    const duration = 1800;
    const steps = 60;
    const interval = duration / steps;

    let currentStep = 0;
    const timer = setInterval(() => {
      currentStep++;
      const progress = currentStep / steps;
      const ease = 1 - Math.pow(1 - progress, 2);

      setStats({
        s1: Math.round(targets.s1 * ease),
        s2: Math.round(targets.s2 * ease),
        s3: Math.round(targets.s3 * ease),
        s4: Math.round(targets.s4 * ease),
      });

      if (currentStep >= steps) {
        clearInterval(timer);
      }
    }, interval);

    return () => clearInterval(timer);
  }, []);

  const fetchRecommendations = async () => {
    if (!isAuthenticated || role !== 'STUDENT') {
      setRecommendations([]);
      setTopics([]);
      setCurrentTopic(null);
      setNextUnlockTopic(null);
      setLearningInsights([]);
      return;
    }
    setRecommendationsLoading(true);
    try {
      const res = await api.get('/problems/recommendations');
      if (res.data) {
        setRecommendations(res.data.recommendations || []);
        setTopics(res.data.topics || []);
        setCurrentTopic(res.data.currentTopic || null);
        setNextUnlockTopic(res.data.nextUnlockTopic || null);
        setLearningInsights(res.data.insights || []);
      }
    } catch (err) {
      console.error('Failed to fetch problem recommendations:', err);
    } finally {
      setRecommendationsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'problems') {
      fetchPublicProblems();
      fetchRecommendations();
    } else if (activeTab === 'contests') {
      fetchPublicContests();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'problems') {
      fetchPublicProblems();
    }
  }, [selectedCategory]);

  const fetchPublicProblems = async () => {
    setProblemsLoading(true);
    try {
      const params: any = { problemType: 'ALGORITHM' };
      if (searchQuery) params.search = searchQuery;
      if (selectedCategory) params.category = selectedCategory;

      const res = await api.get('/problems', { params });
      const dsaOnly = (res.data || []).filter(
        (p: any) => p.problemType !== 'SQL' && !(p.category || '').toUpperCase().includes('SQL')
      );
      setProblems(dsaOnly);

      if (categories.length === 0) {
        const cats = Array.from(new Set(res.data.map((p: any) => p.category))) as string[];
        setCategories(cats.filter(c => c && c !== 'Chưa phân loại'));
      }
    } catch (err) {
      console.error('Failed to fetch public problems:', err);
    } finally {
      setProblemsLoading(false);
    }
  };

  const fetchPublicContests = async () => {
    setContestsLoading(true);
    try {
      const res = await api.get('/arena/contests');
      if (Array.isArray(res.data)) {
        setContests(res.data);
      } else if (res.data && Array.isArray(res.data.contests)) {
        setContests(res.data.contests);
      }
    } catch (err) {
      console.error('Failed to fetch public contests:', err);
    } finally {
      setContestsLoading(false);
    }
  };

  const fetchLiveLeaderboard = async () => {
    setLeaderboardLoading(true);
    try {
      const res = await api.get('/problems/leaderboard');
      if (res.data && res.data.leaderboard) {
        setLiveLeaderboard(res.data.leaderboard.slice(0, 5));
      }
    } catch (err) {
      console.error('Failed to fetch live leaderboard:', err);
    } finally {
      setLeaderboardLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveLeaderboard();
    fetchPublicContests();
  }, []);

  const displayContests = React.useMemo(() => {
    const filtered = contests.filter(ct => ct.isOlympic || true);

    const sorted = [...filtered].sort((a, b) => {
      const getPriority = (status: string) => {
        if (status === 'ACTIVE') return 0;
        if (status === 'PENDING' || status === 'UPCOMING') return 1;
        return 2;
      };
      const prioA = getPriority(a.status);
      const prioB = getPriority(b.status);
      if (prioA !== prioB) return prioA - prioB;

      return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
    });

    return sorted.slice(0, 3);
  }, [contests]);

  useEffect(() => {
    if (activeShowcaseTab === 'leaderboard') {
      fetchLiveLeaderboard();
    }
  }, [activeShowcaseTab]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    setJoinCode(value);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.length !== 12) {
      setJoinErrorMessage('Mã dự thi hợp lệ phải chứa chính xác 12 ký tự chữ và số.');
      return;
    }

    setIsJoinLoading(true);
    setJoinErrorMessage('');
    try {
      await joinContest(joinCode);
      navigate('/lobby');
    } catch (err: any) {
      console.error(err);
      setJoinErrorMessage(
        err.response?.data?.message ||
        'Mã dự thi không chính xác, đã hết hạn hoặc bị giáo viên vô hiệu hóa.'
      );
    } finally {
      setIsJoinLoading(false);
    }
  };

  const handlePasswordJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContest) return;

    setPasswordJoinError('');
    setPasswordJoinLoading(true);

    try {
      if (passwordJoinType === 'virtual') {
        const res: any = await startVirtualContest(selectedContest.id, contestPassword, true);
        setShowPasswordModal(false);
        if (res && typeof res === 'object' && res.redirectUrl) {
          navigate(res.redirectUrl);
        } else {
          navigate('/arena');
        }
      } else {
        await joinOlympicContest(selectedContest.id, contestPassword);
        setShowPasswordModal(false);
        navigate('/lobby');
      }
    } catch (err: any) {
      console.error(err);
      const msg = err.response?.data?.message || 'Mật khẩu không chính xác.';
      if (msg.includes('100%') || msg.includes('tối đa')) {
        setShowPasswordModal(false);
        alert(msg);
        navigate(`/results/${selectedContest.id}`);
      } else {
        setPasswordJoinError(msg);
      }
    } finally {
      setPasswordJoinLoading(false);
    }
  };

  const handleStartVirtual = async (contest: PublicContest) => {
    if (!isAuthenticated || role !== 'STUDENT') {
      navigate('/login');
      return;
    }

    if (contest.hasPassword) {
      setSelectedContest(contest);
      setPasswordJoinType('virtual');
      setContestPassword('');
      setPasswordJoinError('');
      setShowPasswordModal(true);
    } else {
      if (window.confirm('Bạn có chắc chắn muốn tham gia ảo kỳ thi này không? Thời gian thi sẽ được đếm ngược giống như thi thật.')) {
        try {
          const res: any = await startVirtualContest(contest.id, undefined, true);
          if (res && typeof res === 'object' && res.redirectUrl) {
            navigate(res.redirectUrl);
          } else {
            navigate('/arena');
          }
        } catch (err: any) {
          const msg = err.response?.data?.message || 'Không thể bắt đầu làm bài ảo.';
          if (msg.includes('100%') || msg.includes('tối đa')) {
            alert(msg);
            navigate(`/results/${contest.id}`);
          } else {
            alert(msg);
          }
        }
      }
    }
  };

  const handleJoinOlympicPrompt = (contest: PublicContest) => {
    if (!isAuthenticated || role !== 'STUDENT') {
      navigate('/login');
      return;
    }

    setSelectedContest(contest);
    setPasswordJoinType('official');
    setContestPassword('');
    setPasswordJoinError('');
    setShowPasswordModal(true);
  };

  const handleShowHistory = async (problemId: string, problemTitle: string) => {
    setHistoryProblemId(problemId);
    setHistoryProblemTitle(problemTitle);
    setHistorySubmissions([]);
    setSelectedHistorySub(null);
    setShowHistoryModal(true);
    setHistoryLoading(true);

    try {
      const res = await api.get(`/problems/${problemId}/submissions`);
      setHistorySubmissions(res.data);
    } catch (err) {
      console.error('Failed to fetch history submissions:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleStartPractice = (problemId: string) => {
    navigate(`/practice/${problemId}?from=problems`);
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between bright-theme-bg text-stone-800 overflow-hidden font-sans grid-bg">
      <style>{`
        body, button, input, select, textarea, span, p, h1, h2, h3, h4, h5, h6, table, tr, th, td {
          font-family: 'Inter', sans-serif !important;
        }

        body {
          background-color: #f7f3eb !important;
          background-image: none !important;
        }

        .bright-theme-bg {
          background: linear-gradient(160deg, #f7f3eb 0%, #faedf5 35%, #e8f0fe 70%, #e9f7ee 100%) !important;
        }

        .light-glass-card {
          background: rgba(253, 251, 246, 0.75) !important;
          backdrop-filter: blur(24px) saturate(200%) !important;
          -webkit-backdrop-filter: blur(24px) saturate(200%) !important;
          border: 1px solid rgba(253, 251, 246, 0.85) !important;
          box-shadow: 0 16px 45px rgba(249, 115, 22, 0.05), 0 1px 3px rgba(0, 0, 0, 0.01) !important;
        }

        ::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        ::-webkit-scrollbar-track {
          background: transparent !important;
        }
        ::-webkit-scrollbar-thumb {
          background: rgba(120, 113, 108, 0.25) !important;
          border-radius: 9999px !important;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: rgba(249, 115, 22, 0.5) !important;
        }

        @keyframes floatY {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-14px); }
        }
        @keyframes tickerScroll {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }

        .animate-floatY { animation: floatY 4s ease-in-out infinite; }
        .animate-ticker { animation: tickerScroll 25s linear infinite; }

        .grid-bg {
          background-image: radial-gradient(rgba(249, 115, 22, 0.05) 1.5px, transparent 1.5px);
          background-size: 24px 24px;
        }
        
        .nav-cta {
          background: linear-gradient(135deg, #f97316, #dc2626);
          box-shadow: 0 4px 12px rgba(249, 115, 22, 0.25);
        }
        
        .tag {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          background: rgba(249, 115, 22, 0.08);
          border: 1px solid rgba(249, 115, 22, 0.25);
          border-radius: 50px;
          padding: 6px 16px;
          font-size: 11px;
          font-weight: 700;
          color: #c2410c;
          letter-spacing: 1.2px;
          text-transform: uppercase;
        }
        
        .tag-fire {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #f97316;
          animation: pulse2 1.2s infinite;
        }
        
        @keyframes pulse2 {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.12); }
        }
      `}</style>

      <div className="absolute top-[-10%] left-[-10%] w-[45%] h-[45%] rounded-full bg-orange-400/10 blur-[130px] select-none pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[45%] h-[45%] rounded-full bg-purple-400/10 blur-[130px] select-none pointer-events-none" />

      <HeaderNav
        activeTab={activeTab === 'home' ? 'home' : activeTab === 'problems' ? 'problems' : activeTab === 'contests' ? 'contests' : 'home'}
        onTabChange={(tab) => setActiveTab(tab)}
      />

      <main className={`flex-1 flex flex-col justify-center items-center px-4 pt-6 pb-8 z-10 mx-auto w-full transition-all duration-300 ${activeTab === 'problems' ? 'max-w-[1360px]' : activeTab === 'home' ? 'max-w-[1280px]' : 'max-w-6xl'
        }`}>
        {activeTab === 'home' && (
          <div className="w-full space-y-20 pt-4 pb-6 text-left">
            <div className="w-full grid lg:grid-cols-12 gap-10 items-center min-h-[72vh] pt-4">
              <div className="lg:col-span-6 space-y-7">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-500/10 border border-orange-500/25 text-orange-600 dark:text-orange-400 text-xs font-extrabold uppercase tracking-wider select-none shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-orange-500 animate-ping" />
                  Đấu Trường ICPC • IOI • Codeforces Arena
                </div>

                <div className="space-y-4">
                  <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] xl:text-[3rem] font-black tracking-tight text-stone-900 leading-[1.18] max-w-xl">
                    Đấu Trường <span className="bg-clip-text text-transparent bg-gradient-to-r from-orange-500 via-red-500 to-purple-600 font-black">Lập Trình</span> & Chinh Phục Thuật Toán
                  </h1>

                  <p className="text-stone-600 text-base sm:text-lg leading-relaxed max-w-xl font-medium">
                    Luyện tập hàng nghìn bài toán thuật toán. Thi đấu thời gian thực chuẩn ICPC & IOI. CodeAdapt AI phân tích lỗi sai và cá nhân hóa lộ trình tiến bộ.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    onClick={() => {
                      if (!isAuthenticated) navigate('/login');
                      else setActiveTab('problems');
                    }}
                    className="flex items-center gap-2 px-7 py-4 bg-gradient-to-r from-orange-500 via-red-500 to-purple-600 hover:opacity-95 active:scale-95 text-white font-extrabold text-sm rounded-2xl cursor-pointer shadow-lg shadow-orange-500/25 transition-all group"
                  >
                    <span>Bắt đầu luyện tập miễn phí</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>

                  <button
                    onClick={() => setActiveTab('problems')}
                    className="flex items-center gap-2 px-6 py-4 bg-white/80 hover:bg-white text-stone-800 font-bold text-sm rounded-2xl cursor-pointer border border-stone-250/80 shadow-2xs hover:shadow transition-all"
                  >
                    <Search className="w-4 h-4 text-stone-500" />
                    <span>Khám phá bài tập</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-3 text-xs font-bold text-stone-500 border-t border-stone-200/60">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>Judge tức thì &lt;100ms</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>CodeAdapt AI Advisor</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>Không cần cài đặt</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 relative flex justify-center items-center">
                <div className="absolute -inset-2 bg-gradient-to-r from-orange-500/20 via-purple-500/20 to-indigo-500/20 rounded-3xl blur-2xl opacity-60" />

                <div className={`relative w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden font-mono text-xs transition-colors duration-200 ${
                  ideTheme === 'dark' 
                    ? 'bg-stone-950 border border-stone-800 text-stone-200' 
                    : 'bg-white border border-stone-200 text-stone-900'
                }`}>
                  <div className={`flex items-center justify-between px-4 py-3 select-none transition-colors duration-200 ${
                    ideTheme === 'dark'
                      ? 'bg-stone-900/90 border-b border-stone-800'
                      : 'bg-stone-100/90 border-b border-stone-200'
                  }`}>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-rose-500/80" />
                      <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                      <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
                      <span className={`ml-2 font-bold text-[11px] flex items-center gap-1.5 ${
                        ideTheme === 'dark' ? 'text-stone-400' : 'text-stone-600'
                      }`}>
                        <Code2 className="w-3.5 h-3.5 text-orange-500" /> solution.cpp
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIdeTheme(prev => prev === 'dark' ? 'light' : 'dark')}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${
                          ideTheme === 'dark'
                            ? 'bg-stone-800 hover:bg-stone-700 text-amber-400 border-stone-700'
                            : 'bg-stone-200 hover:bg-stone-300 text-stone-800 border-stone-300'
                        }`}
                        title="Chuyển chế độ Sáng / Tối IDE"
                      >
                        {ideTheme === 'dark' ? (
                          <>
                            <Sun className="w-3 h-3 text-amber-400" />
                            <span>Sáng</span>
                          </>
                        ) : (
                          <>
                            <Moon className="w-3 h-3 text-indigo-600" />
                            <span>Tối</span>
                          </>
                        )}
                      </button>

                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        ideTheme === 'dark'
                          ? 'bg-stone-800 text-orange-400 border-stone-700'
                          : 'bg-stone-150 text-orange-600 border-stone-300'
                      }`}>
                        C++20 GCC 13.2
                      </span>
                    </div>
                  </div>

                  <div className={`px-4.5 pt-3.5 pb-4 md:px-5.5 md:pt-3.5 md:pb-4.5 leading-[1.65] font-mono text-[11.8px] tracking-wide space-y-1 select-text transition-colors duration-200 ${
                    ideTheme === 'dark' ? 'bg-stone-950/95 text-stone-200' : 'bg-[#fcfbf9] text-stone-900'
                  }`}>
                    <div>
                      <span className={ideTheme === 'dark' ? 'text-purple-400' : 'text-purple-700 font-bold'}>#include</span>{' '}
                      <span className={ideTheme === 'dark' ? 'text-emerald-400' : 'text-emerald-700'}>&lt;bits/stdc++.h&gt;</span>
                    </div>
                    <div>
                      <span className={ideTheme === 'dark' ? 'text-purple-400' : 'text-purple-700 font-bold'}>using namespace</span> std;
                    </div>
                    <div className={ideTheme === 'dark' ? 'text-stone-500' : 'text-stone-400 font-sans italic text-xs'}>
                    </div>
                    <div>
                      <span className={ideTheme === 'dark' ? 'text-blue-400' : 'text-blue-700 font-bold'}>int</span>{' '}
                      <span className={ideTheme === 'dark' ? 'text-yellow-400' : 'text-amber-700 font-bold'}>main</span>() &#123;
                    </div>
                    <div className="pl-5">
                      <span className={ideTheme === 'dark' ? 'text-blue-400' : 'text-blue-700 font-bold'}>int</span> n; cin &gt;&gt; n;
                    </div>
                    <div className="pl-5">
                      vector&lt;<span className={ideTheme === 'dark' ? 'text-blue-400' : 'text-blue-700 font-bold'}>long long</span>&gt; dp(n + 1, 0);
                    </div>
                    <div className="pl-5">
                      <span className={ideTheme === 'dark' ? 'text-purple-400' : 'text-purple-700 font-bold'}>for</span>(<span className={ideTheme === 'dark' ? 'text-blue-400' : 'text-blue-700 font-bold'}>int</span> i = 1; i &lt;= n; ++i) &#123;
                    </div>
                    <div className="pl-9">
                      dp[i] = dp[i-1] + i;
                    </div>
                    <div className="pl-5">&#125;</div>
                    <div className="pl-5">
                      cout &lt;&lt; dp[n] &lt;&lt; <span className={ideTheme === 'dark' ? 'text-emerald-400' : 'text-emerald-700'}>"\n"</span>;
                    </div>
                    <div className="pl-5">
                      <span className={ideTheme === 'dark' ? 'text-purple-400' : 'text-purple-700 font-bold'}>return</span>{' '}
                      <span className={ideTheme === 'dark' ? 'text-orange-400' : 'text-orange-600 font-bold'}>0</span>;
                    </div>
                    <div>&#125;</div>
                  </div>

                  <div className={`px-4 py-2.5 border-t flex items-center justify-between text-[11px] transition-colors duration-200 ${
                    ideTheme === 'dark'
                      ? 'bg-stone-900/90 border-stone-800'
                      : 'bg-stone-100/90 border-stone-200'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold animate-pulse">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        ACCEPTED (100/100)
                      </span>
                    </div>

                    <div className={`flex items-center gap-3 font-mono text-[10px] ${
                      ideTheme === 'dark' ? 'text-stone-400' : 'text-stone-600 font-bold'
                    }`}>
                      <span>⏱️ 18ms</span>
                      <span>💾 3.4 MB</span>
                      <span className="text-orange-600 dark:text-orange-400 font-bold">⚡ Rating +24</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="w-full space-y-6 pt-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full">
                <div className="bg-white/80 dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 text-center shadow-2xs hover:translate-y-[-2px] transition-all">
                  <div className="text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">
                    {stats.s1.toLocaleString()}+
                  </div>
                  <div className="text-xs font-bold text-stone-500 uppercase tracking-wider mt-1">Thí sinh thi đấu</div>
                </div>

                <div className="bg-white/80 dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 text-center shadow-2xs hover:translate-y-[-2px] transition-all">
                  <div className="text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">
                    {stats.s2.toLocaleString()}+
                  </div>
                  <div className="text-xs font-bold text-stone-500 uppercase tracking-wider mt-1">Bài toán kho thuật toán</div>
                </div>

                <div className="bg-white/80 dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 text-center shadow-2xs hover:translate-y-[-2px] transition-all">
                  <div className="text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">
                    {stats.s3.toLocaleString()}+
                  </div>
                  <div className="text-xs font-bold text-stone-500 uppercase tracking-wider mt-1">Cuộc thi đã tổ chức</div>
                </div>

                <div className="bg-white/80 dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 text-center shadow-2xs hover:translate-y-[-2px] transition-all">
                  <div className="text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">
                    {stats.s4.toLocaleString()}+
                  </div>
                  <div className="text-xs font-bold text-stone-500 uppercase tracking-wider mt-1">Trường & Tổ chức</div>
                </div>
              </div>

              <div className="flex flex-wrap justify-center items-center gap-6 py-3 text-xs font-bold text-stone-400 select-none">
                <span className="uppercase tracking-widest text-[10px] text-stone-400">Chuẩn định dạng:</span>
                <span className="px-3 py-1 bg-stone-200/50 rounded-full border border-stone-300/50">🏆 ICPC World Finals</span>
                <span className="px-3 py-1 bg-stone-200/50 rounded-full border border-stone-300/50">🥇 International Olympiad (IOI)</span>
                <span className="px-3 py-1 bg-stone-200/50 rounded-full border border-stone-300/50">⚡ Codeforces Standard</span>
                <span className="px-3 py-1 bg-stone-200/50 rounded-full border border-stone-300/50">🎯 AtCoder & LeetCode</span>
              </div>
            </div>

            <div className="w-full space-y-8 pt-6">
              <div className="text-center space-y-3 max-w-2xl mx-auto">
                <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
                  Vì Sao Chọn <span className="bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">CodeAdapt?</span>
                </h2>
                <p className="text-stone-600 text-sm font-medium">
                  Được thiết kế toàn diện nhằm mang lại trải nghiệm thi đấu và luyện tập thuật toán tốc độ cao, chính xác và thông minh.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[
                  {
                    icon: <Zap className="w-6 h-6 text-orange-500" />,
                    title: 'Judge Siêu Tốc <100ms',
                    desc: 'Hệ thống Sandbox Linux phân lập an toàn, trả kết quả chi tiết từng testcase trong vòng vài miligiây.',
                    color: 'bg-orange-50 border-orange-100 text-orange-600'
                  },
                  {
                    icon: <Shield className="w-6 h-6 text-emerald-500" />,
                    title: 'Chống Gian Lận AI',
                    desc: 'Thuật toán AI phát hiện trùng lặp mã nguồn (Plagiarism) và phát hiện bất thường chuyển tab thời gian thực.',
                    color: 'bg-emerald-50 border-emerald-100 text-emerald-600'
                  },
                  {
                    icon: <Bot className="w-6 h-6 text-indigo-500" />,
                    title: 'AI Advisor CodeAdapt',
                    desc: 'Phân tích lỗi sai logic, đề xuất hướng tối ưu thuật toán và chỉ ra các edge-case chưa đạt.',
                    color: 'bg-indigo-50 border-indigo-100 text-indigo-600'
                  },
                  {
                    icon: <BarChart3 className="w-6 h-6 text-blue-500" />,
                    title: 'Learning Analytics',
                    desc: 'Thống kê điểm mạnh, điểm yếu và mức độ thông thạo thuật toán cá nhân hóa trực quan.',
                    color: 'bg-blue-50 border-blue-100 text-blue-600'
                  },
                  {
                    icon: <Trophy className="w-6 h-6 text-amber-500" />,
                    title: 'Thi Đấu Chuẩn Quốc Tế',
                    desc: 'Hỗ trợ thể thức ICPC & IOI, Bảng xếp hạng Live Freeze, điểm Subtask và thi đấu ảo (Virtual Contest).',
                    color: 'bg-amber-50 border-amber-100 text-amber-600'
                  },
                  {
                    icon: <Network className="w-6 h-6 text-purple-500" />,
                    title: 'Đồ Thị Tri Thức Roadmap',
                    desc: 'Cấu trúc bài tập theo dạng đồ thị cây kỹ năng, giúp học viên tiến bộ theo lộ trình bài bản.',
                    color: 'bg-purple-50 border-purple-100 text-purple-600'
                  },
                ].map((feat, i) => (
                  <div key={i} className="bg-white/80 dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-6 shadow-2xs hover:shadow-lg hover:border-orange-500/40 hover:-translate-y-1 transition-all cursor-default space-y-3">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${feat.color}`}>
                      {feat.icon}
                    </div>
                    <h3 className="font-extrabold text-base text-stone-900">{feat.title}</h3>
                    <p className="text-xs text-stone-500 leading-relaxed font-medium">{feat.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="w-full space-y-6 pt-6">
              <div className="text-center space-y-3 max-w-2xl mx-auto">
                <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
                  Trải Nghiệm Nền Tảng <span className="bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">Trực Quan</span>
                </h2>
                <p className="text-stone-600 text-sm font-medium">
                  Từ việc viết code, chấm bài tự động đến nhận phản hồi từ AI CodeAdapt và thăng hạng Rating.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 bg-white/70 dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800 rounded-2xl max-w-4xl mx-auto w-full shadow-2xs backdrop-blur-md">
                {[
                  { id: 'editor', label: '1. Trình soạn thảo IDE' },
                  { id: 'judge', label: '2. Chấm bài Realtime 100ms' },
                  { id: 'leaderboard', label: '3. Bảng xếp hạng Live' },
                  { id: 'ai', label: '4. CodeAdapt AI Feedback' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveShowcaseTab(tab.id as any)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer text-center truncate ${
                      activeShowcaseTab === tab.id
                        ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white shadow-md shadow-orange-500/25 border-none'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 hover:bg-stone-100/70 dark:hover:bg-stone-800/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="bg-white/90 dark:bg-stone-900/90 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-6 md:p-8 shadow-xl max-w-4xl mx-auto min-h-[280px] flex items-center justify-center">
                {activeShowcaseTab === 'editor' && (
                  <div className="w-full space-y-4 animate-in fade-in duration-200">
                    <div className="flex justify-between items-center pb-3 border-b border-stone-200 dark:border-stone-800">
                      <div className="flex items-center gap-2 font-bold text-xs text-stone-800">
                        <Terminal className="w-4 h-4 text-orange-500" /> Monaco Editor Pro
                      </div>
                      <span className="text-xs font-mono text-stone-500">Language: C++, Python 3, Java, Rust</span>
                    </div>
                    <div className="p-4 bg-stone-950 text-stone-200 rounded-2xl font-mono text-xs leading-relaxed">
                      <p><span className="text-purple-400">def</span> <span className="text-yellow-400">solve_problem</span>(n, arr):</p>
                      <p className="pl-4">dp = [<span className="text-orange-400">0</span>] * (n + <span className="text-orange-400">1</span>)</p>
                      <p className="pl-4"><span className="text-purple-400">for</span> i <span className="text-purple-400">in</span> range(<span className="text-orange-400">1</span>, n + <span className="text-orange-400">1</span>):</p>
                      <p className="pl-8">dp[i] = max(dp[i-<span className="text-orange-400">1</span>], arr[i-<span className="text-orange-400">1</span>] + dp[i-<span className="text-orange-400">2</span>])</p>
                      <p className="pl-4"><span className="text-purple-400">return</span> dp[n]</p>
                    </div>
                  </div>
                )}

                {activeShowcaseTab === 'judge' && (
                  <div className="w-full space-y-4 animate-in fade-in duration-200 text-center">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-50 text-emerald-700 font-extrabold text-xs border border-emerald-200 shadow-2xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      Tất cả 20 Testcases ĐẠT THUẬT TOÁN (ACCEPTED 100/100)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono pt-2">
                      <div className="p-3 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200">Testcase 1..5: 12ms ✓</div>
                      <div className="p-3 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200">Testcase 6..10: 16ms ✓</div>
                      <div className="p-3 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200">Testcase 11..15: 14ms ✓</div>
                      <div className="p-3 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200">Testcase 16..20: 18ms ✓</div>
                    </div>
                  </div>
                )}

                {activeShowcaseTab === 'leaderboard' && (
                  <div className="w-full space-y-3 animate-in fade-in duration-200">
                    <div className="flex justify-between items-center font-bold text-xs border-b border-stone-200 dark:border-stone-800 pb-2.5">
                      <span className="text-stone-900 dark:text-stone-100 font-extrabold text-sm flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-amber-500" /> Bảng Xếp hạng
                      </span>
                      <span className="text-[11px] font-medium text-stone-400 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                        Cập nhật liên tục
                      </span>
                    </div>

                    <div className="grid grid-cols-12 items-center px-4 py-1.5 text-[11px] font-extrabold text-stone-400 uppercase tracking-wider select-none border-b border-stone-150 dark:border-stone-800">
                      <div className="col-span-6 text-left">Thí sinh</div>
                      <div className="col-span-3 text-center">Bài đã giải</div>
                      <div className="col-span-3 text-right">Độ chính xác</div>
                    </div>

                    {leaderboardLoading ? (
                      <div className="py-8 text-center text-xs font-bold text-stone-400 animate-pulse">
                        Đang đồng bộ dữ liệu Bảng xếp hạng Realtime...
                      </div>
                    ) : (
                      (liveLeaderboard.length > 0 ? liveLeaderboard : [
                        { rank: 1, name: 'Nguyễn Văn Quang', solvedCount: 12, totalAttempts: 12 },
                        { rank: 2, name: 'Trần Minh Nam', solvedCount: 11, totalAttempts: 13 },
                        { rank: 3, name: 'Lê Hoàng Anh', solvedCount: 10, totalAttempts: 14 },
                      ]).map((row, idx) => {
                        const rankNum = row.rank || idx + 1;
                        const rankMedal = rankNum === 1 ? '🥇 #1' : rankNum === 2 ? '🥈 #2' : rankNum === 3 ? '🥉 #3' : `#${rankNum}`;
                        const solvedText = row.solvedCount !== undefined ? `${row.solvedCount} Bài` : `${row.solved || '10'} Bài`;
                        
                        let accuracyText = '100%';
                        if (row.totalAttempts && row.totalAttempts > 0) {
                          accuracyText = `${Math.round((row.solvedCount / row.totalAttempts) * 100)}%`;
                        } else if (row.solvedCount !== undefined) {
                          accuracyText = row.solvedCount > 10 ? '100%' : row.solvedCount > 5 ? '88%' : row.solvedCount > 0 ? '75%' : '0%';
                        } else {
                          accuracyText = rankNum === 1 ? '96%' : rankNum === 2 ? '88%' : '82%';
                        }

                        return (
                          <div
                            key={row.id || idx}
                            className="grid grid-cols-12 items-center px-4 py-3 rounded-xl bg-stone-50/80 dark:bg-stone-800/80 hover:bg-orange-50/30 transition-colors text-xs font-bold gap-2 border border-stone-150 dark:border-stone-750"
                          >
                            <div className="col-span-6 flex items-center gap-2.5 truncate text-left min-w-0">
                              <span className="font-mono text-xs text-orange-600 shrink-0">{rankMedal}</span>
                              <span className="text-stone-900 dark:text-stone-100 font-extrabold truncate">{row.name}</span>
                            </div>

                            <div className="col-span-3 text-center font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                              {solvedText}
                            </div>

                            <div className="col-span-3 text-right font-mono font-extrabold text-purple-600 dark:text-purple-400 truncate">
                              {accuracyText}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {activeShowcaseTab === 'ai' && (
                  <div className="w-full space-y-3 animate-in fade-in duration-200 text-left">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-600 bg-indigo-50 p-3 rounded-2xl border border-indigo-100">
                      <Bot className="w-4 h-4" /> AI CodeAdapt Phân Tích & Gợi Ý Tối Ưu
                    </div>
                    <p className="text-xs text-stone-600 leading-relaxed font-medium p-3 bg-stone-50 rounded-2xl border border-stone-200">
                      💡 Thuật toán của bạn đạt độ phức tạp <strong>O(N²)</strong>. AI gợi ý chuyển sang sử dụng <strong>Con trỏ đôi (Two Pointers)</strong> hoặc <strong>Binary Search</strong> để tối ưu độ phức tạp về <strong>O(N log N)</strong> nhằm tránh Time Limit Exceeded trên dữ liệu lớn!
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="w-full space-y-8 pt-6">
              <div className="text-center space-y-3 max-w-2xl mx-auto">
                <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
                  Ôn Luyện Theo <span className="bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">Chủ Đề Thuật Toán</span>
                </h2>
                <p className="text-stone-600 text-sm font-medium">
                  Rèn luyện kỹ năng giải thuật theo từng dạng bài từ cơ bản tới nâng cao.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {[
                  { title: 'Mảng & Chuỗi (Arrays & Strings)', count: '320 Bài tập', diff: '★★☆☆☆', desc: 'Con trỏ đôi, Prefix Sum, Sliding Window' },
                  { title: 'Quy Hoạch Động (Dynamic Programming)', count: '280 Bài tập', diff: '★★★★★', desc: 'Knapsack, Bitmask DP, Tree DP, Digit DP' },
                  { title: 'Đồ Thị (Graph Theory)', count: '240 Bài tập', diff: '★★★★☆', desc: 'BFS, DFS, Dijkstra, Tarjan, Flow' },
                  { title: 'Cây Dữ Liệu (Trees & Segment Tree)', count: '180 Bài tập', diff: '★★★★★', desc: 'LCA, Segment Tree, Fenwick BIT' },
                  { title: 'Tham Lam & Nhị Phân (Greedy & BS)', count: '210 Bài tập', diff: '★★★☆☆', desc: 'Binary Search on Answer, Fractional Knapsack' },
                  { title: 'Số Học & Toán (Number Theory)', count: '160 Bài tập', diff: '★★★★☆', desc: 'GCD, Sieve, Modular Arithmetic, FFT' },
                ].map((topic, idx) => (
                  <div key={idx} className="bg-white/80 dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-6 shadow-2xs hover:shadow-md hover:border-orange-500/40 transition-all space-y-3 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 font-extrabold border border-orange-200">
                          {topic.count}
                        </span>
                        <span className="text-amber-500 font-bold">{topic.diff}</span>
                      </div>
                      <h3 className="font-extrabold text-base text-stone-900">{topic.title}</h3>
                      <p className="text-xs text-stone-500 font-medium">{topic.desc}</p>
                    </div>

                    <button
                      onClick={() => setActiveTab('problems')}
                      className="flex items-center gap-1 text-xs font-extrabold text-orange-600 hover:text-orange-700 cursor-pointer pt-2 group"
                    >
                      <span>Luyện tập ngay</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="w-full space-y-8 pt-6">
              <div className="text-center space-y-3 max-w-2xl mx-auto">
                <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
                  Lịch Thi Đấu <span className="bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">Đang & Sắp Khởi Tranh</span>
                </h2>
                <p className="text-stone-600 text-sm font-medium">
                  Tham gia các kỳ thi ICPC, Olympic Tin học và kỳ thi mở rộng hàng tuần.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {contestsLoading ? (
                  <div className="col-span-3 py-12 text-center text-xs font-bold text-stone-400 animate-pulse">
                    Đang truy vấn lịch thi đấu Realtime từ hệ thống...
                  </div>
                ) : displayContests.length === 0 ? (
                  <div className="col-span-3 py-10 px-6 bg-white/80 border border-stone-200 rounded-3xl text-center text-xs text-stone-500 font-semibold italic">
                    Chưa có kỳ thi Olympic nào được công khai trên hệ thống. Ban tổ chức đang chuẩn bị các giải đấu tiếp theo!
                  </div>
                ) : (
                  displayContests.map((c) => {
                    const isActive = c.status === 'ACTIVE';
                    const isCompleted = c.status === 'COMPLETED';

                    const statusBadge = isActive
                      ? 'ĐANG THI ĐẤU'
                      : isCompleted
                      ? 'ĐÃ KẾT THÚC'
                      : 'SẮP KHỞI TRANH';

                    const statusStyle = isActive
                      ? 'bg-rose-50 text-rose-600 border-rose-200 animate-pulse'
                      : isCompleted
                      ? 'bg-stone-100 text-stone-500 border-stone-250'
                      : 'bg-emerald-50 text-emerald-600 border-emerald-200';

                    const modeText = (c as any).mode || (c.isOlympic ? 'IOI Mode' : 'ICPC Mode');

                    const timeText = isActive
                      ? `Đang diễn ra • Kết thúc: ${new Date(c.endTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
                      : isCompleted
                      ? `Đã kết thúc: ${new Date(c.endTime).toLocaleDateString('vi-VN')}`
                      : `Khởi tranh: ${new Date(c.startTime).toLocaleDateString('vi-VN')} • ${new Date(c.startTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;

                    return (
                      <div key={c.id} className="bg-white/90 dark:bg-stone-900/90 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-6 shadow-2xs space-y-4 flex flex-col justify-between hover:shadow-md transition-all">
                        <div className="space-y-2.5 text-left">
                          <div className="flex justify-between items-center">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${statusStyle}`}>
                              {statusBadge}
                            </span>
                            <span className="text-[11px] font-bold text-stone-400 font-mono">{modeText}</span>
                          </div>
                          <h3 className="font-extrabold text-base text-stone-900 truncate" title={c.title}>{c.title}</h3>
                          <p className="text-xs text-stone-500 font-medium flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                            <span className="truncate">{timeText}</span>
                          </p>
                        </div>

                        <button
                          onClick={() => {
                            if (isActive) {
                              setSelectedContest(c);
                              setPasswordJoinType('official');
                              setContestPassword('');
                              setShowPasswordModal(true);
                            } else if (isCompleted) {
                              navigate(`/results/${c.id}`);
                            } else {
                              setActiveTab('contests');
                            }
                          }}
                          className={`w-full py-2.5 font-extrabold text-xs rounded-xl cursor-pointer transition-all active:scale-95 shadow-2xs ${
                            isActive
                              ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white hover:opacity-95'
                              : isCompleted
                              ? 'bg-stone-150 text-stone-700 hover:bg-stone-200'
                              : 'bg-stone-900 text-white hover:bg-stone-800'
                          }`}
                        >
                          {isActive ? 'Vào thi đấu ngay' : isCompleted ? 'Xem kết quả' : 'Xem thông tin kỳ thi'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="max-w-2xl mx-auto pt-4">
                <div className="relative light-glass-card rounded-3xl p-6 md:p-8 border border-stone-200/80 shadow-lg">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-stone-900 font-black text-sm uppercase tracking-wide">
                        Tham Gia Cuộc Thi Bằng Mã Cá Nhân
                      </h3>
                      <p className="text-xs text-stone-500 font-medium">
                        Dành cho thí sinh được cấp Mã dự thi 12 ký tự trực tiếp từ Giáo viên / Ban tổ chức
                      </p>
                    </div>
                  </div>

                  {joinErrorMessage && (
                    <div className="p-3 mb-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs font-bold text-center">
                      {joinErrorMessage}
                    </div>
                  )}

                  <form onSubmit={handleJoin} className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      required
                      placeholder="NHẬP MÃ: ABCD1234EF56"
                      value={joinCode}
                      onChange={handleInputChange}
                      className="flex-1 py-3.5 px-4 text-center sm:text-left bg-white border border-stone-300 focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 rounded-2xl outline-none text-stone-900 font-mono text-lg tracking-widest uppercase placeholder-stone-400 placeholder:text-xs placeholder:tracking-normal placeholder:font-sans"
                    />
                    <button
                      type="submit"
                      disabled={isJoinLoading || joinCode.length !== 12}
                      className="px-7 py-3.5 bg-gradient-to-r from-orange-500 via-red-500 to-purple-600 hover:opacity-95 disabled:opacity-40 text-white font-extrabold text-xs rounded-2xl flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all uppercase tracking-wider shrink-0"
                    >
                      {isJoinLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Vào Phòng Thi</span>}
                    </button>
                  </form>
                </div>
              </div>
            </div>

            <div className="w-full space-y-8 pt-6">
              <div className="text-center space-y-3 max-w-2xl mx-auto">
                <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
                  Vinh Danh <span className="bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">Top Coders</span>
                </h2>
                <p className="text-stone-600 text-sm font-medium">
                  Những cao thủ lập trình có điểm Rating và số bài giải xuất sắc nhất tháng.
                </p>
              </div>

              <div className="bg-white/90 dark:bg-stone-900/90 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-6 shadow-xl max-w-4xl mx-auto space-y-3">
                {leaderboardLoading ? (
                  <div className="py-12 text-center text-xs font-bold text-stone-400 animate-pulse">
                    Đang đồng bộ danh sách Top Coders Realtime...
                  </div>
                ) : (
                  (liveLeaderboard.length > 0 ? liveLeaderboard.slice(0, 5) : [
                    { rank: 1, name: 'Nguyễn Văn Quang', solvedCount: 12, totalAttempts: 12, sbd: 'HS001' },
                    { rank: 2, name: 'Trần Minh Nam', solvedCount: 11, totalAttempts: 13, sbd: 'HS002' },
                    { rank: 3, name: 'Lê Hoàng Anh', solvedCount: 10, totalAttempts: 14, sbd: 'HS003' },
                    { rank: 4, name: 'Phạm Đức Mạnh', solvedCount: 9, totalAttempts: 15, sbd: 'HS004' },
                    { rank: 5, name: 'Bùi Thanh Thảo', solvedCount: 8, totalAttempts: 12, sbd: 'HS005' },
                  ]).map((coder, idx) => {
                    const rankNum = coder.rank || idx + 1;
                    const rankTag = rankNum === 1 ? '🥇 #1' : rankNum === 2 ? '🥈 #2' : rankNum === 3 ? '🥉 #3' : `#${rankNum}`;
                    const avatarBg = rankNum === 1 ? 'bg-amber-100 text-amber-700 border border-amber-300' : rankNum === 2 ? 'bg-slate-150 text-slate-700 border border-slate-300' : rankNum === 3 ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-stone-100 text-stone-700 border border-stone-200';

                    let accuracyText = '100%';
                    if (coder.totalAttempts && coder.totalAttempts > 0) {
                      accuracyText = `${Math.round((coder.solvedCount / coder.totalAttempts) * 100)}%`;
                    } else if (coder.solvedCount !== undefined) {
                      accuracyText = coder.solvedCount > 10 ? '100%' : coder.solvedCount > 5 ? '88%' : coder.solvedCount > 0 ? '75%' : '0%';
                    } else {
                      accuracyText = rankNum === 1 ? '96%' : rankNum === 2 ? '88%' : '82%';
                    }

                    return (
                      <div key={coder.id || idx} className="flex justify-between items-center p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 hover:bg-orange-50/30 transition-colors">
                        <div className="flex items-center gap-3.5 min-w-0 text-left">
                          <span className="font-mono font-black text-sm text-orange-600 shrink-0 w-9 text-center">{rankTag}</span>
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${avatarBg}`}>
                            {coder.name ? coder.name.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div className="truncate">
                            <div className="font-extrabold text-stone-900 dark:text-stone-100 text-xs truncate">{coder.name}</div>
                            <div className="text-[10px] text-stone-400 font-bold uppercase font-mono mt-0.5">ID: {coder.sbd || 'CHƯA CÓ'}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-6 text-xs font-mono shrink-0">
                          <span className="text-emerald-600 font-extrabold">{coder.solvedCount !== undefined ? coder.solvedCount : coder.solved || 0} bài AC</span>
                          <span className="font-black text-purple-600 dark:text-purple-400">Độ chính xác: {accuracyText}</span>
                        </div>
                      </div>
                    );
                  })
                )}

                <div className="pt-3 text-center">
                  <button
                    onClick={() => navigate('/leaderboard')}
                    className="inline-flex items-center gap-2 text-xs font-extrabold text-orange-600 hover:text-orange-700 cursor-pointer"
                  >
                    <span>Xem toàn bộ Bảng xếp hạng</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="w-full space-y-8 pt-6">
              <div className="text-center space-y-3 max-w-2xl mx-auto">
                <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
                  Hành Trình <span className="bg-clip-text text-transparent bg-gradient-to-r from-orange-500 to-purple-600">Tiến Bộ Cùng AI CodeAdapt</span>
                </h2>
                <p className="text-stone-600 text-sm font-medium">
                  Quy trình 5 bước cá nhân hóa giúp bạn bứt phá trình độ lập trình thuật toán.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
                {[
                  { step: '01', title: 'Giải bài & Nộp code', desc: 'Viết code trên Monaco IDE hoặc tải file nộp bài.' },
                  { step: '02', title: 'Chấm tự động <100ms', desc: 'Nhận kết quả testcase chi tiết tức thời.' },
                  { step: '03', title: 'AI Phân tích lỗi sai', desc: 'Chỉ rõ vị trí lỗi logic, Time Limit & Memory.' },
                  { step: '04', title: 'Cá nhân hóa Lộ trình', desc: 'Gợi ý bài tập vừa sức dựa trên đồ thị tri thức.' },
                  { step: '05', title: 'Thăng hạng Rating', desc: 'Ghi danh trên Bảng xếp hạng và nhận chứng nhận.' },
                ].map((s, idx) => (
                  <div key={idx} className="bg-white/80 dark:bg-stone-900/80 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-2 relative">
                    <span className="text-2xl font-black text-orange-500/40 font-mono block">{s.step}</span>
                    <h3 className="font-extrabold text-sm text-stone-900">{s.title}</h3>
                    <p className="text-[11px] text-stone-500 leading-relaxed font-medium">{s.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="w-full pt-10">
              <div className="relative rounded-3xl p-10 md:p-14 bg-gradient-to-r from-orange-500 via-red-500 to-purple-600 text-white text-center shadow-2xl overflow-hidden">
                <div className="relative z-10 max-w-2xl mx-auto space-y-6">
                  <h2 className="text-3xl md:text-5xl font-black tracking-tight leading-tight">
                    Sẵn Sàng Chinh Phục Đỉnh Cao Thuật Toán?
                  </h2>
                  <p className="text-white/90 text-sm md:text-base font-medium">
                    Tham gia cùng hàng chục nghìn lập trình viên trên cả nước ngay hôm nay. Đăng ký hoàn toàn miễn phí.
                  </p>
                  <div className="pt-2">
                    <button
                      onClick={() => navigate('/login')}
                      className="px-8 py-4 bg-white hover:bg-stone-100 text-stone-900 font-black text-sm rounded-2xl cursor-pointer shadow-xl hover:scale-105 active:scale-95 transition-all"
                    >
                      Bắt đầu luyện tập miễn phí ngay
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <footer className="w-full border-t border-stone-200/80 pt-10 pb-6 text-xs text-stone-500 space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-left">
                <div className="space-y-3">
                  <div className="font-black text-stone-900 text-sm tracking-wider">CodeAdapt</div>
                  <p className="text-stone-500 leading-relaxed">Nền tảng thi đấu lập trình ICPC, IOI & Hệ thống cá nhân hóa học tập AI CodeAdapt.</p>
                </div>
                <div className="space-y-2">
                  <div className="font-extrabold text-stone-900">Học tập & Luyện tập</div>
                  <div className="cursor-pointer hover:text-orange-600" onClick={() => setActiveTab('problems')}>Kho bài tập</div>
                  <div className="cursor-pointer hover:text-orange-600" onClick={() => navigate('/roadmap')}>Đồ thị tri thức</div>
                  <div className="cursor-pointer hover:text-orange-600" onClick={() => navigate('/leaderboard')}>Bảng xếp hạng</div>
                </div>
                <div className="space-y-2">
                  <div className="font-extrabold text-stone-900">Thi đấu ICPC</div>
                  <div className="cursor-pointer hover:text-orange-600" onClick={() => setActiveTab('contests')}>Các kỳ thi</div>
                  <div className="cursor-pointer hover:text-orange-600" onClick={() => setActiveTab('contests')}>Virtual Contests</div>
                  <div className="cursor-pointer hover:text-orange-600" onClick={() => navigate('/groups')}>Tổ chức / Trường</div>
                </div>
                <div className="space-y-2">
                  <div className="font-extrabold text-stone-900">Hỗ trợ & Cộng đồng</div>
                  <div className="cursor-pointer hover:text-orange-600">Tài liệu API</div>
                  <div className="cursor-pointer hover:text-orange-600">Hướng dẫn thi đấu</div>
                  <div className="cursor-pointer hover:text-orange-600">Quy định bảo mật</div>
                </div>
              </div>

              <div className="pt-6 border-t border-stone-200/60 flex flex-col sm:flex-row justify-between items-center gap-4">
                <span>© 2026 Arena Programming System & CodeAdapt AI. Bảo lưu mọi quyền.</span>
                <div className="flex items-center gap-4 text-stone-400">
                  <Globe className="w-4 h-4 hover:text-stone-700 cursor-pointer" />
                  <svg className="w-4 h-4 hover:text-stone-700 cursor-pointer fill-current" viewBox="0 0 24 24">
                    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                  </svg>
                </div>
              </div>
            </footer>
          </div>
        )}

        {activeTab === 'problems' && (
          <div className="w-full space-y-6 animate-fade-in text-left">
            <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
              <div>
                <h2 className="text-2xl font-black text-stone-900">Kho Bài Tập Luyện Tập</h2>
                <p className="text-stone-500 text-xs mt-1">Luyện giải thuật toán với hệ thống chấm sandbox bảo mật và trực quan.</p>
              </div>

              <button
                onClick={() => { fetchPublicProblems(); fetchRecommendations(); }}
                className="flex items-center gap-1.5 px-3.5 py-2 border border-stone-300 hover:border-orange-500 hover:text-orange-600 bg-white/70 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-sm"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${problemsLoading || recommendationsLoading ? 'animate-spin' : ''}`} />
                LÀM MỚI
              </button>
            </div>

            {isAuthenticated && role === 'STUDENT' && learningInsights.filter((ins: any, idx: number) => !closedInsights[ins.title || idx]).length > 0 && (
              <div className="max-w-3xl mx-auto w-full space-y-3 mb-6 animate-in slide-in-from-top duration-300">
                {learningInsights.map((insight: any, index: number) => {
                  const key = insight.title || index;
                  if (closedInsights[key]) return null;
                  if (insight.type === 'struggling' || insight.type === 'foundation_gap') {
                    return (
                      <div
                        key={`insight-${index}`}
                        className="relative border-2 border-orange-200 bg-white/95 backdrop-blur-md p-5 rounded-2xl shadow-xl text-left flex items-start gap-4 transition-all duration-300 hover:shadow-orange-500/5"
                        style={{
                          background: 'linear-gradient(135deg, #fffbf5 0%, #fff 100%)'
                        }}
                      >
                        <div className="w-10 h-10 rounded-xl bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-650 shrink-0 mt-0.5 animate-pulse">
                          <AlertCircle className="w-5.5 h-5.5 animate-bounce" />
                        </div>
                        <div className="space-y-1.5 flex-1 pr-6">
                          <h4 className="font-extrabold text-[13px] text-orange-950 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                            <span>{insight.title}</span>
                            <span className="text-[9px] font-bold text-orange-600 bg-orange-100 px-2 py-0.5 rounded-full uppercase">AI Mentor Cảnh Báo</span>
                          </h4>
                          <p className="text-[12.5px] text-stone-750 font-semibold leading-relaxed font-sans">
                            {insight.message}
                          </p>
                        </div>
                        <button
                          onClick={() => handleCloseInsight(String(key))}
                          className="absolute top-4 right-4 p-1 rounded-lg hover:bg-stone-100 text-stone-450 hover:text-stone-700 transition-colors border-none cursor-pointer"
                          title="Tắt cảnh báo"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            )}

            <div className="grid lg:grid-cols-12 gap-6 items-start w-full">
              <div className="lg:col-span-9 space-y-4">

                <div className="flex flex-col sm:flex-row gap-3 items-center bg-white border border-stone-200 p-3 rounded-2xl shadow-sm w-full">
                  <div className="relative flex-1 w-full">
                    <input
                      type="text"
                      placeholder="Tìm kiếm bài tập..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-[#fdfcf9] border border-stone-200 focus:border-stone-400 rounded-xl outline-none text-xs text-stone-800 transition-all placeholder-stone-400 focus:ring-2 focus:ring-orange-500/10"
                    />
                    <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-stone-450" />
                  </div>

                  <div className="w-full sm:w-44">
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="w-full px-3 py-2 bg-[#fdfcf9] border border-stone-200 focus:border-stone-400 rounded-xl outline-none text-xs font-semibold text-stone-700 transition-all cursor-pointer"
                    >
                      <option value="">Tất cả chủ đề</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div className="w-full sm:w-40">
                    <select
                      value={selectedDifficulty}
                      onChange={(e) => setSelectedDifficulty(e.target.value)}
                      className="w-full px-3 py-2 bg-[#fdfcf9] border border-stone-200 focus:border-stone-400 rounded-xl outline-none text-xs font-semibold text-stone-700 transition-all cursor-pointer"
                    >
                      <option value="">Tất cả mức độ</option>
                      <option value="easy">{"Dễ (<= 2.0★)"}</option>
                      <option value="medium">Trung bình (2.1 - 3.5★)</option>
                      <option value="hard">{"Khó (>= 4.0★)"}</option>
                    </select>
                  </div>

                  <button
                    onClick={fetchPublicProblems}
                    className="w-full sm:w-28 py-2 border border-stone-300 hover:border-stone-550 rounded-xl bg-white hover:bg-stone-50 text-stone-850 font-black text-xs transition-all active:scale-95 cursor-pointer text-center"
                  >
                    Lọc bài
                  </button>
                </div>

                <div className="w-full bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden min-h-[380px] flex flex-col justify-between p-4">
                  <div className="overflow-x-auto">
                    {problemsLoading ? (
                      <div className="flex flex-col items-center justify-center py-20 text-stone-400 space-y-3">
                        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                        <p className="text-xs font-bold uppercase tracking-wide">Đang tải danh sách bài tập...</p>
                      </div>
                    ) : (() => {
                      const filteredProblems = problems.filter(prob => {
                        if ((prob as any).problemType === 'SQL' || (prob.category || '').toUpperCase().includes('SQL')) return false;
                        if (!selectedDifficulty) return true;
                        const pts = Number(prob.points) || 1.0;
                        if (selectedDifficulty === 'easy') return pts <= 2.0;
                        if (selectedDifficulty === 'medium') return pts > 2.0 && pts <= 3.5;
                        if (selectedDifficulty === 'hard') return pts >= 4.0;
                        return true;
                      });

                      const totalCount = filteredProblems.length;
                      const paginatedProblems = filteredProblems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

                      if (totalCount === 0) {
                        return (
                          <div className="text-center py-20 text-stone-450 text-xs italic">
                            Không tìm thấy bài tập nào phù hợp với bộ lọc hiện tại.
                          </div>
                        );
                      }

                      return (
                        <>
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-stone-200 text-stone-400 font-bold uppercase tracking-wider text-[11px]">
                                {isAuthenticated && role === 'STUDENT' && <th className="py-3 px-3 text-center w-12 shrink-0">Đạt</th>}
                                <th className="py-3 px-3">Tên bài toán</th>
                                <th className="py-3 px-3 text-left w-28 shrink-0">Phân loại</th>
                                <th className="py-3 px-3 text-center w-28 shrink-0">Tỷ lệ AC</th>
                                <th className="py-3 px-3 text-center w-28 shrink-0">Tổng số bài</th>
                                <th className="py-3 px-3 text-right w-56 shrink-0 pr-6">Hành động</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-100">
                              {paginatedProblems.map((prob) => {
                                const catParts = (prob.category || 'Chưa phân loại').split(/[;,|]+/).map(c => c.trim()).filter(Boolean);
                                const firstCat = catParts[0] || 'Chưa phân loại';

                                return (
                                  <tr
                                    key={prob.id}
                                    className={`transition-colors ${prob.isSolved
                                        ? 'bg-[#fdfcf7]/60 hover:bg-[#fdfcf7]'
                                        : 'bg-white hover:bg-stone-50/40'
                                      }`}
                                  >
                                    {isAuthenticated && role === 'STUDENT' && (
                                      <td className="py-3.5 px-3 text-center w-12 shrink-0">
                                        {prob.isSolved ? (
                                          <div className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-300 flex items-center justify-center text-emerald-600 mx-auto" title="Đã giải quyết thành công">
                                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                                          </div>
                                        ) : (
                                          <span className="text-stone-300 font-mono font-medium text-[11.5px]">-</span>
                                        )}
                                      </td>
                                    )}
                                    <td className="py-3.5 px-3 pr-4 font-bold text-[12.5px] text-stone-900 text-left min-w-0">
                                      <button
                                        onClick={() => handleStartPractice(prob.id)}
                                        className="hover:text-orange-600 text-left hover:underline cursor-pointer transition-colors block leading-snug"
                                        title={prob.title}
                                      >
                                        {prob.title}
                                      </button>
                                    </td>
                                    <td className="py-3.5 px-3 w-28 shrink-0 text-left">
                                      <span
                                        title={prob.category}
                                        className="px-2 py-0.5 bg-stone-100 border border-stone-200 text-stone-600 rounded-md font-semibold text-[10.5px] inline-block truncate max-w-[96px]"
                                      >
                                        {firstCat}
                                      </span>
                                    </td>
                                    <td className="py-3.5 px-3 text-center w-28 shrink-0 whitespace-nowrap">
                                      <div className="flex flex-col items-center justify-center gap-1">
                                        <span className="font-extrabold text-[11.5px] text-stone-850">{prob.acRate}</span>
                                        <div className="w-16 h-1 bg-stone-100 rounded-full overflow-hidden">
                                          <div
                                            className="h-full bg-emerald-500 rounded-full"
                                            style={{ width: prob.acRate }}
                                          />
                                        </div>
                                      </div>
                                    </td>
                                    <td className="py-3.5 px-3 text-center w-28 shrink-0 whitespace-nowrap font-mono text-[11.5px] font-bold text-stone-600">
                                      {prob.acCount}
                                    </td>
                                    <td className="py-3.5 px-3 text-right w-56 shrink-0 pr-6">
                                      <div className="flex gap-2 justify-end">
                                        {isAuthenticated && role === 'STUDENT' && prob.isAttempted && (
                                          <button
                                            onClick={() => handleShowHistory(prob.id, prob.title)}
                                            className="w-[84px] py-1.5 border border-stone-300 hover:border-stone-850 hover:bg-stone-100 text-stone-700 rounded-xl font-bold transition-all active:scale-95 cursor-pointer text-[10.5px] flex items-center justify-center whitespace-nowrap"
                                          >
                                            Lịch sử
                                          </button>
                                        )}
                                        <button
                                          onClick={() => handleStartPractice(prob.id)}
                                          className="w-[84px] py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold transition-all active:scale-95 hover:scale-[1.02] shadow-sm cursor-pointer text-[10.5px] flex items-center justify-center gap-1 whitespace-nowrap"
                                        >
                                          Luyện tập
                                          <Play className="w-2.5 h-2.5 fill-white stroke-none" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>

                          {Math.ceil(totalCount / pageSize) > 1 && (
                            <div className="flex justify-between items-center mt-6 pt-4 border-t border-stone-200/60">
                              <span className="text-[10px] text-stone-400 font-semibold uppercase">
                                Hiển thị {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, totalCount)} của {totalCount} bài tập
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                  disabled={currentPage === 1}
                                  className="px-2.5 py-1.5 bg-stone-900 hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-400 text-white rounded-md text-[10px] font-bold transition-all cursor-pointer disabled:cursor-not-allowed"
                                >
                                  « Trước
                                </button>
                                {(() => {
                                  const totalPages = Math.ceil(totalCount / pageSize);
                                  const range = [];
                                  const rangeWithDots: (number | string)[] = [];
                                  let l: number | undefined;

                                  for (let i = 1; i <= totalPages; i++) {
                                    if (i === 1 || i === totalPages || (i >= currentPage - 1 && i <= currentPage + 1)) {
                                      range.push(i);
                                    }
                                  }

                                  for (const i of range) {
                                    if (l !== undefined) {
                                      if (i - l === 2) {
                                        rangeWithDots.push(l + 1);
                                      } else if (i - l > 2) {
                                        rangeWithDots.push('...');
                                      }
                                    }
                                    rangeWithDots.push(i);
                                    l = i;
                                  }

                                  return rangeWithDots.map((page, index) => {
                                    if (page === '...') {
                                      return (
                                        <span
                                          key={`dots-${index}`}
                                          className="px-2 py-1 text-[10px] font-bold text-stone-400 select-none"
                                        >
                                          ...
                                        </span>
                                      );
                                    }
                                    return (
                                      <button
                                        key={page}
                                        onClick={() => setCurrentPage(page as number)}
                                        className={`px-2.5 py-1.5 rounded-md text-[10px] font-bold transition-all cursor-pointer border ${currentPage === page
                                            ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                                            : 'bg-stone-150 hover:bg-stone-200 text-stone-700 border-stone-200'
                                          }`}
                                      >
                                        {page}
                                      </button>
                                    );
                                  });
                                })()}
                                <button
                                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, Math.ceil(totalCount / pageSize)))}
                                  disabled={currentPage === Math.ceil(totalCount / pageSize)}
                                  className="px-2.5 py-1.5 bg-stone-900 hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-400 text-white rounded-md text-[10px] font-bold transition-all cursor-pointer disabled:cursor-not-allowed"
                                >
                                  Sau »
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-3 lg:sticky lg:top-6 space-y-5">
                {isAuthenticated && role === 'STUDENT' ? (
                  <>
                    <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm space-y-4">
                      <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
                          <Award className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-stone-900 text-xs uppercase tracking-wide">Đề xuất cho bạn</h3>
                          <p className="text-[10px] text-stone-450 font-semibold">Bài tập phù hợp năng lực</p>
                        </div>
                      </div>

                      {recommendationsLoading ? (
                        <div className="flex justify-center py-6">
                          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                        </div>
                      ) : recommendations.length === 0 ? (
                        <p className="text-[11px] text-stone-400 italic text-center py-4">
                          Bạn đã hoàn thành xuất sắc mọi bài tập trong các chủ đề đã mở khóa!
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {recommendations.slice(0, 3).map((rec) => (
                            <div
                              key={rec.id}
                              className="group flex flex-col justify-between p-3 bg-[#fdfcf9] hover:bg-stone-50 border border-stone-200/50 hover:border-emerald-300 rounded-xl transition-all"
                            >
                              <div className="flex justify-between items-start gap-1">
                                <span className="font-bold text-[13px] text-stone-850 hover:text-emerald-600 cursor-pointer line-clamp-1 flex-1" onClick={() => handleStartPractice(rec.id)}>
                                  {rec.title}
                                </span>
                                <span className="text-[10px] font-bold text-stone-450 border border-stone-200 bg-white px-1.5 py-0.5 rounded truncate max-w-[80px]">
                                  {rec.category.split(/[;,|]+/)[0]}
                                </span>
                              </div>
                              <p className="text-[11px] text-stone-500 mt-1.5 leading-relaxed font-medium line-clamp-2">
                                {rec.reason}
                              </p>
                              <div className="flex justify-between items-center mt-2.5 pt-2 border-t border-stone-100 text-[10px] text-stone-400">
                                <span className="font-bold text-orange-600">{Number(rec.points).toFixed(1)}★</span>
                                <button
                                  onClick={() => handleStartPractice(rec.id)}
                                  className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-0.5 transition-all group-hover:translate-x-0.5"
                                >
                                  Làm ngay →
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm space-y-4">
                      <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
                        <div className="w-7 h-7 rounded-lg bg-orange-50 flex items-center justify-center text-orange-600">
                          <Compass className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-stone-900 text-xs uppercase tracking-wide">Lộ trình học tập</h3>
                          <p className="text-[10px] text-stone-450 font-semibold">Theo dõi tiến độ kiến thức</p>
                        </div>
                      </div>

                      {currentTopic ? (() => {
                        const matchedRec = topics.find(t => t.id === currentTopic.id);
                        const progress = matchedRec ? Math.round(matchedRec.mastery * 100) : 0;
                        const confidence = matchedRec ? Math.round(matchedRec.confidence * 100) : 0;
                        const levelVal = matchedRec ? matchedRec.level : 1;

                        return (
                          <div className="space-y-3 bg-stone-50/50 border border-stone-200/60 rounded-xl p-3.5">
                            <div className="flex justify-between items-start">
                              <div>
                                <span className="text-[10px] font-bold bg-orange-50 border border-orange-200 text-orange-700 px-1.5 py-0.5 rounded">
                                  LEVEL {levelVal}
                                </span>
                                <h4 className="font-extrabold text-stone-850 text-[13px] mt-1.5">{currentTopic.name}</h4>
                              </div>
                              <div className="text-right">
                                <span className="text-xs font-mono font-bold text-stone-800">{progress}%</span>
                                <p className="text-[10px] text-stone-450 font-semibold">Thành thạo</p>
                              </div>
                            </div>

                            <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-orange-500 rounded-full transition-all duration-500"
                                style={{ width: `${progress}%` }}
                              />
                            </div>

                            <p className="text-[11px] text-stone-500 font-medium leading-relaxed italic">
                              "{currentTopic.reason}"
                            </p>

                            <div className="flex justify-between items-center text-[10px] border-t border-stone-100 pt-2 text-stone-400 font-semibold">
                              <span>Độ tự tin: {confidence}%</span>
                              {matchedRec?.lastSolvedAt && (
                                <span>Giải gần nhất: {new Date(matchedRec.lastSolvedAt).toLocaleDateString()}</span>
                              )}
                            </div>
                          </div>
                        );
                      })() : (
                        <div className="text-center py-4 text-stone-450 text-xs italic">
                          Đang tính toán lộ trình học tập của bạn...
                        </div>
                      )}

                      <button
                        onClick={() => navigate('/roadmap')}
                        className="w-full py-2.5 border border-stone-300 hover:border-stone-850 hover:bg-stone-50/50 rounded-xl text-stone-750 font-bold text-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Map className="w-3.5 h-3.5 text-stone-500" />
                        Xem cây kiến thức đầy đủ ↗
                      </button>
                    </div>

                    {nextUnlockTopic && (
                      <div className="bg-[#faf9f6]/80 border border-stone-200 rounded-2xl p-5 shadow-sm space-y-3">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-md bg-stone-200/60 flex items-center justify-center text-stone-600">
                            <Lock className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <h4 className="font-bold text-stone-900 text-xs uppercase tracking-wider">Mục tiêu mở khóa kế tiếp</h4>
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200/50 rounded-xl p-3">
                          <div className="flex justify-between items-center">
                            <span className="font-extrabold text-stone-800 text-[13px]">{nextUnlockTopic.name}</span>
                            <span className="text-[10px] font-bold bg-stone-150 border border-stone-250 text-stone-500 px-1.5 py-0.5 rounded">LOCKED</span>
                          </div>
                          <p className="text-[11px] text-stone-500 leading-relaxed mt-2 italic">
                            {nextUnlockTopic.reason}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    className="border border-stone-200 rounded-2xl p-6 text-left space-y-4 shadow-xl flex flex-col"
                    style={{
                      background: 'linear-gradient(160deg, #faf6ee 0%, #fcf3f8 35%, #f1f6ff 70%, #f1faf4 100%)'
                    }}
                  >
                    <div className="w-8 h-8 rounded-lg bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600">
                      <Zap className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm uppercase tracking-wide text-orange-600">Cá nhân hóa lộ trình</h3>
                      <p className="text-stone-600 text-[11px] leading-relaxed mt-2 font-medium">
                        Đăng nhập bằng tài khoản Học sinh để kích hoạt hệ thống gợi ý bài tập thông minh, lưu lịch sử nộp bài và xem cây lộ trình kiến thức 5 cấp độ.
                      </p>
                    </div>
                    <button
                      onClick={() => navigate('/login')}
                      className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold text-xs transition-all active:scale-95 cursor-pointer shadow-md shadow-orange-500/20 text-center border-none"
                    >
                      ĐĂNG NHẬP NGAY
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'contests' && (() => {
          const isContestActive = (ct: any) => {
            if (ct.status === 'ACTIVE') return true;
            const now = Date.now();
            const start = new Date(ct.startTime).getTime();
            const end = new Date(ct.endTime).getTime();
            return now >= start && now <= end && ct.status !== 'COMPLETED';
          };

          const isContestCompleted = (ct: any) => {
            if (ct.status === 'COMPLETED') return true;
            const end = new Date(ct.endTime).getTime();
            return Date.now() > end;
          };

          const isContestUpcoming = (ct: any) => {
            if (ct.status === 'UPCOMING' || ct.status === 'PENDING') return true;
            if (ct.status !== 'ACTIVE' && ct.status !== 'COMPLETED') {
              return new Date(ct.startTime).getTime() > Date.now();
            }
            return false;
          };

          const olympicContests = contests.filter((ct: any) => ct.isOlympic);
          const activeContests = olympicContests.filter(isContestActive);
          const upcomingContests = olympicContests.filter(isContestUpcoming);
          const completedContests = olympicContests.filter(isContestCompleted);

          const featuredContests = activeContests.slice(0, 2);
          const featuredIds = new Set(featuredContests.map(c => c.id));

          const filteredList = olympicContests
            .filter((ct: any) => {
              if (contestStatusFilter === 'ALL' && featuredIds.has(ct.id)) return false;

              if (contestStatusFilter === 'ACTIVE' && !isContestActive(ct)) return false;
              if (contestStatusFilter === 'UPCOMING' && !isContestUpcoming(ct)) return false;
              if (contestStatusFilter === 'COMPLETED' && !isContestCompleted(ct)) return false;

              if (contestTypeFilter === 'OLYMPIC' && !ct.isOlympic) return false;
              if (contestTypeFilter === 'ICPC' && ct.isOlympic) return false;

              if (contestSearchQuery.trim() !== '') {
                const q = contestSearchQuery.toLowerCase().trim();
                const matchTitle = (ct.title || '').toLowerCase().includes(q);
                const matchId = (ct.id || '').toLowerCase().includes(q);
                if (!matchTitle && !matchId) return false;
              }

              return true;
            });

          filteredList.sort((a: any, b: any) => {
            if (contestSortBy === 'NEWEST') {
              return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
            } else if (contestSortBy === 'OLDEST') {
              return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
            } else if (contestSortBy === 'MOST_POPULAR') {
              return (b.participantCount || 0) - (a.participantCount || 0);
            }
            return 0;
          });

          const totalItems = filteredList.length;
          const totalPages = Math.max(1, Math.ceil(totalItems / contestPageSize));
          const safePage = Math.min(contestCurrentPage, totalPages);
          const startIndex = (safePage - 1) * contestPageSize;
          const paginatedList = filteredList.slice(startIndex, startIndex + contestPageSize);

          const getDurationText = (startTime: string, endTime: string) => {
            const durationMs = new Date(endTime).getTime() - new Date(startTime).getTime();
            const durationHours = Math.floor(durationMs / (1000 * 60 * 60));
            const durationMinutes = Math.round((durationMs % (1000 * 60 * 60)) / (1000 * 60));
            return durationHours > 0
              ? `${durationHours}h ${durationMinutes > 0 ? `${durationMinutes}m` : ''}`
              : `${durationMinutes}m`;
          };

          return (
            <div className="w-full space-y-6 animate-fade-in text-left">
              
              <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                <div>
                  <h2 className="text-2xl font-black text-stone-900 tracking-tight">Danh Sách Kỳ Thi & Đấu Trường</h2>
                  <p className="text-stone-500 text-xs mt-1 font-semibold">
                    Các kỳ thi chính thức theo chuẩn Olympic Tin học Việt Nam & Kỳ thi tự do.
                  </p>
                </div>

                <button
                  onClick={fetchPublicContests}
                  className="flex items-center gap-1.5 px-4 py-2 border border-stone-300 hover:border-orange-500 hover:text-orange-600 bg-white rounded-xl text-xs font-black transition-all active:scale-95 cursor-pointer shadow-2xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${contestsLoading ? 'animate-spin' : ''}`} />
                  <span>LÀM MỚI</span>
                </button>
              </div>

              {contestStatusFilter === 'ALL' && featuredContests.length > 0 && (
                <div className="p-5 rounded-3xl bg-gradient-to-br from-orange-500/10 via-amber-500/5 to-purple-500/10 border border-orange-200/80 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-orange-600 flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-orange-500 fill-orange-500 animate-bounce" /> Kỳ Thi Nổi Bật & Đang Diễn Ra
                    </span>
                    <span className="text-[11px] font-bold text-stone-500">
                      Có <strong className="text-orange-600 font-extrabold">{activeContests.length}</strong> kỳ thi đang mở & <strong className="text-blue-600 font-extrabold">{upcomingContests.length}</strong> kỳ thi sắp diễn ra
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {featuredContests.map((ct: any) => {
                      const isActive = isContestActive(ct);
                      return (
                        <div key={ct.id} className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col justify-between space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="px-2.5 py-0.5 rounded-lg bg-purple-100 text-purple-800 text-[10px] font-black uppercase border border-purple-200">
                              {ct.isOlympic ? 'OLYMPIC TIN HỌC' : 'ICPC ĐỒNG ĐỘI'}
                            </span>
                            {isActive ? (
                              <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase border border-emerald-250 animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> ĐANG DIỄN RA
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-lg bg-blue-100 text-blue-800 text-[10px] font-black uppercase border border-blue-200">
                                SẮP DIỄN RA
                              </span>
                            )}
                          </div>

                          <div>
                            <h4 className="font-extrabold text-stone-900 text-sm line-clamp-1">{ct.title}</h4>
                            <p className="text-stone-500 text-[11px] font-semibold mt-0.5">
                              Bắt đầu: {new Date(ct.startTime).toLocaleString('vi-VN')} • {getDurationText(ct.startTime, ct.endTime)}
                            </p>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                            <span className="text-[11px] text-stone-500 font-bold flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-stone-400" /> {ct.participantCount || 0} người tham gia
                            </span>
                            {isActive ? (
                              <button
                                onClick={() => handleJoinOlympicPrompt(ct)}
                                className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-red-600 text-white font-black text-xs cursor-pointer hover:opacity-95 transition-all shadow-sm"
                              >
                                Tham gia ngay 🔥
                              </button>
                            ) : (
                              <button
                                disabled
                                className="px-4 py-1.5 rounded-xl bg-stone-100 text-stone-400 text-xs font-bold"
                              >
                                Sắp mở phòng
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-4 bg-white border border-stone-200 rounded-3xl space-y-3.5 shadow-2xs">
                
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-stone-150">
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                    {[
                      { id: 'ALL', label: `Tất cả (${olympicContests.length})` },
                      { id: 'ACTIVE', label: `🔥 Đang diễn ra (${activeContests.length})` },
                      { id: 'UPCOMING', label: `⏳ Sắp diễn ra (${upcomingContests.length})` },
                      { id: 'COMPLETED', label: `🏁 Đã kết thúc (${completedContests.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setContestStatusFilter(tab.id as any)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer border shrink-0 ${
                          contestStatusFilter === tab.id
                            ? 'bg-stone-900 text-white border-stone-900 shadow-sm'
                            : 'bg-stone-50 text-stone-650 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-2xl border border-stone-200 shrink-0 self-end sm:self-auto">
                    <button
                      onClick={() => setContestViewMode('GRID')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold transition-all cursor-pointer border ${
                        contestViewMode === 'GRID'
                          ? 'bg-white text-orange-600 border-stone-250 shadow-2xs'
                          : 'bg-transparent text-stone-500 border-transparent hover:text-stone-800'
                      }`}
                      title="Chế độ xem Thẻ Lưới"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Thẻ Lưới</span>
                    </button>
                    <button
                      onClick={() => setContestViewMode('TABLE')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold transition-all cursor-pointer border ${
                        contestViewMode === 'TABLE'
                          ? 'bg-white text-orange-600 border-stone-250 shadow-2xs'
                          : 'bg-transparent text-stone-500 border-transparent hover:text-stone-800'
                      }`}
                      title="Chế độ xem Bảng Phẳng (Mật độ cao cho 100-1000 cuộc thi)"
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>Bảng Phẳng</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  
                  <div className="sm:col-span-5 relative">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Tìm kiếm cuộc thi theo tên hoặc mã kỳ thi..."
                      value={contestSearchQuery}
                      onChange={(e) => setContestSearchQuery(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-8 py-2 text-xs text-stone-800 font-semibold focus:outline-none focus:border-orange-500 focus:bg-white transition-all shadow-2xs"
                    />
                    {contestSearchQuery && (
                      <button
                        onClick={() => setContestSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 border-none bg-transparent cursor-pointer p-0"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <select
                      value={contestTypeFilter}
                      onChange={(e) => setContestTypeFilter(e.target.value as any)}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs text-stone-800 font-semibold focus:outline-none focus:border-orange-500 transition-all cursor-pointer shadow-2xs"
                    >
                      <option value="ALL">Tất cả thể loại kỳ thi</option>
                      <option value="OLYMPIC">Olympic Tin học</option>
                      <option value="ICPC">ICPC Đồng đội</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <select
                      value={contestSortBy}
                      onChange={(e) => setContestSortBy(e.target.value as any)}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs text-stone-800 font-semibold focus:outline-none focus:border-orange-500 transition-all cursor-pointer shadow-2xs"
                    >
                      <option value="NEWEST">Mới nhất</option>
                      <option value="OLDEST">Cũ nhất</option>
                      <option value="MOST_POPULAR">Đông thí sinh nhất</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <select
                      value={contestPageSize}
                      onChange={(e) => setContestPageSize(Number(e.target.value))}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs text-stone-800 font-semibold focus:outline-none focus:border-orange-500 transition-all cursor-pointer shadow-2xs"
                    >
                      <option value={9}>9 bài / trang</option>
                      <option value={18}>18 bài / trang</option>
                      <option value={36}>36 bài / trang</option>
                    </select>
                  </div>
                </div>
              </div>

              {contestsLoading ? (
                <div className="flex flex-col items-center justify-center py-20 text-stone-400 space-y-3 bg-white border border-stone-200 rounded-3xl">
                  <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                  <p className="text-xs font-bold uppercase tracking-wide">Đang tải danh sách kỳ thi...</p>
                </div>
              ) : paginatedList.length === 0 ? (
                <div className="text-center py-16 bg-white border border-stone-200 rounded-3xl text-stone-450 space-y-2">
                  <Trophy className="w-8 h-8 text-stone-300 mx-auto" />
                  <p className="font-bold text-stone-600 text-xs">Không tìm thấy cuộc thi nào phù hợp với bộ lọc hiện tại.</p>
                  <button
                    onClick={() => {
                      setContestSearchQuery('');
                      setContestStatusFilter('ALL');
                      setContestTypeFilter('ALL');
                    }}
                    className="text-orange-600 font-black text-xs underline border-none bg-transparent cursor-pointer"
                  >
                    Xóa tất cả bộ lọc
                  </button>
                </div>
              ) : contestViewMode === 'GRID' ? (
                
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {paginatedList.map((ct: any) => {
                    const isCompleted = isContestCompleted(ct);
                    const isActive = isContestActive(ct);

                    return (
                      <div
                        key={ct.id}
                        className="relative group flex flex-col justify-between bg-white border border-stone-200 hover:border-orange-400 hover:shadow-xl rounded-2xl p-5 transition-all duration-200 shadow-2xs min-h-[300px]"
                      >
                        <div className="space-y-3.5 flex-1 flex flex-col justify-between">
                          <div className="space-y-3.5">
                            <div className="flex items-center justify-between">
                              <span className="px-2.5 py-0.5 border border-purple-200 text-purple-700 bg-purple-50 rounded-lg text-[9.5px] font-black uppercase tracking-wide">
                                {ct.isOlympic ? 'OLYMPIC TIN HỌC' : 'ICPC ĐỒNG ĐỘI'}
                              </span>

                              {isActive ? (
                                <span className="flex items-center gap-1 text-[10px] font-black text-emerald-600 uppercase animate-pulse">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Đang diễn ra
                                </span>
                              ) : isCompleted ? (
                                <span className="text-[10px] font-bold text-stone-400 uppercase">
                                  Đã kết thúc
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-[10px] font-bold text-blue-600 uppercase">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500" /> Sắp diễn ra
                                </span>
                              )}
                            </div>

                            <div>
                              <h3 className="font-extrabold text-stone-900 hover:text-orange-600 transition-colors text-sm line-clamp-1">
                                {ct.title}
                              </h3>
                            </div>
                          </div>

                          <div className="space-y-1.5 border-t border-stone-100 pt-3 text-[10.5px] text-stone-600 font-semibold">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                              <span>Bắt đầu: {new Date(ct.startTime).toLocaleString('vi-VN')}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                              <span>Thời gian: {getDurationText(ct.startTime, ct.endTime)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Users className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                              <span>Thí sinh: <strong className="text-stone-800">{ct.participantCount ?? 0} người</strong></span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Trophy className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                              <span>Chế độ: <strong className="text-orange-600 uppercase font-mono">{ct.scoringMode}</strong></span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-stone-100 flex flex-col gap-2">
                          {isCompleted && (
                            <button
                              onClick={() => navigate(`/results/${ct.id}`)}
                              className="w-full py-1.5 bg-white border border-orange-400 text-orange-600 hover:bg-orange-50 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer shadow-2xs"
                            >
                              <span>Xem kết quả & Bảng điểm</span>
                            </button>
                          )}

                          <div className="flex gap-2 w-full">
                            {isActive ? (
                              ct.isOlympic ? (
                                <button
                                  onClick={() => handleJoinOlympicPrompt(ct)}
                                  className="w-full py-2 bg-gradient-to-r from-orange-500 to-red-600 hover:opacity-95 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer shadow-sm"
                                >
                                  <span>Tham gia ngay</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => { setActiveTab('home'); }}
                                  className="w-full py-2 border border-stone-300 hover:border-orange-500 hover:text-orange-600 text-stone-700 bg-stone-50 rounded-xl font-extrabold text-xs transition-all text-center cursor-pointer"
                                >
                                  Dùng Join Code tại Trang chủ
                                </button>
                              )
                            ) : isCompleted ? (
                              <button
                                onClick={() => handleStartVirtual(ct)}
                                className="w-full py-2 bg-stone-50 border border-stone-250 hover:border-orange-500 hover:text-orange-600 text-stone-700 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-2xs"
                              >
                                <Play className="w-3.5 h-3.5 fill-current text-orange-500" />
                                <span>Tham gia ảo (Virtual Run)</span>
                              </button>
                            ) : (
                              <button
                                disabled
                                className="w-full py-2 bg-stone-100 border border-stone-200 text-stone-400 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-not-allowed"
                              >
                                <Clock className="w-3.5 h-3.5 text-stone-400" />
                                <span>Sắp diễn ra</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (

                <div className="bg-white border border-stone-200 rounded-3xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50/80 text-stone-500 font-extrabold uppercase tracking-wider text-[10.5px]">
                          <th className="py-3 px-4">Tên Kỳ Thi & Mã</th>
                          <th className="py-3 px-3">Thể loại</th>
                          <th className="py-3 px-3">Trạng thái</th>
                          <th className="py-3 px-3">Bắt đầu & Thời lượng</th>
                          <th className="py-3 px-3 text-center">Thí sinh</th>
                          <th className="py-3 px-3 text-center">Chế độ điểm</th>
                          <th className="py-3 px-4 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-150">
                        {paginatedList.map((ct: any) => {
                          const isCompleted = ct.status === 'COMPLETED';
                          const isActive = ct.status === 'ACTIVE';

                          return (
                            <tr key={ct.id} className="hover:bg-stone-50/80 transition-colors">
                              <td className="py-3 px-4">
                                <div className="space-y-0.5">
                                  <span className="font-extrabold text-stone-900 text-xs block hover:text-orange-600 cursor-pointer">
                                    {ct.title}
                                  </span>
                                  <span className="font-mono text-[10px] text-stone-400 block">ID: {ct.id}</span>
                                </div>
                              </td>

                              <td className="py-3 px-3">
                                <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 text-[9.5px] font-black uppercase">
                                  {ct.isOlympic ? 'OLYMPIC' : 'ICPC'}
                                </span>
                              </td>

                              <td className="py-3 px-3">
                                {isActive ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[9.5px] font-black uppercase">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Đang chạy
                                  </span>
                                ) : isCompleted ? (
                                  <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-500 text-[9.5px] font-bold uppercase">
                                    Kết thúc
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[9.5px] font-bold uppercase">
                                    Sắp mở
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-3 font-semibold text-stone-600 text-[11px]">
                                <div>{new Date(ct.startTime).toLocaleString('vi-VN')}</div>
                                <div className="text-[10px] text-stone-400 font-mono">Thời lượng: {getDurationText(ct.startTime, ct.endTime)}</div>
                              </td>

                              <td className="py-3 px-3 text-center font-extrabold text-stone-800 text-xs">
                                {ct.participantCount ?? 0}
                              </td>

                              <td className="py-3 px-3 text-center font-mono font-bold text-orange-600 text-[11px] uppercase">
                                {ct.scoringMode}
                              </td>

                              <td className="py-3 px-4 text-right space-x-2">
                                {isCompleted && (
                                  <button
                                    onClick={() => navigate(`/results/${ct.id}`)}
                                    className="px-2.5 py-1 bg-white border border-stone-300 hover:border-orange-500 hover:text-orange-600 text-stone-700 text-[11px] font-bold rounded-lg transition-all cursor-pointer shadow-2xs"
                                  >
                                    Kết quả
                                  </button>
                                )}

                                {isActive ? (
                                  <button
                                    onClick={() => handleJoinOlympicPrompt(ct)}
                                    className="px-3 py-1 bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-black rounded-lg transition-all cursor-pointer shadow-2xs"
                                  >
                                    Thi ngay
                                  </button>
                                ) : isCompleted ? (
                                  <button
                                    onClick={() => handleStartVirtual(ct)}
                                    className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-extrabold rounded-lg transition-all cursor-pointer shadow-2xs"
                                  >
                                    Virtual Run
                                  </button>
                                ) : (
                                  <span className="text-[10.5px] text-stone-400 font-semibold">Chờ mở</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {totalPages > 1 && (
                <div className="p-4 bg-white border border-stone-200 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-bold text-stone-500 shadow-2xs">
                  <div>
                    Hiển thị <strong className="text-stone-800">{startIndex + 1}</strong> - <strong className="text-stone-800">{Math.min(startIndex + contestPageSize, totalItems)}</strong> trên tổng số <strong className="text-orange-600 font-black">{totalItems}</strong> cuộc thi
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={safePage <= 1}
                      onClick={() => setContestCurrentPage(prev => Math.max(1, prev - 1))}
                      className="px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:hover:bg-white text-stone-700 font-bold transition-all cursor-pointer flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Trước</span>
                    </button>

                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        onClick={() => setContestCurrentPage(pageNum)}
                        className={`w-8 h-8 rounded-xl font-black text-xs transition-all cursor-pointer border ${
                          safePage === pageNum
                            ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                            : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {pageNum}
                      </button>
                    ))}

                    <button
                      disabled={safePage >= totalPages}
                      onClick={() => setContestCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      className="px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:hover:bg-white text-stone-700 font-bold transition-all cursor-pointer flex items-center gap-1"
                    >
                      <span>Sau</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

            </div>
          );
        })()}
      </main>

      <div className="ticker-wrap w-full bg-gradient-to-r from-orange-500/[0.04] to-purple-500/[0.04] border-t border-b border-orange-500/10 py-3 overflow-hidden z-10 select-none">
        <div className="ticker-track flex gap-12 whitespace-nowrap animate-ticker">
          <span className="t-item inline-flex items-center gap-2 text-xs font-bold text-stone-700">
            <span className="t-dot w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
            Ignix chào mừng bạn đến Arena!
          </span>
          <span className="t-item inline-flex items-center gap-2 text-xs font-bold text-stone-700">
            <span className="t-dot w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Bảng xếp hạng Olympic Tin Học cập nhật liên tục 24/7!
          </span>
          <span className="t-item inline-flex items-center gap-2 text-xs font-bold text-stone-700">
            <span className="t-dot w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
            Luyện tập công khai không yêu cầu join code, hoàn toàn miễn phí!
          </span>
          <span className="t-item inline-flex items-center gap-2 text-xs font-bold text-stone-700">
            <span className="t-dot w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
            Ignix chào mừng bạn đến Arena!
          </span>
          <span className="t-item inline-flex items-center gap-2 text-xs font-bold text-stone-700">
            <span className="t-dot w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Bảng xếp hạng Olympic Tin Học cập nhật liên tục 24/7!
          </span>
          <span className="t-item inline-flex items-center gap-2 text-xs font-bold text-stone-700">
            <span className="t-dot w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
            Luyện tập công khai không yêu cầu join code, hoàn toàn miễn phí!
          </span>
        </div>
      </div>

      <footer className="w-full py-4 border-t border-stone-200/50 text-xs text-stone-500 z-10 flex flex-col md:flex-row justify-between items-center px-8 gap-2 bg-[#fdfbf7]/40 backdrop-blur-sm select-none">
        <p className="font-semibold">© 2026 Arena Programming System. Bảo lưu mọi quyền.</p>
        <div className="flex gap-4 font-bold">
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              navigate('/login');
            }}
            className="hover:text-orange-600 flex items-center gap-1 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Hướng dẫn thi đấu
          </a>
        </div>
      </footer>


      {showPasswordModal && selectedContest && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white border border-stone-250 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-center">
            <div className="relative p-6 md:p-8 space-y-5">
              <button
                onClick={() => setShowPasswordModal(false)}
                className="absolute top-4 right-4 p-1.5 hover:bg-stone-100 rounded-lg text-stone-400 hover:text-stone-700 transition-colors border-none"
              >
                <X className="w-4.5 h-4.5" />
              </button>

              <div className="w-12 h-12 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-500 mx-auto">
                <KeyRound className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-sm font-black text-stone-900 uppercase">
                  {passwordJoinType === 'virtual' ? 'Mật khẩu thi ảo' : 'Mật khẩu tham gia kỳ thi'}
                </h3>
                <p className="text-xs text-stone-500 leading-relaxed font-semibold">
                  {passwordJoinType === 'virtual' ? (
                    <>
                      Nhập mật khẩu chung của kỳ thi <strong className="text-stone-800">{selectedContest.title}</strong> để bắt đầu thi ảo. Thời gian sẽ đếm ngược như thi thật.
                    </>
                  ) : (
                    <>
                      Nhập mật khẩu chung của kỳ thi <strong className="text-stone-800">{selectedContest.title}</strong> để gia nhập phòng chờ.
                    </>
                  )}
                </p>
              </div>

              {passwordJoinError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs text-center font-bold">
                  {passwordJoinError}
                </div>
              )}

              <form onSubmit={handlePasswordJoinSubmit} className="space-y-4">
                <input
                  type="password"
                  required
                  placeholder="Nhập mật khẩu phòng thi..."
                  value={contestPassword}
                  onChange={(e) => setContestPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-[#fdfcf9] border border-stone-300 focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 rounded-xl outline-none text-xs text-center text-stone-850 transition-all font-semibold font-mono tracking-wider"
                />

                <div className="flex gap-3 text-xs font-bold pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 rounded-xl transition-all cursor-pointer"
                  >
                    HỦY BỎ
                  </button>
                  <button
                    type="submit"
                    disabled={passwordJoinLoading}
                    className="flex-1 py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md disabled:opacity-40"
                  >
                    {passwordJoinLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <span>THAM GIA</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showHistoryModal && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white border border-stone-250 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]">
            <div className="relative p-6 border-b border-stone-200 flex-shrink-0 flex items-center justify-between bg-stone-50/50">
              <div>
                <h3 className="text-sm font-black text-stone-900 uppercase">Lịch sử bài nộp luyện tập</h3>
                <p className="text-[11px] text-stone-500 leading-relaxed font-semibold mt-1">
                  Bài toán: <strong className="text-orange-600">{historyProblemTitle}</strong> (ID: {historyProblemId})
                </p>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="p-1.5 hover:bg-stone-250 rounded-lg text-stone-400 hover:text-stone-750 transition-colors border-none"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {historyLoading ? (
                <div className="flex flex-col items-center justify-center py-16 text-stone-400 space-y-3">
                  <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                  <p className="text-xs font-bold uppercase tracking-wide">Đang tải lịch sử nộp bài...</p>
                </div>
              ) : historySubmissions.length === 0 ? (
                <div className="text-center py-16 text-stone-450 italic text-xs font-sans">
                  Bạn chưa nộp bài giải nào cho bài tập luyện tập này.
                </div>
              ) : selectedHistorySub ? (
                (() => {
                  let cleanSub = selectedHistorySub;
                  let aiFeedback: { overview?: string; strengths?: string[]; improvements?: string[] } | null = null;
                  const resBlock = selectedHistorySub.result;
                  if (resBlock?.detailedLogs) {
                    const parts = resBlock.detailedLogs.split('=== AI_FEEDBACK ===');
                    const cleanLogs = parts[0].trim();
                    const aiFeedbackPart = parts[1]?.trim();

                    if (aiFeedbackPart) {
                      const parseAiFeedbackHelper = (part: string) => {
                        let cleaned = part.trim();
                        cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
                        if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
                          try { cleaned = JSON.parse(cleaned); } catch (_) { cleaned = cleaned.slice(1, -1).trim(); }
                        }
                        const match = cleaned.match(/\{[\s\S]*\}/);
                        if (match) {
                          let candidate = match[0].trim();
                          try {
                            const p = JSON.parse(candidate);
                            if (p && typeof p === 'object') return p;
                          } catch (_) {
                            while (candidate.length > 2 && candidate.endsWith('}')) {
                              candidate = candidate.slice(0, -1).trim();
                              try {
                                const p = JSON.parse(candidate);
                                if (p && typeof p === 'object') return p;
                              } catch (_) {}
                            }
                          }
                        }
                        try {
                          const p = JSON.parse(cleaned);
                          if (p && typeof p === 'object') return p;
                        } catch (_) {}
                        const cleanOverview = cleaned.replace(/[\{\}\"\']/g, '').replace(/overview:|strengths:|improvements:/gi, '').trim();
                        return { overview: cleanOverview, strengths: [], improvements: [] };
                      };
                      aiFeedback = parseAiFeedbackHelper(aiFeedbackPart);
                    }

                    cleanSub = {
                      ...selectedHistorySub,
                      result: {
                        ...resBlock,
                        detailedLogs: cleanLogs
                      }
                    };
                  }

                  return (
                    <div className="space-y-4 animate-fade-in text-left">
                      <button
                        onClick={() => setSelectedHistorySub(null)}
                        className="px-3 py-1.5 border border-stone-300 hover:bg-stone-100 text-stone-750 font-bold text-[10px] rounded-lg transition-all cursor-pointer active:scale-95"
                      >
                        ← Quay lại danh sách
                      </button>

                      <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <span className="text-stone-500 font-semibold">Mã bài nộp: </span>
                            <span className="font-mono font-bold text-stone-800">{selectedHistorySub.id}</span>
                          </div>
                          <div>
                            <span className="text-stone-500 font-semibold">Thời gian: </span>
                            <span className="font-semibold text-stone-800">{new Date(selectedHistorySub.createdAt).toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-stone-500 font-semibold">Ngôn ngữ: </span>
                            <span className="font-mono font-bold text-orange-600 uppercase">{selectedHistorySub.language}</span>
                          </div>
                        </div>

                        {selectedHistorySub.result && (
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs border-t border-stone-200 pt-3">
                            <div className="bg-white p-2.5 border border-stone-150 rounded-lg shadow-sm">
                              <p className="text-[10px] text-stone-550 uppercase">Phán quyết (Verdict)</p>
                              <p className="font-bold text-stone-850 mt-0.5">{selectedHistorySub.result.verdict}</p>
                            </div>
                            <div className="bg-white p-2.5 border border-stone-150 rounded-lg shadow-sm">
                              <p className="text-[10px] text-stone-555 uppercase">Điểm số</p>
                              <p className="font-bold text-stone-850 mt-0.5">{selectedHistorySub.result.score} điểm</p>
                            </div>
                            <div className="bg-white p-2.5 border border-stone-150 rounded-lg shadow-sm">
                              <p className="text-[10px] text-stone-555 uppercase">Thời gian chạy</p>
                              <p className="font-bold text-stone-850 mt-0.5">{selectedHistorySub.result.runtimeMs} ms</p>
                            </div>
                            <div className="bg-white p-2.5 border border-stone-150 rounded-lg shadow-sm">
                              <p className="text-[10px] text-stone-555 uppercase">Số testcase đạt</p>
                              <p className="font-bold text-stone-850 mt-0.5">{selectedHistorySub.result.passedCases} / {selectedHistorySub.result.totalCases}</p>
                            </div>
                          </div>
                        )}

                        {selectedHistorySub.result && (
                          <div className="space-y-1.5 mt-2">
                            <StructuredFeedbackView submission={cleanSub} />
                          </div>
                        )}
                      </div>

                      {aiFeedback && (
                        <div className="border border-purple-200/80 rounded-2xl bg-gradient-to-br from-purple-50/40 via-white/90 to-orange-50/30 shadow-sm overflow-hidden animate-in fade-in duration-300">
                          <div className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-orange-500 flex items-center gap-2 text-white">
                            <Sparkles className="w-4 h-4 text-yellow-300 fill-yellow-300 animate-pulse" />
                            <span className="font-extrabold text-[10.5px] uppercase tracking-wider">AI Mentor Nhận xét</span>
                          </div>

                          <div className="p-4 space-y-3.5">
                            {aiFeedback.overview && (
                              <div className="bg-purple-50/30 border border-purple-100/80 p-2.5 rounded-xl">
                                <p className="text-stone-800 text-[11px] leading-relaxed font-semibold italic text-left">
                                  "{aiFeedback.overview}"
                                </p>
                              </div>
                            )}

                            <div className="grid md:grid-cols-2 gap-3 text-left">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1 text-emerald-700 font-extrabold text-[10px] uppercase tracking-wider">
                                  <ThumbsUp className="w-3 h-3 fill-emerald-100" />
                                  <span>✓ Điểm mạnh</span>
                                </div>
                                {aiFeedback.strengths && aiFeedback.strengths.length > 0 ? (
                                  <ul className="space-y-1">
                                    {aiFeedback.strengths.map((str, idx) => (
                                      <li key={idx} className="flex items-start gap-1 text-[10.5px] text-stone-700 font-medium">
                                        <span className="text-emerald-500 text-xs shrink-0 mt-0.5">•</span>
                                        <span>{str}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-[10px] text-stone-400 italic">Không có ghi nhận.</p>
                                )}
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1 text-amber-700 font-extrabold text-[10px] uppercase tracking-wider">
                                  <AlertCircle className="w-3 h-3 fill-amber-100" />
                                  <span>⚠ Cần cải thiện</span>
                                </div>
                                {aiFeedback.improvements && aiFeedback.improvements.length > 0 ? (
                                  <ul className="space-y-1">
                                    {aiFeedback.improvements.map((imp, idx) => (
                                      <li key={idx} className="flex items-start gap-1 text-[10.5px] text-stone-700 font-medium">
                                        <span className="text-amber-500 text-xs shrink-0 mt-0.5">•</span>
                                        <span>{imp}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-[10px] text-stone-400 italic">Không có đề xuất.</p>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <p className="text-[10px] text-stone-550 uppercase font-bold">Mã nguồn đã nộp:</p>
                        <pre className="p-4 bg-stone-50 border border-stone-200 rounded-xl text-stone-850 overflow-x-auto whitespace-pre font-mono font-medium text-[11px] leading-relaxed max-h-96">
                          {selectedHistorySub.code}
                        </pre>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-400 font-bold uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 px-3">Thời gian nộp</th>
                      <th className="py-2.5 px-3">Ngôn ngữ</th>
                      <th className="py-2.5 px-3 text-center">Kết quả</th>
                      <th className="py-2.5 px-3 text-center">Điểm số</th>
                      <th className="py-2.5 px-3 text-center">Thời gian chạy</th>
                      <th className="py-2.5 px-3 text-right pr-4">Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {historySubmissions.map((sub) => (
                      <tr key={sub.id} className="hover:bg-stone-50/50">
                        <td className="py-3.5 px-3 font-semibold text-stone-800">
                          {new Date(sub.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-3 font-mono font-bold text-stone-600 uppercase">
                          {sub.language}
                        </td>
                        <td className="py-3.5 px-3 text-center font-bold">
                          {sub.result?.success ? (
                            <span className="text-emerald-700 font-extrabold bg-emerald-50 border border-emerald-250 px-2 py-0.5 rounded-lg">AC</span>
                          ) : (
                            <span className="text-red-750 font-bold bg-red-50 border border-red-150 px-2 py-0.5 rounded-lg">{sub.result?.verdict || 'CE'}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center font-bold text-stone-800">
                          {sub.result ? `${sub.result.score}/100` : '-'}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono font-semibold text-stone-500">
                          {sub.result ? `${sub.result.runtimeMs}ms` : '-'}
                        </td>
                        <td className="py-3.5 px-3 text-right pr-4">
                          <button
                            onClick={() => setSelectedHistorySub(sub)}
                            className="px-2.5 py-1 hover:bg-stone-100 border border-stone-250 text-stone-600 rounded-lg font-bold text-[10px] flex items-center gap-1.5 ml-auto active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Xem chi tiết
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="p-4 border-t border-stone-200 bg-stone-50/50 text-right flex-shrink-0">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-5 py-2 bg-stone-100 hover:bg-stone-200 border border-stone-300 text-stone-700 font-bold text-xs rounded-xl transition-all"
              >
                Đóng lại
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default LandingPage;
