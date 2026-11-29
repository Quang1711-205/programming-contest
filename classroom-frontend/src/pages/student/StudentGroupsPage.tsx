import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { HeaderNav } from '../../components/shared/HeaderNav';
import api from '../../services/api';
import {
  Users, BookOpen, KeyRound, ArrowLeft, Loader2,
  Calendar, ChevronRight, Search, TrendingUp,
  Eye, History, X, Check, LayoutDashboard, Award,
  BarChart3, AlertTriangle, CheckCircle2, XCircle, Clock,
  Info, Sparkles, RefreshCw, FileCode,
  Copy, ShieldAlert,
  BrainCircuit, ArrowRight, LineChart, PieChart, Bell
} from 'lucide-react';
import { SubmissionResultModal } from '../../components/student/SubmissionResultModal';
import { TheoryNotebookDrawer } from '../../components/student/theory/TheoryNotebookDrawer';
import { GroupNotificationsTab } from '../../components/student/theory/GroupNotificationsTab';
import { StudentAgentTab } from '../../components/student/agent/StudentAgentTab';
import '../../styles/student-theme.css';

interface GroupMeta {
  id: string;
  name: string;
  code: string;
  createdAt: string;
  creator?: {
    name: string;
    email: string;
  };
  _count: {
    problems: number;
  };
}

interface GroupProblem {
  id: string;
  title: string;
  category: string;
  subtopic?: string;
  description: string;
  points: number;
  timeLimitMs: number;
  memoryLimitMb: number;
  session?: number;
  isLocked?: boolean;
  isSolved: boolean;
  isAttempted: boolean;
  acCount: number;
  acRate: string;
  totalSubmissions: number;
}

interface SkillComponent {
  U: number;
  F: number;
  D: number;
  recentCount: number;
  recentWrongCount: number;
}

interface SkillHistoryItem {
  id: string;
  verdict: string;
  score: number;
  isAc: boolean;
  createdAt: string;
}

interface SkillProgressionPoint {
  attempt: number;
  id?: string;
  verdict: string;
  isAc: boolean;
  score: number;
  masteryScore: number;
  riskScore: number;
  createdAt?: string;
}

interface GroupSkill {
  subtopic: string;
  category: string;
  categoryLabel: string;
  totalProblems: number;
  solvedProblems: number;
  totalSubmissions: number;
  correctSubmissions?: number;
  accuracy?: number;
  consecutiveFailures?: number;
  masteryScore: number;
  riskScore: number;
  components: SkillComponent;
  isInsufficientData: boolean;
  status: 'MASTERED' | 'MODERATE_RISK' | 'HIGH_RISK' | 'INSUFFICIENT_DATA' | 'UNATTEMPTED';
  recentSubmissions: SkillHistoryItem[];
  progression?: SkillProgressionPoint[];
  problemIds: string[];
}

interface ProgressionCoord {
  pt: any;
  x: number;
  yMastery: number;
  yRisk: number;
  mScore: number;
  rScore: number;
}

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 3).toUpperCase();
  return (parts[0][0] + (parts[1]?.[0] || '') + (parts[2]?.[0] || '')).toUpperCase();
};

const getAvatarStyles = (name: string) => {
  const styles = [
    { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700 shadow-blue-550/5' },
    { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700 shadow-emerald-550/5' },
    { bg: 'bg-violet-50', border: 'border-violet-200', text: 'text-violet-700 shadow-purple-550/5' },
    { bg: 'bg-pink-50', border: 'border-pink-200', text: 'text-pink-700 shadow-pink-550/5' },
    { bg: 'bg-orange-50', border: 'border-orange-200', text: 'text-orange-700 shadow-orange-550/5' },
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % styles.length;
  return styles[index];
};

export const StudentGroupsPage: React.FC = () => {
  const navigate = useNavigate();
  const { groupId: pathGroupId } = useParams<{ groupId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetGroupId = pathGroupId || searchParams.get('groupId');
  const urlTab = searchParams.get('tab') as 'problems' | 'dashboard' | 'history' | 'skills' | 'notifications' | 'agent' | null;
  const { student, isAuthenticated } = useAuthStore();

  const [groups, setGroups] = useState<GroupMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGroup, setSelectedGroup] = useState<GroupMeta | null>(null);

  const [activeTab, setActiveTab] = useState<'problems' | 'dashboard' | 'history' | 'skills' | 'notifications' | 'agent'>(urlTab || 'problems');

  const [aiToolStatus, setAiToolStatus] = useState<Record<string, boolean>>({});
  const [isTheoryDrawerOpen, setIsTheoryDrawerOpen] = useState(false);
  const [selectedProblemForTheory, setSelectedProblemForTheory] = useState<{ id?: string; title?: string } | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState<number>(0);

  const [groupProblems, setGroupProblems] = useState<GroupProblem[]>([]);
  const [problemsLoading, setProblemsLoading] = useState(false);
  const [problemSearch, setProblemSearch] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [selectedSession, setSelectedSession] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const [statsData, setStatsData] = useState<any>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [lineChartFilter, setLineChartFilter] = useState<'7d' | '14d' | '30d' | 'all'>('7d');
  const [hoveredLinePoint, setHoveredLinePoint] = useState<{
    date: string;
    displayDate: string;
    formattedDate: string;
    total: number;
    acCount: number;
    durationSeconds: number;
    x: number;
    yTotal: number;
    yAc: number;
    index: number;
  } | null>(null);

  const [allSubmissions, setAllSubmissions] = useState<any[]>([]);
  const [allSubmissionsLoading, setAllSubmissionsLoading] = useState(false);
  const [allSubmissionsPage, setAllSubmissionsPage] = useState(1);
  const [allSubmissionsTotal, setAllSubmissionsTotal] = useState(0);
  const [allSubmissionsTotalPages, setAllSubmissionsTotalPages] = useState(1);
  const [allSubmissionsSearch, setAllSubmissionsSearch] = useState('');
  const [allSubmissionsVerdict, setAllSubmissionsVerdict] = useState('all');
  const [viewingCodeSub, setViewingCodeSub] = useState<any | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [skillsData, setSkillsData] = useState<{ summary: any; skills: GroupSkill[] } | null>(null);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillSearch, setSkillSearch] = useState('');
  const [skillFilter, setSkillFilter] = useState('all');
  const [skillSort, setSkillSort] = useState('risk_desc');
  const [showFormulaInfo, setShowFormulaInfo] = useState(false);

  const [hoveredRadarSkill, setHoveredRadarSkill] = useState<{
    skill: any;
    x: number;
    y: number;
  } | null>(null);
  const [selectedGroupSkillForDetail, setSelectedGroupSkillForDetail] = useState<any | null>(null);
  const [isSkillDetailModalOpen, setIsSkillDetailModalOpen] = useState(false);
  const [hoveredSkillPoint, setHoveredSkillPoint] = useState<number | null>(null);
  const [skillTooltipPos, setSkillTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [skillHistoryFilter, setSkillHistoryFilter] = useState<'all' | 'ac' | 'failed'>('all');
  const [skillHistoryLimit, setSkillHistoryLimit] = useState<number>(10);
  const [chartFilterScope, setChartFilterScope] = useState<'all' | '10' | '25' | '50'>('all');
  const [chartFilterVerdict, setChartFilterVerdict] = useState<'all' | 'ac' | 'failed'>('all');
  const [chartShowMastery, setChartShowMastery] = useState<boolean>(true);
  const [chartShowRisk, setChartShowRisk] = useState<boolean>(true);
  const [chartContainerWidth, setChartContainerWidth] = useState<number>(850);
  const chartContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSkillDetailModalOpen) return;
    const updateWidth = () => {
      if (chartContainerRef.current) {
        const w = chartContainerRef.current.clientWidth;
        if (w > 100) setChartContainerWidth(w);
      }
    };
    const raf = requestAnimationFrame(updateWidth);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        if (w > 100) setChartContainerWidth(w);
      }
    });

    if (chartContainerRef.current) {
      observer.observe(chartContainerRef.current);
    }

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [isSkillDetailModalOpen]);

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyProblem, setHistoryProblem] = useState<GroupProblem | null>(null);
  const [historySubmissions, setHistorySubmissions] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState<any | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);

  const [groupSearch, setGroupSearch] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [joinSuccess, setJoinSuccess] = useState('');
  const [copiedGroupCode, setCopiedGroupCode] = useState(false);

  const CATEGORIES = [
    { id: 'programming_cpp', label: 'Cú pháp cơ bản' },
    { id: 'linear_data_structures', label: 'Cấu trúc dữ liệu tuyến tính' },
    { id: 'array_string_techniques', label: 'Kỹ thuật mảng & Chuỗi' },
    { id: 'divide_conquer_searching', label: 'Chia để trị & Tìm kiếm' },
    { id: 'backtracking_state_search', label: 'Duyệt & Tìm kiếm trạng thái' },
    { id: 'greedy_ternary_search', label: 'Tham lam & Tìm cực trị' },
    { id: 'algorithmic_number_theory', label: 'Số học thuật toán' },
    { id: 'nonlinear_data_structures', label: 'Cấu trúc dữ liệu phi tuyến tính' },
    { id: 'modular_matrix_math', label: 'Đồng dư & Nhân ma trận' },
    { id: 'dynamic_programming', label: 'Quy hoạch động' },
    { id: 'advanced_data_structures', label: 'Cấu trúc dữ liệu nâng cao' },
    { id: 'basic_graph_algorithms', label: 'Giải thuật Đồ thị cơ bản' },
    { id: 'advanced_string_algorithms', label: 'Xử lý chuỗi nâng cao' },
    { id: 'shortest_path_flow', label: 'Đường đi ngắn nhất & Luồng' },
    { id: 'tree_algorithms', label: 'Giải thuật cấu trúc Cây' },
    { id: 'computational_geometry', label: 'Hình học tính toán' },
  ];

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    fetchGroups();
  }, [isAuthenticated]);

  useEffect(() => {
    const fetchToolStatus = async () => {
      try {
        const res = await api.get('/ai-tools/status');
        if (res.data?.success && res.data?.statuses) {
          setAiToolStatus(res.data.statuses);
        }
      } catch (e) {
        console.warn('Failed to fetch AI tool status:', e);
      }
    };
    fetchToolStatus();
  }, []);

  useEffect(() => {
    if (selectedGroup) {
      const fetchUnread = async () => {
        try {
          const res = await api.get(`/groups/${selectedGroup.id}/theory/notifications`);
          if (res.data?.success) {
            setUnreadNotificationCount(res.data.unreadCount || 0);
          }
        } catch (e) {
        }
      };
      fetchUnread();
    }
  }, [selectedGroup]);

  const fetchGroups = async () => {
    setLoading(true);
    try {
      const res = await api.get('/groups/student');
      setGroups(res.data.groups || []);
    } catch (err) {
      console.error('Failed to load groups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (groups.length === 0) return;
    if (targetGroupId) {
      const matchedGroup = groups.find(g => g.id === targetGroupId);
      if (matchedGroup && selectedGroup?.id !== matchedGroup.id) {
        handleSelectGroup(matchedGroup, false);
      }
    } else {
      setSelectedGroup(null);
    }
  }, [targetGroupId, groups]);

  useEffect(() => {
    if (urlTab && ['problems', 'dashboard', 'history', 'skills', 'notifications'].includes(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const loadGroupData = async (groupId: string) => {
    setProblemsLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/problems`);
      setGroupProblems(res.data.problems || []);
    } catch (err) {
      console.error('Failed to fetch group problems:', err);
    } finally {
      setProblemsLoading(false);
    }

    setStatsLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/student-stats`);
      setStatsData(res.data);
    } catch (err) {
      console.error('Failed to fetch student group stats:', err);
    } finally {
      setStatsLoading(false);
    }

    setSkillsLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/student-skills`);
      setSkillsData(res.data);
    } catch (err) {
      console.error('Failed to fetch student skills:', err);
    } finally {
      setSkillsLoading(false);
    }

    fetchGroupSubmissions(groupId, 1, '', 'all');
  };

  const fetchGroupSubmissions = async (groupId: string, page = 1, search = '', verdict = 'all') => {
    setAllSubmissionsLoading(true);
    try {
      const params: any = { page, limit: 10 };
      if (search.trim()) params.search = search.trim();
      if (verdict && verdict !== 'all') params.verdict = verdict;
      const res = await api.get(`/groups/${groupId}/submissions`, { params });
      setAllSubmissions(res.data.submissions || []);
      setAllSubmissionsTotal(res.data.pagination?.totalItems || 0);
      setAllSubmissionsTotalPages(res.data.pagination?.totalPages || 1);
    } catch (err) {
      console.error('Failed to fetch group submissions:', err);
    } finally {
      setAllSubmissionsLoading(false);
    }
  };

  const handleSelectGroup = (group: GroupMeta, updateUrl = true) => {
    setSelectedGroup(group);
    if (updateUrl) {
      setSearchParams({ groupId: group.id, tab: activeTab }, { replace: false });
    }
    setProblemSearch('');
    setSelectedTopic('all');
    setSelectedDifficulty('all');
    setSelectedSession('all');
    setCurrentPage(1);
    loadGroupData(group.id);
  };

  const handleTabChange = (newTab: 'problems' | 'dashboard' | 'history' | 'skills' | 'notifications' | 'agent') => {
    setActiveTab(newTab);
    if (selectedGroup) {
      setSearchParams({ groupId: selectedGroup.id, tab: newTab }, { replace: false });
    }
    if (newTab === 'history' && selectedGroup) {
      fetchGroupSubmissions(selectedGroup.id, allSubmissionsPage, allSubmissionsSearch, allSubmissionsVerdict);
    }
    if (newTab === 'notifications') {
      setUnreadNotificationCount(0);
    }
  };

  const handlePracticeSkill = (subtopic: string) => {
    handleTabChange('problems');
    setProblemSearch(subtopic);
    setSelectedTopic('all');
    setSelectedDifficulty('all');
    setSelectedSession('all');
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    setJoinSuccess('');

    if (joinCode.length !== 6) {
      setJoinError('Mã nhóm phải chứa chính xác 6 ký tự.');
      return;
    }

    setJoinLoading(true);
    try {
      const res = await api.post('/groups/join', { code: joinCode });
      setJoinSuccess(`Tham gia nhóm "${res.data.group.name}" thành công!`);
      setJoinCode('');
      fetchGroups();
    } catch (err: any) {
      setJoinError(err.response?.data?.message || 'Không thể tham gia nhóm. Vui lòng kiểm tra lại mã.');
    } finally {
      setJoinLoading(false);
    }
  };

  const handleShowHistory = async (prob: GroupProblem) => {
    setHistoryProblem(prob);
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    setHistorySubmissions([]);
    try {
      const res = await api.get(`/problems/${prob.id}/submissions`);
      setHistorySubmissions(res.data);
    } catch (err) {
      console.error('Failed to fetch submission history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const availableSessions = useMemo(() => {
    const set = new Set<number>();
    groupProblems.forEach(p => set.add(p.session || 1));
    return Array.from(set).sort((a, b) => a - b);
  }, [groupProblems]);

  const problemSttFormattedMap = useMemo(() => {
    const sessionCounts: Record<number, number> = {};
    const map = new Map<string, string>();
    groupProblems.forEach(p => {
      const sess = p.session || 1;
      sessionCounts[sess] = (sessionCounts[sess] || 0) + 1;
      map.set(p.id, `B${sess}.${sessionCounts[sess]}`);
    });
    return map;
  }, [groupProblems]);

  const filteredProblems = useMemo(() => {
    return groupProblems.filter(p => {
      const sub = (p.subtopic || '').toLowerCase();
      const cat = (CATEGORIES.find(c => c.id === p.category)?.label || p.category).toLowerCase();
      const q = problemSearch.toLowerCase().trim();
      const matchesSearch = !q || p.title.toLowerCase().includes(q) || cat.includes(q) || sub.includes(q);
      const matchesTopic = selectedTopic === 'all' || p.category === selectedTopic;
      let matchesDifficulty = true;
      if (selectedDifficulty !== 'all') {
        const pts = p.points || 0;
        if (selectedDifficulty === 'easy') {
          matchesDifficulty = pts <= 1.5;
        } else if (selectedDifficulty === 'medium') {
          matchesDifficulty = pts > 1.5 && pts <= 3.0;
        } else if (selectedDifficulty === 'hard') {
          matchesDifficulty = pts > 3.0;
        }
      }
      const matchesSession = selectedSession === 'all' || (p.session || 1) === Number(selectedSession);
      return matchesSearch && matchesTopic && matchesDifficulty && matchesSession;
    });
  }, [groupProblems, problemSearch, selectedTopic, selectedDifficulty, selectedSession]);

  const totalPages = Math.ceil(filteredProblems.length / itemsPerPage);
  const paginatedProblems = filteredProblems.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push('...');
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (currentPage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  const filteredSkills = useMemo(() => {
    if (!skillsData?.skills) return [];
    let list = [...skillsData.skills];

    if (skillSearch.trim()) {
      const q = skillSearch.toLowerCase().trim();
      list = list.filter(s =>
        s.subtopic.toLowerCase().includes(q) ||
        s.categoryLabel.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    }

    if (skillFilter === 'high_risk') {
      list = list.filter(s => s.status === 'HIGH_RISK');
    } else if (skillFilter === 'medium_risk') {
      list = list.filter(s => s.status === 'MODERATE_RISK');
    } else if (skillFilter === 'mastered') {
      list = list.filter(s => s.status === 'MASTERED');
    } else if (skillFilter === 'insufficient') {
      list = list.filter(s => s.isInsufficientData || s.status === 'INSUFFICIENT_DATA' || s.status === 'UNATTEMPTED');
    }

    if (skillSort === 'risk_desc') {
      list.sort((a, b) => b.riskScore - a.riskScore);
    } else if (skillSort === 'mastery_desc') {
      list.sort((a, b) => b.masteryScore - a.masteryScore);
    } else if (skillSort === 'problems_desc') {
      list.sort((a, b) => b.totalProblems - a.totalProblems);
    } else if (skillSort === 'name_asc') {
      list.sort((a, b) => a.subtopic.localeCompare(b.subtopic, 'vi'));
    }

    return list;
  }, [skillsData, skillSearch, skillFilter, skillSort]);

  const enrichedGroupSkills = useMemo(() => {
    if (!skillsData?.skills) return [];
    return skillsData.skills.map((s) => {
      const totalAttempts = s.totalSubmissions;
      const correctAttempts = s.correctSubmissions ?? (s.recentSubmissions?.filter(r => r.isAc).length || s.solvedProblems);
      const accuracy = s.accuracy !== undefined ? s.accuracy : (totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 1000) / 10 : 0);
      const mastery = Math.round(s.masteryScore * 10) / 10;
      const riskPercent = Math.round(s.riskScore * 10) / 10;
      let consecutiveFailures = s.consecutiveFailures;
      if (consecutiveFailures === undefined) {
        consecutiveFailures = 0;
        if (s.recentSubmissions) {
          for (let i = s.recentSubmissions.length - 1; i >= 0; i--) {
            if (!s.recentSubmissions[i].isAc) consecutiveFailures++;
            else break;
          }
        }
      }
      return {
        ...s,
        loTitle: s.subtopic,
        mastery,
        accuracy,
        riskPercent,
        totalAttempts,
        correctAttempts,
        consecutiveFailures,
      };
    });
  }, [skillsData]);

  const evaluatedGroupSkills = useMemo(() => {
    return enrichedGroupSkills.filter(s => s.totalAttempts > 0);
  }, [enrichedGroupSkills]);

  const weakestGroupSkill = useMemo(() => {
    if (evaluatedGroupSkills.length === 0) return null;
    return [...evaluatedGroupSkills].sort((a, b) => b.riskPercent - a.riskPercent)[0] || null;
  }, [evaluatedGroupSkills]);

  const strongestGroupSkill = useMemo(() => {
    if (evaluatedGroupSkills.length === 0) return null;
    return [...evaluatedGroupSkills].sort((a, b) => b.mastery - a.mastery)[0] || null;
  }, [evaluatedGroupSkills]);

  const totalGroupAttemptsSum = useMemo(() => {
    if (skillsData?.summary?.totalAttempts !== undefined) return skillsData.summary.totalAttempts;
    return enrichedGroupSkills.reduce((sum, s) => sum + s.totalAttempts, 0);
  }, [skillsData, enrichedGroupSkills]);

  const correctGroupAttemptsSum = useMemo(() => {
    if (skillsData?.summary?.correctAttempts !== undefined) return skillsData.summary.correctAttempts;
    return enrichedGroupSkills.reduce((sum, s) => sum + s.correctAttempts, 0);
  }, [skillsData, enrichedGroupSkills]);

  const overallGroupAccuracy = useMemo(() => {
    if (skillsData?.summary?.overallAccuracy !== undefined) return skillsData.summary.overallAccuracy;
    return totalGroupAttemptsSum > 0 ? Math.round((correctGroupAttemptsSum / totalGroupAttemptsSum) * 1000) / 10 : 0;
  }, [skillsData, totalGroupAttemptsSum, correctGroupAttemptsSum]);

  const radarSkills = useMemo(() => {
    if (evaluatedGroupSkills.length === 0) return [];
    const sorted = [...evaluatedGroupSkills].sort((a, b) => b.totalAttempts - a.totalAttempts || b.riskPercent - a.riskPercent);
    return sorted.slice(0, 6);
  }, [evaluatedGroupSkills]);

  const displayComparisonSkills = useMemo(() => {
    return [...evaluatedGroupSkills].sort((a, b) => {
      return b.totalAttempts - a.totalAttempts || b.riskPercent - a.riskPercent;
    });
  }, [evaluatedGroupSkills]);

  const handleOpenSkillDetail = (skill: any) => {
    setSelectedGroupSkillForDetail(skill);
    setHoveredSkillPoint(null);
    setSkillTooltipPos(null);
    setSkillHistoryFilter('all');
    setSkillHistoryLimit(10);
    setChartFilterScope('all');
    setChartFilterVerdict('all');
    setChartShowMastery(true);
    setChartShowRisk(true);
    setIsSkillDetailModalOpen(true);
  };

  const skillProgressionData = useMemo(() => {
    if (!selectedGroupSkillForDetail) return [];
    if (selectedGroupSkillForDetail.progression && selectedGroupSkillForDetail.progression.length > 0) {
      return selectedGroupSkillForDetail.progression;
    }
    const recent = selectedGroupSkillForDetail.recentSubmissions || [];
    if (recent.length === 0) return [];
    return recent.map((r: any, idx: number) => ({
      attempt: idx + 1,
      id: r.id,
      verdict: r.verdict || (r.isAc ? 'AC' : 'WA'),
      isAc: Boolean(r.isAc),
      score: r.score ?? (r.isAc ? 100 : 0),
      masteryScore: selectedGroupSkillForDetail.mastery || 0,
      riskScore: selectedGroupSkillForDetail.riskPercent || 0,
      createdAt: r.createdAt,
    }));
  }, [selectedGroupSkillForDetail]);

  const filteredChartProgression = useMemo(() => {
    let list = skillProgressionData;
    if (list.length === 0) return [];

    if (chartFilterVerdict === 'ac') {
      list = list.filter((p: any) => p.isAc || p.verdict === 'AC' || p.verdict === 'ACCEPTED');
    } else if (chartFilterVerdict === 'failed') {
      list = list.filter((p: any) => !(p.isAc || p.verdict === 'AC' || p.verdict === 'ACCEPTED'));
    }

    if (chartFilterScope !== 'all') {
      const count = parseInt(chartFilterScope, 10);
      if (!isNaN(count) && list.length > count) {
        list = list.slice(list.length - count);
      }
    }

    return list;
  }, [skillProgressionData, chartFilterVerdict, chartFilterScope]);

  const progressionCoords = useMemo<ProgressionCoord[]>(() => {
    const list = filteredChartProgression;
    if (list.length === 0) return [];
    const plotLeft = 46;
    const plotRight = Math.max(plotLeft + 120, chartContainerWidth - 20);
    const plotTop = 16;
    const plotHeight = 120;
    const plotWidth = plotRight - plotLeft;

    const gap = list.length > 1 ? plotWidth / (list.length - 1) : plotWidth;

    return list.map((pt: any, i: number) => {
      const x = list.length === 1 ? plotLeft + plotWidth / 2 : plotLeft + i * gap;
      const mScore = Math.min(100, Math.max(0, Number(pt.masteryScore ?? 0)));
      const rScore = Math.min(100, Math.max(0, Number(pt.riskScore ?? 0)));
      const yMastery = plotTop + (plotHeight * (100 - mScore)) / 100;
      const yRisk = plotTop + (plotHeight * (100 - rScore)) / 100;
      return {
        pt,
        x,
        yMastery,
        yRisk,
        mScore,
        rScore,
      };
    });
  }, [filteredChartProgression, chartContainerWidth]);

  const { masteryLinePath, riskLinePath, masteryAreaPath, riskAreaPath, coordsGap } = useMemo(() => {
    if (progressionCoords.length === 0) {
      return { masteryLinePath: '', riskLinePath: '', masteryAreaPath: '', riskAreaPath: '', coordsGap: 60 };
    }
    const plotBottom = 136;
    const plotLeft = 46;
    const plotRight = Math.max(plotLeft + 120, chartContainerWidth - 20);
    const gap = progressionCoords.length > 1 ? (plotRight - plotLeft) / (progressionCoords.length - 1) : 60;

    if (progressionCoords.length === 1) {
      return {
        masteryLinePath: '',
        riskLinePath: '',
        masteryAreaPath: '',
        riskAreaPath: '',
        coordsGap: 80,
      };
    }

    const mLine = progressionCoords.map((c: ProgressionCoord, i: number) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.yMastery.toFixed(1)}`).join(' ');
    const rLine = progressionCoords.map((c: ProgressionCoord, i: number) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.yRisk.toFixed(1)}`).join(' ');

    const firstX = progressionCoords[0].x.toFixed(1);
    const lastX = progressionCoords[progressionCoords.length - 1].x.toFixed(1);

    const mArea = `${mLine} L ${lastX} ${plotBottom} L ${firstX} ${plotBottom} Z`;
    const rArea = `${rLine} L ${lastX} ${plotBottom} L ${firstX} ${plotBottom} Z`;

    return {
      masteryLinePath: mLine,
      riskLinePath: rLine,
      masteryAreaPath: mArea,
      riskAreaPath: rArea,
      coordsGap: gap,
    };
  }, [progressionCoords, chartContainerWidth]);

  const handleChartMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (progressionCoords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const svgX = (mouseX / rect.width) * chartContainerWidth;

    let closestIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < progressionCoords.length; i++) {
      const diff = Math.abs(progressionCoords[i].x - svgX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }

    setHoveredSkillPoint(closestIdx);
    setSkillTooltipPos({ x: mouseX, y: mouseY });
  };

  const handleChartMouseLeave = () => {
    setHoveredSkillPoint(null);
    setSkillTooltipPos(null);
  };

  const filteredSkillSubmissions = useMemo(() => {
    if (!selectedGroupSkillForDetail) return [];
    const list = selectedGroupSkillForDetail.progression && selectedGroupSkillForDetail.progression.length > 0
      ? [...selectedGroupSkillForDetail.progression].reverse()
      : (selectedGroupSkillForDetail.recentSubmissions || []).slice();

    return list.filter((sub: any) => {
      const isAc = sub.isAc || sub.verdict === 'AC' || sub.verdict === 'ACCEPTED';
      if (skillHistoryFilter === 'ac') return isAc;
      if (skillHistoryFilter === 'failed') return !isAc;
      return true;
    });
  }, [selectedGroupSkillForDetail, skillHistoryFilter]);

  const visibleSkillSubmissions = useMemo(() => {
    return filteredSkillSubmissions.slice(0, skillHistoryLimit);
  }, [filteredSkillSubmissions, skillHistoryLimit]);

  const filteredGroups = groups.filter(g =>
    g.name.toLowerCase().includes(groupSearch.toLowerCase()) ||
    (g.creator?.name || '').toLowerCase().includes(groupSearch.toLowerCase())
  );

  const formatDuration = (totalSeconds: number) => {
    if (!totalSeconds || totalSeconds <= 0) return '0 phút';
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    if (hours > 0) return `${hours} giờ ${mins} phút`;
    return `${mins} phút`;
  };

  const formatSolvingDuration = (seconds?: number | null) => {
    if (seconds === undefined || seconds === null || seconds <= 0) return '--';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m}p ${s}s`;
    if (m > 0) return `${m}p ${String(s).padStart(2, '0')}s`;
    return `${s}s`;
  };

  const formatLocalDateKey = (dateInput: Date | string) => {
    const d = new Date(dateInput);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const lineChartData = useMemo(() => {
    const rawTimeline = statsData?.timeline || [];
    const submissions = statsData?.submissions || [];

    const dateMap = new Map<string, { total: number; acCount: number; durationSeconds: number }>();

    if (submissions.length > 0) {
      submissions.forEach((s: any) => {
        try {
          const dStr = formatLocalDateKey(s.createdAt);
          if (!dateMap.has(dStr)) {
            dateMap.set(dStr, { total: 0, acCount: 0, durationSeconds: 0 });
          }
          const item = dateMap.get(dStr)!;
          item.total++;
          item.durationSeconds += Math.max(0, s.durationSeconds || 0);
          if (s.isAc) item.acCount++;
        } catch (e) { }
      });
    } else if (rawTimeline.length > 0) {
      rawTimeline.forEach((t: any) => {
        dateMap.set(t.date, {
          total: t.total || 0,
          acCount: t.acCount || 0,
          durationSeconds: t.durationSeconds || 0,
        });
      });
    }

    const today = new Date();
    let numDays = 7;
    if (lineChartFilter === '14d') numDays = 14;
    else if (lineChartFilter === '30d') numDays = 30;

    let dates: string[] = [];
    if (lineChartFilter === 'all') {
      const allDates = Array.from(dateMap.keys()).sort();
      if (allDates.length === 0) {
        for (let i = 6; i >= 0; i--) {
          const d = new Date(today);
          d.setDate(today.getDate() - i);
          dates.push(formatLocalDateKey(d));
        }
      } else if (allDates.length === 1) {
        const centerDate = new Date(allDates[0]);
        for (let i = -3; i <= 3; i++) {
          const d = new Date(centerDate);
          d.setDate(centerDate.getDate() + i);
          dates.push(formatLocalDateKey(d));
        }
      } else {
        const start = new Date(allDates[0]);
        const maxDateStr = allDates[allDates.length - 1];
        const todayStr = formatLocalDateKey(today);
        const lastStr = maxDateStr > todayStr ? maxDateStr : todayStr;
        const end = new Date(lastStr);
        const cur = new Date(start);
        while (cur <= end) {
          dates.push(formatLocalDateKey(cur));
          cur.setDate(cur.getDate() + 1);
        }
        if (dates.length > 30) {
          dates = dates.slice(-30);
        }
      }
    } else {
      for (let i = numDays - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        dates.push(formatLocalDateKey(d));
      }
    }

    return dates.map(dateStr => {
      const entry = dateMap.get(dateStr) || { total: 0, acCount: 0, durationSeconds: 0 };
      const [year, month, day] = dateStr.split('-');
      return {
        date: dateStr,
        displayDate: `${day}/${month}`,
        formattedDate: `${day}/${month}/${year}`,
        total: entry.total,
        acCount: entry.acCount,
        durationSeconds: entry.durationSeconds,
      };
    });
  }, [statsData, lineChartFilter]);

  return (
    <div className={`student-theme min-h-screen bg-stone-50 text-stone-850 font-sans flex flex-col justify-between relative ${selectedGroup ? 'h-screen overflow-hidden' : 'overflow-y-auto'}`}>

      <div className="absolute top-0 left-1/4 w-[35rem] h-[35rem] bg-orange-500/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[35rem] h-[35rem] bg-amber-500/5 rounded-full blur-[140px] pointer-events-none" />

      <HeaderNav activeTab="groups" />

      <main className={selectedGroup ? "flex-1 w-full flex flex-col min-h-0 overflow-hidden bg-stone-100/40" : "flex-1 w-full max-w-7xl mx-auto px-4 py-5 z-10 flex flex-col min-h-0 space-y-4 animate-fadeIn"}>

        {!selectedGroup && (
          <div className="bg-white border border-stone-200/80 px-6 py-4 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 text-left select-none">
            <div className="space-y-1">
              <h2 className="text-xl font-black text-stone-900 tracking-wider flex items-center gap-2">
                <Users className="w-5 h-5 text-orange-500" />
                Tổ chức / Nhóm học tập
              </h2>
              <p className="text-xs text-stone-500 font-semibold">
                Gia nhập phòng học tập riêng để nhận đề bài, tài liệu luyện tập độc quyền từ giáo viên của bạn.
              </p>
            </div>
          </div>
        )}

        {selectedGroup ? (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row bg-transparent overflow-hidden h-full w-full">

            <div className="w-full md:w-64 lg:w-72 shrink-0 bg-white border-r border-stone-200 flex flex-col justify-between select-none font-sans z-10 h-full overflow-hidden">

              <div className="p-4 border-b border-stone-150 bg-stone-50/50 flex items-center gap-3">
                <button
                  onClick={() => {
                    setSelectedGroup(null);
                    setSearchParams({}, { replace: true });
                    navigate('/groups');
                  }}
                  className="p-2 bg-white border border-stone-200 hover:border-orange-500 hover:text-orange-600 rounded-xl text-stone-600 cursor-pointer shadow-sm transition-all active:scale-90"
                  title="Quay lại danh sách nhóm"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0 flex-1 text-left">
                  <h3 className="text-sm font-black text-stone-900 truncate">{selectedGroup.name}</h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[9px] bg-stone-100 border border-stone-200 text-stone-500 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
                      MÃ: {selectedGroup.code}
                    </span>
                    <span className="text-[9px] bg-orange-50 border border-orange-100 text-orange-600 px-1.5 py-0.5 rounded font-bold">
                      {groupProblems.length} bài tập
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 space-y-1.5 flex-1 overflow-y-auto text-left">
                <button
                  onClick={() => handleTabChange('problems')}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2.5 font-sans border-none ${activeTab === 'problems'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                    }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Bài tập</span>
                </button>

                <button
                  onClick={() => handleTabChange('dashboard')}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2.5 font-sans border-none ${activeTab === 'dashboard'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                    }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Dashboard</span>
                </button>

                <button
                  onClick={() => handleTabChange('history')}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2.5 font-sans border-none ${activeTab === 'history'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                    }`}
                >
                  <History className="w-4 h-4" />
                  <span>Các bài nộp</span>
                </button>

                <button
                  onClick={() => handleTabChange('skills')}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2.5 font-sans border-none ${activeTab === 'skills'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                    }`}
                >
                  <Award className="w-4 h-4" />
                  <span>Kỹ năng</span>
                </button>

                <button
                  onClick={() => handleTabChange('notifications')}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between font-sans border-none ${activeTab === 'notifications'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Bell className="w-4 h-4" />
                    <span>Thông báo</span>
                  </div>
                  {unreadNotificationCount > 0 && (
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${activeTab === 'notifications' ? 'bg-white text-orange-600' : 'bg-red-500 text-white'}`}>
                      {unreadNotificationCount}
                    </span>
                  )}
                </button>
              </div>

              <div className="p-3.5 border-t border-stone-150 bg-stone-50/40 space-y-2">
                <div className="p-2.5 bg-white border border-stone-200 rounded-2xl space-y-1 shadow-sm text-left font-sans">
                  <div className="text-[10px] font-bold text-stone-400 uppercase">Mã mời nhóm</div>
                  <div className="flex items-center justify-between">
                    <strong className="text-orange-600 text-sm font-mono tracking-widest">{selectedGroup.code}</strong>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(selectedGroup.code);
                        setCopiedGroupCode(true);
                        setTimeout(() => setCopiedGroupCode(false), 2000);
                      }}
                      className="p-1 hover:bg-stone-100 rounded-lg text-stone-400 hover:text-stone-700 transition-all border-none bg-transparent cursor-pointer"
                      title="Sao chép mã mời"
                    >
                      {copiedGroupCode ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => loadGroupData(selectedGroup.id)}
                  className="w-full py-2 bg-white hover:bg-stone-100 border border-stone-200 rounded-xl text-stone-600 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm active:scale-95 font-sans"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Làm mới dữ liệu</span>
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col min-h-0 bg-stone-50/30 overflow-hidden h-full">

              <div className="p-4 px-6 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 text-left select-none font-sans shadow-sm shrink-0">
                <div>
                  <h3 className="text-base font-extrabold text-stone-900 tracking-wide">
                    {activeTab === 'problems' && 'Danh sách Bài tập'}
                    {activeTab === 'dashboard' && 'Dashboard Tiến độ Học tập'}
                    {activeTab === 'history' && 'Lịch sử Nộp bài Cá nhân'}
                    {activeTab === 'skills' && 'Đánh giá Kỹ năng & Mức độ Rủi ro'}
                    {activeTab === 'notifications' && 'Thông báo & Phản hồi Sổ tay'}
                    {activeTab === 'agent' && 'AI Agent Định hướng Sư phạm (A1–A4)'}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  {activeTab === 'problems' && (
                    <span className="text-xs font-bold text-stone-500 bg-stone-100 px-3 py-1 rounded-full">
                      Hiển thị {filteredProblems.length} / {groupProblems.length} bài
                    </span>
                  )}
                  {activeTab === 'dashboard' && (
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                      Đã hoàn thành {statsData?.summary?.completionRate ?? 0}%
                    </span>
                  )}
                  {activeTab === 'history' && (
                    <span className="text-xs font-bold text-stone-600 bg-stone-100 px-3 py-1 rounded-full">
                      Tổng số {allSubmissionsTotal} bài nộp
                    </span>
                  )}
                  {activeTab === 'skills' && (
                    <span className="text-xs font-bold text-orange-600 bg-orange-50 border border-orange-200 px-3 py-1 rounded-full">
                      Điểm thành thạo TB: {skillsData?.summary?.averageMastery ?? 0}/100
                    </span>
                  )}
                  {activeTab === 'notifications' && (
                    <span className="text-xs font-bold text-blue-600 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
                      Phản hồi học tập cá nhân
                    </span>
                  )}
                  {activeTab === 'agent' && (
                    <span className="text-xs font-bold text-violet-700 bg-violet-50 border border-violet-200 px-3 py-1 rounded-full flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                      Can thiệp thích ứng theo bài nộp
                    </span>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 min-h-0 text-left space-y-5">

                {activeTab === 'problems' && (
                  <div className="space-y-4">
                    <div className="bg-white border border-stone-200 rounded-2xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-3 text-left">
                      <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                        <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 px-3 py-1.5 rounded-xl text-stone-600 w-full sm:w-80 md:w-96 lg:w-[450px] shadow-inner focus-within:border-orange-500 focus-within:ring-1 focus-within:ring-orange-500 transition-all">
                          <Search className="w-4 h-4 text-stone-400 shrink-0" />
                          <input
                            type="text"
                            placeholder="Tìm kiếm theo tiêu đề bài tập..."
                            value={problemSearch}
                            onChange={e => setProblemSearch(e.target.value)}
                            className="bg-transparent border-none outline-none text-xs text-stone-850 placeholder-stone-400 w-full font-semibold"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-bold text-stone-600">
                          <span className="text-stone-400 font-normal">Buổi:</span>
                          <select
                            value={selectedSession}
                            onChange={(e) => setSelectedSession(e.target.value)}
                            className="px-2.5 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 outline-none focus:border-orange-500 cursor-pointer shadow-xs"
                          >
                            <option value="all">Tất cả các buổi</option>
                            {availableSessions.map((sess) => (
                              <option key={sess} value={sess}>
                                Buổi {sess}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-bold text-stone-600">
                          <span className="text-stone-400 font-normal">Chủ đề:</span>
                          <select
                            value={selectedTopic}
                            onChange={(e) => setSelectedTopic(e.target.value)}
                            className="px-2.5 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 outline-none focus:border-orange-500 cursor-pointer shadow-xs min-w-[130px] max-w-[200px]"
                          >
                            <option value="all">Tất cả chủ đề</option>
                            {CATEGORIES.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-bold text-stone-600">
                          <span className="text-stone-400 font-normal">Độ khó:</span>
                          <select
                            value={selectedDifficulty}
                            onChange={(e) => setSelectedDifficulty(e.target.value)}
                            className="px-2.5 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 outline-none focus:border-orange-500 cursor-pointer shadow-xs"
                          >
                            <option value="all">Tất cả độ khó</option>
                            <option value="easy">Dễ (≤ 1.5 ★)</option>
                            <option value="medium">Trung bình (1.6 - 3.0 ★)</option>
                            <option value="hard">Khó (&gt; 3.0 ★)</option>
                          </select>
                        </div>
                      </div>

                    </div>

                    {problemsLoading ? (
                      <div className="py-24 flex flex-col items-center justify-center space-y-3">
                        <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                        <span className="text-xs text-stone-400 font-bold">Đang tải danh sách bài tập...</span>
                      </div>
                    ) : (
                      <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden shadow-xs">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-stone-200 bg-stone-50/80 text-stone-600 font-extrabold text-[11px] uppercase tracking-wider select-none">
                              <th className="px-3.5 py-3.5 w-14 text-center font-sans">Đạt</th>
                              <th className="px-4 py-3.5 font-sans text-left min-w-[220px]">Tiêu đề bài tập</th>
                              <th className="px-3.5 py-3.5 w-60 text-left font-sans">Chủ đề</th>
                              <th className="px-3.5 py-3.5 w-24 text-center font-sans">Độ khó</th>
                              <th className="px-3.5 py-3.5 w-28 text-center font-sans">Số bài AC</th>
                              <th className="px-3.5 py-3.5 w-24 text-center font-sans">Tỷ lệ AC</th>
                              <th className="px-4 py-3.5 w-52 text-right pr-6 font-sans">Thao tác</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                            {paginatedProblems.map((prob) => {
                              const catLabel = CATEGORIES.find(c => c.id === prob.category)?.label || prob.category;

                              return (
                                <tr key={prob.id} className="hover:bg-orange-50/20 transition-colors">
                                  <td className="px-3.5 py-3.5 text-center shrink-0">
                                    {prob.isSolved ? (
                                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100/90 text-emerald-600 font-extrabold text-xs shadow-xs mx-auto">
                                        ✓
                                      </span>
                                    ) : prob.isAttempted ? (
                                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-red-100/90 text-red-600 font-extrabold text-xs shadow-xs mx-auto">
                                        ✕
                                      </span>
                                    ) : (
                                      <span className="text-stone-300 font-bold text-sm">-</span>
                                    )}
                                  </td>

                                  <td className="px-4 py-3.5 min-w-[220px]">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2 py-0.5 bg-orange-50 border border-orange-200 text-orange-600 rounded font-mono font-black text-xs shrink-0">
                                        {problemSttFormattedMap.get(prob.id) || `B${prob.session || 1}`}
                                      </span>
                                      <div
                                        onClick={() => {
                                          if (prob.isLocked) return;
                                          navigate(`/practice/${prob.id}?fromGroup=true&groupId=${selectedGroup.id}`);
                                        }}
                                        className={`font-extrabold text-[13.5px] leading-snug transition-colors ${prob.isLocked
                                          ? 'text-stone-500 cursor-not-allowed select-none'
                                          : 'text-stone-900 hover:text-orange-600 cursor-pointer'
                                          }`}
                                        title={prob.isLocked ? 'Bài tập đã bị giáo viên khóa' : prob.title}
                                      >
                                        {prob.title}
                                      </div>
                                      {prob.isLocked && (
                                        <span className="px-2 py-0.5 bg-red-50 border border-red-200 text-red-600 rounded text-[10px] font-bold shrink-0">
                                          🔒 Đã khóa
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-stone-400 mt-1 font-semibold flex items-center gap-2">
                                      <span>Buổi {prob.session || 1}</span>
                                      <span>•</span>
                                      <span>Limit: {prob.timeLimitMs}ms / {prob.memoryLimitMb}MB</span>
                                    </div>
                                  </td>

                                  <td className="px-3.5 py-3.5 w-60">
                                    <div className="font-extrabold text-stone-800 text-xs truncate max-w-[210px]" title={catLabel}>
                                      {catLabel}
                                    </div>
                                    {prob.subtopic && (
                                      <div className="text-[10px] text-stone-400 truncate max-w-[210px] font-semibold mt-0.5" title={prob.subtopic}>
                                        {prob.subtopic}
                                      </div>
                                    )}
                                  </td>

                                  <td className="px-3.5 py-3.5 w-24 text-center font-extrabold text-amber-600 font-mono text-xs whitespace-nowrap">
                                    <span className="px-2 py-0.5 bg-amber-50 border border-amber-200/80 rounded-lg inline-block">
                                      ★ {prob.points.toFixed(1)}
                                    </span>
                                  </td>

                                  <td className="px-3.5 py-3.5 w-28 text-center whitespace-nowrap">
                                    <span className="font-extrabold text-stone-850 text-xs font-sans">{prob.acCount} HS AC</span>
                                    <p className="text-[10px] text-stone-400">{prob.totalSubmissions} nộp</p>
                                  </td>

                                  <td className="px-3.5 py-3.5 w-24 text-center whitespace-nowrap">
                                    <span className="font-extrabold text-emerald-600 text-xs font-mono">{prob.acRate}</span>
                                  </td>

                                  <td className="px-4 py-3.5 text-right pr-6 whitespace-nowrap">
                                    <div className="flex items-center justify-end whitespace-nowrap shrink-0 gap-1.5">
                                      {aiToolStatus['GROUP_THEORY_NOTEBOOK'] && (prob.isAttempted || prob.isSolved) && (
                                        <button
                                          onClick={() => {
                                            setSelectedProblemForTheory({ id: prob.id, title: prob.title });
                                            setIsTheoryDrawerOpen(true);
                                          }}
                                          className="px-3.5 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-full text-xs font-extrabold transition-all shadow-sm hover:shadow-md cursor-pointer border-none font-sans whitespace-nowrap shrink-0 inline-flex items-center active:scale-95"
                                          title={`Xem sổ tay lý thuyết cho bài: ${prob.title}`}
                                        >
                                          Sổ tay
                                        </button>
                                      )}
                                      {!prob.isLocked && (
                                        <button
                                          onClick={() => navigate(`/practice/${prob.id}?fromGroup=true&groupId=${selectedGroup.id}`)}
                                          className="px-3.5 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-full text-xs font-extrabold transition-all shadow-sm hover:shadow-md cursor-pointer border-none font-sans whitespace-nowrap shrink-0 inline-flex items-center gap-1 active:scale-95"
                                        >
                                          <span>Luyện tập</span>
                                          <span className="text-[10px] ml-0.5">►</span>
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                            {filteredProblems.length === 0 && (
                              <tr>
                                <td colSpan={7} className="text-center py-20 text-stone-400 italic font-semibold">
                                  {groupProblems.length === 0
                                    ? 'Nhóm chưa có bài tập riêng nào được đẩy lên.'
                                    : 'Không tìm thấy bài tập phù hợp với từ khóa.'}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>

                        {totalPages > 1 && (
                          <div className="px-6 py-3.5 border-t border-stone-200 bg-stone-50/40 flex items-center justify-between select-none">
                            <div className="text-xs text-stone-500 font-semibold">
                              Hiển thị <span className="font-mono text-stone-800">{(currentPage - 1) * itemsPerPage + 1}</span> đến{' '}
                              <span className="font-mono text-stone-800">
                                {Math.min(currentPage * itemsPerPage, filteredProblems.length)}
                              </span>{' '}
                              trong số <span className="font-mono text-stone-800">{filteredProblems.length}</span> bài tập
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                disabled={currentPage === 1}
                                className="px-3 py-1.5 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer border-none"
                              >
                                Trước
                              </button>

                              {getPageNumbers().map((page, index) => {
                                if (page === '...') {
                                  return (
                                    <span
                                      key={`ellipsis-${index}`}
                                      className="w-8 h-8 flex items-center justify-center text-xs font-mono font-bold text-stone-400 select-none"
                                    >
                                      ...
                                    </span>
                                  );
                                }

                                const pageNum = page as number;
                                const isCurrent = pageNum === currentPage;
                                return (
                                  <button
                                    key={pageNum}
                                    onClick={() => setCurrentPage(pageNum)}
                                    className={`w-8 h-8 flex items-center justify-center rounded-lg text-xs font-mono font-bold transition-all shadow-2xs cursor-pointer border-none ${isCurrent
                                      ? 'bg-orange-500 text-white'
                                      : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
                                      }`}
                                  >
                                    {pageNum}
                                  </button>
                                );
                              })}

                              <button
                                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                disabled={currentPage === totalPages}
                                className="px-3 py-1.5 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer border-none"
                              >
                                Sau
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'dashboard' && (
                  <div className="space-y-5">
                    {statsLoading ? (
                      <div className="py-24 flex flex-col items-center justify-center space-y-3">
                        <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                        <span className="text-xs text-stone-400 font-bold">Đang tổng hợp dữ liệu Dashboard...</span>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                          <div className="py-3.5 px-4 bg-white border border-stone-200/80 rounded-2xl flex flex-col justify-center shadow-2xs hover:shadow-xs transition-all space-y-1.5 text-left font-sans">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wide">
                                Bài tập đã làm
                              </span>
                              <div className="p-1.5 bg-amber-50 border border-amber-100 rounded-xl text-amber-600">
                                <BookOpen className="w-4 h-4" />
                              </div>
                            </div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-2xl font-black text-stone-900 font-mono leading-tight">
                                {statsData?.summary?.totalSubmissions ?? 0}
                              </span>
                              <span className="text-xs font-semibold text-stone-400">lượt nộp</span>
                            </div>
                          </div>

                          <div className="py-3.5 px-4 bg-white border border-stone-200/80 rounded-2xl flex flex-col justify-center shadow-2xs hover:shadow-xs transition-all space-y-1.5 text-left font-sans">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                                Các bài AC
                              </span>
                              <div className="p-1.5 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-600">
                                <CheckCircle2 className="w-4 h-4" />
                              </div>
                            </div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-2xl font-black text-emerald-600 font-mono leading-tight">
                                {statsData?.summary?.acSubmissionsCount ?? 0}
                              </span>
                              <span className="text-xs font-semibold text-stone-400">lượt đạt</span>
                            </div>
                          </div>

                          <div className="py-3.5 px-4 bg-white border border-stone-200/80 rounded-2xl flex flex-col justify-center shadow-2xs hover:shadow-xs transition-all space-y-1.5 text-left font-sans">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-indigo-700 uppercase tracking-wide">
                                Tỷ lệ AC
                              </span>
                              <div className="p-1.5 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-600">
                                <TrendingUp className="w-4 h-4" />
                              </div>
                            </div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-2xl font-black text-indigo-600 font-mono leading-tight">
                                {statsData?.summary?.acRate ?? 0}%
                              </span>
                            </div>
                          </div>

                          <div className="py-3.5 px-4 bg-white border border-stone-200/80 rounded-2xl flex flex-col justify-center shadow-2xs hover:shadow-xs transition-all space-y-1.5 text-left font-sans">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-sky-700 uppercase tracking-wide">
                                Tổng thời gian làm bài
                              </span>
                              <div className="p-1.5 bg-sky-50 border border-sky-100 rounded-xl text-sky-600">
                                <Clock className="w-4 h-4" />
                              </div>
                            </div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-2xl font-black text-stone-900 font-mono leading-tight">
                                {formatDuration(statsData?.summary?.totalDurationSeconds ?? 0)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-3 flex flex-col justify-between text-left font-sans">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-3">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                                <LineChart className="w-4 h-4 stroke-[2.5]" />
                              </span>
                              <div>
                                <h4 className="text-[13px] sm:text-[14px] font-extrabold text-stone-900 uppercase tracking-wide">
                                  TIẾN ĐỘ LUYỆN TẬP THEO THỜI GIAN
                                </h4>
                                <p className="text-[10px] text-stone-500 font-medium">
                                  Theo dõi số bài nộp và số bài đạt chuẩn (AC) qua các mốc thời gian
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <div className="flex items-center gap-2.5 bg-stone-50 px-2.5 py-1.5 rounded-xl border border-stone-200/80 text-[10.5px] font-bold">
                                <span className="flex items-center gap-1.5 text-blue-700">
                                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block shadow-2xs" />
                                  Số bài đã làm
                                </span>
                                <span className="flex items-center gap-1.5 text-emerald-700">
                                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block shadow-2xs" />
                                  Số bài AC
                                </span>
                              </div>

                              <div className="flex items-center gap-1 bg-stone-100/80 p-1 rounded-xl text-[10.5px] font-bold">
                                {(
                                  [
                                    { id: '7d', label: '7 ngày qua' },
                                    { id: '14d', label: '14 ngày' },
                                    { id: '30d', label: '30 ngày' },
                                    { id: 'all', label: 'Tất cả' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setLineChartFilter(opt.id)}
                                    className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer border-none font-bold ${lineChartFilter === opt.id
                                      ? 'bg-white text-orange-600 shadow-2xs'
                                      : 'text-stone-500 hover:text-stone-900 bg-transparent'
                                      }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {(() => {
                            const w = 760;
                            const h = 250;
                            const paddingLeft = 45;
                            const paddingRight = 25;
                            const paddingTop = 25;
                            const paddingBottom = 40;
                            const plotWidth = w - paddingLeft - paddingRight;
                            const plotHeight = h - paddingTop - paddingBottom;

                            const maxValRaw = Math.max(
                              ...lineChartData.map(d => d.total),
                              ...lineChartData.map(d => d.acCount),
                              2
                            );
                            const maxVal = maxValRaw <= 4 ? 4 : maxValRaw <= 8 ? 8 : maxValRaw <= 12 ? 12 : Math.ceil(maxValRaw / 5) * 5;
                            const yTicks = [0, Math.round(maxVal * 0.25), Math.round(maxVal * 0.5), Math.round(maxVal * 0.75), maxVal];

                            const points = lineChartData.map((d, i) => {
                              const x = paddingLeft + (i / Math.max(1, lineChartData.length - 1)) * plotWidth;
                              const yTotal = paddingTop + (1 - d.total / maxVal) * plotHeight;
                              const yAc = paddingTop + (1 - d.acCount / maxVal) * plotHeight;
                              return { ...d, x, yTotal, yAc, index: i };
                            });

                            const pathLineTotal = points.length > 0 ? `M ${points[0].x} ${points[0].yTotal} ` + points.map(p => `L ${p.x} ${p.yTotal}`).join(' ') : '';
                            const pathAreaTotal = points.length > 0 ? `${pathLineTotal} L ${points[points.length - 1].x} ${paddingTop + plotHeight} L ${points[0].x} ${paddingTop + plotHeight} Z` : '';

                            const pathLineAc = points.length > 0 ? `M ${points[0].x} ${points[0].yAc} ` + points.map(p => `L ${p.x} ${p.yAc}`).join(' ') : '';
                            const pathAreaAc = points.length > 0 ? `${pathLineAc} L ${points[points.length - 1].x} ${paddingTop + plotHeight} L ${points[0].x} ${paddingTop + plotHeight} Z` : '';

                            return (
                              <div className="relative w-full overflow-hidden select-none" onMouseLeave={() => setHoveredLinePoint(null)}>
                                <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto drop-shadow-2xs overflow-visible">
                                  <defs>
                                    <linearGradient id="lineGradTotal" x1="0" y1="0" x2="0" y2="1">
                                      <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.22" />
                                      <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.01" />
                                    </linearGradient>
                                    <linearGradient id="lineGradAc" x1="0" y1="0" x2="0" y2="1">
                                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                                      <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
                                    </linearGradient>
                                  </defs>

                                  {yTicks.map(val => {
                                    const y = paddingTop + (1 - val / maxVal) * plotHeight;
                                    return (
                                      <g key={val}>
                                        <line
                                          x1={paddingLeft}
                                          y1={y}
                                          x2={paddingLeft + plotWidth}
                                          y2={y}
                                          stroke="#f1f5f9"
                                          strokeDasharray="4 4"
                                          strokeWidth="1"
                                        />
                                        <text
                                          x={paddingLeft - 10}
                                          y={y + 3.5}
                                          textAnchor="end"
                                          className="text-[8.5px] font-mono fill-stone-400 font-semibold"
                                        >
                                          {val}
                                        </text>
                                      </g>
                                    );
                                  })}

                                  {pathAreaTotal && <path d={pathAreaTotal} fill="url(#lineGradTotal)" />}
                                  {pathAreaAc && <path d={pathAreaAc} fill="url(#lineGradAc)" />}

                                  {pathLineTotal && (
                                    <path
                                      d={pathLineTotal}
                                      fill="none"
                                      stroke="#3B82F6"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  )}
                                  {pathLineAc && (
                                    <path
                                      d={pathLineAc}
                                      fill="none"
                                      stroke="#10B981"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  )}

                                  {points.map((p, i) => (
                                    <g key={i}>
                                      <circle
                                        cx={p.x}
                                        cy={p.yTotal}
                                        r={hoveredLinePoint?.index === i ? 6 : 3.5}
                                        fill={hoveredLinePoint?.index === i ? '#2563EB' : 'white'}
                                        stroke="#3B82F6"
                                        strokeWidth="2"
                                        className="transition-all duration-150"
                                      />
                                      <circle
                                        cx={p.x}
                                        cy={p.yAc}
                                        r={hoveredLinePoint?.index === i ? 6 : 3.5}
                                        fill={hoveredLinePoint?.index === i ? '#059669' : 'white'}
                                        stroke="#10B981"
                                        strokeWidth="2"
                                        className="transition-all duration-150"
                                      />
                                    </g>
                                  ))}

                                  {points.map((p, i) => {
                                    const step = Math.max(1, Math.ceil(points.length / 10));
                                    const showLabel = points.length <= 10 || i % step === 0 || i === points.length - 1;
                                    if (!showLabel) return null;
                                    return (
                                      <text
                                        key={`label-${i}`}
                                        x={p.x}
                                        y={h - 15}
                                        textAnchor="middle"
                                        className="text-[8.5px] font-mono fill-stone-400 font-semibold"
                                      >
                                        {p.displayDate}
                                      </text>
                                    );
                                  })}

                                  {hoveredLinePoint && (
                                    <line
                                      x1={hoveredLinePoint.x}
                                      y1={paddingTop}
                                      x2={hoveredLinePoint.x}
                                      y2={paddingTop + plotHeight}
                                      stroke="#94a3b8"
                                      strokeDasharray="3 3"
                                      strokeWidth="1.5"
                                      className="transition-all"
                                    />
                                  )}

                                  {points.map((p, i) => {
                                    const colW = plotWidth / Math.max(1, points.length);
                                    return (
                                      <rect
                                        key={`rect-${i}`}
                                        x={p.x - colW / 2}
                                        y={paddingTop}
                                        width={colW}
                                        height={plotHeight + 35}
                                        fill="transparent"
                                        className="cursor-pointer"
                                        onMouseEnter={() => setHoveredLinePoint(p)}
                                      />
                                    );
                                  })}
                                </svg>

                                {hoveredLinePoint && (
                                  <div
                                    style={{
                                      left: `${(hoveredLinePoint.x / w) * 100}%`,
                                      top: `${(Math.min(hoveredLinePoint.yTotal, hoveredLinePoint.yAc) / h) * 100}%`,
                                      transform: hoveredLinePoint.x > 480 ? 'translate(-105%, -25%)' : 'translate(10%, -25%)',
                                    }}
                                    className="absolute z-30 pointer-events-none p-3.5 bg-white/95 backdrop-blur-md border border-stone-200/90 rounded-2xl shadow-xl space-y-1.5 min-w-[175px] text-left text-xs font-sans transition-all duration-100 animate-in fade-in zoom-in-95"
                                  >
                                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-500 border-b border-stone-100 pb-1.5">
                                      <Calendar className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                      <span>{hoveredLinePoint.formattedDate}</span>
                                    </div>
                                    <div className="flex items-center justify-between font-sans">
                                      <span className="flex items-center gap-1.5 font-bold text-blue-700">
                                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                                        Số bài đã làm:
                                      </span>
                                      <span className="font-black text-stone-900 font-mono text-xs">{hoveredLinePoint.total} bài</span>
                                    </div>
                                    <div className="flex items-center justify-between font-sans">
                                      <span className="flex items-center gap-1.5 font-bold text-emerald-700">
                                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                                        Số bài AC:
                                      </span>
                                      <span className="font-black text-emerald-600 font-mono text-xs">{hoveredLinePoint.acCount} bài</span>
                                    </div>
                                    {hoveredLinePoint.durationSeconds > 0 && (
                                      <div className="flex items-center justify-between text-[10.5px] text-stone-500 pt-1 border-t border-stone-100 font-medium">
                                        <span>Thời gian làm:</span>
                                        <span className="font-bold text-stone-700 font-mono">{formatDuration(hoveredLinePoint.durationSeconds)}</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                          <div className="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-4 flex flex-col justify-between text-left font-sans">
                            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0 shadow-2xs">
                                  <PieChart className="w-4 h-4 stroke-[2.5]" />
                                </span>
                                <div>
                                  <h4 className="text-[13px] sm:text-[14px] font-extrabold text-stone-900 uppercase tracking-wide">
                                    TỶ LỆ NỘP ĐÚNG (AC)
                                  </h4>
                                  <p className="text-[10px] text-stone-500 font-medium">
                                    Tỷ lệ bài nộp đạt chuẩn (Accepted) trên tổng số lượt nộp
                                  </p>
                                </div>
                              </div>
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Tổng 100%
                              </span>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center justify-around gap-6 py-2">
                              <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                                {(() => {
                                  const totalSubs = statsData?.summary?.totalSubmissions || 0;
                                  const acSubs = statsData?.summary?.acSubmissionsCount || 0;
                                  const nonAcSubs = Math.max(0, totalSubs - acSubs);
                                  const acPercent = totalSubs > 0 ? Math.round((acSubs / totalSubs) * 100) : 0;
                                  const nonAcPercent = totalSubs > 0 ? 100 - acPercent : 0;
                                  const r = 62;
                                  const circumference = 2 * Math.PI * r;
                                  const acStroke = (acPercent / 100) * circumference;
                                  const nonAcStroke = (nonAcPercent / 100) * circumference;

                                  return (
                                    <>
                                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 160 160">
                                        <circle
                                          cx="80"
                                          cy="80"
                                          r={r}
                                          stroke="#f1f5f9"
                                          strokeWidth="18"
                                          fill="none"
                                        />
                                        {totalSubs > 0 && (
                                          <>
                                            <circle
                                              cx="80"
                                              cy="80"
                                              r={r}
                                              stroke="#10b981"
                                              strokeWidth="18"
                                              strokeDasharray={`${acStroke} ${circumference}`}
                                              strokeDashoffset="0"
                                              fill="none"
                                              className="transition-all duration-700"
                                            />
                                            {nonAcSubs > 0 && (
                                              <circle
                                                cx="80"
                                                cy="80"
                                                r={r}
                                                stroke="#f43f5e"
                                                strokeWidth="18"
                                                strokeDasharray={`${nonAcStroke} ${circumference}`}
                                                strokeDashoffset={-acStroke}
                                                fill="none"
                                                className="transition-all duration-700"
                                              />
                                            )}
                                          </>
                                        )}
                                      </svg>
                                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none pointer-events-none">
                                        <span className="text-3xl font-black text-emerald-600 font-sans tracking-tight">
                                          {acPercent}%
                                        </span>
                                        <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mt-0.5">
                                          Tỷ lệ AC
                                        </span>
                                      </div>
                                    </>
                                  );
                                })()}
                              </div>

                              <div className="flex-1 space-y-2.5 w-full">
                                {(() => {
                                  const totalSubs = statsData?.summary?.totalSubmissions || 0;
                                  const acSubs = statsData?.summary?.acSubmissionsCount || 0;
                                  const nonAcSubs = Math.max(0, totalSubs - acSubs);
                                  const acPercent = totalSubs > 0 ? Math.round((acSubs / totalSubs) * 100) : 0;
                                  const nonAcPercent = totalSubs > 0 ? 100 - acPercent : 0;

                                  return (
                                    <>
                                      <div className="p-2.5 bg-emerald-50/60 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                          <span className="w-3 h-3 rounded-md bg-emerald-500 shrink-0" />
                                          <span className="font-bold text-stone-800">Bài nộp AC (Accepted)</span>
                                        </div>
                                        <span className="font-mono font-black text-emerald-700">
                                          {acSubs} bài ({acPercent}%)
                                        </span>
                                      </div>

                                      <div className="p-2.5 bg-rose-50/60 border border-rose-200/80 rounded-xl flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                          <span className="w-3 h-3 rounded-md bg-rose-500 shrink-0" />
                                          <span className="font-bold text-stone-800">Bài chưa đạt (WA/TLE/CE)</span>
                                        </div>
                                        <span className="font-mono font-black text-rose-700">
                                          {nonAcSubs} bài ({nonAcPercent}%)
                                        </span>
                                      </div>

                                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-[11px] text-stone-500 font-bold px-1">
                                        <span>Tổng số lượt nộp:</span>
                                        <span className="font-mono text-stone-800 font-black">{totalSubs} lượt (100%)</span>
                                      </div>
                                    </>
                                  );
                                })()}
                              </div>
                            </div>

                          </div>

                          <div className="bg-white rounded-2xl border border-stone-200/80 p-5 shadow-2xs space-y-4 flex flex-col justify-between text-left font-sans">
                            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0 shadow-2xs">
                                  <BarChart3 className="w-4 h-4 stroke-[2.5]" />
                                </span>
                                <div>
                                  <h4 className="text-[13px] sm:text-[14px] font-extrabold text-stone-900 uppercase tracking-wide">
                                    PHÂN BỐ TIẾN ĐỘ THEO ĐỘ KHÓ
                                  </h4>
                                  <p className="text-[10px] text-stone-500 font-medium">
                                    Thống kê số lượng bài tập theo mức độ khó (1.0★ - 5.0★)
                                  </p>
                                </div>
                              </div>
                              <span className="text-[11px] text-stone-400 font-bold">1.0★ - 5.0★</span>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center justify-around gap-6 py-2">
                              <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                                {(() => {
                                  const easyTotal = statsData?.difficultyStats?.easy?.total || 0;
                                  const easySolved = statsData?.difficultyStats?.easy?.solved || 0;
                                  const medTotal = statsData?.difficultyStats?.medium?.total || 0;
                                  const medSolved = statsData?.difficultyStats?.medium?.solved || 0;
                                  const hardTotal = statsData?.difficultyStats?.hard?.total || 0;
                                  const hardSolved = statsData?.difficultyStats?.hard?.solved || 0;

                                  const totalProbs = easyTotal + medTotal + hardTotal || groupProblems.length || 1;
                                  const totalSolved = easySolved + medSolved + hardSolved;

                                  const r = 62;
                                  const circumference = 2 * Math.PI * r;
                                  const easyStroke = (easyTotal / totalProbs) * circumference;
                                  const medStroke = (medTotal / totalProbs) * circumference;
                                  const hardStroke = (hardTotal / totalProbs) * circumference;

                                  return (
                                    <>
                                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 160 160">
                                        <circle
                                          cx="80"
                                          cy="80"
                                          r={r}
                                          stroke="#f1f5f9"
                                          strokeWidth="18"
                                          fill="none"
                                        />
                                        {totalProbs > 0 && (
                                          <>
                                            {easyTotal > 0 && (
                                              <circle
                                                cx="80"
                                                cy="80"
                                                r={r}
                                                stroke="#10b981"
                                                strokeWidth="18"
                                                strokeDasharray={`${easyStroke} ${circumference}`}
                                                strokeDashoffset="0"
                                                fill="none"
                                                className="transition-all duration-700"
                                              />
                                            )}
                                            {medTotal > 0 && (
                                              <circle
                                                cx="80"
                                                cy="80"
                                                r={r}
                                                stroke="#f59e0b"
                                                strokeWidth="18"
                                                strokeDasharray={`${medStroke} ${circumference}`}
                                                strokeDashoffset={-easyStroke}
                                                fill="none"
                                                className="transition-all duration-700"
                                              />
                                            )}
                                            {hardTotal > 0 && (
                                              <circle
                                                cx="80"
                                                cy="80"
                                                r={r}
                                                stroke="#f43f5e"
                                                strokeWidth="18"
                                                strokeDasharray={`${hardStroke} ${circumference}`}
                                                strokeDashoffset={-(easyStroke + medStroke)}
                                                fill="none"
                                                className="transition-all duration-700"
                                              />
                                            )}
                                          </>
                                        )}
                                      </svg>
                                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none pointer-events-none">
                                        <span className="text-2xl font-black text-stone-900 font-sans tracking-tight">
                                          {totalSolved}/{totalProbs}
                                        </span>
                                        <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mt-0.5">
                                          Đã hoàn thành
                                        </span>
                                      </div>
                                    </>
                                  );
                                })()}
                              </div>

                              <div className="flex-1 space-y-2.5 w-full">
                                {(() => {
                                  const easyTotal = statsData?.difficultyStats?.easy?.total || 0;
                                  const easySolved = statsData?.difficultyStats?.easy?.solved || 0;
                                  const medTotal = statsData?.difficultyStats?.medium?.total || 0;
                                  const medSolved = statsData?.difficultyStats?.medium?.solved || 0;
                                  const hardTotal = statsData?.difficultyStats?.hard?.total || 0;
                                  const hardSolved = statsData?.difficultyStats?.hard?.solved || 0;

                                  const easyPct = easyTotal > 0 ? Math.round((easySolved / easyTotal) * 100) : 0;
                                  const medPct = medTotal > 0 ? Math.round((medSolved / medTotal) * 100) : 0;
                                  const hardPct = hardTotal > 0 ? Math.round((hardSolved / hardTotal) * 100) : 0;

                                  return (
                                    <>
                                      <div className="p-2.5 bg-emerald-50/60 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                          <span className="w-3 h-3 rounded-md bg-emerald-500 shrink-0" />
                                          <span className="font-bold text-stone-800">Dễ (≤ 1.5 ★)</span>
                                        </div>
                                        <span className="font-mono font-black text-emerald-700">
                                          {easySolved}/{easyTotal} bài ({easyPct}%)
                                        </span>
                                      </div>

                                      <div className="p-2.5 bg-amber-50/60 border border-amber-200/80 rounded-xl flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                          <span className="w-3 h-3 rounded-md bg-amber-500 shrink-0" />
                                          <span className="font-bold text-stone-800">Trung bình (1.6 - 3.0 ★)</span>
                                        </div>
                                        <span className="font-mono font-black text-amber-700">
                                          {medSolved}/{medTotal} bài ({medPct}%)
                                        </span>
                                      </div>

                                      <div className="p-2.5 bg-rose-50/60 border border-rose-200/80 rounded-xl flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                          <span className="w-3 h-3 rounded-md bg-rose-500 shrink-0" />
                                          <span className="font-bold text-stone-800">Khó (&gt; 3.0 ★)</span>
                                        </div>
                                        <span className="font-mono font-black text-rose-700">
                                          {hardSolved}/{hardTotal} bài ({hardPct}%)
                                        </span>
                                      </div>
                                    </>
                                  );
                                })()}
                              </div>
                            </div>

                          </div>
                        </div>

                        <div className="p-5 bg-white border border-stone-200 rounded-2xl shadow-xs space-y-4">
                          <div className="flex items-center justify-between">
                            <h5 className="font-extrabold text-xs text-stone-850 uppercase tracking-wider flex items-center gap-2">
                              <History className="w-4 h-4 text-orange-500" />
                              Bài nộp gần đây trong nhóm
                            </h5>
                            <button
                              onClick={() => handleTabChange('history')}
                              className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer bg-transparent border-none"
                            >
                              Xem tất cả lịch sử →
                            </button>
                          </div>

                          {statsData?.recentActivity?.length > 0 ? (
                            <div className="divide-y divide-stone-100">
                              {statsData.recentActivity.slice(0, 5).map((act: any) => {
                                const isAC = act.verdict === 'AC' || act.verdict === 'ACCEPTED';
                                return (
                                  <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <span className={`px-2 py-0.5 rounded font-bold font-mono text-[10px] ${isAC ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                                        }`}>
                                        {act.verdict}
                                      </span>
                                      <span className="font-extrabold text-stone-800 truncate">{act.problemTitle}</span>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0 text-stone-400 font-mono text-[11px]">
                                      <span>{new Date(act.createdAt).toLocaleString('vi-VN')}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-center py-8 text-xs text-stone-400 italic font-semibold">
                              Bạn chưa có lượt nộp bài nào trong nhóm này. Hãy bấm vào "Danh sách bài tập" để bắt đầu!
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {activeTab === 'history' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-stone-200 shadow-xs">
                      <div className="flex items-center gap-2">
                        <History className="w-4 h-4 text-orange-500" />
                        <h4 className="font-extrabold text-xs text-stone-850 uppercase tracking-wider">
                          Lịch sử bài nộp cá nhân ({allSubmissionsTotal})
                        </h4>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 px-3 py-1.5 rounded-xl text-stone-600 w-full sm:w-64 shadow-inner focus-within:border-orange-500">
                          <Search className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          <input
                            type="text"
                            placeholder="Lọc theo tên bài tập..."
                            value={allSubmissionsSearch}
                            onChange={e => {
                              setAllSubmissionsSearch(e.target.value);
                              if (selectedGroup) {
                                fetchGroupSubmissions(selectedGroup.id, 1, e.target.value, allSubmissionsVerdict);
                              }
                            }}
                            className="bg-transparent border-none outline-none text-xs text-stone-850 placeholder-stone-400 w-full font-semibold"
                          />
                        </div>

                        <select
                          value={allSubmissionsVerdict}
                          onChange={e => {
                            setAllSubmissionsVerdict(e.target.value);
                            if (selectedGroup) {
                              fetchGroupSubmissions(selectedGroup.id, 1, allSubmissionsSearch, e.target.value);
                            }
                          }}
                          className="px-2.5 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 outline-none focus:border-orange-500 cursor-pointer shadow-xs"
                        >
                          <option value="all">Tất cả kết quả</option>
                          <option value="AC">Accepted (AC)</option>
                          <option value="WA">Wrong Answer (WA)</option>
                          <option value="TLE">Time Limit Exceeded (TLE)</option>
                          <option value="CE">Compile Error (CE)</option>
                        </select>
                      </div>
                    </div>

                    {allSubmissionsLoading ? (
                      <div className="py-24 flex flex-col items-center justify-center space-y-3">
                        <Loader2 className="w-9 h-9 animate-spin text-orange-500" />
                        <span className="text-xs text-stone-400 font-bold">Đang tải lịch sử bài nộp...</span>
                      </div>
                    ) : (
                      <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-stone-200 bg-stone-50/80 text-stone-600 font-extrabold text-[11px] uppercase tracking-wider select-none">
                              <th className="px-4 py-3.5 font-sans">Thời gian</th>
                              <th className="px-4 py-3.5 font-sans">Bài tập</th>
                              <th className="px-3.5 py-3.5 text-center font-sans">Ngôn ngữ</th>
                              <th className="px-3.5 py-3.5 text-center font-sans">Kết quả</th>
                              <th className="px-3.5 py-3.5 text-center font-sans">Thời gian làm bài</th>
                              <th className="px-3.5 py-3.5 text-center font-sans">Thời gian chạy</th>
                              <th className="px-4 py-3.5 text-right pr-6 font-sans">Thao tác</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                            {allSubmissions.map((sub) => {
                              const isAC = sub.result?.verdict === 'AC' || sub.result?.verdict === 'ACCEPTED';
                              const verdict = sub.result?.verdict || sub.status || 'PENDING';

                              return (
                                <tr key={sub.id} className="hover:bg-orange-50/15 transition-colors">
                                  <td className="px-4 py-3.5 text-stone-500 font-mono text-[11px] whitespace-nowrap">
                                    {new Date(sub.createdAt).toLocaleString('vi-VN')}
                                  </td>

                                  <td className="px-4 py-3.5">
                                    <div className="font-extrabold text-stone-900 text-[13px]">{sub.problemTitle}</div>
                                    {sub.subtopic && (
                                      <span className="text-[10.5px] text-stone-400 font-semibold">{sub.subtopic}</span>
                                    )}
                                  </td>

                                  <td className="px-3.5 py-3.5 text-center font-mono font-bold text-stone-600 uppercase">
                                    {sub.language}
                                  </td>

                                  <td className="px-3.5 py-3.5 text-center whitespace-nowrap">
                                    <span className={`px-2.5 py-1 rounded font-mono font-bold text-[11px] inline-flex items-center gap-1 ${isAC
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-red-50 text-red-700 border border-red-200'
                                      }`}>
                                      {isAC ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                                      {verdict}
                                    </span>
                                  </td>

                                  <td className="px-3.5 py-3.5 text-center font-mono font-bold text-stone-700">
                                    {formatSolvingDuration(sub.durationSeconds ?? sub.result?.timeSpent)}
                                  </td>

                                  <td className="px-3.5 py-3.5 text-center font-mono text-stone-500">
                                    {sub.result?.runtimeMs ?? 0} ms
                                  </td>

                                  <td className="px-4 py-3.5 text-right pr-6 whitespace-nowrap">
                                    <div className="flex items-center justify-end">
                                      <button
                                        onClick={() => setViewingCodeSub(sub)}
                                        className="px-3 py-1 bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1 cursor-pointer"
                                        title="Xem mã nguồn đã nộp"
                                      >
                                        <FileCode className="w-3.5 h-3.5" />
                                        <span>Xem code</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}

                            {allSubmissions.length === 0 && (
                              <tr>
                                <td colSpan={7} className="text-center py-20 text-stone-400 italic font-semibold">
                                  Không tìm thấy bài nộp nào trong nhóm này.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>

                        {allSubmissionsTotalPages > 1 && (
                          <div className="px-6 py-3.5 border-t border-stone-200 bg-stone-50/40 flex items-center justify-between select-none text-xs">
                            <span className="text-stone-500 font-semibold">
                              Trang {allSubmissionsPage} / {allSubmissionsTotalPages}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  const p = Math.max(1, allSubmissionsPage - 1);
                                  setAllSubmissionsPage(p);
                                  if (selectedGroup) fetchGroupSubmissions(selectedGroup.id, p, allSubmissionsSearch, allSubmissionsVerdict);
                                }}
                                disabled={allSubmissionsPage === 1}
                                className="px-3 py-1 bg-white border border-stone-200 rounded-lg font-bold disabled:opacity-40 cursor-pointer"
                              >
                                Trước
                              </button>
                              <button
                                onClick={() => {
                                  const p = Math.min(allSubmissionsTotalPages, allSubmissionsPage + 1);
                                  setAllSubmissionsPage(p);
                                  if (selectedGroup) fetchGroupSubmissions(selectedGroup.id, p, allSubmissionsSearch, allSubmissionsVerdict);
                                }}
                                disabled={allSubmissionsPage === allSubmissionsTotalPages}
                                className="px-3 py-1 bg-white border border-stone-200 rounded-lg font-bold disabled:opacity-40 cursor-pointer"
                              >
                                Sau
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'skills' && (
                  <div className="space-y-4 sm:space-y-5 animate-fadeIn font-sans text-left pb-2 w-full">
                    {skillsLoading ? (
                      <div className="w-full py-16 flex flex-col items-center justify-center space-y-2.5 bg-white rounded-2xl border border-stone-200/80 shadow-2xs font-sans">
                        <div className="w-9 h-9 border-3 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
                        <p className="text-xs text-stone-600 font-extrabold animate-pulse">
                          Đang tính toán điểm thành thạo & mức độ rủi ro theo nhóm...
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-3.5">
                          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5">
                            <span className="text-[10.5px] font-bold text-stone-400 uppercase tracking-wide block">
                              ĐỘ THÀNH THẠO TRUNG BÌNH
                            </span>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-2xl sm:text-2.5xl font-black text-blue-600 font-sans">
                                {skillsData?.summary?.averageMastery ?? 0}%
                              </span>
                              <div className="relative w-8 h-8 shrink-0">
                                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                                  <path
                                    className="text-stone-100 stroke-current"
                                    strokeWidth="3.5"
                                    fill="none"
                                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                  />
                                  <path
                                    className="text-blue-500 stroke-current transition-all duration-700"
                                    strokeDasharray={`${skillsData?.summary?.averageMastery ?? 0}, 100`}
                                    strokeWidth="3.5"
                                    strokeLinecap="round"
                                    fill="none"
                                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                  />
                                </svg>
                              </div>
                            </div>
                            <p className="text-xs text-stone-500 font-semibold truncate">
                              {evaluatedGroupSkills.length} kỹ năng có dữ liệu luyện tập
                            </p>
                          </div>

                          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5">
                            <span className="text-[10.5px] font-bold text-stone-400 uppercase tracking-wide block">
                              TỶ LỆ AC TỔNG
                            </span>
                            <div className="flex items-baseline gap-1">
                              <span className="text-2xl sm:text-2.5xl font-black text-emerald-600 font-sans">
                                {overallGroupAccuracy}%
                              </span>
                            </div>
                            <p className="text-xs text-emerald-600 font-semibold truncate flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>{correctGroupAttemptsSum}/{totalGroupAttemptsSum} bài nộp đạt</span>
                            </p>
                          </div>

                          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5">
                            <span className="text-[10.5px] font-bold text-orange-700 uppercase tracking-wide flex items-center justify-between">
                              <span>RỦI RO TRUNG BÌNH</span>
                              <ShieldAlert className="w-3.5 h-3.5 text-orange-600" />
                            </span>
                            <div>
                              <span className="text-2xl sm:text-2.5xl font-black text-orange-600 font-sans">
                                {skillsData?.summary?.averageRisk ?? 0}%
                              </span>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold inline-block w-fit border ${(skillsData?.summary?.averageRisk ?? 0) >= 30
                              ? 'bg-orange-50 text-orange-800 border-orange-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}>
                              {(skillsData?.summary?.averageRisk ?? 0) >= 30 ? '⚠️ Cần Can Thiệp' : '✅ An Toàn'}
                            </span>
                          </div>

                          <div
                            onClick={() => strongestGroupSkill && handleOpenSkillDetail(strongestGroupSkill)}
                            className="p-3.5 sm:p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5 cursor-pointer group"
                          >
                            <span className="text-[10.5px] font-bold text-blue-700 uppercase tracking-wide flex items-center justify-between">
                              <span>MẠNH NHẤT</span>
                              <Award className="w-3.5 h-3.5 text-blue-600" />
                            </span>
                            <div>
                              <h4 className="text-xs font-bold text-stone-900 truncate group-hover:text-blue-600 transition-colors" title={strongestGroupSkill?.loTitle}>
                                {strongestGroupSkill ? strongestGroupSkill.loTitle : 'Chưa có dữ liệu'}
                              </h4>
                              <span className="text-lg sm:text-xl font-black text-blue-600 font-sans">
                                {strongestGroupSkill ? `${strongestGroupSkill.mastery}%` : '0%'}
                              </span>
                            </div>
                            <span className="text-xs text-blue-700 font-bold flex items-center gap-1 group-hover:underline">
                              <span>Xem phân tích</span>
                              <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                            </span>
                          </div>

                          <div
                            onClick={() => weakestGroupSkill && handleOpenSkillDetail(weakestGroupSkill)}
                            className="p-3.5 sm:p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5 cursor-pointer group"
                          >
                            <span className="text-[10.5px] font-bold text-orange-700 uppercase tracking-wide flex items-center justify-between">
                              <span>CẦN CỦNG CỐ</span>
                              <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />
                            </span>
                            <div>
                              <h4 className="text-xs font-bold text-stone-900 truncate group-hover:text-orange-600 transition-colors" title={weakestGroupSkill?.loTitle}>
                                {weakestGroupSkill ? weakestGroupSkill.loTitle : 'Chưa có dữ liệu'}
                              </h4>
                              <div className="flex items-center gap-1.5">
                                <span className="text-lg sm:text-xl font-black text-orange-600 font-sans">
                                  {weakestGroupSkill ? `${weakestGroupSkill.mastery}%` : '0%'}
                                </span>
                                {weakestGroupSkill && (
                                  <span className="text-[10px] font-bold text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200">
                                    Rủi ro: {weakestGroupSkill.riskPercent}%
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="text-xs text-orange-700 font-bold flex items-center gap-1 group-hover:underline">
                              <span>Xem thêm</span>
                              <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">

                          <div className="lg:col-span-1 bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-4.5 pb-2 sm:pb-2 shadow-2xs space-y-1.5 flex flex-col justify-between text-left relative font-sans">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-2.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                                  <BrainCircuit className="w-4 h-4 stroke-[2.5]" />
                                </span>
                                <div>
                                  <h3 className="text-[12px] sm:text-[14px] font-extrabold text-stone-900 tracking-wide uppercase font-sans">
                                    BIỂU ĐỒ NĂNG LỰC TỪNG SKILL
                                  </h3>
                                  <p className="text-[10px] text-stone-500 font-medium">
                                    Phân tích song song mức độ thành thạo và mức độ rủi ro theo từng skill
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 bg-white px-2.5 py-1.5 rounded-xl border border-stone-200/80 text-[10px] font-bold shrink-0 shadow-2xs">
                                <span className="flex items-center gap-1 text-blue-700">
                                  <span className="w-2 h-2 rounded-sm bg-blue-600 border border-blue-700 inline-block" />
                                  Mức độ thành thạo
                                </span>
                                <span className="flex items-center gap-1 text-orange-700">
                                  <span className="w-2 h-2 rounded-sm bg-orange-500 border border-orange-600 inline-block" />
                                  Mức độ rủi ro
                                </span>
                              </div>
                            </div>

                            <div className="w-full flex-1 flex items-center justify-center pt-1 pb-0 my-0">
                              {(() => {
                                if (radarSkills.length === 0) {
                                  return (
                                    <div className="py-12 text-center text-stone-400 text-xs font-bold space-y-2 font-sans">
                                      <Info className="w-6 h-6 mx-auto text-stone-300" />
                                      <p>Chưa có dữ liệu bài nộp để dựng biểu đồ Radar.</p>
                                    </div>
                                  );
                                }

                                const numSkills = radarSkills.length;
                                const cx = 250;
                                const cy = 195;
                                const maxRadius = 142;

                                const getCoordinates = (index: number, valuePct: number) => {
                                  const angle = -Math.PI / 2 + (2 * Math.PI * index) / numSkills;
                                  const r = (Math.max(5, Math.min(100, valuePct)) / 100) * maxRadius;
                                  return {
                                    x: cx + r * Math.cos(angle),
                                    y: cy + r * Math.sin(angle),
                                    angle,
                                  };
                                };

                                const levels = [20, 40, 60, 80, 100];

                                const polygonPointsMastery = radarSkills
                                  .map((s, i) => {
                                    const { x, y } = getCoordinates(i, s.mastery);
                                    return `${x},${y}`;
                                  })
                                  .join(' ');

                                const polygonPointsRisk = radarSkills
                                  .map((s, i) => {
                                    const { x, y } = getCoordinates(i, s.riskPercent);
                                    return `${x},${y}`;
                                  })
                                  .join(' ');

                                return (
                                  <div className="w-full max-w-[500px] mx-auto relative pt-1">
                                    <svg
                                      viewBox="0 0 500 385"
                                      className="w-full h-auto drop-shadow-2xs overflow-visible select-none"
                                    >
                                      <defs>
                                        <radialGradient id="groupRadarMasteryGrad" cx="50%" cy="50%" r="50%">
                                          <stop offset="0%" stopColor="#2563EB" stopOpacity="0.25" />
                                          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.10" />
                                        </radialGradient>
                                        <radialGradient id="groupRadarRiskGrad" cx="50%" cy="50%" r="50%">
                                          <stop offset="0%" stopColor="#F97316" stopOpacity="0.25" />
                                          <stop offset="100%" stopColor="#FB923C" stopOpacity="0.10" />
                                        </radialGradient>
                                      </defs>

                                      {levels.map((level) => {
                                        const r = (level / 100) * maxRadius;
                                        const levelPoints = radarSkills
                                          .map((_, i) => {
                                            const { x, y } = getCoordinates(i, level);
                                            return `${x},${y}`;
                                          })
                                          .join(' ');

                                        return (
                                          <g key={level}>
                                            {numSkills >= 3 ? (
                                              <polygon
                                                points={levelPoints}
                                                fill="none"
                                                stroke="#E5E7EB"
                                                strokeDasharray={level === 100 ? '0' : '3 3'}
                                                strokeWidth={level === 100 ? '1.2' : '0.9'}
                                              />
                                            ) : (
                                              <circle
                                                cx={cx}
                                                cy={cy}
                                                r={r}
                                                fill="none"
                                                stroke="#E5E7EB"
                                                strokeDasharray={level === 100 ? '0' : '3 3'}
                                                strokeWidth={level === 100 ? '1.2' : '0.9'}
                                              />
                                            )}
                                            <text
                                              x={cx + 4}
                                              y={cy - r + 3}
                                              className="text-[8.5px] fill-stone-300 font-sans font-bold pointer-events-none"
                                            >
                                              {level}%
                                            </text>
                                          </g>
                                        );
                                      })}

                                      {radarSkills.map((s, i) => {
                                        const { x: outerX, y: outerY, angle } = getCoordinates(i, 100);
                                        const labelRadius = maxRadius + 26;
                                        const labelX = cx + labelRadius * Math.cos(angle);
                                        const labelY = cy + labelRadius * Math.sin(angle);

                                        return (
                                          <g key={i}>
                                            <line
                                              x1={cx}
                                              y1={cy}
                                              x2={outerX}
                                              y2={outerY}
                                              stroke="#E5E7EB"
                                              strokeWidth="1.2"
                                            />
                                            <foreignObject
                                              x={labelX - 70}
                                              y={labelY - 13}
                                              width="140"
                                              height="26"
                                              className="overflow-visible"
                                            >
                                              <div
                                                onClick={() => handleOpenSkillDetail(s)}
                                                onMouseEnter={() => setHoveredRadarSkill({ skill: s, x: labelX, y: labelY })}
                                                onMouseLeave={() => setHoveredRadarSkill(null)}
                                                className="px-2 py-0.5 rounded-lg text-[11px] font-bold text-center transition-all cursor-pointer text-stone-800 hover:text-blue-600 hover:scale-105 active:scale-95 truncate font-sans bg-white/95 border border-stone-200 shadow-2xs"
                                                title={`Kỹ năng: ${s.loTitle} | Thành thạo: ${s.mastery}% | Rủi ro: ${s.riskPercent}% (Click để xem chi tiết)`}
                                              >
                                                <span className="truncate">{s.loTitle}</span>
                                              </div>
                                            </foreignObject>
                                          </g>
                                        );
                                      })}

                                      {numSkills >= 3 ? (
                                        <polygon
                                          points={polygonPointsMastery}
                                          fill="url(#groupRadarMasteryGrad)"
                                          stroke="#2563EB"
                                          strokeWidth="1.8"
                                          strokeLinejoin="round"
                                          className="transition-all duration-700"
                                        />
                                      ) : numSkills === 2 ? (
                                        (() => {
                                          const p0 = getCoordinates(0, radarSkills[0].mastery);
                                          const p1 = getCoordinates(1, radarSkills[1].mastery);
                                          return (
                                            <polygon
                                              points={`${cx - 24},${cy} ${p0.x},${p0.y} ${cx + 24},${cy} ${p1.x},${p1.y}`}
                                              fill="url(#groupRadarMasteryGrad)"
                                              stroke="#2563EB"
                                              strokeWidth="2"
                                              strokeLinejoin="round"
                                              className="transition-all duration-700"
                                            />
                                          );
                                        })()
                                      ) : (
                                        (() => {
                                          const p0 = getCoordinates(0, radarSkills[0].mastery);
                                          return (
                                            <line
                                              x1={cx}
                                              y1={cy}
                                              x2={p0.x}
                                              y2={p0.y}
                                              stroke="#2563EB"
                                              strokeWidth="2.5"
                                              strokeLinecap="round"
                                            />
                                          );
                                        })()
                                      )}

                                      {numSkills >= 3 ? (
                                        <polygon
                                          points={polygonPointsRisk}
                                          fill="url(#groupRadarRiskGrad)"
                                          stroke="#F97316"
                                          strokeWidth="1.8"
                                          strokeLinejoin="round"
                                          className="transition-all duration-700"
                                        />
                                      ) : numSkills === 2 ? (
                                        (() => {
                                          const r0 = getCoordinates(0, radarSkills[0].riskPercent);
                                          const r1 = getCoordinates(1, radarSkills[1].riskPercent);
                                          return (
                                            <polygon
                                              points={`${cx - 16},${cy} ${r0.x},${r0.y} ${cx + 16},${cy} ${r1.x},${r1.y}`}
                                              fill="url(#groupRadarRiskGrad)"
                                              stroke="#F97316"
                                              strokeWidth="2"
                                              strokeLinejoin="round"
                                              className="transition-all duration-700"
                                            />
                                          );
                                        })()
                                      ) : (
                                        (() => {
                                          const r0 = getCoordinates(0, radarSkills[0].riskPercent);
                                          return (
                                            <line
                                              x1={cx}
                                              y1={cy}
                                              x2={r0.x}
                                              y2={r0.y}
                                              stroke="#F97316"
                                              strokeWidth="2.5"
                                              strokeLinecap="round"
                                            />
                                          );
                                        })()
                                      )}

                                      {radarSkills.map((s, i) => {
                                        const coords = getCoordinates(i, s.mastery);
                                        return (
                                          <g
                                            key={`mastery_${i}`}
                                            onClick={() => handleOpenSkillDetail(s)}
                                            onMouseEnter={() => setHoveredRadarSkill({ skill: s, x: coords.x, y: coords.y })}
                                            onMouseLeave={() => setHoveredRadarSkill(null)}
                                            className="group cursor-pointer"
                                          >
                                            <circle
                                              cx={coords.x}
                                              cy={coords.y}
                                              r="4.5"
                                              fill="#FFFFFF"
                                              stroke="#2563EB"
                                              strokeWidth="2"
                                              className="transition-all group-hover:r-6 group-hover:fill-blue-600 group-hover:stroke-white shadow-xs"
                                            />
                                          </g>
                                        );
                                      })}

                                      {radarSkills.map((s, i) => {
                                        const coords = getCoordinates(i, s.riskPercent);
                                        return (
                                          <g
                                            key={`risk_${i}`}
                                            onClick={() => handleOpenSkillDetail(s)}
                                            onMouseEnter={() => setHoveredRadarSkill({ skill: s, x: coords.x, y: coords.y })}
                                            onMouseLeave={() => setHoveredRadarSkill(null)}
                                            className="group cursor-pointer"
                                          >
                                            <circle
                                              cx={coords.x}
                                              cy={coords.y}
                                              r="4.5"
                                              fill="#FFFFFF"
                                              stroke="#F97316"
                                              strokeWidth="2"
                                              className="transition-all group-hover:r-6 group-hover:fill-orange-600 group-hover:stroke-white shadow-xs"
                                            />
                                          </g>
                                        );
                                      })}

                                      {hoveredRadarSkill && (
                                        <g className="pointer-events-none transition-all duration-200 z-50">
                                          <foreignObject
                                            x={Math.max(10, Math.min(310, hoveredRadarSkill.x - 90))}
                                            y={Math.max(5, hoveredRadarSkill.y - 108)}
                                            width="180"
                                            height="90"
                                            className="overflow-visible"
                                          >
                                            <div className="p-2.5 bg-stone-900/95 text-white rounded-xl shadow-2xl border border-stone-700/80 backdrop-blur-md space-y-1 text-xs font-sans">
                                              <div className="font-black text-white text-[11.5px] border-b border-stone-700/80 pb-1 truncate">
                                                Kỹ năng: {hoveredRadarSkill.skill.loTitle}
                                              </div>
                                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                                <span className="text-blue-400 font-bold flex items-center gap-1">
                                                  <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                                                  Mức độ thành thạo:
                                                </span>
                                                <span className="font-extrabold text-blue-300">{hoveredRadarSkill.skill.mastery}%</span>
                                              </div>
                                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                                <span className="text-orange-400 font-bold flex items-center gap-1">
                                                  <span className="w-2 h-2 rounded-full bg-orange-500 inline-block" />
                                                  Mức độ rủi ro:
                                                </span>
                                                <span className="font-extrabold text-orange-300">{hoveredRadarSkill.skill.riskPercent}%</span>
                                              </div>
                                            </div>
                                          </foreignObject>
                                        </g>
                                      )}
                                    </svg>
                                  </div>
                                );
                              })()}
                            </div>

                          </div>

                          <div className="lg:col-span-1 bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-4.5 pb-2 sm:pb-2 shadow-2xs space-y-2 flex flex-col justify-between text-left font-sans">
                            <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                                  <TrendingUp className="w-4 h-4 stroke-[2.5]" />
                                </span>
                                <h3 className="text-[12px] sm:text-[14px] font-extrabold text-stone-900 tracking-wide uppercase font-sans">
                                  SO SÁNH CÁC CHỈ SỐ NĂNG LỰC
                                </h3>
                              </div>

                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-800 border border-blue-200 font-sans">
                                {displayComparisonSkills.length} Kỹ năng có dữ liệu
                              </span>
                            </div>

                            <div className="flex-1 space-y-2 overflow-y-auto max-h-[500px] pr-1">
                              {displayComparisonSkills.length === 0 ? (
                                <div className="py-12 text-center text-stone-400 text-xs font-bold space-y-2 font-sans">
                                  <Info className="w-6 h-6 mx-auto text-stone-300" />
                                  <p>Chưa có kỹ năng nào có dữ liệu bài nộp trong nhóm.</p>
                                </div>
                              ) : (
                                displayComparisonSkills.map((skill) => (
                                  <div
                                    key={skill.subtopic}
                                    onClick={() => handleOpenSkillDetail(skill)}
                                    className="p-2.5 sm:p-3 bg-white hover:bg-blue-50/20 border border-stone-200/80 hover:border-blue-300 rounded-xl transition-all cursor-pointer group space-y-2 text-xs shadow-2xs"
                                  >
                                    <div className="flex justify-between items-center font-bold text-stone-900">
                                      <span className="truncate max-w-[170px] text-xs font-black text-stone-900 group-hover:text-blue-600 transition-colors" title={skill.loTitle}>
                                        {skill.loTitle}
                                      </span>
                                      <div className="flex items-center gap-1.5 text-[10px]">
                                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 font-bold border border-blue-100">
                                          DKT: {skill.mastery}%
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold border border-emerald-100">
                                          AC: {skill.accuracy}%
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 font-bold border border-orange-100">
                                          Rủi ro: {skill.riskPercent}%
                                        </span>
                                      </div>
                                    </div>

                                    <div className="space-y-0.5">
                                      <div className="flex justify-between text-[11px] text-stone-600 font-semibold">
                                        <span>1. Điểm thành thạo</span>
                                        <span className="font-bold text-blue-600">{skill.mastery}%</span>
                                      </div>
                                      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                        <div
                                          className="bg-gradient-to-r from-blue-600 to-indigo-500 h-full rounded-full transition-all duration-700"
                                          style={{ width: `${Math.min(100, Math.max(5, skill.mastery))}%` }}
                                        />
                                      </div>
                                    </div>

                                    <div className="space-y-0.5">
                                      <div className="flex justify-between text-[11px] text-stone-600 font-semibold">
                                        <span>2. Tỷ lệ AC</span>
                                        <span className="font-bold text-emerald-600">{skill.accuracy}%</span>
                                      </div>
                                      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                        <div
                                          className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full transition-all duration-700"
                                          style={{ width: `${Math.min(100, Math.max(5, skill.accuracy))}%` }}
                                        />
                                      </div>
                                    </div>

                                    <div className="space-y-0.5">
                                      <div className="flex justify-between text-[11px] text-stone-600 font-semibold">
                                        <span>3. Mức độ rủi ro</span>
                                        <span className="font-bold text-orange-600">{skill.riskPercent}%</span>
                                      </div>
                                      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                        <div
                                          className="bg-gradient-to-r from-orange-500 to-amber-500 h-full rounded-full transition-all duration-700"
                                          style={{ width: `${Math.min(100, Math.max(5, skill.riskPercent))}%` }}
                                        />
                                      </div>
                                    </div>

                                    <div className="pt-1 flex items-center justify-between text-[10.5px] text-stone-500 font-medium border-t border-stone-200/60">
                                      <span>
                                        {skill.totalAttempts} lượt nộp ({skill.correctAttempts} bài đạt)
                                        {skill.consecutiveFailures ? (
                                          <span className="text-orange-600 ml-1 font-bold">
                                            • ⚠️ {skill.consecutiveFailures} lần làm sai liên tiếp
                                          </span>
                                        ) : null}
                                      </span>
                                      <span className="text-blue-600 font-bold flex items-center gap-1 group-hover:underline shrink-0">
                                        <span>Xem th</span>
                                        <ArrowRight className="w-3 h-3" />
                                      </span>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>

                          </div>

                        </div>
                      </>
                    )}
                  </div>
                )}

                {activeTab === 'notifications' && (
                  <div className="space-y-4 animate-fadeIn">
                    <GroupNotificationsTab
                      groupId={selectedGroup.id}
                      onOpenNotebook={(noteId, problemId) => {
                        setSelectedProblemForTheory(problemId ? { id: problemId } : null);
                        setIsTheoryDrawerOpen(true);
                      }}
                      onOpenSkills={() => {
                        handleTabChange('skills');
                      }}
                    />
                  </div>
                )}

                {activeTab === 'agent' && (
                  <div className="space-y-4 animate-fadeIn">
                    <StudentAgentTab
                      groupId={selectedGroup.id}
                      groupTitle={selectedGroup.name}
                    />
                  </div>
                )}

              </div>
            </div>
          </div>
        ) : (

          <div className="flex flex-col lg:flex-row gap-6 items-start flex-grow min-h-0">
            <div className="w-full lg:w-80 flex flex-col gap-6 shrink-0">
              <div className="light-glass-card rounded-2xl p-6 border border-stone-250 shadow-md bg-white text-left flex flex-col justify-between relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-orange-500/5 rounded-full blur-xl pointer-events-none" />
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-stone-850 uppercase tracking-wider">
                      Gia nhập nhóm học tập
                    </h3>
                    <p className="text-[11px] text-stone-500 font-semibold leading-relaxed mt-1">
                      Nhập mã mời 6 chữ số được cấp bởi giáo viên của bạn để tham gia vào nhóm luyện tập riêng.
                    </p>
                  </div>
                </div>

                {joinError && (
                  <div className="mt-3.5 p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-[11px] font-bold text-center">
                    {joinError}
                  </div>
                )}

                {joinSuccess && (
                  <div className="mt-3.5 p-2.5 bg-emerald-50 border border-emerald-250 rounded-xl text-emerald-700 text-[11px] font-bold text-center">
                    {joinSuccess}
                  </div>
                )}

                <form onSubmit={handleJoinGroup} className="mt-4 space-y-3">
                  <input
                    type="text"
                    required
                    placeholder="MÃ NHÓM: 123456"
                    value={joinCode}
                    onChange={e => setJoinCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                    className="w-full text-center py-2.5 border border-stone-300 focus:border-orange-500 focus:ring-1 focus:ring-orange-500 rounded-xl outline-none text-stone-900 font-mono text-xl tracking-[0.2em] transition-all uppercase placeholder-stone-400 placeholder:text-[10px] placeholder:tracking-normal placeholder:font-sans placeholder:font-semibold shadow-inner"
                  />

                  <button
                    type="submit"
                    disabled={joinLoading || joinCode.length !== 6}
                    className="w-full py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 shadow-md active:scale-95 disabled:opacity-40 transition-all uppercase tracking-wider"
                  >
                    {joinLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>VÀO TỔ CHỨC / NHÓM</span>}
                  </button>
                </form>
              </div>
            </div>

            <div className="flex-1 w-full flex flex-col space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white border border-stone-200 px-4 py-3 rounded-2xl shadow-sm">
                <h3 className="font-extrabold text-xs text-stone-500 uppercase tracking-wider flex items-center gap-2">
                  Danh sách nhóm học tập ({filteredGroups.length})
                </h3>

                <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 px-3 py-1.5 rounded-xl text-stone-600 w-full sm:w-64 shadow-inner focus-within:border-orange-500 focus-within:ring-1 focus-within:ring-orange-500 transition-all">
                  <Search className="w-4 h-4 text-stone-400 shrink-0" />
                  <input
                    type="text"
                    placeholder="Tìm tên nhóm, giáo viên..."
                    value={groupSearch}
                    onChange={e => setGroupSearch(e.target.value)}
                    className="bg-transparent border-none outline-none text-xs text-stone-850 placeholder-stone-400 w-full font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-3.5">
                {loading ? (
                  <div className="py-20 flex flex-col items-center justify-center space-y-3">
                    <Loader2 className="w-9 h-9 animate-spin text-orange-500" />
                    <span className="text-xs text-stone-400 font-bold">Đang tải danh sách tổ chức...</span>
                  </div>
                ) : (
                  <>
                    <div className="hidden sm:flex items-center justify-between pb-1 text-[11px] font-black text-stone-400 uppercase tracking-wider px-5">
                      <span className="w-1/2 text-left">Tổ chức / Nhóm học tập</span>
                      <span className="w-1/4 text-center">Bài tập luyện</span>
                      <span className="w-1/4 text-right">Ngày tham gia</span>
                    </div>

                    {filteredGroups.map((group) => (
                      <div
                        key={group.id}
                        onClick={() => handleSelectGroup(group)}
                        className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-white/80 border border-stone-200/80 hover:border-orange-500 hover:shadow-md hover:shadow-orange-500/5 hover:-translate-x-0.5 rounded-2xl cursor-pointer transition-all active:scale-[0.99] group gap-3 px-5 text-left"
                      >
                        <div className="flex items-center gap-3.5 w-full sm:w-1/2 min-w-0">
                          {(() => {
                            const avatarStyle = getAvatarStyles(group.name);
                            return (
                              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center font-black text-xs shrink-0 shadow-sm transition-transform group-hover:scale-105 ${avatarStyle.bg} ${avatarStyle.border} ${avatarStyle.text}`}>
                                {getInitials(group.name)}
                              </div>
                            );
                          })()}
                          <div className="min-w-0 text-left">
                            <h4 className="font-extrabold text-stone-900 text-sm truncate group-hover:text-orange-600 transition-colors">
                              {group.name}
                            </h4>
                          </div>
                        </div>

                        <div className="w-full sm:w-1/4 flex sm:justify-center shrink-0">
                          <span className="px-3 py-1 bg-orange-50 border border-orange-100 text-orange-600 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm">
                            <BookOpen className="w-3.5 h-3.5 text-orange-500" />
                            {group._count.problems} bài tập
                          </span>
                        </div>

                        <div className="w-full sm:w-1/4 flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <span className="text-xs font-mono font-bold text-stone-400 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {new Date(group.createdAt).toLocaleDateString('vi-VN')}
                          </span>
                          <div className="w-7 h-7 rounded-lg bg-stone-50 border border-stone-200 text-stone-400 flex items-center justify-center transition-all group-hover:bg-orange-500 group-hover:text-white group-hover:border-orange-500 shadow-sm">
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </div>
                      </div>
                    ))}

                    {filteredGroups.length === 0 && (
                      <div className="bg-white/70 border border-stone-200 border-dashed py-16 rounded-2xl flex flex-col items-center justify-center text-center p-6 text-stone-400 font-semibold italic">
                        <Users className="w-8 h-8 mb-2 opacity-50 text-orange-500" />
                        {groups.length === 0
                          ? 'Bạn chưa gia nhập tổ chức/nhóm nào. Hãy nhập mã mời bên trái để bắt đầu!'
                          : 'Không tìm thấy nhóm học tập nào phù hợp với từ khóa.'}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

      </main>

      {selectedGroup && (
        <TheoryNotebookDrawer
          isOpen={isTheoryDrawerOpen}
          onClose={() => setIsTheoryDrawerOpen(false)}
          groupId={selectedGroup.id}
          problemId={selectedProblemForTheory?.id}
          problemTitle={selectedProblemForTheory?.title}
        />
      )}

      {viewingCodeSub && (
        <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-3xl bg-white border border-stone-200 rounded-2xl shadow-2xl flex flex-col max-h-[80vh] overflow-hidden animate-in zoom-in-95 duration-200 text-left">
            <div className="p-4 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileCode className="w-5 h-5 text-orange-500" />
                <div>
                  <h4 className="font-extrabold text-sm text-stone-900">{viewingCodeSub.problemTitle}</h4>
                  <p className="text-[11px] text-stone-400 font-mono">
                    Ngôn ngữ: <span className="uppercase text-orange-600 font-bold">{viewingCodeSub.language}</span> • Nộp lúc: {new Date(viewingCodeSub.createdAt).toLocaleString('vi-VN')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(viewingCodeSub.code || '');
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-none"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Đã sao chép!' : 'Sao chép code'}</span>
                </button>
                <button
                  onClick={() => setViewingCodeSub(null)}
                  className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg cursor-pointer border-none bg-transparent"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#f3f4f6] border-y border-stone-200/80 overflow-y-auto flex-1 font-mono text-xs leading-relaxed select-text">
              <div className="flex font-mono">
                <div className="select-none pr-3.5 text-right text-stone-400 border-r border-stone-300 shrink-0 font-mono text-[11px] leading-relaxed">
                  {(viewingCodeSub.code || '').split('\n').map((_: any, idx: number) => (
                    <div key={idx}>{idx + 1}</div>
                  ))}
                </div>

                <pre className="pl-3.5 m-0 text-stone-900 font-mono text-xs leading-relaxed whitespace-pre font-medium overflow-x-auto flex-1">
                  <code>{viewingCodeSub.code || '// Không có mã nguồn được lưu'}</code>
                </pre>
              </div>
            </div>

            <div className="p-3.5 border-t border-stone-200 bg-stone-50 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded font-bold font-mono text-[11px] ${viewingCodeSub.result?.verdict === 'AC' || viewingCodeSub.result?.verdict === 'ACCEPTED'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-800'
                  }`}>
                  {viewingCodeSub.result?.verdict || viewingCodeSub.status}
                </span>
                <span className="font-bold text-stone-600">
                  Điểm: {viewingCodeSub.result?.score ?? 0}/100 • Khớp: {viewingCodeSub.result?.passedCases ?? 0}/{viewingCodeSub.result?.totalCases ?? 0} cases
                </span>
              </div>
              <button
                onClick={() => setViewingCodeSub(null)}
                className="px-4 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl font-bold text-xs cursor-pointer border-none"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {historyModalOpen && historyProblem && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-xl bg-white border border-stone-200 rounded-2xl shadow-2xl flex flex-col max-h-[55vh] overflow-hidden animate-in zoom-in-95 duration-200 text-left">
            <div className="relative p-5 border-b border-stone-200/60 bg-stone-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-orange-500 animate-pulse" />
                <div>
                  <h3 className="font-extrabold text-sm text-stone-900 uppercase">Lịch sử làm bài</h3>
                  <p className="text-[10px] text-stone-500 font-bold uppercase tracking-wider mt-0.5">{historyProblem.title}</p>
                </div>
              </div>
              <button
                onClick={() => setHistoryModalOpen(false)}
                className="p-1.5 hover:bg-stone-200/50 rounded-lg text-stone-400 hover:text-stone-700 transition-colors border-none bg-transparent cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-stone-50/20">
              {historyLoading ? (
                <div className="py-12 flex flex-col items-center justify-center space-y-2">
                  <Loader2 className="w-7 h-7 animate-spin text-orange-500" />
                  <span className="text-xs text-stone-400 font-bold">Đang tải lịch sử bài làm...</span>
                </div>
              ) : historySubmissions.length > 0 ? (
                <div className="space-y-2">
                  {historySubmissions.map((sub) => {
                    const hasResult = sub.status === 'COMPLETED' && sub.result;
                    const isAC = sub.result?.verdict === 'ACCEPTED' || sub.result?.verdict === 'AC';

                    return (
                      <div
                        key={sub.id}
                        onClick={() => {
                          setSelectedSubmission(sub);
                          setResultModalOpen(true);
                        }}
                        className="p-3.5 bg-white hover:bg-orange-50/5 border border-stone-200 hover:border-orange-300 rounded-xl flex items-center justify-between cursor-pointer transition-all shadow-sm hover:-translate-y-0.5"
                      >
                        <div className="flex items-center gap-3.5">
                          {isAC ? (
                            <span className="px-2 py-0.5 border border-emerald-250 bg-emerald-50 text-emerald-700 rounded-lg font-bold text-[11px]">
                              AC
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 border border-red-200 bg-red-50 text-red-700 rounded-lg font-bold text-[11px]">
                              {sub.result?.verdict || 'FAILED'}
                            </span>
                          )}
                          <div className="text-left">
                            <p className="text-xs font-bold text-stone-900 leading-tight">
                              Ngôn ngữ: <span className="font-mono text-orange-600 uppercase">{sub.language}</span>
                            </p>
                            <p className="text-[10px] text-stone-400 mt-1 font-semibold">
                              Thời gian: {new Date(sub.createdAt).toLocaleString('vi-VN')}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3.5">
                          {hasResult && (
                            <div className="text-right">
                              <p className="text-xs font-black text-stone-850">
                                {sub.result.score}/100 điểm
                              </p>
                              <p className="text-[9.5px] text-stone-450 mt-0.5">
                                Khớp: {sub.result.passedCases}/{sub.result.totalCases} cases
                              </p>
                            </div>
                          )}
                          <div className="p-1 rounded bg-stone-100 group-hover:bg-orange-100 text-stone-400 group-hover:text-orange-600 transition-colors">
                            <Eye className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-stone-400 font-bold text-xs italic">
                  Bạn chưa nộp bài giải nào cho bài tập này.
                </div>
              )}
            </div>

            <div className="p-4 border-t border-stone-200/60 bg-white flex justify-end">
              <button
                onClick={() => setHistoryModalOpen(false)}
                className="px-5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl font-bold text-xs transition-all active:scale-95 cursor-pointer border-none"
              >
                ĐÓNG CỬA SỔ
              </button>
            </div>
          </div>
        </div>
      )}

      {resultModalOpen && selectedSubmission && (
        <SubmissionResultModal
          isOpen={resultModalOpen}
          onClose={() => {
            setResultModalOpen(false);
            setSelectedSubmission(null);
          }}
          submission={selectedSubmission}
          isGroupContext={true}
        />
      )}

      {isSkillDetailModalOpen && selectedGroupSkillForDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl w-full max-w-4xl lg:max-w-5xl p-4 sm:p-5 shadow-2xl border border-stone-200/90 flex flex-col max-h-[92vh] overflow-hidden text-left font-sans">

            <div className="flex items-center justify-between border-b border-stone-150 pb-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-100/70 border border-blue-200/80 flex items-center justify-center text-blue-600 shrink-0 shadow-sm">
                  <BrainCircuit className="w-5 h-5 stroke-[2.2]" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-extrabold text-stone-500 uppercase tracking-wider bg-stone-100 border border-stone-200 px-2 py-0.5 rounded-md">
                      {selectedGroupSkillForDetail.categoryLabel}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${selectedGroupSkillForDetail.riskPercent >= 50
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : selectedGroupSkillForDetail.riskPercent >= 30
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}>
                      {selectedGroupSkillForDetail.riskPercent >= 50 ? '⚠️ Nguy cơ cao' : selectedGroupSkillForDetail.riskPercent >= 30 ? '⚠️ Cần chú ý' : '✅ Đã thành thạo'}
                    </span>
                    <span className="text-[10.5px] text-stone-400 font-medium">
                      • {groupProblems.filter(p => p.subtopic === selectedGroupSkillForDetail.subtopic).length} bài tập liên kết
                    </span>
                  </div>
                  <h3 className="text-base font-black text-stone-900 mt-0.5 font-sans truncate">
                    Kỹ năng: {selectedGroupSkillForDetail.loTitle || selectedGroupSkillForDetail.subtopic}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setIsSkillDetailModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer border-none shrink-0 active:scale-95"
                title="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-3 pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 sm:p-3.5 bg-gradient-to-br from-blue-50/70 to-indigo-50/40 border border-blue-200/80 rounded-2xl flex flex-col justify-between space-y-1.5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-blue-700 uppercase tracking-wider">
                      Điểm thành thạo (M)
                    </span>
                    <span className="p-1 rounded-lg bg-blue-100 text-blue-700">
                      <Award className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-blue-700 font-sans tracking-tight">
                      {selectedGroupSkillForDetail.mastery}%
                    </div>
                    <div className="w-full bg-blue-200/60 rounded-full h-1.5 mt-1.5 overflow-hidden">
                      <div
                        className="bg-blue-600 h-full rounded-full transition-all duration-500"
                        style={{ width: `${selectedGroupSkillForDetail.mastery}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-blue-600 font-medium">
                    Đánh giá theo trọng số thời gian
                  </p>
                </div>

                <div className="p-3 sm:p-3.5 bg-gradient-to-br from-emerald-50/70 to-teal-50/40 border border-emerald-200/80 rounded-2xl flex flex-col justify-between space-y-1.5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider">
                      Tỷ lệ nộp đúng (AC)
                    </span>
                    <span className="p-1 rounded-lg bg-emerald-100 text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-emerald-700 font-sans tracking-tight">
                      {selectedGroupSkillForDetail.accuracy}%
                    </div>
                    <div className="w-full bg-emerald-200/60 rounded-full h-1.5 mt-1.5 overflow-hidden">
                      <div
                        className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                        style={{ width: `${selectedGroupSkillForDetail.accuracy}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-emerald-600 font-medium">
                    {selectedGroupSkillForDetail.correctAttempts}/{selectedGroupSkillForDetail.totalAttempts} lượt nộp đạt kết quả AC
                  </p>
                </div>

                <div className="p-3 sm:p-3.5 bg-gradient-to-br from-orange-50/70 to-amber-50/40 border border-orange-200/80 rounded-2xl flex flex-col justify-between space-y-1.5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-orange-700 uppercase tracking-wider">
                      Mức độ rủi ro (R)
                    </span>
                    <span className="p-1 rounded-lg bg-orange-100 text-orange-700">
                      <AlertTriangle className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-orange-700 font-sans tracking-tight">
                      {selectedGroupSkillForDetail.riskPercent}%
                    </div>
                    <div className="w-full bg-orange-200/60 rounded-full h-1.5 mt-1.5 overflow-hidden">
                      <div
                        className="bg-orange-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${selectedGroupSkillForDetail.riskPercent}%` }}
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-orange-600 font-medium truncate">
                    {selectedGroupSkillForDetail.consecutiveFailures > 0
                      ? `⚠️ ${selectedGroupSkillForDetail.consecutiveFailures} bài sai liên tiếp`
                      : 'Chuỗi nộp bài an toàn, không có chuỗi sai'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 sm:p-4 bg-stone-50/80 border border-stone-200 rounded-2xl space-y-2.5 font-sans shadow-xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b border-stone-200/70 pb-2.5">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-orange-600 shrink-0" />
                    <div>
                      <h4 className="text-xs font-black text-stone-900 uppercase tracking-wider">
                        Tiến trình kỹ năng qua các lần nộp
                      </h4>
                      <p className="text-[10.5px] text-stone-400 font-medium">
                        Biến thiên điểm năng lực ({progressionCoords.length}/{skillProgressionData.length} lần nộp)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center bg-stone-100/90 p-0.5 rounded-xl border border-stone-200 text-xs font-semibold">
                      <span className="px-2 text-stone-500 text-[10.5px] uppercase font-bold select-none">
                        Phạm vi:
                      </span>
                      <button
                        type="button"
                        onClick={() => { setChartFilterScope('all'); setHoveredSkillPoint(null); }}
                        className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer border-none text-[11px] ${chartFilterScope === 'all'
                          ? 'bg-stone-800 text-white shadow-xs font-bold'
                          : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 font-medium'
                          }`}
                      >
                        Tất cả
                      </button>
                      {skillProgressionData.length > 10 && (
                        <button
                          type="button"
                          onClick={() => { setChartFilterScope('10'); setHoveredSkillPoint(null); }}
                          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer border-none text-[11px] ${chartFilterScope === '10'
                            ? 'bg-stone-800 text-white shadow-xs font-bold'
                            : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 font-medium'
                            }`}
                        >
                          10 gần nhất
                        </button>
                      )}
                      {skillProgressionData.length > 25 && (
                        <button
                          type="button"
                          onClick={() => { setChartFilterScope('25'); setHoveredSkillPoint(null); }}
                          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer border-none text-[11px] ${chartFilterScope === '25'
                            ? 'bg-stone-800 text-white shadow-xs font-bold'
                            : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 font-medium'
                            }`}
                        >
                          25 gần nhất
                        </button>
                      )}
                      {skillProgressionData.length > 50 && (
                        <button
                          type="button"
                          onClick={() => { setChartFilterScope('50'); setHoveredSkillPoint(null); }}
                          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer border-none text-[11px] ${chartFilterScope === '50'
                            ? 'bg-stone-800 text-white shadow-xs font-bold'
                            : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 font-medium'
                            }`}
                        >
                          50 gần nhất
                        </button>
                      )}
                    </div>

                    <div className="flex items-center bg-stone-100/90 p-0.5 rounded-xl border border-stone-200 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => { setChartFilterVerdict('all'); setHoveredSkillPoint(null); }}
                        className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer border-none text-[11px] ${chartFilterVerdict === 'all'
                          ? 'bg-stone-800 text-white shadow-xs font-bold'
                          : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 font-medium'
                          }`}
                      >
                        Tất cả kết quả
                      </button>
                      <button
                        type="button"
                        onClick={() => { setChartFilterVerdict('ac'); setHoveredSkillPoint(null); }}
                        className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer border-none flex items-center gap-1 text-[11px] ${chartFilterVerdict === 'ac'
                          ? 'bg-emerald-600 text-white shadow-xs font-bold'
                          : 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100/60 font-medium'
                          }`}
                      >
                        <span>✓</span>
                        <span>Chỉ AC</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setChartFilterVerdict('failed'); setHoveredSkillPoint(null); }}
                        className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer border-none flex items-center gap-1 text-[11px] ${chartFilterVerdict === 'failed'
                          ? 'bg-rose-600 text-white shadow-xs font-bold'
                          : 'text-rose-700 hover:text-rose-900 hover:bg-rose-100/60 font-medium'
                          }`}
                      >
                        <span>✕</span>
                        <span>Chỉ Sai/Lỗi</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 bg-stone-100/90 p-0.5 rounded-xl border border-stone-200 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          if (chartShowMastery && !chartShowRisk) return;
                          setChartShowMastery(!chartShowMastery);
                        }}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border border-transparent ${chartShowMastery
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-transparent text-stone-400 line-through opacity-60'
                          }`}
                        title="Bật/Tắt đường Điểm thành thạo"
                      >
                        <span className={`w-2 h-2 rounded-full inline-block ${chartShowMastery ? 'bg-white' : 'bg-stone-300'}`} />
                        <span>Thành thạo (M)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (chartShowRisk && !chartShowMastery) return;
                          setChartShowRisk(!chartShowRisk);
                        }}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border border-transparent ${chartShowRisk
                          ? 'bg-orange-500 text-white shadow-xs'
                          : 'bg-transparent text-stone-400 line-through opacity-60'
                          }`}
                        title="Bật/Tắt đường Điểm rủi ro"
                      >
                        <span className={`w-2 h-2 rounded-full inline-block ${chartShowRisk ? 'bg-white' : 'bg-stone-300'}`} />
                        <span>Rủi ro (R)</span>
                      </button>
                    </div>
                  </div>
                </div>

                {progressionCoords.length === 0 ? (
                  <div className="py-12 text-center text-xs text-stone-400 font-bold italic space-y-2">
                    <p>Không tìm thấy lượt nộp bài nào phù hợp với bộ lọc đã chọn.</p>
                    <button
                      onClick={() => {
                        setChartFilterScope('all');
                        setChartFilterVerdict('all');
                      }}
                      className="text-orange-600 hover:underline font-extrabold cursor-pointer border-none bg-transparent"
                    >
                      Đặt lại bộ lọc
                    </button>
                  </div>
                ) : (
                  <div
                    ref={chartContainerRef}
                    onMouseMove={handleChartMouseMove}
                    onMouseLeave={handleChartMouseLeave}
                    className="relative w-full bg-white rounded-xl border border-stone-200/80 py-2.5 px-0.5 shadow-2xs cursor-crosshair select-none"
                  >
                    {hoveredSkillPoint !== null && progressionCoords[hoveredSkillPoint] && skillTooltipPos && (() => {
                      const isFlippedDown = skillTooltipPos.y < 85;
                      const tx = skillTooltipPos.x > chartContainerWidth - 160 ? '-95%' : skillTooltipPos.x < 140 ? '-5%' : '-50%';
                      const ty = isFlippedDown ? '14px' : 'calc(-100% - 14px)';

                      return (
                        <div
                          className="absolute pointer-events-none z-50 transition-all duration-75 ease-out select-none"
                          style={{
                            left: `${skillTooltipPos.x}px`,
                            top: `${skillTooltipPos.y}px`,
                            transform: `translate(${tx}, ${ty})`,
                          }}
                        >
                          <div className="bg-white/98 backdrop-blur-md text-stone-900 border border-stone-200/90 rounded-2xl p-3 shadow-xl shadow-stone-900/15 min-w-[215px] max-w-[265px] text-xs font-sans space-y-2">
                          <div className="flex items-center justify-between gap-2 border-b border-stone-150 pb-1.5">
                            <span className="font-sans font-black text-stone-900 text-xs">
                              Lần nộp #{progressionCoords[hoveredSkillPoint].pt.attempt}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-sans font-extrabold text-[10.5px] border ${progressionCoords[hoveredSkillPoint].pt.isAc
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                            >
                              {progressionCoords[hoveredSkillPoint].pt.isAc ? '✓ AC' : progressionCoords[hoveredSkillPoint].pt.verdict || '✕ WA'}
                              {progressionCoords[hoveredSkillPoint].pt.score !== undefined && ` (${progressionCoords[hoveredSkillPoint].pt.score}/100đ)`}
                            </span>
                          </div>

                          <div className={`grid gap-2 text-[11px] ${chartShowMastery && chartShowRisk ? 'grid-cols-2' : 'grid-cols-1'}`}>
                            {chartShowMastery && (
                              <div className="bg-blue-50/80 border border-blue-200/80 rounded-xl p-2 text-left">
                                <div className="text-blue-700 font-bold flex items-center gap-1.5 text-[10px]">
                                  <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 inline-block" />
                                  Thành thạo (M)
                                </div>
                                <div className="text-blue-700 font-black font-sans text-base mt-0.5">
                                  {progressionCoords[hoveredSkillPoint].mScore}%
                                </div>
                              </div>
                            )}
                            {chartShowRisk && (
                              <div className="bg-orange-50/80 border border-orange-200/80 rounded-xl p-2 text-left">
                                <div className="text-orange-700 font-bold flex items-center gap-1.5 text-[10px]">
                                  <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0 inline-block" />
                                  Rủi ro (R)
                                </div>
                                <div className="text-orange-700 font-black font-sans text-base mt-0.5">
                                  {progressionCoords[hoveredSkillPoint].rScore}%
                                </div>
                              </div>
                            )}
                          </div>

                          {progressionCoords[hoveredSkillPoint].pt.createdAt && (
                            <div className="text-[10px] text-stone-400 font-medium pt-1 border-t border-stone-150 flex items-center justify-between">
                              <span>Thời gian nộp:</span>
                              <span className="text-stone-600 font-sans font-bold">
                                {new Date(progressionCoords[hoveredSkillPoint].pt.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} • {new Date(progressionCoords[hoveredSkillPoint].pt.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                    <svg
                      viewBox={`0 0 ${chartContainerWidth} 180`}
                      className="w-full h-44 sm:h-48 select-none pointer-events-none"
                    >
                      <defs>
                        <linearGradient id="skillMasteryGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
                        </linearGradient>
                        <linearGradient id="skillRiskGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f97316" stopOpacity="0.18" />
                          <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {[0, 25, 50, 75, 100].map((v) => {
                        const y = 16 + (120 * (100 - v)) / 100;
                        const plotRight = Math.max(46 + 120, chartContainerWidth - 20);
                        return (
                          <g key={v}>
                            <line
                              x1={46}
                              y1={y}
                              x2={plotRight}
                              y2={y}
                              stroke="#f0eeee"
                              strokeWidth={v === 0 || v === 100 ? 1.2 : 0.8}
                              strokeDasharray={v === 0 || v === 100 ? undefined : '4 4'}
                            />
                            <text
                              x={38}
                              y={y + 3.5}
                              textAnchor="end"
                              className="font-sans text-[11px] fill-stone-400 select-none font-semibold"
                            >
                              {v}%
                            </text>
                          </g>
                        );
                      })}

                      {chartShowMastery && masteryAreaPath && (
                        <path d={masteryAreaPath} fill="url(#skillMasteryGrad)" />
                      )}
                      {chartShowRisk && riskAreaPath && (
                        <path d={riskAreaPath} fill="url(#skillRiskGrad)" />
                      )}

                      {chartShowMastery && masteryLinePath && (
                        <path
                          d={masteryLinePath}
                          fill="none"
                          stroke="#2563eb"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {chartShowRisk && riskLinePath && (
                        <path
                          d={riskLinePath}
                          fill="none"
                          stroke="#ea580c"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}

                      {(() => {
                        const totalPts = progressionCoords.length;
                        const tickStep = Math.max(1, Math.ceil(totalPts / 10));
                        const isTickSampled = (idx: number) => {
                          if (totalPts <= 12) return true;
                          if (idx === 0) return true;
                          if (idx === totalPts - 1) return true;
                          return idx % tickStep === 0 && (totalPts - 1 - idx) >= Math.floor(tickStep * 0.55);
                        };

                        return progressionCoords.map((coord: ProgressionCoord, idx: number) => {
                          const isHovered = hoveredSkillPoint === idx;
                          const showLabel = isTickSampled(idx) || isHovered;

                          return (
                            <g key={idx}>
                              {isHovered && (
                                <line
                                  x1={coord.x}
                                  y1={16}
                                  x2={coord.x}
                                  y2={136}
                                  stroke="#f97316"
                                  strokeWidth={1.5}
                                  strokeDasharray="3 3"
                                />
                              )}

                              {showLabel && (
                                <text
                                  x={coord.x}
                                  y={154}
                                  textAnchor="middle"
                                  className={`font-sans select-none text-[11px] ${isHovered ? 'fill-orange-600 font-extrabold' : 'fill-stone-500 font-semibold'
                                    }`}
                                >
                                  #{coord.pt.attempt}
                                </text>
                              )}

                              {(totalPts <= 25 || showLabel) && (
                                <circle
                                  cx={coord.x}
                                  cy={167}
                                  r={isHovered ? 4 : 2.5}
                                  fill={coord.pt.isAc ? '#10b981' : '#f43f5e'}
                                />
                              )}

                              {totalPts <= 25 && (
                                <>
                                  {chartShowMastery && (
                                    <circle
                                      cx={coord.x}
                                      cy={coord.yMastery}
                                      r={isHovered ? 6.5 : 4}
                                      fill="#ffffff"
                                      stroke="#2563eb"
                                      strokeWidth={isHovered ? 3 : 2}
                                      className="transition-all"
                                    />
                                  )}
                                  {chartShowRisk && (
                                    <circle
                                      cx={coord.x}
                                      cy={coord.yRisk}
                                      r={isHovered ? 6.5 : 4}
                                      fill="#ffffff"
                                      stroke="#ea580c"
                                      strokeWidth={isHovered ? 3 : 2}
                                      className="transition-all"
                                    />
                                  )}
                                </>
                              )}

                              {isHovered && totalPts > 25 && (
                                <>
                                  {chartShowMastery && (
                                    <circle
                                      cx={coord.x}
                                      cy={coord.yMastery}
                                      r={7}
                                      fill="#ffffff"
                                      stroke="#2563eb"
                                      strokeWidth={3.5}
                                      className="filter drop-shadow-md"
                                    />
                                  )}
                                  {chartShowRisk && (
                                    <circle
                                      cx={coord.x}
                                      cy={coord.yRisk}
                                      r={7}
                                      fill="#ffffff"
                                      stroke="#ea580c"
                                      strokeWidth={3.5}
                                      className="filter drop-shadow-md"
                                    />
                                  )}
                                </>
                              )}
                            </g>
                          );
                        });
                      })()}
                    </svg>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="p-3.5 bg-white border border-stone-200 rounded-2xl shadow-2xs flex flex-col space-y-2">
                  <div className="space-y-1.5 shrink-0">
                    <div className="flex items-center justify-between border-b border-stone-150 pb-1.5">
                      <h4 className="text-xs font-black text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-orange-500" />
                        Lịch sử nộp bài gần đây
                      </h4>
                      <span className="text-[10px] font-extrabold text-stone-400 bg-stone-100 px-2 py-0.5 rounded-md">
                        {selectedGroupSkillForDetail.totalAttempts} lượt nộp
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setSkillHistoryFilter('all')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition-all cursor-pointer border ${skillHistoryFilter === 'all'
                          ? 'bg-stone-800 text-white border-stone-800 shadow-2xs'
                          : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                          }`}
                      >
                        Tất cả ({selectedGroupSkillForDetail.totalAttempts})
                      </button>
                      <button
                        onClick={() => setSkillHistoryFilter('ac')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition-all cursor-pointer border ${skillHistoryFilter === 'ac'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          }`}
                      >
                        ✓ Đạt AC ({selectedGroupSkillForDetail.correctAttempts})
                      </button>
                      <button
                        onClick={() => setSkillHistoryFilter('failed')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition-all cursor-pointer border ${skillHistoryFilter === 'failed'
                          ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                          : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                          }`}
                      >
                        ✕ Lỗi/Sai ({Math.max(0, selectedGroupSkillForDetail.totalAttempts - selectedGroupSkillForDetail.correctAttempts)})
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1 flex-1">
                    {visibleSkillSubmissions.map((sub: any, idx: number) => {
                      const isAc = sub.isAc || sub.verdict === 'AC' || sub.verdict === 'ACCEPTED';
                      const attemptNum = sub.attempt ?? (selectedGroupSkillForDetail.totalAttempts - idx);
                      const isHighlighted = hoveredSkillPoint !== null && progressionCoords[hoveredSkillPoint]?.pt?.attempt === attemptNum;

                      return (
                        <div
                          key={sub.id || idx}
                          onMouseEnter={() => {
                            const matchIdx = progressionCoords.findIndex((c: ProgressionCoord) => c.pt.attempt === attemptNum);
                            if (matchIdx !== -1) setHoveredSkillPoint(matchIdx);
                          }}
                          onMouseLeave={() => setHoveredSkillPoint(null)}
                          className={`p-2 rounded-xl flex items-center justify-between text-xs transition-all border ${isHighlighted
                            ? 'bg-orange-50/90 border-orange-300 ring-1 ring-orange-400 shadow-xs'
                            : 'bg-stone-50 hover:bg-stone-100/70 border-stone-200/80'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-stone-500 w-9">
                              #{attemptNum}
                            </span>
                            <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${isAc
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}>
                              {isAc ? '✓ AC' : sub.verdict || '✕ WA'}
                            </span>
                            <span className="font-mono text-[11px] text-stone-600 font-bold">
                              {sub.score ?? (isAc ? 100 : 0)}/100đ
                            </span>
                          </div>

                          <div className="text-right">
                            {sub.createdAt && (
                              <span className="text-[10px] text-stone-400 font-medium block">
                                {new Date(sub.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} {new Date(sub.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                            {sub.masteryScore !== undefined && (
                              <span className="text-[9.5px] font-mono text-stone-400 block font-semibold">
                                M: {sub.masteryScore}% • R: {sub.riskScore}%
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {visibleSkillSubmissions.length === 0 && (
                      <div className="py-6 text-center text-xs text-stone-400 italic">
                        Không có bài nộp nào phù hợp với bộ lọc.
                      </div>
                    )}
                  </div>

                  {filteredSkillSubmissions.length > 10 && (
                    <div className="mt-auto pt-1.5 border-t border-stone-150 flex items-center justify-between text-[11px] font-medium text-stone-500">
                      <span>
                        Hiển thị {Math.min(visibleSkillSubmissions.length, filteredSkillSubmissions.length)} / {filteredSkillSubmissions.length} bài
                      </span>
                      <div className="flex items-center gap-2">
                        {skillHistoryLimit < filteredSkillSubmissions.length && (
                          <button
                            onClick={() => setSkillHistoryLimit(prev => Math.min(prev + 10, filteredSkillSubmissions.length))}
                            className="text-[10.5px] font-bold text-orange-600 hover:text-orange-700 hover:underline cursor-pointer bg-transparent border-none p-0"
                          >
                            +10 bài
                          </button>
                        )}
                        {skillHistoryLimit < filteredSkillSubmissions.length ? (
                          <button
                            onClick={() => setSkillHistoryLimit(filteredSkillSubmissions.length)}
                            className="text-[10.5px] font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer bg-transparent border-none p-0"
                          >
                            Xem tất cả ({filteredSkillSubmissions.length})
                          </button>
                        ) : (
                          <button
                            onClick={() => setSkillHistoryLimit(10)}
                            className="text-[10.5px] font-bold text-stone-500 hover:text-stone-700 hover:underline cursor-pointer bg-transparent border-none p-0"
                          >
                            Thu gọn về 10
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-3.5 bg-white border border-stone-200 rounded-2xl shadow-2xs flex flex-col space-y-2">
                  <div className="flex items-center justify-between border-b border-stone-150 pb-1.5 shrink-0">
                    <h4 className="text-xs font-black text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-blue-500" />
                      Bài tập thuộc kỹ năng trong nhóm
                    </h4>
                    <span className="text-[10px] font-extrabold text-stone-400 bg-stone-100 px-2 py-0.5 rounded-md">
                      {groupProblems.filter(p => p.subtopic === selectedGroupSkillForDetail.subtopic).length} bài
                    </span>
                  </div>

                  <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1 flex-1">
                    {groupProblems
                      .filter(p => p.subtopic === selectedGroupSkillForDetail.subtopic)
                      .map((p, pIdx) => (
                        <div
                          key={p.id}
                          className="p-2 bg-stone-50 hover:bg-stone-100/70 border border-stone-200/80 rounded-xl flex items-center justify-between gap-3 text-xs transition-colors"
                        >
                          <div className="min-w-0 flex-1 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-stone-200/70 text-stone-600 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                              {pIdx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="font-bold text-stone-900 truncate block text-[12px]">
                                {p.title}
                              </span>
                              <span className="text-[10px] text-stone-400 font-medium">
                                Độ khó: <strong className="text-amber-600">{p.points} ★</strong> • Tỷ lệ AC: <strong className="text-emerald-600 font-mono">{p.acRate}</strong>
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setIsSkillDetailModalOpen(false);
                              handlePracticeSkill(p.title);
                            }}
                            className="px-2.5 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-extrabold transition-all shrink-0 cursor-pointer border-none shadow-xs active:scale-95 inline-flex items-center gap-1"
                          >
                            <span>Luyện tập</span>
                            <span className="text-[9px]">►</span>
                          </button>
                        </div>
                      ))}

                    {groupProblems.filter(p => p.subtopic === selectedGroupSkillForDetail.subtopic).length === 0 && (
                      <div className="py-6 text-center text-xs text-stone-400 italic">
                        Không có bài tập nào thuộc kỹ năng này trong nhóm.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2.5 border-t border-stone-150 shrink-0">
              <span className="text-[10.5px] text-stone-400 font-medium">
                Dữ liệu được cập nhật tự động sau mỗi lần nộp bài giải
              </span>
              <button
                type="button"
                onClick={() => setIsSkillDetailModalOpen(false)}
                className="px-5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl font-bold text-xs transition-all cursor-pointer border-none active:scale-95"
              >
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}

      {!selectedGroup && (
        <footer className="w-full py-4 text-center border-t border-stone-200 text-xs text-stone-500 flex-shrink-0 bg-white/20 select-none mt-10">
          <p>Hệ thống thi lập trình chống gian lận Arena • Quản lý Nhóm riêng tư</p>
        </footer>
      )}
    </div>
  );
};

export default StudentGroupsPage;
