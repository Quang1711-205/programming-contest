import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { isSqlSubject, isWebSubject } from './SubjectManagementPage';
import { socketService } from '../../services/socket';
import { ClassroomGridCard } from '../../components/teacher/ClassroomGridCard';
import type { TickerEvent } from '../../components/teacher/LiveActivityTicker';
import { MonacoWrapper } from '../../components/shared/MonacoWrapper';
import '../../styles/teacher-theme.css';
import LineChart from '../../components/dashboard/LineChart';
import PieChart from '../../components/dashboard/PieChart';
import RadarChart from '../../components/dashboard/RadarChart';
import { ContestAnalyticsView } from '../../components/dashboard/ContestAnalyticsView';
import { OlympicAnalyticsView } from '../../components/dashboard/OlympicAnalyticsView';
import {
  Plus, Play, Clock, FileSpreadsheet,
  AlertTriangle, Loader2, RefreshCcw, BookOpen, ShieldAlert,
  Award, Trash2, Edit, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, CheckCircle2,
  XCircle, Laptop, UserX, UserCheck, Code, Cpu, HardDrive, Monitor,
  BarChart2, Sparkles, Eye, X,
  User, ArrowUpDown, Check, Columns, Calculator
} from 'lucide-react';
import api from '../../services/api';
import { subjectService, type Subject } from '../../services/subjectService';
import { StructuredFeedbackView } from '../../components/student/StructuredFeedbackView';
import { ProblemDescription } from '../../components/student/ProblemDescription';
import { renderMarkdownWithMath, useKatexReady } from '../../utils/mathRenderer';

interface ContestMeta {
  id: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
  scoringMode: 'ICPC' | 'IOI';
  isOlympic?: boolean;
  isVirtual?: boolean;
  joinPassword?: string;
  createdBy?: string;
  creator?: {
    id: string;
    name: string;
    email: string;
    role?: string;
  } | null;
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
  avatar?: {
    id: string;
    url: string;
  } | null;
  cccd?: {
    id: string;
    url: string;
  } | null;
  status: 'ONLINE' | 'INACTIVE' | 'DISCONNECTED';
  sessionStatus: 'JOINED' | 'STARTED' | 'COMPLETED' | 'EXPIRED';
  solvedCount: number;
  totalProblems: number;
  warningCount: number;
  ipAddress?: string;
  userAgent?: string;
}

interface ProblemMeta {
  id: string;
  title: string;
  description: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  orderIndex: number;
  category?: string;
  subtopic?: string;
  points?: number;
}

interface TestCaseMeta {
  id: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
  subtaskId?: string | null;
}

interface SubmissionMeta {
  id: string;
  studentId: string;
  problemId: string;
  code: string;
  language: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  createdAt: string;
  student?: {
    sbd: string;
    name: string;
  };
  problem?: {
    title: string;
  };
  result?: {
    id: string;
    success: boolean;
    verdict: string;
    score: number;
    passedCases: number;
    totalCases: number;
    runtimeMs: number;
    detailedLogs?: string;
  } | null;
}

const GRAPH_TOPICS = [
  {
    id: 'programming_cpp',
    name: 'Level 0: Lập trình cơ bản & Cú pháp',
    subtopics: ['Cú pháp lập trình cơ bản', 'Cấu trúc rẽ nhánh & Vòng lặp', 'Các hàm & Thư viện chuẩn', 'Mảng & Kiểu dữ liệu cấu trúc', 'Tối ưu hóa Nhập/Xuất nhanh']
  },
  {
    id: 'linear_data_structures',
    name: 'Level 1: Cấu trúc dữ liệu tuyến tính',
    subtopics: ['Mảng tĩnh & Mảng động', 'Danh sách liên kết đơn/đôi', 'Ngăn xếp (Stack - LIFO) & Hàng đợi (Queue - FIFO)', 'Hàng đợi hai đầu (Deque)', 'Ngăn xếp / Hàng đợi đơn điệu (Monotonic)']
  },
  {
    id: 'array_string_techniques',
    name: 'Level 1: Kỹ thuật mảng & Chuỗi',
    subtopics: ['Xử lý chuỗi ký tự cơ bản', 'Ma trận & Lưới tọa độ 2D', 'Kỹ thuật Hai con trỏ (Two Pointers)', 'Kỹ thuật Cửa sổ trượt (Sliding Window)', 'Tổng tiền tố (Prefix Sum) & Mảng hiệu (Difference Array)']
  },
  {
    id: 'divide_conquer_searching',
    name: 'Level 2: Chia để trị & Tìm kiếm',
    subtopics: ['Thuật toán Sắp xếp (Quick Sort, Merge Sort)', 'Tùy biến bộ so sánh (Comparator)', 'Chặt nhị phân trên mảng', 'Tìm kiếm nhị phân trên không gian đáp án', 'Tư duy Chia để trị (Divide & Conquer)']
  },
  {
    id: 'backtracking_state_search',
    name: 'Level 2: Duyệt & Tìm kiếm trạng thái',
    subtopics: ['Duyệt đệ quy & Nhánh cận', 'Thuật toán Quay lui (Backtracking)', 'Sinh hoán vị, tổ hợp, tập con', 'Toán tử Bitwise & Thao tác Bit', 'Biểu diễn tập hợp bằng Trạng thái Bit (Bitmask)']
  },
  {
    id: 'greedy_ternary_search',
    name: 'Level 2: Tham lam & Tìm cực trị',
    subtopics: ['Chiến lược Lựa chọn Tham lam (Greedy Choice)', 'Bài toán chọn hoạt động & Lập lịch công việc', 'Mã hóa Huffman & Nén dữ liệu', 'Tìm kiếm tam phân (Ternary Search) trên hàm số']
  },
  {
    id: 'algorithmic_number_theory',
    name: 'Level 2: Số học thuật toán',
    subtopics: ['Kiểm tra Số nguyên tố nhanh', 'Sàng số nguyên tố Eratosthenes', 'Phân tích thừa số nguyên tố', 'Ước chung lớn nhất (GCD) & Bội chung nhỏ nhất (LCM)']
  },
  {
    id: 'nonlinear_data_structures',
    name: 'Level 3: Cấu trúc dữ liệu phi tuyến tính',
    subtopics: ['Bảng băm (Hash Table) & Ánh xạ', 'Cấu trúc Set & Map trong STL', 'Hàng đợi ưu tiên (Priority Queue - Binary Heap)', 'Tập hợp rời nhau (DSU - Disjoint Set Union)', 'Tối ưu gộp theo rank và nén đường đi']
  },
  {
    id: 'modular_matrix_math',
    name: 'Level 3: Đồng dư & Nhân ma trận',
    subtopics: ['Số học Modulo & Nghịch đảo modulo (Euclid mở rộng)', 'Lũy thừa nhanh số học & Ma trận', 'Nhân ma trận & Giải hệ thức truy hồi trong O(log N)', 'Toán tổ hợp (Hoán vị, Chỉnh hợp, Kỳ vọng xác suất)']
  },
  {
    id: 'dynamic_programming',
    name: 'Level 3: Quy hoạch động',
    subtopics: ['Quy hoạch động cơ bản (Knapsack, LIS, LCS)', 'Quy hoạch động trên cây (Tree DP)', 'Quy hoạch động trạng thái (Bitmask DP) & Chữ số (Digit DP)', 'Tối ưu hóa quy hoạch động (Convex Hull Trick, Knuth, Chia để trị DP)']
  },
  {
    id: 'advanced_data_structures',
    name: 'Level 3: Cấu trúc dữ liệu nâng cao',
    subtopics: ['Bảng thưa (Sparse Table) giải RMQ trong O(1)', 'Fenwick Tree (BIT) cập nhật điểm, tính tổng đoạn', 'Segment Tree (Cây phân đoạn) cơ bản', 'Cập nhật đoạn bằng Lazy Propagation', 'Phân rã căn (SQRT Decomposition) & Thuật toán Mo']
  },
  {
    id: 'basic_graph_algorithms',
    name: 'Level 4: Giải thuật Đồ thị cơ bản',
    subtopics: ['Biểu diễn đồ thị (Danh sách kề, Ma trận kề)', 'Duyệt đồ thị bằng DFS & BFS', 'Đếm thành phần liên thông & Đồ thị hai phía', 'Tìm khớp (Cut-vertices) và cầu (Bridges) đồ thị', 'Thứ tự topo trên DAG & Tìm thành phần liên thông mạnh (SCC - Tarjan/Kosaraju)', 'Cây khung nhỏ nhất (MST - Kruskal, Prim)']
  },
  {
    id: 'advanced_string_algorithms',
    name: 'Level 4: Xử lý chuỗi nâng cao',
    subtopics: ['Cây tiền tố (Trie) & So khớp từ điển', 'Mã băm chuỗi (String Hashing) bằng rolling hash', 'Thuật toán so khớp chuỗi KMP & Z-Algorithm', 'Cấu trúc nâng cao: Mảng hậu tố (Suffix Array), Tự động đơn hậu tố (Suffix Automaton)']
  },
  {
    id: 'shortest_path_flow',
    name: 'Level 5: Đường đi ngắn nhất & Luồng mạng',
    subtopics: ['Đường đi ngắn nhất đơn nguồn (Dijkstra, Bellman-Ford)', 'Đường đi ngắn nhất mọi cặp đỉnh (Floyd-Warshall)', 'Lý thuyết luồng cực đại trong mạng (Ford-Fulkerson, Dinic)', 'Ghép cặp cực đại trên đồ thị hai phía (Kuhn / Bipartite Matching)']
  },
  {
    id: 'tree_algorithms',
    name: 'Level 5: Giải thuật trên cấu trúc Cây',
    subtopics: ['Đặc trưng cấu trúc cây & Duyệt cây DFS/BFS', 'Phẳng hóa cây bằng kỹ thuật Euler Tour', 'Tổ tiên chung gần nhất (LCA) bằng Nhảy nhị phân (Binary Lifting)', 'Kỹ thuật Phân rã cây (Heavy-Light Decomposition - HLD)']
  },
  {
    id: 'computational_geometry',
    name: 'Level 5: Hình học tính toán',
    subtopics: ['Điểm, Đường thẳng, Đoạn thẳng & Phép toán Vectơ', 'Đo diện tích đa giác & Kiểm tra điểm trong đa giác', 'Tìm bao lồi (Convex Hull - Thuật toán Graham/Andrew)', 'Kỹ thuật Quét đường (Sweep-line algorithm)']
  }
];

export const TeacherDashboard: React.FC<{ menu?: 'icpc' | 'olympic' | 'problems' }> = ({ menu }) => {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  useKatexReady();

  const getContestTime = (createdAtStr: string, startTimeStr: string) => {
    const elapsedMs = new Date(createdAtStr).getTime() - new Date(startTimeStr).getTime();
    if (elapsedMs < 0) return '00:00:00';
    const totalSec = Math.floor(elapsedMs / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (num: number) => String(num).padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  };

  const getAttemptNumber = (sub: SubmissionMeta) => {
    const matched = submissions
      .filter(s => s.studentId === sub.studentId && s.problemId === sub.problemId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const idx = matched.findIndex(s => s.id === sub.id);
    return idx === -1 ? 1 : idx + 1;
  };

  const getScoreboardTime = (solvedAt?: string | null, penaltyMinutes?: number, sessionStart?: string) => {
    if (solvedAt) {
      const startTime = selectedContest?.isVirtual && sessionStart ? sessionStart : selectedContest?.startTime;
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

  const getProblemLabel = (problemId: string) => {
    const sortedProbs = [...problems].sort((a, b) => a.orderIndex - b.orderIndex);
    const index = sortedProbs.findIndex(p => p.id === problemId);
    if (index === -1) return 'Bài';
    return String.fromCharCode(65 + index);
  };

  const getVerdictLabel = (verdict: string) => {
    if (!verdict) return 'PENDING';
    const v = verdict.toUpperCase();
    if (v === 'ACCEPTED' || v === 'AC') return 'AC';
    if (v === 'WRONG_ANSWER' || v === 'WA') return 'WA';
    if (v === 'TIME_LIMIT_EXCEEDED' || v === 'TLE') return 'TLE';
    if (v === 'MEMORY_LIMIT_EXCEEDED' || v === 'MLE') return 'MLE';
    if (v === 'RUNTIME_ERROR' || v === 'RE') return 'RE';
    if (v === 'COMPILE_ERROR' || v === 'CE') return 'CE';
    if (v === 'PENDING') return 'PENDING';
    if (v === 'JUDGING' || v === 'RUNNING') return 'JUDGING';
    return v;
  };

  const getShortSubmissionId = (subId: string) => {
    const sorted = [...submissions].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const idx = sorted.findIndex(s => s.id === subId);
    return idx === -1 ? subId.slice(0, 8) : String(101 + idx);
  };

  const getLanguageLabel = (lang: string) => {
    if (!lang) return '-';
    const l = lang.toLowerCase();
    if (l === 'cpp' || l === 'c++') return 'C++';
    if (l === 'python' || l === 'py') return 'Python';
    if (l === 'java') return 'Java';
    return lang.charAt(0).toUpperCase() + lang.slice(1);
  };

  const [activeTab, setActiveTab] = useState<'surveillance' | 'problems' | 'submissions' | 'scoreboard' | 'analytics'>('surveillance');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isContestHeaderCollapsed, setIsContestHeaderCollapsed] = useState(false);

  const [contests, setContests] = useState<ContestMeta[]>([]);
  const [selectedContest, setSelectedContest] = useState<ContestMeta | null>(null);

  const [visibleContests, setVisibleContests] = useState(8);
  const [visibleSubmissions, setVisibleSubmissions] = useState(25);

  const [studentSessions, setStudentSessions] = useState<StudentSessionState[]>([]);
  const [tickerEvents, setTickerEvents] = useState<TickerEvent[]>([]);

  useEffect(() => {
    if (tickerEvents.length > 1000) {
      console.log(tickerEvents);
    }
  }, [tickerEvents]);

  const [problems, setProblems] = useState<ProblemMeta[]>([]);
  const [selectedProblem, setSelectedProblem] = useState<ProblemMeta | null>(null);
  const [testcases, setTestcases] = useState<TestCaseMeta[]>([]);
  const [isProblemsLoading, setIsProblemsLoading] = useState(false);
  const [isTestcasesLoading, setIsTestcasesLoading] = useState(false);

  const [submissions, setSubmissions] = useState<SubmissionMeta[]>([]);
  const [isSubmissionsLoading, setIsSubmissionsLoading] = useState(false);
  const [inspectingSub, setInspectingSub] = useState<SubmissionMeta | null>(null);
  const [showCodeInspector, setShowCodeInspector] = useState(false);

  const [subSearchStudent, setSubSearchStudent] = useState<string>('');
  const [subFilterProblemId, setSubFilterProblemId] = useState<string>('');
  const [subSortMode, setSubSortMode] = useState<'NEWEST' | 'OLDEST' | 'LEADERBOARD'>('NEWEST');

  const processedSubmissions = React.useMemo(() => {
    let list = [...submissions];

    if (subSearchStudent.trim()) {
      const q = subSearchStudent.trim().toLowerCase();
      list = list.filter(s =>
        (s.student?.name && s.student.name.toLowerCase().includes(q)) ||
        (s.student?.sbd && s.student.sbd.toLowerCase().includes(q))
      );
    }

    if (subFilterProblemId) {
      list = list.filter(s => s.problemId === subFilterProblemId);
    }

    if (subSortMode === 'NEWEST') {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (subSortMode === 'OLDEST') {
      list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (subSortMode === 'LEADERBOARD') {
      list.sort((a, b) => {
        const aAc = a.result?.verdict === 'AC' || a.result?.verdict === 'ACCEPTED' || a.result?.score === 100 ? 1 : 0;
        const bAc = b.result?.verdict === 'AC' || b.result?.verdict === 'ACCEPTED' || b.result?.score === 100 ? 1 : 0;
        if (bAc !== aAc) return bAc - aAc;

        const aScore = a.result?.score || 0;
        const bScore = b.result?.score || 0;
        if (bScore !== aScore) return bScore - aScore;

        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });
    }

    return list;
  }, [submissions, subSearchStudent, subFilterProblemId, subSortMode]);

  const [scoreboardData, setScoreboardData] = useState<any>(null);
  const [isScoreboardLoading, setIsScoreboardLoading] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showProblemFormModal, setShowProblemFormModal] = useState(false);
  const [showTestcaseFormModal, setShowTestcaseFormModal] = useState(false);
  const [showStudentProfileModal, setShowStudentProfileModal] = useState(false);
  const [showOlympicProblemPreviewModal, setShowOlympicProblemPreviewModal] = useState(false);

  const [inspectingStudent, setInspectingStudent] = useState<StudentSessionState | null>(null);
  const [activeStudentLogs, setActiveStudentLogs] = useState<any[]>([]);
  const [isLogsLoading, setIsLogsLoading] = useState(false);
  const [blockedStudents, setBlockedStudents] = useState<Record<string, boolean>>({});

  const [newTitle, setNewTitle] = useState('');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newMode, setNewMode] = useState<'ICPC' | 'IOI'>('ICPC');
  const [newIsOlympic, setNewIsOlympic] = useState(false);
  const [newJoinPassword, setNewJoinPassword] = useState('');

  const [showEditContestModal, setShowEditContestModal] = useState(false);
  const [editContestId, setEditContestId] = useState<string | null>(null);
  const [editContestTitle, setEditContestTitle] = useState('');
  const [editContestStart, setEditContestStart] = useState('');
  const [editContestEnd, setEditContestEnd] = useState('');
  const [editContestMode, setEditContestMode] = useState<'ICPC' | 'IOI'>('ICPC');
  const [editContestDesc, setEditContestDesc] = useState('');
  const [editContestIsOlympic, setEditContestIsOlympic] = useState(false);
  const [editContestJoinPassword, setEditContestJoinPassword] = useState('');

  const [currentMenu, setCurrentMenu] = useState<'icpc' | 'olympic' | 'problems'>(menu || 'icpc');

  const canViewOlympicContest = (c: ContestMeta) => {
    if (c.id === 'public-practice' || !c.isOlympic) return false;
    return true;
  };

  const isOlympicContestOwner = (c?: ContestMeta | null) => {
    if (!c) return false;
    if (user?.role === 'ADMIN') return true;
    return Boolean(user?.id && c.createdBy === user.id);
  };

  const isOlympicReadOnly =
    currentMenu === 'olympic' &&
    Boolean(selectedContest?.isOlympic) &&
    !isOlympicContestOwner(selectedContest);

  useEffect(() => {
    const targetMenu = menu || 'icpc';
    setCurrentMenu(targetMenu);
    setSelectedProblem(null);
    if (targetMenu === 'problems') {
      setSelectedContest(practiceContest);
      setActiveTab('problems');
      fetchProblems('public-practice');
    } else if (targetMenu === 'olympic') {
      const filtered = contests.filter(canViewOlympicContest);
      if (filtered.length > 0) {
        setSelectedContest((prev) => {
          if (prev) {
            const matched = filtered.find((item) => item.id === prev.id);
            if (matched) return matched;
          }
          return filtered[0];
        });
      } else {
        setSelectedContest(null);
      }
    } else {
      const filtered = contests.filter(c => c.id !== 'public-practice' && !c.isOlympic);
      if (filtered.length > 0) {
        setSelectedContest((prev) => {
          if (prev) {
            const matched = filtered.find((item) => item.id === prev.id);
            if (matched) return matched;
          }
          return filtered[0];
        });
      } else {
        setSelectedContest(null);
      }
    }
  }, [menu, contests, user?.id, user?.role]);

  const [problemActiveTab, setProblemActiveTab] = useState<'config' | 'submissions' | 'stats'>('config');
  const [problemSubmissions, setProblemSubmissions] = useState<any[]>([]);
  const [isProblemSubmissionsLoading, setIsProblemSubmissionsLoading] = useState(false);
  const [allPracticeSubmissions, setAllPracticeSubmissions] = useState<any[]>([]);
  const [isAllPracticeSubmissionsLoading, setIsAllPracticeSubmissionsLoading] = useState(false);
  const [inspectingProblemStats, setInspectingProblemStats] = useState<any | null>(null);
  const [problemSortField, setProblemSortField] = useState<string>('orderIndex');
  const [problemSortOrder, setProblemSortOrder] = useState<'asc' | 'desc'>('asc');
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedProblemIds, setSelectedProblemIds] = useState<string[]>([]);

  const [searchContestQuery, setSearchContestQuery] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [searchProblemQuery, setSearchProblemQuery] = useState('');
  const [filterProblemCategory, setFilterProblemCategory] = useState('');
  const [filterProblemSubtopic, setFilterProblemSubtopic] = useState('');

  const [subjectsList, setSubjectsList] = useState<Subject[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');

  useEffect(() => {
    subjectService.getSubjects().then((data) => {
      setSubjectsList(data);
      const defaultSubj = data.find(s => s.isDefault) || data[0];
      if (defaultSubj && !selectedSubjectId) {
        setSelectedSubjectId(defaultSubj.id);
      }
    }).catch(err => console.error('Failed to load subjects:', err));
  }, []);

  const [probEditingId, setProbEditingId] = useState<string | null>(null);
  const [probTitle, setProbTitle] = useState('');
  const [probDesc, setProbDesc] = useState('');
  const [probTime, setProbTime] = useState(1000);
  const [probMem, setProbMem] = useState(256);
  const [probCategory, setProbCategory] = useState('');
  const [probPoints, setProbPoints] = useState<number>(1.0);
  const [probSubtopic, setProbSubtopic] = useState('');
  const [probSubjectId, setProbSubjectId] = useState<string>('');
  const [probTopicId, setProbTopicId] = useState<string>('');
  const [probProblemType, setProbProblemType] = useState<'ALGORITHM' | 'SQL' | 'WEB_FRONTEND'>('ALGORITHM');
  const [probSqlInitScript, setProbSqlInitScript] = useState<string>('');
  const [probExpectedOutputJson, setProbExpectedOutputJson] = useState<string>('');
  const [probWebTemplateCode, setProbWebTemplateCode] = useState<string>('');
  const [probFormViewMode, setProbFormViewMode] = useState<'split' | 'edit' | 'preview'>('split');
  const probDescTextareaRef = React.useRef<HTMLTextAreaElement>(null);

  const [tcEditingId, setTcEditingId] = useState<string | null>(null);
  const [tcInput, setTcInput] = useState('');
  const [tcOutput, setTcOutput] = useState('');
  const [tcIsSample, setTcIsSample] = useState(false);
  const [tcSubtaskId, setTcSubtaskId] = useState<string>('');
  const [tcReadOnly, setTcReadOnly] = useState(false);
  const [tcWrapLines, setTcWrapLines] = useState(true);

  const [subtasks, setSubtasks] = useState<any[]>([]);
  const [isSubtasksLoading, setIsSubtasksLoading] = useState(false);
  const [showSubtaskFormModal, setShowSubtaskFormModal] = useState(false);
  const [subtaskEditingId, setSubtaskEditingId] = useState<string | null>(null);
  const [subtaskNum, setSubtaskNum] = useState<number>(1);
  const [subtaskPoints, setSubtaskPoints] = useState<number>(50);
  const [subtaskName, setSubtaskName] = useState<string>('');

  const [extendMinutes, setExtendMinutes] = useState(15);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const practiceContest: ContestMeta = {
    id: 'public-practice',
    title: '★ BÀI TẬP CÔNG KHAI (PRACTICE) ★',
    description: 'Kho bài tập luyện tập tự do công khai của hệ thống.',
    startTime: new Date(0).toISOString(),
    endTime: new Date(new Date().getFullYear() + 10, 11, 31).toISOString(),
    status: 'ACTIVE',
    scoringMode: 'IOI',
    isOlympic: false,
    joinPassword: '',
  };

  const selectDefaultContest = (targetMenu: 'icpc' | 'olympic' | 'problems', list: ContestMeta[]) => {
    if (targetMenu === 'problems') {
      setSelectedContest(practiceContest);
      return;
    }
    const filtered = list.filter(c => {
      if (targetMenu === 'icpc') {
        return c.id !== 'public-practice' && !c.isOlympic;
      } else {
        return canViewOlympicContest(c);
      }
    });
    if (filtered.length > 0) {
      setSelectedContest(filtered[0]);
    } else {
      setSelectedContest(null);
    }
  };

  const fetchContests = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/teacher/contests?limit=1000');
      const contestList = res.data.data || res.data || [];
      setContests([practiceContest, ...contestList]);
      if (!selectedContest) {
        selectDefaultContest(currentMenu, contestList);
      }
    } catch (err) {
      console.error('Failed to retrieve contests metadata:', err);
      setContests([practiceContest]);
      if (!selectedContest && currentMenu === 'problems') {
        setSelectedContest(practiceContest);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchContests();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreateModal(false);
        setShowEditContestModal(false);
        setShowProblemFormModal(false);
        setShowTestcaseFormModal(false);
        setTcReadOnly(false);
        setShowSubtaskFormModal(false);
        setShowStudentProfileModal(false);
        setShowCodeInspector(false);
        setInspectingStudent(null);
        setInspectingSub(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchSelectedContestData = async (contestId: string) => {
    if (contestId === 'public-practice') {
      setStudentSessions([]);
      setScoreboardData(null);
      if (activeTab === 'problems') {
        fetchProblems(contestId);
      } else if (activeTab === 'submissions') {
        fetchSubmissions(contestId);
      }
      return;
    }

    if (activeTab === 'surveillance') {
      setIsSyncing(true);
      try {
        const res = await api.get(`/teacher/contests/${contestId}/classroom`);
        const rawStudents = res.data.students || [];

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
          totalProblems: st.totalProblems || 0,
          warningCount: st.warningCount || 0,
          ipAddress: st.ipAddress || '',
          userAgent: st.userAgent || '',
        }));
        setStudentSessions(formatted);
      } catch (err) {
        console.error('Failed to sync student sessions:', err);
      } finally {
        setIsSyncing(false);
      }
    } else if (activeTab === 'problems') {
      fetchProblems(contestId);
    } else if (activeTab === 'submissions') {
      fetchSubmissions(contestId);
    } else if (activeTab === 'scoreboard') {
      fetchScoreboard(contestId);
    }
  };

  useEffect(() => {
    setIsSelectionMode(false);
    setSelectedProblemIds([]);
    if (!selectedContest) return;
    fetchProblems(selectedContest.id);
    fetchSelectedContestData(selectedContest.id);
  }, [selectedContest, activeTab, currentMenu]);

  const fetchProblems = async (contestId: string) => {
    setIsProblemsLoading(true);
    try {
      const res = await api.get(`/teacher/problems?contestId=${contestId}`);
      const rawProbs = res.data.problems || [];
      setProblems(rawProbs);
      if (contestId !== 'public-practice' && rawProbs.length > 0 && !selectedProblem) {
        setSelectedProblem(rawProbs[0]);
      } else if (rawProbs.length === 0) {
        setSelectedProblem(null);
        setTestcases([]);
      } else if (selectedProblem) {
        const updatedSelected = rawProbs.find((p: any) => p.id === selectedProblem.id);
        if (updatedSelected) {
          setSelectedProblem(updatedSelected);
        }
      }
    } catch (err) {
      console.error('Failed to load contest problems:', err);
    } finally {
      setIsProblemsLoading(false);
    }
  };

  const fetchTestcases = async (probId: string) => {
    setIsTestcasesLoading(true);
    try {
      const res = await api.get(`/teacher/problems/${probId}/test-cases`);
      setTestcases(res.data.testCases || []);
    } catch (err) {
      console.error('Failed to load test cases:', err);
    } finally {
      setIsTestcasesLoading(false);
    }
  };

  const fetchSubtasks = async (probId: string) => {
    setIsSubtasksLoading(true);
    try {
      const res = await api.get(`/teacher/problems/${probId}/subtasks`);
      setSubtasks(res.data.subtasks || []);
    } catch (err) {
      console.error('Failed to load subtasks:', err);
    } finally {
      setIsSubtasksLoading(false);
    }
  };

  useEffect(() => {
    if (selectedProblem) {
      fetchTestcases(selectedProblem.id);
      fetchSubtasks(selectedProblem.id);
    } else {
      setTestcases([]);
      setSubtasks([]);
    }
  }, [selectedProblem]);

  const fetchSubmissions = async (contestId: string) => {
    setIsSubmissionsLoading(true);
    try {
      const res = await api.get(`/teacher/contests/${contestId}/submissions`);
      setSubmissions(res.data.submissions || []);
    } catch (err) {
      console.error('Failed to load submissions:', err);
    } finally {
      setIsSubmissionsLoading(false);
    }
  };

  const fetchProblemSubmissions = async (problemId: string) => {
    setIsProblemSubmissionsLoading(true);
    try {
      const res = await api.get(`/teacher/contests/public-practice/submissions?problemId=${problemId}`);
      setProblemSubmissions(res.data.submissions || []);
    } catch (err) {
      console.error('Failed to load problem submissions:', err);
    } finally {
      setIsProblemSubmissionsLoading(false);
    }
  };

  const fetchAllPracticeSubmissions = async () => {
    setIsAllPracticeSubmissionsLoading(true);
    try {
      const res = await api.get('/teacher/contests/public-practice/submissions');
      setAllPracticeSubmissions(res.data.submissions || []);
    } catch (err) {
      console.error('Failed to load all practice submissions:', err);
    } finally {
      setIsAllPracticeSubmissionsLoading(false);
    }
  };

  const fetchScoreboard = async (contestId: string) => {
    setIsScoreboardLoading(true);
    try {
      const res = await api.get(`/arena/contests/${contestId}/scoreboard`);
      setScoreboardData(res.data);
    } catch (err) {
      console.error('Failed to load scoreboard rankings:', err);
    } finally {
      setIsScoreboardLoading(false);
    }
  };

  useEffect(() => {
    if (selectedProblem && (problemActiveTab === 'submissions' || problemActiveTab === 'stats')) {
      fetchProblemSubmissions(selectedProblem.id);
    }
  }, [selectedProblem, problemActiveTab]);

  useEffect(() => {
    if (currentMenu === 'problems' && !selectedProblem) {
      fetchAllPracticeSubmissions();
    }
  }, [currentMenu, selectedProblem]);

  useEffect(() => {
    if (!selectedContest || selectedContest.id === 'public-practice') return;

    const teacherToken = localStorage.getItem('access_token');
    socketService.connect(teacherToken || undefined);
    socketService.emit('subscribe_contest', { contestId: selectedContest.id });

    const handleStudentJoined = (data: any) => {
      setStudentSessions((prev) => {
        const exists = prev.some(s => s.studentId === data.studentId);
        if (exists) {
          return prev.map(s => s.studentId === data.studentId ? {
            ...s,
            status: 'ONLINE',
            ipAddress: data.ipAddress,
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
          totalProblems: 0,
          warningCount: 0,
          ipAddress: data.ipAddress || '',
          userAgent: data.userAgent || '',
        }];
      });
      pushTickerEvent(data.studentId, data.sbd, data.name, 'START');
    };

    const handleStudentStarted = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { ...s, sessionStatus: 'STARTED', status: 'ONLINE' } : s)
      );
      pushTickerEvent(data.studentId, data.sbd, data.name, 'START');
    };

    const handleSubmissionOutcome = (data: any) => {
      if (!data.studentId) return;

      const isAc = data.verdict === 'AC' || data.verdict === 'ACCEPTED' || data.score === 100;

      setStudentSessions((prev) =>
        prev.map(s => {
          if (s.studentId === data.studentId) {
            return {
              ...s,
              solvedCount: isAc ? Math.min(s.totalProblems, s.solvedCount + 1) : s.solvedCount,
              status: 'ONLINE',
            };
          }
          return s;
        })
      );

      if (activeTab === 'submissions' || inspectingStudent) {
        fetchSubmissions(selectedContest.id);
      }
      if (activeTab === 'scoreboard') {
        fetchScoreboard(selectedContest.id);
      }

      pushTickerEvent(
        data.studentId,
        data.sbd,
        data.name,
        isAc ? 'AC' : 'SUBMIT',
        isAc ? data.problemTitle : data.verdict
      );
    };

    const handleStudentBlur = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { ...s, status: 'INACTIVE', warningCount: s.warningCount + 1 } : s)
      );
      pushTickerEvent(data.studentId, data.sbd, data.name, 'TAB_BLUR');
    };

    const handleStudentFocus = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { ...s, status: 'ONLINE' } : s)
      );
      pushTickerEvent(data.studentId, data.sbd, data.name, 'TAB_FOCUS');
    };

    const handleActivityLog = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => {
          if (s.studentId === data.studentId) {
            return {
              ...s,
              warningCount: s.warningCount + 1,
              status: data.action === 'TAB_BLUR' ? 'INACTIVE' : s.status,
            };
          }
          return s;
        })
      );
      pushTickerEvent(data.studentId, data.sbd, data.name, data.action, data.payload);

      if (inspectingStudent && inspectingStudent.studentId === data.studentId) {
        setActiveStudentLogs(prev => [{
          id: Math.random().toString(),
          action: data.action,
          payload: data.payload,
          timestamp: new Date().toISOString()
        }, ...prev]);
      }
    };

    const handleStudentExit = (data: any) => {
      setStudentSessions((prev) =>
        prev.map(s => s.studentId === data.studentId ? { ...s, status: 'DISCONNECTED' } : s)
      );
      pushTickerEvent(data.studentId, data.sbd, data.name, 'DISCONNECTED');
    };

    socketService.on('student_joined', handleStudentJoined);
    socketService.on('student_started', handleStudentStarted);
    socketService.on('submission_updated', handleSubmissionOutcome);
    socketService.on('student_tab_blur', handleStudentBlur);
    socketService.on('student_tab_focus', handleStudentFocus);
    socketService.on('activity_created', handleActivityLog);
    socketService.on('student_exit', handleStudentExit);

    return () => {
      socketService.off('student_joined', handleStudentJoined);
      socketService.off('student_started', handleStudentStarted);
      socketService.off('submission_updated', handleSubmissionOutcome);
      socketService.off('student_tab_blur', handleStudentBlur);
      socketService.off('student_tab_focus', handleStudentFocus);
      socketService.off('activity_created', handleActivityLog);
      socketService.off('student_exit', handleStudentExit);
    };
  }, [selectedContest, activeTab, inspectingStudent]);

  const pushTickerEvent = (
    _studentId: string,
    sbd: string,
    name: string,
    action: TickerEvent['action'],
    payload?: string
  ) => {
    const newEvent: TickerEvent = {
      id: Math.random().toString(),
      timestamp: new Date().toISOString(),
      sbd,
      name,
      action,
      payload,
    };
    setTickerEvents((prev) => [newEvent, ...prev.slice(0, 49)]);
  };

  const handleCreateContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newStart || !newEnd) return;
    try {
      const res = await api.post('/teacher/contests', {
        title: newTitle,
        startTime: new Date(newStart).toISOString(),
        endTime: new Date(newEnd).toISOString(),
        scoringMode: newMode,
        isOlympic: newIsOlympic,
        joinPassword: newIsOlympic ? newJoinPassword : '',
      });
      alert('Đã tạo cuộc thi đấu mới thành công!');
      setShowCreateModal(false);
      setNewTitle('');
      setNewStart('');
      setNewEnd('');
      setNewIsOlympic(false);
      setNewJoinPassword('');
      if (res.data?.contest && currentMenu === 'olympic' && res.data.contest.isOlympic) {
        setSelectedContest(res.data.contest);
      }
      fetchContests();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tạo cuộc thi đấu.');
    }
  };

  const toLocalDateTimeString = (isoString: string) => {
    const date = new Date(isoString);
    const tzOffset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
  };

  const handleOpenContestEdit = (contest: ContestMeta) => {
    setEditContestId(contest.id);
    setEditContestTitle(contest.title);
    setEditContestStart(toLocalDateTimeString(contest.startTime));
    setEditContestEnd(toLocalDateTimeString(contest.endTime));
    setEditContestMode(contest.scoringMode);
    setEditContestDesc(contest.description || '');
    setEditContestIsOlympic(!!contest.isOlympic);
    setEditContestJoinPassword(contest.joinPassword || '');
    setShowEditContestModal(true);
  };

  const handleUpdateContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editContestId || !editContestTitle || !editContestStart || !editContestEnd) return;
    try {
      const res = await api.patch(`/teacher/contests/${editContestId}`, {
        title: editContestTitle,
        startTime: new Date(editContestStart).toISOString(),
        endTime: new Date(editContestEnd).toISOString(),
        scoringMode: editContestMode,
        description: editContestDesc,
        isOlympic: editContestIsOlympic,
        joinPassword: editContestIsOlympic ? editContestJoinPassword : '',
      });
      alert('Cập nhật cuộc thi đấu thành công!');
      setShowEditContestModal(false);

      const updatedContest = res.data.contest
        ? {
          ...res.data.contest,
          creator: res.data.contest.creator || selectedContest?.creator,
        }
        : {
          ...selectedContest,
          id: editContestId,
          title: editContestTitle,
          startTime: new Date(editContestStart).toISOString(),
          endTime: new Date(editContestEnd).toISOString(),
          scoringMode: editContestMode,
          description: editContestDesc,
          isOlympic: editContestIsOlympic,
          joinPassword: editContestIsOlympic ? editContestJoinPassword : '',
        };

      setSelectedContest(updatedContest);
      fetchContests();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi cập nhật cuộc thi.');
    }
  };

  const handleActivateContest = async () => {
    if (!selectedContest) return;
    if (confirm('KÍCH HOẠT PHÒNG THI?\nHọc sinh có thể bắt đầu phiên làm bài sau khi được kích hoạt.')) {
      try {
        await api.post(`/teacher/contests/${selectedContest.id}/activate`);
        alert('Kích hoạt cuộc thi thành công!');
        fetchContests();
      } catch (err: any) {
        alert(err.response?.data?.message || 'Có lỗi khi kích hoạt cuộc thi.');
      }
    }
  };

  const handleEndContest = async () => {
    if (!selectedContest) return;
    if (confirm('KẾT THÚC CUỘC THIỚP SỚM?\nToàn bộ thí sinh sẽ bị khóa bài và không thể nộp bài tiếp tục.')) {
      try {
        await api.post(`/teacher/contests/${selectedContest.id}/end`);
        alert('Kết thúc cuộc thi đấu thành công!');
        fetchContests();
      } catch (err: any) {
        alert(err.response?.data?.message || 'Có lỗi xảy ra.');
      }
    }
  };

  const handleExtendContest = async () => {
    if (!selectedContest) return;
    try {
      const res = await api.patch(`/teacher/contests/${selectedContest.id}/extend`, {
        extendMinutes: Number(extendMinutes),
      });
      alert(`Đã gia hạn cuộc thi thành công thêm ${extendMinutes} phút!`);
      setSelectedContest((prev) => prev ? { ...prev, endTime: res.data.contest?.endTime || res.data.newEndTime } : null);
      fetchContests();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Gia hạn cuộc thi đấu thất bại.');
    }
  };

  const handleDeleteContest = async (contestId: string) => {
    if (!contestId || contestId === 'public-practice') return;
    if (confirm('XÓA CUỘC THI / KỲ THI NÀY?\nHành động này không thể hoàn tác và toàn bộ dữ liệu (đề thi, cấu hình) liên quan sẽ bị xóa sạch.')) {
      try {
        await api.delete(`/teacher/contests/${contestId}`);
        alert('Xóa cuộc thi thành công!');

        const res = await api.get('/teacher/contests?limit=1000');
        const contestList = res.data.data || res.data || [];
        setContests([practiceContest, ...contestList]);

        selectDefaultContest(currentMenu, contestList);
      } catch (err: any) {
        alert(err.response?.data?.message || 'Có lỗi xảy ra khi xóa cuộc thi.');
      }
    }
  };

  const handleSaveProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContest || !probTitle || !probDesc) return;
    try {
      const payload: any = {
        title: probTitle,
        description: probDesc,
        timeLimitMs: Number(probTime),
        memoryLimitMb: Number(probMem),
        category: probCategory,
        subtopic: probSubtopic || null,
        points: Number(probPoints),
        subjectId: probSubjectId || null,
        topicId: probTopicId || null,
        problemType: currentMenu !== 'problems' ? 'ALGORITHM' : probProblemType,
        sqlInitScript: probSqlInitScript || null,
        expectedOutputJson: probExpectedOutputJson || null,
        webTemplateCode: probWebTemplateCode || null,
      };

      if (probEditingId) {
        await api.patch(`/teacher/problems/${probEditingId}`, payload);
        alert('Cập nhật bài tập thành công!');
      } else {
        payload.orderIndex = problems.length;
        if (selectedContest.id !== 'public-practice') {
          payload.contestId = selectedContest.id;
        }
        await api.post('/teacher/problems', payload);
        alert('Đã thêm bài tập mới thành công!');
      }
      setShowProblemFormModal(false);
      setProbTitle('');
      setProbDesc('');
      setProbCategory('');
      setProbSubtopic('');
      setProbPoints(1.0);
      setProbSqlInitScript('');
      setProbExpectedOutputJson('');
      setProbWebTemplateCode('');
      setProbEditingId(null);
      fetchProblems(selectedContest.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu bài tập.');
    }
  };

  const handleDeleteProblem = async (probId: string) => {
    if (!selectedContest) return;
    if (confirm('BẠN CÓ CHẮC CHẮN MUỐN XÓA BÀI TOÁN NÀY?\nMọi submissions và dữ liệu chấm thi liên quan sẽ bị xóa vĩnh viễn.')) {
      try {
        await api.delete(`/teacher/problems/${probId}`);
        alert('Đã xóa bài toán thành công.');
        if (selectedProblem?.id === probId) {
          setSelectedProblem(null);
        }
        fetchProblems(selectedContest.id);
      } catch (err: any) {
        alert(err.response?.data?.message || 'Lỗi khi xóa bài tập.');
      }
    }
  };

  const toggleSelectProblem = (probId: string) => {
    setSelectedProblemIds(prev =>
      prev.includes(probId) ? prev.filter(id => id !== probId) : [...prev, probId]
    );
  };

  const handleBulkDeleteProblems = async () => {
    if (!selectedContest || selectedProblemIds.length === 0) return;
    if (confirm(`BẠN CÓ CHẮC CHẮN MUỐN XÓA ${selectedProblemIds.length} BÀI TẬP ĐÃ CHỌN?\nMọi submissions và dữ liệu liên quan sẽ bị xóa vĩnh viễn.`)) {
      try {
        await api.post('/teacher/problems/bulk-delete', { ids: selectedProblemIds });
        alert(`Đã xóa thành công ${selectedProblemIds.length} bài toán.`);
        if (selectedProblem && selectedProblemIds.includes(selectedProblem.id)) {
          setSelectedProblem(null);
        }
        setSelectedProblemIds([]);
        setIsSelectionMode(false);
        fetchProblems(selectedContest.id);
      } catch (err: any) {
        alert(err.response?.data?.message || 'Lỗi khi xóa các bài tập đã chọn.');
      }
    }
  };

  const handleOpenProblemCreate = () => {
    setProbEditingId(null);
    setProbTitle('');
    setProbDesc('');
    setProbTime(1000);
    setProbMem(256);

    const currentSubj = subjectsList.find(s => s.id === selectedSubjectId) || subjectsList[0];
    const subjId = currentSubj?.id || '';
    setProbSubjectId(subjId);

    let pType: 'ALGORITHM' | 'SQL' | 'WEB_FRONTEND' = 'ALGORITHM';
    if (currentMenu === 'problems') {
      if (isSqlSubject(currentSubj)) pType = 'SQL';
      else if (isWebSubject(currentSubj)) pType = 'WEB_FRONTEND';
    }
    setProbProblemType(pType);

    const firstTopic = currentSubj?.topics?.[0];
    setProbTopicId(firstTopic?.id || '');
    setProbCategory(firstTopic?.name || 'Lập trình cơ bản');
    setProbSubtopic(firstTopic?.name || '');
    setProbPoints(1.0);
    setProbSqlInitScript('');
    setProbExpectedOutputJson('');
    setProbWebTemplateCode('');
    setProbFormViewMode('split');

    setShowProblemFormModal(true);
  };

  const handleOpenProblemEdit = (prob: any) => {
    setProbEditingId(prob.id);
    setProbTitle(prob.title);
    setProbDesc(prob.description);
    setProbTime(prob.timeLimitMs || 1000);
    setProbMem(prob.memoryLimitMb || 256);
    setProbSubjectId(prob.subjectId || selectedSubjectId || '');
    setProbTopicId(prob.topicId || '');
    setProbProblemType(prob.problemType || 'ALGORITHM');
    setProbCategory(prob.category || '');
    setProbSubtopic(prob.subtopic || '');
    setProbPoints(prob.points !== undefined ? prob.points : 1.0);
    setProbSqlInitScript(prob.sqlInitScript || '');
    setProbExpectedOutputJson(prob.expectedOutputJson || '');
    setProbWebTemplateCode(prob.webTemplateCode || '');
    setProbFormViewMode('split');
    setShowProblemFormModal(true);
  };

  const handleImportProblems = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        const problemsToImport = Array.isArray(data) ? data : [data];

        let successCount = 0;
        const existingTitles = new Set(problems.map(p => p.title.trim().toLowerCase()));

        for (const item of problemsToImport) {
          if (!item.title) continue;

          if (existingTitles.has(item.title.trim().toLowerCase())) {
            console.log(`Bỏ qua bài tập đã tồn tại: ${item.title}`);
            continue;
          }

          let targetSubject = subjectsList.find(s => s.code === item.subjectCode || s.id === selectedSubjectId) || subjectsList[0];
          let pType: 'ALGORITHM' | 'SQL' | 'WEB_FRONTEND' = item.problemType || (isSqlSubject(targetSubject) ? 'SQL' : isWebSubject(targetSubject) ? 'WEB_FRONTEND' : 'ALGORITHM');

          const res = await api.post('/teacher/problems', {
            title: item.title,
            description: item.description || 'Chưa có mô tả.',
            timeLimitMs: Number(item.timeLimitMs) || 1000,
            memoryLimitMb: Number(item.memoryLimitMb) || 256,
            category: item.category || item.topicName || 'arrays',
            subtopic: item.subtopic || null,
            points: item.points !== undefined && !isNaN(Number(item.points)) ? Number(item.points) : 1.0,
            subjectId: targetSubject?.id || null,
            problemType: pType,
            sqlInitScript: item.sqlInitScript || null,
            expectedOutputJson: item.expectedOutputJson || null,
            webTemplateCode: item.webTemplateCode || null,
            orderIndex: problems.length + successCount,
          });
          const createdProblem = res.data.problem;

          const subtaskMap: Record<number, string> = {};
          if (item.subtasks && Array.isArray(item.subtasks)) {
            for (const sub of item.subtasks) {
              try {
                const subRes = await api.post(`/teacher/problems/${createdProblem.id}/subtasks`, {
                  subtaskNum: Number(sub.subtaskNum),
                  points: Number(sub.points),
                  name: sub.name || '',
                });
                if (subRes.data.subtask) {
                  subtaskMap[Number(sub.subtaskNum)] = subRes.data.subtask.id;
                }
              } catch (subErr) {
                console.error('Failed to import subtask:', subErr);
              }
            }
          }

          if (item.testCases && Array.isArray(item.testCases)) {
            for (const tc of item.testCases) {
              const assignedSubtaskId = tc.subtaskNum ? subtaskMap[Number(tc.subtaskNum)] : null;
              await api.post(`/teacher/problems/${createdProblem.id}/test-cases`, {
                input: tc.input || '',
                expectedOutput: tc.expectedOutput || '',
                isSample: !!tc.isSample,
                subtaskId: assignedSubtaskId || null,
              });
            }
          }
          successCount++;
        }

        alert(`Đã import thành công ${successCount} bài toán!`);
        fetchProblems('public-practice');
      } catch (err: any) {
        console.error(err);
        alert('Lỗi định dạng file hoặc lỗi hệ thống khi import: ' + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const downloadSampleJSON = () => {
    const currentSubj = subjectsList.find(s => s.id === selectedSubjectId);
    let sampleData: any[] = [];

    if (isSqlSubject(currentSubj)) {
      sampleData = [
        {
          title: "Truy vấn SQL mẫu: Lọc danh sách học sinh giỏi",
          description: "Viết câu lệnh SQL `SELECT` để liệt kê `id`, `name`, `score` của các học sinh có `score >= 8.0` từ bảng `Students`.",
          problemType: "SQL",
          subjectCode: "SQL",
          topicName: "Truy vấn SELECT & Lọc dữ liệu WHERE",
          sqlInitScript: "CREATE TABLE Students (\n  id INT PRIMARY KEY,\n  name VARCHAR(50),\n  score FLOAT\n);\n\nINSERT INTO Students VALUES\n(1, 'Nguyen Van A', 8.5),\n(2, 'Tran Thi B', 7.0),\n(3, 'Le Van C', 9.2);",
          expectedOutputJson: "SELECT id, name, score FROM Students WHERE score >= 8.0 ORDER BY id ASC;"
        }
      ];
    } else if (isWebSubject(currentSubj)) {
      sampleData = [
        {
          title: "Bài tập Web Frontend mẫu: Thiết kế Profile Card",
          description: "Sử dụng HTML và CSS để tạo thẻ Profile Card hiển thị thông tin học sinh với các thuộc tính CSS Flexbox.",
          problemType: "WEB_FRONTEND",
          subjectCode: "WEB_FE",
          topicName: "CSS Flexbox & Grid Layout",
          webTemplateCode: "<!-- HTML -->\n<div className=\"card\">\n  <h2>Nguyễn Văn A</h2>\n  <p>Học sinh lớp 12A1</p>\n</div>\n\n<style>\n.card {\n  background: #f8fafc;\n  padding: 20px;\n  border-radius: 12px;\n  border: 1px solid #e2e8f0;\n}\n</style>"
        }
      ];
    } else {
      sampleData = [
        {
          title: "Bài toán mẫu: Tính tổng A + B",
          description: "Viết chương trình nhập vào 2 số nguyên A và B, in ra tổng của chúng.",
          category: "arrays",
          subtopic: "Mảng tĩnh & Mảng động",
          points: 1.5,
          timeLimitMs: 1000,
          memoryLimitMb: 256,
          testCases: [
            {
              input: "2 3\n",
              expectedOutput: "5\n",
              isSample: true
            }
          ]
        }
      ];
    }

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(sampleData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `sample_${currentSubj?.code || 'problems'}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleSaveTestcase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProblem || tcReadOnly || isOlympicReadOnly) return;
    try {
      if (tcEditingId) {
        await api.patch(`/teacher/problems/test-cases/${tcEditingId}`, {
          input: tcInput,
          expectedOutput: tcOutput,
          isSample: tcIsSample,
          subtaskId: tcSubtaskId || null,
        });
        alert('Cập nhật testcase thành công!');
      } else {
        await api.post(`/teacher/problems/${selectedProblem.id}/test-cases`, {
          input: tcInput,
          expectedOutput: tcOutput,
          isSample: tcIsSample,
          subtaskId: tcSubtaskId || null,
        });
        alert('Đã thêm testcase thành công!');
      }
      setShowTestcaseFormModal(false);
      setTcInput('');
      setTcOutput('');
      setTcSubtaskId('');
      setTcEditingId(null);
      setTcReadOnly(false);
      fetchTestcases(selectedProblem.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu testcase.');
    }
  };

  const handleDeleteTestcase = async (tcId: string) => {
    if (!selectedProblem || isOlympicReadOnly) return;
    if (confirm('BẠN CÓ CHẮC CHẮN MUỐN XÓA TESTCASE NÀY?')) {
      try {
        await api.delete(`/teacher/problems/test-cases/${tcId}`);
        alert('Đã xóa testcase thành công.');
        fetchTestcases(selectedProblem.id);
      } catch (err: any) {
        alert(err.response?.data?.message || 'Lỗi khi xóa testcase.');
      }
    }
  };

  const handleOpenTestcaseCreate = () => {
    if (isOlympicReadOnly) return;
    setTcReadOnly(false);
    setTcEditingId(null);
    setTcInput('');
    setTcOutput('');
    setTcIsSample(false);
    setTcSubtaskId('');
    setShowTestcaseFormModal(true);
  };

  const handleOpenTestcaseEdit = (tc: TestCaseMeta) => {
    if (isOlympicReadOnly) return;
    setTcReadOnly(false);
    setTcEditingId(tc.id);
    setTcInput(tc.input);
    setTcOutput(tc.expectedOutput);
    setTcIsSample(tc.isSample);
    setTcSubtaskId(tc.subtaskId || '');
    setShowTestcaseFormModal(true);
  };

  const handleOpenTestcaseView = (tc: TestCaseMeta) => {
    setTcReadOnly(true);
    setTcEditingId(tc.id);
    setTcInput(tc.input);
    setTcOutput(tc.expectedOutput);
    setTcIsSample(tc.isSample);
    setTcSubtaskId(tc.subtaskId || '');
    setShowTestcaseFormModal(true);
  };

  const handleOpenSubtaskCreate = () => {
    setSubtaskEditingId(null);
    setSubtaskNum(subtasks.length > 0 ? Math.max(...subtasks.map(s => s.subtaskNum)) + 1 : 1);
    setSubtaskPoints(0);
    setSubtaskName('');
    setShowSubtaskFormModal(true);
  };

  const handleOpenSubtaskEdit = (sub: any) => {
    setSubtaskEditingId(sub.id);
    setSubtaskNum(sub.subtaskNum);
    setSubtaskPoints(sub.points);
    setSubtaskName(sub.name || '');
    setShowSubtaskFormModal(true);
  };

  const handleSaveSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProblem) return;
    try {
      if (subtaskEditingId) {
        await api.patch(`/teacher/problems/subtasks/${subtaskEditingId}`, {
          subtaskNum: Number(subtaskNum),
          points: Number(subtaskPoints),
          name: subtaskName,
        });
        alert('Cập nhật subtask thành công.');
      } else {
        await api.post(`/teacher/problems/${selectedProblem.id}/subtasks`, {
          subtaskNum: Number(subtaskNum),
          points: Number(subtaskPoints),
          name: subtaskName,
        });
        alert('Thêm subtask thành công.');
      }
      setShowSubtaskFormModal(false);
      fetchSubtasks(selectedProblem.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi lưu subtask.');
    }
  };

  const handleDeleteSubtask = async (id: string) => {
    if (!selectedProblem) return;
    if (confirm('XÁC NHẬN XÓA SUBTASK?\nCác testcases thuộc subtask này sẽ được chuyển về dạng không thuộc subtask nào.')) {
      try {
        await api.delete(`/teacher/problems/subtasks/${id}`);
        fetchSubtasks(selectedProblem.id);
        fetchTestcases(selectedProblem.id);
      } catch (err: any) {
        alert(err.response?.data?.message || 'Có lỗi xảy ra khi xóa subtask.');
      }
    }
  };

  const handleExportCSV = async () => {
    if (!selectedContest) return;
    try {
      const response = await api.get(`/teacher/contests/${selectedContest.id}/export`, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `results_${selectedContest.title.replace(/\s+/g, '_')}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error(err);
      alert('Có lỗi xảy ra khi tải báo cáo tổng kết.');
    }
  };

  const handleViewStudentProfile = async (studentId: string) => {
    const session = studentSessions.find(s => s.studentId === studentId);
    if (!session) return;

    setInspectingStudent(session);
    setActiveStudentLogs([]);
    setIsLogsLoading(true);
    setShowStudentProfileModal(true);

    if (selectedContest?.id && selectedContest.id !== 'public-practice') {
      fetchSubmissions(selectedContest.id).catch(console.error);
    }

    try {
      const sessionId = session.sessionId;
      if (sessionId) {
        const res = await api.get(`/logs/teacher/sessions/${sessionId}`);
        setActiveStudentLogs(res.data.logs || res.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLogsLoading(false);
    }
  };

  const toggleBlockStudent = (studentId: string, sbd: string) => {
    const isCurrentlyBlocked = !!blockedStudents[studentId];
    if (confirm(isCurrentlyBlocked
      ? `BẠN CÓ CHẮC CHẮN MUỐN MỞ KHÓA THI CHO THÍ SINH SBD: ${sbd}?`
      : `BẠN CÓ CHẮC CHẮN MUỐN ĐÌNH CHỈ / KHÓA BÀI THI CỦA THÍ SINH SBD: ${sbd}?`
    )) {
      setBlockedStudents(prev => ({
        ...prev,
        [studentId]: !isCurrentlyBlocked
      }));
      alert(isCurrentlyBlocked
        ? `Đã mở khóa thi thành công cho thí sinh SBD ${sbd}!`
        : `Đã đình chỉ thành công và khóa bài thi của thí sinh SBD ${sbd}! (Mockup action)`
      );
    }
  };

  const handleInspectSubmission = (sub: SubmissionMeta) => {
    setInspectingSub(sub);
    setShowCodeInspector(true);
  };

  const getTestcaseHeatmap = (totalCasesCount: number) => {
    const tcStats = Array.from({ length: totalCasesCount || 10 }).map((_, i) => ({
      tcNum: i + 1,
      passedCount: 0,
      failedCount: 0,
      totalCount: 0,
      failedVerdicts: {} as Record<string, number>,
    }));

    problemSubmissions.forEach(sub => {
      const logs = sub.result?.detailedLogs || '';
      for (let i = 1; i <= totalCasesCount; i++) {
        const tcRegex = new RegExp(`Test case #\\s*${i}\\s*:\\s*([^\\n\\[\\(]+)`);
        const match = logs.match(tcRegex);
        if (match) {
          const verdictText = match[1].trim();
          let verdict = 'WA';
          if (verdictText.includes('Kết quả đúng') || verdictText.includes('AC') || verdictText.includes('ACCEPTED')) {
            verdict = 'AC';
          } else if (verdictText.includes('Quá giới hạn thời gian') || verdictText.includes('TLE')) {
            verdict = 'TLE';
          } else if (verdictText.includes('Lỗi thực thi') || verdictText.includes('RTE') || verdictText.includes('RE')) {
            verdict = 'RTE';
          }

          tcStats[i - 1].totalCount++;
          if (verdict === 'AC') {
            tcStats[i - 1].passedCount++;
          } else {
            tcStats[i - 1].failedCount++;
            tcStats[i - 1].failedVerdicts[verdict] = (tcStats[i - 1].failedVerdicts[verdict] || 0) + 1;
          }
        } else {
          const result = sub.result;
          if (result) {
            tcStats[i - 1].totalCount++;
            const passed = result.passedCases || 0;
            if (i <= passed) {
              tcStats[i - 1].passedCount++;
            } else {
              tcStats[i - 1].failedCount++;
              const v = getVerdictLabel(result.verdict);
              tcStats[i - 1].failedVerdicts[v] = (tcStats[i - 1].failedVerdicts[v] || 0) + 1;
            }
          }
        }
      }
    });

    return tcStats;
  };

  const toggleSort = (field: string) => {
    if (problemSortField === field) {
      setProblemSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setProblemSortField(field);
      setProblemSortOrder('asc');
    }
  };

  const renderSortIndicator = (field: string) => {
    if (problemSortField !== field) return <span className="text-stone-300 font-normal ml-1">⇅</span>;
    return problemSortOrder === 'asc' ? (
      <span className="text-orange-500 font-bold ml-1">▲</span>
    ) : (
      <span className="text-orange-500 font-bold ml-1">▼</span>
    );
  };

  return (
    <div className="teacher-theme h-screen flex flex-col text-stone-800 font-sans overflow-hidden">
      <header className="h-16 border-b border-stone-200/60 bg-white/60 backdrop-blur-md flex items-center justify-between px-6 flex-shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center text-orange-600">
            <BookOpen className="w-4.5 h-4.5" />
          </div>
          <span className="font-bold text-sm tracking-wider text-stone-850">
            ARENA<span className="text-orange-600 font-light">TEACHER</span>
          </span>
          <span className="text-xs text-stone-500 font-mono mr-4 border-r pr-4 border-stone-250">
            Xin chào, {user?.name || 'Giáo viên'}
          </span>

          <nav className="flex items-center gap-6 text-xs font-bold uppercase tracking-wider text-stone-600">
            <button
              onClick={() => navigate('/teacher/icpc')}
              className={`pb-1 border-b-2 transition-all ${currentMenu === 'icpc' ? 'border-orange-500 text-stone-900 font-extrabold' : 'border-transparent hover:text-stone-900'}`}
            >
              Quản lý ICPC
            </button>
            <button
              onClick={() => navigate('/teacher/olympic')}
              className={`pb-1 border-b-2 transition-all ${currentMenu === 'olympic' ? 'border-orange-500 text-stone-900 font-extrabold' : 'border-transparent hover:text-stone-900'}`}
            >
              Quản lý Olympic
            </button>
            <button
              onClick={() => navigate('/teacher/problems')}
              className={`pb-1 border-b-2 transition-all ${currentMenu === 'problems' ? 'border-orange-500 text-stone-900 font-extrabold' : 'border-transparent hover:text-stone-900'}`}
            >
              Quản lý Bài tập
            </button>
            {(user?.role === 'ADMIN' || Boolean(user?.canAccessCourses)) && (
              <button
                onClick={() => navigate('/teacher/subjects')}
                className="pb-1 border-b-2 border-transparent transition-all hover:text-stone-900 cursor-pointer"
              >
                Danh mục Môn học
              </button>
            )}
            <button
              onClick={() => navigate('/teacher/groups')}
              className="pb-1 border-b-2 border-transparent transition-all hover:text-stone-900 cursor-pointer"
            >
              Tổ chức / Nhóm
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {currentMenu !== 'problems' && (
            <button
              onClick={() => {
                const isOlympic = currentMenu === 'olympic';
                setNewIsOlympic(isOlympic);
                setNewMode(isOlympic ? 'IOI' : 'ICPC');
                setNewJoinPassword('');
                setNewTitle('');
                setNewStart('');
                setNewEnd('');
                setShowCreateModal(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-bold cursor-pointer transition-all active:scale-95 shadow-md shadow-orange-500/10"
            >
              <Plus className="w-4 h-4 fill-white" />
              TẠO CUỘC THI MỚI
            </button>
          )}
          <button
            onClick={() => {
              logout();
              navigate('/');
            }}
            className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-lg text-xs font-semibold cursor-pointer transition-all"
          >
            Đăng xuất
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-hidden p-6 grid md:grid-cols-4 gap-6 relative">
        {isSidebarCollapsed && (
          <button
            onClick={() => setIsSidebarCollapsed(false)}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-30 flex items-center justify-center w-5 h-20 bg-white hover:bg-stone-50 border border-stone-200 border-l-0 rounded-r-xl shadow-md text-stone-550 hover:text-orange-500 cursor-pointer transition-all hover:w-6 group"
            title="Mở rộng danh sách"
          >
            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
        <section className={`${isSidebarCollapsed ? 'hidden' : 'md:col-span-1 flex flex-col h-full gap-4 overflow-hidden'}`}>
          {currentMenu === 'problems' ? (
            <div className="h-full flex flex-col min-h-0 light-glass-card overflow-hidden shadow-sm">
              <div className="p-3.5 border-b border-stone-200/60 bg-white/40 flex items-center justify-between">
                <h3 className="font-bold text-xs tracking-wider text-stone-500 uppercase">Danh sách bài tập</h3>
                <button
                  onClick={() => setIsSidebarCollapsed(true)}
                  className="p-1 hover:bg-stone-200/60 rounded text-stone-500 hover:text-stone-700 transition-all cursor-pointer"
                  title="Thu gọn danh sách"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-white/40 border-b border-stone-200/60 space-y-2.5">
                <input
                  type="text"
                  placeholder="🔍 Tìm tên bài tập..."
                  value={searchProblemQuery}
                  onChange={(e) => setSearchProblemQuery(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#fdfcf9] border border-stone-300 focus:border-orange-500 rounded-lg text-xs outline-none transition-all"
                />

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">Chủ đề lộ trình chính</label>
                  <select
                    value={filterProblemCategory}
                    onChange={(e) => {
                      setFilterProblemCategory(e.target.value);
                      setFilterProblemSubtopic('');
                    }}
                    className="w-full px-2 py-1.5 bg-[#fdfcf9] border border-stone-300 focus:border-orange-500 rounded-lg text-xs font-semibold outline-none transition-all cursor-pointer text-stone-800"
                  >
                    <option value="">Tất cả chủ đề chính ({problems.length})</option>
                    {GRAPH_TOPICS.map(t => {
                      const count = problems.filter(p => p.category === t.id).length;
                      return (
                        <option key={t.id} value={t.id}>
                          {t.name} {count > 0 ? `(${count} bài)` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">Chủ đề con (Subtopic)</label>
                  <select
                    value={filterProblemSubtopic}
                    onChange={(e) => setFilterProblemSubtopic(e.target.value)}
                    className="w-full px-2 py-1.5 bg-[#fdfcf9] border border-stone-300 focus:border-orange-500 rounded-lg text-xs outline-none transition-all cursor-pointer text-stone-800"
                  >
                    <option value="">Tất cả chủ đề con</option>
                    {(filterProblemCategory
                      ? (GRAPH_TOPICS.find(t => t.id === filterProblemCategory)?.subtopics || [])
                      : Array.from(new Set(problems.map(p => p.subtopic).filter(Boolean)))
                    ).map(sub => {
                      const count = problems.filter(p => p.subtopic === sub && (!filterProblemCategory || p.category === filterProblemCategory)).length;
                      return (
                        <option key={sub} value={sub}>
                          {sub} {count > 0 ? `(${count} bài)` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={handleOpenProblemCreate}
                    className="flex items-center justify-center gap-1 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-[9px] font-bold cursor-pointer transition-all active:scale-95 shadow-sm"
                  >
                    <Plus className="w-3 h-3 fill-white" />
                    THÊM BÀI
                  </button>
                  <button
                    onClick={() => document.getElementById('import-file-input')?.click()}
                    className="flex items-center justify-center gap-1 py-1.5 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-lg text-[9px] font-bold cursor-pointer transition-all active:scale-95 shadow-sm"
                  >
                    <Plus className="w-3 h-3" />
                    IMPORT FILE
                  </button>
                  <button
                    onClick={() => {
                      setIsSelectionMode(prev => !prev);
                      setSelectedProblemIds([]);
                    }}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[9px] font-bold cursor-pointer transition-all active:scale-95 shadow-sm border ${isSelectionMode
                      ? 'bg-orange-100 border-orange-300 text-orange-700 font-extrabold'
                      : 'bg-white hover:bg-stone-50 border border-stone-200 text-stone-700'
                      }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    {isSelectionMode ? 'HỦY' : 'CHỌN'}
                  </button>
                  <input
                    id="import-file-input"
                    type="file"
                    accept=".json"
                    onChange={handleImportProblems}
                    className="hidden"
                  />
                </div>

                <div className="text-center mt-1 select-none">
                  <button
                    onClick={downloadSampleJSON}
                    className="text-[10px] text-stone-400 hover:text-orange-500 underline font-semibold transition-all cursor-pointer bg-transparent border-none p-0"
                  >
                    Tải file JSON mẫu tại đây
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <div
                  onClick={() => setSelectedProblem(null)}
                  className={`w-full text-left p-3 rounded-xl border flex items-center justify-between transition-all cursor-pointer group ${!selectedProblem
                    ? 'bg-orange-500/10 border-orange-500/20 text-orange-600 shadow-sm'
                    : 'bg-white/60 border-stone-200/60 hover:bg-stone-50 hover:border-stone-300 text-stone-600 hover:text-stone-900'
                    }`}
                >
                  <div className="space-y-0.5 overflow-hidden select-none min-w-0 flex-1 pr-2 flex items-center gap-2">
                    <BarChart2 className="w-4 h-4 text-orange-500 shrink-0" />
                    <span className="font-bold text-xs uppercase tracking-wider">Thống kê tổng quan</span>
                  </div>
                </div>

                {isSelectionMode && (
                  <div className="flex items-center justify-between p-2.5 bg-stone-100/80 border border-stone-200/80 rounded-xl text-xs transition-all animate-fadeIn mb-1">
                    <label className="flex items-center gap-2 font-semibold text-stone-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={selectedProblemIds.length > 0 && selectedProblemIds.length === problems.filter(p => {
                          if ((p as any).problemType && (p as any).problemType !== 'ALGORITHM') return false;
                          if (searchProblemQuery && !p.title.toLowerCase().includes(searchProblemQuery.toLowerCase())) return false;
                          if (filterProblemCategory && p.category !== filterProblemCategory) return false;
                          if (filterProblemSubtopic && p.subtopic !== filterProblemSubtopic) return false;
                          return true;
                        }).length}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const filtered = problems.filter(p => {
                            if ((p as any).problemType && (p as any).problemType !== 'ALGORITHM') return false;
                            if (searchProblemQuery && !p.title.toLowerCase().includes(searchProblemQuery.toLowerCase())) return false;
                            if (filterProblemCategory && p.category !== filterProblemCategory) return false;
                            if (filterProblemSubtopic && p.subtopic !== filterProblemSubtopic) return false;
                            return true;
                          });
                          if (checked) {
                            setSelectedProblemIds(filtered.map(p => p.id));
                          } else {
                            setSelectedProblemIds([]);
                          }
                        }}
                        className="w-4 h-4 text-orange-500 focus:ring-orange-500 border-stone-300 rounded cursor-pointer"
                      />
                      Chọn tất cả
                    </label>
                    <button
                      onClick={handleBulkDeleteProblems}
                      disabled={selectedProblemIds.length === 0}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-all ${selectedProblemIds.length > 0
                        ? 'bg-red-500 hover:bg-red-600 text-white shadow-sm'
                        : 'bg-stone-200 text-stone-400 cursor-not-allowed'
                        }`}
                    >
                      <Trash2 className="w-3 h-3" />
                      Xóa ({selectedProblemIds.length})
                    </button>
                  </div>
                )}

                {problems
                  .filter(p => {
                    if ((p as any).problemType && (p as any).problemType !== 'ALGORITHM') return false;
                    if (searchProblemQuery && !p.title.toLowerCase().includes(searchProblemQuery.toLowerCase())) return false;
                    if (filterProblemCategory && p.category !== filterProblemCategory) return false;
                    if (filterProblemSubtopic && p.subtopic !== filterProblemSubtopic) return false;
                    return true;
                  })
                  .map((p) => {
                    const isSelected = selectedProblem?.id === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          if (isSelectionMode) {
                            toggleSelectProblem(p.id);
                          } else {
                            setSelectedProblem(p);
                            setProblemActiveTab('config');
                          }
                        }}
                        className={`w-full text-left p-3 rounded-xl border flex items-center justify-between transition-all cursor-pointer group ${isSelected
                          ? 'bg-orange-500/10 border-orange-500/20 text-orange-600 shadow-sm'
                          : 'bg-white/60 border-stone-200/60 hover:bg-stone-50 hover:border-stone-300 text-stone-600 hover:text-stone-900'
                          }`}
                      >
                        <div className="flex items-center flex-1 min-w-0 pr-2">
                          {isSelectionMode && (
                            <input
                              type="checkbox"
                              checked={selectedProblemIds.includes(p.id)}
                              onChange={(e) => {
                                e.stopPropagation();
                                toggleSelectProblem(p.id);
                              }}
                              className="mr-3 w-4 h-4 text-orange-500 focus:ring-orange-500 border-stone-300 rounded cursor-pointer shrink-0"
                            />
                          )}
                          <div className="space-y-0.5 overflow-hidden select-none min-w-0 flex-1">
                            <p className="font-semibold text-xs truncate leading-snug">{p.title}</p>
                            <p className="text-[9px] text-stone-500 font-mono">
                              {p.category || 'Chưa phân loại'} • {p.points !== undefined ? `${Number(p.points).toFixed(1)}★` : '1.0★'} • {p.timeLimitMs}ms
                            </p>
                          </div>
                        </div>
                        {!isSelectionMode && (
                          <div className="flex items-center gap-1 opacity-65 group-hover:opacity-100 transition-opacity shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenProblemEdit(p);
                              }}
                              className="p-0.5 hover:text-orange-500 rounded hover:bg-stone-100 cursor-pointer"
                            >
                              <Edit className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteProblem(p.id);
                              }}
                              className="p-0.5 hover:text-danger rounded hover:bg-stone-100 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                {isProblemsLoading && (
                  <div className="text-center py-6 text-xs text-stone-555 flex justify-center items-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                    Đang tải...
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col min-h-0 light-glass-card overflow-hidden shadow-sm">
              <div className="p-3.5 border-b border-stone-200/60 bg-white/40 flex items-center justify-between">
                <h3 className="font-bold text-xs tracking-wider text-stone-500 uppercase">
                  {currentMenu === 'icpc' ? 'Danh sách cuộc thi ICPC' : 'Danh sách cuộc thi Olympic'}
                </h3>
                <button
                  onClick={() => setIsSidebarCollapsed(true)}
                  className="p-1 hover:bg-stone-200/60 rounded text-stone-500 hover:text-stone-700 transition-all cursor-pointer"
                  title="Thu gọn danh sách"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-white/40 border-b border-stone-200/60 space-y-2">
                <input
                  type="text"
                  placeholder={
                    currentMenu === 'olympic'
                      ? 'Tìm tên cuộc thi hoặc người tạo...'
                      : 'Tìm tên cuộc thi...'
                  }
                  value={searchContestQuery}
                  onChange={(e) => setSearchContestQuery(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#fdfcf9] border border-stone-300 focus:border-orange-500 rounded-lg text-xs outline-none transition-all"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-stone-500 uppercase">Từ ngày</label>
                    <input
                      type="date"
                      value={filterStartDate}
                      onChange={(e) => setFilterStartDate(e.target.value)}
                      className="w-full px-1.5 py-1 bg-[#fdfcf9] border border-stone-300 rounded text-[10px] outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-stone-500 uppercase">Đến ngày</label>
                    <input
                      type="date"
                      value={filterEndDate}
                      onChange={(e) => setFilterEndDate(e.target.value)}
                      className="w-full px-1.5 py-1 bg-[#fdfcf9] border border-stone-300 rounded text-[10px] outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {(() => {
                  const filteredSidebarContests = contests.filter((c) => {
                    if (currentMenu === 'icpc') {
                      if (c.id === 'public-practice' || c.isOlympic) return false;
                    } else {
                      if (!canViewOlympicContest(c)) return false;
                    }

                    if (searchContestQuery) {
                      const q = searchContestQuery.toLowerCase().trim();
                      const matchTitle = c.title.toLowerCase().includes(q);
                      const matchCreator =
                        currentMenu === 'olympic' &&
                        Boolean(
                          c.creator?.name?.toLowerCase().includes(q) ||
                          c.creator?.email?.toLowerCase().includes(q)
                        );
                      if (!matchTitle && !matchCreator) {
                        return false;
                      }
                    }

                    if (filterStartDate) {
                      const filterStart = new Date(filterStartDate);
                      filterStart.setHours(0, 0, 0, 0);
                      const contestEnd = new Date(c.endTime);
                      if (contestEnd < filterStart) return false;
                    }

                    if (filterEndDate) {
                      const filterEnd = new Date(filterEndDate);
                      filterEnd.setHours(23, 59, 59, 999);
                      const contestStart = new Date(c.startTime);
                      if (contestStart > filterEnd) return false;
                    }

                    return true;
                  });

                  return (
                    <>
                      {filteredSidebarContests.slice(0, visibleContests).map((c) => {
                        const isSelected = selectedContest?.id === c.id;
                        const isAssignedViewOnly =
                          currentMenu === 'olympic' &&
                          user?.role !== 'ADMIN' &&
                          c.createdBy !== user?.id;
                        return (
                          <button
                            key={c.id}
                            onClick={() => {
                              setSelectedContest(c);
                              setSelectedProblem(null);
                              setVisibleSubmissions(25);
                            }}
                            className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between transition-all cursor-pointer group ${isSelected
                              ? 'bg-orange-500/10 border-orange-500/20 text-orange-600 shadow-sm'
                              : 'bg-white/60 border-stone-200/60 hover:bg-stone-50 hover:border-stone-300 text-stone-600 hover:text-stone-900'
                              }`}
                          >
                            <div className="space-y-1 select-none min-w-0 flex-1 pr-2">
                              <p className="font-semibold text-xs line-clamp-1 leading-snug">
                                {c.title}
                                {currentMenu === 'icpc' && c.createdBy === user?.id ? ' (tôi)' : ''}
                              </p>
                              {currentMenu === 'olympic' && (
                                <p className="text-[10.5px] text-stone-600 font-medium flex items-center gap-1 line-clamp-1">
                                  <User className="w-3 h-3 text-orange-500 shrink-0" />
                                  <span className="truncate">
                                    Người tạo:{' '}
                                    <strong className="font-semibold text-stone-800">
                                      {c.creator?.name || c.creator?.email || (c.createdBy === user?.id ? user?.name : 'Không xác định')}
                                    </strong>
                                    {c.createdBy === user?.id ? ' (Tôi)' : ''}
                                  </span>
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-[10px] text-stone-500 font-mono flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                                  {new Date(c.startTime).toLocaleDateString()}
                                </p>
                                {isAssignedViewOnly && (
                                  <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                    <Eye className="w-2.5 h-2.5" />
                                    Chỉ xem
                                  </span>
                                )}
                              </div>
                            </div>

                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider shrink-0 ${c.status === 'ACTIVE'
                              ? 'text-emerald-850 border-emerald-250 bg-emerald-100 animate-pulse'
                              : c.status === 'PENDING'
                                ? 'text-amber-800 border-amber-250 bg-amber-100'
                                : 'text-stone-555 border-stone-200 bg-stone-50'
                              }`}>
                              {c.status}
                            </span>
                          </button>
                        );
                      })}

                      {!isLoading && currentMenu === 'olympic' && filteredSidebarContests.length === 0 && (
                        <div className="text-center py-8 px-3 text-xs text-stone-500 bg-stone-50/70 border border-dashed border-stone-200 rounded-xl">
                          {searchContestQuery || filterStartDate || filterEndDate
                            ? 'Không tìm thấy cuộc thi Olympic nào phù hợp bộ lọc.'
                            : user?.role === 'ADMIN'
                              ? 'Chưa có cuộc thi Olympic nào trên hệ thống.'
                              : 'Chưa có cuộc thi Olympic nào do bạn tạo hoặc được cấp quyền xem.'}
                        </div>
                      )}

                      {filteredSidebarContests.length > visibleContests && (
                        <button
                          onClick={() => setVisibleContests((prev) => prev + 8)}
                          className="w-full py-2 bg-stone-50 border border-stone-200 hover:bg-stone-100 text-stone-600 hover:text-stone-900 rounded-xl text-[10px] font-bold transition-all uppercase tracking-wider select-none shrink-0 cursor-pointer text-center"
                        >
                          Xem thêm cuộc thi (+8)
                        </button>
                      )}
                    </>
                  );
                })()}

                {isLoading && (
                  <div className="text-center py-6 text-xs text-stone-555 flex justify-center items-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                    Đang tải...
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <section className={`${isSidebarCollapsed ? 'md:col-span-4' : 'md:col-span-3'} h-full flex flex-col gap-4 overflow-hidden`}>
          {currentMenu === 'problems' ? (
            selectedProblem ? (
              <div className="h-full flex flex-col light-glass-card p-5 overflow-hidden shadow-sm">
                <div className="border-b border-stone-200/60 pb-3 flex-shrink-0">
                  <div className="flex justify-between items-start gap-4">
                    <h3 className="font-extrabold text-sm text-stone-900">
                      CHI TIẾT BÀI TẬP: {selectedProblem.title.toUpperCase()}
                    </h3>
                    <span className="text-[10px] font-mono text-stone-500 bg-white px-2.5 py-1 rounded-full border border-stone-200">
                      Giới hạn: {selectedProblem.timeLimitMs}ms / {selectedProblem.memoryLimitMb}MB
                    </span>
                  </div>

                  <div className="flex gap-2 border-b border-stone-200/50 pb-1.5 flex-shrink-0 select-none mt-3">
                    {[
                      { id: 'config', label: '⚙️ Cấu hình', count: testcases.length + subtasks.length > 0 ? `${subtasks.length} Subtask / ${testcases.length} TC` : undefined },
                      { id: 'submissions', label: '📤 Lịch sử nộp bài', count: problemSubmissions.length },
                      { id: 'stats', label: '📊 Thống kê hiệu suất' },
                    ].map(tab => {
                      const isAct = problemActiveTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => setProblemActiveTab(tab.id as any)}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${isAct
                            ? 'bg-orange-500 border-orange-500/20 text-white shadow-md shadow-orange-500/10'
                            : 'bg-white/60 border-stone-200/60 hover:bg-stone-50 hover:border-stone-300 text-stone-600 hover:text-stone-900 shadow-sm'
                            }`}
                        >
                          <span>{tab.label}</span>
                          {tab.count !== undefined && (
                            <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-mono font-bold border ${isAct
                              ? 'bg-white/25 text-white border-transparent'
                              : 'bg-stone-100 text-stone-500 border-stone-200/40'
                              }`}>
                              {tab.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedProblem.category && (
                    <div className="mt-1.5">
                      <span className="px-2 py-0.5 bg-orange-100 border border-orange-200 text-orange-700 rounded-md font-semibold text-[10px]">
                        Chủ đề: {selectedProblem.category}
                      </span>
                    </div>
                  )}
                  <p className="text-[11px] text-stone-600 mt-2 line-clamp-2 leading-relaxed font-sans font-medium whitespace-pre-wrap">
                    {selectedProblem.description}
                  </p>
                </div>

                {problemActiveTab === 'config' && (
                  <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-3 gap-5 mt-4">
                    <div className="lg:col-span-1 flex flex-col overflow-hidden border-r border-stone-200/60 pr-5">
                      <div className="flex justify-between items-center mb-3 flex-shrink-0">
                        <h4 className="font-bold text-xs text-stone-500 tracking-wider uppercase">SUBTASKS ({subtasks.length})</h4>
                        <button
                          onClick={handleOpenSubtaskCreate}
                          className="flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-lg text-[9px] font-bold cursor-pointer transition-all shadow-sm"
                        >
                          <Plus className="w-2.5 h-2.5 text-stone-500" />
                          THÊM SUBTASK
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto space-y-2.5 border border-stone-200/60 rounded-xl p-3 bg-stone-50/30">
                        {subtasks.map((sub) => (
                          <div key={sub.id} className="p-3 bg-white border border-stone-200/80 rounded-xl hover:border-orange-500/50 transition-all flex flex-col gap-1.5 shadow-sm group">
                            <div className="flex justify-between items-start">
                              <span className="text-[10px] bg-orange-100 border border-orange-200 text-orange-850 px-1.5 py-0.5 rounded font-bold">
                                Subtask #{sub.subtaskNum}
                              </span>
                              <span className="text-[10px] text-stone-600 font-bold bg-stone-100 border border-stone-200/85 px-1.5 py-0.5 rounded">
                                {sub.points} điểm
                              </span>
                            </div>
                            {sub.name && (
                              <p className="text-[10px] text-stone-500 font-sans font-semibold italic truncate">
                                {sub.name}
                              </p>
                            )}
                            <div className="flex justify-between items-center mt-1 border-t border-stone-100 pt-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <span className="text-[9px] text-stone-400 font-mono">
                                {testcases.filter(tc => tc.subtaskId === sub.id).length} testcases
                              </span>
                              <div className="flex gap-1">
                                <button
                                  onClick={() => handleOpenSubtaskEdit(sub)}
                                  className="p-0.5 hover:text-orange-500 rounded hover:bg-stone-100 cursor-pointer"
                                >
                                  <Edit className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => handleDeleteSubtask(sub.id)}
                                  className="p-0.5 hover:text-danger rounded hover:bg-stone-100 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}

                        {isSubtasksLoading && (
                          <div className="text-center py-6 text-stone-500 font-sans text-xs">
                            <Loader2 className="w-4 h-4 animate-spin text-orange-500 mx-auto mb-1" />
                            Đang tải subtasks...
                          </div>
                        )}

                        {subtasks.length === 0 && !isSubtasksLoading && (
                          <div className="text-center py-10 text-stone-400 italic font-sans text-xs select-none">
                            Chưa cấu hình Subtask.
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-2 flex flex-col overflow-hidden">
                      <div className="flex justify-between items-center mb-3 flex-shrink-0">
                        <h4 className="font-bold text-xs text-stone-500 tracking-wider uppercase">DỮ LIỆU TESTCASES ({testcases.length})</h4>
                        <button
                          onClick={handleOpenTestcaseCreate}
                          className="flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-lg text-[10px] font-bold cursor-pointer transition-all shadow-sm"
                        >
                          <Plus className="w-3 h-3 text-stone-500" />
                          THÊM TESTCASE
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto border border-stone-200/60 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-stone-50 text-[10px] text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200">
                              <th className="teacher-sticky-header p-3">Mã TC</th>
                              <th className="teacher-sticky-header p-3">Subtask</th>
                              <th className="teacher-sticky-header p-3">Đầu vào (Input Preview)</th>
                              <th className="teacher-sticky-header p-3">Đầu ra (Expected Output Preview)</th>
                              <th className="teacher-sticky-header p-3 text-center">Mẫu (Sample)</th>
                              <th className="teacher-sticky-header p-3 text-right">Thao tác</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-200/50 font-mono text-[11px]">
                            {testcases.map((tc, index) => (
                              <tr key={tc.id} className="hover:bg-orange-500/5 text-stone-700">
                                <td className="p-3 font-semibold text-stone-500">TC #{index + 1}</td>
                                <td className="p-3">
                                  {tc.isSample ? (
                                    <span className="text-[9px] text-stone-400 font-sans italic">-</span>
                                  ) : (
                                    (() => {
                                      const sub = subtasks.find(s => s.id === tc.subtaskId);
                                      return sub ? (
                                        <span className="text-[9px] bg-orange-100 border border-orange-200 text-orange-800 px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                                          Subtask #{sub.subtaskNum}
                                        </span>
                                      ) : (
                                        <span className="text-[9px] bg-stone-100 text-stone-400 px-1.5 py-0.5 border border-stone-200/50 rounded font-semibold italic">
                                          Chưa gán
                                        </span>
                                      );
                                    })()
                                  )}
                                </td>
                                <td className="p-3 max-w-xs truncate">{tc.input || '(Trống)'}</td>
                                <td className="p-3 max-w-xs truncate">{tc.expectedOutput || '(Trống)'}</td>
                                <td className="p-3 text-center">
                                  {tc.isSample ? (
                                    <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-250 font-bold">YES</span>
                                  ) : (
                                    <span className="text-[9px] bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded border border-stone-200/60 font-bold">NO</span>
                                  )}
                                </td>
                                <td className="p-3 text-right space-x-1 flex justify-end">
                                  <button
                                    onClick={() => handleOpenTestcaseEdit(tc)}
                                    className="p-1 hover:text-orange-500 rounded hover:bg-stone-100 cursor-pointer"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteTestcase(tc.id)}
                                    className="p-1 hover:text-danger rounded hover:bg-stone-100 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}

                            {isTestcasesLoading && (
                              <tr>
                                <td colSpan={6} className="text-center py-6 text-stone-500 font-sans text-xs">
                                  <Loader2 className="w-4 h-4 animate-spin text-orange-500 mx-auto mb-1" />
                                  Đang tải testcases...
                                </td>
                              </tr>
                            )}
                            {testcases.length === 0 && !isTestcasesLoading && (
                              <tr>
                                <td colSpan={6} className="text-center py-10 text-stone-400 italic font-sans text-xs">
                                  Bài toán này chưa được cấu hình Testcase chấm thi.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {problemActiveTab === 'submissions' && (
                  <div className="flex-1 overflow-hidden flex flex-col mt-4">
                    <div className="flex items-center justify-between mb-3.5 flex-shrink-0 select-none">
                      <h4 className="font-bold text-xs text-stone-500 tracking-wider uppercase">Bài nộp từ học sinh ({problemSubmissions.length})</h4>
                      <button
                        onClick={() => fetchProblemSubmissions(selectedProblem.id)}
                        disabled={isProblemSubmissionsLoading}
                        className="flex items-center gap-1.5 px-2 py-1 border border-stone-200 hover:bg-stone-50 rounded-md text-[10px] text-stone-600 cursor-pointer bg-white transition-all shadow-sm"
                      >
                        <RefreshCcw className={`w-3 h-3 text-orange-500 ${isProblemSubmissionsLoading ? 'animate-spin' : ''}`} />
                        LÀM MỚI BẢNG
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto border border-stone-200/60 rounded-xl bg-white shadow-sm">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-stone-50 text-[10px] text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200">
                            <th className="teacher-sticky-header p-3">STT</th>
                            <th className="teacher-sticky-header p-3">Học sinh (ID)</th>
                            <th className="teacher-sticky-header p-3 text-center">Kết quả</th>
                            <th className="teacher-sticky-header p-3 text-center">Thời gian chạy</th>
                            <th className="teacher-sticky-header p-3 text-center">Bộ nhớ</th>
                            <th className="teacher-sticky-header p-3 text-center">Ngôn ngữ</th>
                            <th className="teacher-sticky-header p-3 text-center">Thời gian nộp</th>
                            <th className="teacher-sticky-header p-3 text-right">Xem code</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-200/50 font-sans text-stone-750">
                          {problemSubmissions.map((sub, index) => {
                            const isSuccess = sub.result?.success;
                            const verdict = sub.result?.verdict || 'PENDING';
                            const formattedTime = new Date(sub.createdAt).toLocaleString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                              day: '2-digit',
                              month: '2-digit',
                            });
                            return (
                              <tr key={sub.id} className="hover:bg-orange-500/5 transition-colors">
                                <td className="p-3 font-semibold text-stone-500 font-mono">#{problemSubmissions.length - index}</td>
                                <td className="p-3">
                                  <div className="flex flex-col">
                                    <span className="font-bold text-stone-900">{sub.student?.name}</span>
                                    <span className="text-[10px] text-stone-400 font-mono font-bold mt-0.5">ID: {sub.student?.sbd || 'CHƯA CÓ'}</span>
                                  </div>
                                </td>
                                <td className="p-3 text-center">
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${isSuccess
                                    ? 'text-emerald-850 border-emerald-250 bg-emerald-50'
                                    : verdict === 'PENDING' || verdict === 'JUDGING'
                                      ? 'text-amber-800 border-amber-250 bg-amber-50 animate-pulse'
                                      : 'text-red-750 border-red-200 bg-red-50'
                                    }`}>
                                    {getVerdictLabel(verdict)}
                                  </span>
                                </td>
                                <td className="p-3 text-center font-mono font-semibold">
                                  {sub.result?.runtimeMs !== undefined ? `${sub.result.runtimeMs} ms` : '-'}
                                </td>
                                <td className="p-3 text-center font-mono font-semibold">
                                  {sub.result?.memoryKb !== undefined ? `${(sub.result.memoryKb / 1024).toFixed(2)} MB` : '-'}
                                </td>
                                <td className="p-3 text-center font-mono text-[11px]">
                                  {getLanguageLabel(sub.language)}
                                </td>
                                <td className="p-3 text-center font-mono text-stone-500 text-[10.5px]">
                                  {formattedTime}
                                </td>
                                <td className="p-3 text-right">
                                  <button
                                    onClick={() => handleInspectSubmission(sub)}
                                    className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-600 hover:text-stone-900 rounded-lg text-[10px] font-bold border border-stone-250 transition-all cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Code className="w-3.5 h-3.5" />
                                    Xem code
                                  </button>
                                </td>
                              </tr>
                            );
                          })}

                          {isProblemSubmissionsLoading && (
                            <tr>
                              <td colSpan={8} className="text-center py-10 text-stone-500 font-sans text-xs">
                                <Loader2 className="w-5 h-5 animate-spin text-orange-500 mx-auto mb-1.5" />
                                Đang tải danh sách bài nộp...
                              </td>
                            </tr>
                          )}

                          {problemSubmissions.length === 0 && !isProblemSubmissionsLoading && (
                            <tr>
                              <td colSpan={8} className="text-center py-12 text-stone-400 italic font-sans text-xs">
                                Chưa có học sinh nào nộp bài giải cho bài tập này.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {problemActiveTab === 'stats' && (
                  <div className="flex-1 overflow-y-auto mt-4 space-y-5 pr-1 select-none">
                    {isProblemSubmissionsLoading ? (
                      <div className="text-center py-20 text-stone-500 font-sans text-xs">
                        <Loader2 className="w-5 h-5 animate-spin text-orange-500 mx-auto mb-1.5" />
                        Đang phân tích số liệu thống kê...
                      </div>
                    ) : problemSubmissions.length === 0 ? (
                      <div className="text-center py-16 text-stone-400 italic font-sans text-xs bg-white border border-stone-200/60 rounded-2xl shadow-sm">
                        Chưa có dữ liệu bài nộp để thống kê hiệu suất.
                      </div>
                    ) : (
                      (() => {
                        const totalSubs = problemSubmissions.length;
                        const studentIds = problemSubmissions.map(s => s.student?.id).filter(Boolean);
                        const uniqueStudents = new Set(studentIds).size;

                        const solvedStudentIds = problemSubmissions
                          .filter(s => s.result?.success)
                          .map(s => s.student?.id)
                          .filter(Boolean);
                        const uniqueSolved = new Set(solvedStudentIds).size;
                        const successRate = uniqueStudents > 0 ? ((uniqueSolved / uniqueStudents) * 100).toFixed(1) : '0.0';

                        const verdicts: Record<string, number> = {};
                        problemSubmissions.forEach(sub => {
                          const v = getVerdictLabel(sub.result?.verdict || 'PENDING');
                          verdicts[v] = (verdicts[v] || 0) + 1;
                        });

                        const languages: Record<string, number> = {};
                        problemSubmissions.forEach(sub => {
                          const l = getLanguageLabel(sub.language);
                          languages[l] = (languages[l] || 0) + 1;
                        });

                        return (
                          <div className="space-y-5 font-sans">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              <div className="bg-white border border-stone-200/85 p-4 rounded-2xl shadow-sm flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                                  <Award className="w-5 h-5 text-orange-500" />
                                </div>
                                <div>
                                  <span className="text-[10px] text-stone-400 font-bold uppercase block">Hoàn thành bài tập</span>
                                  <p className="text-sm font-extrabold text-stone-900 mt-0.5">
                                    <strong className="text-base text-emerald-600 font-black">{uniqueSolved}</strong> / {uniqueStudents} học sinh
                                  </p>
                                </div>
                              </div>

                              <div className="bg-white border border-stone-200/85 p-4 rounded-2xl shadow-sm flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                                  <RefreshCcw className="w-5 h-5 text-orange-500" />
                                </div>
                                <div>
                                  <span className="text-[10px] text-stone-400 font-bold uppercase block">Tổng lượt nộp bài</span>
                                  <p className="text-sm font-extrabold text-stone-900 mt-0.5">
                                    <strong className="text-base text-orange-600 font-black">{totalSubs}</strong> lần nộp bài
                                  </p>
                                </div>
                              </div>

                              <div className="bg-white border border-stone-200/85 p-4 rounded-2xl shadow-sm flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                                  <CheckCircle2 className="w-5 h-5 text-orange-500" />
                                </div>
                                <div>
                                  <span className="text-[10px] text-stone-400 font-bold uppercase block">Tỷ lệ học sinh giải được</span>
                                  <p className="text-sm font-extrabold text-stone-900 mt-0.5">
                                    <strong className="text-base text-emerald-600 font-black">{successRate}%</strong> thành công
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                              <div className="bg-white border border-stone-200 p-5 rounded-2xl shadow-sm space-y-4">
                                <h5 className="font-extrabold text-xs text-stone-500 uppercase tracking-wider border-b border-stone-100 pb-2">Phân bố kết quả kiểm thử (Verdicts)</h5>
                                <div className="space-y-3">
                                  {Object.entries(verdicts)
                                    .sort((a, b) => b[1] - a[1])
                                    .map(([verdict, count]) => {
                                      const percent = totalSubs > 0 ? (count / totalSubs) * 100 : 0;
                                      let colorClass = 'bg-stone-500';
                                      let textClass = 'text-stone-700 bg-stone-100 border-stone-200';
                                      if (verdict === 'AC') {
                                        colorClass = 'bg-emerald-500';
                                        textClass = 'text-emerald-700 bg-emerald-50 border-emerald-250';
                                      } else if (verdict === 'WA') {
                                        colorClass = 'bg-red-500';
                                        textClass = 'text-red-750 bg-red-50 border-red-200';
                                      } else if (verdict === 'TLE' || verdict === 'MLE') {
                                        colorClass = 'bg-amber-500';
                                        textClass = 'text-amber-800 bg-amber-50 border-amber-250';
                                      }
                                      return (
                                        <div key={verdict} className="space-y-1">
                                          <div className="flex justify-between items-center text-xs">
                                            <span className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded border uppercase font-mono ${textClass}`}>
                                              {verdict}
                                            </span>
                                            <span className="font-semibold text-stone-500">
                                              {count} lần ({percent.toFixed(0)}%)
                                            </span>
                                          </div>
                                          <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                                            <div className={`h-full ${colorClass} rounded-full`} style={{ width: `${percent}%` }} />
                                          </div>
                                        </div>
                                      );
                                    })}
                                </div>
                              </div>

                              <div className="bg-white border border-stone-200 p-5 rounded-2xl shadow-sm space-y-4">
                                <h5 className="font-extrabold text-xs text-stone-500 uppercase tracking-wider border-b border-stone-100 pb-2">Ngôn ngữ lập trình được sử dụng</h5>
                                <div className="space-y-3">
                                  {Object.entries(languages)
                                    .sort((a, b) => b[1] - a[1])
                                    .map(([lang, count]) => {
                                      const percent = totalSubs > 0 ? (count / totalSubs) * 100 : 0;
                                      return (
                                        <div key={lang} className="space-y-1">
                                          <div className="flex justify-between items-center text-xs">
                                            <span className="font-bold text-stone-750">{lang}</span>
                                            <span className="font-semibold text-stone-500">
                                              {count} lần ({percent.toFixed(0)}%)
                                            </span>
                                          </div>
                                          <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-orange-500 rounded-full" style={{ width: `${percent}%` }} />
                                          </div>
                                        </div>
                                      );
                                    })}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full flex flex-col light-glass-card p-5 overflow-hidden shadow-sm">
                <div className="border-b border-stone-200/60 pb-3 flex-shrink-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-extrabold text-sm text-stone-900 uppercase">
                      THỐNG KÊ TỔNG QUAN HỆ THỐNG LUYỆN TẬP
                    </h3>
                    <p className="text-[10px] text-stone-500 mt-0.5">
                      Thống kê toàn bộ dữ liệu luyện tập công khai (Practice) của học sinh.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] font-bold text-stone-400 uppercase">Từ</span>
                        <input
                          type="date"
                          value={filterStartDate}
                          onChange={(e) => setFilterStartDate(e.target.value)}
                          className="px-2 py-1 border border-stone-200 rounded-md text-[10px] text-stone-600 outline-none focus:border-orange-500 bg-white font-semibold"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] font-bold text-stone-400 uppercase">Đến</span>
                        <input
                          type="date"
                          value={filterEndDate}
                          onChange={(e) => setFilterEndDate(e.target.value)}
                          className="px-2 py-1 border border-stone-200 rounded-md text-[10px] text-stone-600 outline-none focus:border-orange-500 bg-white font-semibold"
                        />
                      </div>
                      {(filterStartDate || filterEndDate) && (
                        <button
                          onClick={() => {
                            setFilterStartDate('');
                            setFilterEndDate('');
                          }}
                          className="text-[9px] font-bold text-red-500 hover:underline cursor-pointer border-none bg-transparent"
                        >
                          XÓA LỌC
                        </button>
                      )}
                    </div>

                    <button
                      onClick={fetchAllPracticeSubmissions}
                      disabled={isAllPracticeSubmissionsLoading}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 border border-stone-200 hover:bg-stone-50 rounded-md text-[10px] text-stone-600 cursor-pointer bg-white transition-all shadow-sm font-bold"
                    >
                      <RefreshCcw className={`w-3 h-3 text-orange-500 ${isAllPracticeSubmissionsLoading ? 'animate-spin' : ''}`} />
                      LÀM MỚI DỮ LIỆU
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto mt-4 space-y-5 pr-1 select-none">
                  {isAllPracticeSubmissionsLoading ? (
                    <div className="text-center py-20 text-stone-500 font-sans text-xs">
                      <Loader2 className="w-5 h-5 animate-spin text-orange-500 mx-auto mb-1.5" />
                      Đang tải dữ liệu tổng quan...
                    </div>
                  ) : (
                    (() => {
                      const filteredSubmissionsByDate = allPracticeSubmissions.filter(s => {
                        const date = new Date(s.createdAt);
                        if (filterStartDate && date < new Date(filterStartDate)) return false;
                        if (filterEndDate) {
                          const endLimit = new Date(filterEndDate);
                          endLimit.setHours(23, 59, 59, 999);
                          if (date > endLimit) return false;
                        }
                        return true;
                      });

                      const totalSubs = filteredSubmissionsByDate.length;
                      const studentIds = filteredSubmissionsByDate.map(s => s.student?.id).filter(Boolean);
                      const uniqueStudents = new Set(studentIds).size;

                      const solvedStudentIds = filteredSubmissionsByDate
                        .filter(s => s.result?.success)
                        .map(s => s.student?.id)
                        .filter(Boolean);
                      const uniqueSolved = new Set(solvedStudentIds).size;

                      const acCount = filteredSubmissionsByDate.filter(s => s.result?.success).length;
                      const successRate = totalSubs > 0 ? ((acCount / totalSubs) * 100).toFixed(1) : '0.0';

                      const verdicts: Record<string, number> = {};
                      filteredSubmissionsByDate.forEach(sub => {
                        const v = getVerdictLabel(sub.result?.verdict || 'PENDING');
                        verdicts[v] = (verdicts[v] || 0) + 1;
                      });

                      const languages: Record<string, number> = {};
                      filteredSubmissionsByDate.forEach(sub => {
                        const l = getLanguageLabel(sub.language);
                        languages[l] = (languages[l] || 0) + 1;
                      });

                      const filteredProbs = problems.filter(prob => {
                        const matchesSearch = prob.title.toLowerCase().includes(searchProblemQuery.toLowerCase());
                        const matchesCategory = !filterProblemCategory || prob.category === filterProblemCategory;
                        return matchesSearch && matchesCategory;
                      });

                      const problemStats = filteredProbs.map(prob => {
                        const probSubs = filteredSubmissionsByDate.filter(s => s.problemId === prob.id);
                        const totalProbSubs = probSubs.length;
                        const acProbSubs = probSubs.filter(s => s.result?.success);
                        const acProbCount = acProbSubs.length;
                        const probSuccessRate = totalProbSubs > 0 ? ((acProbCount / totalProbSubs) * 100).toFixed(1) : '0.0';

                        const distinctAttempted = new Set(probSubs.map(s => s.student?.id).filter(Boolean)).size;
                        const distinctSolved = new Set(acProbSubs.map(s => s.student?.id).filter(Boolean)).size;

                        const solvedRuntimes = acProbSubs.map(s => s.result?.runtimeMs).filter(t => t !== undefined);
                        const avgRuntime = solvedRuntimes.length > 0
                          ? Math.round(solvedRuntimes.reduce((a, b) => a + b, 0) / solvedRuntimes.length)
                          : 0;

                        return {
                          ...prob,
                          totalSubs: totalProbSubs,
                          acCount: acProbCount,
                          successRate: probSuccessRate,
                          distinctAttempted,
                          distinctSolved,
                          avgRuntime,
                        };
                      });

                      const sortedProblemStats = [...problemStats].sort((a, b) => {
                        let aVal = (a as any)[problemSortField];
                        let bVal = (b as any)[problemSortField];

                        if (problemSortField === 'successRate') {
                          aVal = parseFloat(a.successRate);
                          bVal = parseFloat(b.successRate);
                        } else if (problemSortField === 'title') {
                          aVal = a.title.toLowerCase();
                          bVal = b.title.toLowerCase();
                        } else if (problemSortField === 'category') {
                          aVal = (a.category || '').toLowerCase();
                          bVal = (b.category || '').toLowerCase();
                        }

                        if (aVal === undefined || aVal === null) return 1;
                        if (bVal === undefined || bVal === null) return -1;

                        if (aVal < bVal) return problemSortOrder === 'asc' ? -1 : 1;
                        if (aVal > bVal) return problemSortOrder === 'asc' ? 1 : -1;
                        return 0;
                      });

                      return (
                        <div className="space-y-5 font-sans">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="bg-white border border-stone-200/85 p-4 rounded-2xl shadow-sm flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                                <BookOpen className="w-5 h-5 text-orange-500" />
                              </div>
                              <div>
                                <span className="text-[10px] text-stone-400 font-bold uppercase block">Tổng số bài tập</span>
                                <p className="text-base font-extrabold text-stone-900 mt-0.5">
                                  {problems.length} <span className="text-[10px] text-stone-500 font-medium">bài</span>
                                </p>
                              </div>
                            </div>

                            <div className="bg-white border border-stone-200/85 p-4 rounded-2xl shadow-sm flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                                <RefreshCcw className="w-5 h-5 text-orange-500" />
                              </div>
                              <div>
                                <span className="text-[10px] text-stone-400 font-bold uppercase block">Tổng lượt nộp bài</span>
                                <p className="text-base font-extrabold text-stone-900 mt-0.5">
                                  {totalSubs} <span className="text-[10px] text-stone-500 font-medium">lượt</span>
                                </p>
                              </div>
                            </div>

                            <div className="bg-white border border-stone-200/85 p-4 rounded-2xl shadow-sm flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                                <Laptop className="w-5 h-5 text-orange-500" />
                              </div>
                              <div>
                                <span className="text-[10px] text-stone-400 font-bold uppercase block">Học sinh tham gia</span>
                                <p className="text-base font-extrabold text-stone-900 mt-0.5">
                                  {uniqueStudents} <span className="text-[10px] text-stone-500 font-medium">học sinh ({uniqueSolved} đã giải AC)</span>
                                </p>
                              </div>
                            </div>

                            <div className="bg-white border border-stone-200/85 p-4 rounded-2xl shadow-sm flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                                <CheckCircle2 className="w-5 h-5 text-orange-500" />
                              </div>
                              <div>
                                <span className="text-[10px] text-stone-400 font-bold uppercase block">Tỷ lệ nộp AC</span>
                                <p className="text-base font-extrabold text-stone-900 mt-0.5">
                                  {successRate}% <span className="text-[10px] text-stone-500 font-medium">chính xác</span>
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-5 mb-5">
                            <LineChart
                              title="Nhịp độ luyện tập"
                              data={(() => {
                                const start = filterStartDate ? new Date(filterStartDate) : new Date(Date.now() - 13 * 24 * 60 * 60 * 1000);
                                const end = filterEndDate ? new Date(filterEndDate) : new Date();
                                start.setHours(0, 0, 0, 0);
                                end.setHours(23, 59, 59, 999);
                                const trend: { label: string; value: number }[] = [];
                                const diffDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)));
                                const step = Math.max(1, Math.ceil(diffDays / 15));
                                for (let i = 0; i < diffDays; i += step) {
                                  const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
                                  const dateStr = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
                                  const dayCount = filteredSubmissionsByDate.filter(s => {
                                    const subDate = new Date(s.createdAt);
                                    if (step === 1) return subDate.toDateString() === d.toDateString();
                                    const endStepDate = new Date(d.getTime() + step * 24 * 60 * 60 * 1000);
                                    return subDate >= d && subDate < endStepDate;
                                  }).length;
                                  trend.push({ label: dateStr, value: dayCount });
                                }
                                return trend;
                              })()}
                              isLoading={isAllPracticeSubmissionsLoading}
                              dataSource="real"
                              yAxisLabel="Lượt nộp"
                            />
                          </div>

                          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mb-5">
                            <div className="bg-white border border-stone-200 p-5 rounded-2xl shadow-sm flex flex-col h-[360px] transition-shadow hover:shadow-md">
                              <div className="flex justify-between items-center border-b border-stone-100 pb-2 shrink-0">
                                <div>
                                  <h5 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider">Phân bố kết quả chấm</h5>
                                  <p className="text-[8.5px] text-stone-400 font-bold uppercase mt-0.5">Verdict Distribution</p>
                                </div>
                                <span className="text-[10px] bg-orange-50 text-orange-600 px-2.5 py-0.5 rounded-full font-bold">
                                  {totalSubs} lượt nộp
                                </span>
                              </div>

                              <div className="flex-1 overflow-y-auto space-y-3.5 mt-4 pr-1 scrollbar-thin flex flex-col justify-center">
                                {totalSubs === 0 ? (
                                  <div className="h-full flex items-center justify-center text-stone-400 text-xs italic">
                                    Chưa có dữ liệu kết quả chấm
                                  </div>
                                ) : (
                                  (() => {
                                    const verdictItems = [
                                      { key: 'AC', label: 'Accepted', color: '#10b981', bgClass: 'bg-emerald-50 border-emerald-200 text-emerald-700', count: filteredSubmissionsByDate.filter(s => getVerdictLabel(s.result?.verdict || '') === 'AC').length },
                                      { key: 'WA', label: 'Wrong Answer', color: '#ef4444', bgClass: 'bg-red-50 border-red-200 text-red-700', count: filteredSubmissionsByDate.filter(s => getVerdictLabel(s.result?.verdict || '') === 'WA').length },
                                      { key: 'TLE', label: 'Time Limit Exceeded', color: '#f59e0b', bgClass: 'bg-amber-50 border-amber-200 text-amber-700', count: filteredSubmissionsByDate.filter(s => getVerdictLabel(s.result?.verdict || '') === 'TLE').length },
                                      { key: 'MLE', label: 'Memory Limit', color: '#06b6d4', bgClass: 'bg-cyan-50 border-cyan-200 text-cyan-700', count: filteredSubmissionsByDate.filter(s => getVerdictLabel(s.result?.verdict || '') === 'MLE').length },
                                      { key: 'RE', label: 'Runtime Error', color: '#6366f1', bgClass: 'bg-indigo-50 border-indigo-200 text-indigo-700', count: filteredSubmissionsByDate.filter(s => { const v = getVerdictLabel(s.result?.verdict || ''); return v === 'RE' || v === 'RTE' || v === 'RUNTIME_ERROR'; }).length },
                                      { key: 'CE', label: 'Compile Error', color: '#a855f7', bgClass: 'bg-purple-50 border-purple-200 text-purple-700', count: filteredSubmissionsByDate.filter(s => getVerdictLabel(s.result?.verdict || '') === 'CE').length },
                                    ].filter(v => v.count > 0);

                                    return verdictItems.map(v => {
                                      const pct = totalSubs > 0 ? (v.count / totalSubs) * 100 : 0;
                                      return (
                                        <div key={v.key} className="space-y-1.5 hover:bg-stone-50/70 p-1.5 rounded-lg border border-transparent hover:border-stone-100 transition-all">
                                          <div className="flex justify-between items-center">
                                            <div className="flex items-center gap-2">
                                              <span className={`text-[11px] font-extrabold px-1.5 py-0.5 rounded border uppercase font-mono ${v.bgClass}`}>
                                                {v.key}
                                              </span>
                                              <span className="text-[12px] font-semibold text-stone-500">{v.label}</span>
                                            </div>
                                            <span className="text-[12px] font-bold text-stone-700 font-mono">
                                              {v.count} <span className="text-stone-400">({pct.toFixed(1)}%)</span>
                                            </span>
                                          </div>
                                          <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                                            <div
                                              className="h-full rounded-full transition-all duration-550"
                                              style={{ width: `${pct}%`, backgroundColor: v.color }}
                                            />
                                          </div>
                                        </div>
                                      );
                                    });
                                  })()
                                )}
                              </div>
                            </div>

                            <PieChart
                              title="Ngôn ngữ sử dụng (Languages)"
                              containerHeight="h-[360px]"
                              legendFontSize="text-[14px]"
                              data={{ ac: 0, wa: 0, tle: 0, mle: 0, re: 0, ce: 0, total: totalSubs }}
                              customSegments={(() => {
                                const langColors: Record<string, string> = {
                                  'c++': '#3b82f6', 'cpp': '#3b82f6', 'c++ (g++)': '#3b82f6',
                                  'python': '#f59e0b', 'python3': '#f59e0b', 'python (pypy3)': '#f59e0b',
                                  'java': '#ef4444', 'java (jdk)': '#ef4444',
                                  'javascript': '#a855f7', 'js': '#a855f7',
                                  'c': '#06b6d4', 'c (gcc)': '#06b6d4',
                                  'go': '#10b981', 'rust': '#f97316', 'kotlin': '#8b5cf6',
                                };
                                const fallbackColors = ['#6366f1', '#ec4899', '#14b8a6', '#84cc16', '#d946ef', '#0ea5e9'];
                                let colorIdx = 0;
                                return Object.entries(languages)
                                  .sort((a, b) => (b[1] as number) - (a[1] as number))
                                  .map(([lang, count]) => ({
                                    key: lang.toUpperCase(),
                                    name: lang,
                                    value: count as number,
                                    color: langColors[lang.toLowerCase()] || fallbackColors[colorIdx++ % fallbackColors.length],
                                  }));
                              })()}
                              isLoading={isAllPracticeSubmissionsLoading}
                              dataSource="real"
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-5 mb-5">
                            <RadarChart
                              title="Phân bố theo chủ đề (Topics)"
                              data={(() => {
                                const topicStats: Record<string, { total: number; ac: number }> = {};
                                filteredProbs.forEach(prob => {
                                  const topic = prob.category || 'arrays';
                                  const probSubs = filteredSubmissionsByDate.filter(s => s.problemId === prob.id);
                                  const acSubs = probSubs.filter(s => s.result?.success);
                                  if (!topicStats[topic]) topicStats[topic] = { total: 0, ac: 0 };
                                  topicStats[topic].total += probSubs.length;
                                  topicStats[topic].ac += acSubs.length;
                                });
                                return topicStats;
                              })()}
                              isLoading={isAllPracticeSubmissionsLoading}
                            />
                          </div>

                          <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm space-y-4">
                            <div className="flex justify-between items-center border-b border-stone-100 pb-2">
                              <h5 className="font-extrabold text-xs text-stone-550 uppercase tracking-wider">
                                Thống kê chi tiết theo bài tập ({sortedProblemStats.length} bài)
                              </h5>
                              <div className="text-[9px] text-stone-400 font-bold uppercase">
                                Click tiêu đề cột để sắp xếp
                              </div>
                            </div>
                            <div className="overflow-x-auto border border-stone-200/60 rounded-xl">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="bg-stone-50 text-[10px] text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200">
                                    <th className="p-3 cursor-pointer hover:text-stone-800 transition-colors select-none" onClick={() => toggleSort('title')}>
                                      Bài tập {renderSortIndicator('title')}
                                    </th>
                                    <th className="p-3 text-center cursor-pointer hover:text-stone-800 transition-colors select-none" onClick={() => toggleSort('category')}>
                                      Chủ đề {renderSortIndicator('category')}
                                    </th>
                                    <th className="p-3 text-center cursor-pointer hover:text-stone-800 transition-colors select-none" onClick={() => toggleSort('totalSubs')}>
                                      Lượt nộp {renderSortIndicator('totalSubs')}
                                    </th>
                                    <th className="p-3 text-center cursor-pointer hover:text-stone-800 transition-colors select-none" onClick={() => toggleSort('acCount')}>
                                      Nộp AC {renderSortIndicator('acCount')}
                                    </th>
                                    <th className="p-3 text-center cursor-pointer hover:text-stone-800 transition-colors select-none" onClick={() => toggleSort('successRate')}>
                                      Tỷ lệ AC (%) {renderSortIndicator('successRate')}
                                    </th>
                                    <th className="p-3 text-center cursor-pointer hover:text-stone-800 transition-colors select-none" onClick={() => toggleSort('distinctAttempted')}>
                                      Đã thử (HS) {renderSortIndicator('distinctAttempted')}
                                    </th>
                                    <th className="p-3 text-center cursor-pointer hover:text-stone-800 transition-colors select-none" onClick={() => toggleSort('distinctSolved')}>
                                      Đã giải (HS) {renderSortIndicator('distinctSolved')}
                                    </th>
                                    <th className="p-3 text-center cursor-pointer hover:text-stone-800 transition-colors select-none" onClick={() => toggleSort('avgRuntime')}>
                                      T/g chạy TB {renderSortIndicator('avgRuntime')}
                                    </th>
                                    <th className="p-3 text-right">Hành động</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-stone-250/50">
                                  {sortedProblemStats.map((prob) => (
                                    <tr key={prob.id} className="hover:bg-orange-500/5 transition-colors text-stone-750">
                                      <td className="p-3">
                                        <div className="font-bold text-stone-900">{prob.title}</div>
                                      </td>
                                      <td className="p-3 text-center font-mono text-[10px]">
                                        <span className="px-1.5 py-0.5 bg-stone-100 text-stone-600 rounded border border-stone-250 font-bold">
                                          {prob.category || 'arrays'}
                                        </span>
                                      </td>
                                      <td className="p-3 text-center font-mono font-semibold">{prob.totalSubs}</td>
                                      <td className="p-3 text-center font-mono text-emerald-700 font-bold">{prob.acCount}</td>
                                      <td className="p-3 text-center">
                                        <div className="flex items-center justify-center gap-2">
                                          <span className={`font-mono font-bold w-10 text-right ${Number(prob.successRate) > 50 ? 'text-emerald-750' : 'text-amber-705'
                                            }`}>{prob.successRate}%</span>
                                          <div className="w-16 h-1.5 bg-stone-100 rounded-full overflow-hidden hidden sm:block shrink-0">
                                            <div
                                              className={`h-full rounded-full ${Number(prob.successRate) > 50 ? 'bg-emerald-500' : 'bg-amber-500'
                                                }`}
                                              style={{ width: `${prob.successRate}%` }}
                                            />
                                          </div>
                                        </div>
                                      </td>
                                      <td className="p-3 text-center font-mono font-medium">{prob.distinctAttempted}</td>
                                      <td className="p-3 text-center font-mono text-emerald-750 font-bold">{prob.distinctSolved}</td>
                                      <td className="p-3 text-center font-mono">{prob.avgRuntime > 0 ? `${prob.avgRuntime} ms` : '-'}</td>
                                      <td className="p-3 text-right">
                                        <button
                                          onClick={() => {
                                            fetchProblemSubmissions(prob.id);
                                            setInspectingProblemStats(prob);
                                          }}
                                          className="px-2.5 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-[10px] font-bold transition-all cursor-pointer shadow-sm shadow-orange-500/10"
                                        >
                                          Xem chi tiết
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                  {sortedProblemStats.length === 0 && (
                                    <tr>
                                      <td colSpan={9} className="text-center py-8 text-stone-400 italic">
                                        Không tìm thấy bài tập nào khớp với bộ lọc.
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>
            )
          ) : selectedContest && selectedContest.id !== 'public-practice' ? (
            <>
              {!isContestHeaderCollapsed && (
                <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-xl font-black tracking-tight text-stone-900">{selectedContest.title.toUpperCase()}</h2>
                        {selectedContest.id !== 'public-practice' && (
                          <>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-50 text-orange-700 border border-orange-200 font-mono uppercase">
                              {selectedContest.scoringMode}
                            </span>
                            {selectedContest.status === 'PENDING' && (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200 font-mono">
                                CHỜ KÍCH HOẠT
                              </span>
                            )}
                            {selectedContest.status === 'ACTIVE' && (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-250 font-mono animate-pulse">
                                ĐANG DIỄN RA
                              </span>
                            )}
                            {selectedContest.status === 'COMPLETED' && (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-stone-100 text-stone-600 border border-stone-200 font-mono">
                                ĐÃ KẾT THÚC
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      {selectedContest.id === 'public-practice' ? (
                        <p className="text-xs text-stone-500 font-medium">
                          Kho bài tập công khai dành cho tất cả mọi người luyện tập tự do.
                        </p>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-stone-500 font-sans font-medium flex-wrap">
                          <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          <span>
                            Bắt đầu: <strong className="text-stone-800 font-mono">{new Date(selectedContest.startTime).toLocaleTimeString('vi-VN')} ({new Date(selectedContest.startTime).toLocaleDateString('vi-VN')})</strong>
                          </span>
                          <span className="text-stone-300 font-bold">•</span>
                          <span>
                            Kết thúc: <strong className="text-stone-800 font-mono">{new Date(selectedContest.endTime).toLocaleTimeString('vi-VN')} ({new Date(selectedContest.endTime).toLocaleDateString('vi-VN')})</strong>
                          </span>
                          {isOlympicReadOnly && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                              <Eye className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>Chế độ chỉ xem</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {selectedContest.id !== 'public-practice' && (
                        <>
                          {!isOlympicReadOnly && (
                            <>
                              <button
                                onClick={() => handleOpenContestEdit(selectedContest)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 hover:text-orange-600 rounded-xl text-xs font-extrabold transition-all cursor-pointer active:scale-95 shadow-2xs"
                              >
                                <Edit className="w-3.5 h-3.5 text-orange-500" />
                                <span>CẬP NHẬT CUỘC THI</span>
                              </button>

                              {selectedContest.status === 'PENDING' && (
                                <button
                                  onClick={handleActivateContest}
                                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-sm shadow-emerald-600/10"
                                >
                                  <Play className="w-3.5 h-3.5 fill-white" />
                                  <span>KÍCH HOẠT PHÒNG THI</span>
                                </button>
                              )}

                              {selectedContest.status === 'ACTIVE' && (
                                <button
                                  onClick={handleEndContest}
                                  className="flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-sm shadow-red-600/10"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>KẾT THÚC PHÒNG THI</span>
                                </button>
                              )}
                            </>
                          )}

                          <button
                            onClick={handleExportCSV}
                            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 hover:text-orange-600 rounded-xl text-xs font-bold cursor-pointer transition-all shadow-2xs"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-orange-500" />
                            <span>XUẤT EXCEL TỔNG KẾT</span>
                          </button>

                          {!isOlympicReadOnly && (
                            <button
                              onClick={() => handleDeleteContest(selectedContest.id)}
                              className="flex items-center gap-1.5 px-3 py-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-2xs"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-red-600" />
                              <span>XÓA CUỘC THI</span>
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsContestHeaderCollapsed(true)}
                        className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-600 hover:text-stone-900 rounded-xl transition-all cursor-pointer border border-stone-250 shadow-2xs active:scale-95 flex items-center justify-center shrink-0"
                        title="Ẩn thông tin cuộc thi"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {selectedContest.status === 'ACTIVE' && !isOlympicReadOnly && (
                    <div className="pt-3 border-t border-stone-150 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-amber-600">
                        <Clock className="w-4 h-4 text-amber-500" />
                        <span>GIA HẠN THÊM THỜI GIAN LÀM BÀI</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <input
                          type="number"
                          min="1"
                          max="180"
                          value={extendMinutes}
                          onChange={(e) => setExtendMinutes(Number(e.target.value))}
                          className="w-16 bg-white border border-stone-200 text-center px-2 py-1 rounded-lg text-stone-850 text-xs font-bold outline-none focus:border-orange-500"
                        />
                        <span className="text-stone-500 font-medium">phút</span>
                        <button
                          onClick={handleExtendContest}
                          className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-extrabold transition-all cursor-pointer text-xs shadow-sm shadow-amber-500/10"
                        >
                          ÁP DỤNG GIA HẠN
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 border-b border-stone-200/50 pb-1.5 flex-shrink-0 select-none overflow-x-auto">
                {isContestHeaderCollapsed && (
                  <button
                    type="button"
                    onClick={() => setIsContestHeaderCollapsed(false)}
                    className="px-3 py-2 bg-white hover:bg-stone-50 border border-orange-200 text-stone-700 hover:text-orange-600 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shadow-2xs group shrink-0"
                    title="Hiển thị thông tin cuộc thi"
                  >
                    <ChevronDown className="w-4 h-4 text-orange-500 group-hover:translate-y-0.5 transition-transform" />
                    <span className="font-extrabold text-stone-900 text-xs">{selectedContest.title.toUpperCase()}</span>
                    {selectedContest.id !== 'public-practice' && (
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold font-mono bg-orange-50 text-orange-700 border border-orange-200">
                        {selectedContest.scoringMode}
                      </span>
                    )}
                    {isOlympicReadOnly && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                        <Eye className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Chỉ xem</span>
                      </span>
                    )}
                  </button>
                )}

                {[
                  { id: 'surveillance', label: '🖥️ Giám sát trực tiếp', count: studentSessions.length },
                  { id: 'problems', label: '📝 Đề thi & Testcase', count: problems.length },
                  { id: 'submissions', label: '📤 Lịch sử bài nộp', count: submissions.length },
                  { id: 'scoreboard', label: '🏆 Bảng xếp hạng' },
                  { id: 'analytics', label: '📊 Thống kê & Phân tích' },
                ].map(tab => {
                  const isAct = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${isAct
                        ? 'bg-orange-500 border-orange-500/20 text-white shadow-md shadow-orange-500/10'
                        : 'bg-white/60 border-stone-200/60 hover:bg-stone-50 hover:border-stone-300 text-stone-600 hover:text-stone-900 shadow-sm'
                        }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== undefined && (
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold border ${isAct
                          ? 'bg-white/20 text-white border-transparent'
                          : 'bg-stone-100 text-stone-500 border-stone-200/40'
                          }`}>
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 min-h-0">

                {activeTab === 'surveillance' && (
                  <div className="h-full flex flex-col light-glass-card p-4 overflow-y-auto shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-bold text-xs tracking-wider text-stone-500 uppercase">Danh sách giám sát thí sinh ({studentSessions.length})</h3>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => navigate(`/teacher/monitor/${selectedContest.id}`)}
                          className="flex items-center gap-1.5 px-3 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-md text-[10px] font-bold cursor-pointer transition-all shadow-sm"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                          MỞ PHÒNG GIÁM SÁT CHUYÊN SÂU
                        </button>
                        <button
                          disabled={isSyncing}
                          onClick={() => fetchSelectedContestData(selectedContest.id)}
                          className="flex items-center gap-1.5 px-2 py-1 border border-stone-200 hover:bg-stone-50 rounded-md text-[10px] text-stone-600 cursor-pointer bg-white transition-all shadow-sm"
                        >
                          <RefreshCcw className={`w-3 h-3 text-orange-500 ${isSyncing ? 'animate-spin' : ''}`} />
                          LÀM MỚI BẢNG
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {studentSessions.map((session) => (
                        <div key={session.studentId} className="relative">
                          {blockedStudents[session.studentId] && (
                            <div className="absolute inset-0 bg-red-50/80 border border-danger/45 backdrop-blur-[1px] rounded-2xl z-10 flex flex-col items-center justify-center p-4 text-center">
                              <UserX className="w-8 h-8 text-danger mb-1 animate-bounce" />
                              <span className="text-[10px] text-danger font-bold uppercase tracking-wider bg-white px-2 py-0.5 rounded border border-danger/35">
                                ĐÃ ĐÌNH CHỈ THI
                              </span>
                            </div>
                          )}
                          <ClassroomGridCard
                            session={{
                              ...session,
                              status: blockedStudents[session.studentId] ? 'DISCONNECTED' : session.status
                            }}
                            onSelectDetails={handleViewStudentProfile}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'problems' && (
                  <div
                    className={`h-full grid overflow-hidden ${currentMenu === 'olympic'
                      ? 'grid-cols-1 md:grid-cols-[295px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[335px_minmax(0,1fr)] gap-4'
                      : 'md:grid-cols-12 gap-6'
                      }`}
                  >
                    <div
                      className={`${currentMenu === 'olympic' ? 'p-4' : 'md:col-span-4 p-4'
                        } flex flex-col h-full light-glass-card overflow-hidden shadow-sm`}
                    >
                      <div className="flex items-center justify-between mb-3.5 flex-shrink-0 gap-2">
                        <h3 className="font-bold text-xs tracking-wider text-stone-500 uppercase whitespace-nowrap">
                          Bài thi ({problems.length})
                        </h3>
                        {isOlympicReadOnly ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                            <Eye className="w-3 h-3" />
                            Chỉ xem
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => {
                                setIsSelectionMode(prev => !prev);
                                setSelectedProblemIds([]);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-all active:scale-95 border whitespace-nowrap ${isSelectionMode
                                ? 'bg-orange-100 border-orange-300 text-orange-700 font-extrabold'
                                : 'bg-white hover:bg-stone-50 border border-stone-200 text-stone-700'
                                }`}
                            >
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>{isSelectionMode ? 'HỦY' : 'CHỌN'}</span>
                            </button>
                            {!isSelectionMode && (
                              <button
                                onClick={handleOpenProblemCreate}
                                className="flex items-center gap-1 px-2.5 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-[10px] font-bold cursor-pointer transition-all active:scale-95 shadow-sm whitespace-nowrap"
                              >
                                <Plus className="w-3 h-3 fill-white" />
                                THÊM BÀI THI
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex-1 overflow-y-auto space-y-2">
                        {isSelectionMode && !isOlympicReadOnly && (
                          <div className="flex items-center justify-between p-2.5 bg-stone-100/80 border border-stone-200/80 rounded-xl text-xs transition-all animate-fadeIn mb-2">
                            <label className="flex items-center gap-2 font-semibold text-stone-700 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={
                                  problems.length > 0 &&
                                  problems.every(p => selectedProblemIds.includes(p.id))
                                }
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  if (checked) {
                                    setSelectedProblemIds(problems.map(p => p.id));
                                  } else {
                                    setSelectedProblemIds([]);
                                  }
                                }}
                                className="w-4 h-4 text-orange-500 focus:ring-orange-500 border-stone-300 rounded cursor-pointer"
                              />
                              Chọn tất cả
                            </label>
                            <button
                              onClick={handleBulkDeleteProblems}
                              disabled={selectedProblemIds.length === 0}
                              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-all ${selectedProblemIds.length > 0
                                ? 'bg-red-500 hover:bg-red-655 text-white shadow-sm'
                                : 'bg-stone-250 text-stone-400 cursor-not-allowed'
                                }`}
                            >
                              <Trash2 className="w-3 h-3" />
                              Xóa ({selectedProblemIds.length})
                            </button>
                          </div>
                        )}

                        {problems.map((prob) => {
                          const isSel = selectedProblem?.id === prob.id;
                          return (
                            <div
                              key={prob.id}
                              onClick={() => {
                                if (isSelectionMode && !isOlympicReadOnly) {
                                  toggleSelectProblem(prob.id);
                                } else {
                                  setSelectedProblem(prob);
                                }
                              }}
                              className={`w-full ${currentMenu === 'olympic' ? 'p-2.5' : 'p-3'} rounded-xl border flex items-center justify-between transition-all cursor-pointer group ${isSel
                                ? 'bg-orange-500/10 border-orange-500/20 text-orange-600 shadow-sm'
                                : 'bg-white/60 border-stone-200/60 hover:bg-stone-50 hover:border-stone-300 text-stone-600 hover:text-stone-900'
                                }`}
                            >
                              <div className="flex items-center flex-1 min-w-0 pr-2">
                                {isSelectionMode && !isOlympicReadOnly && (
                                  <input
                                    type="checkbox"
                                    checked={selectedProblemIds.includes(prob.id)}
                                    onChange={(e) => {
                                      e.stopPropagation();
                                      toggleSelectProblem(prob.id);
                                    }}
                                    className="mr-3 w-4 h-4 text-orange-500 focus:ring-orange-500 border-stone-300 rounded cursor-pointer shrink-0"
                                  />
                                )}
                                <div className="space-y-1 overflow-hidden select-none">
                                  <p className="font-semibold text-xs truncate leading-snug" title={`Bài ${prob.orderIndex + 1}: ${prob.title}`}>
                                    Bài {prob.orderIndex + 1}: {prob.title}
                                  </p>
                                  <p className="text-[10px] text-stone-500 font-mono truncate">
                                    {prob.timeLimitMs}ms • {prob.memoryLimitMb}MB
                                  </p>
                                </div>
                              </div>

                              {!isSelectionMode && (
                                <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                                  {!isOlympicReadOnly && (
                                    <>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleOpenProblemEdit(prob);
                                        }}
                                        className="p-1 hover:text-orange-500 rounded hover:bg-stone-100 cursor-pointer"
                                      >
                                        <Edit className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteProblem(prob.id);
                                        }}
                                        className="p-1 hover:text-danger rounded hover:bg-stone-100 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                  <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {isProblemsLoading && (
                          <div className="text-center py-8 text-xs text-stone-500 flex justify-center items-center gap-1.5">
                            <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                            Đang tải bài thi...
                          </div>
                        )}
                        {problems.length === 0 && !isProblemsLoading && (
                          <div className="text-center py-12 text-xs text-stone-400 italic">
                            Chưa có bài thi nào trong cuộc thi này.
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className={`${currentMenu === 'olympic' ? '' : 'md:col-span-8'
                        } flex flex-col h-full light-glass-card p-5 overflow-hidden shadow-sm`}
                    >
                      {selectedProblem ? (
                        <>
                          <div className="border-b border-stone-200/60 pb-3 flex-shrink-0">
                            <div className="flex justify-between items-start gap-4">
                              <div>
                                <h3 className="font-extrabold text-sm text-stone-900">
                                  CHI TIẾT BÀI THI: {selectedProblem.title.toUpperCase()}
                                </h3>
                                <span className="text-[10px] font-mono text-stone-500 bg-white px-2 py-0.5 rounded-md border border-stone-200 mt-1 inline-block">
                                  Giới hạn: {selectedProblem.timeLimitMs}ms / {selectedProblem.memoryLimitMb}MB
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setShowOlympicProblemPreviewModal(true)}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-xl shadow-2xs transition-all cursor-pointer shrink-0 active:scale-95"
                                title="Xem giao diện chuẩn bài thi như thí sinh trong phòng thi"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Xem hiển thị
                              </button>
                            </div>
                            {currentMenu !== 'olympic' && (
                              <div
                                className="text-xs text-stone-700 mt-2.5 max-h-24 overflow-y-auto leading-relaxed font-sans font-medium markdown-rendered select-text p-2.5 bg-stone-50/70 rounded-xl border border-stone-200/60"
                                dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(selectedProblem.description) }}
                              />
                            )}
                          </div>

                          <div
                            className={`flex-1 overflow-hidden grid grid-cols-1 ${selectedContest.scoringMode === 'ICPC'
                              ? ''
                              : currentMenu === 'olympic'
                                ? 'lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)]'
                                : 'lg:grid-cols-3'
                              } gap-5 mt-4`}
                          >
                            {selectedContest.scoringMode !== 'ICPC' && (
                              <div
                                className={`${currentMenu === 'olympic' ? '' : 'lg:col-span-1'
                                  } flex flex-col overflow-hidden border-r border-stone-200/60 pr-4`}
                              >
                                <div className="flex justify-between items-center mb-3 flex-shrink-0 gap-1.5">
                                  <h4 className="font-bold text-xs text-stone-500 tracking-wider uppercase">SUBTASKS ({subtasks.length})</h4>
                                  {!isOlympicReadOnly && (
                                    <button
                                      onClick={handleOpenSubtaskCreate}
                                      className="flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-lg text-[9px] font-bold cursor-pointer transition-all shadow-sm whitespace-nowrap"
                                    >
                                      <Plus className="w-2.5 h-2.5 text-stone-500" />
                                      THÊM SUBTASK
                                    </button>
                                  )}
                                </div>

                                <div className="flex-1 overflow-y-auto space-y-2.5 border border-stone-200/60 rounded-xl p-3 bg-stone-50/30">
                                  {subtasks.map((sub) => (
                                    <div key={sub.id} className="p-3 bg-white border border-stone-200/80 rounded-xl hover:border-orange-500/50 transition-all flex flex-col gap-1.5 shadow-sm group">
                                      <div className="flex justify-between items-start gap-1">
                                        <span className="text-[10px] bg-orange-100 border border-orange-200 text-orange-850 px-1.5 py-0.5 rounded font-bold">
                                          Subtask #{sub.subtaskNum}
                                        </span>
                                        <span className="text-[10px] text-stone-600 font-bold bg-stone-100 border border-stone-200/85 px-1.5 py-0.5 rounded">
                                          {sub.points} điểm
                                        </span>
                                      </div>
                                      {sub.name && (
                                        <p className="text-[10px] text-stone-500 font-sans font-semibold italic truncate">
                                          {sub.name}
                                        </p>
                                      )}
                                      <div className={`flex justify-between items-center mt-1 border-t border-stone-100 pt-1.5 ${isOlympicReadOnly ? '' : 'opacity-0 group-hover:opacity-100'} transition-opacity`}>
                                        <span className="text-[9px] text-stone-400 font-mono">
                                          {testcases.filter(tc => tc.subtaskId === sub.id).length} testcases
                                        </span>
                                        {!isOlympicReadOnly && (
                                          <div className="flex gap-1">
                                            <button
                                              onClick={() => handleOpenSubtaskEdit(sub)}
                                              className="p-0.5 hover:text-orange-500 rounded hover:bg-stone-100 cursor-pointer"
                                            >
                                              <Edit className="w-3 h-3" />
                                            </button>
                                            <button
                                              onClick={() => handleDeleteSubtask(sub.id)}
                                              className="p-0.5 hover:text-danger rounded hover:bg-stone-100 cursor-pointer"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ))}

                                  {isSubtasksLoading && (
                                    <div className="text-center py-6 text-stone-500 font-sans text-xs">
                                      <Loader2 className="w-4 h-4 animate-spin text-orange-500 mx-auto mb-1" />
                                      Đang tải subtasks...
                                    </div>
                                  )}

                                  {subtasks.length === 0 && !isSubtasksLoading && (
                                    <div className="text-center py-10 text-stone-400 italic font-sans text-xs select-none">
                                      Chưa cấu hình Subtask.
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            <div
                              className={`${currentMenu === 'olympic'
                                ? ''
                                : selectedContest.scoringMode === 'ICPC'
                                  ? 'lg:col-span-3'
                                  : 'lg:col-span-2'
                                } flex flex-col overflow-hidden min-w-0`}
                            >
                              <div className="flex justify-between items-center mb-3 flex-shrink-0">
                                <h4 className="font-bold text-xs text-stone-500 tracking-wider uppercase">DỮ LIỆU TESTCASES ({testcases.length})</h4>
                                {!isOlympicReadOnly && (
                                  <button
                                    onClick={handleOpenTestcaseCreate}
                                    className="flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-lg text-[10px] font-bold cursor-pointer transition-all shadow-sm"
                                  >
                                    <Plus className="w-3 h-3 text-stone-500" />
                                    THÊM TESTCASE
                                  </button>
                                )}
                              </div>

                              <div className="flex-1 overflow-y-auto border border-stone-200/60 rounded-xl">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className="bg-stone-50 text-[10px] text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200">
                                      <th className="teacher-sticky-header p-3">TC</th>
                                      {selectedContest.scoringMode !== 'ICPC' && (
                                        <th className="teacher-sticky-header p-3">Subtask</th>
                                      )}
                                      <th className="teacher-sticky-header p-3">Đầu vào</th>
                                      <th className="teacher-sticky-header p-3">Đầu ra</th>
                                      <th className="teacher-sticky-header p-3 text-center">Mẫu</th>
                                      <th className="teacher-sticky-header p-3 text-right">Thao tác</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-stone-200/50 font-mono text-[11px]">
                                    {testcases.map((tc, index) => (
                                      <tr key={tc.id} className="hover:bg-orange-500/5 text-stone-700">
                                        <td className="p-3 font-semibold text-stone-500 whitespace-nowrap">{index + 1}</td>
                                        {selectedContest.scoringMode !== 'ICPC' && (
                                          <td className="p-3">
                                            {tc.isSample ? (
                                              <span className="text-[9px] text-stone-400 font-sans italic">-</span>
                                            ) : (
                                              (() => {
                                                const sub = subtasks.find(s => s.id === tc.subtaskId);
                                                return sub ? (
                                                  <span className="text-[9px] bg-orange-100 border border-orange-200 text-orange-850 px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                                                    Subtask #{sub.subtaskNum}
                                                  </span>
                                                ) : (
                                                  <span className="text-[9px] bg-stone-100 text-stone-400 px-1.5 py-0.5 border border-stone-200/50 rounded font-semibold italic">
                                                    Chưa gán
                                                  </span>
                                                );
                                              })()
                                            )}
                                          </td>
                                        )}
                                        <td className="p-3 max-w-xs truncate">{tc.input || '(Trống)'}</td>
                                        <td className="p-3 max-w-xs truncate">{tc.expectedOutput || '(Trống)'}</td>
                                        <td className="p-3 text-center">
                                          {tc.isSample ? (
                                            <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-250 font-bold">YES</span>
                                          ) : (
                                            <span className="text-[9px] bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded border border-stone-200/60 font-bold">NO</span>
                                          )}
                                        </td>
                                        <td className="p-3 text-right space-x-1 flex justify-end">
                                          {isOlympicReadOnly ? (
                                            <button
                                              onClick={() => handleOpenTestcaseView(tc)}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-sans font-bold text-stone-600 hover:text-orange-600 bg-stone-50 hover:bg-orange-50 border border-stone-200 hover:border-orange-200 rounded-md cursor-pointer transition-colors"
                                              title="Xem chi tiết Testcase"
                                            >
                                              <Eye className="w-3 h-3" />
                                              <span>Xem</span>
                                            </button>
                                          ) : (
                                            <>
                                              <button
                                                onClick={() => handleOpenTestcaseEdit(tc)}
                                                className="p-1 hover:text-orange-500 rounded hover:bg-stone-100 cursor-pointer"
                                                title="Cập nhật Testcase"
                                              >
                                                <Edit className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                onClick={() => handleDeleteTestcase(tc.id)}
                                                className="p-1 hover:text-danger rounded hover:bg-stone-100 cursor-pointer"
                                                title="Xóa Testcase"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </>
                                          )}
                                        </td>
                                      </tr>
                                    ))}

                                    {isTestcasesLoading && (
                                      <tr>
                                        <td colSpan={6} className="text-center py-6 text-stone-500 font-sans text-xs">
                                          <Loader2 className="w-4 h-4 animate-spin text-orange-500 mx-auto mb-1" />
                                          Đang tải testcases...
                                        </td>
                                      </tr>
                                    )}
                                    {testcases.length === 0 && !isTestcasesLoading && (
                                      <tr>
                                        <td colSpan={6} className="text-center py-10 text-stone-400 italic font-sans text-xs">
                                          Bài toán này chưa được cấu hình Testcase chấm thi.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-center text-stone-400">
                          <BookOpen className="w-12 h-12 text-stone-300 mb-3 animate-pulse" />
                          <p className="text-sm font-semibold">Vui lòng chọn bài thi từ cột bên trái để {isOlympicReadOnly ? 'xem chi tiết' : 'quản lý Testcase'}.</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'submissions' && (
                  <div className="h-full flex flex-col light-glass-card p-4 overflow-hidden shadow-sm">
                    {currentMenu !== 'olympic' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 flex-shrink-0">
                        <h3 className="font-bold text-xs tracking-wider text-stone-500 uppercase flex items-center gap-2">
                          <span>LỊCH SỬ BÀI NỘP TRỰC TIẾP</span>
                          <span className="px-2 py-0.5 bg-stone-100 text-stone-600 rounded-md font-mono text-[11px] font-bold">
                            {processedSubmissions.length} / {submissions.length} bài nộp
                          </span>
                        </h3>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 mb-3 p-2.5 bg-stone-50/90 rounded-xl border border-stone-200/80 flex-shrink-0 text-xs font-sans select-none shadow-2xs">
                      <div className="flex items-center gap-1.5 min-w-[200px] flex-1 md:flex-initial">
                        <User className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <input
                          type="text"
                          placeholder="Lọc theo tên hoặc SBD..."
                          value={subSearchStudent}
                          onChange={(e) => setSubSearchStudent(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-orange-500 text-stone-800 placeholder:text-stone-400 shadow-2xs font-medium"
                        />
                        {subSearchStudent && (
                          <button onClick={() => setSubSearchStudent('')} className="text-stone-400 hover:text-stone-600">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 min-w-[180px] flex-1 md:flex-initial">
                        <BookOpen className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <select
                          value={subFilterProblemId}
                          onChange={(e) => setSubFilterProblemId(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-xs focus:outline-none focus:border-orange-500 text-stone-800 shadow-2xs font-semibold"
                        >
                          <option value="">Tất cả bài tập ({problems.length})</option>
                          {problems.map((p) => (
                            <option key={p.id} value={p.id}>
                              {getProblemLabel(p.id)}: {p.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5 ml-auto flex-wrap">
                        <ArrowUpDown className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <span className="text-stone-500 font-bold text-[11px] uppercase">Sắp xếp:</span>
                        <div className="flex items-center bg-white border border-stone-200 rounded-lg p-0.5 shadow-2xs">
                          <button
                            type="button"
                            onClick={() => setSubSortMode('NEWEST')}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${subSortMode === 'NEWEST'
                              ? 'bg-orange-500 text-white shadow-2xs'
                              : 'text-stone-600 hover:text-stone-900'
                              }`}
                            title="Kết quả nộp bài mới nhất ở trên"
                          >
                            Mới nhất ⬇
                          </button>
                          <button
                            type="button"
                            onClick={() => setSubSortMode('OLDEST')}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${subSortMode === 'OLDEST'
                              ? 'bg-orange-500 text-white shadow-2xs'
                              : 'text-stone-600 hover:text-stone-900'
                              }`}
                            title="Bài nộp từ cũ đến mới"
                          >
                            Cũ nhất ⬆
                          </button>
                          <button
                            type="button"
                            onClick={() => setSubSortMode('LEADERBOARD')}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${subSortMode === 'LEADERBOARD'
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'text-stone-600 hover:text-emerald-700'
                              }`}
                            title="Xếp theo Bảng xếp hạng: AC + Thời gian nhanh nhất lên trước"
                          >
                            🏆 Thứ tự BXH
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto border border-stone-200/60 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-stone-50 text-[10px] text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200 select-none">
                            <th className="teacher-sticky-header p-3 w-16 text-center">ID</th>
                            <th className="teacher-sticky-header p-3 w-24 text-center">Time</th>
                            <th className="teacher-sticky-header p-3 w-52">Problem</th>
                            <th className="teacher-sticky-header p-3">Thí sinh</th>
                            <th className="teacher-sticky-header p-3 w-20 text-center">Lang</th>
                            <th className="teacher-sticky-header p-3 text-center w-28">Verdict</th>
                            <th className="teacher-sticky-header p-3 text-center w-24">Runtime</th>
                            <th className="teacher-sticky-header p-3 text-center w-20">Memory</th>
                            <th className="teacher-sticky-header p-3 text-center w-20">Attempt</th>
                            <th className="teacher-sticky-header p-3 text-right w-24">View Code</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-200/50">
                          {processedSubmissions.slice(0, visibleSubmissions).map((sub) => {
                            const isAc = sub.result?.verdict === 'AC' || sub.result?.verdict === 'ACCEPTED' || sub.result?.score === 100;
                            const rawVerdict = sub.result?.verdict || '';
                            const vLabel = getVerdictLabel(rawVerdict);

                            let verdictPillClass = 'bg-stone-100 text-stone-600 border-stone-200/60';
                            if (isAc) {
                              verdictPillClass = 'bg-emerald-100 text-emerald-800 border-emerald-250';
                            } else if (vLabel === 'PENDING' || vLabel === 'JUDGING') {
                              verdictPillClass = 'bg-amber-100 text-amber-800 border-amber-250 animate-pulse';
                            } else if (vLabel === 'WA' || vLabel === 'RE') {
                              verdictPillClass = 'bg-red-100 text-red-800 border-red-250';
                            } else if (vLabel === 'TLE') {
                              verdictPillClass = 'bg-amber-100 text-amber-800 border-amber-250';
                            } else if (vLabel === 'MLE') {
                              verdictPillClass = 'bg-purple-100 text-purple-800 border-purple-250';
                            } else if (vLabel === 'CE') {
                              verdictPillClass = 'bg-stone-100 text-stone-600 border-stone-200/60';
                            }

                            const memoryMock = sub.result ? `${((sub.result.runtimeMs || 0) % 4) + 8}MB` : '-';
                            const runtimeText = sub.result ? `${(sub.result.runtimeMs / 1000).toFixed(3)}s` : '-';
                            const attemptNo = getAttemptNumber(sub);

                            return (
                              <tr key={sub.id} className="hover:bg-orange-500/5 text-stone-700">
                                <td className="p-3 text-center font-mono font-bold text-stone-500 text-[11px]">
                                  {getShortSubmissionId(sub.id)}
                                </td>
                                <td className="p-3 text-center font-mono font-bold text-amber-600 text-[11px]">
                                  {getContestTime(sub.createdAt, selectedContest.startTime)}
                                </td>
                                <td className="p-3 font-semibold text-stone-850">
                                  <div className="flex items-center gap-2">
                                    <span className="flex-shrink-0 w-6 h-6 rounded-md bg-stone-50 border border-stone-200 text-stone-700 font-mono font-bold text-xs flex items-center justify-center select-none shadow-sm">
                                      {getProblemLabel(sub.problemId)}
                                    </span>
                                    <span className="text-[11px] font-semibold text-stone-800 truncate max-w-[160px]" title={sub.problem?.title}>
                                      {sub.problem?.title || 'Chưa rõ'}
                                    </span>
                                  </div>
                                </td>
                                <td className="p-3 font-medium text-stone-700">
                                  <div className="flex flex-col">
                                    <span className="font-semibold text-stone-900">{sub.student?.name}</span>
                                    <span className="text-[9px] text-stone-500 font-mono">SBD: {sub.student?.sbd}</span>
                                  </div>
                                </td>
                                <td className="p-3 text-center font-mono text-[11px] text-stone-600">
                                  {getLanguageLabel(sub.language)}
                                </td>
                                <td className="p-3 text-center">
                                  {sub.status === 'PENDING' || sub.status === 'PROCESSING' || vLabel === 'PENDING' || vLabel === 'JUDGING' ? (
                                    <span className={`inline-block text-[9px] border px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider ${verdictPillClass}`}>
                                      {vLabel === 'JUDGING' ? 'JUDGING' : 'PENDING'}
                                    </span>
                                  ) : (
                                    <span className={`inline-block text-[9px] border px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider ${verdictPillClass}`}>
                                      {vLabel}
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-center font-mono text-[11px] text-stone-600">
                                  {runtimeText}
                                </td>
                                <td className="p-3 text-center font-mono text-[11px] text-stone-500">
                                  {memoryMock}
                                </td>
                                <td className="p-3 text-center font-mono text-[11px] text-stone-700 font-bold">
                                  {attemptNo}
                                </td>
                                <td className="p-3 text-right">
                                  <button
                                    onClick={() => handleInspectSubmission(sub)}
                                    className="px-2.5 py-1 bg-white border border-stone-200 hover:border-orange-500 hover:text-orange-500 text-stone-700 font-bold rounded-lg shadow-sm transition-all text-[10px]"
                                  >
                                    Xem Code
                                  </button>
                                </td>
                              </tr>
                            );
                          })}

                          {isSubmissionsLoading && (
                            <tr>
                              <td colSpan={10} className="text-center py-12 text-stone-500">
                                <Loader2 className="w-6 h-6 animate-spin text-orange-500 mx-auto mb-2" />
                                Đang đồng bộ danh sách submissions...
                              </td>
                            </tr>
                          )}
                          {processedSubmissions.length === 0 && !isSubmissionsLoading && (
                            <tr>
                              <td colSpan={10} className="text-center py-16 text-stone-400 italic font-sans">
                                {submissions.length === 0
                                  ? 'Chưa có lượt nộp bài nào được ghi nhận.'
                                  : 'Không tìm thấy bài nộp nào phù hợp với bộ lọc đã chọn.'}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>

                      {processedSubmissions.length > visibleSubmissions && (
                        <div className="p-4 border-t border-stone-150 flex justify-center bg-stone-50/50 select-none">
                          <button
                            onClick={() => setVisibleSubmissions(prev => prev + 50)}
                            className="px-6 py-2 bg-white border border-stone-200 hover:bg-stone-50 hover:border-orange-500 hover:text-orange-600 text-stone-700 rounded-xl text-xs font-bold transition-all uppercase tracking-wider select-none cursor-pointer shadow-sm active:scale-95"
                          >
                            Tải thêm bài nộp (+50)
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'scoreboard' && (
                  <div className="h-full flex flex-col light-glass-card p-4 overflow-hidden shadow-sm">
                    <div className="flex items-center justify-between mb-4 flex-shrink-0">
                      <div className="flex items-center gap-2">
                        <Award className="w-5 h-5 text-orange-500" />
                        <h3 className="font-bold text-xs tracking-wider text-stone-500 uppercase">HONOR SCOREBOARD — BẢNG XẾP HẠNG CUỘC THI</h3>
                      </div>
                      <button
                        onClick={() => fetchScoreboard(selectedContest.id)}
                        className="flex items-center gap-1.5 px-2.5 py-1 border border-stone-200 hover:border-orange-500 hover:text-orange-500 rounded-md text-[10px] text-stone-700 font-semibold cursor-pointer bg-white shadow-sm transition-all"
                      >
                        <RefreshCcw className="w-3 h-3" />
                        CẬP NHẬT
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto border border-stone-200/60 rounded-xl bg-white/40 backdrop-blur-sm">
                      <table className="w-full text-left border-collapse text-xs select-none">
                        <thead>
                          <tr className="bg-stone-50 text-[10px] text-stone-500 font-bold uppercase tracking-wider border-b border-stone-200">
                            <th className="teacher-sticky-header p-3 text-center w-12">Rank</th>
                            {selectedContest.scoringMode === 'ICPC' ? (
                              <th className="teacher-sticky-header p-3 w-28">SBD</th>
                            ) : (
                              <th className="teacher-sticky-header p-3 w-28">ID</th>
                            )}
                            <th className="teacher-sticky-header p-3">Thí sinh</th>

                            {[...problems].sort((a, b) => a.orderIndex - b.orderIndex).map((prob) => {
                              const label = getProblemLabel(prob.id);
                              return (
                                <th key={prob.id} className="teacher-sticky-header p-3 text-center w-16 border-x border-stone-200/60" title={prob.title}>
                                  {label}
                                </th>
                              );
                            })}

                            {selectedContest.scoringMode === 'ICPC' ? (
                              <>
                                <th className="teacher-sticky-header p-3 text-center w-20 bg-emerald-50 text-emerald-800 border-x border-stone-200/60">Solved</th>
                                <th className="teacher-sticky-header p-3 text-center w-24 border-l border-stone-200/60" title="Tổng thời gian xếp hạng ICPC = \sum(AC time) + 20 * (WA before AC)">Penalty</th>
                              </>
                            ) : (
                              <th className="teacher-sticky-header p-3 text-center w-28 bg-orange-50 text-orange-800 border-l border-stone-200/60">Tổng</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-200/50 font-sans">
                          {scoreboardData?.scoreboard?.map((entry: any, index: number) => {
                            const isTop3 = index < 3;
                            const sortedProblems = [...problems].sort((a, b) => a.orderIndex - b.orderIndex);
                            return (
                              <tr key={entry.studentId} className="hover:bg-orange-500/5 text-stone-700">
                                <td className="p-3 text-center font-bold">
                                  {isTop3 ? (
                                    <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-mono text-xs ${index === 0 ? 'bg-amber-100 text-amber-800 border border-amber-300' :
                                      index === 1 ? 'bg-stone-100 text-stone-700 border border-stone-300' :
                                        'bg-orange-100 text-orange-800 border border-orange-300'
                                      }`}>
                                      {index + 1}
                                    </span>
                                  ) : (
                                    <span className="font-mono text-stone-500">{index + 1}</span>
                                  )}
                                </td>
                                <td className="p-3 font-semibold font-mono text-stone-500">{entry.sbd}</td>
                                <td className="p-3 font-bold text-stone-900">{entry.name}</td>

                                {sortedProblems.map((prob) => {
                                  const probEntry = entry.problems?.find((p: any) => p.id === prob.id);

                                  if (selectedContest.scoringMode === 'ICPC') {
                                    if (!probEntry || probEntry.attemptCount === 0) {
                                      return (
                                        <td key={prob.id} className="p-3 text-center font-mono text-stone-400 font-bold border-x border-stone-200/50 select-none bg-stone-50/20">
                                          .
                                        </td>
                                      );
                                    }
                                    if (probEntry.isSolved) {
                                      const label = probEntry.attemptCount === 1 ? '+' : `+${probEntry.attemptCount - 1}`;
                                      const acTime = probEntry.penaltyMinutes - (probEntry.attemptCount - 1) * 20;
                                      return (
                                        <td key={prob.id} className="p-2 text-center border-x border-stone-200/50 bg-emerald-50 text-emerald-800 font-bold select-none animate-in fade-in duration-300">
                                          <span className="text-sm block leading-none">{label}</span>
                                          <span className="text-[10px] text-emerald-600 font-mono font-semibold block mt-1 leading-none">
                                            {acTime}
                                          </span>
                                        </td>
                                      );
                                    } else {
                                      return (
                                        <td key={prob.id} className="p-3 text-center border-x border-stone-200/50 bg-red-50 text-red-800 font-bold font-mono text-sm select-none">
                                          -{probEntry.attemptCount}
                                        </td>
                                      );
                                    }
                                  } else {
                                    if (!probEntry || probEntry.attemptCount === 0) {
                                      return (
                                        <td key={prob.id} className="p-3 text-center font-mono text-stone-400 font-bold border-x border-stone-200/50 select-none bg-stone-50/20">
                                          .
                                        </td>
                                      );
                                    }
                                    const isFullScore = probEntry.bestScore === 100;
                                    const isPartialScore = probEntry.bestScore > 0 && probEntry.bestScore < 100;
                                    const solvedTime = getScoreboardTime(probEntry.solvedAt, probEntry.penaltyMinutes, entry.startedAt);

                                    if (isFullScore) {
                                      return (
                                        <td key={prob.id} className="p-2 text-center border-x border-stone-200/50 bg-emerald-50 text-emerald-800 font-bold select-none animate-in fade-in duration-300">
                                          <span className="text-sm block leading-none">100</span>
                                          {solvedTime && (
                                            <span className="text-[10px] text-emerald-600 font-mono font-semibold block mt-1 leading-none">
                                              {solvedTime}
                                            </span>
                                          )}
                                        </td>
                                      );
                                    }

                                    if (isPartialScore) {
                                      return (
                                        <td key={prob.id} className="p-2 text-center border-x border-stone-200/50 bg-blue-50 text-blue-800 font-bold select-none animate-in fade-in duration-300">
                                          <span className="text-sm block leading-none">{probEntry.bestScore}</span>
                                          {solvedTime && (
                                            <span className="text-[10px] text-blue-600 font-mono font-semibold block mt-1 leading-none">
                                              {solvedTime}
                                            </span>
                                          )}
                                        </td>
                                      );
                                    }

                                    return (
                                      <td key={prob.id} className="p-2 text-center border-x border-stone-200/50 bg-red-50 text-red-800 font-bold select-none animate-in fade-in duration-300">
                                        <span className="text-sm block leading-none">0</span>
                                      </td>
                                    );
                                  }
                                })}

                                {selectedContest.scoringMode === 'ICPC' ? (
                                  <>
                                    <td className="p-3 text-center font-mono font-bold text-emerald-700 text-sm bg-emerald-50/40 border-x border-stone-200/50 select-none">
                                      {entry.solvedCount}
                                    </td>
                                    <td className="p-3 text-center font-mono font-bold text-amber-600 text-sm select-none">
                                      {entry.totalPenalty}
                                    </td>
                                  </>
                                ) : (
                                  <td className="p-2 text-center border-l border-stone-200/50 bg-orange-50/40 text-orange-800 font-bold select-none animate-in fade-in duration-300">
                                    <span className="text-sm block leading-none">{entry.totalBestScore}đ</span>
                                    {entry.totalBestScore > 0 && entry.totalPenalty !== undefined && (
                                      <span className="text-[10px] text-orange-600 font-mono font-semibold block mt-1 leading-none">
                                        {formatTotalTime(entry.totalPenalty)}
                                      </span>
                                    )}
                                  </td>
                                )}
                              </tr>
                            );
                          })}

                          {isScoreboardLoading && (
                            <tr>
                              <td colSpan={5 + [...problems].length} className="text-center py-12 text-stone-500">
                                <Loader2 className="w-6 h-6 animate-spin text-orange-500 mx-auto mb-2" />
                                Đang tải bảng xếp hạng...
                              </td>
                            </tr>
                          )}
                          {(!scoreboardData?.scoreboard || scoreboardData.scoreboard.length === 0) && !isScoreboardLoading && (
                            <tr>
                              <td colSpan={5 + [...problems].length} className="text-center py-16 text-stone-400 italic">
                                Chưa ghi nhận dữ liệu xếp hạng thi đấu.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === 'analytics' && selectedContest && (
                  <div className="h-full flex flex-col overflow-y-auto pr-1">
                    {selectedContest.isOlympic ? (
                      <OlympicAnalyticsView
                        contestId={selectedContest.id}
                        embedded={true}
                      />
                    ) : (
                      <ContestAnalyticsView
                        contestId={selectedContest.id}
                        embedded={true}
                      />
                    )}
                  </div>
                )}

              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-stone-400 light-glass-card p-8 shadow-sm">
              <ShieldAlert className="w-12 h-12 text-stone-300 mb-3 animate-pulse" />
              <p className="text-sm font-semibold text-stone-600">Vui lòng chọn một cuộc thi ở cột bên trái để bắt đầu giám sát.</p>
            </div>
          )}
        </section>
      </main>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md light-glass-card rounded-2xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in z-[60]">
            <h3 className="font-extrabold text-base text-stone-900">TẠO CUỘC THI</h3>

            <form onSubmit={handleCreateContest} className="space-y-4 text-sm">
              <div className="space-y-1">
                <label className="text-stone-500 text-xs font-semibold">Tên cuộc thi</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: ICPC Vòng 1 miền Bắc"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-sans"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Bắt đầu</label>
                  <input
                    type="datetime-local"
                    required
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Kết thúc</label>
                  <input
                    type="datetime-local"
                    required
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                    className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-stone-500 text-xs font-semibold font-mono">Chế độ chấm điểm</label>
                <select
                  value={newMode}
                  onChange={(e: any) => {
                    const val = e.target.value;
                    setNewMode(val);
                    setNewIsOlympic(val === 'IOI');
                  }}
                  className="w-full px-3 py-2 teacher-select rounded-xl font-bold text-xs animate-none cursor-pointer"
                >
                  <option value="ICPC">Chế độ ICPC (Có Penalty)</option>
                  <option value="IOI">Chế độ Olympic Tin học (Thang điểm 100/bài)</option>
                </select>
              </div>

              {newIsOlympic && (
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Mật khẩu tham gia (Olympic Password)</label>
                  <input
                    type="text"
                    required
                    placeholder="Mật khẩu chung để join kỳ thi..."
                    value={newJoinPassword}
                    onChange={(e) => setNewJoinPassword(e.target.value)}
                    className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-sans"
                  />
                </div>
              )}

              <div className="flex gap-3.5 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer text-center transition-all shadow-sm"
                >
                  HỦY BỎ
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold cursor-pointer text-center transition-all shadow-sm"
                >
                  LƯU CUỘC THI
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEditContestModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md light-glass-card rounded-2xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in z-[60]">
            <h3 className="font-extrabold text-base text-stone-900">CẬP NHẬT CUỘC THI</h3>

            <form onSubmit={handleUpdateContest} className="space-y-4 text-sm">
              <div className="space-y-1">
                <label className="text-stone-500 text-xs font-semibold">Tên cuộc thi</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: ICPC Vòng 1 miền Bắc"
                  value={editContestTitle}
                  onChange={(e) => setEditContestTitle(e.target.value)}
                  className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-sans"
                />
              </div>

              <div className="space-y-1">
                <label className="text-stone-500 text-xs font-semibold">Mô tả (Tùy chọn)</label>
                <textarea
                  placeholder="Ví dụ: Mô tả cuộc thi đấu..."
                  value={editContestDesc}
                  onChange={(e) => setEditContestDesc(e.target.value)}
                  className="w-full h-20 px-3.5 py-2 teacher-textarea rounded-xl text-xs resize-none font-sans"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Bắt đầu</label>
                  <input
                    type="datetime-local"
                    required
                    value={editContestStart}
                    onChange={(e) => setEditContestStart(e.target.value)}
                    className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Kết thúc</label>
                  <input
                    type="datetime-local"
                    required
                    value={editContestEnd}
                    onChange={(e) => setEditContestEnd(e.target.value)}
                    className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-stone-500 text-xs font-semibold font-mono">Chế độ chấm điểm</label>
                <select
                  value={editContestMode}
                  onChange={(e: any) => {
                    const val = e.target.value;
                    setEditContestMode(val);
                    setEditContestIsOlympic(val === 'IOI');
                  }}
                  className="w-full px-3 py-2 teacher-select rounded-xl font-bold text-xs animate-none cursor-pointer"
                >
                  <option value="ICPC">Chế độ ICPC (Có Penalty)</option>
                  <option value="IOI">Chế độ Olympic Tin học (Thang điểm 100/bài)</option>
                </select>
              </div>

              {editContestIsOlympic && (
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Mật khẩu tham gia (Olympic Password)</label>
                  <input
                    type="text"
                    required
                    placeholder="Mật khẩu chung để join kỳ thi..."
                    value={editContestJoinPassword}
                    onChange={(e) => setEditContestJoinPassword(e.target.value)}
                    className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-sans"
                  />
                </div>
              )}

              <div className="flex gap-3.5 pt-3">
                <button
                  type="button"
                  onClick={() => setShowEditContestModal(false)}
                  className="flex-1 py-2.5 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer text-center transition-all shadow-sm"
                >
                  HỦY BỎ
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold cursor-pointer text-center transition-all shadow-sm"
                >
                  LƯU THAY ĐỔI
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showProblemFormModal && selectedContest && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden">
          <div className="w-full max-w-6xl h-[92vh] max-h-[920px] bg-white rounded-2xl shadow-2xl border border-stone-200/90 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 z-[60]">
            <div className="px-6 py-4 bg-white text-stone-900 flex items-center justify-between border-b border-stone-200 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600 shadow-xs shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-extrabold text-sm sm:text-base tracking-tight text-stone-900 uppercase">
                      {probEditingId ? 'CẬP NHẬT BÀI THI OLYMPIC' : 'THÊM BÀI THI OLYMPIC MỚI'}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                      {selectedContest.title}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-stone-100 text-stone-700 border border-stone-200">
                      {selectedContest.scoringMode}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="hidden sm:flex items-center bg-stone-100 p-1 rounded-xl border border-stone-200 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setProbFormViewMode('split')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${probFormViewMode === 'split'
                      ? 'bg-orange-500 text-white shadow-sm font-bold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                      }`}
                    title="Chia đôi màn hình: Soạn thảo và Xem trước đồng thời"
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span>Chia đôi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProbFormViewMode('edit')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${probFormViewMode === 'edit'
                      ? 'bg-orange-500 text-white shadow-sm font-bold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                      }`}
                    title="Chỉ hiển thị khung soạn thảo toàn chiều rộng"
                  >
                    <Code className="w-3.5 h-3.5" />
                    <span>Soạn thảo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProbFormViewMode('preview')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${probFormViewMode === 'preview'
                      ? 'bg-orange-500 text-white shadow-sm font-bold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                      }`}
                    title="Chỉ hiển thị giao diện học sinh xem trước"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Xem trước</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowProblemFormModal(false)}
                  className="p-2 hover:bg-stone-100 text-stone-400 hover:text-stone-700 rounded-xl transition-colors cursor-pointer ml-1"
                  title="Đóng form"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveProblem} className="flex-1 flex flex-col min-h-0 bg-stone-50/40">
              <div className="p-3.5 sm:px-6 bg-white border-b border-stone-200/80 shrink-0 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className={currentMenu === 'problems' ? 'md:col-span-6' : 'md:col-span-6'}>
                    <label className="block text-stone-700 text-xs font-bold mb-1">
                      Tên bài toán Olympic <span className="text-orange-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ví dụ: Tính tổng 2 số, Dãy con tăng dài nhất (LIS), Tìm đường ngắn nhất..."
                      value={probTitle}
                      onChange={(e) => setProbTitle(e.target.value)}
                      className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-xs font-semibold focus:border-orange-500 transition-all bg-stone-50/50 focus:bg-white outline-none shadow-2xs"
                    />
                  </div>

                  <div className={currentMenu === 'problems' ? 'md:col-span-2' : 'md:col-span-3'}>
                    <label className="text-stone-700 text-xs font-bold mb-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      Giới hạn thời gian (ms) <span className="text-orange-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="100"
                      max="10000"
                      value={probTime}
                      onChange={(e) => setProbTime(Number(e.target.value))}
                      className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-xs font-mono font-bold bg-stone-50/50 focus:bg-white focus:border-orange-500 outline-none transition-all shadow-2xs text-stone-850"
                    />
                  </div>

                  <div className={currentMenu === 'problems' ? 'md:col-span-2' : 'md:col-span-3'}>
                    <label className="text-stone-700 text-xs font-bold mb-1 flex items-center gap-1.5">
                      <HardDrive className="w-3.5 h-3.5 text-orange-500" />
                      Giới hạn bộ nhớ (MB) <span className="text-orange-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="16"
                      max="1024"
                      value={probMem}
                      onChange={(e) => setProbMem(Number(e.target.value))}
                      className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-xs font-mono font-bold bg-stone-50/50 focus:bg-white focus:border-orange-500 outline-none transition-all shadow-2xs text-stone-850"
                    />
                  </div>

                  {currentMenu === 'problems' && (
                    <div className="md:col-span-2">
                      <label className="text-orange-600 text-xs font-bold mb-1 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-orange-500" />
                        Điểm số (1.0-5.0★)
                      </label>
                      <input
                        type="number"
                        required
                        min="1.0"
                        max="5.0"
                        step="0.1"
                        value={probPoints}
                        onChange={(e) => setProbPoints(Number(e.target.value))}
                        className="w-full px-3.5 py-2 border border-orange-200 rounded-xl text-xs font-mono font-bold text-orange-700 bg-orange-50/30 focus:bg-white focus:border-orange-500 outline-none transition-all shadow-2xs"
                      />
                    </div>
                  )}
                </div>

                {currentMenu === 'problems' && (
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-stone-100">
                    <div className="space-y-1">
                      <label className="text-stone-500 text-[11px] font-semibold">Chọn chủ đề lộ trình</label>
                      <select
                        value={GRAPH_TOPICS.some(t => t.id === probCategory) ? probCategory : ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) {
                            setProbCategory(val);
                            const topic = GRAPH_TOPICS.find(t => t.id === val);
                            if (topic && topic.subtopics && topic.subtopics.length > 0) {
                              setProbSubtopic(topic.subtopics[0]);
                            } else {
                              setProbSubtopic('');
                            }
                          }
                        }}
                        className="w-full px-3 py-1.5 bg-white border border-stone-300 focus:border-orange-500 rounded-xl font-semibold text-xs cursor-pointer outline-none transition-all"
                      >
                        <option value="">-- Chọn chủ đề tiêu chuẩn --</option>
                        {GRAPH_TOPICS.map((topic) => (
                          <option key={topic.id} value={topic.id}>
                            {topic.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-stone-500 text-[11px] font-semibold">Chọn chủ đề con (Subtopic)</label>
                      <select
                        value={probSubtopic}
                        onChange={(e) => setProbSubtopic(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white border border-stone-300 focus:border-orange-500 rounded-xl font-semibold text-xs cursor-pointer outline-none transition-all"
                      >
                        <option value="">-- Chọn chủ đề con --</option>
                        {(GRAPH_TOPICS.find(t => t.id === probCategory)?.subtopics || []).map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex-1 min-h-0 flex overflow-hidden">
                {(probFormViewMode === 'split' || probFormViewMode === 'edit') && (
                  <div className={`${probFormViewMode === 'split' ? 'w-1/2 border-r border-stone-200/90' : 'w-full'} flex flex-col h-full bg-white`}>
                    <div className="px-4 py-2 bg-stone-50/80 border-b border-stone-200/80 flex items-center justify-between text-xs font-semibold text-stone-600 shrink-0">
                      <span className="flex items-center gap-1.5 text-stone-700 font-bold">
                        <Code className="w-3.5 h-3.5 text-orange-500" />
                        Nội dung Mô tả Đề bài <span className="text-orange-500"></span>
                      </span>
                      <span className="text-[11px] font-mono text-stone-500">
                        {probDesc.length} ký tự &bull; {probDesc ? probDesc.split('\n').length : 0} dòng
                      </span>
                    </div>

                    <div className="flex-1 min-h-0 p-3 sm:p-4 flex flex-col">
                      <textarea
                        ref={probDescTextareaRef}
                        required
                        placeholder={`Nhập hoặc dán nội dung đề bài tại đây...\n\n💡 HỖ TRỢ CÔNG THỨC TOÁN HỌC LATEX:\n- Bạn có thể dán trực tiếp công thức LaTeX từ Word, Overleaf, VNOI, Codeforces.\n- Công thức nội dòng: $1 \\le N \\le 10^5$, $A_i \\le 10^9$\n- Công thức khối: $$\\sum_{i=1}^n A_i$$\n- Bảng Markdown: | Cột 1 | Cột 2 |\n- Khối code: \`\`\`cpp ... \`\`\``}
                        value={probDesc}
                        onChange={(e) => setProbDesc(e.target.value)}
                        className="w-full flex-1 p-3.5 bg-stone-50/40 hover:bg-white focus:bg-white border border-stone-200 focus:border-orange-500 rounded-xl text-xs font-mono leading-relaxed resize-none outline-none transition-all shadow-inner text-stone-900"
                      />
                    </div>
                  </div>
                )}

                {(probFormViewMode === 'split' || probFormViewMode === 'preview') && (
                  <div className={`${probFormViewMode === 'split' ? 'w-1/2' : 'w-full'} flex flex-col h-full bg-white overflow-hidden`}>
                    <div className="px-4 py-2 bg-orange-50/60 border-b border-orange-100/90 flex items-center justify-between text-xs font-semibold text-orange-900 shrink-0">
                      <span className="flex items-center gap-1.5 font-bold">
                        <Eye className="w-3.5 h-3.5 text-orange-600" />
                        Xem trước nội dung
                      </span>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 select-text bg-white">
                      {probDesc.trim() ? (
                        <div
                          className="markdown-rendered space-y-4 text-xs text-stone-850 leading-relaxed font-sans"
                          dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(probDesc) }}
                        />
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-center p-8 text-stone-400">
                          <div className="w-12 h-12 rounded-2xl bg-stone-100 flex items-center justify-center text-stone-400 mb-3">
                            <Calculator className="w-6 h-6" />
                          </div>
                          <p className="text-xs font-bold text-stone-600 mb-1">Chưa có nội dung xem trước</p>
                          <p className="text-[11px] text-stone-400 max-w-sm">
                            Gõ hoặc dán nội dung đề thi kèm công thức LaTeX vào khung bên trái, kết quả hiển thị toán học trực quan sẽ xuất hiện tức thì tại đây.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-6 py-3 bg-white border-t border-stone-200 shrink-0 flex items-center justify-between gap-4">
                <div className="text-[11px] text-stone-500 font-medium hidden sm:flex items-center gap-1.5">
                </div>

                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowProblemFormModal(false)}
                    className="px-5 py-2.5 bg-white hover:bg-stone-100 border border-stone-300 text-stone-700 rounded-xl text-xs font-bold cursor-pointer transition-all shadow-sm active:scale-98"
                  >
                    HỦY BỎ
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-extrabold cursor-pointer transition-all shadow-md active:scale-98 flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>{probEditingId ? 'CẬP NHẬT BÀI THI' : 'LƯU BÀI TẬP'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {showTestcaseFormModal && selectedProblem && (
        <div className="fixed inset-0 z-50 bg-stone-900/35 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          {currentMenu === 'olympic' ? (
            <div className="w-full max-w-6xl bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 z-[60]">
              <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-orange-50/70 via-white to-stone-50/50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-orange-100/80 border border-orange-200/80 flex items-center justify-center text-orange-600 shrink-0">
                    <Columns className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-extrabold text-sm sm:text-base text-stone-900 tracking-tight truncate">
                        {tcReadOnly
                          ? `CHI TIẾT TESTCASE: ${selectedProblem.title.toUpperCase()}`
                          : tcEditingId
                            ? `CẬP NHẬT TESTCASE: ${selectedProblem.title.toUpperCase()}`
                            : `THÊM TESTCASE CHO BÀI: ${selectedProblem.title.toUpperCase()}`}
                      </h3>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-orange-50 text-orange-700 border border-orange-200 shrink-0">
                        {selectedProblem.timeLimitMs}ms • {selectedProblem.memoryLimitMb}MB
                      </span>
                      {tcReadOnly && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                          Chế độ chỉ xem
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setTcWrapLines((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${!tcWrapLines
                      ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                      : 'bg-white hover:bg-stone-50 text-stone-600 border-stone-200'
                      }`}
                    title="Bật chế độ giữ nguyên hàng ngang để dễ nhìn ma trận nhiều cột hoặc số lớn"
                  >
                    {tcWrapLines ? 'Tự ngắt dòng' : 'Giữ hàng ngang ma trận'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowTestcaseFormModal(false);
                      setTcReadOnly(false);
                    }}
                    className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
                  >
                    <X className="w-4.5 h-4.5" />
                  </button>
                </div>
              </div>

              <form onSubmit={handleSaveTestcase} className="flex flex-col flex-1 min-h-0 overflow-hidden font-sans">
                <div className="px-5 sm:px-6 py-3 bg-stone-50/75 border-b border-stone-200/80 flex flex-wrap items-center justify-between gap-4 shrink-0">
                  <label className={`inline-flex items-center gap-2.5 select-none ${tcReadOnly ? 'cursor-default' : 'cursor-pointer'}`}>
                    <input
                      type="checkbox"
                      id="isSampleOlympic"
                      disabled={tcReadOnly}
                      checked={tcIsSample}
                      onChange={(e) => setTcIsSample(e.target.checked)}
                      className="w-4 h-4 accent-orange-500 rounded bg-white border border-stone-300 outline-none cursor-pointer disabled:cursor-default"
                    />
                    <span className="text-stone-800 text-xs font-bold">
                      Đặt làm Testcase ví dụ
                    </span>
                  </label>

                  {!tcIsSample && selectedContest?.scoringMode !== 'ICPC' && subtasks.length > 0 && (
                    <div className="flex items-center gap-2.5">
                      <label className="text-stone-600 text-xs font-bold whitespace-nowrap">
                        Thuộc Subtask:
                      </label>
                      <select
                        disabled={tcReadOnly}
                        value={tcSubtaskId}
                        onChange={(e) => setTcSubtaskId(e.target.value)}
                        className="px-3 py-1.5 bg-white border border-stone-200 focus:border-orange-500 rounded-xl font-bold text-xs text-stone-800 outline-none cursor-pointer disabled:bg-stone-100 disabled:cursor-default min-w-[230px]"
                      >
                        <option value="">-- Không thuộc Subtask nào / Chưa gán --</option>
                        {subtasks.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            Subtask #{sub.subtaskNum} ({sub.points} điểm) {sub.name ? `- ${sub.name}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex-1 min-h-[380px] grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-stone-200 bg-white overflow-y-auto md:overflow-hidden">
                  <div className="flex flex-col min-h-[260px] md:h-full overflow-hidden">
                    <div className="px-5 py-2.5 bg-stone-50/50 border-b border-stone-100 flex items-center justify-between gap-2 shrink-0">
                      <label className="text-stone-700 text-xs font-extrabold uppercase tracking-wide flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                        <span>Đầu vào mẫu</span>
                      </label>
                      <span className="text-[11px] font-mono font-semibold text-stone-500 bg-white px-2 py-0.5 rounded-md border border-stone-200/80">
                        {tcInput ? tcInput.split('\n').length : 0} dòng • {tcInput.length.toLocaleString()} ký tự
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col min-h-0 bg-white">
                      <textarea
                        readOnly={tcReadOnly}
                        wrap={tcWrapLines ? 'soft' : 'off'}
                        placeholder={"Nhập dữ liệu đầu vào (hỗ trợ ma trận lớn, dãy số 10^9, 10^18)...\nVí dụ:\n3 4\n1000000000 2000000000 3000000000 4000000000"}
                        value={tcInput}
                        onChange={(e) => setTcInput(e.target.value)}
                        className={`w-full flex-1 min-h-[300px] p-4 bg-[#fcfbf9] focus:bg-white border border-stone-200/90 focus:border-orange-500 rounded-xl text-[13px] leading-relaxed font-mono text-stone-800 outline-none resize-none transition-all ${tcWrapLines ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
                          }`}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col min-h-[260px] md:h-full overflow-hidden">
                    <div className="px-5 py-2.5 bg-stone-50/50 border-b border-stone-100 flex items-center justify-between gap-2 shrink-0">
                      <label className="text-stone-700 text-xs font-extrabold uppercase tracking-wide flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span>Đầu ra mong muốn {!tcReadOnly && <span className="text-orange-600">*</span>}</span>
                      </label>
                      <span className="text-[11px] font-mono font-semibold text-stone-500 bg-white px-2 py-0.5 rounded-md border border-stone-200/80">
                        {tcOutput ? tcOutput.split('\n').length : 0} dòng • {tcOutput.length.toLocaleString()} ký tự
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col min-h-0 bg-white">
                      <textarea
                        required={!tcReadOnly}
                        readOnly={tcReadOnly}
                        wrap={tcWrapLines ? 'soft' : 'off'}
                        placeholder={"Nhập kết quả đầu ra mong muốn tương ứng...\nVí dụ:\n10000000000"}
                        value={tcOutput}
                        onChange={(e) => setTcOutput(e.target.value)}
                        className={`w-full flex-1 min-h-[300px] p-4 bg-[#fcfbf9] focus:bg-white border border-stone-200/90 focus:border-orange-500 rounded-xl text-[13px] leading-relaxed font-mono text-stone-800 outline-none resize-none transition-all ${tcWrapLines ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
                          }`}
                      />
                    </div>
                  </div>
                </div>

                <div className="px-5 sm:px-6 py-3.5 bg-stone-50/70 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">

                  <div className="flex items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setShowTestcaseFormModal(false);
                        setTcReadOnly(false);
                      }}
                      className="px-5 py-2.5 bg-white hover:bg-stone-100 border border-stone-300 text-stone-700 rounded-xl text-xs font-bold cursor-pointer transition-all shadow-2xs"
                    >
                      {tcReadOnly ? 'ĐÓNG' : 'HỦY BỎ'}
                    </button>
                    {!tcReadOnly && (
                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-extrabold cursor-pointer transition-all shadow-sm flex items-center gap-1.5 active:scale-98"
                      >
                        <Check className="w-4 h-4" />
                        <span>{tcEditingId ? 'CẬP NHẬT TESTCASE' : 'LƯU TESTCASE'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>
          ) : (
            <div className="w-full max-w-lg light-glass-card rounded-2xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in z-[60]">
              <h3 className="font-extrabold text-base text-stone-900">
                {tcEditingId ? 'CẬP NHẬT TESTCASE' : `THÊM TESTCASE CHO BÀI: ${selectedProblem.title.toUpperCase()}`}
              </h3>

              <form onSubmit={handleSaveTestcase} className="space-y-4 text-sm font-sans">
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Đầu vào mẫu (Standard Input - stdin)</label>
                  <textarea
                    placeholder="Ví dụ: 5 10"
                    value={tcInput}
                    onChange={(e) => setTcInput(e.target.value)}
                    className="w-full h-24 px-3.5 py-2 teacher-textarea rounded-xl text-xs resize-none font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Đầu ra mong muốn (Expected Output - stdout)</label>
                  <textarea
                    required
                    placeholder="Ví dụ: 15"
                    value={tcOutput}
                    onChange={(e) => setTcOutput(e.target.value)}
                    className="w-full h-24 px-3.5 py-2 teacher-textarea rounded-xl text-xs resize-none font-mono"
                  />
                </div>

                <div className="flex items-center gap-2 py-1 select-none">
                  <input
                    type="checkbox"
                    id="isSample"
                    checked={tcIsSample}
                    onChange={(e) => setTcIsSample(e.target.checked)}
                    className="w-4 h-4 accent-orange-500 rounded bg-white border border-stone-300 outline-none cursor-pointer"
                  />
                  <label htmlFor="isSample" className="text-stone-700 text-xs font-bold cursor-pointer">
                    Đặt làm Testcase ví dụ
                  </label>
                </div>

                {!tcIsSample && selectedContest?.scoringMode !== 'ICPC' && subtasks.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-stone-500 text-xs font-semibold">Thuộc Subtask</label>
                    <select
                      value={tcSubtaskId}
                      onChange={(e) => setTcSubtaskId(e.target.value)}
                      className="w-full px-3 py-2 teacher-select rounded-xl font-bold text-xs cursor-pointer"
                      style={{ background: 'white' }}
                    >
                      <option value="">-- Không thuộc Subtask nào / Chưa gán --</option>
                      {subtasks.map(sub => (
                        <option key={sub.id} value={sub.id}>
                          Subtask #{sub.subtaskNum} ({sub.points} điểm) {sub.name ? `- ${sub.name}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex gap-3.5 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowTestcaseFormModal(false)}
                    className="flex-1 py-2.5 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer text-center transition-all shadow-sm"
                  >
                    HỦY BỎ
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold cursor-pointer text-center transition-all shadow-sm"
                  >
                    LƯU TESTCASE
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {showSubtaskFormModal && selectedProblem && (
        <div className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md light-glass-card rounded-2xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in z-[60]">
            <h3 className="font-extrabold text-base text-stone-900">
              {subtaskEditingId ? 'CẬP NHẬT SUBTASK' : `THÊM SUBTASK CHO BÀI: ${selectedProblem.title.toUpperCase()}`}
            </h3>

            <form onSubmit={handleSaveSubtask} className="space-y-4 text-sm font-sans">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Số thứ tự Subtask</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={subtaskNum}
                    onChange={(e) => setSubtaskNum(Number(e.target.value))}
                    className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-mono"
                    style={{ background: 'white' }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Điểm số</label>
                  <input
                    type="number"
                    required
                    min="0"
                    max="100"
                    value={subtaskPoints}
                    onChange={(e) => setSubtaskPoints(Number(e.target.value))}
                    className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-mono"
                    style={{ background: 'white' }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-stone-500 text-xs font-semibold">Tên Subtask / Ràng buộc (Tùy chọn)</label>
                <input
                  type="text"
                  placeholder="Ví dụ: N <= 100 hoặc Subtask 1"
                  value={subtaskName}
                  onChange={(e) => setSubtaskName(e.target.value)}
                  className="w-full px-3.5 py-2 teacher-input rounded-xl text-xs font-sans"
                />
              </div>

              <div className="flex gap-3.5 pt-3">
                <button
                  type="button"
                  onClick={() => setShowSubtaskFormModal(false)}
                  className="flex-1 py-2.5 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer text-center transition-all shadow-sm"
                >
                  HỦY BỎ
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold cursor-pointer text-center transition-all shadow-sm"
                >
                  LƯU SUBTASK
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showStudentProfileModal && inspectingStudent && (
        <div className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-5xl light-glass-card rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in z-[60]">
            <div className="p-5 border-b border-stone-200/80 flex justify-between items-center bg-stone-50/60 select-none">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-600">
                  <Laptop className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-stone-900">
                    HỒ SƠ THÍ SINH CHI TIẾT: {inspectingStudent.name.toUpperCase()}
                  </h3>
                  <p className="text-[10px] text-stone-500 font-bold font-mono uppercase tracking-wider mt-0.5">
                    SBD: {inspectingStudent.sbd}
                    {currentMenu !== 'olympic' && ` • ${inspectingStudent.school}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowStudentProfileModal(false);
                  setInspectingStudent(null);
                }}
                className="text-xs text-stone-500 hover:text-orange-500 underline cursor-pointer transition-all"
              >
                Đóng lại
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0" style={{ background: "#F5F7FB" }}>

              {currentMenu === 'olympic' ? (
                <div className="lg:col-span-5 flex flex-col gap-4">
                  <div className="bg-white/85 border border-stone-200/80 rounded-xl p-4 shadow-sm space-y-3 shrink-0">
                    <div className="border-b border-stone-150 pb-2 flex justify-between items-start">
                      <div>
                        <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Họ tên thí sinh</span>
                        <span className="text-sm font-bold text-stone-900">{inspectingStudent.name}</span>
                      </div>
                      <span className="px-2 py-0.5 bg-blue-50 border border-blue-200 text-blue-700 rounded text-[10px] font-bold">
                        {inspectingStudent.sessionStatus === 'JOINED'
                          ? 'Đang đợi ở Sảnh'
                          : inspectingStudent.sessionStatus === 'STARTED'
                            ? 'Đang làm bài'
                            : inspectingStudent.sessionStatus === 'COMPLETED'
                              ? 'Đã nộp bài'
                              : 'Đã hết giờ'}
                      </span>
                    </div>

                    <div className="text-[11px] flex items-center mt-2.5">
                      <span className="text-[11px] text-stone-400 font-bold uppercase select-none mr-1.5">ID:</span>
                      <span className="font-mono font-bold text-cyan-600">{inspectingStudent.sbd}</span>
                    </div>
                  </div>

                  {(() => {
                    const studentSubs = submissions.filter(s => s.studentId === inspectingStudent.studentId);
                    return (
                      <div className="bg-white/85 border border-stone-200/80 rounded-xl p-4 flex-1 flex flex-col min-h-[250px] shadow-sm overflow-hidden">
                        <span className="text-[10px] text-stone-500 font-bold uppercase tracking-wider block border-b border-stone-200/50 pb-2 mb-3">
                          LỊCH SỬ NỘP BÀI ({studentSubs.length})
                        </span>
                        <div className="flex-1 overflow-y-auto max-h-[350px] space-y-2 pr-1 text-xs">
                          {studentSubs.length === 0 ? (
                            <div className="text-center py-8 text-stone-400 italic">Chưa nộp bài nào.</div>
                          ) : (
                            studentSubs.map((sub) => {
                              const isAc = sub.result?.success || sub.result?.verdict === 'ACCEPTED' || sub.result?.verdict === 'AC';
                              const score = sub.result?.score;
                              return (
                                <div key={sub.id} className="p-2.5 bg-stone-50 hover:bg-stone-100/70 border border-stone-200/60 rounded-lg flex items-center justify-between transition-all">
                                  <div className="min-w-0 flex-1 pr-2">
                                    <p className="font-semibold text-stone-800 truncate">
                                      {getProblemLabel(sub.problemId)}: {sub.problem?.title || 'Bài thi'}
                                    </p>
                                    <p className="text-[10px] text-stone-500 font-mono mt-0.5">
                                      {sub.language.toUpperCase()} • {new Date(sub.createdAt).toLocaleTimeString()}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${isAc
                                      ? 'text-emerald-800 border-emerald-250 bg-emerald-100'
                                      : 'text-red-800 border-red-250 bg-red-100'
                                      }`}>
                                      {sub.result?.verdict ? getVerdictLabel(sub.result.verdict) : 'PENDING'}
                                      {score !== undefined && ` (${score}đ)`}
                                    </span>
                                    <button
                                      onClick={() => handleInspectSubmission(sub)}
                                      className="p-1 hover:text-orange-500 rounded hover:bg-stone-200/50 text-stone-500 transition-all cursor-pointer"
                                      title="Xem code"
                                    >
                                      <Code className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-white/85 border border-stone-200/80 rounded-xl p-4 flex gap-4 items-start shadow-sm">
                    <div className="shrink-0 space-y-1 select-none">
                      <span className="text-[9px] text-stone-400 font-bold uppercase tracking-wider block">Ảnh chân dung</span>
                      <div className="w-24 h-28 rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-center overflow-hidden shadow-sm">
                        {inspectingStudent.avatar ? (
                          <img
                            src={inspectingStudent.avatar.url}
                            alt="Portrait"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[9px] text-stone-400 font-bold">KHÔNG CÓ ẢNH</span>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 grid grid-cols-1 gap-y-2 min-w-0">
                      <div>
                        <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Họ tên thí sinh</span>
                        <span className="text-sm font-bold text-stone-900 truncate block">{inspectingStudent.name}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Số báo danh (SBD)</span>
                        <span className="text-[11px] font-mono font-bold text-cyan-600 block">{inspectingStudent.sbd}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Số điện thoại</span>
                        <span className="text-[11px] font-mono font-semibold text-stone-700 block">{inspectingStudent.phone || '(Chưa cung cấp)'}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Địa chỉ Email</span>
                        <span className="text-[11px] font-mono font-semibold text-stone-700 truncate block">{inspectingStudent.email || 'Không có email'}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Trường / Lớp</span>
                        <span className="text-[11px] font-semibold text-stone-700 truncate block">{inspectingStudent.school} • {inspectingStudent.class}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white/85 border border-stone-200/80 rounded-xl p-4 space-y-2 select-none shadow-sm flex flex-col justify-between">
                      <span className="text-[9px] text-stone-400 font-bold uppercase block">Ảnh CCCD đối soát</span>
                      <div className="w-full h-24 rounded-lg border border-stone-200 bg-stone-50 flex items-center justify-center overflow-hidden shadow-sm">
                        {inspectingStudent.cccd ? (
                          <img
                            src={inspectingStudent.cccd.url}
                            alt="CCCD"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-[9px] text-stone-400 font-bold">KHÔNG CÓ CCCD</span>
                        )}
                      </div>
                    </div>

                    <div className="bg-white/85 border border-stone-200/80 rounded-xl p-4 space-y-3 text-[11px] leading-snug shadow-sm">
                      <div>
                        <span className="text-[9px] text-stone-400 font-bold uppercase block select-none mb-1">Địa chỉ mạng (IP)</span>
                        <span className="font-mono font-bold text-stone-700 bg-stone-50 border border-stone-200 px-2 py-1 rounded block w-fit">{inspectingStudent.ipAddress || 'Chưa cung cấp'}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-stone-400 font-bold uppercase block select-none mb-1">Trạng thái làm bài</span>
                        <span className="font-semibold text-stone-700 block">{inspectingStudent.sessionStatus === 'JOINED' ? 'Đang đợi ở Sảnh' : inspectingStudent.sessionStatus === 'STARTED' ? 'Đang làm bài' : inspectingStudent.sessionStatus === 'COMPLETED' ? 'Đã nộp bài' : 'Đã hết giờ'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-stone-50/80 border border-stone-200/80 rounded-xl space-y-1.5 shadow-inner">
                    <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Thông số thiết bị (User Agent)</span>
                    <p className="text-[10px] font-mono text-stone-500 leading-normal break-all">
                      {inspectingStudent.userAgent || 'Không có thông tin thiết bị'}
                    </p>
                  </div>
                </div>
              )}

              <div className="lg:col-span-7 flex flex-col h-full min-h-[400px] space-y-3">
                <div className="flex justify-between items-center select-none shrink-0">
                  <h4 className="font-bold text-[10px] text-stone-500 tracking-wider uppercase">TIMELINE NHẬT KÝ THI ĐẤU & GIAN LẬN</h4>
                  <span className={`text-[9px] px-2 py-0.5 rounded border font-mono font-bold ${inspectingStudent.warningCount > 3
                    ? 'text-red-600 bg-red-100 border-red-200 animate-pulse'
                    : inspectingStudent.warningCount > 0
                      ? 'text-amber-600 bg-amber-100 border-amber-200'
                      : 'text-emerald-700 bg-emerald-100 border-emerald-200'
                    }`}>
                    PHÁT HIỆN {inspectingStudent.warningCount} CẢNH BÁO
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto border border-stone-200 rounded-xl divide-y divide-stone-150 font-mono text-xs pr-1 bg-white/85 shadow-inner min-h-[350px]">
                  {activeStudentLogs.map((log: any) => (
                    <div
                      key={log.id}
                      className="p-3 flex items-start gap-3 justify-between hover:bg-stone-50/50"
                      style={{ borderColor: "#d5d7d9" }}
                    >
                      <div className="space-y-1">
                        <span className={`px-2 py-0.5 border rounded-md font-bold text-[9px] ${log.action === 'TAB_BLUR' || log.action === 'DEVTOOLS' || log.action === 'SCREENSHOT' || log.action === 'MULTIPLE_TAB'
                          ? 'text-red-800 bg-red-100 border-red-200'
                          : 'text-stone-600 bg-stone-100 border-stone-200'
                          }`}>
                          {log.action}
                        </span>
                        <p className="text-stone-700 leading-relaxed text-[11px] mt-1.5 font-sans">
                          {log.payload || (
                            log.action === 'TAB_BLUR' ? 'Thí sinh đã rời khỏi màn hình thi (Alt+Tab hoặc chuyển ứng dụng).' :
                              log.action === 'TAB_FOCUS' ? 'Thí sinh đã quay trở lại màn hình làm bài.' :
                                log.action === 'RIGHT_CLICK' ? 'Thí sinh bấm chuột phải để mở menu phụ (bị chặn).' :
                                  log.action === 'DEVTOOLS' ? 'Thí sinh cố gắng mở F12 / DevTools công cụ nhà phát triển.' :
                                    log.action === 'SCREENSHOT' ? 'Thí sinh cố tin chụp ảnh màn hình phòng thi đấu (PrintScreen).' :
                                      log.action === 'FULLSCREEN_EXIT' ? 'Thí sinh đã thoát chế độ toàn màn hình (bắt buộc).' :
                                        log.action === 'IDLE' ? 'Thí sinh không tương tác chuột hay bàn phím trong 5 phút.' :
                                          log.action === 'MULTIPLE_TAB' ? 'Phát hiện mở nhiều tab thi đấu song song cùng tài khoản.' :
                                            log.action === 'START' ? 'Bắt đầu làm bài thi và khởi tạo hệ thống giám sát.' :
                                              log.action === 'COMPLETE' ? 'Thí sinh chủ động nộp bài và hoàn thành cuộc thi.' :
                                                log.action === 'REFRESH' ? 'Thí sinh tải lại trang phòng thi (F5).' :
                                                  log.action === 'COPY' ? 'Thí sinh thực hiện thao tác sao chép mã nguồn.' :
                                                    log.action === 'PASTE' ? 'Thí sinh thực hiện thao tác dán mã nguồn bên ngoài vào bài thi.' :
                                                      'Không có mô tả chi tiết'
                          )}
                        </p>
                      </div>
                      <span className="text-[10px] text-stone-400 flex-shrink-0 select-none">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}

                  {activeStudentLogs.length === 0 && !isLogsLoading && (
                    <div className="text-center py-12 text-stone-400 italic font-sans select-none">
                      Không phát hiện hoạt động vi phạm kỷ luật của thí sinh này.
                    </div>
                  )}
                  {isLogsLoading && (
                    <div className="text-center py-12 text-stone-500 font-sans select-none animate-pulse">
                      <Loader2 className="w-5 h-5 animate-spin text-orange-500 mx-auto mb-1.5" />
                      Đang đồng bộ logs vi phạm...
                    </div>
                  )}
                </div>
              </div>

            </div>

            <div className="p-4 bg-stone-50/90 border-t border-stone-200/80 flex justify-between items-center gap-3 select-none">
              <div className="text-[10px] text-stone-500">
                Phiên trạng thái: <strong className="text-stone-700 uppercase font-bold">{inspectingStudent.sessionStatus}</strong>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => toggleBlockStudent(inspectingStudent.studentId, inspectingStudent.sbd)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all active:scale-95 border ${blockedStudents[inspectingStudent.studentId]
                    ? 'bg-orange-500 hover:bg-orange-600 text-white border-orange-500/20 shadow-sm'
                    : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                    }`}
                >
                  {blockedStudents[inspectingStudent.studentId] ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      PHỤC HỒI THI
                    </>
                  ) : (
                    <>
                      <UserX className="w-3.5 h-3.5" />
                      ĐÌNH CHỈ / KHÓA THI
                    </>
                  )}
                </button>
                <button
                  onClick={() => {
                    setShowStudentProfileModal(false);
                    setInspectingStudent(null);
                  }}
                  className="px-4.5 py-1.5 bg-white border border-stone-200 text-stone-700 rounded-lg text-xs font-semibold hover:bg-stone-50 cursor-pointer shadow-sm transition-all"
                >
                  ĐÓNG CỬA SỔ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showCodeInspector && inspectingSub && (
        <div className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-7xl light-glass-card shadow-2xl overflow-hidden flex flex-col h-[85vh] animate-in fade-in zoom-in z-[60]">
            <div className="p-4 border-b border-stone-200/80 flex justify-between items-center bg-stone-50/60 select-none flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-600">
                  <Code className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-stone-900">
                    CODE INSPECTOR: {inspectingSub.student?.name} ({inspectingSub.student?.sbd})
                  </h3>
                  <p className="text-[10px] text-stone-500 font-bold font-mono uppercase tracking-wider mt-0.5">
                    {inspectingSub.problem?.title} • NGÔN NGỮ: {inspectingSub.language.toUpperCase()}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowCodeInspector(false);
                  setInspectingSub(null);
                }}
                className="text-xs text-stone-500 hover:text-orange-500 underline cursor-pointer transition-all"
              >
                Đóng lại
              </button>
            </div>

            <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
              <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white border-r border-stone-200/60">
                <div className="h-8 border-b border-stone-200 bg-stone-50 px-3 flex items-center text-[10px] font-mono text-stone-500 select-none">
                  MÃ NGUỒN GHI NHẬN HỆ THỐNG
                </div>
                <div className="flex-1 min-h-0">
                  <MonacoWrapper
                    value={inspectingSub.code}
                    onChange={() => { }}
                    language={inspectingSub.language}
                    readOnly={true}
                    showLockBanner={inspectingSub.result?.score === 100}
                  />
                </div>
              </div>

              <div
                style={{ width: '45%', minWidth: '380px', maxWidth: '560px' }}
                className="w-full flex-shrink-0 overflow-y-auto p-4 space-y-4 bg-stone-50/40 border-l border-stone-200/10 flex flex-col justify-between"
              >

                <div className="space-y-4">
                  <div className="space-y-1">
                    <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Kết quả tổng quan</span>
                    <div className="flex items-center gap-2 p-3.5 bg-white border border-stone-200/60 rounded-xl shadow-sm">
                      {inspectingSub.result?.success ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 animate-pulse" />
                      ) : (
                        <XCircle className="w-5 h-5 text-red-600" />
                      )}
                      <div>
                        <p className={`text-xs font-bold ${inspectingSub.result?.success ? 'text-emerald-700' : 'text-red-700'}`}>
                          {inspectingSub.result?.verdict || 'REJECT (WA)'}
                        </p>
                        <p className="text-[10px] text-stone-500 font-mono mt-0.5">
                          Đạt được: <strong className="text-orange-600">{inspectingSub.result?.score ?? 0} / 100</strong> điểm
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-white border border-stone-200/60 rounded-xl space-y-1 shadow-sm">
                      <div className="flex items-center gap-1 text-[9px] text-stone-400 font-bold uppercase select-none">
                        <Cpu className="w-3 h-3 text-stone-500" />
                        Thời gian chạy
                      </div>
                      <span className="font-mono font-bold text-stone-700">
                        {inspectingSub.result?.runtimeMs ?? 0} ms
                      </span>
                    </div>
                    <div className="p-3 bg-white border border-stone-200/60 rounded-xl space-y-1 shadow-sm">
                      <div className="flex items-center gap-1 text-[9px] text-stone-400 font-bold uppercase select-none">
                        <HardDrive className="w-3 h-3 text-stone-500" />
                        Testcases đúng
                      </div>
                      <span className="font-mono font-bold text-stone-700">
                        {inspectingSub.result?.passedCases ?? 0} / {inspectingSub.result?.totalCases ?? 0}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[9px] text-stone-400 font-bold uppercase block select-none">Thông số chẩn đoán</span>
                    <div className="max-h-[380px] overflow-y-auto pr-1">
                      <StructuredFeedbackView submission={inspectingSub} compact={true} />
                    </div>
                  </div>

                  {(() => {
                    const logs = inspectingSub.result?.detailedLogs;
                    if (!logs || !logs.includes('=== AI_FEEDBACK ===')) return null;
                    const parts = logs.split('=== AI_FEEDBACK ===');
                    const aiPart = parts[1]?.trim();
                    if (!aiPart) return null;
                    let parsed: any = null;
                    try {
                      let cleaned = aiPart;
                      if (cleaned.startsWith('```')) {
                        cleaned = cleaned.replace(/^```(json)?\n?/, '');
                        cleaned = cleaned.replace(/\n?```$/, '');
                      }
                      parsed = JSON.parse(cleaned);
                    } catch (e) {
                      parsed = { overview: aiPart };
                    }
                    return (
                      <div className="space-y-1.5 border-t border-stone-200 pt-3.5">
                        <div className="flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 text-orange-500 fill-orange-500/10" />
                          <span className="text-[11.5px] text-stone-500 font-bold uppercase block select-none">AI Nhận xét</span>
                        </div>
                        <div className="p-3 bg-amber-500/5 border border-amber-200/60 rounded-xl space-y-2 text-xs">
                          {parsed.overview && (
                            <p className="text-[13px] text-amber-900 italic font-medium leading-relaxed">"{parsed.overview}"</p>
                          )}
                          {parsed.strengths && parsed.strengths.length > 0 && (
                            <div>
                              <span className="text-[11.5px] font-bold text-amber-800 uppercase block">Ưu điểm:</span>
                              <ul className="list-disc pl-3.5 text-[12px] text-stone-600 space-y-0.5 mt-0.5 font-medium">
                                {parsed.strengths.map((str: string, i: number) => (
                                  <li key={i}>{str}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {parsed.improvements && parsed.improvements.length > 0 && (
                            <div>
                              <span className="text-[11.5px] font-bold text-red-800 uppercase block">Điểm cần cải thiện:</span>
                              <ul className="list-disc pl-3.5 text-[12px] text-stone-600 space-y-0.5 mt-0.5 font-medium">
                                {parsed.improvements.map((imp: string, i: number) => (
                                  <li key={i}>{imp}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <button
                  onClick={() => {
                    setShowCodeInspector(false);
                    setInspectingSub(null);
                  }}
                  className="w-full mt-4 py-2 bg-white hover:bg-stone-50 border border-stone-200 text-[10px] font-bold tracking-wider uppercase text-stone-700 rounded-xl cursor-pointer transition-all shadow-sm"
                >
                  ĐÓNG CODE INSPECTOR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {inspectingProblemStats && (
        <div className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-sm flex items-center justify-end font-sans">
          <div className="w-[480px] h-full bg-white shadow-2xl border-l border-stone-200 flex flex-col p-6 animate-slide-in select-none">
            <div className="flex justify-between items-center border-b border-stone-200/60 pb-3 flex-shrink-0">
              <div>
                <span className="text-[10px] text-orange-600 font-extrabold uppercase tracking-wider">Thống kê chi tiết bài tập</span>
                <h4 className="text-sm font-extrabold text-stone-900 mt-0.5">{inspectingProblemStats.title}</h4>
              </div>
              <button
                onClick={() => setInspectingProblemStats(null)}
                className="w-7 h-7 rounded-lg hover:bg-stone-50 border border-stone-200 flex items-center justify-center text-stone-400 hover:text-stone-700 cursor-pointer transition-all"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto mt-4 space-y-5 pr-1 scrollbar-thin">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-stone-55 p-2.5 rounded-xl border border-stone-200/60 text-center">
                  <span className="text-[8px] text-stone-400 font-bold uppercase block">Độ khó / Chủ đề</span>
                  <span className="text-[10px] font-bold text-stone-700 capitalize mt-1 block">
                    {inspectingProblemStats.category || 'arrays'}
                  </span>
                </div>
                <div className="bg-stone-55 p-2.5 rounded-xl border border-stone-200/60 text-center">
                  <span className="text-[8px] text-stone-400 font-bold uppercase block">Giới hạn t/g</span>
                  <span className="text-[10px] font-bold text-stone-700 mt-1 block">
                    {inspectingProblemStats.timeLimitMs} ms
                  </span>
                </div>
                <div className="bg-stone-55 p-2.5 rounded-xl border border-stone-200/60 text-center">
                  <span className="text-[8px] text-stone-400 font-bold uppercase block">Bộ nhớ</span>
                  <span className="text-[10px] font-bold text-stone-700 mt-1 block">
                    {inspectingProblemStats.memoryLimitMb} MB
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-white border border-stone-200/65 rounded-xl space-y-1 shadow-sm">
                  <div className="flex items-center gap-1 text-[9px] text-stone-400 font-bold uppercase">
                    Lượt nộp (AC / Tổng)
                  </div>
                  <span className="font-mono font-bold text-stone-850 text-sm">
                    <strong className="text-emerald-600">{inspectingProblemStats.acCount}</strong> / {inspectingProblemStats.totalSubs}
                  </span>
                </div>
                <div className="p-3 bg-white border border-stone-200/65 rounded-xl space-y-1 shadow-sm">
                  <div className="flex items-center gap-1 text-[9px] text-stone-400 font-bold uppercase">
                    Học sinh (AC / Thử)
                  </div>
                  <span className="font-mono font-bold text-stone-850 text-sm">
                    <strong className="text-emerald-700">{inspectingProblemStats.distinctSolved}</strong> / {inspectingProblemStats.distinctAttempted}
                  </span>
                </div>
              </div>

              <div className="space-y-1 bg-white p-3.5 border border-stone-200 rounded-xl shadow-sm">
                <div className="flex justify-between items-center text-[10px] font-bold">
                  <span className="text-stone-450 uppercase">Tỷ lệ chính xác của bài tập</span>
                  <span className="text-orange-600">{inspectingProblemStats.successRate}%</span>
                </div>
                <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-400 to-amber-500"
                    style={{ width: `${inspectingProblemStats.successRate}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2 bg-white p-4 border border-stone-200 rounded-xl shadow-sm">
                <div>
                  <h5 className="font-extrabold text-[10px] text-stone-550 uppercase tracking-wider">Bản đồ Testcases (Heatmap)</h5>
                  <p className="text-[9px] text-stone-400">Hiển thị tỷ lệ thông qua và lỗi phổ biến của từng bộ testcase.</p>
                </div>

                {isProblemSubmissionsLoading ? (
                  <div className="text-center py-6 text-stone-500 font-sans text-xs">
                    <Loader2 className="w-4 h-4 animate-spin text-orange-500 mx-auto mb-1" />
                    Đang tải dữ liệu testcases...
                  </div>
                ) : problemSubmissions.length === 0 ? (
                  <div className="text-center py-6 text-stone-400 italic text-xs">
                    Chưa có lượt nộp bài nào cho bài tập này.
                  </div>
                ) : (
                  <div className="grid grid-cols-5 gap-2.5 pt-1">
                    {getTestcaseHeatmap(10).map((tc) => {
                      const passRate = tc.totalCount > 0 ? (tc.passedCount / tc.totalCount) * 100 : 0;

                      let mainError = '';
                      let maxErrCount = 0;
                      Object.entries(tc.failedVerdicts).forEach(([v, c]) => {
                        const count = c as number;
                        if (count > maxErrCount) {
                          maxErrCount = count;
                          mainError = v;
                        }
                      });

                      let bgHex = 'bg-stone-50 text-stone-400 border-stone-200';
                      if (tc.totalCount > 0) {
                        if (passRate === 100) {
                          bgHex = 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100';
                        } else if (passRate > 50) {
                          bgHex = 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100';
                        } else {
                          bgHex = 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100';
                        }
                      }

                      return (
                        <div
                          key={tc.tcNum}
                          className={`p-2 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer ${bgHex}`}
                          title={`Testcase #${tc.tcNum}: Điểm qua ${tc.passedCount}/${tc.totalCount} (${passRate.toFixed(0)}%)${mainError ? `\nLỗi chính: ${mainError}` : ''
                            }`}
                        >
                          <span className="text-[10px] font-bold font-mono">#${tc.tcNum}</span>
                          <span className="text-[8px] font-semibold mt-0.5">
                            ${passRate.toFixed(0)}%
                          </span>
                          {mainError && (
                            <span className="text-[7.5px] font-bold uppercase text-red-500 scale-90 mt-0.5">
                              ${mainError}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <span className="text-[10px] text-stone-450 font-bold uppercase block">Danh sách bài nộp gần đây</span>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {isProblemSubmissionsLoading ? (
                    <div className="text-center py-6 text-stone-500 font-sans text-xs">
                      <Loader2 className="w-4 h-4 animate-spin text-orange-500 mx-auto" />
                    </div>
                  ) : problemSubmissions.length === 0 ? (
                    <div className="text-center py-6 text-stone-400 italic text-xs bg-white border border-stone-200 rounded-xl">
                      Không tìm thấy lượt nộp nào.
                    </div>
                  ) : (
                    problemSubmissions.map((sub: any) => (
                      <div
                        key={sub.id}
                        className="bg-white border border-stone-200 rounded-xl p-3 shadow-sm hover:border-orange-250 transition-all flex justify-between items-center text-xs"
                      >
                        <div>
                          <div className="font-bold text-stone-850">{sub.student?.name || 'Ẩn danh'}</div>
                          <div className="text-[9px] text-stone-400 font-mono mt-0.5">
                            {new Date(sub.createdAt).toLocaleString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                              day: '2-digit',
                              month: '2-digit'
                            })} - {getLanguageLabel(sub.language)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${sub.result?.success
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-750 border border-red-200'
                            }`}>
                            {sub.result?.verdict || 'REJECT (WA)'} ({sub.result?.score ?? 0}đ)
                          </span>
                          <button
                            onClick={() => handleInspectSubmission(sub)}
                            className="p-1 bg-stone-50 hover:bg-stone-100 text-stone-500 border border-stone-200 rounded-lg cursor-pointer"
                            title="Xem code bài nộp"
                          >
                            <Code className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={() => setInspectingProblemStats(null)}
              className="w-full mt-5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-[10px] font-bold tracking-wider uppercase rounded-xl cursor-pointer transition-all shadow-sm shadow-stone-900/10"
            >
              ĐÓNG THỐNG KÊ CHI TIẾT
            </button>
          </div>
        </div>
      )}

      {showOlympicProblemPreviewModal && (
        <div className="fixed inset-0 z-[70] bg-stone-900/40 backdrop-blur-md flex items-center justify-center p-4 select-none">
          <div className="w-full max-w-3xl light-glass-card rounded-2xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in border border-stone-200/80 bg-white/95 flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between pb-3 border-b border-stone-200 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8.5 h-8.5 rounded-xl bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600">
                  <Eye className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-stone-900 uppercase tracking-wide">
                    Xem trước hiển thị
                  </h3>
                  <p className="text-[10px] text-stone-500 font-medium mt-0.5">
                    Cách bài toán hiển thị trực quan cho thí sinh ở góc nhìn Đấu trường Arena
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOlympicProblemPreviewModal(false)}
                className="p-1.5 hover:bg-stone-100 rounded-lg text-stone-500 hover:text-stone-800 transition-colors border-none cursor-pointer"
                title="Đóng xem trước"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1">
              <ProblemDescription
                problem={{
                  id: (showProblemFormModal ? probEditingId : selectedProblem?.id) || 'preview-id',
                  contestId: selectedContest?.id || 'preview-contest-id',
                  title: (showProblemFormModal ? probTitle : (selectedProblem?.title || probTitle)) || 'Tên bài toán (Chưa nhập)',
                  description: (showProblemFormModal ? probDesc : (selectedProblem?.description || probDesc)) || '*Chưa có nội dung mô tả đề bài.*',
                  timeLimitMs: (showProblemFormModal ? probTime : (selectedProblem?.timeLimitMs || probTime)) || 1000,
                  memoryLimitMb: (showProblemFormModal ? probMem : (selectedProblem?.memoryLimitMb || probMem)) || 256,
                  orderIndex: 0,
                  points: (showProblemFormModal ? probPoints : (selectedProblem?.points || probPoints)) || 100,
                  category: (showProblemFormModal ? probCategory : (selectedProblem?.category || probCategory)) || 'Olympic',
                  testCases: testcases || [],
                }}
              />
            </div>

            <div className="pt-3 border-t border-stone-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowOlympicProblemPreviewModal(false)}
                className="px-5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl text-xs cursor-pointer transition-all border border-stone-200 shadow-sm"
              >
                ĐÓNG XEM TRƯỚC
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherDashboard;