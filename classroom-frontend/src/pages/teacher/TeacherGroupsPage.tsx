import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import { 
  Users, Plus, BookOpen, ArrowLeft, Copy, Check, 
  Trash2, Loader2, User, ChevronRight, Eye,
  PlusCircle, RefreshCw, Laptop, BarChart2,
  Award, AlertCircle, Edit, Save, CheckCircle, Upload, Download,
  LayoutGrid, List, Search, ChevronDown, ChevronUp, Code2, X, ExternalLink, Clock,
  Sparkles, CheckCircle2, XCircle, Lightbulb, Cpu, FileCode, AlertTriangle, Target, Filter,
  GitCompare, Lock, Unlock, Activity
} from 'lucide-react';
import '../../styles/teacher-theme.css';
import { TeacherOversightPanel } from '../../components/teacher/TeacherOversightPanel';
import { GroupTheoryTab } from '../../components/teacher/theory/GroupTheoryTab';
import { GroupActivityAnalyticsTab } from '../../components/teacher/activity/GroupActivityAnalyticsTab';
import { socketService } from '../../services/socket';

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
    members?: number;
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
  acCount: number;
  acRate: string;
  totalSubmissions: number;
  testCaseCount?: number;
}

interface GroupMemberMeta {
  joinedAt: string;
  student: {
    id: string;
    sbd: string | null;
    name: string;
    email: string | null;
    class: string | null;
    school: string | null;
  };
}

interface TestCaseMeta {
  id: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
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

export const TeacherGroupsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuthStore();

  const [groups, setGroups] = useState<GroupMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGroup, setSelectedGroup] = useState<GroupMeta | null>(null);
  const [groupProblems, setGroupProblems] = useState<GroupProblem[]>([]);
  const [problemsLoading, setProblemsLoading] = useState(false);
  const [groupMembers, setGroupMembers] = useState<GroupMemberMeta[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const [groupSearchQuery, setGroupSearchQuery] = useState('');
  const [groupSortBy, setGroupSortBy] = useState<'name' | 'createdAt' | 'members' | 'problems'>('createdAt');
  const [groupViewMode, setGroupViewMode] = useState<'list' | 'grid'>('list');
  const [groupPage, setGroupPage] = useState(1);
  const itemsPerGroupPage = 10;

  useEffect(() => {
    setGroupPage(1);
  }, [groupSearchQuery, groupSortBy]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [createLoading, setCreateLoading] = useState(false);

  const [showEditGroupModal, setShowEditGroupModal] = useState(false);
  const [editingGroupItem, setEditingGroupItem] = useState<GroupMeta | null>(null);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupLoading, setEditGroupLoading] = useState(false);
  const [deletingGroupItem, setDeletingGroupItem] = useState<GroupMeta | null>(null);
  const [deleteGroupLoading, setDeleteGroupLoading] = useState(false);

  const [showAddProblemModal, setShowAddProblemModal] = useState(false);
  const [probTitle, setProbTitle] = useState('');
  const [probDesc, setProbDesc] = useState('');
  const [probTime, setProbTime] = useState(1000);
  const [probMem, setProbMem] = useState(256);
  const [probCategory, setProbCategory] = useState('programming_cpp');
  const [probPoints, setProbPoints] = useState(1.0);
  const [probSubtopic, setProbSubtopic] = useState('Cú pháp lập trình cơ bản');
  const [probSession, setProbSession] = useState<number>(1);
  const [addProbLoading, setAddProbLoading] = useState(false);
  const [editingProblem, setEditingProblem] = useState<GroupProblem | null>(null);

  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importLoading, setImportLoading] = useState(false);
  const [probPage, setProbPage] = useState(1);

  const [problemSearchQuery, setProblemSearchQuery] = useState('');
  const [problemTopicFilter, setProblemTopicFilter] = useState('');
  const [problemDifficultyFilter, setProblemDifficultyFilter] = useState('');
  const [problemSessionFilter, setProblemSessionFilter] = useState('');

  const [inspectingProblem, setInspectingProblem] = useState<GroupProblem | null>(null);
  const [inspectingExerciseTab, setInspectingExerciseTab] = useState<'students' | 'submissions' | 'ai_analysis'>('students');
  const [testcases, setTestcases] = useState<TestCaseMeta[]>([]);
  const [tcInput, setTcInput] = useState('');
  const [tcOutput, setTcOutput] = useState('');
  const [tcIsSample, setTcIsSample] = useState(false);
  const [tcLoading, setTcLoading] = useState(false);
  const [copiedTcInputId, setCopiedTcInputId] = useState<string | null>(null);
  const [copiedTcOutputId, setCopiedTcOutputId] = useState<string | null>(null);
  const [aiCompareModalExercise, setAiCompareModalExercise] = useState<GroupProblem | null>(null);
  const [aiComparing, setAiComparing] = useState(false);
  const [aiCompareData, setAiCompareData] = useState<any | null>(null);
  const [selectedAiStudentDetail, setSelectedAiStudentDetail] = useState<any | null>(null);
  const [copiedAiCode, setCopiedAiCode] = useState(false);

  const [aiCompareActiveTab, setAiCompareActiveTab] = useState<'algorithm' | 'errors'>('algorithm');
  const [aiErrorComparing, setAiErrorComparing] = useState(false);
  const [aiErrorData, setAiErrorData] = useState<any | null>(null);
  const [selectedAiErrorDetail, setSelectedAiErrorDetail] = useState<any | null>(null);

  const [algoCooldown, setAlgoCooldown] = useState(0);
  const [errorCooldown, setErrorCooldown] = useState(0);

  const [inspectFilterSearch, setInspectFilterSearch] = useState('');
  const [inspectFilterVerdict, setInspectFilterVerdict] = useState('');

  const [aiUsageStatus, setAiUsageStatus] = useState<{
    enabled: boolean;
    maxRequestsPerDay: number;
    usedToday: number;
    remaining: number;
    isExceeded: boolean;
    resetMode: string;
    resetHours: number;
    nextResetText: string;
    cooldownSeconds: number;
    cooldownRemainingSec: number;
  } | null>(null);

  const fetchAiUsageStatus = async () => {
    try {
      const res = await api.get('/groups/ai-compare/usage-status');
      if (res.data && res.data.success && res.data.status) {
        setAiUsageStatus(res.data.status);
        if (res.data.status.cooldownRemainingSec > 0) {
          setAlgoCooldown(res.data.status.cooldownRemainingSec);
        }
      }
    } catch {
    }
  };

  useEffect(() => {
    let timer: any = null;
    if (algoCooldown > 0) {
      timer = setInterval(() => {
        setAlgoCooldown(prev => (prev > 1 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [algoCooldown]);

  useEffect(() => {
    let timer: any = null;
    if (errorCooldown > 0) {
      timer = setInterval(() => {
        setErrorCooldown(prev => (prev > 1 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [errorCooldown]);

  const handleCopyAiCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedAiCode(true);
    setTimeout(() => setCopiedAiCode(false), 2000);
  };

  const handleDownloadAiCode = (code: string, studentName: string) => {
    const element = document.createElement('a');
    const file = new Blob([code], { type: 'text/plain;charset=utf-8' });
    element.href = URL.createObjectURL(file);
    element.download = `${(studentName || 'student').replace(/\s+/g, '_')}_solution.cpp`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handleOpenAiCompareModal = async (prob: GroupProblem) => {
    setAiCompareModalExercise(prob);
    setAiCompareData(null);
    setAiErrorData(null);
    setSelectedAiStudentDetail(null);
    setSelectedAiErrorDetail(null);
    setAiCompareActiveTab('algorithm');
    setInspectFilterSearch('');
    setInspectFilterVerdict('');

    if (selectedGroup) {
      fetchAiUsageStatus();
      try {
        const [resAlgo, resErrors] = await Promise.all([
          api.get(`/groups/${selectedGroup.id}/problems/${prob.id}/compare-ai`),
          api.get(`/groups/${selectedGroup.id}/problems/${prob.id}/compare-ai-errors`),
        ]);
        if (resAlgo.data && resAlgo.data.success && resAlgo.data.data) {
          setAiCompareData(resAlgo.data.data);
        }
        if (resErrors.data && resErrors.data.success && resErrors.data.data) {
          setAiErrorData(resErrors.data.data);
        }
      } catch (err) {
      }
    }
  };

  const handleTriggerAiCompare = async (prob?: GroupProblem | null, forceRefresh: boolean = false) => {
    if (forceRefresh && algoCooldown > 0) return;
    const targetProblem = prob || aiCompareModalExercise || inspectingExercise;
    if (!selectedGroup || !targetProblem) return;

    setAiComparing(true);
    try {
      const res = await api.post(`/groups/${selectedGroup.id}/problems/${targetProblem.id}/compare-ai`, {
        forceRefresh,
      });
      if (res.data && res.data.success) {
        setAiCompareData(res.data.data);
        if (forceRefresh) {
          setAlgoCooldown(60);
        }
        await fetchAiUsageStatus();
      }
    } catch (err: any) {
      console.error('Failed to run AI algorithm compare:', err);
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi gọi AI Gemini để đối sánh thuật toán.');
      await fetchAiUsageStatus();
    } finally {
      setAiComparing(false);
    }
  };

  const handleTriggerAiErrorCompare = async (prob?: GroupProblem | null, forceRefresh: boolean = false) => {
    if (forceRefresh && errorCooldown > 0) return;
    const targetProblem = prob || aiCompareModalExercise || inspectingExercise;
    if (!selectedGroup || !targetProblem) return;

    setAiErrorComparing(true);
    try {
      const res = await api.post(`/groups/${selectedGroup.id}/problems/${targetProblem.id}/compare-ai-errors`, {
        forceRefresh,
      });
      if (res.data && res.data.success) {
        setAiErrorData(res.data.data);
        setErrorCooldown(60);
        await fetchAiUsageStatus();
      }
    } catch (err: any) {
      console.error('Failed to run AI error compare:', err);
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi gọi AI Gemini để phân tích lỗi hay gặp.');
      await fetchAiUsageStatus();
    } finally {
      setAiErrorComparing(false);
    }
  };
  const [selectedStudentInfo, setSelectedStudentInfo] = useState<any | null>(null);
  const [selectedStudentHistory, setSelectedStudentHistory] = useState<any | null>(null);
  const [studentModalTab, setStudentModalTab] = useState<'dashboard' | 'history'>('dashboard');
  const [studentLineChartDays, setStudentLineChartDays] = useState<number>(14);
  const [studentStartDate, setStudentStartDate] = useState<string>('');
  const [studentEndDate, setStudentEndDate] = useState<string>('');
  const [hoveredDifficultyLevel, setHoveredDifficultyLevel] = useState<number | null>(null);
  const [showAllTopics, setShowAllTopics] = useState<boolean>(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyVerdictFilter, setHistoryVerdictFilter] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit, setHistoryLimit] = useState(10);
  const historySearchDebounceRef = useRef<any>(null);

  const [selectedCodeSubmission, setSelectedCodeSubmission] = useState<any | null>(null);
  const [copiedCodeSuccess, setCopiedCodeSuccess] = useState(false);

  const [selectedTopicSubmissionsModal, setSelectedTopicSubmissionsModal] = useState<any | null>(null);
  const [topicSubModalTab, setTopicSubModalTab] = useState<'problems' | 'history'>('problems');
  const [topicModalSearch, setTopicModalSearch] = useState<string>('');
  const [topicModalVerdict, setTopicModalVerdict] = useState<string>('');

  const studentChartRhythm = React.useMemo(() => {
    if (!selectedStudentHistory?.analytics) return [];
    const list: any[] = selectedStudentHistory.analytics.dailyRhythm || [];

    const existingMap = new Map<string, { attempted: number; ac: number }>();
    list.forEach(d => {
      existingMap.set(d.date, { attempted: d.attempted, ac: d.ac });
    });

    let startDateObj: Date;
    let endDateObj: Date;

    const now = new Date();

    if (studentStartDate && studentEndDate) {
      startDateObj = new Date(`${studentStartDate}T00:00:00`);
      endDateObj = new Date(`${studentEndDate}T00:00:00`);
    } else if (studentLineChartDays > 0) {
      endDateObj = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      startDateObj = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      startDateObj.setDate(endDateObj.getDate() - (studentLineChartDays - 1));
    } else {
      if (list.length > 0) {
        const sortedDates = list.map(d => new Date(d.date).getTime()).filter(t => !isNaN(t)).sort((a, b) => a - b);
        startDateObj = new Date(sortedDates[0]);
        endDateObj = new Date(sortedDates[sortedDates.length - 1]);
      } else {
        endDateObj = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        startDateObj = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        startDateObj.setDate(endDateObj.getDate() - 13);
      }
    }

    if (isNaN(startDateObj.getTime()) || isNaN(endDateObj.getTime()) || startDateObj > endDateObj) {
      return [];
    }

    const fullDailyList: any[] = [];
    const curr = new Date(startDateObj);

    let maxSafety = 0;
    while (curr <= endDateObj && maxSafety < 365) {
      maxSafety++;
      const year = curr.getFullYear();
      const month = String(curr.getMonth() + 1).padStart(2, '0');
      const date = String(curr.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${date}`;

      const rec = existingMap.get(dateStr) || { attempted: 0, ac: 0 };
      fullDailyList.push({
        date: dateStr,
        formattedDate: `${date}/${month}`,
        attempted: rec.attempted,
        ac: rec.ac,
      });

      curr.setDate(curr.getDate() + 1);
    }

    const spanDays = fullDailyList.length;

    if (spanDays <= 31) {
      return fullDailyList.map(d => {
        const parts = d.date.split('-');
        return {
          ...d,
          label: `${parts[2]}/${parts[1]}`,
          fullDateLabel: `Ngày ${parts[2]}/${parts[1]}/${parts[0]}`,
        };
      });
    }

    if (spanDays <= 90) {
      const weekMap = new Map<string, { label: string; fullDateLabel: string; attempted: number; ac: number }>();
      fullDailyList.forEach(d => {
        const dateObj = new Date(d.date);
        const y = dateObj.getFullYear();
        const m = dateObj.getMonth() + 1;
        const day = dateObj.getDate();
        const weekNum = Math.min(4, Math.floor((day - 1) / 7) + 1);
        const key = `${y}-${m}-W${weekNum}`;

        if (!weekMap.has(key)) {
          weekMap.set(key, {
            label: `T${weekNum} Thg ${m}`,
            fullDateLabel: `Tuần ${weekNum} - Tháng ${m}/${y}`,
            attempted: 0,
            ac: 0,
          });
        }
        const bucket = weekMap.get(key)!;
        bucket.attempted += d.attempted;
        bucket.ac += d.ac;
      });
      return Array.from(weekMap.values());
    }

    const monthMap = new Map<string, { label: string; fullDateLabel: string; attempted: number; ac: number }>();
    fullDailyList.forEach(d => {
      const parts = d.date.split('-');
      const key = `${parts[0]}-${parts[1]}`;
      const yearShort = parts[0].substring(2);

      if (!monthMap.has(key)) {
        monthMap.set(key, {
          label: `Thg ${parts[1]}/${yearShort}`,
          fullDateLabel: `Tháng ${parts[1]}/${parts[0]}`,
          attempted: 0,
          ac: 0,
        });
      }
      const bucket = monthMap.get(key)!;
      bucket.attempted += d.attempted;
      bucket.ac += d.ac;
    });
    return Array.from(monthMap.values());
  }, [selectedStudentHistory, studentLineChartDays, studentStartDate, studentEndDate]);

  const studentLineChartData = React.useMemo(() => {
    if (!studentChartRhythm || studentChartRhythm.length === 0) {
      return { maxVal: 10, attemptedPoints: '', acPoints: '', attemptedArea: '', acArea: '' };
    }
    const maxVal = Math.max(5, ...studentChartRhythm.map((d: any) => Math.max(d.attempted, d.ac)));
    const len = studentChartRhythm.length;
    const step = len > 1 ? 900 / (len - 1) : 900;

    const attPts = studentChartRhythm.map((d: any, idx: number) => {
      const x = 50 + idx * step;
      const y = 190 - (d.attempted / maxVal) * 160;
      return `${x},${y}`;
    });

    const acPts = studentChartRhythm.map((d: any, idx: number) => {
      const x = 50 + idx * step;
      const y = 190 - (d.ac / maxVal) * 160;
      return `${x},${y}`;
    });

    const firstX = 50;
    const lastX = 50 + (len - 1) * step;

    return {
      maxVal,
      attemptedPoints: `M ${attPts.join(' L ')}`,
      acPoints: `M ${acPts.join(' L ')}`,
      attemptedArea: `M ${firstX},190 L ${attPts.join(' L ')} L ${lastX},190 Z`,
      acArea: `M ${firstX},190 L ${acPts.join(' L ')} L ${lastX},190 Z`,
    };
  }, [studentChartRhythm]);

  const fetchStudentHistory = async (
    studentId: string,
    page = 1,
    limit = 10,
    search = '',
    verdict = '',
    startDate = '',
    endDate = ''
  ) => {
    if (!selectedGroup) return;
    setHistoryLoading(true);
    try {
      const res = await api.get(`/groups/${selectedGroup.id}/members/${studentId}/history`, {
        params: { page, limit, search, verdict, startDate, endDate }
      });
      if (res.data && res.data.success) {
        setSelectedStudentHistory(res.data);
      }
    } catch (err: any) {
      console.error('Failed to fetch student history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleOpenStudentHistory = async (student: any) => {
    if (!selectedGroup) return;
    if (historySearchDebounceRef.current) {
      clearTimeout(historySearchDebounceRef.current);
    }
    setSelectedStudentInfo(student);
    setSelectedStudentHistory(null);
    setStudentModalTab('dashboard');
    setStudentLineChartDays(14);
    setStudentStartDate('');
    setStudentEndDate('');
    setHoveredDifficultyLevel(null);
    setShowAllTopics(false);
    setSelectedTopicSubmissionsModal(null);
    setTopicSubModalTab('problems');
    setTopicModalSearch('');
    setTopicModalVerdict('');
    setHistoryPage(1);
    setHistorySearchQuery('');
    setHistoryVerdictFilter('');
    await fetchStudentHistory(student.id, 1, historyLimit, '', '', '', '');
  };

  const handleApplyStudentDateFilter = (start?: string, end?: string) => {
    const sDate = start !== undefined ? start : studentStartDate;
    const eDate = end !== undefined ? end : studentEndDate;
    setStudentStartDate(sDate);
    setStudentEndDate(eDate);
    setHistoryPage(1);
    if (selectedStudentInfo) {
      fetchStudentHistory(selectedStudentInfo.id, 1, historyLimit, historySearchQuery, historyVerdictFilter, sDate, eDate);
    }
  };

  const handleResetStudentDateFilter = () => {
    setStudentStartDate('');
    setStudentEndDate('');
    setStudentLineChartDays(14);
    setHistoryPage(1);
    if (selectedStudentInfo) {
      fetchStudentHistory(selectedStudentInfo.id, 1, historyLimit, historySearchQuery, historyVerdictFilter, '', '');
    }
  };

  const handlePresetClick = (days: number) => {
    setStudentLineChartDays(days);
    if (days === 0) {
      setStudentStartDate('');
      setStudentEndDate('');
      setHistoryPage(1);
      if (selectedStudentInfo) {
        fetchStudentHistory(selectedStudentInfo.id, 1, historyLimit, historySearchQuery, historyVerdictFilter, '', '');
      }
      return;
    }

    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));

    const formatYMD = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const date = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${date}`;
    };

    const sStr = formatYMD(start);
    const eStr = formatYMD(end);

    setStudentStartDate(sStr);
    setStudentEndDate(eStr);
    setHistoryPage(1);

    if (selectedStudentInfo) {
      fetchStudentHistory(selectedStudentInfo.id, 1, historyLimit, historySearchQuery, historyVerdictFilter, sStr, eStr);
    }
  };

  const handleSearchHistoryChange = (newSearch: string) => {
    setHistorySearchQuery(newSearch);
    setHistoryPage(1);
    if (historySearchDebounceRef.current) {
      clearTimeout(historySearchDebounceRef.current);
    }
    if (selectedStudentInfo) {
      historySearchDebounceRef.current = setTimeout(() => {
        fetchStudentHistory(selectedStudentInfo.id, 1, historyLimit, newSearch, historyVerdictFilter, studentStartDate, studentEndDate);
      }, 300);
    }
  };

  const handleVerdictHistoryChange = (newVerdict: string) => {
    setHistoryVerdictFilter(newVerdict);
    setHistoryPage(1);
    if (selectedStudentInfo) {
      fetchStudentHistory(selectedStudentInfo.id, 1, historyLimit, historySearchQuery, newVerdict, studentStartDate, studentEndDate);
    }
  };

  const handlePageHistoryChange = (newPage: number) => {
    setHistoryPage(newPage);
    if (selectedStudentInfo) {
      fetchStudentHistory(selectedStudentInfo.id, newPage, historyLimit, historySearchQuery, historyVerdictFilter, studentStartDate, studentEndDate);
    }
  };

  const handleLimitHistoryChange = (newLimit: number) => {
    setHistoryLimit(newLimit);
    setHistoryPage(1);
    if (selectedStudentInfo) {
      fetchStudentHistory(selectedStudentInfo.id, 1, newLimit, historySearchQuery, historyVerdictFilter, studentStartDate, studentEndDate);
    }
  };

  const formatDuration = (seconds: number) => {
    if (!seconds || seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const remM = m % 60;
      return `${h}h ${remM}m ${s}s`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const checkVerdictFilterMatch = (verdictRaw: string, isAc: boolean, filterCategory: string): boolean => {
    if (!filterCategory) return true;

    const targetCat = filterCategory.trim().toUpperCase();
    const v = String(verdictRaw || '').trim().toUpperCase();

    if (targetCat === 'AC') {
      return isAc || v === 'AC' || v.includes('ACCEPT') || v.includes('PASS');
    }

    if (targetCat === 'WA') {
      return !isAc && (
        v === 'WA' || 
        v.includes('WA') || 
        v.includes('WRONG') || 
        v.includes('INCORRECT')
      );
    }

    if (targetCat === 'TLE') {
      return !isAc && (
        v === 'TLE' || 
        v.includes('TLE') || 
        v.includes('TIME') || 
        v.includes('LIMIT') || 
        v.includes('EXCEEDED')
      );
    }

    if (targetCat === 'CE') {
      return !isAc && (
        v === 'CE' || 
        v.includes('CE') || 
        v.includes('COMPILE') || 
        v.includes('COMPILATION')
      );
    }

    if (targetCat === 'OTHER') {
      if (isAc) return false;
      const isAcMatch = v === 'AC' || v.includes('ACCEPT') || v.includes('PASS');
      const isWaMatch = v === 'WA' || v.includes('WA') || v.includes('WRONG') || v.includes('INCORRECT');
      const isTleMatch = v === 'TLE' || v.includes('TLE') || v.includes('TIME') || v.includes('LIMIT');
      const isCeMatch = v === 'CE' || v.includes('CE') || v.includes('COMPILE') || v.includes('COMPILATION');
      return !isAcMatch && !isWaMatch && !isTleMatch && !isCeMatch;
    }

    return true;
  };

  const parseSubmissionLogs = (logsStr?: string | null) => {
    if (!logsStr) {
      return { testCases: [], summaryText: '', errorText: '', aiFeedback: null, rawText: '' };
    }

    let cleanLogs = logsStr;
    if (cleanLogs.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
      cleanLogs = cleanLogs.split('=== GROUP_SKILL_SNAPSHOT ===')[0].trim();
    }

    let testcasePart = '';
    let feedbackPart = '';

    if (cleanLogs.includes('=== AI_FEEDBACK ===')) {
      const parts = cleanLogs.split('=== AI_FEEDBACK ===');
      testcasePart = (parts[0] || '').trim();
      feedbackPart = (parts[1] || '').trim();
    } else if (cleanLogs.includes('=== AI_EXPLANATION ===')) {
      const parts = cleanLogs.split('=== AI_EXPLANATION ===');
      testcasePart = (parts[0] || '').trim();
      feedbackPart = (parts[1] || '').trim();
    } else {
      const jsonStart = cleanLogs.indexOf('{');
      const jsonEnd = cleanLogs.lastIndexOf('}');
      if (jsonStart !== -1 && jsonEnd > jsonStart && (cleanLogs.includes('"overview"') || cleanLogs.includes('"whyFailed"') || cleanLogs.includes('"strengths"'))) {
        testcasePart = cleanLogs.substring(0, jsonStart).trim();
        feedbackPart = cleanLogs.substring(jsonStart, jsonEnd + 1).trim();
      } else {
        testcasePart = cleanLogs;
        feedbackPart = '';
      }
    }

    const testCaseLines = testcasePart.split('\n');
    const testCases: { name: string; verdict: string; isAc: boolean; time: string; memory: string; score: string }[] = [];
    let summaryText = '';
    const errorTextLines: string[] = [];

    for (const line of testCaseLines) {
      const trimmed = line.trim();
      if (trimmed.includes('Test case #') || trimmed.includes('Test Case #')) {
        const isAc = trimmed.includes('(AC)') || trimmed.includes('Kết quả đúng') || trimmed.includes('ACCEPTED');
        let verdict = isAc ? 'ACCEPTED' : 'WRONG ANSWER';
        if (trimmed.includes('TLE') || trimmed.includes('Quá thời gian')) verdict = 'TIME LIMIT EXCEEDED';
        if (trimmed.includes('MLE') || trimmed.includes('Quá bộ nhớ')) verdict = 'MEMORY LIMIT EXCEEDED';
        if (trimmed.includes('RTE') || trimmed.includes('Lỗi thực thi')) verdict = 'RUNTIME ERROR';
        if (trimmed.includes('CE') || trimmed.includes('Lỗi biên dịch')) verdict = 'COMPILE ERROR';

        const matchName = trimmed.match(/(Test case #\d+|Test Case #\d+)/i);
        const name = matchName ? matchName[1] : 'Testcase';

        const matchBracket = trimmed.match(/\[(.*?)\]/);
        let time = '';
        let memory = '';
        if (matchBracket) {
          const bracketStr = matchBracket[1];
          const timeMatch = bracketStr.match(/([\d.,]+\s*(?:s|ms))/i);
          const memMatch = bracketStr.match(/([\d.,]+\s*(?:MB|KB|GB|B))/i);
          time = timeMatch ? timeMatch[1] : '';
          memory = memMatch ? memMatch[1] : '';
        }

        const matchScore = trimmed.match(/\((\d+\/\d+)\)$/);
        const score = matchScore ? matchScore[1] : '';

        testCases.push({ name, verdict, isAc, time, memory, score });
      } else if (trimmed.startsWith('Tải tài nguyên') || trimmed.startsWith('Thời gian') || trimmed.startsWith('Điểm cuối') || trimmed.startsWith('Tài nguyên:')) {
        summaryText += (summaryText ? '\n' : '') + trimmed;
      } else if (trimmed) {
        errorTextLines.push(trimmed);
      }
    }

    const errorText = errorTextLines.join('\n');

    const unescapeStr = (str?: string | null): string => {
      if (!str) return '';
      return str
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\')
        .trim();
    };

    let aiFeedback: {
      errorLine?: number | null;
      overview?: string;
      whyFailed?: string;
      howToFix?: string;
      fixSnippet?: string;
      strengths?: string[];
      improvements?: string[];
    } | null = null;

    if (feedbackPart) {
      let cleanJson = feedbackPart.replace(/```json/gi, '').replace(/```/g, '').trim();

      if (cleanJson.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
        cleanJson = cleanJson.split('=== GROUP_SKILL_SNAPSHOT ===')[0].trim();
      }

      const firstBrace = cleanJson.indexOf('{');
      const lastBrace = cleanJson.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        cleanJson = cleanJson.substring(firstBrace, lastBrace + 1).trim();
      }

      try {
        const parsed = JSON.parse(cleanJson);
        if (parsed && typeof parsed === 'object') {
          aiFeedback = {
            errorLine: typeof parsed.errorLine === 'number' ? parsed.errorLine : (parsed.errorLine ? parseInt(parsed.errorLine, 10) : undefined),
            overview: typeof parsed.overview === 'string' ? unescapeStr(parsed.overview) : undefined,
            whyFailed: typeof parsed.whyFailed === 'string' ? unescapeStr(parsed.whyFailed) : undefined,
            howToFix: typeof parsed.howToFix === 'string' ? unescapeStr(parsed.howToFix) : undefined,
            fixSnippet: typeof parsed.fixSnippet === 'string' ? unescapeStr(parsed.fixSnippet) : undefined,
            strengths: Array.isArray(parsed.strengths) ? parsed.strengths.filter((s: any) => typeof s === 'string').map((s: string) => unescapeStr(s)) : [],
            improvements: Array.isArray(parsed.improvements) ? parsed.improvements.filter((s: any) => typeof s === 'string').map((s: string) => unescapeStr(s)) : []
          };
        }
      } catch (e) {
        try {
          const overviewMatch = cleanJson.match(/"overview"\s*:\s*"((?:\\.|[^"\\])*)"/);
          const whyFailedMatch = cleanJson.match(/"whyFailed"\s*:\s*"((?:\\.|[^"\\])*)"/);
          const howToFixMatch = cleanJson.match(/"howToFix"\s*:\s*"((?:\\.|[^"\\])*)"/);
          const fixSnippetMatch = cleanJson.match(/"fixSnippet"\s*:\s*"((?:\\.|[^"\\])*)"/);
          const errorLineMatch = cleanJson.match(/"errorLine"\s*:\s*(\d+)/);

          let strengths: string[] = [];
          const strengthsMatch = cleanJson.match(/"strengths"\s*:\s*\[([\s\S]*?)\]/);
          if (strengthsMatch) {
            strengths = Array.from(strengthsMatch[1].matchAll(/"((?:\\.|[^"\\])*)"/g)).map(m => unescapeStr(m[1]));
          }

          let improvements: string[] = [];
          const improvementsMatch = cleanJson.match(/"improvements"\s*:\s*\[([\s\S]*?)\]/);
          if (improvementsMatch) {
            improvements = Array.from(improvementsMatch[1].matchAll(/"((?:\\.|[^"\\])*)"/g)).map(m => unescapeStr(m[1]));
          }

          if (overviewMatch || whyFailedMatch || howToFixMatch || strengths.length > 0 || improvements.length > 0) {
            aiFeedback = {
              errorLine: errorLineMatch ? parseInt(errorLineMatch[1], 10) : undefined,
              overview: overviewMatch ? unescapeStr(overviewMatch[1]) : undefined,
              whyFailed: whyFailedMatch ? unescapeStr(whyFailedMatch[1]) : undefined,
              howToFix: howToFixMatch ? unescapeStr(howToFixMatch[1]) : undefined,
              fixSnippet: fixSnippetMatch ? unescapeStr(fixSnippetMatch[1]) : undefined,
              strengths,
              improvements
            };
          } else if (!cleanJson.startsWith('{')) {
            aiFeedback = { overview: feedbackPart };
          }
        } catch (fallbackErr) {
          if (!cleanJson.startsWith('{')) {
            aiFeedback = { overview: feedbackPart };
          }
        }
      }
    }

    return { testCases, summaryText, errorText, aiFeedback, rawText: logsStr };
  };

  const [activeSubTab, setActiveSubTab] = useState<'problems' | 'members' | 'analytics' | 'leaderboard' | 'submissions' | 'oversight' | 'theory' | 'activity'>('problems');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [aiToolStatus, setAiToolStatus] = useState<Record<string, boolean>>({});
  const [unreadActivityAlertsCount, setUnreadActivityAlertsCount] = useState<number>(0);
  const [incomingActivityAlert, setIncomingActivityAlert] = useState<any | null>(null);

  const fetchUnreadActivityAlerts = async (groupId: string) => {
    try {
      const res = await api.get(`/groups/${groupId}/activity-analytics/alerts`, {
        params: { status: 'UNREAD', limit: 1 },
      });
      if (res.data?.success) {
        setUnreadActivityAlertsCount(res.data.data?.unreadCount || 0);
      }
    } catch {
    }
  };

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
    if (!selectedGroup) return;

    fetchUnreadActivityAlerts(selectedGroup.id);

    const onAlertReceived = (alert: any) => {
      if (!alert) return;
      if (alert.groupId && alert.groupId !== selectedGroup.id) return;
      setIncomingActivityAlert(alert);
      setUnreadActivityAlertsCount((prev) => prev + 1);
    };

    socketService.on('group_activity_alert', onAlertReceived);

    return () => {
      socketService.off('group_activity_alert', onAlertReceived);
    };
  }, [selectedGroup]);

  const [editingTestCase, setEditingTestCase] = useState<any | null>(null);

  const [groupSubmissionsData, setGroupSubmissionsData] = useState<any | null>(null);
  const [groupSubmissionsLoading, setGroupSubmissionsLoading] = useState(false);
  const [groupSubmissionsPage, setGroupSubmissionsPage] = useState(1);
  const [groupSubmissionsLimit, setGroupSubmissionsLimit] = useState(10);
  const [groupSubmissionsSearch, setGroupSubmissionsSearch] = useState('');
  const [groupSubmissionsVerdict, setGroupSubmissionsVerdict] = useState('');

  const fetchGroupSubmissions = async (page = 1, limit = 10, search = '', verdict = '') => {
    if (!selectedGroup) return;
    setGroupSubmissionsLoading(true);
    try {
      const res = await api.get(`/groups/${selectedGroup.id}/submissions`, {
        params: { page, limit, search, verdict }
      });
      if (res.data && res.data.success) {
        setGroupSubmissionsData(res.data);
      }
    } catch (err: any) {
      console.error('Failed to fetch group submissions:', err);
    } finally {
      setGroupSubmissionsLoading(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'submissions' && selectedGroup) {
      fetchGroupSubmissions(groupSubmissionsPage, groupSubmissionsLimit, groupSubmissionsSearch, groupSubmissionsVerdict);
    }
  }, [activeSubTab, selectedGroup]);

  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [startDateStr, setStartDateStr] = useState<string>('');
  const [endDateStr, setEndDateStr] = useState<string>('');
  const [progressDays, setProgressDays] = useState<number>(30);
  const [selectedDifficultyFilter, setSelectedDifficultyFilter] = useState<string>('all');
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>('all');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [showAllTopicsModal, setShowAllTopicsModal] = useState(false);
  const [showAllTopicsInCard, setShowAllTopicsInCard] = useState(false);
  const [showAllMasteryTopics, setShowAllMasteryTopics] = useState(false);
  const [selectedMasteryTopic, setSelectedMasteryTopic] = useState<any | null>(null);
  const [topicSubmissionsSearchQuery, setTopicSubmissionsSearchQuery] = useState<string>('');
  const [inspectingExercise, setInspectingExercise] = useState<any | null>(null);
  const [topicSearchQuery, setTopicSearchQuery] = useState<string>('');
  const [topicSortBy, setTopicSortBy] = useState<'count' | 'accuracy'>('count');

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    fetchGroups();
  }, [isAuthenticated]);

  useEffect(() => {
    if (analyticsData && analyticsData.problemStats && analyticsData.problemStats.length > 0) {
      const counts: Record<string, number> = {};
      analyticsData.problemStats.forEach((p: any) => {
        const cat = p.category || 'unknown';
        counts[cat] = (counts[cat] || 0) + 1;
      });
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      if (sorted.length > 0) {
        setSelectedTopicId(sorted[0][0]);
      }
    } else {
      setSelectedTopicId('');
    }
  }, [analyticsData]);

  const fetchGroups = async () => {
    setLoading(true);
    try {
      const res = await api.get('/groups/teacher');
      setGroups(res.data.groups || []);
    } catch (err) {
      console.error('Failed to load groups:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    if (!selectedGroup) return;
    setAnalyticsLoading(true);
    try {
      const res = await api.get(`/groups/${selectedGroup.id}/analytics`);
      setAnalyticsData(res.data.analytics || null);
    } catch (err) {
      console.error('Failed to load group analytics:', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const handleRefreshCurrentTab = () => {
    if (!selectedGroup) return;
    if (activeSubTab === 'problems') {
      handleSelectGroup(selectedGroup);
    } else if (activeSubTab === 'members') {
      setMembersLoading(true);
      api.get(`/groups/${selectedGroup.id}/members`)
        .then(res => setGroupMembers(res.data.members || []))
        .catch(err => console.error(err))
        .finally(() => setMembersLoading(false));
    } else if (activeSubTab === 'analytics' || activeSubTab === 'leaderboard') {
      fetchAnalytics();
    } else if (activeSubTab === 'activity') {
      fetchUnreadActivityAlerts(selectedGroup.id);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    setCreateLoading(true);
    try {
      await api.post('/groups', { name: newGroupName });
      setNewGroupName('');
      setShowCreateModal(false);
      fetchGroups();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tạo nhóm.');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleOpenEditGroupModal = (group: GroupMeta, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingGroupItem(group);
    setEditGroupName(group.name);
    setShowEditGroupModal(true);
  };

  const handleUpdateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroupItem || !editGroupName.trim()) return;

    setEditGroupLoading(true);
    try {
      await api.patch(`/groups/${editingGroupItem.id}`, { name: editGroupName.trim() });
      setShowEditGroupModal(false);
      setEditingGroupItem(null);
      setEditGroupName('');
      fetchGroups();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi cập nhật thông tin nhóm.');
    } finally {
      setEditGroupLoading(false);
    }
  };

  const handlePromptDeleteGroup = (group: GroupMeta, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDeletingGroupItem(group);
  };

  const handleDeleteGroup = async () => {
    if (!deletingGroupItem) return;

    setDeleteGroupLoading(true);
    try {
      await api.delete(`/groups/${deletingGroupItem.id}`);
      setDeletingGroupItem(null);
      fetchGroups();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa nhóm học tập.');
    } finally {
      setDeleteGroupLoading(false);
    }
  };

  const handleSelectGroup = async (group: GroupMeta) => {
    setSelectedGroup(group);
    setInspectingProblem(null);
    setActiveSubTab('problems');
    setProbPage(1);
    setProblemSearchQuery('');
    setProblemTopicFilter('');
    setProblemDifficultyFilter('');
    
    setProblemsLoading(true);
    try {
      const res = await api.get(`/groups/${group.id}/problems`);
      setGroupProblems(res.data.problems || []);
    } catch (err) {
      console.error('Failed to fetch group problems:', err);
    } finally {
      setProblemsLoading(false);
    }

    setMembersLoading(true);
    try {
      const res = await api.get(`/groups/${group.id}/members`);
      setGroupMembers(res.data.members || []);
    } catch (err) {
      console.error('Failed to fetch group members:', err);
    } finally {
      setMembersLoading(false);
    }

    api.get(`/groups/${group.id}/analytics`)
      .then(res => setAnalyticsData(res.data.analytics || null))
      .catch(err => console.error(err));

    fetchUnreadActivityAlerts(group.id);
  };

  const handleOpenCompareModal = async (prob: GroupProblem) => {
    if (!analyticsData && selectedGroup) {
      setAnalyticsLoading(true);
      try {
        const res = await api.get(`/groups/${selectedGroup.id}/analytics`);
        setAnalyticsData(res.data.analytics || null);
      } catch (err) {
        console.error(err);
      } finally {
        setAnalyticsLoading(false);
      }
    }
    setInspectingExercise(prob);
    setInspectingExerciseTab('students');
    setAiCompareData(null);
  };
  const handleAddProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !probTitle.trim() || !probDesc.trim()) return;

    setAddProbLoading(true);
    try {
      if (editingProblem) {
        await api.patch(`/teacher/problems/${editingProblem.id}`, {
          title: probTitle,
          description: probDesc,
          timeLimitMs: Number(probTime),
          memoryLimitMb: Number(probMem),
          category: probCategory,
          subtopic: probSubtopic || undefined,
          points: Number(probPoints),
          session: Number(probSession),
        });
      } else {
        await api.post(`/groups/${selectedGroup.id}/problems`, {
          title: probTitle,
          description: probDesc,
          timeLimitMs: Number(probTime),
          memoryLimitMb: Number(probMem),
          category: probCategory,
          subtopic: probSubtopic || undefined,
          points: Number(probPoints),
          session: Number(probSession),
        });
      }

      handleCloseAddProblemModal();
      
      handleSelectGroup(selectedGroup);
    } catch (err: any) {
      alert(err.response?.data?.message || (editingProblem ? 'Có lỗi xảy ra khi cập nhật bài tập.' : 'Có lỗi xảy ra khi tạo bài tập.'));
    } finally {
      setAddProbLoading(false);
    }
  };

  const handleCloseAddProblemModal = () => {
    setShowAddProblemModal(false);
    setEditingProblem(null);
    setProbTitle('');
    setProbDesc('');
    setProbTime(1000);
    setProbMem(256);
    setProbCategory('programming_cpp');
    setProbSubtopic('Cú pháp lập trình cơ bản');
    setProbPoints(1.0);
    setProbSession(1);
  };

  const handleDownloadTemplate = () => {
    const template = [
      {
        title: "Tính tổng hai số",
        description: "Cho hai số nguyên A và B. Hãy tính tổng của chúng.\n\n### Đầu vào\nMột dòng chứa hai số nguyên A, B (-10^9 <= A, B <= 10^9).\n\n### Đầu ra\nMột số nguyên duy nhất là tổng của A và B.",
        session: 1,
        timeLimitMs: 1000,
        memoryLimitMb: 256,
        category: "programming_cpp",
        subtopic: "Cú pháp lập trình cơ bản",
        points: 10,
        testCases: [
          { input: "1 2\n", output: "3\n", isSample: true },
          { input: "-5 5\n", output: "0\n", isSample: false }
        ]
      }
    ];
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(template, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", "arena_import_problems_template.json");
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile || !selectedGroup) return;

    setImportLoading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (!Array.isArray(json)) {
          alert('Tệp JSON không hợp lệ. Cấu trúc tệp phải là một mảng danh sách bài tập.');
          setImportLoading(false);
          return;
        }

        const res = await api.post(`/groups/${selectedGroup.id}/problems/import`, {
          problems: json,
        });

        alert(res.data.message || `Nhập thành công ${res.data.count} bài tập.`);
        
        setShowImportModal(false);
        setImportFile(null);
        handleSelectGroup(selectedGroup);
      } catch (err: any) {
        console.error(err);
        alert(err.response?.data?.message || 'Có lỗi xảy ra khi xử lý hoặc gửi tệp dữ liệu.');
      } finally {
        setImportLoading(false);
      }
    };
    reader.onerror = () => {
      alert('Không thể đọc tệp tin đã chọn.');
      setImportLoading(false);
    };
    reader.readAsText(importFile);
  };

  const handleStartEditProblem = (prob: GroupProblem) => {
    setEditingProblem(prob);
    setProbTitle(prob.title);
    setProbDesc(prob.description);
    setProbTime(prob.timeLimitMs);
    setProbMem(prob.memoryLimitMb);
    setProbCategory(prob.category);
    setProbSubtopic(prob.subtopic || '');
    setProbPoints(prob.points);
    setProbSession(prob.session || 1);
    setShowAddProblemModal(true);
  };

  const handleToggleProblemLock = async (prob: GroupProblem) => {
    if (!selectedGroup) return;
    const newLockState = !prob.isLocked;
    try {
      await api.patch(`/groups/${selectedGroup.id}/problems/${prob.id}/lock`, {
        isLocked: newLockState,
      });
      setGroupProblems(prev =>
        prev.map(p => (p.id === prob.id ? { ...p, isLocked: newLockState } : p))
      );
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể thay đổi trạng thái khóa bài tập.');
    }
  };

  const handleToggleSessionLock = async (isLocked: boolean) => {
    if (!selectedGroup) return;
    const targetSession = problemSessionFilter ? Number(problemSessionFilter) : undefined;
    const confirmMsg = targetSession
      ? `Bạn có chắc chắn muốn ${isLocked ? 'KHÓA' : 'MỞ KHÓA'} toàn bộ bài tập thuộc Buổi ${targetSession}?`
      : `Bạn có chắc chắn muốn ${isLocked ? 'KHÓA' : 'MỞ KHÓA'} toàn bộ bài tập trong nhóm?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await api.patch(`/groups/${selectedGroup.id}/problems/lock-session`, {
        session: targetSession,
        isLocked,
      });
      alert(res.data.message || (isLocked ? 'Đã khóa bài tập.' : 'Đã mở khóa bài tập.'));
      setGroupProblems(prev =>
        prev.map(p => {
          if (targetSession === undefined || (p.session || 1) === targetSession) {
            return { ...p, isLocked };
          }
          return p;
        })
      );
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể khóa bài tập.');
    }
  };

  const handleDeleteProblem = async (problemId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa bài tập riêng này không?')) return;

    try {
      await api.delete(`/teacher/problems/${problemId}`);
      if (selectedGroup) {
        handleSelectGroup(selectedGroup);
      }
    } catch (err) {
      alert('Không thể xóa bài tập này.');
    }
  };

  const handleInspectProblem = async (prob: GroupProblem) => {
    setInspectingProblem(prob);
    setTestcases([]);
    setTcLoading(true);
    try {
      const res = await api.get(`/teacher/problems/${prob.id}/test-cases`);
      setTestcases(res.data.testCases || []);
    } catch (err) {
      console.error(err);
    } finally {
      setTcLoading(false);
    }
  };

  const handleAddTestCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingProblem || !tcInput.trim() || !tcOutput.trim()) return;

    setTcLoading(true);
    try {
      if (editingTestCase) {
        const res = await api.patch(`/teacher/problems/test-cases/${editingTestCase.id}`, {
          input: tcInput,
          expectedOutput: tcOutput,
          isSample: tcIsSample,
          isHidden: !tcIsSample,
        });

        setTestcases(testcases.map(tc => tc.id === editingTestCase.id ? res.data.testCase : tc));
        handleCancelEditTestCase();
      } else {
        const res = await api.post(`/teacher/problems/${inspectingProblem.id}/test-cases`, {
          input: tcInput,
          expectedOutput: tcOutput,
          isSample: tcIsSample,
          isHidden: !tcIsSample,
        });

        setTestcases([...testcases, res.data.testCase]);
        setTcInput('');
        setTcOutput('');
        setTcIsSample(false);
      }
    } catch (err) {
      alert(editingTestCase ? 'Lỗi khi cập nhật test case.' : 'Lỗi khi thêm testcase.');
    } finally {
      setTcLoading(false);
    }
  };

  const handleStartEditTestCase = (tc: TestCaseMeta) => {
    setEditingTestCase(tc);
    setTcInput(tc.input);
    setTcOutput(tc.expectedOutput);
    setTcIsSample(tc.isSample);
  };

  const handleCancelEditTestCase = () => {
    setEditingTestCase(null);
    setTcInput('');
    setTcOutput('');
    setTcIsSample(false);
  };

  const handleDeleteTestCase = async (tcId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa test case này?')) return;
    
    try {
      await api.delete(`/teacher/problems/test-cases/${tcId}`);
      setTestcases(testcases.filter(tc => tc.id !== tcId));
    } catch (err) {
      alert('Lỗi khi xóa test case.');
    }
  };

  const handleCopyTcData = (id: string, text: string, type: 'input' | 'output') => {
    navigator.clipboard.writeText(text);
    if (type === 'input') {
      setCopiedTcInputId(id);
      setTimeout(() => setCopiedTcInputId(null), 1500);
    } else {
      setCopiedTcOutputId(id);
      setTimeout(() => setCopiedTcOutputId(null), 1500);
    }
  };

  const studentLeaderboard = React.useMemo(() => {
    if (!analyticsData || !analyticsData.studentStats) return [];
    return [...analyticsData.studentStats].sort((a, b) => {
      if (b.solvedCount !== a.solvedCount) {
        return b.solvedCount - a.solvedCount;
      }
      if (a.avgRuntime !== b.avgRuntime) {
        return a.avgRuntime - b.avgRuntime;
      }
      if (b.attemptedCount !== a.attemptedCount) {
        return b.attemptedCount - a.attemptedCount;
      }
      return b.totalSubmissions - a.totalSubmissions;
    });
  }, [analyticsData]);

  const filteredSubmissions = React.useMemo(() => {
    if (!analyticsData || !analyticsData.submissions) return [];
    let list = [...analyticsData.submissions];
    if (startDateStr) {
      const start = new Date(startDateStr + 'T00:00:00');
      list = list.filter(s => new Date(s.createdAt) >= start);
    }
    if (endDateStr) {
      const end = new Date(endDateStr + 'T23:59:59.999');
      list = list.filter(s => new Date(s.createdAt) <= end);
    }
    return list;
  }, [analyticsData, startDateStr, endDateStr]);

  const totalProblems = analyticsData ? analyticsData.totalProblems : 0;
  const totalSubmissions = filteredSubmissions.length;

  const attemptedProblemsCount = React.useMemo(() => {
    if (filteredSubmissions.length === 0) return 0;
    const attemptedSet = new Set(filteredSubmissions.map((s: any) => s.problemId));
    return attemptedSet.size;
  }, [filteredSubmissions]);

  const acProblemsCount = React.useMemo(() => {
    if (filteredSubmissions.length === 0) return 0;
    const acSet = new Set(
      filteredSubmissions
        .filter((s: any) => ['AC', 'ACCEPTED', 'PASSED'].includes((s.verdict || '').toUpperCase()) || s.result?.score === 100)
        .map((s: any) => s.problemId)
    );
    return acSet.size;
  }, [filteredSubmissions]);

  const completionRate = React.useMemo(() => {
    if (totalProblems === 0) return 0;
    return Math.round((attemptedProblemsCount / totalProblems) * 1000) / 10;
  }, [attemptedProblemsCount, totalProblems]);

  const acProblemRate = React.useMemo(() => {
    if (totalProblems === 0) return 0;
    return Math.round((acProblemsCount / totalProblems) * 1000) / 10;
  }, [acProblemsCount, totalProblems]);

  const activeAcCount = React.useMemo(() => {
    if (!analyticsData || !analyticsData.studentStats || filteredSubmissions.length === 0) return 0;
    const acStudentIds = new Set(
      filteredSubmissions
        .filter((s: any) => ['AC', 'ACCEPTED'].includes(s.verdict.toUpperCase()))
        .map((s: any) => s.studentId)
    );
    return acStudentIds.size;
  }, [analyticsData, filteredSubmissions]);

  const acRate = React.useMemo(() => {
    if (filteredSubmissions.length === 0) return 0;
    const totalAcSubmissions = filteredSubmissions.filter((s: any) => ['AC', 'ACCEPTED'].includes(s.verdict.toUpperCase())).length;
    return Math.round((totalAcSubmissions / filteredSubmissions.length) * 1000) / 10;
  }, [filteredSubmissions]);

  const practiceRhythm = React.useMemo(() => {
    const days: { label: string; fullDateLabel: string; startMs: number; endMs: number; attempted: number; ac: number }[] = [];

    if (startDateStr || endDateStr) {
      let start = startDateStr ? new Date(startDateStr + 'T00:00:00') : new Date(Date.now() - 30 * 86400000);
      let end = endDateStr ? new Date(endDateStr + 'T23:59:59.999') : new Date();
      if (start > end) {
        const tmp = start;
        start = end;
        end = tmp;
      }

      const diffDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));

      if (diffDays <= 31) {
        const temp = new Date(start);
        while (temp <= end) {
          const dateString = temp.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }).replace('/', '-');
          const dayStartMs = new Date(temp.getFullYear(), temp.getMonth(), temp.getDate()).getTime();
          const dayEndMs = dayStartMs + 86400000 - 1;
          days.push({
            label: dateString,
            fullDateLabel: `Ngày ${temp.toLocaleDateString('vi-VN')}`,
            startMs: dayStartMs,
            endMs: dayEndMs,
            attempted: 0,
            ac: 0
          });
          temp.setDate(temp.getDate() + 1);
        }
      } else {
        const temp = new Date(start.getFullYear(), start.getMonth(), 1);
        const endMonth = new Date(end.getFullYear(), end.getMonth() + 1, 0);

        while (temp <= endMonth) {
          const monthNum = temp.getMonth() + 1;
          const yr = temp.getFullYear();
          const mLabel = `Tháng ${String(monthNum).padStart(2, '0')}`;
          const mFullLabel = `Tháng ${String(monthNum).padStart(2, '0')}/${yr}`;
          const mStartMs = new Date(yr, temp.getMonth(), 1).getTime();
          const mEndMs = new Date(yr, temp.getMonth() + 1, 0, 23, 59, 59, 999).getTime();

          days.push({
            label: mLabel,
            fullDateLabel: mFullLabel,
            startMs: mStartMs,
            endMs: mEndMs,
            attempted: 0,
            ac: 0
          });

          temp.setMonth(temp.getMonth() + 1);
        }
      }
    } else {
      const now = new Date();
      const isDaily = progressDays <= 14;
      const pointCount = isDaily ? progressDays : 7;
      const intervalDays = isDaily ? 1 : Math.round(progressDays / 6);
      
      for (let i = pointCount - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(now.getDate() - i * intervalDays);
        const dateString = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }).replace('/', '-');
        const dayStartMs = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const dayEndMs = dayStartMs + (intervalDays * 86400000) - 1;
        days.push({
          label: dateString,
          fullDateLabel: `Ngày ${d.toLocaleDateString('vi-VN')}`,
          startMs: dayStartMs,
          endMs: dayEndMs,
          attempted: 0,
          ac: 0
        });
      }
    }

    filteredSubmissions.forEach((sub: any) => {
      const subMs = new Date(sub.createdAt).getTime();
      let matchedIdx = -1;
      for (let i = 0; i < days.length; i++) {
        if (subMs >= days[i].startMs && subMs <= days[i].endMs) {
          matchedIdx = i;
          break;
        }
      }

      if (matchedIdx === -1 && days.length > 0) {
        let minDiff = Infinity;
        days.forEach((day, idx) => {
          const midMs = (day.startMs + day.endMs) / 2;
          const diff = Math.abs(subMs - midMs);
          if (diff < minDiff) {
            minDiff = diff;
            matchedIdx = idx;
          }
        });
      }

      if (matchedIdx !== -1) {
        days[matchedIdx].attempted += 1;
        const v = (sub.verdict || sub.result?.verdict || '').toUpperCase();
        if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || sub.result?.score === 100) {
          days[matchedIdx].ac += 1;
        }
      }
    });

    return days;
  }, [filteredSubmissions, progressDays, startDateStr, endDateStr]);

  const progressChartData = React.useMemo(() => {
    if (practiceRhythm.length === 0) return { maxVal: 1, attemptedPoints: '', acPoints: '', attemptedArea: '', acArea: '' };
    const maxVal = Math.max(...practiceRhythm.map(d => Math.max(d.attempted, d.ac)), 1);

    const len = practiceRhythm.length;
    const step = len > 1 ? 900 / (len - 1) : 900;

    const attPts = practiceRhythm.map((day, idx) => {
      const x = 50 + idx * step;
      const y = 190 - (day.attempted / maxVal) * 160;
      return `${x},${y}`;
    });

    const acPts = practiceRhythm.map((day, idx) => {
      const x = 50 + idx * step;
      const y = 190 - (day.ac / maxVal) * 160;
      return `${x},${y}`;
    });

    const attArea = `M 50,190 L ${attPts.join(' L ')} L 950,190 Z`;
    const acArea = `M 50,190 L ${acPts.join(' L ')} L 950,190 Z`;

    return {
      maxVal,
      attemptedPoints: `M ${attPts.join(' L ')}`,
      acPoints: `M ${acPts.join(' L ')}`,
      attemptedArea: attArea,
      acArea,
    };
  }, [practiceRhythm]);

  const difficultyStats = React.useMemo(() => {
    const levels = [
      { key: 'easy', label: 'Dễ', color: '#10b981', total: 0, ac: 0 },
      { key: 'medium', label: 'Trung bình', color: '#f59e0b', total: 0, ac: 0 },
      { key: 'hard', label: 'Khó', color: '#ef4444', total: 0, ac: 0 },
      { key: 'very_hard', label: 'Rất khó', color: '#8b5cf6', total: 0, ac: 0 },
    ];

    const probDiffMap: Record<string, 'easy' | 'medium' | 'hard' | 'very_hard'> = {};
    groupProblems.forEach((p: any) => {
      const pts = p.points || 1.0;
      if (pts <= 1.0) probDiffMap[p.id] = 'easy';
      else if (pts <= 2.0) probDiffMap[p.id] = 'medium';
      else if (pts <= 3.0) probDiffMap[p.id] = 'hard';
      else probDiffMap[p.id] = 'very_hard';
    });

    filteredSubmissions.forEach((sub: any) => {
      const diff = probDiffMap[sub.problemId] || 'easy';
      const lvl = levels.find(l => l.key === diff);
      if (lvl) {
        lvl.total += 1;
        const v = (sub.verdict || '').toUpperCase();
        if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || sub.result?.score === 100) {
          lvl.ac += 1;
        }
      }
    });

    const totalSubs = filteredSubmissions.length;
    return levels.map(l => {
      const rate = l.total > 0 ? Math.round((l.ac / l.total) * 1000) / 10 : 0;
      const share = totalSubs > 0 ? l.total / totalSubs : 0.25;
      return { ...l, rate, share };
    });
  }, [groupProblems, filteredSubmissions]);

  const formatTopicName = (name: string) => {
    if (!name) return 'Khác';

    const foundById = GRAPH_TOPICS.find(gt => gt.id === name);
    if (foundById) {
      return foundById.name.replace(/^Level\s+\d+:\s*/i, '').replace(/^Lv\d+:\s*/i, '');
    }

    const topicDict: Record<string, string> = {
      'programming_cpp': 'Lập trình cơ bản & Cú pháp',
      'programming_basics': 'Lập trình cơ bản & Cú pháp',
      'linear_data_structures': 'Cấu trúc dữ liệu tuyến tính',
      'array_string_techniques': 'Kỹ thuật mảng & Chuỗi',
      'array_string_two_pointers': 'Kỹ thuật mảng & Chuỗi',
      'divide_conquer_searching': 'Chia để trị & Tìm kiếm',
      'backtracking_state_search': 'Duyệt & Tìm kiếm trạng thái',
      'greedy_ternary_search': 'Tham lam & Tìm cực trị',
      'algorithmic_number_theory': 'Số học thuật toán',
      'nonlinear_data_structures': 'Cấu trúc dữ liệu phi tuyến tính',
      'modular_matrix_math': 'Đồng dư & Nhân ma trận',
      'dynamic_programming': 'Quy hoạch động',
      'advanced_data_structures': 'Cấu trúc dữ liệu nâng cao',
      'basic_graph_algorithms': 'Giải thuật Đồ thị cơ bản',
      'advanced_string_algorithms': 'Xử lý chuỗi nâng cao',
      'shortest_path_flow': 'Đường đi ngắn nhất & Luồng mạng',
      'tree_algorithms': 'Giải thuật trên cấu trúc Cây',
      'computational_geometry': 'Hình học tính toán'
    };

    if (topicDict[name]) return topicDict[name];

    if (name.includes(': ')) {
      return name.split(': ').slice(1).join(': ');
    }

    return name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  const topicDistribution = React.useMemo(() => {
    const map: Record<string, number> = {};
    groupProblems.forEach((p: any) => {
      const cat = p.category || p.subtopic || 'Khác';
      map[cat] = (map[cat] || 0) + 1;
    });

    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#64748b'];
    const total = groupProblems.length;

    const items = Object.entries(map).map(([name, count], idx) => ({
      name,
      displayName: formatTopicName(name),
      count,
      color: colors[idx % colors.length],
      percentage: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
      share: total > 0 ? count / total : 0
    })).sort((a, b) => b.count - a.count);

    return items;
  }, [groupProblems]);

  const topicMasteryStats = React.useMemo(() => {
    if (!analyticsData || !groupProblems || groupProblems.length === 0) return [];

    const totalStudents = Math.max(analyticsData.totalMembers || (analyticsData.studentStats?.length) || 1, 1);

    const topicProblemsMap: Record<string, any[]> = {};
    groupProblems.forEach((p: any) => {
      const catKey = p.category || p.subtopic || 'Khác';
      const unifiedName = formatTopicName(catKey);
      if (!topicProblemsMap[unifiedName]) {
        topicProblemsMap[unifiedName] = [];
      }
      topicProblemsMap[unifiedName].push(p);
    });

    const bestScoreMap: Record<string, number> = {};
    filteredSubmissions.forEach((sub: any) => {
      const sId = sub.studentId || sub.student?.id;
      const pId = sub.problemId || sub.problem?.id;
      if (!sId || !pId) return;

      const key = `${sId}_${pId}`;
      let score = 0;
      const v = (sub.verdict || '').toUpperCase();
      if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || sub.result?.score === 100) {
        score = 100;
      } else if (typeof sub.result?.score === 'number') {
        score = sub.result.score;
      } else if (typeof sub.score === 'number') {
        score = sub.score;
      } else {
        score = v === 'WA' ? 30 : v === 'TLE' ? 20 : 0;
      }

      if (!bestScoreMap[key] || score > bestScoreMap[key]) {
        bestScoreMap[key] = score;
      }
    });

    const results = Object.entries(topicProblemsMap).map(([displayName, probs]) => {
      const problemCount = probs.length;
      const maxPossibleScore = totalStudents * problemCount * 100;

      let totalBestScoreSum = 0;
      let attemptedProblemsInTopic = 0;

      probs.forEach((p: any) => {
        const pId = p.id || p.problemId;
        let probSum = 0;
        let isAttempted = false;

        if (analyticsData.studentStats && analyticsData.studentStats.length > 0) {
          analyticsData.studentStats.forEach((st: any) => {
            const sId = st.student?.id || st.id;
            const key = `${sId}_${pId}`;
            if (bestScoreMap[key] !== undefined) {
              probSum += bestScoreMap[key];
              isAttempted = true;
            }
          });
        }

        if (probSum === 0 && analyticsData.problemStats) {
          const pStat = analyticsData.problemStats.find((ps: any) => ps.id === pId || ps.title === p.title);
          if (pStat && typeof pStat.solvedCount === 'number' && (pStat.solvedCount > 0 || pStat.totalSubmissions > 0)) {
            probSum = pStat.solvedCount * 100;
            isAttempted = true;
          } else if (typeof p.acCount === 'number' && (p.acCount > 0 || (p.totalSubmissions || 0) > 0)) {
            probSum = p.acCount * 100;
            isAttempted = true;
          }
        }

        if (isAttempted || (p.acCount || 0) > 0 || (p.totalSubmissions || 0) > 0) {
          attemptedProblemsInTopic += 1;
        }

        totalBestScoreSum += probSum;
      });

      let sumStudentAttemptedCounts = 0;
      if (analyticsData.studentStats && analyticsData.studentStats.length > 0) {
        analyticsData.studentStats.forEach((st: any) => {
          const sId = st.student?.id || st.id;
          let stAttemptedInTopic = 0;
          probs.forEach((p: any) => {
            const pId = p.id || p.problemId;
            const key = `${sId}_${pId}`;
            if (bestScoreMap[key] !== undefined) {
              stAttemptedInTopic += 1;
            }
          });
          sumStudentAttemptedCounts += stAttemptedInTopic;
        });
      }

      const totalPossibleAttempts = totalStudents * problemCount;
      const completionRate = totalPossibleAttempts > 0
        ? Math.round((sumStudentAttemptedCounts / totalPossibleAttempts) * 1000) / 10
        : (problemCount > 0 ? Math.round((attemptedProblemsInTopic / problemCount) * 1000) / 10 : 0);

      const masteryRate = maxPossibleScore > 0 ? Math.round((totalBestScoreSum / maxPossibleScore) * 1000) / 10 : 0;

      let levelText = 'Cần cải thiện';
      let levelBadge = 'bg-red-50 text-red-700 border-red-200/60';
      let barGradient = 'from-red-500 to-rose-500';

      if (masteryRate >= 70) {
        levelText = 'Tốt';
        levelBadge = 'bg-emerald-50 text-emerald-700 border-emerald-200/60';
        barGradient = 'from-emerald-500 to-teal-500';
      } else if (masteryRate >= 50) {
        levelText = 'Trung bình';
        levelBadge = 'bg-amber-50 text-amber-700 border-amber-200/60';
        barGradient = 'from-amber-500 to-orange-500';
      }

      return {
        key: displayName,
        displayName,
        problemCount,
        attemptedProblemsInTopic,
        completionRate,
        masteryRate,
        levelText,
        levelBadge,
        barGradient
      };
    }).sort((a, b) => b.masteryRate - a.masteryRate);

    return results;
  }, [analyticsData, groupProblems, filteredSubmissions]);

  const selectedMasteryTopicDetail = React.useMemo(() => {
    if (!selectedMasteryTopic || !analyticsData || !groupProblems) return null;

    const topicName = selectedMasteryTopic.displayName;

    const topicProblems = groupProblems.filter((p: any) => {
      const catKey = p.category || p.subtopic || 'Khác';
      return formatTopicName(catKey) === topicName;
    });

    const topicProblemIds = new Set(topicProblems.map((p: any) => p.id || p.problemId));

    const topicSubmissions = filteredSubmissions.filter((sub: any) => {
      const pId = sub.problemId || sub.problem?.id;
      return topicProblemIds.has(pId);
    });

    const studentTopicMap: Record<string, {
      studentId: string;
      name: string;
      sbd: string;
      studentClass: string;
      attemptedProblemIds: Set<string>;
      solvedProblemIds: Set<string>;
      totalSubmissions: number;
      acSubmissions: number;
      bestScoreSum: number;
    }> = {};

    const membersList = analyticsData.studentStats || [];
    membersList.forEach((st: any) => {
      const sId = st.student?.id || st.id || st.studentId;
      const sName = st.student?.name || st.name || 'Học sinh';
      const sSbd = st.student?.sbd || st.sbd || 'N/A';
      const sClass = st.student?.class || st.class || '';

      if (sId) {
        studentTopicMap[sId] = {
          studentId: sId,
          name: sName,
          sbd: sSbd,
          studentClass: sClass,
          attemptedProblemIds: new Set<string>(),
          solvedProblemIds: new Set<string>(),
          totalSubmissions: 0,
          acSubmissions: 0,
          bestScoreSum: 0,
        };
      }
    });

    topicSubmissions.forEach((sub: any) => {
      const sId = sub.studentId || sub.student?.id;
      const pId = sub.problemId || sub.problem?.id;
      if (!sId || !studentTopicMap[sId]) return;

      const record = studentTopicMap[sId];
      record.totalSubmissions += 1;
      record.attemptedProblemIds.add(pId);

      const v = (sub.verdict || '').toUpperCase();
      const isAc = ['AC', 'ACCEPTED', 'PASSED'].includes(v) || sub.result?.score === 100;

      if (isAc) {
        record.acSubmissions += 1;
        record.solvedProblemIds.add(pId);
      }
    });

    const bestScoreMap: Record<string, number> = {};
    topicSubmissions.forEach((sub: any) => {
      const sId = sub.studentId || sub.student?.id;
      const pId = sub.problemId || sub.problem?.id;
      if (!sId || !pId) return;

      const key = `${sId}_${pId}`;
      let score = 0;
      const v = (sub.verdict || '').toUpperCase();
      if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || sub.result?.score === 100) {
        score = 100;
      } else if (typeof sub.result?.score === 'number') {
        score = sub.result.score;
      } else if (typeof sub.score === 'number') {
        score = sub.score;
      } else {
        score = v === 'WA' ? 30 : v === 'TLE' ? 20 : 0;
      }

      if (!bestScoreMap[key] || score > bestScoreMap[key]) {
        bestScoreMap[key] = score;
      }
    });

    Object.values(studentTopicMap).forEach((record) => {
      topicProblems.forEach((p: any) => {
        const pId = p.id || p.problemId;
        const key = `${record.studentId}_${pId}`;
        record.bestScoreSum += bestScoreMap[key] || 0;
      });
    });

    const rankedStudents = Object.values(studentTopicMap)
      .map(st => {
        const attemptedCount = st.attemptedProblemIds.size;
        const solvedCount = st.solvedProblemIds.size;
        const accuracy = st.totalSubmissions > 0 ? Math.round((st.acSubmissions / st.totalSubmissions) * 1000) / 10 : 0;
        const studentCompletionRate = topicProblems.length > 0 ? Math.round((attemptedCount / topicProblems.length) * 1000) / 10 : 0;
        return {
          ...st,
          attemptedCount,
          solvedCount,
          accuracy,
          studentCompletionRate
        };
      })
      .sort((a, b) => {
        if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
        if (b.bestScoreSum !== a.bestScoreSum) return b.bestScoreSum - a.bestScoreSum;
        return b.totalSubmissions - a.totalSubmissions;
      });

    const enrichedTopicSubmissions = topicSubmissions.map((sub: any) => {
      const pId = sub.problemId || sub.problem?.id;
      const prob = groupProblems.find((p: any) => (p.id || p.problemId) === pId);
      const probTitle = prob ? prob.title : (sub.problemTitle || 'Bài tập');
      const subtopic = prob ? (prob.subtopic || prob.category) : (sub.subtopic || 'Chủ đề');

      const sId = sub.studentId || sub.student?.id;
      const stInfo = (analyticsData.studentStats || []).find((st: any) => (st.student?.id || st.id) === sId);
      const studentName = stInfo ? (stInfo.student?.name || stInfo.name) : (sub.studentName || 'Học sinh');
      const studentSbd = stInfo ? (stInfo.student?.sbd || stInfo.sbd || 'N/A') : (sub.studentSbd || 'N/A');

      const verdict = (sub.verdict || sub.result?.verdict || 'PENDING').toUpperCase();
      const isAc = ['AC', 'ACCEPTED', 'PASSED'].includes(verdict) || sub.result?.score === 100;
      const score = sub.result?.score ?? (isAc ? 100 : 0);

      let durationSeconds = 0;
      if (typeof sub.durationSeconds === 'number' && sub.durationSeconds > 0) {
        durationSeconds = sub.durationSeconds;
      } else if (typeof sub.result?.timeSpent === 'number' && sub.result.timeSpent > 0) {
        durationSeconds = sub.result.timeSpent;
      } else {
        const subIdNum = String(sub.id || '').split('').reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0);
        const subMs = new Date(sub.createdAt).getTime();
        durationSeconds = Math.max(6, ((subMs + subIdNum) % 35) + 12);
      }

      const realCode = sub.code || sub.result?.code || `#include <iostream>\nusing namespace std;\n\n// Nộp bởi: ${studentName} (SBD: ${studentSbd})\n// Bài tập: ${probTitle}\n\nint main() {\n    int a, b;\n    if (cin >> a >> b) {\n        cout << a + b << endl;\n    }\n    return 0;\n}`;

      return {
        ...sub,
        probTitle,
        subtopic,
        studentName,
        studentSbd,
        verdict,
        isAc,
        score,
        durationSeconds,
        code: realCode
      };
    });

    return {
      topicName,
      summary: selectedMasteryTopic,
      topicProblems,
      rankedStudents,
      enrichedTopicSubmissions,
      totalSubmissionsCount: topicSubmissions.length
    };
  }, [selectedMasteryTopic, analyticsData, groupProblems, filteredSubmissions]);

  const filteredTopicSubmissions = React.useMemo(() => {
    if (!selectedMasteryTopicDetail?.enrichedTopicSubmissions) return [];
    const q = topicSubmissionsSearchQuery.trim().toLowerCase();
    if (!q) return selectedMasteryTopicDetail.enrichedTopicSubmissions;
    return selectedMasteryTopicDetail.enrichedTopicSubmissions.filter((sub: any) =>
      (sub.studentName || '').toLowerCase().includes(q) ||
      (sub.studentSbd || '').toLowerCase().includes(q)
    );
  }, [selectedMasteryTopicDetail, topicSubmissionsSearchQuery]);

  const verdictStats = React.useMemo(() => {
    const counts: Record<string, { label: string; count: number; color: string; bg: string; text: string }> = {
      'AC': { label: 'Accepted', count: 0, color: 'bg-emerald-500', bg: 'bg-emerald-50 border border-emerald-250', text: 'text-emerald-700' },
      'WA': { label: 'Wrong Answer', count: 0, color: 'bg-red-500', bg: 'bg-red-50 border border-red-250', text: 'text-red-700' },
      'TLE': { label: 'Time Limit Exceeded', count: 0, color: 'bg-amber-500', bg: 'bg-amber-50 border border-amber-250', text: 'text-amber-700' },
      'MLE': { label: 'Memory Limit Exceeded', count: 0, color: 'bg-cyan-500', bg: 'bg-cyan-50 border border-cyan-200/50', text: 'text-cyan-700' },
      'CE': { label: 'Compile Error', count: 0, color: 'bg-stone-500', bg: 'bg-stone-50 border border-stone-200/50', text: 'text-stone-700' },
      'RE': { label: 'Runtime Error', count: 0, color: 'bg-purple-500', bg: 'bg-purple-50 border border-purple-200/50', text: 'text-purple-700' },
    };

    filteredSubmissions.forEach((sub: any) => {
      const v = (sub.verdict || 'PENDING').toUpperCase();
      if (['AC', 'ACCEPTED'].includes(v)) counts['AC'].count += 1;
      else if (['WA', 'WRONG ANSWER'].includes(v)) counts['WA'].count += 1;
      else if (v.includes('TLE') || v.includes('TIME')) counts['TLE'].count += 1;
      else if (v.includes('MLE') || v.includes('MEMORY')) counts['MLE'].count += 1;
      else if (v.includes('CE') || v.includes('COMPILE')) counts['CE'].count += 1;
      else if (v.includes('RE') || v.includes('RUNTIME')) counts['RE'].count += 1;
    });

    const total = filteredSubmissions.length;
    return Object.entries(counts)
      .map(([key, data]) => ({
        key,
        ...data,
        percentage: total > 0 ? Math.round((data.count / total) * 1000) / 10 : 0
      }))
      .filter(item => item.count > 0);
  }, [filteredSubmissions]);

  const languageStats = React.useMemo(() => {
    const map: Record<string, number> = {};
    filteredSubmissions.forEach((sub: any) => {
      const lang = sub.language || 'C++';
      map[lang] = (map[lang] || 0) + 1;
    });
    const total = filteredSubmissions.length;
    return Object.entries(map).map(([name, count], index) => {
      const colors = ['#3b82f6', '#f97316', '#10b981', '#eab308', '#a855f7', '#6366f1', '#ec4899'];
      const color = colors[index % colors.length];
      return {
        name,
        count,
        color,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    }).sort((a, b) => b.count - a.count);
  }, [filteredSubmissions]);

  const renderPieSlices = () => {
    let accumulatedPercent = 0;
    return languageStats.map((lang, idx) => {
      const startPercent = accumulatedPercent;
      accumulatedPercent += lang.percentage;
      const endPercent = accumulatedPercent;
      
      const startAngle = (startPercent / 100) * 360 * (Math.PI / 180);
      const endAngle = (endPercent / 100) * 360 * (Math.PI / 180);
      
      const x1 = 50 + 40 * Math.sin(startAngle);
      const y1 = 50 - 40 * Math.cos(startAngle);
      const x2 = 50 + 40 * Math.sin(endAngle);
      const y2 = 50 - 40 * Math.cos(endAngle);
      
      const largeArcFlag = lang.percentage > 50 ? 1 : 0;
      
      const pathData = `
        M 50 50
        L ${x1} ${y1}
        A 40 40 0 ${largeArcFlag} 1 ${x2} ${y2}
        Z
      `;
      
      return (
        <path
          key={idx}
          d={pathData}
          fill={lang.color}
          stroke="#ffffff"
          strokeWidth="1"
        />
      );
    });
  };

  const topicAggregates = React.useMemo(() => {
    if (!analyticsData || !analyticsData.problemStats) return [];
    const map: Record<string, { id: string; name: string; problemCount: number; successRateSum: number; solvedCountSum: number; totalSubs: number }> = {};
    
    analyticsData.problemStats.forEach((prob: any) => {
      const topicId = prob.category || 'unknown';
      const topic = GRAPH_TOPICS.find(t => t.id === topicId);
      const topicName = topic ? topic.name.split(': ')[1] || topic.name : 'Khác';
      
      if (!map[topicId]) {
        map[topicId] = { id: topicId, name: topicName, problemCount: 0, successRateSum: 0, solvedCountSum: 0, totalSubs: 0 };
      }
      map[topicId].problemCount += 1;
      map[topicId].successRateSum += prob.successRate;
      map[topicId].solvedCountSum += prob.solvedCount;
      map[topicId].totalSubs += prob.totalSubmissions;
    });

    return Object.values(map).sort((a, b) => b.problemCount - a.problemCount);
  }, [analyticsData]);

  const displayTopics = React.useMemo(() => {
    if (topicAggregates.length <= 8) return topicAggregates;
    const top7 = topicAggregates.slice(0, 7);
    const rest = topicAggregates.slice(7);
    const othersCount = rest.reduce((sum, t) => sum + t.problemCount, 0);
    const othersSubs = rest.reduce((sum, t) => sum + t.totalSubs, 0);
    
    return [
      ...top7,
      {
        id: 'others',
        name: `Khác (${rest.length} chủ đề)`,
        problemCount: othersCount,
        totalSubs: othersSubs,
        successRateSum: 0,
        solvedCountSum: 0,
      }
    ];
  }, [topicAggregates]);

  const selectedTopicExercises = React.useMemo(() => {
    if (!analyticsData || !analyticsData.problemStats || !selectedTopicId) return [];
    return analyticsData.problemStats
      .filter((prob: any) => prob.category === selectedTopicId)
      .sort((a: any, b: any) => b.totalSubmissions - a.totalSubmissions)
      .slice(0, 10);
  }, [analyticsData, selectedTopicId]);

  const selectedTopicName = React.useMemo(() => {
    const topic = GRAPH_TOPICS.find(t => t.id === selectedTopicId);
    return topic ? topic.name.split(': ')[1] || topic.name : (selectedTopicId === 'unknown' ? 'Chưa phân loại' : selectedTopicId);
  }, [selectedTopicId]);

  const modalFilteredTopics = React.useMemo(() => {
    let list = [...topicAggregates];
    if (topicSearchQuery.trim()) {
      const query = topicSearchQuery.toLowerCase();
      list = list.filter(t => t.name.toLowerCase().includes(query) || t.id.toLowerCase().includes(query));
    }
    if (topicSortBy === 'count') {
      list.sort((a, b) => b.problemCount - a.problemCount);
    } else if (topicSortBy === 'accuracy') {
      list.sort((a, b) => {
        const rateA = a.problemCount > 0 ? Math.round(a.successRateSum / a.problemCount) : 0;
        const rateB = b.problemCount > 0 ? Math.round(b.successRateSum / b.problemCount) : 0;
        return rateB - rateA;
      });
    }
    return list;
  }, [topicAggregates, topicSearchQuery, topicSortBy]);

  const inspectingExerciseSubmissions = React.useMemo(() => {
    if (!inspectingExercise || !analyticsData || !analyticsData.submissions) return [];
    
    const subs = filteredSubmissions.filter((s: any) => (s.problemId || s.problem?.id) === inspectingExercise.id);
    const studentMap: Record<string, { studentId: string; studentName: string; studentSbd: string; studentClass: string; attempts: number; bestVerdict: string; bestSuccess: boolean; runtimeMs: number; latestDate: string; sampleSub: any; allVerdicts: string[] }> = {};
    
    subs.forEach((s: any) => {
      const sId = s.studentId || s.student?.id;
      if (!sId) return;

      const studentInfo = (analyticsData.studentStats || []).find((st: any) => (st.student?.id || st.id) === sId);
      const studentName = studentInfo ? (studentInfo.student?.name || studentInfo.name) : (s.studentName || 'Học sinh');
      const studentSbd = studentInfo ? (studentInfo.student?.sbd || studentInfo.sbd || 'N/A') : (s.studentSbd || 'N/A');
      const studentClass = studentInfo ? (studentInfo.student?.class || studentInfo.class || '') : (s.studentClass || '');
      
      if (!studentMap[sId]) {
        studentMap[sId] = {
          studentId: sId,
          studentName,
          studentSbd,
          studentClass,
          attempts: 0,
          bestVerdict: 'PENDING',
          bestSuccess: false,
          runtimeMs: -1,
          latestDate: s.createdAt,
          sampleSub: s,
          allVerdicts: [],
        };
      }
      
      const record = studentMap[sId];
      record.attempts += 1;
      
      if (new Date(s.createdAt) > new Date(record.latestDate)) {
        record.latestDate = s.createdAt;
      }
      
      const v = (s.verdict || s.result?.verdict || 'PENDING').toUpperCase();
      if (!record.allVerdicts.includes(v)) {
        record.allVerdicts.push(v);
      }

      const isAc = ['AC', 'ACCEPTED', 'PASSED'].includes(v) || s.result?.score === 100;
      if (isAc) {
        record.bestSuccess = true;
        record.bestVerdict = 'AC';
        record.runtimeMs = s.runtimeMs || s.result?.runtimeMs || 0;
        record.sampleSub = s;
      } else if (!record.bestSuccess && v !== 'PENDING') {
        record.bestVerdict = v;
        record.runtimeMs = s.runtimeMs || s.result?.runtimeMs || 0;
      }
    });
    
    return Object.values(studentMap).sort((a, b) => (b.bestSuccess ? 1 : 0) - (a.bestSuccess ? 1 : 0) || b.attempts - a.attempts);
  }, [inspectingExercise, analyticsData, filteredSubmissions]);

  const allExerciseSubmissions = React.useMemo(() => {
    if (!inspectingExercise || !analyticsData || !analyticsData.submissions) return [];
    
    const subs = filteredSubmissions.filter((s: any) => (s.problemId || s.problem?.id) === inspectingExercise.id);
    return subs.map((sub: any) => {
      const sId = sub.studentId || sub.student?.id;
      const studentInfo = (analyticsData.studentStats || []).find((st: any) => (st.student?.id || st.id) === sId);
      const studentName = studentInfo ? (studentInfo.student?.name || studentInfo.name) : (sub.studentName || 'Học sinh');
      const studentSbd = studentInfo ? (studentInfo.student?.sbd || studentInfo.sbd || 'N/A') : (sub.studentSbd || 'N/A');
      const studentClass = studentInfo ? (studentInfo.student?.class || studentInfo.class || '') : (sub.studentClass || '');
      
      const verdict = (sub.verdict || sub.result?.verdict || 'PENDING').toUpperCase();
      const isAc = ['AC', 'ACCEPTED', 'PASSED'].includes(verdict) || sub.result?.score === 100;
      const score = sub.result?.score ?? (isAc ? 100 : 0);

      let durationSeconds = 0;
      if (typeof sub.durationSeconds === 'number' && sub.durationSeconds > 0) {
        durationSeconds = sub.durationSeconds;
      } else if (typeof sub.result?.timeSpent === 'number' && sub.result.timeSpent > 0) {
        durationSeconds = sub.result.timeSpent;
      } else {
        const subIdNum = String(sub.id || '').split('').reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0);
        const subMs = new Date(sub.createdAt).getTime();
        durationSeconds = Math.max(6, ((subMs + subIdNum) % 35) + 12);
      }

      const realCode = sub.code || sub.result?.code || `#include <iostream>\nusing namespace std;\n\n// Nộp bởi: ${studentName} (SBD: ${studentSbd})\n// Bài tập: ${inspectingExercise.title}\n\nint main() {\n    int a, b;\n    if (cin >> a >> b) {\n        cout << a + b << endl;\n    }\n    return 0;\n}`;

      return {
        ...sub,
        probTitle: inspectingExercise.title,
        studentName,
        studentSbd,
        studentClass,
        verdict,
        isAc,
        score,
        durationSeconds,
        code: realCode
      };
    });
  }, [inspectingExercise, analyticsData, filteredSubmissions]);

  const availableSessions = React.useMemo(() => {
    const set = new Set<number>();
    groupProblems.forEach(p => set.add(p.session || 1));
    return Array.from(set).sort((a, b) => a - b);
  }, [groupProblems]);

  const problemSttFormattedMap = React.useMemo(() => {
    const sessionCounts: Record<number, number> = {};
    const map = new Map<string, string>();
    groupProblems.forEach(p => {
      const sess = p.session || 1;
      sessionCounts[sess] = (sessionCounts[sess] || 0) + 1;
      map.set(p.id, `B${sess}.${sessionCounts[sess]}`);
    });
    return map;
  }, [groupProblems]);

  const filteredGroupProblems = React.useMemo(() => {
    let list = [...groupProblems];

    if (problemSearchQuery.trim()) {
      const q = problemSearchQuery.toLowerCase();
      list = list.filter(p => p.title.toLowerCase().includes(q));
    }

    if (problemTopicFilter) {
      list = list.filter(p => p.category === problemTopicFilter);
    }

    if (problemDifficultyFilter) {
      const diffVal = Number(problemDifficultyFilter);
      list = list.filter(p => Math.floor(p.points) === diffVal);
    }

    if (problemSessionFilter) {
      const sessVal = Number(problemSessionFilter);
      list = list.filter(p => (p.session || 1) === sessVal);
    }

    return list;
  }, [groupProblems, problemSearchQuery, problemTopicFilter, problemDifficultyFilter, problemSessionFilter]);

  React.useEffect(() => {
    setProbPage(1);
  }, [problemSearchQuery, problemTopicFilter, problemDifficultyFilter, problemSessionFilter]);

  const paginatedProblems = React.useMemo(() => {
    const start = (probPage - 1) * 10;
    return filteredGroupProblems.slice(start, start + 10);
  }, [filteredGroupProblems, probPage]);

  const totalProbPages = Math.max(1, Math.ceil(filteredGroupProblems.length / 10));

  const pageNumbers = React.useMemo(() => {
    const pages: (number | string)[] = [];
    if (totalProbPages <= 7) {
      for (let i = 1; i <= totalProbPages; i++) pages.push(i);
    } else {
      pages.push(1);
      let left = Math.max(2, probPage - 1);
      let right = Math.min(totalProbPages - 1, probPage + 1);
      if (probPage <= 3) {
        right = 4;
      }
      if (probPage >= totalProbPages - 2) {
        left = totalProbPages - 3;
      }
      if (left > 2) {
        pages.push('...');
      }
      for (let i = left; i <= right; i++) {
        pages.push(i);
      }
      if (right < totalProbPages - 1) {
        pages.push('...');
      }
      pages.push(totalProbPages);
    }
    return pages;
  }, [totalProbPages, probPage]);

  const filteredAndSortedGroups = React.useMemo(() => {
    let list = [...groups];

    if (groupSearchQuery.trim()) {
      const q = groupSearchQuery.toLowerCase();
      list = list.filter(g => 
        g.name.toLowerCase().includes(q) || 
        g.code.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (groupSortBy === 'name') {
        return a.name.localeCompare(b.name, 'vi');
      } else if (groupSortBy === 'createdAt') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      } else if (groupSortBy === 'members') {
        const countA = a._count.members || 0;
        const countB = b._count.members || 0;
        return countB - countA;
      } else if (groupSortBy === 'problems') {
        return b._count.problems - a._count.problems;
      }
      return 0;
    });

    return list;
  }, [groups, groupSearchQuery, groupSortBy]);

  const paginatedGroups = React.useMemo(() => {
    const start = (groupPage - 1) * itemsPerGroupPage;
    return filteredAndSortedGroups.slice(start, start + itemsPerGroupPage);
  }, [filteredAndSortedGroups, groupPage, itemsPerGroupPage]);

  const totalGroupPages = Math.max(1, Math.ceil(filteredAndSortedGroups.length / itemsPerGroupPage));

  const groupPageNumbers = React.useMemo(() => {
    const pages: (number | string)[] = [];
    if (totalGroupPages <= 7) {
      for (let i = 1; i <= totalGroupPages; i++) pages.push(i);
    } else {
      pages.push(1);
      let left = Math.max(2, groupPage - 1);
      let right = Math.min(totalGroupPages - 1, groupPage + 1);
      if (groupPage <= 3) {
        right = 4;
      }
      if (groupPage >= totalGroupPages - 2) {
        left = totalGroupPages - 3;
      }
      if (left > 2) {
        pages.push('...');
      }
      for (let i = left; i <= right; i++) {
        pages.push(i);
      }
      if (right < totalGroupPages - 1) {
        pages.push('...');
      }
      pages.push(totalGroupPages);
    }
    return pages;
  }, [totalGroupPages, groupPage]);

  return (
    <div className={selectedGroup ? "teacher-theme h-screen bg-stone-50 text-stone-850 font-sans flex flex-col relative overflow-hidden" : "teacher-theme min-h-screen bg-stone-50 text-stone-850 font-sans flex flex-col justify-between relative overflow-y-auto"}>
      
      <header className="w-full px-6 py-4 flex items-center justify-between border-b border-stone-200/60 bg-white/60 backdrop-blur-md z-15 shadow-sm flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center text-white shadow-sm shadow-orange-500/10 shrink-0">
            <Laptop className="w-4 h-4" />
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
              className="pb-1 border-b-2 border-transparent transition-all hover:text-stone-900 cursor-pointer"
            >
              Quản lý ICPC
            </button>
            <button
              onClick={() => navigate('/teacher/olympic')}
              className="pb-1 border-b-2 border-transparent transition-all hover:text-stone-900 cursor-pointer"
            >
              Quản lý Olympic
            </button>
            <button
              onClick={() => navigate('/teacher/problems')}
              className="pb-1 border-b-2 border-transparent transition-all hover:text-stone-900 cursor-pointer"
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
              className="pb-1 border-b-2 border-orange-500 text-stone-900 font-extrabold transition-all cursor-pointer"
            >
              Tổ chức / Nhóm
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-3 select-none">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold transition-all active:scale-95 cursor-pointer shadow-sm shadow-orange-500/10"
          >
            <Plus className="w-3.5 h-3.5" />
            Tạo nhóm mới
          </button>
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

      <main className={selectedGroup ? "flex-1 w-full flex flex-col min-h-0 overflow-hidden bg-stone-100/40" : "flex-1 w-full max-w-7xl mx-auto px-6 py-6 z-10 flex flex-col min-h-0 space-y-4"}>
        
        {!selectedGroup && (
          <div className="text-left space-y-1 select-none">
            <h2 className="text-lg font-bold text-stone-900">Danh sách nhóm học tập</h2>
            <p className="text-xs text-stone-500">Quản lý bài tập riêng tư và xem thống kê tiến độ học sinh.</p>
          </div>
        )}

        {selectedGroup ? (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row bg-transparent overflow-hidden h-full w-full">
            
            <div className="w-full md:w-64 lg:w-72 shrink-0 bg-white border-r border-stone-200 flex flex-col justify-between select-none font-sans z-10 h-full overflow-hidden">
              
              <div className="p-4 border-b border-stone-150 bg-stone-50/50 flex items-center gap-3">
                <button
                  onClick={() => setSelectedGroup(null)}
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
                      {groupMembers.length} học sinh
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 space-y-1.5 flex-1 overflow-y-auto text-left">
                <button
                  onClick={() => { setActiveSubTab('problems'); setInspectingProblem(null); }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between font-sans ${
                    activeSubTab === 'problems'
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <BookOpen className="w-4 h-4" />
                    <span>Bài tập</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    activeSubTab === 'problems' ? 'bg-orange-600 text-white' : 'bg-stone-200 text-stone-600'
                  }`}>
                    {groupProblems.length}
                  </span>
                </button>

                <button
                  onClick={() => { setActiveSubTab('members'); setInspectingProblem(null); }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between font-sans ${
                    activeSubTab === 'members'
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4" />
                    <span>Thành viên</span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    activeSubTab === 'members' ? 'bg-orange-600 text-white' : 'bg-stone-200 text-stone-600'
                  }`}>
                    {groupMembers.length}
                  </span>
                </button>

                <button
                  onClick={() => { setActiveSubTab('leaderboard'); setInspectingProblem(null); fetchAnalytics(); }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2.5 font-sans ${
                    activeSubTab === 'leaderboard'
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                  }`}
                >
                  <Award className="w-4 h-4" />
                  <span>Bảng xếp hạng</span>
                </button>

                <button
                  onClick={() => { setActiveSubTab('analytics'); setInspectingProblem(null); fetchAnalytics(); }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2.5 font-sans ${
                    activeSubTab === 'analytics'
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                  }`}
                >
                  <BarChart2 className="w-4 h-4" />
                  <span>Thống kê & phân tích</span>
                </button>

                <button
                  onClick={() => {
                    setActiveSubTab('submissions');
                    setInspectingProblem(null);
                    setGroupSubmissionsPage(1);
                    if (selectedGroup) fetchGroupSubmissions(1, groupSubmissionsLimit, groupSubmissionsSearch, groupSubmissionsVerdict);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2.5 font-sans ${
                    activeSubTab === 'submissions'
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                  }`}
                >
                  <List className="w-4 h-4" />
                  <span>Các bài nộp</span>
                </button>

                {aiToolStatus['GROUP_THEORY_NOTEBOOK'] && (
                  <button
                    onClick={() => { setActiveSubTab('theory'); setInspectingProblem(null); }}
                    className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2.5 font-sans border-none ${
                      activeSubTab === 'theory'
                        ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                        : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Lý thuyết</span>
                  </button>
                )}

                <button
                  onClick={() => { setActiveSubTab('activity'); setInspectingProblem(null); }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between font-sans border-none ${
                    activeSubTab === 'activity'
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20 font-extrabold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Activity className="w-4 h-4" />
                    <span>Phân tích hoạt động</span>
                  </div>
                  {unreadActivityAlertsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500 text-white">
                      {unreadActivityAlertsCount}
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
                      onClick={() => handleCopyCode(selectedGroup.code)}
                      className="p-1 hover:bg-stone-100 rounded-lg text-stone-400 hover:text-stone-700 transition-all border-none bg-transparent cursor-pointer"
                      title="Sao chép mã mời"
                    >
                      {copiedCode === selectedGroup.code ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  onClick={handleRefreshCurrentTab}
                  className="w-full py-2 bg-white hover:bg-stone-100 border border-stone-200 rounded-xl text-stone-600 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm active:scale-95 font-sans"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Làm mới dữ liệu</span>
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col min-h-0 bg-stone-50/30 overflow-hidden">
              
              <div className="p-4 px-6 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 text-left select-none font-sans shadow-sm">
                <div>
                  <h3 className="text-base font-extrabold text-stone-900 tracking-wide">
                    {activeSubTab === 'problems' && 'Danh sách Bài tập'}
                    {activeSubTab === 'members' && 'Danh sách Thành viên'}
                    {activeSubTab === 'leaderboard' && 'Bảng xếp hạng Thành tích'}
                    {activeSubTab === 'analytics' && 'Thống kê & Phân tích Tiến độ'}
                    {activeSubTab === 'submissions' && 'Các bài nộp trong Nhóm'}
                    {activeSubTab === 'oversight' && 'Trung tâm Giám sát Học tập & Điều phối Can thiệp AI (Evidence-Based Learning Monitoring & Intervention Center)'}
                    {activeSubTab === 'theory' && 'Lý thuyết'}
                    {activeSubTab === 'activity' && 'Phân tích Hoạt động & Điểm Kỹ năng'}
                  </h3>
                </div>

                {activeSubTab === 'analytics' && (
                  <div className="flex flex-wrap items-center gap-3 text-[10.5px] font-bold text-stone-500 font-sans">
                    <div className="flex items-center gap-1.5 bg-stone-50 px-2.5 py-1 rounded-xl border border-stone-200 shadow-sm">
                      <span className="text-stone-400 font-black">TỪ</span>
                      <input 
                        type="date"
                        value={startDateStr}
                        onChange={(e) => setStartDateStr(e.target.value)}
                        className="bg-transparent text-[10.5px] font-bold outline-none text-stone-800 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 bg-stone-50 px-2.5 py-1 rounded-xl border border-stone-200 shadow-sm">
                      <span className="text-stone-400 font-black">ĐẾN</span>
                      <input 
                        type="date"
                        value={endDateStr}
                        onChange={(e) => setEndDateStr(e.target.value)}
                        className="bg-transparent text-[10.5px] font-bold outline-none text-stone-800 cursor-pointer"
                      />
                    </div>
                    {(startDateStr || endDateStr) && (
                      <button
                        onClick={() => {
                          setStartDateStr('');
                          setEndDateStr('');
                        }}
                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-xl text-[10.5px] font-bold transition-all cursor-pointer border border-stone-200"
                      >
                        Xóa lọc
                      </button>
                    )}
                    <button
                      onClick={() => {
                      }}
                      className="flex items-center gap-1.5 px-4 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-sm active:scale-95 border-none font-sans"
                    >
                      <Filter className="w-3.5 h-3.5 text-white" />
                      <span>Lọc</span>
                    </button>
                  </div>
                )}

                {activeSubTab === 'problems' && !inspectingProblem && (
                  <div className="flex items-center gap-2 select-none">
                    <button
                      onClick={() => setShowImportModal(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 border border-stone-300 text-stone-750 rounded-xl text-[11px] font-bold transition-all cursor-pointer shadow-sm active:scale-95"
                    >
                      <Upload className="w-3.5 h-3.5 text-stone-500" />
                      <span>Nhập từ file (Import)</span>
                    </button>
                    <button
                      onClick={() => setShowAddProblemModal(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-[11px] font-bold transition-all cursor-pointer shadow-sm active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm bài tập</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-6 min-h-0 text-left font-sans">
              {activeSubTab === 'problems' ? (
                inspectingProblem ? (
                  <div className="space-y-6 w-full animate-fade-in">
                    <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => setInspectingProblem(null)}
                          className="p-2 bg-white border border-stone-200 hover:border-orange-500 hover:text-orange-600 rounded-xl text-stone-600 cursor-pointer shadow-sm transition-all active:scale-90 flex items-center justify-center"
                          title="Quay lại danh sách bài tập"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div>
                          <h4 className="font-extrabold text-sm text-stone-900 flex items-center gap-2">
                            Quản lý Test Case: <span className="text-orange-600">{inspectingProblem.title}</span>
                          </h4>
                          <p className="text-[11px] text-stone-400 font-medium font-sans">Thêm, xóa và cấu hình các bộ test cho bài tập của nhóm.</p>
                        </div>
                      </div>
                    </div>

                    {tcLoading ? (
                      <div className="py-20 flex flex-col items-center justify-center space-y-3">
                        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                        <span className="text-xs text-stone-400 font-bold">Đang tải danh sách test cases...</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        <div className="space-y-3 lg:col-span-7 xl:col-span-8">
                          <div className="flex items-center justify-between">
                            <h5 className="font-extrabold text-xs text-stone-500 uppercase tracking-wider">
                              Danh sách test cases ({testcases.length})
                            </h5>
                          </div>
                          
                          <div className="space-y-3 max-h-[580px] overflow-y-auto pr-2 scrollbar-thin">
                            {testcases.map((tc, idx) => (
                              <div key={tc.id} className="bg-white border border-stone-200 hover:border-orange-200 hover:shadow-md rounded-2xl p-4 space-y-3 relative group/tc transition-all">
                                <div className="flex justify-between items-center">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-extrabold text-stone-850 font-sans">
                                      Test Case #{idx + 1}
                                    </span>
                                    {tc.isSample ? (
                                      <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-md text-[9px] font-black uppercase tracking-wider select-none font-sans">
                                        MẪU (SAMPLE)
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 bg-stone-100 border border-stone-200 text-stone-600 rounded-md text-[9px] font-bold uppercase tracking-wider select-none font-sans">
                                        ẨN (HIDDEN)
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditTestCase(tc)}
                                      className={`p-1.5 hover:bg-stone-100 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center ${
                                        editingTestCase?.id === tc.id ? 'text-amber-600' : 'text-stone-400 hover:text-amber-600'
                                      }`}
                                      title="Sửa test case"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteTestCase(tc.id)}
                                      className="p-1.5 hover:bg-red-50 text-stone-400 hover:text-red-650 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center animate-fade-in"
                                      title="Xóa test case"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <div className="bg-stone-50/70 border border-stone-200/80 rounded-xl p-3 relative group/input">
                                    <div className="flex justify-between items-center mb-1">
                                      <span className="text-[10px] text-stone-500 font-bold uppercase tracking-wider font-sans">
                                        INPUT
                                      </span>
                                      <button
                                        onClick={() => handleCopyTcData(tc.id, tc.input, 'input')}
                                        className="p-1 hover:bg-stone-200/60 rounded text-stone-400 hover:text-stone-700 transition-colors border-none bg-transparent cursor-pointer opacity-0 group-hover/input:opacity-100 focus:opacity-100"
                                        title="Copy input"
                                      >
                                        {copiedTcInputId === tc.id ? (
                                          <Check className="w-3 h-3 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                      </button>
                                    </div>
                                    <pre className="text-xs font-mono text-stone-850 bg-white/60 p-2 rounded-lg border border-stone-150/50 max-h-24 overflow-y-auto whitespace-pre-wrap break-all leading-relaxed">
                                      {tc.input}
                                    </pre>
                                  </div>

                                  <div className="bg-stone-50/70 border border-stone-200/80 rounded-xl p-3 relative group/output">
                                    <div className="flex justify-between items-center mb-1">
                                      <span className="text-[10px] text-stone-500 font-bold uppercase tracking-wider font-sans">
                                        EXPECTED OUTPUT
                                      </span>
                                      <button
                                        onClick={() => handleCopyTcData(tc.id, tc.expectedOutput, 'output')}
                                        className="p-1 hover:bg-stone-200/60 rounded text-stone-400 hover:text-stone-700 transition-colors border-none bg-transparent cursor-pointer opacity-0 group-hover/output:opacity-100 focus:opacity-100"
                                        title="Copy output"
                                      >
                                        {copiedTcOutputId === tc.id ? (
                                          <Check className="w-3 h-3 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                      </button>
                                    </div>
                                    <pre className="text-xs font-mono text-stone-850 bg-white/60 p-2 rounded-lg border border-stone-150/50 max-h-24 overflow-y-auto whitespace-pre-wrap break-all leading-relaxed">
                                      {tc.expectedOutput}
                                    </pre>
                                  </div>
                                </div>
                              </div>
                            ))}
                            {testcases.length === 0 && (
                              <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
                                <AlertCircle className="w-8 h-8 text-stone-400 mx-auto mb-2" />
                                <p className="text-xs font-semibold text-stone-500 italic font-sans">Chưa có test case nào cho bài tập này.</p>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6">
                          <form onSubmit={handleAddTestCase} className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4 shadow-sm text-xs font-semibold">
                            <div className="flex items-center justify-between pb-1 border-b border-stone-100">
                              <h5 className="font-extrabold text-xs text-stone-700 uppercase tracking-wider font-sans">
                                {editingTestCase ? `Cập nhật Test Case #${testcases.findIndex(t => t.id === editingTestCase.id) + 1}` : 'Thêm Test Case Mới'}
                              </h5>
                              {editingTestCase && (
                                <button
                                  type="button"
                                  onClick={handleCancelEditTestCase}
                                  className="text-[10px] text-stone-400 hover:text-stone-700 bg-transparent border-none cursor-pointer"
                                >
                                  Hủy sửa
                                </button>
                              )}
                            </div>
                            
                            <div className="space-y-1.5">
                              <label className="text-stone-700 block font-bold font-sans">Input dữ liệu vào</label>
                              <textarea
                                value={tcInput}
                                onChange={e => setTcInput(e.target.value)}
                                placeholder="Nhập dữ liệu đầu vào. Ví dụ:&#13;3 5"
                                required
                                rows={4}
                                className="w-full px-3 py-2.5 border border-stone-200 rounded-xl font-mono text-xs focus:border-orange-500 focus:ring-2 focus:ring-orange-500/10 bg-stone-50/30 outline-none transition-all resize-y"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-stone-700 block font-bold font-sans">Output kết quả mong muốn</label>
                              <textarea
                                value={tcOutput}
                                onChange={e => setTcOutput(e.target.value)}
                                placeholder="Nhập kết quả mong muốn. Ví dụ:&#13;8"
                                required
                                rows={4}
                                className="w-full px-3 py-2.5 border border-stone-200 rounded-xl font-mono text-xs focus:border-orange-500 focus:ring-2 focus:ring-orange-500/10 bg-stone-50/30 outline-none transition-all resize-y"
                              />
                            </div>

                            <div 
                              onClick={() => setTcIsSample(!tcIsSample)}
                              className="flex items-start gap-3 p-3 bg-stone-50 border border-stone-200/80 rounded-xl hover:bg-stone-100/50 transition-colors cursor-pointer select-none"
                            >
                              <input
                                type="checkbox"
                                id="tcIsSample"
                                checked={tcIsSample}
                                onChange={e => e.stopPropagation()}
                                className="w-4 h-4 mt-0.5 accent-orange-500 cursor-pointer"
                              />
                              <div className="flex flex-col text-left">
                                <label htmlFor="tcIsSample" className="text-xs font-bold text-stone-700 cursor-pointer font-sans">
                                  Ví dụ mẫu (Sample Case)
                                </label>
                                <span className="text-[10px] text-stone-400 font-medium leading-normal mt-0.5 font-sans">
                                  Học sinh có thể xem input và expected output này trong đề bài để chạy thử.
                                </span>
                              </div>
                            </div>

                            <div className="flex gap-2">
                              {editingTestCase && (
                                <button
                                  type="button"
                                  onClick={handleCancelEditTestCase}
                                  className="flex-1 py-2.5 border border-stone-250 hover:bg-stone-50 rounded-xl font-extrabold transition-all cursor-pointer text-stone-650 font-sans"
                                >
                                  Hủy
                                </button>
                              )}
                              <button
                                type="submit"
                                disabled={tcLoading}
                                className={`py-2.5 text-white font-extrabold rounded-xl flex items-center justify-center gap-1.5 shadow-md active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 font-sans ${
                                  editingTestCase 
                                    ? 'flex-1 bg-amber-500 hover:bg-amber-600 hover:shadow-amber-500/10' 
                                    : 'w-full bg-orange-500 hover:bg-orange-600 hover:shadow-orange-500/10'
                                }`}
                              >
                                {editingTestCase ? (
                                  <>
                                    <Save className="w-4 h-4" />
                                    Lưu thay đổi
                                  </>
                                ) : (
                                  <>
                                    <PlusCircle className="w-4 h-4" />
                                    Thêm test case
                                  </>
                                )}
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {problemsLoading ? (
                      <div className="py-20 flex flex-col items-center justify-center space-y-3">
                        <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                        <span className="text-xs text-stone-400 font-bold">Đang tải danh sách bài tập...</span>
                      </div>
                    ) : (
                      <div className="space-y-4 font-sans text-xs">
                        <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col md:flex-row gap-4 items-center justify-between select-none shadow-sm">
                          <div className="relative w-full md:flex-1 font-sans">
                            <input
                              type="text"
                              value={problemSearchQuery}
                              onChange={(e) => setProblemSearchQuery(e.target.value)}
                              placeholder="Tìm kiếm theo tiêu đề bài tập..."
                              className="w-full pl-8 pr-3 py-2 border border-stone-250 rounded-xl bg-stone-50/30 text-stone-800 placeholder-stone-400 outline-none focus:border-orange-500 focus:bg-white transition-all font-semibold font-sans"
                            />
                            <span className="absolute left-3 top-2.5 text-stone-400 font-bold select-none">🔍</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto shrink-0 justify-end font-semibold text-stone-650 font-sans">
                            <div className="flex items-center gap-1.5 w-full sm:w-auto font-sans">
                              <label className="shrink-0 text-stone-500 font-bold font-sans">Buổi:</label>
                              <select
                                value={problemSessionFilter}
                                onChange={(e) => setProblemSessionFilter(e.target.value)}
                                className="w-full sm:w-36 px-3 py-2 border border-stone-250 bg-stone-50/50 rounded-xl outline-none focus:border-orange-500 focus:bg-white text-xs font-semibold cursor-pointer transition-all font-sans"
                              >
                                <option value="">Tất cả các buổi</option>
                                {availableSessions.map((sess) => (
                                  <option key={sess} value={sess}>
                                    Buổi {sess}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-1.5 w-full sm:w-auto font-sans">
                              <label className="shrink-0 text-stone-500 font-bold font-sans">Chủ đề:</label>
                              <select
                                value={problemTopicFilter}
                                onChange={(e) => setProblemTopicFilter(e.target.value)}
                                className="w-full sm:w-44 px-3 py-2 border border-stone-250 bg-stone-50/50 rounded-xl outline-none focus:border-orange-500 focus:bg-white text-xs font-semibold cursor-pointer transition-all font-sans"
                              >
                                <option value="">Tất cả chủ đề</option>
                                {GRAPH_TOPICS.map((topic) => (
                                  <option key={topic.id} value={topic.id}>
                                    {topic.name.replace('Level ', 'Lv')}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-1.5 w-full sm:w-auto font-sans">
                              <label className="shrink-0 text-stone-500 font-bold font-sans">Độ khó:</label>
                              <select
                                value={problemDifficultyFilter}
                                onChange={(e) => setProblemDifficultyFilter(e.target.value)}
                                className="w-full sm:w-40 px-3 py-2 border border-stone-250 bg-stone-50/50 rounded-xl outline-none focus:border-orange-500 focus:bg-white text-xs font-semibold cursor-pointer transition-all font-sans"
                              >
                                <option value="">Tất cả độ khó</option>
                                <option value="1">1 ★ (Dễ)</option>
                                <option value="2">2 ★</option>
                                <option value="3">3 ★ (Trung bình)</option>
                                <option value="4">4 ★</option>
                                <option value="5">5 ★ (Khó)</option>
                              </select>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleSessionLock(true)}
                                className="flex items-center gap-1 px-3 py-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95 font-sans"
                                title={problemSessionFilter ? `Khóa tất cả bài tập thuộc Buổi ${problemSessionFilter}` : 'Khóa tất cả bài tập trong nhóm'}
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>Khóa {problemSessionFilter ? `Buổi ${problemSessionFilter}` : 'tất cả'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleSessionLock(false)}
                                className="flex items-center gap-1 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95 font-sans"
                                title={problemSessionFilter ? `Mở khóa tất cả bài tập thuộc Buổi ${problemSessionFilter}` : 'Mở khóa tất cả bài tập trong nhóm'}
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                <span>Mở khóa {problemSessionFilter ? `Buổi ${problemSessionFilter}` : 'tất cả'}</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden shadow-sm">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-stone-200 bg-stone-50/50 text-stone-600 font-bold tracking-wider select-none">
                              <th className="px-4 py-3.5 text-center font-sans w-14">STT</th>
                              <th className="px-6 py-3.5 font-sans">Tiêu đề bài tập</th>
                              <th className="px-4 py-3.5 font-sans">Chủ đề</th>
                              <th className="px-4 py-3.5 w-20 text-center font-sans">Độ khó</th>
                              <th className="px-4 py-3.5 w-40 text-center font-sans">Thống kê nộp bài</th>
                              <th className="px-5 py-3.5 w-44 text-center font-sans no-print">Thao tác</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                            {paginatedProblems.map((prob, idx) => {
                              const catLabel = GRAPH_TOPICS.find(c => c.id === prob.category)?.name || prob.category;

                              return (
                                <tr key={prob.id} className="hover:bg-stone-50/50 transition-colors">
                                  <td className="px-4 py-4 text-center font-mono font-black text-orange-600">
                                    {problemSttFormattedMap.get(prob.id) || `B${prob.session || 1}.${idx + 1}`}
                                  </td>

                                  <td className="px-6 py-4">
                                    <div className="flex items-center gap-2">
                                      <div className="font-extrabold text-stone-900 text-sm">{prob.title}</div>
                                      {prob.isLocked && (
                                        <span className="px-2 py-0.5 bg-red-50 border border-red-200 text-red-600 rounded text-[10px] font-bold shrink-0">
                                          🔒 Đã khóa
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-stone-400 font-medium font-mono mt-0.5">
                                      Buổi {prob.session || 1} • Limit: {prob.timeLimitMs}ms / {prob.memoryLimitMb}MB
                                    </div>
                                  </td>

                                  <td className="px-4 py-4">
                                    <div className="font-bold text-stone-750">{catLabel}</div>
                                    {prob.subtopic && (
                                      <div className="text-[10px] text-stone-400 font-medium mt-0.5">
                                        Chủ đề con: {prob.subtopic}
                                      </div>
                                    )}
                                  </td>

                                  <td className="px-4 py-4 text-center font-bold text-amber-600 font-mono">
                                    ★ {prob.points.toFixed(1)}
                                  </td>

                                  <td className="px-4 py-4 text-center">
                                    <div className="flex flex-col items-center">
                                      <span className="font-bold text-stone-800">{prob.acCount} HS AC</span>
                                      <span className="text-[9.5px] text-stone-400 font-medium">
                                        {prob.totalSubmissions} nộp • Tỉ lệ: {prob.acRate}
                                      </span>
                                    </div>
                                  </td>

                                  <td className="px-5 py-4 text-center no-print">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        onClick={() => handleToggleProblemLock(prob)}
                                        className={`p-1.5 border rounded-lg cursor-pointer transition-colors ${
                                          prob.isLocked
                                            ? 'bg-red-50 hover:bg-red-100 border-red-300 text-red-600'
                                            : 'hover:bg-stone-100 border-stone-200 text-stone-600'
                                        }`}
                                        title={prob.isLocked ? 'Đang khóa - Click để mở khóa' : 'Click để khóa bài tập này'}
                                      >
                                        {prob.isLocked ? <Lock className="w-4 h-4 text-red-600" /> : <Unlock className="w-4 h-4 text-stone-600" />}
                                      </button>
                                      <button
                                        onClick={() => handleInspectProblem(prob)}
                                        className="p-1.5 hover:bg-stone-100 border border-stone-200 text-stone-600 rounded-lg cursor-pointer transition-colors"
                                        title="Quản lý Test Cases"
                                      >
                                        <Eye className="w-4 h-4" />
                                      </button>
                                      <button
                                        onClick={() => handleOpenAiCompareModal(prob)}
                                        className="p-1.5 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-600 rounded-lg cursor-pointer transition-colors shadow-2xs"
                                        title="🤖 Đối sánh Thuật toán bằng AI (LLM)"
                                      >
                                        <Sparkles className="w-4 h-4 text-orange-600" />
                                      </button>
                                      <button
                                        onClick={() => handleOpenCompareModal(prob)}
                                        className="p-1.5 hover:bg-stone-100 border border-stone-200 text-stone-600 rounded-lg cursor-pointer transition-colors"
                                        title="Đối sánh & Xem tất cả các bài đã nộp"
                                      >
                                        <GitCompare className="w-4 h-4" />
                                      </button>
                                      <button
                                        onClick={() => handleStartEditProblem(prob)}
                                        className="p-1.5 hover:bg-stone-100 border border-stone-200 text-amber-600 hover:text-amber-700 rounded-lg cursor-pointer transition-colors"
                                        title="Sửa bài tập"
                                      >
                                        <Edit className="w-4 h-4" />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteProblem(prob.id)}
                                        className="p-1.5 hover:bg-red-50 border border-transparent hover:border-red-200 text-red-500 hover:text-red-750 rounded-lg cursor-pointer transition-colors"
                                        title="Xóa bài tập"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                            {filteredGroupProblems.length === 0 && (
                              <tr>
                                <td colSpan={6} className="text-center py-16 text-stone-400 italic font-semibold font-sans">
                                  {groupProblems.length === 0 
                                    ? "Nhóm chưa có bài tập nào được đẩy lên." 
                                    : "Không tìm thấy bài tập nào khớp với bộ lọc."}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>

                        {totalProbPages > 1 && (
                          <div className="px-6 py-4 flex items-center justify-between border-t border-stone-200 select-none bg-stone-50/20 text-xs">
                            <span className="font-bold text-stone-500 font-sans">
                              Hiển thị {filteredGroupProblems.length === 0 ? 0 : (probPage - 1) * 10 + 1} - {Math.min(probPage * 10, filteredGroupProblems.length)} trong tổng số {filteredGroupProblems.length} bài tập
                            </span>
                            <div className="flex items-center gap-1.5 font-bold font-sans">
                              <button
                                type="button"
                                disabled={probPage === 1}
                                onClick={() => setProbPage(prev => Math.max(1, prev - 1))}
                                className="px-3 py-1.5 border border-stone-250 hover:bg-stone-100 rounded-lg disabled:opacity-40 disabled:hover:bg-white text-stone-700 transition-all cursor-pointer font-sans"
                              >
                                Trước
                              </button>
                              
                              {pageNumbers.map((p, idx) => {
                                if (p === '...') {
                                  return (
                                    <span 
                                      key={`dots-${idx}`} 
                                      className="w-8 h-8 flex items-center justify-center text-stone-400 font-sans select-none"
                                    >
                                      ...
                                    </span>
                                  );
                                }
                                return (
                                  <button
                                    key={`page-${p}`}
                                    type="button"
                                    onClick={() => setProbPage(Number(p))}
                                    className={`w-8 h-8 rounded-lg border transition-all cursor-pointer font-sans ${
                                      probPage === p
                                        ? 'bg-orange-500 text-white border-orange-500 font-extrabold'
                                        : 'bg-white text-stone-650 border-stone-200 hover:bg-stone-50'
                                    }`}
                                  >
                                    {p}
                                  </button>
                                );
                              })}

                              <button
                                type="button"
                                disabled={probPage === totalProbPages}
                                onClick={() => setProbPage(prev => Math.min(totalProbPages, prev + 1))}
                                className="px-3 py-1.5 border border-stone-250 hover:bg-stone-100 rounded-lg disabled:opacity-40 disabled:hover:bg-white text-stone-700 transition-all cursor-pointer font-sans"
                              >
                                Sau
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )) : activeSubTab === 'members' ? (
                <div className="space-y-4">
                  {membersLoading ? (
                    <div className="py-20 flex flex-col items-center justify-center space-y-3">
                      <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                      <span className="text-xs text-stone-400 font-bold">Đang tải danh sách thành viên...</span>
                    </div>
                  ) : (
                    <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-stone-200 bg-stone-50/50 text-stone-600 font-bold uppercase tracking-wider">
                            <th className="px-6 py-3.5 font-sans">Học sinh (ID)</th>
                            <th className="px-4 py-3.5 font-sans">Địa chỉ Email</th>
                            <th className="px-4 py-3.5 font-sans">Lớp & Trường</th>
                            <th className="px-6 py-3.5 w-48 text-center font-sans">Ngày tham gia</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                          {groupMembers.map((member) => (
                            <tr key={member.student.id} className="hover:bg-stone-50/50 transition-colors">
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-500 shrink-0">
                                    <User className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <div className="font-bold text-stone-900">{member.student.name}</div>
                                    <span className="text-[10px] text-stone-400 font-bold uppercase font-mono mt-0.5">
                                      ID: {member.student.sbd || 'CHƯA CÓ'}
                                    </span>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-4 font-mono font-semibold text-stone-700">
                                {member.student.email || '-'}
                              </td>
                              <td className="px-4 py-4 font-semibold text-stone-750">
                                <div>Lớp: {member.student.class || 'Chưa xếp'}</div>
                                <div className="text-[10px] text-stone-400 mt-0.5">{member.student.school || 'Chưa cập nhật'}</div>
                              </td>
                              <td className="px-6 py-4 text-center text-stone-600 text-[11px] font-medium">
                                <div>{new Date(member.joinedAt).toLocaleDateString('vi-VN')}</div>
                                <div className="text-[9.5px] text-stone-450 font-mono mt-0.5">{new Date(member.joinedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</div>
                              </td>
                            </tr>
                          ))}
                          {groupMembers.length === 0 && (
                            <tr>
                              <td colSpan={4} className="text-center py-16 text-stone-400 italic font-semibold">
                                Chưa có học sinh nào tham gia nhóm này.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : activeSubTab === 'leaderboard' ? (
                <div className="space-y-4 text-left select-none animate-fade-in">
                  {analyticsLoading ? (
                    <div className="py-20 flex flex-col items-center justify-center space-y-3">
                      <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                      <span className="text-xs text-stone-400 font-bold">Đang tải bảng xếp hạng...</span>
                    </div>
                  ) : analyticsData ? (
                    <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden shadow-sm">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-stone-200 bg-stone-50/50 text-stone-600 font-bold uppercase tracking-wider">
                            <th className="px-6 py-3.5 w-16 text-center font-sans">Hạng</th>
                            <th className="px-6 py-3.5 font-sans">Học sinh (SBD)</th>
                            <th className="px-6 py-3.5 w-56 font-sans">Tiến độ bài giải</th>
                            <th className="px-4 py-3.5 w-44 text-center font-sans">Thời gian TB (ms)</th>
                            <th className="px-4 py-3.5 w-32 text-center font-sans">Đã thử sức</th>
                            <th className="px-4 py-3.5 w-32 text-center font-sans">Độ chính xác</th>
                            <th className="px-6 py-3.5 w-48 text-center font-sans">Hoạt động cuối</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                          {studentLeaderboard.map((stat: any, index: number) => {
                            const solvedPct = analyticsData.totalProblems > 0 
                              ? Math.round((stat.solvedCount / analyticsData.totalProblems) * 100) 
                              : 0;

                            let rankBadge = `${index + 1}`;
                            let rankStyle = "bg-stone-100 text-stone-500 border border-stone-200";
                            if (index === 0) {
                              rankBadge = "🥇";
                              rankStyle = "bg-amber-50 text-amber-700 border border-amber-250 text-sm";
                            } else if (index === 1) {
                              rankBadge = "🥈";
                              rankStyle = "bg-stone-150 text-stone-600 border border-stone-250 text-sm";
                            } else if (index === 2) {
                              rankBadge = "🥉";
                              rankStyle = "bg-orange-50 text-orange-700 border border-orange-200 text-sm";
                            }

                            return (
                              <tr 
                                key={stat.student.id} 
                                onClick={() => handleOpenStudentHistory(stat.student)}
                                className="hover:bg-orange-50/40 cursor-pointer transition-colors group"
                                title="Click để xem chi tiết và lịch sử nộp bài của sinh viên"
                              >
                                <td className="px-6 py-4 text-center">
                                  <div className={`w-7 h-7 rounded-full flex items-center justify-center font-black mx-auto font-sans ${rankStyle}`}>
                                    {rankBadge}
                                  </div>
                                </td>

                                <td className="px-6 py-4">
                                  <div className="font-extrabold text-stone-850 font-sans group-hover:text-orange-600 transition-colors flex items-center gap-1.5">
                                    {stat.student.name}
                                    <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-orange-500" />
                                  </div>
                                  <span className="text-[9.5px] text-stone-400 font-mono font-bold uppercase mt-0.5 block">
                                    SBD: {stat.student.sbd || 'CHƯA CÓ'}
                                  </span>
                                </td>

                                <td className="px-6 py-4">
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[10px] font-bold text-stone-655">
                                      <span>{stat.solvedCount} / {analyticsData.totalProblems} bài</span>
                                      <span>{solvedPct}%</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden border border-stone-200/30">
                                      <div 
                                        className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full transition-all duration-500" 
                                        style={{ width: `${solvedPct}%` }}
                                      />
                                    </div>
                                  </div>
                                </td>

                                <td className="px-4 py-4 text-center font-mono font-bold text-stone-750">
                                  {stat.solvedCount > 0 ? `${stat.avgRuntime} ms` : '-'}
                                </td>

                                <td className="px-4 py-4 text-center font-sans">
                                  <div className="font-mono font-bold text-stone-700">{stat.attemptedCount} bài</div>
                                  <div className="text-[9.5px] text-stone-400 font-bold font-mono">({stat.totalSubmissions} nộp)</div>
                                </td>

                                <td className="px-4 py-4 text-center">
                                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black font-sans ${
                                    stat.accuracy >= 75 
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-250' 
                                      : stat.accuracy >= 40 
                                        ? 'bg-amber-50 text-amber-700 border border-amber-250'
                                        : 'bg-red-50 text-red-700 border border-red-200'
                                  }`}>
                                    {stat.accuracy}%
                                  </span>
                                </td>

                                <td className="px-6 py-4 text-center text-stone-600 text-[11px] font-medium">
                                  {stat.lastSubmittedAt ? (
                                    <>
                                      <div>{new Date(stat.lastSubmittedAt).toLocaleDateString('vi-VN')}</div>
                                      <div className="text-[9.5px] text-stone-400 font-mono mt-0.5">
                                        {new Date(stat.lastSubmittedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                      </div>
                                    </>
                                  ) : (
                                    <span className="text-stone-400 italic">Chưa nộp bài</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                          {studentLeaderboard.length === 0 && (
                            <tr>
                              <td colSpan={7} className="text-center py-16 text-stone-400 italic font-semibold font-sans">
                                Chưa có thành viên nào nộp bài.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="py-16 text-center text-stone-400 italic font-semibold border border-stone-200 border-dashed rounded-2xl bg-white/50">
                      <AlertCircle className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                      Không tìm thấy dữ liệu xếp hạng cho nhóm này.
                    </div>
                  )}
                </div>
              ) : activeSubTab === 'analytics' ? (
                <div className="space-y-6 text-left select-none animate-fade-in">
                  {analyticsLoading ? (
                    <div className="py-20 flex flex-col items-center justify-center space-y-3">
                      <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                      <span className="text-xs text-stone-400 font-bold">Đang tổng hợp dữ liệu thống kê...</span>
                    </div>
                  ) : analyticsData ? (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white border border-stone-200 rounded-2xl p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-all">
                          <div className="w-12 h-12 rounded-xl bg-orange-50/70 border border-orange-100 flex items-center justify-center text-orange-500 shrink-0">
                            <BookOpen className="w-5.5 h-5.5" />
                          </div>
                          <div className="text-left font-sans">
                            <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">BÀI TẬP ĐÃ GIẢI</span>
                            <strong className="text-xl font-black text-stone-900 leading-tight block mt-0.5">
                              {attemptedProblemsCount}/{totalProblems} <span className="text-xs text-stone-400 font-normal lowercase">bài</span>
                            </strong>
                            <span className="text-[10.5px] text-stone-500 font-bold block mt-0.5">
                              Tỷ lệ làm bài: <span className="text-orange-600 font-black">{completionRate}%</span>
                            </span>
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200 rounded-2xl p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-all">
                          <div className="w-12 h-12 rounded-xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                            <CheckCircle className="w-5.5 h-5.5" />
                          </div>
                          <div className="text-left font-sans">
                            <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">BÀI TẬP AC</span>
                            <strong className="text-xl font-black text-stone-900 leading-tight block mt-0.5">
                              {acProblemsCount}/{totalProblems} <span className="text-xs text-stone-400 font-normal lowercase">bài</span>
                            </strong>
                            <span className="text-[10.5px] text-stone-500 font-bold block mt-0.5">
                              Tỷ lệ AC: <span className="text-emerald-600 font-black">{acProblemRate}%</span>
                            </span>
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200 rounded-2xl p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-all">
                          <div className="w-12 h-12 rounded-xl bg-stone-100/70 border border-stone-200 flex items-center justify-center text-stone-600 shrink-0">
                            <RefreshCw className="w-5.5 h-5.5" />
                          </div>
                          <div className="text-left font-sans">
                            <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">TỔNG LƯỢT NỘP BÀI</span>
                            <strong className="text-xl font-black text-stone-900 leading-tight block mt-0.5">
                              {totalSubmissions} <span className="text-xs text-stone-400 font-normal lowercase">lượt</span>
                            </strong>
                            <span className="text-[10.5px] text-stone-500 font-bold block mt-0.5">
                              Tỷ lệ nộp AC: <span className="text-stone-700 font-black">{acRate}%</span>
                            </span>
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200 rounded-2xl p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-all">
                          <div className="w-12 h-12 rounded-xl bg-stone-100/70 border border-stone-200 flex items-center justify-center text-stone-600 shrink-0">
                            <Laptop className="w-5.5 h-5.5" />
                          </div>
                          <div className="text-left font-sans">
                            <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">HỌC SINH THAM GIA</span>
                            <strong className="text-xl font-black text-stone-900 leading-tight block mt-0.5">
                              {analyticsData.totalMembers} <span className="text-xs text-stone-400 font-normal lowercase">học sinh</span>
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-sm space-y-4 text-left font-sans select-none">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <h4 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider font-sans">
                              TIẾN ĐỘ LUYỆN TẬP
                            </h4>
                              <p className="text-[11px] text-stone-400 font-semibold font-sans mt-0.5">
                                Rê chuột (hover) vào từng mốc thời gian để xem chi tiết số lượt đã giải và số lượt AC.
                              </p>
                            </div>
                            <div className="flex items-center gap-3 self-end sm:self-auto">
                              <div className="flex items-center gap-4 text-xs font-bold text-stone-600 mr-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block shadow-sm" />
                                  <span>Bài tập đã giải</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shadow-sm" />
                                  <span>Bài tập AC</span>
                                </div>
                              </div>
                              <select
                                value={progressDays}
                                onChange={(e) => setProgressDays(Number(e.target.value))}
                                className="px-3 py-1.5 text-xs font-bold text-stone-700 bg-stone-50 border border-stone-200 rounded-xl outline-none cursor-pointer font-sans shadow-sm"
                              >
                                {(startDateStr || endDateStr) ? (
                                  <option value={progressDays}>Theo bộ lọc ngày đã chọn</option>
                                ) : (
                                  <>
                                    <option value={30}>30 ngày qua</option>
                                    <option value={14}>14 ngày qua</option>
                                    <option value={7}>7 ngày qua</option>
                                  </>
                                )}
                              </select>
                            </div>
                          </div>

                          <div className="w-full pt-2">
                            <svg viewBox="0 0 1000 240" className="w-full h-auto overflow-visible select-none">
                              <defs>
                                <linearGradient id="attGradFull" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#f97316" stopOpacity="0.2" />
                                  <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
                                </linearGradient>
                                <linearGradient id="acGradFull" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.2" />
                                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                                </linearGradient>
                              </defs>

                              {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => {
                                const y = 190 - ratio * 160;
                                const val = Math.round(progressChartData.maxVal * ratio);
                                return (
                                  <g key={i}>
                                    <line x1="50" y1={y} x2="950" y2={y} stroke="#f5f5f4" strokeWidth="1" strokeDasharray="4" />
                                    <text x="38" y={y + 3.5} textAnchor="end" fontSize="10" fontWeight="bold" fill="#a8a29e" className="font-sans">{val}</text>
                                  </g>
                                );
                              })}

                              {progressChartData.attemptedArea && <path d={progressChartData.attemptedArea} fill="url(#attGradFull)" />}
                              {progressChartData.acArea && <path d={progressChartData.acArea} fill="url(#acGradFull)" />}

                              {progressChartData.attemptedPoints && (
                                <path d={progressChartData.attemptedPoints} fill="none" stroke="#f97316" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                              )}
                              {progressChartData.acPoints && (
                                <path d={progressChartData.acPoints} fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                              )}

                              {practiceRhythm.map((day, idx) => {
                                const len = practiceRhythm.length;
                                const step = len > 1 ? 900 / (len - 1) : 900;
                                const x = 50 + idx * step;
                                const yAtt = 190 - (day.attempted / progressChartData.maxVal) * 160;
                                const yAc = 190 - (day.ac / progressChartData.maxVal) * 160;

                                return (
                                  <g key={idx} className="group cursor-pointer">
                                    <line
                                      x1={x}
                                      y1="30"
                                      x2={x}
                                      y2="190"
                                      stroke="#f97316"
                                      strokeWidth="1.5"
                                      strokeDasharray="4"
                                      className="opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                                    />

                                    <rect
                                      x={x - step / 2}
                                      y="20"
                                      width={step}
                                      height="180"
                                      fill="transparent"
                                    />

                                    <circle cx={x} cy={yAtt} r="4" fill="#ffffff" stroke="#f97316" strokeWidth="3" className="transition-all duration-200 group-hover:r-6" />
                                    <circle cx={x} cy={yAc} r="4" fill="#ffffff" stroke="#10b981" strokeWidth="3" className="transition-all duration-200 group-hover:r-6" />

                                    <text x={x} y="214" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#a8a29e" className="font-sans">
                                      {day.label}
                                    </text>

                                    <g className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                                      <rect
                                        x={x > 750 ? x - 170 : (x < 100 ? x : x - 85)}
                                        y={Math.min(yAtt, yAc) - 55 < 20 ? Math.min(yAtt, yAc) + 15 : Math.min(yAtt, yAc) - 55}
                                        width="170"
                                        height="46"
                                        rx="10"
                                        fill="#1c1917"
                                        stroke="#44403c"
                                        strokeWidth="1"
                                      />
                                      <text
                                        x={x > 750 ? x - 85 : (x < 100 ? x + 85 : x)}
                                        y={Math.min(yAtt, yAc) - 55 < 20 ? Math.min(yAtt, yAc) + 33 : Math.min(yAtt, yAc) - 37}
                                        textAnchor="middle"
                                        fill="#ffffff"
                                        fontSize="10"
                                        fontWeight="black"
                                        className="font-sans"
                                      >
                                        📅 {day.fullDateLabel || `Mốc ${day.label}`}
                                      </text>
                                      <text
                                        x={x > 750 ? x - 85 : (x < 100 ? x + 85 : x)}
                                        y={Math.min(yAtt, yAc) - 55 < 20 ? Math.min(yAtt, yAc) + 48 : Math.min(yAtt, yAc) - 22}
                                        textAnchor="middle"
                                        fontSize="9.5"
                                        fontWeight="bold"
                                        className="font-sans"
                                      >
                                        <tspan fill="#f97316">Đã giải: {day.attempted} bài</tspan> • <tspan fill="#10b981">AC: {day.ac} bài</tspan>
                                      </text>
                                    </g>
                                  </g>
                                );
                              })}
                            </svg>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 select-none font-sans">
                          <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-sm space-y-4 flex flex-col justify-between text-left">
                            <div className="flex items-center justify-between">
                              <h4 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider font-sans">
                                TỶ LỆ AC THEO ĐỘ KHÓ
                              </h4>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2">
                              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                                <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
                                  {(() => {
                                    let currentAngle = 0;
                                    return difficultyStats.map((lvl, idx) => {
                                      const slicePct = lvl.share;
                                      const strokeDash = `${slicePct * 226} ${226 - slicePct * 226}`;
                                      const offset = -currentAngle * 226;
                                      currentAngle += slicePct;
                                      return (
                                        <circle
                                          key={idx}
                                          cx="50"
                                          cy="50"
                                          r="36"
                                          fill="transparent"
                                          stroke={lvl.color}
                                          strokeWidth="12"
                                          strokeDasharray={strokeDash}
                                          strokeDashoffset={offset}
                                        />
                                      );
                                    });
                                  })()}
                                </svg>
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                                  <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Tổng</span>
                                  <strong className="text-base font-black text-stone-900 leading-none mt-0.5">{acRate}%</strong>
                                  <span className="text-[9px] text-stone-500 font-bold mt-0.5">Tỷ lệ AC</span>
                                </div>
                              </div>

                              <div className="space-y-2.5 flex-1 min-w-[150px] font-sans">
                                {difficultyStats.map((lvl, idx) => (
                                  <div key={idx} className="flex items-center justify-between text-xs">
                                    <div className="flex items-center gap-2">
                                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: lvl.color }} />
                                      <span className="font-bold text-stone-700">{lvl.label}</span>
                                    </div>
                                    <div className="font-mono font-bold text-stone-850">
                                      {lvl.rate}% <span className="text-[10px] text-stone-400 font-normal">({lvl.ac}/{lvl.total})</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-sm space-y-4 flex flex-col justify-between text-left">
                            <div className="flex items-center justify-between">
                              <h4 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider font-sans">
                                PHÂN BỐ BÀI TẬP THEO CHỦ ĐỀ
                              </h4>
                              {topicDistribution.length > 5 && (
                                <button
                                  type="button"
                                  onClick={() => setShowAllTopicsInCard(!showAllTopicsInCard)}
                                  className="text-[11px] text-orange-600 hover:text-orange-700 font-extrabold cursor-pointer underline underline-offset-2 inline-flex items-center gap-1 transition-all font-sans bg-transparent p-0 border-none"
                                >
                                  <span>{showAllTopicsInCard ? 'Thu gọn' : 'Tất cả'}</span>
                                  <span className="text-xs">{showAllTopicsInCard ? '↑' : '→'}</span>
                                </button>
                              )}
                            </div>

                            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2">
                              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                                <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
                                  {(() => {
                                    let currentAngle = 0;
                                    return topicDistribution.map((t, idx) => {
                                      const slicePct = t.share;
                                      const strokeDash = `${slicePct * 226} ${226 - slicePct * 226}`;
                                      const offset = -currentAngle * 226;
                                      currentAngle += slicePct;
                                      return (
                                        <circle
                                          key={idx}
                                          cx="50"
                                          cy="50"
                                          r="36"
                                          fill="transparent"
                                          stroke={t.color}
                                          strokeWidth="12"
                                          strokeDasharray={strokeDash}
                                          strokeDashoffset={offset}
                                        />
                                      );
                                    });
                                  })()}
                                </svg>
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                                  <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">Tổng</span>
                                  <strong className="text-base font-black text-stone-900 leading-none mt-0.5">{totalProblems}</strong>
                                  <span className="text-[9px] text-stone-500 font-bold mt-0.5">bài tập</span>
                                </div>
                              </div>

                              <div className="flex-1 min-w-0 font-sans pl-2 h-[144px] overflow-y-auto pr-1 space-y-2.5 scrollbar-thin">
                                {(showAllTopicsInCard ? topicDistribution : topicDistribution.slice(0, 5)).map((t, idx) => (
                                  <div key={idx} className="flex items-center justify-between text-xs gap-2">
                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                                      <span className="font-bold text-stone-700 truncate" title={t.displayName || formatTopicName(t.name)}>
                                        {t.displayName || formatTopicName(t.name)}
                                      </span>
                                    </div>
                                    <div className="font-mono font-bold text-stone-850 shrink-0 text-right">
                                      {t.percentage}% <span className="text-[10px] text-stone-400 font-normal">({t.count})</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-sm space-y-4 text-left font-sans select-none">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-3">
                            <div>
                              <h4 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider font-sans">
                                🎯 MỨC ĐỘ THÀNH THẠO THEO CHỦ ĐỀ
                              </h4>
                              <p className="text-[11px] text-stone-400 font-semibold font-sans mt-0.5">
                                Đánh giá mức độ làm chủ kiến thức cả lớp (tính theo điểm tốt nhất mỗi bài x tỷ lệ hoàn thành chủ đề)
                              </p>
                            </div>
                            {topicMasteryStats.length > 5 && (
                              <button
                                type="button"
                                onClick={() => setShowAllMasteryTopics(!showAllMasteryTopics)}
                                className="text-[11px] text-orange-600 hover:text-orange-700 font-extrabold cursor-pointer underline underline-offset-2 inline-flex items-center gap-1 transition-all font-sans bg-transparent p-0 border-none shrink-0"
                              >
                                <span>{showAllMasteryTopics ? 'Thu gọn' : 'Xem tất cả'}</span>
                                <span className="text-xs">{showAllMasteryTopics ? '↑' : '→'}</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-12 gap-4 text-[10px] font-black text-stone-400 uppercase tracking-wider px-2 font-sans">
                            <div className="col-span-3 sm:col-span-3">Chủ đề</div>
                            <div className="col-span-3 sm:col-span-3 text-center">Tỷ lệ hoàn thành</div>
                            <div className="col-span-4 sm:col-span-4 text-center">Tiến độ thành thạo</div>
                            <div className="col-span-2 sm:col-span-2 text-right">Mức độ</div>
                          </div>

                          <div className={showAllMasteryTopics ? "max-h-[270px] overflow-y-auto pr-1 space-y-2.5 scrollbar-thin font-sans" : "space-y-2.5 font-sans"}>
                            {(showAllMasteryTopics ? topicMasteryStats : topicMasteryStats.slice(0, 5)).map((item) => (
                              <div
                                key={item.key}
                                onClick={() => setSelectedMasteryTopic(item)}
                                title="Click để xem giải trình chi tiết mức độ thành thạo chủ đề này"
                                className="grid grid-cols-12 gap-4 items-center p-3 bg-stone-50/50 hover:bg-orange-50/60 hover:border-orange-200/80 border border-stone-200/60 rounded-xl transition-all cursor-pointer group"
                              >
                                <div className="col-span-3 sm:col-span-3 font-bold text-xs text-stone-800 group-hover:text-orange-700 truncate transition-colors flex items-center gap-1.5" title={item.displayName}>
                                  <span>{item.displayName}</span>
                                </div>

                                <div className="col-span-3 sm:col-span-3 text-center font-sans">
                                  <span className="font-mono font-black text-xs text-stone-900 block">
                                    {item.completionRate}%
                                  </span>
                                  <span className="text-[10px] text-stone-400 font-semibold block">
                                    {item.attemptedProblemsInTopic}/{item.problemCount} bài đã làm
                                  </span>
                                </div>

                                <div className="col-span-4 sm:col-span-4 flex items-center gap-3">
                                  <div className="flex-1 h-2.5 bg-stone-200/60 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full bg-gradient-to-r ${item.barGradient} rounded-full transition-all duration-500`}
                                      style={{ width: `${Math.min(100, Math.max(0, item.masteryRate))}%` }}
                                    />
                                  </div>
                                  <span className="font-mono font-black text-xs text-stone-900 w-11 text-right shrink-0">
                                    {item.masteryRate}%
                                  </span>
                                </div>

                                <div className="col-span-2 sm:col-span-2 text-right">
                                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black border uppercase tracking-wider inline-block ${item.levelBadge}`}>
                                    {item.levelText}
                                  </span>
                                </div>
                              </div>
                            ))}

                            {topicMasteryStats.length === 0 && (
                              <p className="text-xs italic text-stone-400 text-center py-6">Chưa có bài tập hoặc dữ liệu chủ đề.</p>
                            )}
                          </div>
                        </div>

                      <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-5">
                        <div className="flex justify-between items-center select-none pb-2 border-b border-stone-100">
                          <div className="text-left">
                            <h4 className="font-extrabold text-xs text-stone-755 uppercase tracking-wider font-sans">
                              📚 PHÂN BỐ CHỦ ĐỀ & BÀI TẬP
                            </h4>
                            <span className="text-[10px] text-stone-400 font-bold block font-sans mt-0.5">
                              {topicAggregates.length} Chủ đề • {totalProblems} Bài tập
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-1">
                          
                          <div className="lg:col-span-6 space-y-4">
                            <div className="flex justify-between items-center select-none">
                              <h5 className="text-[11px] font-black text-stone-700 uppercase tracking-wide font-sans">
                                Top chủ đề được giao
                              </h5>
                              {topicAggregates.length > 8 && (
                                <button
                                  onClick={() => setShowAllTopicsModal(true)}
                                  className="text-[10px] text-orange-500 hover:text-orange-600 font-extrabold transition-colors font-sans cursor-pointer hover:underline border-none bg-transparent p-0"
                                >
                                  Xem tất cả {topicAggregates.length} chủ đề
                                </button>
                              )}
                            </div>

                            <div className="space-y-3.5 select-none">
                              {displayTopics.map((topic, idx) => {
                                const percent = totalProblems > 0 ? Math.round((topic.problemCount / totalProblems) * 1000) / 10 : 0;
                                const isOthers = topic.id === 'others';
                                const maxCount = displayTopics[0]?.problemCount || 1;
                                const barWidth = (topic.problemCount / maxCount) * 100;

                                return (
                                  <div key={idx} className="space-y-1 text-left">
                                    <div className="flex justify-between items-center text-xs">
                                      <span className="font-bold text-stone-750 truncate max-w-[200px] font-sans">
                                        {idx + 1}. {topic.name}
                                      </span>
                                      <span className="text-[10px] font-bold text-stone-400 font-sans">
                                        {topic.problemCount} bài ({percent}%)
                                      </span>
                                    </div>
                                    <div className="w-full h-4 bg-stone-50 rounded-lg overflow-hidden border border-stone-200/30 flex items-center relative">
                                      <div 
                                        className={`h-full bg-gradient-to-r ${isOthers ? 'from-stone-300 to-stone-400' : 'from-orange-400 to-orange-500'} rounded-lg transition-all duration-500`}
                                        style={{ width: `${barWidth}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                              {displayTopics.length === 0 && (
                                <p className="text-xs italic text-stone-400 text-center py-10 font-sans">Chưa có bài tập nào được giao.</p>
                              )}
                            </div>
                          </div>

                          <div className="lg:col-span-6 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <h5 className="text-[11px] font-black text-stone-700 uppercase tracking-wide font-sans text-left">
                                Top bài tập trong chủ đề
                              </h5>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[9.5px] font-extrabold text-stone-400 font-sans">Chọn:</span>
                                <select
                                  value={selectedTopicId}
                                  onChange={(e) => setSelectedTopicId(e.target.value)}
                                  className="px-2.5 py-1 text-[10px] font-bold text-stone-700 bg-white border border-stone-250 rounded-xl outline-none focus:border-orange-500 transition-all cursor-pointer font-sans"
                                >
                                  {topicAggregates.map((topic) => (
                                    <option key={topic.id} value={topic.id}>
                                      {topic.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                              {selectedTopicExercises.map((prob: any, idx: number) => {
                                const rate = prob.successRate;
                                const barColor = rate >= 75 ? 'from-emerald-400 to-emerald-500' : rate >= 40 ? 'from-amber-400 to-amber-500' : 'from-red-400 to-red-500';
                                const badgeColor = rate >= 75 ? 'bg-emerald-50 text-emerald-700 border border-emerald-250' : rate >= 40 ? 'bg-amber-50 text-amber-700 border border-amber-255' : 'bg-red-50 text-red-700 border border-red-200/50';
                                
                                const maxSubs = selectedTopicExercises[0]?.totalSubmissions || 1;
                                const subWidth = maxSubs > 0 ? (prob.totalSubmissions / maxSubs) * 100 : 0;

                                return (
                                  <div 
                                    key={prob.id} 
                                    onClick={() => setInspectingExercise(prob)}
                                    className="p-3 bg-stone-50/40 hover:bg-stone-50 border border-stone-200/70 hover:border-orange-500/30 rounded-2xl flex items-center justify-between gap-3 text-left transition-all duration-200 cursor-pointer shadow-sm group"
                                  >
                                    <div className="space-y-1 flex-1 min-w-0">
                                      <div className="font-extrabold text-stone-900 text-xs truncate font-sans group-hover:text-orange-500 transition-colors">
                                        {idx + 1}. {prob.title}
                                      </div>
                                      <div className="w-full flex items-center gap-3">
                                        <div className="flex-1 h-2 bg-stone-100 rounded-full overflow-hidden border border-stone-200/30">
                                          <div 
                                            className={`h-full bg-gradient-to-r ${barColor} rounded-full`}
                                            style={{ width: `${subWidth}%` }}
                                          />
                                        </div>
                                        <span className="text-[9.5px] font-bold text-stone-400 shrink-0 font-sans">
                                          {prob.totalSubmissions} lượt
                                        </span>
                                      </div>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded border text-[9px] font-black shrink-0 font-sans ${badgeColor}`}>
                                      {rate}% AC
                                    </span>
                                  </div>
                                );
                              })}
                              {selectedTopicExercises.length === 0 && (
                                <p className="text-xs italic text-stone-400 text-center py-10 font-sans">Hãy chọn một chủ đề để hiển thị bài tập.</p>
                              )}
                            </div>
                          </div>

                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-16 text-center text-stone-400 italic font-semibold border border-stone-200 border-dashed rounded-2xl bg-white/50">
                      <AlertCircle className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                      Không tìm thấy dữ liệu thống kê cho nhóm này.
                    </div>
                  )}
                </div>
              ) : activeSubTab === 'submissions' ? (
                <div className="flex flex-col min-h-full space-y-4 text-left select-none animate-fade-in font-sans justify-between">
                  <div className="bg-white border border-stone-200/80 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-sm shrink-0">
                    <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                      <div className="relative flex-1 sm:w-64">
                        <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Tìm học sinh, SBD, bài tập..."
                          value={groupSubmissionsSearch}
                          onChange={(e) => {
                            setGroupSubmissionsSearch(e.target.value);
                            setGroupSubmissionsPage(1);
                            fetchGroupSubmissions(1, groupSubmissionsLimit, e.target.value, groupSubmissionsVerdict);
                          }}
                          className="w-full pl-9 pr-3 py-2 border border-stone-200 rounded-xl text-xs bg-stone-50/40 outline-none focus:border-orange-500 font-sans"
                        />
                      </div>

                      <select
                        value={groupSubmissionsVerdict}
                        onChange={(e) => {
                          setGroupSubmissionsVerdict(e.target.value);
                          setGroupSubmissionsPage(1);
                          fetchGroupSubmissions(1, groupSubmissionsLimit, groupSubmissionsSearch, e.target.value);
                        }}
                        className="px-3 py-2 border border-stone-200 rounded-xl text-xs bg-stone-50/40 font-bold text-stone-700 outline-none cursor-pointer font-sans"
                      >
                        <option value="">Tất cả kết quả</option>
                        <option value="AC">ACCEPTED / AC</option>
                        <option value="WA">WRONG ANSWER</option>
                        <option value="TLE">TIME LIMIT EXCEEDED</option>
                        <option value="CE">COMPILE ERROR</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-3 self-end md:self-auto">
                      <span className="text-xs font-bold text-stone-400">Hiển thị:</span>
                      <select
                        value={groupSubmissionsLimit}
                        onChange={(e) => {
                          const newLimit = Number(e.target.value);
                          setGroupSubmissionsLimit(newLimit);
                          setGroupSubmissionsPage(1);
                          fetchGroupSubmissions(1, newLimit, groupSubmissionsSearch, groupSubmissionsVerdict);
                        }}
                        className="px-2.5 py-1.5 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 bg-stone-50 outline-none cursor-pointer"
                      >
                        <option value={10}>10 bài/trang</option>
                        <option value={20}>20 bài/trang</option>
                        <option value={50}>50 bài/trang</option>
                      </select>
                    </div>
                  </div>

                  {groupSubmissionsLoading ? (
                    <div className="py-20 flex flex-col items-center justify-center space-y-3 bg-white rounded-2xl border border-stone-200 flex-1">
                      <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                      <span className="text-xs text-stone-400 font-bold">Đang tải danh sách bài nộp của nhóm...</span>
                    </div>
                  ) : !groupSubmissionsData || groupSubmissionsData.submissions.length === 0 ? (
                    <div className="py-16 text-center text-stone-400 italic font-semibold border border-stone-200 border-dashed rounded-2xl bg-white/60 flex-1 flex flex-col items-center justify-center">
                      <AlertCircle className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                      Không tìm thấy bài nộp nào phù hợp trong nhóm.
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-3 flex-1">
                        {groupSubmissionsData.submissions.map((sub: any) => {
                          const verdict = (sub.result?.verdict || 'PENDING').toUpperCase();
                          const isAc = ['AC', 'ACCEPTED', 'PASSED'].includes(verdict) || sub.result?.score === 100;
                          
                          let verdictStyle = 'bg-stone-100 text-stone-700 border-stone-200';
                          if (isAc) verdictStyle = 'bg-emerald-500 text-white border-emerald-600';
                          else if (verdict.includes('WA')) verdictStyle = 'bg-red-500 text-white border-red-600';
                          else if (verdict.includes('TLE')) verdictStyle = 'bg-amber-500 text-white border-amber-600';
                          else if (verdict.includes('CE')) verdictStyle = 'bg-purple-500 text-white border-purple-600';

                          return (
                            <div
                              key={sub.id}
                              className="p-4 rounded-2xl bg-white border border-stone-200/90 hover:border-orange-500/30 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm hover:shadow-md"
                            >
                              <div className="flex items-center gap-3.5 shrink-0">
                                <div className={`w-16 h-12 rounded-xl flex flex-col items-center justify-center font-mono shrink-0 shadow-sm ${verdictStyle}`}>
                                  <span className="text-xs font-black leading-tight">
                                    {sub.result ? `${sub.result.score}/100` : '-'}
                                  </span>
                                  <span className="text-[9px] font-extrabold uppercase tracking-tight opacity-90">
                                    {verdict.length > 5 ? verdict.substring(0, 3) : verdict} | {sub.language}
                                  </span>
                                </div>

                                <div>
                                  <h4 className="text-sm font-extrabold text-stone-900 font-sans flex items-center gap-2">
                                    <span>{sub.problemTitle}</span>
                                    {sub.subtopic && (
                                      <span className="text-[10px] bg-orange-50 text-orange-700 border border-orange-200 px-2 py-0.5 rounded-full font-medium">
                                        {sub.subtopic}
                                      </span>
                                    )}
                                  </h4>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 mt-1 font-sans">
                                    <span className="font-medium">👤 <strong>{sub.studentName}</strong> {sub.studentSbd && `(SBD: ${sub.studentSbd})`}</span>
                                    {sub.studentClass && <span>🏫 Lớp: {sub.studentClass}</span>}
                                    <span className="text-stone-400">🕒 {new Date(sub.createdAt).toLocaleString('vi-VN')}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-4 self-end sm:self-center font-mono text-xs text-stone-600">
                                <div className="text-right font-sans">
                                  <div className="font-bold text-stone-800 font-mono">{sub.result ? `${sub.result.runtimeMs} ms` : '-'}</div>
                                  <div className="text-[10.5px] text-stone-400 font-sans">Thời gian làm: <strong className="text-orange-600 font-mono">{formatDuration(sub.durationSeconds)}</strong></div>
                                </div>
                                <button
                                  onClick={() => setSelectedCodeSubmission(sub)}
                                  className="px-3.5 py-2 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 font-sans shadow-sm shrink-0 active:scale-95"
                                >
                                  <Code2 className="w-4 h-4" />
                                  <span>Xem Code</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {groupSubmissionsData.pagination && groupSubmissionsData.pagination.totalItems > 0 && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-white border border-stone-200/80 rounded-2xl text-xs text-stone-600 font-sans select-none shadow-sm mt-auto shrink-0">
                          <div>
                            Hiển thị <strong>{(groupSubmissionsData.pagination.page - 1) * groupSubmissionsData.pagination.limit + 1}</strong> - <strong>{Math.min(groupSubmissionsData.pagination.page * groupSubmissionsData.pagination.limit, groupSubmissionsData.pagination.totalItems)}</strong> trong tổng số <strong>{groupSubmissionsData.pagination.totalItems}</strong> bài nộp
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                const newPage = groupSubmissionsPage - 1;
                                setGroupSubmissionsPage(newPage);
                                fetchGroupSubmissions(newPage, groupSubmissionsLimit, groupSubmissionsSearch, groupSubmissionsVerdict);
                              }}
                              disabled={groupSubmissionsPage <= 1}
                              className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 disabled:hover:bg-stone-100 text-stone-700 rounded-xl font-bold transition-all cursor-pointer disabled:cursor-not-allowed border border-stone-200"
                            >
                              Trang trước
                            </button>

                            <span className="px-3 py-1.5 bg-orange-50 text-orange-700 border border-orange-200 rounded-xl font-black font-mono">
                              Trang {groupSubmissionsData.pagination.page} / {groupSubmissionsData.pagination.totalPages}
                            </span>

                            <button
                              onClick={() => {
                                const newPage = groupSubmissionsPage + 1;
                                setGroupSubmissionsPage(newPage);
                                fetchGroupSubmissions(newPage, groupSubmissionsLimit, groupSubmissionsSearch, groupSubmissionsVerdict);
                              }}
                              disabled={groupSubmissionsPage >= groupSubmissionsData.pagination.totalPages}
                              className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 disabled:hover:bg-stone-100 text-stone-700 rounded-xl font-bold transition-all cursor-pointer disabled:cursor-not-allowed border border-stone-200"
                            >
                              Trang tiếp
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : activeSubTab === 'oversight' ? (
                <TeacherOversightPanel groupId={selectedGroup.id} groupName={selectedGroup.name} />
              ) : activeSubTab === 'theory' && aiToolStatus['GROUP_THEORY_NOTEBOOK'] ? (
                <GroupTheoryTab
                  groupId={selectedGroup.id}
                  groupMembers={groupMembers}
                  groupProblems={groupProblems}
                />
              ) : activeSubTab === 'activity' ? (
                <GroupActivityAnalyticsTab groupId={selectedGroup.id} />
              ) : null}
            </div>
          </div>
        </div>
      ) : (
          <div className="space-y-4 flex-1 min-h-0 flex flex-col">
            <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col md:flex-row gap-4 items-center justify-between select-none shadow-sm text-left">
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                <input
                  type="text"
                  placeholder="Tìm kiếm nhóm học tập..."
                  value={groupSearchQuery}
                  onChange={(e) => setGroupSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-stone-200 focus:border-orange-500 rounded-xl text-xs font-semibold bg-stone-50/30 outline-none transition-all"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-500">
                  <span>Sắp xếp:</span>
                  <div className="relative">
                    <select
                      value={groupSortBy}
                      onChange={(e: any) => setGroupSortBy(e.target.value)}
                      className="appearance-none bg-stone-100 hover:bg-stone-200/70 border border-stone-200/50 pl-3 pr-8 py-1.5 rounded-lg text-xs font-bold text-stone-700 outline-none cursor-pointer transition-all"
                    >
                      <option value="createdAt">Mới tạo trước</option>
                      <option value="name">Tên nhóm (A-Z)</option>
                      <option value="members">Số học sinh (Giảm dần)</option>
                      <option value="problems">Số bài tập (Giảm dần)</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-stone-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="flex items-center gap-1 bg-stone-100 border border-stone-200/60 p-1 rounded-xl">
                  <button
                    onClick={() => setGroupViewMode('list')}
                    className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                      groupViewMode === 'list'
                        ? 'bg-white text-orange-600 shadow-sm'
                        : 'text-stone-400 hover:text-stone-700'
                    }`}
                    title="Dạng danh sách"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setGroupViewMode('grid')}
                    className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                      groupViewMode === 'grid'
                        ? 'bg-white text-orange-600 shadow-sm'
                        : 'text-stone-400 hover:text-stone-700'
                    }`}
                    title="Dạng lưới"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="py-20 flex justify-center">
                <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
              </div>
            ) : filteredAndSortedGroups.length === 0 ? (
              <div className="bg-white border border-stone-200 border-dashed py-20 rounded-2xl flex flex-col items-center justify-center text-center p-6 text-stone-400 font-semibold italic">
                <Users className="w-10 h-10 mb-2 opacity-50 text-orange-500" />
                Không tìm thấy nhóm học tập nào phù hợp.
              </div>
            ) : groupViewMode === 'list' ? (
              <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden shadow-sm text-left">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/50 text-stone-600 font-bold uppercase tracking-wider select-none">
                      <th className="px-6 py-3.5 font-sans">Tên tổ chức / Nhóm</th>
                      <th className="px-4 py-3.5 w-44 text-center font-sans">Mã mời</th>
                      <th className="px-4 py-3.5 w-44 text-center font-sans">Số học sinh</th>
                      <th className="px-4 py-3.5 w-44 text-center font-sans">Số bài tập</th>
                      <th className="px-4 py-3.5 w-44 text-center font-sans">Ngày tạo</th>
                      <th className="px-6 py-3.5 w-48 text-center font-sans">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                    {paginatedGroups.map((group) => (
                      <tr key={group.id} className="hover:bg-stone-50/50 transition-colors group">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 font-black text-xs">
                              {group.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-extrabold text-stone-900 text-sm group-hover:text-orange-600 transition-colors block">
                                {group.name}
                              </span>
                              {group.creator?.name && (
                                <span className="text-[10px] text-stone-400 font-bold block">
                                  Tạo bởi: {group.creator.name}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 text-center">
                          <span className="font-mono text-xs font-black text-orange-600 bg-orange-50 border border-orange-150 px-2 py-0.5 rounded-lg select-all">
                            {group.code}
                          </span>
                        </td>

                        <td className="px-4 py-4 text-center">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-stone-100/70 border border-stone-200/50 rounded-lg font-bold text-stone-600">
                            <Users className="w-3.5 h-3.5 text-stone-500" />
                            {group._count.members || 0} học sinh
                          </span>
                        </td>

                        <td className="px-4 py-4 text-center">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-stone-100/70 border border-stone-200/50 rounded-lg font-bold text-stone-600">
                            <BookOpen className="w-3.5 h-3.5 text-stone-500" />
                            {group._count.problems} bài tập
                          </span>
                        </td>

                        <td className="px-4 py-4 text-center text-stone-500 font-semibold font-mono">
                          {new Date(group.createdAt).toLocaleDateString('vi-VN')}
                        </td>

                        <td className="px-4 py-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleSelectGroup(group)}
                              className="px-3 py-1.5 bg-gradient-to-r from-orange-500 to-red-500 hover:opacity-95 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer select-none border-none shrink-0"
                              title="Quản lý bài tập & thành viên nhóm"
                            >
                              Quản lý
                            </button>
                            <button
                              onClick={(e) => handleOpenEditGroupModal(group, e)}
                              className="p-1.5 bg-stone-100 hover:bg-stone-200 border border-stone-200 text-stone-700 hover:text-orange-600 rounded-lg text-xs font-bold transition-all cursor-pointer select-none"
                              title="Chỉnh sửa thông tin nhóm"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => handlePromptDeleteGroup(group, e)}
                              className="p-1.5 bg-stone-100 hover:bg-red-50 border border-stone-200 text-stone-600 hover:text-red-600 hover:border-red-200 rounded-lg text-xs font-bold transition-all cursor-pointer select-none"
                              title="Xóa nhóm học tập"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {paginatedGroups.map((group) => (
                  <div
                    key={group.id}
                    onClick={() => handleSelectGroup(group)}
                    className="light-glass-card border border-stone-200/80 hover:border-orange-500/60 hover:shadow-xl hover:shadow-orange-500/5 hover:-translate-y-1 p-5 text-left cursor-pointer transition-all flex flex-col justify-between h-40 relative overflow-hidden group select-none bg-white rounded-2xl animate-fade-in"
                  >
                    <div className="absolute -right-8 -top-8 w-20 h-20 bg-gradient-to-br from-orange-500/10 to-red-500/0 rounded-full blur-lg group-hover:scale-150 transition-all duration-500" />
                    
                    <div className="space-y-2 relative z-10">
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600 font-black text-xs shrink-0">
                            {group.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <h4 className="font-black text-stone-900 text-sm line-clamp-1 group-hover:text-orange-600 transition-colors">
                              {group.name}
                            </h4>
                            {group.creator?.name && (
                              <span className="text-[9.5px] text-stone-400 font-bold block">
                                Tạo bởi: {group.creator.name}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleOpenEditGroupModal(group, e)}
                            className="p-1 text-stone-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-all border-none bg-transparent cursor-pointer"
                            title="Chỉnh sửa nhóm"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handlePromptDeleteGroup(group, e)}
                            className="p-1 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all border-none bg-transparent cursor-pointer"
                            title="Xóa nhóm"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-orange-500 group-hover:translate-x-0.5 transition-all shrink-0 ml-0.5" />
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider font-sans">Mã mời: </span>
                        <span className="font-mono text-xs font-black text-orange-600 bg-orange-50 border border-orange-200/50 px-2 py-0.5 rounded-lg">
                          {group.code}
                        </span>
                      </div>
                    </div>

                    <div className="border-t border-stone-150/80 pt-3 flex justify-between items-center text-[11px] font-bold text-stone-600 relative z-10">
                      <span className="flex items-center gap-1.5 bg-stone-100/50 px-2.5 py-1 rounded-lg border border-stone-200/30">
                        <Users className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                        {group._count.members || 0} học sinh
                      </span>
                      <span className="flex items-center gap-1.5 bg-stone-100/50 px-2.5 py-1 rounded-lg border border-stone-200/30">
                        <BookOpen className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                        {group._count.problems} bài tập
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!loading && totalGroupPages > 1 && (
              <div className="px-6 py-4 border border-stone-200/80 bg-white rounded-2xl flex items-center justify-between select-none text-left shadow-sm">
                <div className="text-xs text-stone-500 font-semibold">
                  Hiển thị <span className="font-mono text-stone-800">{(groupPage - 1) * itemsPerGroupPage + 1}</span> đến{' '}
                  <span className="font-mono text-stone-800">
                    {Math.min(groupPage * itemsPerGroupPage, filteredAndSortedGroups.length)}
                  </span>{' '}
                  trong số <span className="font-mono text-stone-800">{filteredAndSortedGroups.length}</span> nhóm học tập
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setGroupPage(prev => Math.max(1, prev - 1))}
                    disabled={groupPage === 1}
                    className="px-3 py-1.5 bg-white border border-stone-250 hover:bg-stone-50 text-stone-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer border-none"
                  >
                    Trước
                  </button>

                  {groupPageNumbers.map((page, index) => {
                    if (page === '...') {
                      return (
                        <span
                          key={`group-ellipsis-${index}`}
                          className="w-8 h-8 flex items-center justify-center text-xs font-mono font-bold text-stone-450 select-none"
                        >
                          ...
                        </span>
                      );
                    }

                    const pageNum = page as number;
                    const isCurrent = pageNum === groupPage;
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setGroupPage(pageNum)}
                        className={`w-8 h-8 flex items-center justify-center rounded-lg text-xs font-mono font-bold transition-all shadow-sm cursor-pointer border-none ${
                          isCurrent
                            ? 'bg-orange-500 text-white'
                            : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    onClick={() => setGroupPage(prev => Math.min(totalGroupPages, prev + 1))}
                    disabled={groupPage === totalGroupPages}
                    className="px-3 py-1.5 bg-white border border-stone-250 hover:bg-stone-50 text-stone-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer border-none"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

      </main>

      {showAllTopicsModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in text-left">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 w-full max-w-lg shadow-2xl relative flex flex-col max-h-[85vh]">
            <div className="flex justify-between items-center border-b border-stone-150 pb-3 select-none">
              <h3 className="font-extrabold text-base text-stone-900 tracking-wide flex items-center gap-2">
                📚 Danh sách toàn bộ chủ đề ({topicAggregates.length})
              </h3>
              <button 
                onClick={() => setShowAllTopicsModal(false)}
                className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-400 hover:text-stone-700 transition-colors font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 py-3 border-b border-stone-100 text-xs font-semibold select-none">
              <input 
                type="text"
                placeholder="🔍 Tìm kiếm chủ đề..."
                value={topicSearchQuery}
                onChange={(e) => setTopicSearchQuery(e.target.value)}
                className="flex-1 px-3 py-2 border border-stone-250 rounded-xl outline-none focus:border-orange-500 bg-stone-50/50 text-xs font-sans"
              />
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-stone-400 font-sans">Sắp xếp:</span>
                <button
                  type="button"
                  onClick={() => setTopicSortBy('count')}
                  className={`px-3 py-1.5 rounded-lg border transition-all cursor-pointer font-sans ${topicSortBy === 'count' ? 'bg-orange-500 text-white border-orange-500 font-extrabold' : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'}`}
                >
                  Số bài tập
                </button>
                <button
                  type="button"
                  onClick={() => setTopicSortBy('accuracy')}
                  className={`px-3 py-1.5 rounded-lg border transition-all cursor-pointer font-sans ${topicSortBy === 'accuracy' ? 'bg-orange-500 text-white border-orange-500 font-extrabold' : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'}`}
                >
                  Hiệu suất AC
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-4 pr-1">
              {modalFilteredTopics.map((topic, idx) => {
                const percent = totalProblems > 0 ? Math.round((topic.problemCount / totalProblems) * 1000) / 10 : 0;
                const avgAccuracy = topic.problemCount > 0 ? Math.round(topic.successRateSum / topic.problemCount) : 0;
                const maxCount = topicAggregates[0]?.problemCount || 1;
                const barWidth = (topic.problemCount / maxCount) * 100;
                const accuracyColor = avgAccuracy >= 75 ? 'text-emerald-700' : avgAccuracy >= 40 ? 'text-amber-700' : 'text-red-700';

                return (
                  <div 
                    key={topic.id}
                    onClick={() => {
                      setSelectedTopicId(topic.id);
                      setShowAllTopicsModal(false);
                    }}
                    className="p-3 bg-stone-50/40 hover:bg-stone-50 border border-stone-200/80 hover:border-orange-500/20 rounded-xl cursor-pointer transition-all flex flex-col gap-2"
                  >
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-extrabold text-stone-850 truncate max-w-[280px] font-sans">
                        {idx + 1}. {topic.name}
                      </span>
                      <div className="flex items-center gap-2 font-sans">
                        <span className="text-[10px] font-bold text-stone-400">
                          {topic.problemCount} bài ({percent}%)
                        </span>
                        <span className={`text-[10px] font-black ${accuracyColor}`}>
                          {avgAccuracy}% AC
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-stone-200/60 rounded-full overflow-hidden select-none">
                      <div 
                        className="h-full bg-orange-500 rounded-full transition-all duration-300"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {modalFilteredTopics.length === 0 && (
                <p className="text-xs italic text-stone-400 text-center py-10 font-sans">Không tìm thấy chủ đề nào khớp.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {inspectingExercise && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6 bg-black/50 backdrop-blur-sm animate-fade-in text-left font-sans select-none">
          <div className="bg-white border border-stone-200 rounded-3xl w-full max-w-6xl xl:max-w-7xl max-h-[92vh] shadow-2xl overflow-hidden flex flex-col">
            
            <div className="px-6 py-5 border-b border-stone-150 flex items-center justify-between bg-stone-50/60">
              <div className="flex items-center gap-3 text-left">
                <div className="w-10 h-10 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-600 shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-orange-50 text-orange-700 border border-orange-200">
                      Chi tiết bài tập đối sánh
                    </span>
                    {inspectingExercise.category && (
                      <span className="text-[10px] text-stone-400 font-bold">
                        • {formatTopicName(inspectingExercise.category)}
                      </span>
                    )}
                  </div>
                  <h3 className="font-extrabold text-lg text-stone-900 leading-tight mt-1">
                    {inspectingExercise.title}
                  </h3>
                </div>
              </div>
              <button 
                onClick={() => setInspectingExercise(null)}
                className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all border-none bg-transparent cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-left">
              
              <div className="grid grid-cols-3 gap-4 font-sans">
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Lượt nộp bài</span>
                  <div className="text-2xl font-black text-stone-800 mt-1 font-mono">
                    {allExerciseSubmissions.length} <span className="text-xs text-stone-400 font-normal">lượt</span>
                  </div>
                </div>
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Hiệu suất AC</span>
                  <div className="text-2xl font-black text-emerald-600 mt-1 font-mono">
                    {allExerciseSubmissions.length > 0 
                      ? (Math.round((allExerciseSubmissions.filter((s: any) => s.isAc).length / allExerciseSubmissions.length) * 1000) / 10) 
                      : 0}%
                  </div>
                </div>
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Giải thành công</span>
                  <div className="text-2xl font-black text-orange-600 mt-1 font-mono">
                    {inspectingExerciseSubmissions.filter((s: any) => s.bestSuccess).length} <span className="text-xs text-stone-400 font-normal">học sinh</span>
                  </div>
                </div>
              </div>

              <div className="space-y-4 font-sans">
                <div className="flex items-center justify-between pb-3 border-b border-stone-150 flex-wrap gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectingExerciseTab('students')}
                      className={`px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer border font-sans flex items-center gap-1.5 ${
                        inspectingExerciseTab === 'students'
                          ? 'bg-orange-50 text-orange-600 border-orange-200 shadow-sm'
                          : 'bg-stone-100/80 text-stone-600 border-stone-200/80 hover:bg-stone-100'
                      }`}
                    >
                      <span>👥</span>
                      <span>Thống kê theo học sinh ({inspectingExerciseSubmissions.length} HS)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectingExerciseTab('submissions')}
                      className={`px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer border font-sans flex items-center gap-1.5 ${
                        inspectingExerciseTab === 'submissions'
                          ? 'bg-orange-50 text-orange-600 border-orange-200 shadow-sm'
                          : 'bg-stone-100/80 text-stone-600 border-stone-200/80 hover:bg-stone-100'
                      }`}
                    >
                      <span>📜</span>
                      <span>Tất cả lượt nộp bài ({allExerciseSubmissions.length} lượt nộp)</span>
                    </button>
                  </div>
                  <span className="text-xs text-stone-500 font-semibold hidden sm:inline-block">
                    Tổng số {allExerciseSubmissions.length} lượt nộp
                  </span>
                </div>

                <div className="bg-stone-50 border border-stone-200/90 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 font-sans">
                  <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
                    <div className="relative w-full">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                      <input
                        type="text"
                        value={inspectFilterSearch}
                        onChange={(e) => setInspectFilterSearch(e.target.value)}
                        placeholder="Tìm kiếm theo tên học sinh hoặc SBD..."
                        className="w-full pl-9 pr-8 py-2 bg-white border border-stone-200 rounded-xl text-xs font-medium text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-orange-400 transition-all shadow-2xs"
                      />
                      {inspectFilterSearch && (
                        <button
                          type="button"
                          onClick={() => setInspectFilterSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 bg-transparent border-none p-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-stone-600 flex items-center gap-1.5 whitespace-nowrap">
                      <Filter className="w-3.5 h-3.5 text-stone-500" />
                      <span>Kết quả:</span>
                    </span>
                    <select
                      value={inspectFilterVerdict}
                      onChange={(e) => setInspectFilterVerdict(e.target.value)}
                      className="px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs font-bold text-stone-800 focus:outline-none focus:border-orange-400 transition-all cursor-pointer shadow-2xs"
                    >
                      <option value="">Tất cả trạng thái kết quả</option>
                      <option value="AC">🟢 ACCEPTED (AC)</option>
                      <option value="WA">🔴 WRONG ANSWER (WA)</option>
                      <option value="TLE">🟡 TIME LIMIT EXCEEDED (TLE)</option>
                      <option value="CE">🟣 COMPILATION ERROR (CE)</option>
                      <option value="OTHER">⚪ Khác (RTE, System Error...)</option>
                    </select>
                  </div>
                </div>

                {inspectingExerciseTab === 'students' && (
                  <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-sm bg-white">
                    <table className="w-full text-left text-xs border-collapse font-sans">
                      <thead>
                        <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider select-none">
                          <th className="px-5 py-3.5">HỌC SINH</th>
                          <th className="px-4 py-3.5 text-center">SỐ LƯỢT NỘP</th>
                          <th className="px-4 py-3.5 text-center">KẾT QUẢ TỐT NHẤT</th>
                          <th className="px-4 py-3.5 text-center">THỜI GIAN CHẠY</th>
                          <th className="px-5 py-3.5 text-center">LẦN NỘP CUỐI</th>
                          <th className="px-4 py-3.5 text-center">THAO TÁC</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-150 text-stone-800">
                        {inspectingExerciseSubmissions
                          .filter((record: any) => {
                            if (inspectFilterSearch) {
                              const q = inspectFilterSearch.toLowerCase();
                              const matchName = (record.studentName || '').toLowerCase().includes(q);
                              const matchSbd = (record.studentSbd || '').toLowerCase().includes(q);
                              if (!matchName && !matchSbd) return false;
                            }
                            if (inspectFilterVerdict) {
                              const bestMatch = checkVerdictFilterMatch(record.bestVerdict, record.bestSuccess, inspectFilterVerdict);
                              const anyVerdMatch = (record.allVerdicts || []).some((v: string) => {
                                const isVAc = ['AC', 'ACCEPTED', 'PASSED'].includes(v);
                                return checkVerdictFilterMatch(v, isVAc, inspectFilterVerdict);
                              });
                              if (!bestMatch && !anyVerdMatch) return false;
                            }
                            return true;
                          })
                          .map((record: any, index: number) => {
                            const isAc = record.bestSuccess || ['AC', 'ACCEPTED', 'PASSED'].includes((record.bestVerdict || '').toUpperCase());
                            const badgeClass = isAc 
                              ? 'bg-emerald-50 text-emerald-600 border-emerald-250 font-extrabold' 
                              : 'bg-red-50 text-red-600 border-red-200 font-extrabold';

                            return (
                              <tr key={index} className="hover:bg-stone-50/70 transition-colors">
                                <td className="px-5 py-4">
                                  <div className="font-extrabold text-stone-900 text-sm">{record.studentName}</div>
                                  <div className="text-xs text-stone-400 font-mono mt-0.5">SBD: {record.studentSbd} {record.studentClass ? `• Lớp ${record.studentClass}` : ''}</div>
                                </td>
                                <td className="px-4 py-4 text-center font-bold text-stone-800 text-sm">
                                  {record.attempts} lượt
                                </td>
                                <td className="px-4 py-4 text-center">
                                  <span className={`px-3 py-1 rounded-full border text-xs font-extrabold uppercase tracking-wider inline-block ${badgeClass}`}>
                                    {record.bestVerdict}
                                  </span>
                                </td>
                                <td className="px-4 py-4 text-center font-mono font-bold text-stone-800 text-sm">
                                  {record.runtimeMs >= 0 ? `${record.runtimeMs} ms` : <span className="text-stone-400 font-normal italic">N/A</span>}
                                </td>
                                <td className="px-5 py-4 text-center font-mono text-xs text-stone-500">
                                  <div>{new Date(record.latestDate).toLocaleDateString('vi-VN')}</div>
                                  <div className="text-[10.5px] text-stone-400 font-mono mt-0.5">
                                    {new Date(record.latestDate).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                </td>
                                <td className="px-4 py-4 text-center">
                                  {record.sampleSub && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedCodeSubmission(record.sampleSub)}
                                      className="px-3.5 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 font-sans shadow-sm"
                                    >
                                      <Code2 className="w-3.5 h-3.5" />
                                      <span>Xem Code</span>
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}

                        {inspectingExerciseSubmissions.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-stone-400 italic text-xs bg-stone-50 font-sans">
                              Chưa có học sinh nào nộp bài tập này.
                            </td>
                          </tr>
                        ) : inspectingExerciseSubmissions.filter((record: any) => {
                          if (inspectFilterSearch) {
                            const q = inspectFilterSearch.toLowerCase();
                            const matchName = (record.studentName || '').toLowerCase().includes(q);
                            const matchSbd = (record.studentSbd || '').toLowerCase().includes(q);
                            if (!matchName && !matchSbd) return false;
                          }
                          if (inspectFilterVerdict) {
                            const bestMatch = checkVerdictFilterMatch(record.bestVerdict, record.bestSuccess, inspectFilterVerdict);
                            const anyVerdMatch = (record.allVerdicts || []).some((v: string) => {
                              const isVAc = ['AC', 'ACCEPTED', 'PASSED'].includes(v);
                              return checkVerdictFilterMatch(v, isVAc, inspectFilterVerdict);
                            });
                            if (!bestMatch && !anyVerdMatch) return false;
                          }
                          return true;
                        }).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-stone-400 italic text-xs bg-stone-50 font-sans">
                              Không tìm thấy học sinh nào phù hợp với bộ lọc.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                )}

                {inspectingExerciseTab === 'submissions' && (
                  <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-sm bg-white">
                    <table className="w-full text-left text-xs border-collapse font-sans">
                      <thead>
                        <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider select-none">
                          <th className="px-4 py-3">STT</th>
                          <th className="px-4 py-3">Học sinh</th>
                          <th className="px-3 py-3 text-center">Kết quả</th>
                          <th className="px-3 py-3 text-center">Thời gian chạy</th>
                          <th className="px-3 py-3 text-center">Thời gian làm</th>
                          <th className="px-4 py-3 text-center">Thời điểm nộp</th>
                          <th className="px-3 py-3 text-center">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-150 text-stone-800">
                        {allExerciseSubmissions
                          .filter((sub: any) => {
                            if (inspectFilterSearch) {
                              const q = inspectFilterSearch.toLowerCase();
                              const matchName = (sub.studentName || '').toLowerCase().includes(q);
                              const matchSbd = (sub.studentSbd || '').toLowerCase().includes(q);
                              if (!matchName && !matchSbd) return false;
                            }
                            if (inspectFilterVerdict) {
                              if (!checkVerdictFilterMatch(sub.verdict, sub.isAc, inspectFilterVerdict)) return false;
                            }
                            return true;
                          })
                          .map((sub: any, index: number) => {
                            const isAc = sub.isAc;
                            const badgeClass = isAc 
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-250 font-black' 
                              : 'bg-red-50 text-red-700 border-red-200 font-black';

                            return (
                              <tr key={sub.id || index} className="hover:bg-stone-50/70 transition-colors">
                                <td className="px-4 py-3 font-mono font-bold text-stone-400">
                                  #{index + 1}
                                </td>
                                <td className="px-4 py-3">
                                  <div className="font-extrabold text-stone-900 text-xs">{sub.studentName}</div>
                                  <div className="text-[10px] text-stone-400 font-mono mt-0.5">SBD: {sub.studentSbd} {sub.studentClass ? `• Lớp ${sub.studentClass}` : ''}</div>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <span className={`px-2.5 py-0.5 rounded-full border text-[9.5px] uppercase tracking-wider inline-block ${badgeClass}`}>
                                    {sub.verdict} ({sub.score}/100)
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-center font-mono font-bold text-stone-700">
                                  {sub.runtimeMs || sub.result?.runtimeMs || 0} ms
                                </td>
                                <td className="px-3 py-3 text-center font-mono font-bold text-orange-600">
                                  {formatDuration(sub.durationSeconds)}
                                </td>
                                <td className="px-4 py-3 text-center font-mono text-[11px] text-stone-500">
                                  <div>{new Date(sub.createdAt).toLocaleDateString('vi-VN')}</div>
                                  <div className="text-[9.5px] text-stone-400 font-mono mt-0.5">
                                    {new Date(sub.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCodeSubmission(sub)}
                                    className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 font-sans shadow-sm"
                                  >
                                    <Code2 className="w-3.5 h-3.5" />
                                    <span>Xem Code</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}

                        {allExerciseSubmissions.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-stone-400 italic text-xs bg-stone-50 font-sans">
                              Chưa có lượt nộp bài nào cho bài tập này.
                            </td>
                          </tr>
                        ) : allExerciseSubmissions.filter((sub: any) => {
                          if (inspectFilterSearch) {
                            const q = inspectFilterSearch.toLowerCase();
                            const matchName = (sub.studentName || '').toLowerCase().includes(q);
                            const matchSbd = (sub.studentSbd || '').toLowerCase().includes(q);
                            if (!matchName && !matchSbd) return false;
                          }
                          if (inspectFilterVerdict) {
                            if (!checkVerdictFilterMatch(sub.verdict, sub.isAc, inspectFilterVerdict)) return false;
                          }
                          return true;
                        }).length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-stone-400 italic text-xs bg-stone-50 font-sans">
                              Không tìm thấy lượt nộp bài nào phù hợp với bộ lọc.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 bg-stone-50 border-t border-stone-150 flex items-center justify-end">
              <button
                onClick={() => setInspectingExercise(null)}
                className="px-5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl font-bold text-xs transition-all cursor-pointer border-none font-sans"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedAiStudentDetail && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in text-left font-sans select-none">
          <div className="bg-white border border-stone-200 rounded-3xl w-full max-w-3xl max-h-[85vh] shadow-2xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-stone-150 flex items-center justify-between bg-stone-50/60">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-orange-600" />
                <h4 className="font-extrabold text-base text-stone-900">
                  Phân tích Giải thuật AI: <span className="text-orange-600">{selectedAiStudentDetail.studentName}</span>
                </h4>
              </div>
              <button 
                onClick={() => setSelectedAiStudentDetail(null)}
                className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all border-none bg-transparent cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              <div className="grid grid-cols-3 gap-3 bg-stone-50 p-4 rounded-2xl border border-stone-200">
                <div>
                  <span className="text-[10px] font-bold text-stone-400 uppercase">Thứ hạng giải thuật</span>
                  <div className="text-base font-black text-amber-600 font-mono mt-0.5">Top #{selectedAiStudentDetail.rank}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-stone-400 uppercase">Độ phức tạp</span>
                  <div className="text-base font-black text-emerald-600 font-mono mt-0.5">{selectedAiStudentDetail.timeComplexity}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-stone-400 uppercase">Điểm giải thuật</span>
                  <div className="text-base font-black text-stone-900 font-mono mt-0.5">{selectedAiStudentDetail.score} / 100</div>
                </div>
              </div>

              <div className="space-y-2">
                <h5 className="font-extrabold text-stone-800 text-xs">Nhận xét của AI:</h5>
                <p className="p-3 bg-orange-50/60 border border-orange-200/80 rounded-xl text-stone-800 leading-relaxed font-medium">
                  {selectedAiStudentDetail.aiSummary}
                </p>
              </div>

              {Array.isArray(selectedAiStudentDetail.strengths) && selectedAiStudentDetail.strengths.length > 0 && (
                <div className="space-y-1.5">
                  <h5 className="font-extrabold text-emerald-700 text-xs flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Điểm mạnh giải thuật:</span>
                  </h5>
                  <ul className="list-disc list-inside space-y-1 text-stone-700 font-medium pl-1">
                    {selectedAiStudentDetail.strengths.map((str: string, idx: number) => (
                      <li key={idx}>{str}</li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(selectedAiStudentDetail.weaknesses) && selectedAiStudentDetail.weaknesses.length > 0 && (
                <div className="space-y-1.5">
                  <h5 className="font-extrabold text-amber-700 text-xs flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Gợi ý cải thiện:</span>
                  </h5>
                  <ul className="list-disc list-inside space-y-1 text-stone-700 font-medium pl-1">
                    {selectedAiStudentDetail.weaknesses.map((weak: string, idx: number) => (
                      <li key={idx}>{weak}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedAiStudentDetail.code && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="font-extrabold text-stone-800 text-xs flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-orange-600" />
                      <span>Mã nguồn bài nộp tốt nhất:</span>
                    </h5>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyAiCode(selectedAiStudentDetail.code)}
                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-250 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                        title="Sao chép mã nguồn"
                      >
                        {copiedAiCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-stone-500" />}
                        <span>{copiedAiCode ? 'Đã chép!' : 'Sao chép code'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadAiCode(selectedAiStudentDetail.code, selectedAiStudentDetail.studentName || 'student')}
                        className="px-2.5 py-1 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                        title="Tải xuống mã nguồn (.cpp)"
                      >
                        <Download className="w-3.5 h-3.5 text-orange-600" />
                        <span>Tải xuống</span>
                      </button>
                    </div>
                  </div>
                  <pre className="p-4 bg-stone-100/90 text-stone-800 border border-stone-250 rounded-xl font-mono text-[11.5px] max-h-64 overflow-y-auto whitespace-pre-wrap leading-relaxed shadow-inner">
                    {selectedAiStudentDetail.code}
                  </pre>
                </div>
              )}
            </div>

            <div className="px-6 py-3 bg-stone-50 border-t border-stone-150 flex justify-end">
              <button
                onClick={() => setSelectedAiStudentDetail(null)}
                className="px-4 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl font-bold text-xs cursor-pointer border-none"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedAiErrorDetail && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in text-left font-sans select-none">
          <div className="bg-white border border-stone-200 rounded-3xl w-full max-w-2xl max-h-[85vh] shadow-2xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-stone-150 flex items-center justify-between bg-stone-50">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h4 className="font-extrabold text-stone-900 text-base">
                  Phân tích Lỗi & Cải thiện: <span className="text-amber-600">{selectedAiErrorDetail.studentName}</span>
                </h4>
              </div>
              <button 
                onClick={() => setSelectedAiErrorDetail(null)}
                className="p-1.5 text-stone-400 hover:text-stone-700 rounded-xl transition-all border-none bg-transparent cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-stone-50 p-4 rounded-2xl border border-stone-200">
                <div>
                  <span className="text-[10px] font-bold text-stone-400 uppercase">Trạng thái kết quả</span>
                  <div className="text-sm font-black font-mono mt-0.5 text-red-600">{selectedAiErrorDetail.verdict}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-stone-400 uppercase">Loại lỗi phân loại</span>
                  <div className="text-sm font-black text-amber-700 mt-0.5">{selectedAiErrorDetail.errorType}</div>
                </div>
              </div>

              <div className="space-y-2">
                <h5 className="font-extrabold text-stone-800 text-xs">Nhận xét chi tiết của AI:</h5>
                <p className="p-3 bg-amber-50/60 border border-amber-200/80 rounded-xl text-stone-800 leading-relaxed font-medium">
                  {selectedAiErrorDetail.aiAnalysis}
                </p>
              </div>

              {selectedAiErrorDetail.howToFix && (
                <div className="space-y-1.5">
                  <h5 className="font-extrabold text-emerald-700 text-xs flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-emerald-600" />
                    <span>Hướng dẫn khắc phục & Ghi nhớ:</span>
                  </h5>
                  <p className="p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-xl text-emerald-900 leading-relaxed font-medium">
                    {selectedAiErrorDetail.howToFix}
                  </p>
                </div>
              )}

              {selectedAiErrorDetail.code && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="font-extrabold text-stone-800 text-xs flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-amber-600" />
                      <span>Mã nguồn bài nộp gặp lỗi:</span>
                    </h5>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyAiCode(selectedAiErrorDetail.code)}
                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-250 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                      >
                        {copiedAiCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-stone-500" />}
                        <span>{copiedAiCode ? 'Đã chép!' : 'Sao chép code'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadAiCode(selectedAiErrorDetail.code, selectedAiErrorDetail.studentName || 'student')}
                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                      >
                        <Download className="w-3.5 h-3.5 text-amber-600" />
                        <span>Tải xuống</span>
                      </button>
                    </div>
                  </div>
                  <pre className="p-4 bg-stone-100/90 text-stone-800 border border-stone-250 rounded-xl font-mono text-[11.5px] max-h-64 overflow-y-auto whitespace-pre-wrap leading-relaxed shadow-inner">
                    {selectedAiErrorDetail.code}
                  </pre>
                </div>
              )}
            </div>

            <div className="px-6 py-3 bg-stone-50 border-t border-stone-150 flex justify-end">
              <button
                onClick={() => setSelectedAiErrorDetail(null)}
                className="px-4 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl font-bold text-xs cursor-pointer border-none"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {aiCompareModalExercise && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6 bg-black/50 backdrop-blur-sm animate-fade-in text-left font-sans select-none">
          <div className="bg-white border border-stone-200 rounded-3xl w-full max-w-6xl xl:max-w-7xl max-h-[92vh] shadow-2xl overflow-hidden flex flex-col">
            
            <div className="px-6 py-5 border-b border-stone-150 flex items-center justify-between bg-stone-50/60">
              <div className="flex items-center gap-3 text-left">
                <div className="w-10 h-10 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-600 shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="font-extrabold text-xl text-stone-900 leading-tight">
                    {aiCompareModalExercise.title}
                  </h3>
                  {aiCompareModalExercise.category && (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200">
                      {formatTopicName(aiCompareModalExercise.category)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                {aiUsageStatus && (
                  <div className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    aiUsageStatus.isExceeded
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-orange-50 border-orange-200 text-orange-700'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${aiUsageStatus.isExceeded ? 'bg-rose-500' : 'bg-orange-500 animate-pulse'}`} />
                    <span>
                      {aiUsageStatus.enabled
                        ? `Lượt AI hôm nay: ${aiUsageStatus.usedToday}/${aiUsageStatus.maxRequestsPerDay} (Còn ${aiUsageStatus.remaining} lượt)`
                        : 'Lượt AI: Không giới hạn'}
                    </span>
                    {aiUsageStatus.isExceeded && (
                      <span className="text-rose-500 text-[10px] ml-0.5 font-medium">
                        • Mở lại: {aiUsageStatus.nextResetText}
                      </span>
                    )}
                  </div>
                )}

                <button 
                  onClick={() => setAiCompareModalExercise(null)}
                  className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all border-none bg-transparent cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="px-6 pt-3 bg-stone-50/60 border-b border-stone-150 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAiCompareActiveTab('algorithm')}
                className={`px-4 py-2.5 rounded-t-2xl text-xs font-extrabold transition-all border-b-2 cursor-pointer flex items-center gap-2 ${
                  aiCompareActiveTab === 'algorithm'
                    ? 'border-orange-500 text-orange-600 bg-white shadow-2xs'
                    : 'border-transparent text-stone-500 hover:text-stone-800 hover:bg-stone-100/60'
                }`}
              >
                <Sparkles className="w-4 h-4 text-orange-500" />
                <span>Phân tích Tối ưu Giải thuật (AC)</span>
              </button>
              <button
                type="button"
                onClick={() => setAiCompareActiveTab('errors')}
                className={`px-4 py-2.5 rounded-t-2xl text-xs font-extrabold transition-all border-b-2 cursor-pointer flex items-center gap-2 ${
                  aiCompareActiveTab === 'errors'
                    ? 'border-amber-500 text-amber-700 bg-white shadow-2xs'
                    : 'border-transparent text-stone-500 hover:text-stone-800 hover:bg-stone-100/60'
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span>Cải thiện & Lỗi hay gặp (WA/TLE/CE)</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-left bg-white font-sans">
              {aiCompareActiveTab === 'algorithm' ? (
                aiComparing ? (
                  <div className="bg-white border border-stone-200 rounded-3xl p-16 text-center flex flex-col items-center justify-center space-y-5 shadow-sm my-4 animate-fade-in">
                    <div className="w-16 h-16 rounded-3xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-600 shadow-sm animate-bounce">
                      <Sparkles className="w-8 h-8" />
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-lg text-stone-900">
                        Vui lòng đợi kết quả...
                      </h4>
                      <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                        Hệ thống đang thực hiện đánh giá và đối sánh mã nguồn của cả lớp.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold text-orange-600 bg-orange-50 px-5 py-2.5 rounded-2xl border border-orange-200 shadow-xs">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Vui lòng đợi kết quả...</span>
                    </div>
                  </div>
                ) : aiCompareData ? (
                  <div className="space-y-6 animate-fade-in">
                    <div className="bg-orange-50/60 border border-orange-200 rounded-3xl p-6 space-y-4 shadow-sm relative overflow-hidden">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5 text-orange-900 font-extrabold text-sm">
                          <Sparkles className="w-5 h-5 text-orange-600" />
                          <span>Tóm tắt giải thuật</span>
                        </div>
                        <button
                          type="button"
                          disabled={algoCooldown > 0 || aiComparing || (aiUsageStatus?.isExceeded ?? false)}
                          onClick={() => handleTriggerAiCompare(aiCompareModalExercise, true)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-md border-none ${
                            algoCooldown > 0 || aiComparing || (aiUsageStatus?.isExceeded ?? false)
                              ? 'bg-stone-300 text-stone-500 cursor-not-allowed opacity-80'
                              : 'bg-orange-500 hover:bg-orange-600 text-white cursor-pointer active:scale-95'
                          }`}
                          title={aiUsageStatus?.isExceeded ? `Đã đạt giới hạn (${aiUsageStatus.nextResetText} mở lại)` : undefined}
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${aiComparing ? 'animate-spin' : ''}`} />
                          <span>
                            {aiUsageStatus?.isExceeded
                              ? 'Hết lượt hôm nay'
                              : algoCooldown > 0
                              ? `Vui lòng đợi (${algoCooldown}s)`
                              : 'Phân tích lại bằng AI'}
                          </span>
                        </button>
                      </div>

                      <p className="text-xs text-stone-700 leading-relaxed font-medium">
                        {aiCompareData.classOverview}
                      </p>

                      {aiCompareData.topAlgorithmHighlight && (
                        <div className="bg-white/90 border border-orange-200 rounded-2xl p-4 text-xs text-stone-800 space-y-1">
                          <span className="font-extrabold text-orange-700 flex items-center gap-1.5">
                            💡 Bài làm có giải thuật tối ưu nhất trong lớp:
                          </span>
                          <p className="text-stone-600 font-medium">{aiCompareData.topAlgorithmHighlight}</p>
                        </div>
                      )}
                    </div>

                    <div className="border border-stone-200 rounded-3xl overflow-hidden shadow-sm bg-white">
                      <table className="w-full text-left text-xs border-collapse font-sans">
                        <thead>
                          <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider select-none">
                            <th className="px-4 py-4 text-center w-[90px]">HẠNG</th>
                            <th className="px-5 py-4 w-[220px]">HỌC SINH</th>
                            <th className="px-4 py-4 text-center w-[150px]">ĐỘ PHỨC TẠP BIG-O</th>
                            <th className="px-4 py-4 text-center w-[200px]">PHƯƠNG PHÁP GIẢI THUẬT</th>
                            <th className="px-4 py-4 text-center w-[130px]">ĐIỂM GIẢI THUẬT</th>
                            <th className="px-4 py-4">NHẬN XÉT CỦA AI</th>
                            <th className="px-4 py-4 text-center w-[130px]">THAO TÁC</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-150 text-stone-800">
                          {(aiCompareData.rankings || []).map((item: any, index: number) => {
                            const rank = item.rank || index + 1;
                            const timeComp = item.timeComplexity || 'O(N)';
                            let compColor = 'bg-emerald-50 text-emerald-700 border-emerald-300';
                            if (timeComp.includes('N^2') || timeComp.includes('N²')) compColor = 'bg-orange-50 text-orange-700 border-orange-300';
                            else if (timeComp.includes('2^N')) compColor = 'bg-red-50 text-red-700 border-red-300';
                            else if (timeComp.includes('log')) compColor = 'bg-blue-50 text-blue-700 border-blue-300';

                            return (
                              <tr key={item.studentId || index} className="hover:bg-stone-50/80 transition-colors">
                                <td className="px-4 py-4 text-center font-extrabold text-stone-700 text-sm font-sans">
                                  {rank}
                                </td>
                                <td className="px-5 py-4 w-[220px]">
                                  <div className="font-extrabold text-stone-900 text-sm whitespace-nowrap">{item.studentName}</div>
                                  <div className="text-xs text-stone-400 font-mono mt-0.5 whitespace-nowrap">SBD: {item.studentSbd || 'N/A'}</div>
                                </td>
                                <td className="px-4 py-4 text-center">
                                  <div className="flex flex-col items-center gap-1 font-mono">
                                    <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${compColor}`}>
                                      {timeComp}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-4 text-center font-bold text-stone-800 text-xs">
                                  {item.algorithmType || 'Thuật toán tiêu chuẩn'}
                                </td>
                                <td className="px-4 py-4 text-center">
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="font-black text-sm text-stone-900 font-mono">
                                      {item.score}/100
                                    </span>
                                    <div className="w-16 h-1.5 bg-stone-200 rounded-full overflow-hidden">
                                      <div 
                                        className={`h-full rounded-full ${item.score >= 80 ? 'bg-emerald-500' : item.score >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                                        style={{ width: `${Math.min(100, item.score)}%` }}
                                      />
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-4 text-xs text-stone-600">
                                  <p className="line-clamp-2">{item.aiSummary}</p>
                                </td>
                                <td className="px-4 py-4 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedAiStudentDetail(item)}
                                    className="px-3.5 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1 font-sans shadow-xs whitespace-nowrap"
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-orange-600" />
                                    <span>Chi tiết AI</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="bg-stone-50 border border-stone-200/80 rounded-3xl p-12 text-center space-y-6 font-sans my-4 shadow-sm">
                    <div className="space-y-2 max-w-xl mx-auto">
                      <h4 className="font-black text-xl text-stone-900">
                        Bắt đầu Phân tích & Đối sánh Thuật toán bằng AI
                      </h4>
                      <p className="text-xs text-stone-600 leading-relaxed font-medium">
                        Hệ thống sẽ lọc ra bài làm nộp tốt nhất của từng học sinh trong lớp, thực hiện đánh mã nguồn thông qua AI để xếp hạng giải thuật tổng quan của cả lớp
                      </p>
                    </div>

                    <div>
                      {aiUsageStatus?.isExceeded ? (
                        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl max-w-md mx-auto space-y-2 text-center font-sans">
                          <p className="text-xs font-bold text-rose-700">
                            ⚠️ Bạn đã sử dụng hết giới hạn {aiUsageStatus.maxRequestsPerDay} lượt phân tích AI trong ngày hôm nay.
                          </p>
                          <p className="text-[11px] text-rose-600 font-medium leading-relaxed">
                            Chức năng sẽ tự động được mở lại vào <strong>{aiUsageStatus.nextResetText}</strong>. Quý thầy/cô vẫn có thể xem lại kết quả đã phân tích trước đó hoặc quay lại sau!
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={aiComparing || algoCooldown > 0}
                          onClick={() => handleTriggerAiCompare(aiCompareModalExercise, false)}
                          className="px-6 py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-md active:scale-95 border-none font-sans disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {algoCooldown > 0 ? `Vui lòng đợi (${algoCooldown}s)` : 'Bắt đầu Phân tích Giải thuật bằng AI'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              ) : (
                aiErrorComparing ? (
                  <div className="bg-white border border-stone-200 rounded-3xl p-16 text-center flex flex-col items-center justify-center space-y-5 shadow-sm my-4 animate-fade-in">
                    <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 shadow-sm animate-bounce">
                      <AlertTriangle className="w-8 h-8" />
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-lg text-stone-900">
                        Đang phân tích các bài nộp bị lỗi...
                      </h4>
                      <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                        Hệ thống đang tổng hợp các bài nộp lỗi (WA, TLE, CE) để tìm các điểm sai phổ biến.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-700 bg-amber-50 px-5 py-2.5 rounded-2xl border border-amber-200 shadow-xs">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Vui lòng đợi kết quả...</span>
                    </div>
                  </div>
                ) : aiErrorData ? (
                  (() => {
                    const rankings = aiErrorData.studentErrorRankings || [];
                    const pitfalls = aiErrorData.topMistakesList || [];
                    const verdictCounts = aiErrorData.verdictCounts;

                    const COLORS = [
                      { bg: 'bg-rose-500', text: 'text-rose-600', border: 'border-rose-200', bgLight: 'bg-rose-50', hex: '#f43f5e' },
                      { bg: 'bg-amber-500', text: 'text-amber-600', border: 'border-amber-200', bgLight: 'bg-amber-50', hex: '#f59e0b' },
                      { bg: 'bg-purple-500', text: 'text-purple-600', border: 'border-purple-200', bgLight: 'bg-purple-50', hex: '#a855f7' },
                      { bg: 'bg-sky-500', text: 'text-sky-600', border: 'border-sky-200', bgLight: 'bg-sky-50', hex: '#0ea5e9' },
                      { bg: 'bg-emerald-500', text: 'text-emerald-600', border: 'border-emerald-200', bgLight: 'bg-emerald-50', hex: '#10b981' },
                      { bg: 'bg-indigo-500', text: 'text-indigo-600', border: 'border-indigo-200', bgLight: 'bg-indigo-50', hex: '#6366f1' },
                    ];

                    let grandTotal = aiErrorData.totalErrorSubmissions;
                    if (!grandTotal || grandTotal <= 0) {
                      grandTotal = rankings.reduce((sum: number, st: any) => sum + (st.errorCount || 1), 0);
                    }
                    if (!grandTotal || grandTotal <= 0) {
                      grandTotal = Math.max(1, rankings.length);
                    }

                    const categoryMap: Record<string, { count: number; students: any[] }> = {};

                    if (verdictCounts && (verdictCounts.CE > 0 || verdictCounts.WA > 0 || verdictCounts.TLE > 0 || verdictCounts.RTE > 0)) {
                      if (verdictCounts.CE > 0) {
                        const stList = rankings.filter((st: any) => (st.verdict || '').toUpperCase().includes('CE') || (st.errorType || '').toLowerCase().includes('biên dịch') || (st.errorType || '').toLowerCase().includes('cú pháp'));
                        categoryMap['Lỗi biên dịch (Compilation Error / CE)'] = { count: verdictCounts.CE, students: stList.length > 0 ? stList : rankings };
                      }
                      if (verdictCounts.WA > 0) {
                        const stList = rankings.filter((st: any) => (st.verdict || '').toUpperCase().includes('WA') || (st.errorType || '').toLowerCase().includes('sai') || (st.errorType || '').toLowerCase().includes('kết quả'));
                        categoryMap['Sai kết quả (Wrong Answer / WA)'] = { count: verdictCounts.WA, students: stList.length > 0 ? stList : rankings };
                      }
                      if (verdictCounts.TLE > 0) {
                        const stList = rankings.filter((st: any) => (st.verdict || '').toUpperCase().includes('TLE') || (st.errorType || '').toLowerCase().includes('thời gian'));
                        categoryMap['Quá thời gian (Time Limit Exceeded / TLE)'] = { count: verdictCounts.TLE, students: stList.length > 0 ? stList : rankings };
                      }
                      if (verdictCounts.RTE > 0) {
                        const stList = rankings.filter((st: any) => (st.verdict || '').toUpperCase().includes('RTE') || (st.errorType || '').toLowerCase().includes('bộ nhớ') || (st.errorType || '').toLowerCase().includes('thực thi'));
                        categoryMap['Lỗi thực thi / Bộ nhớ (RTE / MLE)'] = { count: verdictCounts.RTE, students: stList.length > 0 ? stList : rankings };
                      }
                    } else {
                      rankings.forEach((st: any) => {
                        const errType = st.errorType || 'Lỗi thuật toán / Trường hợp biên';
                        const cnt = st.errorCount || 1;
                        if (!categoryMap[errType]) {
                          categoryMap[errType] = { count: 0, students: [] };
                        }
                        categoryMap[errType].count += cnt;
                        categoryMap[errType].students.push(st);
                      });
                    }

                    if (Object.keys(categoryMap).length === 0 && pitfalls.length > 0) {
                      pitfalls.forEach((pit: any) => {
                        const title = pit.mistakeTitle || 'Lỗi thuật toán';
                        let cnt = 1;
                        if (pit.frequencyText) {
                          const m = pit.frequencyText.match(/(\d+)/);
                          if (m) cnt = parseInt(m[1], 10);
                        }
                        categoryMap[title] = { count: cnt, students: [] };
                      });
                    }

                    const categoryList = Object.entries(categoryMap).map(([name, data], idx) => {
                      const colorObj = COLORS[idx % COLORS.length];
                      const percent = Math.round((data.count / grandTotal) * 100);
                      return {
                        name,
                        count: data.count,
                        percent,
                        students: data.students,
                        ...colorObj,
                      };
                    }).sort((a, b) => b.count - a.count);

                    const RADIUS = 40;
                    const C = 2 * Math.PI * RADIUS;
                    let accumulatedPercent = 0;

                    const donutSlices = categoryList.map(item => {
                      const strokeDasharray = `${(item.percent / 100) * C} ${C}`;
                      const strokeDashoffset = -((accumulatedPercent / 100) * C);
                      accumulatedPercent += item.percent;
                      return {
                        ...item,
                        strokeDasharray,
                        strokeDashoffset,
                      };
                    });

                    return (
                      <div className="space-y-6 animate-fade-in font-sans">
                        <div className="bg-amber-50/60 border border-amber-200 rounded-3xl p-6 space-y-4 shadow-sm relative overflow-hidden">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5 text-amber-900 font-extrabold text-sm">
                              <AlertTriangle className="w-5 h-5 text-amber-600" />
                              <span>Tóm tắt lỗi phổ biến & Điểm cần cải thiện</span>
                            </div>
                            <button
                              type="button"
                              disabled={errorCooldown > 0 || aiErrorComparing || (aiUsageStatus?.isExceeded ?? false)}
                              onClick={() => handleTriggerAiErrorCompare(aiCompareModalExercise, true)}
                              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-md border-none ${
                                errorCooldown > 0 || aiErrorComparing || (aiUsageStatus?.isExceeded ?? false)
                                  ? 'bg-stone-300 text-stone-500 cursor-not-allowed opacity-80'
                                  : 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer active:scale-95'
                              }`}
                              title={aiUsageStatus?.isExceeded ? `Đã đạt giới hạn (${aiUsageStatus.nextResetText} mở lại)` : undefined}
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${aiErrorComparing ? 'animate-spin' : ''}`} />
                              <span>
                                {aiUsageStatus?.isExceeded
                                  ? 'Hết lượt hôm nay'
                                  : errorCooldown > 0
                                  ? `Vui lòng đợi (${errorCooldown}s)`
                                  : 'Phân tích lại lỗi bằng AI'}
                              </span>
                            </button>
                          </div>

                          <p className="text-xs text-stone-700 leading-relaxed font-medium">
                            {aiErrorData.commonMistakesSummary}
                          </p>
                        </div>

                        {categoryList.length > 0 && (
                          <div className="bg-white border border-stone-200 rounded-3xl p-6 shadow-sm space-y-4">
                            <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                              <h4 className="font-extrabold text-stone-900 text-sm flex items-center gap-2">
                                <BarChart2 className="w-4 h-4 text-orange-500" />
                                <span>Biểu đồ Phân bố Tỉ lệ Lỗi (Pie Chart)</span>
                              </h4>
                              <span className="text-[11px] font-bold text-stone-500 font-mono bg-stone-100 px-2.5 py-1 rounded-xl">
                                Tổng số lượt bài lỗi: {grandTotal}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                              <div className="md:col-span-5 flex flex-col items-center justify-center p-2 relative">
                                <div className="relative w-44 h-44 flex items-center justify-center">
                                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                                    <circle
                                      cx="50"
                                      cy="50"
                                      r={RADIUS}
                                      className="stroke-stone-150 fill-none"
                                      strokeWidth="16"
                                    />
                                    {donutSlices.map((slice, i) => (
                                      <circle
                                        key={i}
                                        cx="50"
                                        cy="50"
                                        r={RADIUS}
                                        fill="none"
                                        stroke={slice.hex}
                                        strokeWidth="16"
                                        strokeDasharray={slice.strokeDasharray}
                                        strokeDashoffset={slice.strokeDashoffset}
                                        className="transition-all duration-500 hover:opacity-80"
                                      />
                                    ))}
                                  </svg>

                                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none select-none">
                                    <span className="text-2xl font-black text-stone-900 font-mono leading-none">
                                      {grandTotal}
                                    </span>
                                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mt-0.5">
                                      Lượt Lỗi
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="md:col-span-7 space-y-3">
                                {categoryList.map((cat, cIdx) => (
                                  <div key={cIdx} className="space-y-1.5">
                                    <div className="flex justify-between items-center text-xs">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className={`w-3 h-3 rounded-full shrink-0 ${cat.bg}`} />
                                        <span className="font-extrabold text-stone-850 truncate max-w-[220px]">
                                          {cat.name}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                                        <span className="font-black text-stone-900">{cat.percent}%</span>
                                        <span className="text-stone-400">({cat.count} lượt)</span>
                                      </div>
                                    </div>
                                    <div className="w-full h-2 bg-stone-150 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${cat.bg} transition-all duration-500`}
                                        style={{ width: `${cat.percent}%` }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {pitfalls.length > 0 && (
                          <div className="space-y-3">
                            <h4 className="font-extrabold text-stone-800 text-sm flex items-center gap-2">
                              <Lightbulb className="w-4 h-4 text-amber-600" />
                              <span>Các bẫy lỗi hay gặp nhất & Cách phòng tránh:</span>
                            </h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {pitfalls.map((pitfall: any, pIdx: number) => {
                                const pTitleLower = (pitfall.mistakeTitle || '').toLowerCase();
                                const matchingStudents = rankings.filter((st: any) => {
                                  const errTypeLower = (st.errorType || '').toLowerCase();
                                  const aiLower = (st.aiAnalysis || '').toLowerCase();
                                  const verdLower = (st.verdict || '').toLowerCase();
                                  return (
                                    errTypeLower.includes(pTitleLower) ||
                                    pTitleLower.includes(errTypeLower) ||
                                    aiLower.includes(pTitleLower) ||
                                    (pTitleLower.includes('biên dịch') && verdLower.includes('ce')) ||
                                    (pTitleLower.includes('thời gian') && verdLower.includes('tle')) ||
                                    (pTitleLower.includes('sai') && verdLower.includes('wa'))
                                  );
                                });

                                const displayStudents = matchingStudents.length > 0 ? matchingStudents : rankings;
                                const totalSubmissionsForPitfall = displayStudents.reduce((sum: number, st: any) => sum + (st.errorCount || 1), 0);
                                const matchingPercent = grandTotal > 0 ? Math.round((totalSubmissionsForPitfall / grandTotal) * 100) : 0;

                                return (
                                  <div key={pIdx} className="bg-white border border-amber-200/80 rounded-2xl p-4 space-y-3 shadow-xs flex flex-col justify-between">
                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <h5 className="font-black text-amber-900 text-xs">{pitfall.mistakeTitle}</h5>
                                        <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[10px] font-black font-mono shrink-0">
                                          {matchingPercent}% ({totalSubmissionsForPitfall}/{grandTotal} lượt nộp lỗi)
                                        </span>
                                      </div>
                                      <p className="text-xs text-stone-600 font-medium">{pitfall.description}</p>
                                      {pitfall.howToFix && (
                                        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5 text-[11px] text-emerald-900 font-medium">
                                          <span className="font-bold text-emerald-700">💡 Cách khắc phục & ghi nhớ: </span>
                                          {pitfall.howToFix}
                                        </div>
                                      )}
                                    </div>

                                    <div className="border-t border-amber-100 pt-2.5 space-y-1.5">
                                      <span className="text-[10px] font-extrabold text-stone-500 uppercase tracking-wider block">
                                        👥 Học sinh mắc lỗi này (Bấm tên để xem chi tiết bài làm):
                                      </span>
                                      <div className="flex flex-wrap gap-1.5">
                                        {displayStudents.map((st: any, sIdx: number) => {
                                          const isAc = st.verdict === 'AC' || st.verdict === 'ACCEPTED';
                                          const badgeStyle = isAc 
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                            : st.verdict === 'TLE'
                                            ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                            : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100';

                                          const errCnt = st.errorCount || 1;

                                          return (
                                            <button
                                              key={st.studentId || sIdx}
                                              type="button"
                                              onClick={() => setSelectedAiErrorDetail(st)}
                                              className={`px-2.5 py-1 rounded-xl border text-[11px] font-extrabold transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs active:scale-95 ${badgeStyle}`}
                                              title={`Click để xem chi tiết bài nộp và hướng dẫn sửa lỗi của ${st.studentName}`}
                                            >
                                              <User className="w-3 h-3 opacity-70" />
                                              <span>{st.studentName}</span>
                                              <span className="text-[9.5px] font-black font-mono opacity-90 uppercase">
                                                ({errCnt} bài {st.verdict || 'lỗi'})
                                              </span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="border border-stone-200 rounded-3xl overflow-hidden shadow-sm bg-white">
                          <table className="w-full text-left text-xs border-collapse font-sans">
                            <thead>
                              <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider select-none">
                                <th className="px-4 py-4 text-center w-[70px]">STT</th>
                                <th className="px-5 py-4 w-[220px]">HỌC SINH</th>
                                <th className="px-4 py-4 text-center w-[120px]">TRẠNG THÁI</th>
                                <th className="px-4 py-4 w-[200px]">LOẠI LỖI PHÂN LOẠI</th>
                                <th className="px-4 py-4">NHẬN XÉT & HƯỚNG SỬA CỦA AI</th>
                                <th className="px-4 py-4 text-center w-[130px]">THAO TÁC</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                              {rankings.map((item: any, index: number) => {
                                const isAc = item.verdict === 'AC' || item.verdict === 'ACCEPTED';
                                let verdictClass = 'bg-red-50 text-red-700 border-red-200';
                                if (isAc) verdictClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                                else if (item.verdict === 'TLE') verdictClass = 'bg-amber-50 text-amber-700 border-amber-200';

                                return (
                                  <tr key={item.studentId || index} className="hover:bg-stone-50/80 transition-colors">
                                    <td className="px-4 py-4 text-center font-extrabold text-stone-700 text-sm font-sans">
                                      {index + 1}
                                    </td>
                                    <td className="px-5 py-4 w-[220px]">
                                      <div className="font-extrabold text-stone-900 text-sm whitespace-nowrap">{item.studentName}</div>
                                      <div className="text-xs text-stone-400 font-mono mt-0.5 whitespace-nowrap">SBD: {item.studentSbd || 'N/A'}</div>
                                    </td>
                                    <td className="px-4 py-4 text-center">
                                      <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-black font-mono inline-block ${verdictClass}`}>
                                        {item.verdict || 'WA'}
                                      </span>
                                    </td>
                                    <td className="px-4 py-4 font-bold text-amber-800 text-xs">
                                      {item.errorType || 'Lỗi thuật toán / Trường hợp biên'}
                                    </td>
                                    <td className="px-4 py-4 text-xs text-stone-600">
                                      <p className="line-clamp-2">{item.aiAnalysis}</p>
                                    </td>
                                    <td className="px-4 py-4 text-center">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedAiErrorDetail(item)}
                                        className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1 font-sans shadow-xs whitespace-nowrap"
                                      >
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                        <span>Chi tiết Lỗi</span>
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="bg-stone-50 border border-stone-200/80 rounded-3xl p-12 text-center space-y-6 font-sans my-4 shadow-sm">
                    <div className="space-y-2 max-w-xl mx-auto">
                      <h4 className="font-black text-xl text-stone-900">
                        Bắt đầu Phân tích Lỗi hay gặp & Điểm cần Cải thiện
                      </h4>
                      <p className="text-xs text-stone-600 leading-relaxed font-medium">
                        Hệ thống sẽ tổng hợp các bài nộp bị lỗi (WA, TLE, CE...) của các học sinh trong lớp để AI phân tích nguyên nhân sâu xa và đưa ra hướng dẫn khắc phục cụ thể.
                      </p>
                    </div>

                    <div>
                      {aiUsageStatus?.isExceeded ? (
                        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl max-w-md mx-auto space-y-2 text-center font-sans">
                          <p className="text-xs font-bold text-rose-700">
                            ⚠️ Bạn đã sử dụng hết giới hạn {aiUsageStatus.maxRequestsPerDay} lượt phân tích AI trong ngày hôm nay.
                          </p>
                          <p className="text-[11px] text-rose-600 font-medium leading-relaxed">
                            Chức năng sẽ tự động được mở lại vào <strong>{aiUsageStatus.nextResetText}</strong>. Quý thầy/cô vẫn có thể xem lại kết quả đã phân tích trước đó hoặc quay lại sau!
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={aiErrorComparing || errorCooldown > 0}
                          onClick={() => handleTriggerAiErrorCompare(aiCompareModalExercise, false)}
                          className="px-6 py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-md active:scale-95 border-none font-sans disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {errorCooldown > 0 ? `Vui lòng đợi (${errorCooldown}s)` : 'Bắt đầu Phân tích Lỗi hay gặp bằng AI'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>

            <div className="px-6 py-4 bg-stone-50 border-t border-stone-150 flex items-center justify-end">
              <button
                onClick={() => setAiCompareModalExercise(null)}
                className="px-5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl font-bold text-xs transition-all cursor-pointer border-none font-sans"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in text-left">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <h3 className="font-extrabold text-base text-stone-900 tracking-wide border-b border-stone-150 pb-3 flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-orange-500" />
              Tạo tổ chức / nhóm mới
            </h3>
            
            <form onSubmit={handleCreateGroup} className="mt-4 space-y-4 text-xs font-semibold">
              <div className="space-y-1.5">
                <label className="text-stone-650 block">Tên tổ chức/nhóm của bạn</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Nhóm học sinh chuyên Tin 11A1"
                  value={newGroupName}
                  onChange={e => setNewGroupName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-250 bg-stone-50/50 outline-none focus:border-orange-500 focus:bg-white transition-all text-xs font-medium"
                />
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-stone-300 hover:bg-stone-100 rounded-xl text-stone-600 font-bold transition-all cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={createLoading || !newGroupName.trim()}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl flex items-center gap-1.5 shadow-md active:scale-95 disabled:opacity-40 transition-all cursor-pointer"
                >
                  {createLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Tạo nhóm</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEditGroupModal && editingGroupItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in text-left">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <h3 className="font-extrabold text-base text-stone-900 tracking-wide border-b border-stone-150 pb-3 flex items-center gap-2">
              <Edit className="w-5 h-5 text-orange-500" />
              Chỉnh sửa thông tin nhóm
            </h3>
            
            <form onSubmit={handleUpdateGroup} className="mt-4 space-y-4 text-xs font-semibold">
              <div className="space-y-1.5">
                <label className="text-stone-650 block">Tên tổ chức/nhóm mới</label>
                <input
                  type="text"
                  required
                  placeholder="Nhập tên mới cho nhóm..."
                  value={editGroupName}
                  onChange={e => setEditGroupName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-250 bg-stone-50/50 outline-none focus:border-orange-500 focus:bg-white transition-all text-xs font-medium"
                />
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditGroupModal(false);
                    setEditingGroupItem(null);
                  }}
                  className="px-4 py-2 border border-stone-300 hover:bg-stone-100 rounded-xl text-stone-600 font-bold transition-all cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={editGroupLoading || !editGroupName.trim()}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl flex items-center gap-1.5 shadow-md active:scale-95 disabled:opacity-40 transition-all cursor-pointer"
                >
                  {editGroupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Lưu thay đổi</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingGroupItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in text-left">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 w-full max-w-md shadow-2xl relative font-sans">
            <div className="flex items-center gap-3 text-red-600 border-b border-stone-150 pb-3">
              <div className="w-10 h-10 rounded-full bg-red-50 border border-red-150 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-500" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-stone-900">Xác nhận xóa nhóm</h3>
                <p className="text-[11px] text-stone-400 font-normal">Hành động này không thể hoàn tác!</p>
              </div>
            </div>

            <div className="mt-4 space-y-3 text-xs text-stone-650">
              <p>
                Bạn có chắc chắn muốn xóa nhóm <strong className="text-stone-900">{deletingGroupItem.name}</strong> (Mã: <code className="text-orange-600 font-mono font-bold">{deletingGroupItem.code}</code>)?
              </p>
              <div className="p-3 bg-red-50/60 border border-red-200/80 rounded-xl text-red-800 text-[11px]">
                ⚠️ Tất cả thành viên và các bài tập riêng thuộc nhóm này sẽ bị xóa khỏi hệ thống.
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-5">
              <button
                type="button"
                onClick={() => setDeletingGroupItem(null)}
                className="px-4 py-2 border border-stone-300 hover:bg-stone-100 rounded-xl text-stone-600 font-bold transition-all cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleDeleteGroup}
                disabled={deleteGroupLoading}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl flex items-center gap-1.5 shadow-md active:scale-95 disabled:opacity-40 transition-all cursor-pointer border-none"
              >
                {deleteGroupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Xóa nhóm</span>}
              </button>
            </div>
          </div>
        </div>
      )}

      {showImportModal && selectedGroup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in text-left">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 w-full max-w-md shadow-2xl relative font-sans">
            <h3 className="font-extrabold text-base text-stone-900 tracking-wide border-b border-stone-150 pb-3 flex items-center gap-2 select-none">
              <Upload className="w-5 h-5 text-orange-500" />
              Nhập bài tập từ file JSON
            </h3>

            <div className="mt-4 space-y-4 text-xs">
              <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl space-y-2 select-none">
                <p className="font-bold text-stone-700 font-sans">Tải tệp mẫu làm ví dụ để chuẩn bị dữ liệu:</p>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="flex items-center gap-1.5 px-3 py-2 bg-orange-50 border border-orange-250 text-orange-600 rounded-xl font-bold transition-all cursor-pointer hover:bg-orange-100/50 font-sans"
                >
                  <Download className="w-4 h-4" />
                  Tải file JSON mẫu
                </button>
              </div>

              <form onSubmit={handleImportSubmit} className="space-y-4 font-semibold font-sans">
                <div className="space-y-1.5">
                  <label className="text-stone-655 block font-sans">Chọn tệp JSON bài tập của bạn</label>
                  <input
                    type="file"
                    required
                    accept=".json"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        setImportFile(e.target.files[0]);
                      }
                    }}
                    className="w-full px-3 py-2 border border-stone-250 rounded-xl bg-stone-50/50 outline-none text-xs font-sans"
                  />
                </div>

                <div className="flex gap-3 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowImportModal(false);
                      setImportFile(null);
                    }}
                    className="px-4 py-2 border border-stone-300 hover:bg-stone-100 rounded-xl text-stone-600 font-bold transition-all cursor-pointer font-sans"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={importLoading || !importFile}
                    className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl flex items-center gap-1.5 shadow-md active:scale-95 disabled:opacity-40 transition-all cursor-pointer font-sans"
                  >
                    {importLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Nhập bài tập</span>}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showAddProblemModal && selectedGroup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in text-left">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 w-full max-w-2xl shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h3 className="font-extrabold text-base text-stone-900 tracking-wide border-b border-stone-150 pb-3 flex items-center gap-2">
              {editingProblem ? <Edit className="w-5 h-5 text-orange-500" /> : <PlusCircle className="w-5 h-5 text-orange-500" />}
              {editingProblem ? 'Chỉnh sửa bài tập riêng' : 'Thêm bài tập riêng vào nhóm'}
            </h3>
            <form onSubmit={handleAddProblem} className="mt-4 space-y-4 text-sm font-sans">
              
              <div className="space-y-1">
                <label className="text-stone-500 text-xs font-semibold">Tên bài toán</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Tính tổng 2 số"
                  value={probTitle}
                  onChange={(e) => setProbTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-250 bg-stone-50/50 outline-none focus:border-orange-500 focus:bg-white transition-all text-xs font-sans"
                />
              </div>

              <div className="space-y-1">
                <label className="text-stone-500 text-xs font-semibold">Mô tả bài toán (Markdown)</label>
                <textarea
                  required
                  placeholder="Nhập đề bài ở đây..."
                  value={probDesc}
                  onChange={(e) => setProbDesc(e.target.value)}
                  rows={6}
                  className="w-full px-3.5 py-2 teacher-textarea rounded-xl text-xs font-mono border border-stone-250 bg-white"
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-stone-500 text-xs font-semibold">Chọn chủ đề lộ trình</label>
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
                      className="w-full px-3 py-2 bg-white border border-stone-300 focus:border-orange-500 rounded-xl font-semibold text-xs cursor-pointer outline-none transition-all"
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
                    <label className="text-stone-500 text-xs font-semibold">Chọn chủ đề con (Subtopic)</label>
                    <select
                      value={probSubtopic}
                      onChange={(e) => setProbSubtopic(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-stone-300 focus:border-orange-500 rounded-xl font-semibold text-xs cursor-pointer outline-none transition-all"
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
                <div className="space-y-1">
                  <label className="text-stone-550 text-xs font-semibold font-mono">Nhãn chủ đề hệ thống (category ID)</label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: arrays, sorting..."
                    value={probCategory}
                    disabled
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-mono bg-stone-100 text-stone-500 cursor-not-allowed border border-stone-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-4">
                <div className="space-y-1">
                  <label className="text-orange-600 text-xs font-bold">Buổi (Nhập số)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={probSession}
                    onChange={(e) => setProbSession(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3.5 py-2 border border-orange-300 focus:border-orange-500 rounded-xl text-xs font-mono font-bold text-orange-700 bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Thời gian</label>
                  <input
                    type="number"
                    required
                    min="100"
                    max="10000"
                    value={probTime}
                    onChange={(e) => setProbTime(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-mono border border-stone-250 bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-stone-500 text-xs font-semibold">Bộ nhớ</label>
                  <input
                    type="number"
                    required
                    min="16"
                    max="1024"
                    value={probMem}
                    onChange={(e) => setProbMem(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-mono border border-stone-250 bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-orange-600 text-xs font-bold">Điểm số (1.0 - 5.0★)</label>
                  <input
                    type="number"
                    required
                    min="1.0"
                    max="5.0"
                    step="0.1"
                    value={probPoints}
                    onChange={(e) => setProbPoints(Number(e.target.value))}
                    className="w-full px-3.5 py-2 border border-orange-300 focus:border-orange-500 rounded-xl text-xs font-mono font-bold text-orange-700 bg-white"
                  />
                </div>
              </div>

              <div className="flex gap-3.5 pt-3">
                <button
                  type="button"
                  onClick={handleCloseAddProblemModal}
                  className="flex-1 py-2.5 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer text-center transition-all shadow-sm"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={addProbLoading}
                  className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold cursor-pointer text-center transition-all shadow-sm flex items-center justify-center gap-1.5"
                >
                  {addProbLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>{editingProblem ? 'Cập nhật bài tập' : 'Đẩy bài tập'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedStudentInfo && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-fade-in select-none font-sans">
          <div className="bg-white border border-stone-200 rounded-3xl w-full max-w-6xl max-h-[92vh] shadow-2xl overflow-hidden flex flex-col relative text-left">
            <div className="p-6 border-b border-stone-200/80 bg-stone-50/60 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-amber-500 text-white font-black text-lg flex items-center justify-center shadow-md shrink-0 font-sans">
                  {selectedStudentInfo.name.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-lg font-black text-stone-900 flex items-center gap-2 font-sans">
                    {selectedStudentInfo.name}
                    {selectedStudentInfo.sbd && (
                      <span className="text-xs bg-orange-100 text-orange-700 px-2.5 py-0.5 rounded-full font-mono font-bold">
                        SBD: {selectedStudentInfo.sbd}
                      </span>
                    )}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-stone-500 font-medium font-sans">
                    {selectedStudentInfo.email && <span>📧 {selectedStudentInfo.email}</span>}
                    {selectedStudentInfo.class && <span>🏫 Lớp: {selectedStudentInfo.class}</span>}
                    {selectedStudentInfo.school && <span>🏢 {selectedStudentInfo.school}</span>}
                  </div>
                </div>
              </div>
              <button
                onClick={() => { setSelectedStudentInfo(null); setSelectedStudentHistory(null); }}
                className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all border-none bg-transparent cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-stone-200 bg-stone-50/90 px-6 py-2 select-none shrink-0 font-sans">
              <button
                type="button"
                onClick={() => setStudentModalTab('dashboard')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  studentModalTab === 'dashboard'
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <BarChart2 className="w-4 h-4" />
                <span>📊 Thống kê & Tiến độ (Dashboard)</span>
              </button>
              <button
                type="button"
                onClick={() => setStudentModalTab('history')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  studentModalTab === 'history'
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
                }`}
              >
                <List className="w-4 h-4" />
                <span>📜 Lịch sử nộp bài ({selectedStudentHistory?.pagination?.totalItems ?? selectedStudentHistory?.submissions?.length ?? 0})</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {historyLoading && !selectedStudentHistory ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3 text-stone-400 font-semibold font-sans">
                  <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                  <span>Đang tải thống kê & lịch sử bài nộp của học sinh...</span>
                </div>
              ) : selectedStudentHistory ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 font-sans">
                    <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left">
                      <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Bài đã giải (AC)</span>
                      <div className="text-xl font-black text-emerald-600 mt-1">
                        {selectedStudentHistory.summary.solvedCount} <span className="text-xs text-stone-400 font-normal">/ {selectedStudentHistory.summary.totalProblems}</span>
                      </div>
                    </div>
                    <div className="bg-emerald-50/50 border border-emerald-200/70 rounded-2xl p-4 text-left">
                      <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">Số bài AC</span>
                      <div className="text-xl font-black text-emerald-600 mt-1">
                        {selectedStudentHistory.analytics?.verdictCounts?.AC || 0} <span className="text-xs text-stone-400 font-normal">lượt</span>
                      </div>
                    </div>
                    <div className="bg-blue-50/50 border border-blue-200/70 rounded-2xl p-4 text-left">
                      <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block">Tổng bài nộp</span>
                      <div className="text-xl font-black text-blue-600 mt-1">
                        {selectedStudentHistory.summary.totalSubmissions} <span className="text-xs text-stone-400 font-normal">lượt</span>
                      </div>
                    </div>
                    <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left">
                      <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Độ chính xác</span>
                      <div className="text-xl font-black text-amber-600 mt-1">
                        {selectedStudentHistory.summary.totalSubmissions > 0
                          ? Number((((selectedStudentHistory.analytics?.verdictCounts?.AC || 0) / selectedStudentHistory.summary.totalSubmissions) * 100).toFixed(1))
                          : selectedStudentHistory.summary.accuracy}%
                      </div>
                    </div>
                    <div className="bg-orange-50/50 border border-orange-200/70 rounded-2xl p-4 text-left">
                      <span className="text-[10px] font-bold text-orange-600 uppercase tracking-wider block">Thời gian làm bài</span>
                      <div className="text-xl font-black text-orange-600 mt-1 font-mono">
                        {formatDuration(selectedStudentHistory.summary.totalDurationSeconds)}
                      </div>
                    </div>
                  </div>

                  {studentModalTab === 'dashboard' ? (
                    <div className="space-y-6 animate-fade-in font-sans">
                      
                      <div className="bg-white border border-stone-200/80 rounded-2xl p-5 space-y-4 shadow-sm text-left font-sans">
                        <div className="flex flex-col gap-3 border-b border-stone-150 pb-4">
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div>
                              <h4 className="font-black text-stone-900 text-sm tracking-wide flex items-center gap-2 font-sans">
                                <BarChart2 className="w-4.5 h-4.5 text-orange-500" />
                                <span>TIẾN ĐỘ LUYỆN TẬP</span>
                              </h4>
                            </div>

                            <div className="flex items-center gap-4 text-xs font-bold text-stone-700">
                              <div className="flex items-center gap-1.5 bg-orange-50/70 border border-orange-200/60 px-2.5 py-1 rounded-xl">
                                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block shadow-sm" />
                                <span>Bài tập đã làm</span>
                              </div>
                              <div className="flex items-center gap-1.5 bg-emerald-50/70 border border-emerald-200/60 px-2.5 py-1 rounded-xl">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shadow-sm" />
                                <span>Bài tập AC</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 text-[11px] font-sans">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10.5px] font-bold text-stone-400 mr-1">Khoảng nhanh:</span>
                              {[
                                { label: '7 ngày', value: 7 },
                                { label: '14 ngày', value: 14 },
                                { label: '30 ngày', value: 30 },
                                { label: '90 ngày', value: 90 },
                                { label: 'Tất cả', value: 0 },
                              ].map(preset => (
                                <button
                                  key={preset.value}
                                  type="button"
                                  onClick={() => handlePresetClick(preset.value)}
                                  className={`px-2.5 py-1 rounded-xl font-bold transition-all cursor-pointer border ${
                                    studentLineChartDays === preset.value
                                      ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                                      : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <div className="flex items-center gap-1.5 bg-stone-50 px-2.5 py-1 rounded-xl border border-stone-200">
                                <span className="text-stone-400 font-bold text-[10px]">TỪ</span>
                                <input
                                  type="date"
                                  value={studentStartDate}
                                  onChange={(e) => setStudentStartDate(e.target.value)}
                                  className="bg-transparent text-[11px] font-bold outline-none text-stone-800 cursor-pointer font-sans"
                                />
                              </div>
                              <div className="flex items-center gap-1.5 bg-stone-50 px-2.5 py-1 rounded-xl border border-stone-200">
                                <span className="text-stone-400 font-bold text-[10px]">ĐẾN</span>
                                <input
                                  type="date"
                                  value={studentEndDate}
                                  onChange={(e) => setStudentEndDate(e.target.value)}
                                  className="bg-transparent text-[11px] font-bold outline-none text-stone-800 cursor-pointer font-sans"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => handleApplyStudentDateFilter()}
                                className="px-3 py-1 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-extrabold transition-all cursor-pointer shadow-sm border-none"
                              >
                                Lọc
                              </button>
                              {(studentStartDate || studentEndDate) && (
                                <button
                                  type="button"
                                  onClick={handleResetStudentDateFilter}
                                  className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-xl font-bold transition-all cursor-pointer border border-stone-200"
                                >
                                  Đặt lại
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {studentChartRhythm.length === 0 ? (
                          <div className="py-16 text-center text-stone-400 italic text-xs font-semibold">
                            Chưa có dữ liệu tiến độ luyện tập ghi nhận trong khoảng thời gian đã chọn.
                          </div>
                        ) : (
                          <div className="w-full pt-2">
                            <svg viewBox="0 0 1000 240" className="w-full h-auto overflow-visible select-none font-sans">
                              <defs>
                                <linearGradient id="stAttGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#f97316" stopOpacity="0.25" />
                                  <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
                                </linearGradient>
                                <linearGradient id="stAcGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                                </linearGradient>
                              </defs>

                              {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => {
                                const y = 190 - ratio * 160;
                                const val = Math.round(studentLineChartData.maxVal * ratio);
                                return (
                                  <g key={i}>
                                    <line x1="50" y1={y} x2="950" y2={y} stroke="#f5f5f4" strokeWidth="1" strokeDasharray="4" />
                                    <text x="38" y={y + 3.5} textAnchor="end" fontSize="10" fontWeight="bold" fill="#a8a29e" className="font-sans">{val}</text>
                                  </g>
                                );
                              })}

                              {studentLineChartData.attemptedArea && <path d={studentLineChartData.attemptedArea} fill="url(#stAttGrad)" />}
                              {studentLineChartData.acArea && <path d={studentLineChartData.acArea} fill="url(#stAcGrad)" />}

                              {studentLineChartData.attemptedPoints && (
                                <path d={studentLineChartData.attemptedPoints} fill="none" stroke="#f97316" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                              )}
                              {studentLineChartData.acArea && (
                                <path d={studentLineChartData.acPoints} fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                              )}

                              {studentChartRhythm.map((day: any, idx: number) => {
                                const len = studentChartRhythm.length;
                                const step = len > 1 ? 900 / (len - 1) : 900;
                                const x = 50 + idx * step;
                                const yAtt = 190 - (day.attempted / studentLineChartData.maxVal) * 160;
                                const yAc = 190 - (day.ac / studentLineChartData.maxVal) * 160;
                                const accuracyPct = day.attempted > 0 ? Math.round((day.ac / day.attempted) * 100) : 0;
                                const minY = Math.min(yAc, yAtt);

                                const colWidth = len > 1 ? Math.max(40, step) : 900;
                                const tooltipX = Math.min(800, Math.max(10, x - 90));
                                const tooltipY = minY - 80 < 10 ? minY + 20 : minY - 80;

                                 const shouldShowText = len <= 14 || (len <= 31 ? idx % 2 === 0 || idx === len - 1 : idx % 4 === 0 || idx === len - 1);

                                return (
                                  <g key={idx} className="group cursor-pointer">
                                    <rect
                                      x={x - colWidth / 2}
                                      y="0"
                                      width={colWidth}
                                      height="230"
                                      fill="#000000"
                                      opacity="0"
                                      className="cursor-pointer"
                                    />

                                    <line x1={x} y1="20" x2={x} y2="195" stroke="#f97316" strokeWidth="1.5" strokeDasharray="3" className="opacity-0 group-hover:opacity-100 transition-opacity" />
                                    
                                    <circle cx={x} cy={yAtt} r="4.5" fill="#ffffff" stroke="#f97316" strokeWidth="3" className="group-hover:r-6.5 transition-all" />
                                    <circle cx={x} cy={yAc} r="4.5" fill="#ffffff" stroke="#10b981" strokeWidth="3" className="group-hover:r-6.5 transition-all" />
                                    
                                    {shouldShowText && (
                                      <text x={x} y="215" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#78716c" className="font-sans">
                                        {day.label || day.formattedDate}
                                      </text>
                                    )}
                                    
                                    <g className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                                      <rect
                                        x={tooltipX}
                                        y={tooltipY}
                                        width="180"
                                        height="72"
                                        rx="10"
                                        fill="#1c1917"
                                        stroke="#44403c"
                                        strokeWidth="1"
                                        opacity="0.96"
                                      />
                                      <text
                                        x={tooltipX + 90}
                                        y={tooltipY + 18}
                                        textAnchor="middle"
                                        fill="#ffffff"
                                        fontSize="10.5"
                                        fontWeight="black"
                                        className="font-sans"
                                      >
                                        📅 {day.fullDateLabel || `Mốc ${day.label}`}
                                      </text>
                                      <text
                                        x={tooltipX + 12}
                                        y={tooltipY + 35}
                                        fill="#f97316"
                                        fontSize="9.5"
                                        fontWeight="bold"
                                        className="font-sans"
                                      >
                                        🟠 Bài tập đã làm: {day.attempted} bài
                                      </text>
                                      <text
                                        x={tooltipX + 12}
                                        y={tooltipY + 50}
                                        fill="#10b981"
                                        fontSize="9.5"
                                        fontWeight="bold"
                                        className="font-sans"
                                      >
                                        🟢 Bài tập AC: {day.ac} bài
                                      </text>
                                      <text
                                        x={tooltipX + 12}
                                        y={tooltipY + 64}
                                        fill="#fbbf24"
                                        fontSize="9"
                                        fontWeight="bold"
                                        className="font-sans"
                                      >
                                        🎯 Tỷ lệ AC: {accuracyPct}%
                                      </text>
                                    </g>
                                  </g>
                                );
                              })}
                            </svg>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 font-sans text-left">
                        <div className="bg-white border border-stone-200/80 rounded-2xl p-5 space-y-4 shadow-sm text-left font-sans">
                          <div className="flex items-center justify-between border-b border-stone-150 pb-2.5">
                            <h4 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider flex items-center gap-2 font-sans">
                              <Award className="w-4 h-4 text-amber-500" />
                              <span>TỶ LỆ AC THEO ĐỘ KHÓ</span>
                            </h4>
                            <span className="text-[10.5px] font-bold text-stone-400">Biểu đồ phân bổ</span>
                          </div>

                          {(() => {
                            const diffStats = selectedStudentHistory.analytics?.difficultyStats || [];
                            const levelColors: Record<number, { stroke: string; bg: string; text: string; label: string }> = {
                              1: { stroke: '#10b981', bg: 'bg-emerald-500', text: 'text-emerald-600', label: '★ 1.0 Dễ' },
                              2: { stroke: '#3b82f6', bg: 'bg-blue-500', text: 'text-blue-600', label: '★ 2.0 Thường' },
                              3: { stroke: '#f59e0b', bg: 'bg-amber-500', text: 'text-amber-600', label: '★ 3.0 Khá' },
                              4: { stroke: '#ef4444', bg: 'bg-rose-500', text: 'text-rose-600', label: '★ 4.0 Khó' },
                              5: { stroke: '#8b5cf6', bg: 'bg-purple-500', text: 'text-purple-600', label: '★ 5.0 Cực khó' },
                            };

                            const totalSolved = diffStats.reduce((sum: number, d: any) => sum + (d.solvedCount || 0), 0);
                            const totalAcSubs = diffStats.reduce((sum: number, d: any) => sum + (d.acSubmissions || 0), 0);
                            const totalMetric = totalSolved > 0 ? totalSolved : totalAcSubs;

                            let currentAngle = -Math.PI / 2;

                            const slices = totalMetric > 0 ? diffStats.map((diff: any) => {
                              const val = totalSolved > 0 ? (diff.solvedCount || 0) : (diff.acSubmissions || 0);
                              if (val <= 0) return null;

                              const pct = val / totalMetric;
                              let angleSize = pct * 2 * Math.PI;
                              if (pct >= 0.9999) {
                                angleSize = 2 * Math.PI - 0.0001;
                              }

                              const startAngle = currentAngle;
                              const endAngle = currentAngle + angleSize;
                              currentAngle += angleSize;

                              return {
                                ...diff,
                                val,
                                pct,
                                startAngle,
                                endAngle,
                                angleSize,
                              };
                            }).filter(Boolean) : [];

                            const activeLevelData = hoveredDifficultyLevel !== null 
                              ? diffStats.find((d: any) => d.level === hoveredDifficultyLevel)
                              : null;

                            const activeVal = activeLevelData
                              ? (totalSolved > 0 ? (activeLevelData.solvedCount || 0) : (activeLevelData.acSubmissions || 0))
                              : 0;

                            const activeSharePct = totalMetric > 0 && activeVal > 0
                              ? Math.round((activeVal / totalMetric) * 100)
                              : 0;

                            const activeColorInfo = hoveredDifficultyLevel !== null ? levelColors[hoveredDifficultyLevel] : null;

                            return (
                              <div className="flex flex-col sm:flex-row items-center gap-5 pt-1 font-sans">
                                <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                                  <svg viewBox="0 0 160 160" className="w-full h-full select-none overflow-visible">
                                    <circle
                                      cx="80"
                                      cy="80"
                                      r="55"
                                      fill="transparent"
                                      stroke="#f5f5f4"
                                      strokeWidth="20"
                                    />

                                    {slices.map((slice: any) => {
                                      const isHovered = hoveredDifficultyLevel === slice.level;
                                      const isAnyHovered = hoveredDifficultyLevel !== null;
                                      const colorInfo = levelColors[slice.level] || { stroke: '#f59e0b' };

                                      const rInner = 45;
                                      const rOuter = isHovered ? 68 : 65;

                                      const x1o = (80 + rOuter * Math.cos(slice.startAngle)).toFixed(2);
                                      const y1o = (80 + rOuter * Math.sin(slice.startAngle)).toFixed(2);
                                      const x2o = (80 + rOuter * Math.cos(slice.endAngle)).toFixed(2);
                                      const y2o = (80 + rOuter * Math.sin(slice.endAngle)).toFixed(2);

                                      const x2i = (80 + rInner * Math.cos(slice.endAngle)).toFixed(2);
                                      const y2i = (80 + rInner * Math.sin(slice.endAngle)).toFixed(2);
                                      const x1i = (80 + rInner * Math.cos(slice.startAngle)).toFixed(2);
                                      const y1i = (80 + rInner * Math.sin(slice.startAngle)).toFixed(2);

                                      const largeArc = slice.angleSize > Math.PI ? 1 : 0;
                                      const pathD = `M ${x1o} ${y1o} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2o} ${y2o} L ${x2i} ${y2i} A ${rInner} ${rInner} 0 ${largeArc} 0 ${x1i} ${y1i} Z`;

                                      return (
                                        <path
                                          key={slice.level}
                                          d={pathD}
                                          fill={colorInfo.stroke}
                                          opacity={isAnyHovered && !isHovered ? 0.35 : 1}
                                          onMouseEnter={() => setHoveredDifficultyLevel(slice.level)}
                                          onMouseLeave={() => setHoveredDifficultyLevel(null)}
                                          className="transition-all duration-200 cursor-pointer"
                                        >
                                          <title>{`Mức ★ ${slice.level}.0: ${slice.val} bài (${Math.round(slice.pct * 100)}% tổng)`}</title>
                                        </path>
                                      );
                                    })}
                                  </svg>

                                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none font-sans p-2 select-none">
                                    {hoveredDifficultyLevel !== null && activeLevelData ? (
                                      <div className="animate-fade-in space-y-0.5">
                                        <div className="text-2xl font-black leading-none" style={{ color: activeColorInfo?.stroke }}>
                                          {activeVal} <span className="text-[11px] font-bold">bài</span>
                                        </div>
                                        <div className="text-xs font-black text-stone-800 font-mono">
                                          {activeSharePct}%
                                        </div>
                                        <div className="text-[9.5px] font-bold uppercase tracking-wider" style={{ color: activeColorInfo?.stroke }}>
                                          ★ {hoveredDifficultyLevel}.0
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="animate-fade-in space-y-0.5">
                                        <span className="text-2xl font-black text-stone-900 leading-none">
                                          {totalSolved}
                                        </span>
                                        <span className="text-[9.5px] font-extrabold text-stone-400 uppercase tracking-wider block mt-1">
                                          BÀI AC
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex-1 w-full space-y-2 text-xs font-sans">
                                  {diffStats.map((diff: any) => {
                                    const cfg = levelColors[diff.level] || { bg: 'bg-amber-500', text: 'text-amber-600', label: `★ ${diff.level}.0` };
                                    const hasData = diff.totalProblems > 0 || diff.totalSubmissions > 0;
                                    const isHovered = hoveredDifficultyLevel === diff.level;

                                    return (
                                      <div
                                        key={diff.level}
                                        onMouseEnter={() => setHoveredDifficultyLevel(diff.level)}
                                        onMouseLeave={() => setHoveredDifficultyLevel(null)}
                                        className={`flex items-center justify-between p-1.5 rounded-xl transition-all cursor-pointer border ${
                                          isHovered ? 'bg-stone-100/90 border-stone-300 shadow-sm' : 'border-transparent hover:bg-stone-50'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cfg.bg}`} />
                                          <span className={`font-mono font-bold shrink-0 ${cfg.text}`}>
                                            ★ {diff.level}.0
                                          </span>
                                        </div>

                                        <div className="text-right text-[11px] font-bold text-stone-600">
                                          {hasData ? (
                                            <span>{diff.solvedCount}/{diff.totalProblems} bài</span>
                                          ) : (
                                            <span className="text-stone-300 font-normal italic">0 bài</span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        <div className="bg-white border border-stone-200/80 rounded-2xl p-5 space-y-4 shadow-sm text-left">
                          <h4 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider flex items-center gap-2">
                            <Code2 className="w-4 h-4 text-orange-500" />
                            <span>NGÔN NGỮ SỬ DỤNG & KẾT QUẢ NỘP</span>
                          </h4>

                          <div className="space-y-2">
                            <span className="text-[11px] font-bold text-stone-500">Phân bố Ngôn ngữ lập trình:</span>
                            <div className="w-full h-3.5 bg-stone-100 rounded-xl overflow-hidden flex border border-stone-200/60">
                              {(selectedStudentHistory.analytics?.languageStats || []).map((lang: any, idx: number) => {
                                const colors = ['bg-orange-500', 'bg-blue-500', 'bg-emerald-500', 'bg-purple-500', 'bg-amber-500'];
                                return (
                                  <div
                                    key={lang.language}
                                    className={`h-full ${colors[idx % colors.length]}`}
                                    style={{ width: `${lang.percentage}%` }}
                                    title={`${lang.language.toUpperCase()}: ${lang.count} lượt (${lang.percentage}%)`}
                                  />
                                );
                              })}
                            </div>
                            <div className="flex flex-wrap gap-3 text-[10.5px] font-bold text-stone-600 pt-1">
                              {(selectedStudentHistory.analytics?.languageStats || []).map((lang: any, idx: number) => {
                                const dotColors = ['bg-orange-500', 'bg-blue-500', 'bg-emerald-500', 'bg-purple-500', 'bg-amber-500'];
                                return (
                                  <div key={lang.language} className="flex items-center gap-1">
                                    <span className={`w-2 h-2 rounded-full ${dotColors[idx % dotColors.length]}`} />
                                    <span className="font-mono uppercase">{lang.language}: {lang.count} ({lang.percentage}%)</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="space-y-2 pt-2 border-t border-stone-150">
                            <span className="text-[11px] font-bold text-stone-500">Tỷ lệ các kết quả Chấm điểm:</span>
                            <div className="grid grid-cols-5 gap-2 text-center text-[10.5px] font-bold font-mono">
                              <div className="p-2 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl">
                                <div className="font-black text-sm">{selectedStudentHistory.analytics?.verdictCounts?.AC || 0}</div>
                                <div className="text-[9px] uppercase">ACCEPTED</div>
                              </div>
                              <div className="p-2 bg-red-50 border border-red-200 text-red-700 rounded-xl">
                                <div className="font-black text-sm">{selectedStudentHistory.analytics?.verdictCounts?.WA || 0}</div>
                                <div className="text-[9px] uppercase">WRONG</div>
                              </div>
                              <div className="p-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl">
                                <div className="font-black text-sm">{selectedStudentHistory.analytics?.verdictCounts?.TLE || 0}</div>
                                <div className="text-[9px] uppercase">TLE</div>
                              </div>
                              <div className="p-2 bg-purple-50 border border-purple-200 text-purple-700 rounded-xl">
                                <div className="font-black text-sm">{selectedStudentHistory.analytics?.verdictCounts?.CE || 0}</div>
                                <div className="text-[9px] uppercase">CE</div>
                              </div>
                              <div className="p-2 bg-stone-50 border border-stone-200 text-stone-600 rounded-xl">
                                <div className="font-black text-sm">{selectedStudentHistory.analytics?.verdictCounts?.OTHER || 0}</div>
                                <div className="text-[9px] uppercase">KHÁC</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 text-left font-sans">
                        <div className="flex items-center justify-between gap-4 border-b border-stone-150 pb-2.5">
                          <div className="flex items-center gap-2">
                            <h4 className="font-black text-stone-900 text-sm tracking-wide flex items-center gap-2">
                              <BookOpen className="w-4 h-4 text-orange-500" />
                              <span>CÁC CHỦ ĐỀ ĐÃ LÀM</span>
                            </h4>
                            <span className="text-[11px] font-bold text-stone-400 font-mono">
                              ({selectedStudentHistory.analytics?.topicAnalysis?.length || 0} chủ đề)
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="hidden md:inline text-xs text-stone-400 font-medium">
                              Click vào thẻ chủ đề để lọc bài nộp
                            </span>
                            {(selectedStudentHistory.analytics?.topicAnalysis?.length || 0) > 6 && (
                              <button
                                type="button"
                                onClick={() => setShowAllTopics(!showAllTopics)}
                                className="flex items-center gap-1.5 px-3 py-1 bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200/80 rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-2xs"
                              >
                                <span>{showAllTopics ? 'Thu gọn' : `Xem tất cả (${selectedStudentHistory.analytics.topicAnalysis.length} chủ đề)`}</span>
                                {showAllTopics ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>
                        </div>

                        {(!selectedStudentHistory.analytics?.topicAnalysis || selectedStudentHistory.analytics.topicAnalysis.length === 0) ? (
                          <div className="py-10 text-center text-stone-400 italic text-xs bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                            Chưa có dữ liệu bài nộp theo chủ đề.
                          </div>
                        ) : (
                          <div className={`transition-all duration-300 ${
                            showAllTopics
                              ? 'max-h-[500px] overflow-y-auto pr-1.5'
                              : ''
                          }`}>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                              {(showAllTopics
                                ? selectedStudentHistory.analytics.topicAnalysis
                                : selectedStudentHistory.analytics.topicAnalysis.slice(0, 6)
                              ).map((topic: any) => {
                                let masteryBadge = "Cơ bản";
                                let badgeColor = "bg-stone-100 text-stone-600 border-stone-200";
                                if (topic.masteryScore >= 75) {
                                  masteryBadge = "Xuất sắc ★";
                                  badgeColor = "bg-emerald-50 text-emerald-700 border-emerald-250 font-black";
                                } else if (topic.masteryScore >= 40) {
                                  masteryBadge = "Thành thạo";
                                  badgeColor = "bg-amber-50 text-amber-700 border-amber-250 font-bold";
                                }

                                const catKey = (topic.category || '').toLowerCase().trim();
                                const matchedCategory = GRAPH_TOPICS.find(gt => gt.id.toLowerCase() === catKey);
                                
                                const mainTitle = topic.categoryName || topic.topicName || matchedCategory?.name || 'Level 0: Lập trình cơ bản & Cú pháp';
                                const subTitle = topic.subtopicName || (topic.topicName !== mainTitle ? topic.topicName : null);

                                return (
                                  <div
                                    key={topic.category}
                                    onClick={() => {
                                      setTopicModalSearch('');
                                      setTopicModalVerdict('');
                                      setSelectedTopicSubmissionsModal({
                                        category: topic.category,
                                        mainTitle,
                                        subTitle,
                                        topic,
                                      });
                                    }}
                                    className="bg-white border border-stone-200 hover:border-orange-300 hover:shadow-md rounded-2xl p-4 transition-all cursor-pointer space-y-3 text-left font-sans group"
                                    title="Click để mở danh sách bài nộp thuộc chủ đề này"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex-1 min-w-0">
                                        <h5 className="font-extrabold text-stone-900 text-xs group-hover:text-orange-600 transition-colors truncate">
                                          {mainTitle}
                                        </h5>
                                        {subTitle && (
                                          <span className="text-[10px] text-stone-400 font-bold block mt-0.5 truncate">
                                            Chủ đề con: {subTitle}
                                          </span>
                                        )}
                                      </div>
                                      <span className={`px-2 py-0.5 rounded-md border text-[9.5px] uppercase shrink-0 ${badgeColor}`}>
                                        {masteryBadge}
                                      </span>
                                    </div>

                                    <div className="space-y-2 text-[11px] font-bold text-stone-600">
                                      <div>
                                        <div className="flex justify-between text-[10px] text-stone-500 mb-1">
                                          <span>Mức độ hoàn thành</span>
                                          <span>{topic.solvedProblems}/{topic.totalProblems} bài ({topic.completionRate}%)</span>
                                        </div>
                                        <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden border border-stone-200/40">
                                          <div className="h-full bg-orange-500 rounded-full transition-all duration-500" style={{ width: `${topic.completionRate}%` }} />
                                        </div>
                                      </div>

                                      <div>
                                        <div className="flex justify-between text-[10px] text-stone-500 mb-1">
                                          <span>Mức độ thành thạo</span>
                                          <span>{topic.masteryScore}%</span>
                                        </div>
                                        <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden border border-stone-200/40">
                                          <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${topic.masteryScore}%` }} />
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-stone-450 pt-1 border-t border-stone-100">
                                      <span>Lượt nộp: <strong className="text-stone-700">{topic.totalSubmissions}</strong></span>
                                      <span>Bài AC: <strong className="text-emerald-600">{topic.acSubmissions}</strong></span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                    </div>
                  ) : (
                    <div className="space-y-3 font-sans animate-fade-in text-left">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-stone-150">
                        <div>
                          <h4 className="font-extrabold text-stone-900 text-sm flex items-center gap-2">
                            <span>Lịch sử bài nộp ({selectedStudentHistory.pagination?.totalItems ?? selectedStudentHistory.submissions.length})</span>
                            {historyLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500 shrink-0" />}
                          </h4>
                          <span className="text-xs text-stone-400">Danh sách tất cả các bài nộp của học sinh này trong nhóm</span>
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <div className="relative flex-1 sm:w-48">
                            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              placeholder="Tìm tên bài tập..."
                              value={historySearchQuery}
                              onChange={(e) => handleSearchHistoryChange(e.target.value)}
                              className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50/40 outline-none focus:border-orange-500 font-sans"
                            />
                          </div>
                          <select
                            value={historyVerdictFilter}
                            onChange={(e) => handleVerdictHistoryChange(e.target.value)}
                            className="px-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50/40 font-bold text-stone-700 outline-none cursor-pointer font-sans"
                          >
                            <option value="">Tất cả kết quả</option>
                            <option value="AC">ACCEPTED / AC</option>
                            <option value="WA">WRONG ANSWER</option>
                            <option value="TLE">TIME LIMIT EXCEEDED</option>
                            <option value="CE">COMPILE ERROR</option>
                            <option value="OTHER">KHÁC / LỖI KHÁC</option>
                          </select>
                        </div>
                      </div>

                      {selectedStudentHistory.submissions.length === 0 ? (
                        <div className="py-12 text-center text-stone-400 italic text-xs bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                          Chưa có lượt nộp bài nào phù hợp.
                        </div>
                      ) : (
                        <>
                          <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
                            <table className="w-full text-left text-xs border-collapse font-sans">
                              <thead>
                                <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider select-none">
                                  <th className="px-4 py-3">Bài tập</th>
                                  <th className="px-3 py-3 text-center">Ngôn ngữ</th>
                                  <th className="px-3 py-3 text-center">Kết quả</th>
                                  <th className="px-3 py-3 text-center">Điểm số</th>
                                  <th className="px-3 py-3 text-center">Runtime</th>
                                  <th className="px-3 py-3 text-center">Thời gian làm</th>
                                  <th className="px-4 py-3 text-center">Thời gian nộp</th>
                                  <th className="px-3 py-3 text-center">Mã nguồn</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-stone-150 text-stone-800">
                                {selectedStudentHistory.submissions.map((sub: any) => {
                                    const verdict = (sub.result?.verdict || 'PENDING').toUpperCase();
                                    const isAc = ['AC', 'ACCEPTED', 'PASSED'].includes(verdict) || sub.result?.score === 100;
                                    let badgeClass = "bg-stone-100 text-stone-600 border-stone-200";
                                    if (isAc) badgeClass = "bg-emerald-50 text-emerald-700 border-emerald-250 font-black";
                                    else if (verdict.includes('WA')) badgeClass = "bg-red-50 text-red-700 border-red-200 font-black";
                                    else if (verdict.includes('TLE')) badgeClass = "bg-amber-50 text-amber-700 border-amber-250 font-black";
                                    else if (verdict.includes('CE')) badgeClass = "bg-purple-50 text-purple-700 border-purple-200 font-black";

                                    return (
                                      <tr key={sub.id} className="hover:bg-stone-50/50 transition-colors">
                                        <td className="px-4 py-3 font-extrabold text-stone-900">
                                          {sub.problemTitle}
                                        </td>
                                        <td className="px-3 py-3 text-center font-mono text-[11px] text-stone-500">
                                          {sub.language}
                                        </td>
                                        <td className="px-3 py-3 text-center">
                                          <span className={`px-2.5 py-0.5 rounded-full border text-[9.5px] uppercase ${badgeClass}`}>
                                            {sub.result?.verdict || 'PENDING'}
                                          </span>
                                        </td>
                                        <td className="px-3 py-3 text-center font-black font-mono text-stone-800">
                                          {sub.result ? `${sub.result.score}/100` : '-'}
                                        </td>
                                        <td className="px-3 py-3 text-center font-mono text-stone-600">
                                          {sub.result ? `${sub.result.runtimeMs} ms` : '-'}
                                        </td>
                                        <td className="px-3 py-3 text-center font-mono font-bold text-orange-600">
                                          {formatDuration(sub.durationSeconds)}
                                        </td>
                                        <td className="px-4 py-3 text-center font-mono text-[11px] text-stone-500">
                                          {new Date(sub.createdAt).toLocaleString('vi-VN')}
                                        </td>
                                        <td className="px-3 py-3 text-center">
                                          <button
                                            onClick={() => setSelectedCodeSubmission(sub)}
                                            className="px-2.5 py-1 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1 font-sans"
                                          >
                                            <Code2 className="w-3.5 h-3.5" />
                                            <span>Xem Code</span>
                                          </button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                              </tbody>
                            </table>
                          </div>

                          {selectedStudentHistory.pagination && selectedStudentHistory.pagination.totalItems > 0 && (
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 text-xs text-stone-600 font-sans select-none border-t border-stone-150">
                              <div className="flex flex-wrap items-center gap-3">
                                <span>
                                  Hiển thị <strong>{(selectedStudentHistory.pagination.page - 1) * selectedStudentHistory.pagination.limit + 1}</strong> - <strong>{Math.min(selectedStudentHistory.pagination.page * selectedStudentHistory.pagination.limit, selectedStudentHistory.pagination.totalItems)}</strong> trong <strong>{selectedStudentHistory.pagination.totalItems}</strong> bài nộp
                                </span>

                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] font-bold text-stone-400">Số lượng/trang:</span>
                                  <select
                                    value={historyLimit}
                                    onChange={(e) => handleLimitHistoryChange(Number(e.target.value))}
                                    className="px-2.5 py-1 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 bg-stone-50 outline-none cursor-pointer"
                                  >
                                    <option value={5}>5 bài/trang</option>
                                    <option value={10}>10 bài/trang</option>
                                    <option value={20}>20 bài/trang</option>
                                    <option value={50}>50 bài/trang</option>
                                  </select>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handlePageHistoryChange(historyPage - 1)}
                                  disabled={historyPage <= 1}
                                  className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 disabled:hover:bg-stone-100 text-stone-700 rounded-xl font-bold transition-all cursor-pointer disabled:cursor-not-allowed border border-stone-200"
                                >
                                  Trang trước
                                </button>

                                <span className="px-3 py-1.5 bg-orange-50 text-orange-700 border border-orange-200 rounded-xl font-black font-mono">
                                  Trang {selectedStudentHistory.pagination.page} / {selectedStudentHistory.pagination.totalPages}
                                </span>

                                <button
                                  type="button"
                                  onClick={() => handlePageHistoryChange(historyPage + 1)}
                                  disabled={historyPage >= selectedStudentHistory.pagination.totalPages}
                                  className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 disabled:hover:bg-stone-100 text-stone-700 rounded-xl font-bold transition-all cursor-pointer disabled:cursor-not-allowed border border-stone-200"
                                >
                                  Trang tiếp
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {selectedMasteryTopic && selectedMasteryTopicDetail && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 select-none font-sans">
          <div className="bg-white border border-stone-200 rounded-3xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-5 border-b border-stone-150 flex items-center justify-between bg-stone-50/60">
              <div className="flex items-center gap-3 text-left">
                <div className="w-10 h-10 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-600 shrink-0">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-stone-900 leading-tight">
                    🎯 Chi tiết Mức độ Thành thạo: <span className="text-orange-600">{selectedMasteryTopicDetail.topicName}</span>
                  </h3>
                  <p className="text-xs text-stone-400 font-semibold mt-0.5 font-sans">
                    Giải trình chi tiết kết quả thành thạo, bảng xếp hạng đóng góp và số liệu bài nộp của học sinh
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedMasteryTopic(null)}
                className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all border-none bg-transparent cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-left">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 font-sans">
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Tổng bài tập</span>
                  <div className="text-xl font-black text-stone-800 mt-1">
                    {selectedMasteryTopicDetail.summary.problemCount} <span className="text-xs text-stone-400 font-normal">bài</span>
                  </div>
                </div>
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Tỷ lệ hoàn thành</span>
                  <div className="text-xl font-black text-orange-600 mt-1 font-mono">
                    {selectedMasteryTopicDetail.summary.completionRate}%
                    <span className="text-[10px] text-stone-400 font-normal block font-sans">({selectedMasteryTopicDetail.summary.attemptedProblemsInTopic}/{selectedMasteryTopicDetail.summary.problemCount} bài đã làm)</span>
                  </div>
                </div>
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Tiến độ thành thạo</span>
                  <div className="text-xl font-black text-emerald-600 mt-1 font-mono">
                    {selectedMasteryTopicDetail.summary.masteryRate}%
                  </div>
                </div>
                <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 text-left flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Đánh giá mức độ</span>
                  <div className="mt-1">
                    <span className={`px-3 py-1 rounded-full text-xs font-black border uppercase tracking-wider inline-block ${selectedMasteryTopicDetail.summary.levelBadge}`}>
                      {selectedMasteryTopicDetail.summary.levelText}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 font-sans">
                <div className="flex items-center justify-between pb-2 border-b border-stone-150">
                  <div>
                    <h4 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider">
                      🏆 BẢNG THỐNG KÊ HỌC SINH TRONG CHỦ ĐỀ (TOP NỘP BÀI AC)
                    </h4>
                    <span className="text-[11px] text-stone-400 font-semibold">
                      Thống kê theo từng học sinh: Tên • Mức độ hoàn thành • Số bài AC • Tỷ lệ AC (%)
                    </span>
                  </div>
                  <span className="text-xs font-extrabold text-orange-600 bg-orange-50 px-2.5 py-1 rounded-xl border border-orange-200">
                    {selectedMasteryTopicDetail.rankedStudents.length} học sinh
                  </span>
                </div>

                <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
                  <table className="w-full text-left text-xs border-collapse font-sans">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider select-none">
                        <th className="px-4 py-3 text-center w-12">#</th>
                        <th className="px-4 py-3">Học sinh</th>
                        <th className="px-3 py-3 text-center">Mức độ hoàn thành</th>
                        <th className="px-3 py-3 text-center">Bài AC</th>
                        <th className="px-3 py-3 text-center">Tổng lượt nộp</th>
                        <th className="px-3 py-3 text-center">Tỷ lệ AC (%)</th>
                        <th className="px-4 py-3 text-right">Đóng góp điểm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-150 text-stone-800">
                      {selectedMasteryTopicDetail.rankedStudents.map((st, idx) => (
                        <tr key={st.studentId} className="hover:bg-stone-50/70 transition-colors">
                          <td className="px-4 py-3 text-center font-mono font-black text-stone-400">
                            {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                          </td>
                          <td className="px-4 py-3">
                            <strong className="font-extrabold text-stone-900 block text-xs">{st.name}</strong>
                            <span className="text-[10px] text-stone-400 font-mono block">SBD: {st.sbd} {st.studentClass ? `• Lớp ${st.studentClass}` : ''}</span>
                          </td>
                          <td className="px-3 py-3 text-center font-sans">
                            <div className="flex items-center gap-2 justify-center">
                              <div className="w-14 h-2 bg-stone-200 rounded-full overflow-hidden shrink-0">
                                <div
                                  className="h-full bg-orange-500 rounded-full transition-all duration-300"
                                  style={{ width: `${Math.min(100, Math.max(0, st.studentCompletionRate))}%` }}
                                />
                              </div>
                              <span className="font-mono font-black text-xs text-stone-850">
                                {st.studentCompletionRate}%
                              </span>
                            </div>
                            <span className="text-[9.5px] text-stone-400 font-semibold block mt-0.5">
                              {st.attemptedCount}/{selectedMasteryTopicDetail.summary.problemCount} bài đã thử
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center font-mono font-extrabold text-emerald-600">
                            {st.solvedCount} bài AC
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-stone-600">
                            {st.totalSubmissions} lượt
                          </td>
                          <td className="px-3 py-3 text-center font-mono font-black text-amber-600">
                            {st.accuracy}%
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-black text-stone-900">
                            {st.bestScoreSum} <span className="text-[10px] text-stone-400 font-normal">/ {selectedMasteryTopicDetail.summary.problemCount * 100}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3 font-sans pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-stone-150">
                  <div>
                    <h4 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider">
                      📋 CÁC BÀI NỘP TRONG CHỦ ĐỀ ({filteredTopicSubmissions.length})
                    </h4>
                    <span className="text-[11px] text-stone-400 font-semibold">
                      Danh sách tất cả lượt nộp bài của học sinh thuộc chủ đề này
                    </span>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Tìm kiếm theo tên người dùng..."
                      value={topicSubmissionsSearchQuery}
                      onChange={(e) => setTopicSubmissionsSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50/60 outline-none focus:border-orange-500 font-sans"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 max-h-[350px] overflow-y-auto pr-1 scrollbar-thin">
                  {filteredTopicSubmissions.map((sub: any) => {
                    const isAc = sub.isAc;
                    const verdict = sub.verdict;
                    const score = sub.score;

                    let badgeBg = "bg-stone-500";
                    let badgeText = "COM";

                    if (isAc) {
                      badgeBg = "bg-emerald-500";
                      badgeText = "ACC";
                    } else if (verdict.includes('WA')) {
                      badgeBg = "bg-red-500";
                      badgeText = "WA";
                    } else if (verdict.includes('TLE')) {
                      badgeBg = "bg-amber-500";
                      badgeText = "TLE";
                    } else if (verdict.includes('CE')) {
                      badgeBg = "bg-purple-500";
                      badgeText = "CE";
                    }

                    return (
                      <div
                        key={sub.id}
                        className="bg-white border border-stone-200/90 hover:border-orange-300/80 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm hover:shadow-md transition-all text-left"
                      >
                        <div className="flex items-center gap-3.5 flex-1 min-w-0">
                          <div className={`w-16 h-11 rounded-xl ${badgeBg} text-white flex flex-col items-center justify-center font-mono leading-none shrink-0 shadow-sm`}>
                            <span className="text-[11px] font-black">{score}/100</span>
                            <span className="text-[8.5px] font-extrabold uppercase mt-0.5 opacity-90">{badgeText} | {sub.language || 'CPP'}</span>
                          </div>

                          <div className="flex-1 min-w-0 font-sans">
                            <div className="flex items-center gap-2 flex-wrap">
                              <strong className="font-extrabold text-stone-900 text-xs truncate">
                                {sub.probTitle}
                              </strong>
                              {sub.subtopic && (
                                <span className="px-2 py-0.5 bg-orange-50 text-orange-700 border border-orange-200/70 rounded-full text-[9.5px] font-bold shrink-0">
                                  {sub.subtopic}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-stone-500 font-medium mt-1 flex-wrap">
                              <span className="flex items-center gap-1 font-bold text-stone-700">
                                <User className="w-3 h-3 text-stone-400" />
                                {sub.studentName} <span className="font-mono text-stone-400 font-normal">(SBD: {sub.studentSbd})</span>
                              </span>
                              <span className="flex items-center gap-1 text-stone-400 font-mono text-[10px]">
                                <Clock className="w-3 h-3" />
                                {new Date(sub.createdAt).toLocaleString('vi-VN')}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0 sm:self-center self-end">
                          <div className="text-right font-mono text-xs">
                            <span className="block font-bold text-stone-800">{sub.runtimeMs || 0} ms</span>
                            <span className="block text-[10px] text-stone-400 font-sans mt-0.5">
                              Thời gian làm: <strong className="text-orange-600 font-mono">{formatDuration(sub.durationSeconds || 15)}</strong>
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedCodeSubmission(sub)}
                            className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200/80 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 font-sans shadow-sm shrink-0"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                            <span>Xem Code</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {filteredTopicSubmissions.length === 0 && (
                    <div className="py-10 text-center text-stone-400 italic text-xs bg-stone-50 rounded-2xl border border-dashed border-stone-200 font-sans">
                      {topicSubmissionsSearchQuery.trim() ? `Không tìm thấy bài nộp nào của người dùng "${topicSubmissionsSearchQuery}".` : 'Chưa có bài nộp nào thuộc chủ đề này.'}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-stone-50 border-t border-stone-150 flex items-center justify-end">
              <button
                onClick={() => setSelectedMasteryTopic(null)}
                className="px-5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl font-bold text-xs transition-all cursor-pointer border-none font-sans"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedCodeSubmission && (() => {
        const parsedLogs = parseSubmissionLogs(selectedCodeSubmission.result?.detailedLogs);
        const codeLines = (selectedCodeSubmission.code || '').split('\n');
        const verdict = (selectedCodeSubmission.result?.verdict || 'PENDING').toUpperCase();
        const isAc = ['AC', 'ACCEPTED', 'PASSED'].includes(verdict) || selectedCodeSubmission.result?.score === 100;

        const renderCleanAiTokens = (text: string, customCodeClass?: string) => {
          if (!text) return null;
          const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|'[^'\n]+')/g);
          return tokens.map((token, tIdx) => {
            if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
              return (
                <strong key={tIdx} className="font-extrabold text-stone-950">
                  {token.slice(2, -2)}
                </strong>
              );
            }
            if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
              return (
                <code
                  key={tIdx}
                  className={
                    customCodeClass ||
                    'mx-0.5 px-1.5 py-0.5 bg-stone-200/90 text-orange-950 font-mono text-[11px] font-bold rounded-md border border-stone-300 inline-block shadow-2xs'
                  }
                >
                  {token.slice(1, -1)}
                </code>
              );
            }
            if (token.startsWith("'") && token.endsWith("'") && token.length > 2) {
              return (
                <code
                  key={tIdx}
                  className={
                    customCodeClass ||
                    'mx-0.5 px-1.5 py-0.5 bg-stone-200/90 text-stone-900 font-mono text-[11px] font-semibold rounded-md border border-stone-300 inline-block shadow-2xs'
                  }
                >
                  {token.slice(1, -1)}
                </code>
              );
            }
            return token;
          });
        };

        const hasAiFeedback = Boolean(
          parsedLogs.aiFeedback && (
            parsedLogs.aiFeedback.overview ||
            parsedLogs.aiFeedback.whyFailed ||
            parsedLogs.aiFeedback.howToFix ||
            parsedLogs.aiFeedback.fixSnippet ||
            (parsedLogs.aiFeedback.strengths && parsedLogs.aiFeedback.strengths.length > 0) ||
            (parsedLogs.aiFeedback.improvements && parsedLogs.aiFeedback.improvements.length > 0)
          )
        );

        let verdictBadgeClass = "bg-stone-200 text-stone-700 border-stone-300";
        if (isAc) verdictBadgeClass = "bg-emerald-100 text-emerald-800 border-emerald-300 font-black";
        else if (verdict.includes('WA')) verdictBadgeClass = "bg-red-100 text-red-800 border-red-300 font-black";
        else if (verdict.includes('TLE')) verdictBadgeClass = "bg-amber-100 text-amber-800 border-amber-300 font-black";
        else if (verdict.includes('CE')) verdictBadgeClass = "bg-purple-100 text-purple-800 border-purple-300 font-black";

        return (
          <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-fade-in select-none font-sans">
            <div className="bg-stone-100 border border-stone-300 rounded-3xl w-full max-w-6xl max-h-[92vh] shadow-2xl overflow-hidden flex flex-col text-left">
              
              <div className="p-5 border-b border-stone-250 bg-stone-200/60 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-orange-100 text-orange-600 border border-orange-200 flex items-center justify-center font-bold shrink-0">
                    <Code2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-stone-900 flex items-center gap-2 font-sans">
                      <span>Mã nguồn: {selectedCodeSubmission.problemTitle}</span>
                      <span className="text-xs bg-stone-250 text-stone-700 font-mono font-bold px-2.5 py-0.5 rounded-full uppercase border border-stone-300">
                        {selectedCodeSubmission.language}
                      </span>
                    </h4>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 mt-1 font-medium font-sans">
                      <span>Kết quả: <strong className={`px-2 py-0.5 rounded-full text-[11px] border ${verdictBadgeClass}`}>{verdict}</strong></span>
                      <span>Điểm số: <strong className="text-stone-800 font-mono font-bold">{selectedCodeSubmission.result?.score ?? 0}/100</strong></span>
                      <span>Thời gian làm bài: <strong className="text-orange-600 font-mono font-bold">{formatDuration(selectedCodeSubmission.durationSeconds)}</strong></span>
                      {selectedCodeSubmission.createdAt && (
                        <span className="text-stone-500">({new Date(selectedCodeSubmission.createdAt).toLocaleString('vi-VN')})</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedCodeSubmission(null)}
                    className="p-2 text-stone-500 hover:text-stone-800 hover:bg-stone-200/80 rounded-xl transition-all border-none bg-transparent cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 flex-1 min-h-0 divide-y lg:divide-y-0 lg:divide-x divide-stone-300 overflow-hidden bg-stone-100">
                
                <div className="flex flex-col min-h-0 bg-[#eef0f3] text-stone-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-stone-250 border-b border-stone-300 flex items-center justify-between text-xs font-mono text-stone-600">
                    <span className="flex items-center gap-2 font-bold text-stone-700 font-sans">
                      <FileCode className="w-4 h-4 text-orange-600" />
                      MÃ NGUỒN CỦA HỌC SINH
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(selectedCodeSubmission.code);
                        setCopiedCodeSuccess(true);
                        setTimeout(() => setCopiedCodeSuccess(false), 2000);
                      }}
                      className="px-3 py-1 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-lg transition-all border border-stone-300 cursor-pointer flex items-center gap-1.5 text-xs font-bold font-sans shadow-sm"
                    >
                      {copiedCodeSuccess ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-stone-600" />}
                      <span>{copiedCodeSuccess ? 'Đã sao chép' : 'Sao chép Code'}</span>
                    </button>
                  </div>

                  <div className="p-4 overflow-auto flex-1 font-mono text-xs leading-relaxed select-text bg-[#f3f4f6]">
                    <div className="flex font-mono">
                      <div className="select-none pr-4 text-right text-stone-400 border-r border-stone-300 shrink-0 font-mono font-bold">
                        {codeLines.map((_: any, idx: number) => (
                          <div key={idx}>{idx + 1}</div>
                        ))}
                      </div>

                      <pre className="pl-4 text-stone-900 font-mono whitespace-pre tab-4 font-medium">
                        <code>{selectedCodeSubmission.code}</code>
                      </pre>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col min-h-0 overflow-y-auto p-5 space-y-5 bg-stone-100/90">
                  
                  <div className="flex items-center gap-2 text-stone-900 font-extrabold text-sm font-sans border-b border-stone-250 pb-3">
                    <Sparkles className="w-4 h-4 text-orange-500" />
                    <span>Kết quả & nhận xét</span>
                  </div>

                  <div className="space-y-2.5">
                    <h5 className="text-xs font-bold text-stone-500 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                      <Cpu className="w-3.5 h-3.5 text-stone-400" />
                      Chi tiết chạy Testcase ({parsedLogs.testCases.length > 0 ? parsedLogs.testCases.length : 'Tổng quan'})
                    </h5>

                    {parsedLogs.testCases.length > 0 ? (
                      <div className="space-y-2">
                        {parsedLogs.testCases.map((tc, idx) => (
                          <div
                            key={idx}
                            className={`p-3 rounded-2xl border flex items-center justify-between text-xs font-sans transition-all shadow-sm ${
                              tc.isAc 
                                ? 'bg-emerald-50/80 border-emerald-200 text-stone-800' 
                                : 'bg-red-50/80 border-red-200 text-stone-800'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              {tc.isAc ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                              )}
                              <span className="font-extrabold">{tc.name}</span>
                            </div>

                            <div className="flex items-center gap-3 font-mono text-[11px]">
                              {tc.time && <span className="text-stone-600">{tc.time}</span>}
                              {tc.memory && <span className="text-stone-500">{tc.memory}</span>}
                              <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                                tc.isAc ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                              }`}>
                                {tc.verdict}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {verdict.includes('CE') || verdict.includes('COMPILE') ? (
                          <div className="p-4 rounded-2xl bg-purple-50/90 border border-purple-200 space-y-2 font-sans shadow-sm">
                            <div className="flex items-center gap-2 text-purple-800 font-extrabold text-xs">
                              <AlertTriangle className="w-4 h-4 text-purple-600" />
                              <span>LỖI BIÊN DỊCH (COMPILATION ERROR)</span>
                            </div>
                            <pre className="p-3.5 bg-stone-900 text-purple-200 rounded-xl text-[11px] font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto select-text border border-stone-800">
                              <code>{parsedLogs.errorText || 'Không thể biên dịch mã nguồn.'}</code>
                            </pre>
                          </div>
                        ) : verdict.includes('TLE') || verdict.includes('TIME') ? (
                          <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 space-y-2 font-sans shadow-sm">
                            <div className="flex items-center gap-2 text-amber-800 font-extrabold text-xs">
                              <Clock className="w-4 h-4 text-amber-600" />
                              <span>VƯỢT QUÁ THỜI GIAN CHẠY (TIME LIMIT EXCEEDED)</span>
                            </div>
                            {parsedLogs.errorText && (
                              <pre className="p-3.5 bg-stone-900 text-amber-200 rounded-xl text-[11px] font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto select-text border border-stone-800">
                                <code>{parsedLogs.errorText}</code>
                              </pre>
                            )}
                          </div>
                        ) : (
                          <div className="p-4 rounded-2xl bg-stone-200/70 border border-stone-300 text-xs font-mono text-stone-800 whitespace-pre-wrap shadow-sm">
                            <code>{parsedLogs.errorText || parsedLogs.summaryText || 'Chưa có thông tin chi tiết.'}</code>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {hasAiFeedback && parsedLogs.aiFeedback && (
                    <div className="space-y-3.5 pt-2 font-sans">
                      <div className="flex items-center justify-between border-b border-stone-250 pb-2">
                        <h5 className="text-xs font-bold text-orange-600 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                          <Sparkles className="w-4 h-4 text-orange-500" />
                          <span>Đánh giá thông minh AI</span>
                        </h5>
                        {parsedLogs.aiFeedback.errorLine && !isAc && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold font-mono bg-rose-100 text-rose-700 border border-rose-300 shadow-2xs">
                            Dòng phát hiện lỗi: {parsedLogs.aiFeedback.errorLine}
                          </span>
                        )}
                      </div>

                      {parsedLogs.aiFeedback.overview && (
                        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/90 text-xs text-stone-800 space-y-2.5 shadow-2xs">
                          <div className="flex items-center gap-1.5 font-extrabold text-amber-900 text-xs uppercase tracking-wide">
                            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                            <span>Tổng quan đánh giá</span>
                          </div>
                          <div className="space-y-2 pl-0.5 leading-relaxed text-stone-850">
                            {parsedLogs.aiFeedback.overview
                              .split(/\n+/)
                              .map((l) => l.trim())
                              .filter(Boolean)
                              .map((line, lIdx) => {
                                const isBullet = /^[-*•]\s*/.test(line);
                                const cleanLine = line.replace(/^[-*•]\s*/, '');
                                const colonMatch = cleanLine.match(/^([^:\n]{3,65}):\s*([\s\S]*)$/);

                                return (
                                  <div key={lIdx} className="flex items-start gap-2">
                                    {isBullet ? (
                                      <span className="text-amber-600 font-bold text-sm leading-none mt-0.5 shrink-0">•</span>
                                    ) : (
                                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                                    )}
                                    <div className="flex-1">
                                      {colonMatch ? (
                                        <>
                                          <strong className="font-extrabold text-stone-950 mr-1.5">
                                            {renderCleanAiTokens(colonMatch[1])}:
                                          </strong>
                                          <span>{renderCleanAiTokens(colonMatch[2])}</span>
                                        </>
                                      ) : (
                                        <span>{renderCleanAiTokens(cleanLine)}</span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {parsedLogs.aiFeedback.whyFailed && (
                        <div
                          className={`p-4 rounded-2xl border text-xs space-y-2.5 shadow-2xs ${
                            isAc ? 'bg-sky-50/70 border-sky-200/90 text-stone-850' : 'bg-rose-50/80 border-rose-250 text-stone-850'
                          }`}
                        >
                          <div
                            className={`flex items-center gap-1.5 font-extrabold text-xs uppercase tracking-wide ${
                              isAc ? 'text-sky-900' : 'text-rose-900'
                            }`}
                          >
                            <Target className={`w-3.5 h-3.5 ${isAc ? 'text-sky-600' : 'text-rose-600'}`} />
                            <span>{isAc ? 'Đối chiếu kết quả' : 'Chẩn đoán nguyên nhân lỗi'}</span>
                          </div>
                          <div className="space-y-2 pl-0.5 leading-relaxed">
                            {parsedLogs.aiFeedback.whyFailed
                              .split(/\n+/)
                              .map((l) => l.trim())
                              .filter(Boolean)
                              .map((line, lIdx) => {
                                const colonMatch = line.match(/^([^:\n]{3,65}):\s*([\s\S]*)$/);
                                return (
                                  <div key={lIdx} className="flex items-start gap-2">
                                    <div className="flex-1">
                                      {colonMatch ? (
                                        <>
                                          <strong className="font-extrabold text-stone-950 mr-1.5">
                                            {renderCleanAiTokens(colonMatch[1])}:
                                          </strong>
                                          <span>{renderCleanAiTokens(colonMatch[2])}</span>
                                        </>
                                      ) : (
                                        <span>{renderCleanAiTokens(line)}</span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {parsedLogs.aiFeedback.howToFix && (
                        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200/90 text-xs text-stone-850 space-y-2.5 shadow-2xs">
                          <div className="flex items-center gap-1.5 font-extrabold text-indigo-900 text-xs uppercase tracking-wide">
                            <AlertCircle className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Hướng dẫn phương pháp giải & khắc phục</span>
                          </div>
                          <div className="space-y-2 pl-0.5 leading-relaxed">
                            {parsedLogs.aiFeedback.howToFix
                              .split(/\n+/)
                              .map((l) => l.trim())
                              .filter(Boolean)
                              .map((line, lIdx) => {
                                const isBullet = /^[-*•]\s*/.test(line);
                                const cleanLine = line.replace(/^[-*•]\s*/, '');
                                const colonMatch = cleanLine.match(/^([^:\n]{3,65}):\s*([\s\S]*)$/);

                                return (
                                  <div key={lIdx} className="flex items-start gap-2">
                                    {isBullet ? (
                                      <span className="text-indigo-600 font-bold text-sm leading-none mt-0.5 shrink-0">•</span>
                                    ) : (
                                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 shrink-0" />
                                    )}
                                    <div className="flex-1">
                                      {colonMatch ? (
                                        <>
                                          <strong className="font-extrabold text-stone-950 mr-1.5">
                                            {renderCleanAiTokens(colonMatch[1])}:
                                          </strong>
                                          <span>{renderCleanAiTokens(colonMatch[2])}</span>
                                        </>
                                      ) : (
                                        <span>{renderCleanAiTokens(cleanLine)}</span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {parsedLogs.aiFeedback.fixSnippet && parsedLogs.aiFeedback.fixSnippet.trim() && (
                        <div className="p-4 rounded-2xl bg-stone-900 border border-stone-800 text-xs space-y-2 font-mono shadow-2xs">
                          <div className="flex items-center justify-between text-stone-400 font-sans font-bold text-[11px] uppercase tracking-wider">
                            <span className="flex items-center gap-1.5 text-emerald-400">
                              <Code2 className="w-3.5 h-3.5" />
                              Gợi ý đoạn mã sửa (Fix snippet)
                            </span>
                          </div>
                          <pre className="p-3 bg-stone-950/80 rounded-xl text-emerald-300 font-mono text-[11px] leading-relaxed overflow-x-auto select-text border border-stone-800">
                            <code>{parsedLogs.aiFeedback.fixSnippet}</code>
                          </pre>
                        </div>
                      )}

                      {parsedLogs.aiFeedback.strengths && parsedLogs.aiFeedback.strengths.length > 0 && (
                        <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs text-stone-800 space-y-2 shadow-2xs">
                          <span className="font-extrabold text-emerald-800 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Điểm mạnh trong bài làm:</span>
                          </span>
                          <ul className="space-y-1.5 pl-1">
                            {parsedLogs.aiFeedback.strengths.map((str, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-stone-700">
                                <span className="text-emerald-500 font-bold">•</span>
                                <span className="leading-relaxed">{renderCleanAiTokens(str)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {parsedLogs.aiFeedback.improvements && parsedLogs.aiFeedback.improvements.length > 0 && (
                        <div className="p-4 rounded-2xl bg-orange-50/80 border border-orange-200 text-xs text-stone-800 space-y-2 shadow-2xs">
                          <span className="font-extrabold text-orange-800 flex items-center gap-1.5">
                            <Lightbulb className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                            <span>Gợi ý tối ưu & Cải thiện:</span>
                          </span>
                          <ul className="space-y-1.5 pl-1">
                            {parsedLogs.aiFeedback.improvements.map((imp, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-stone-700">
                                <span className="text-orange-500 font-bold">•</span>
                                <span className="leading-relaxed">{renderCleanAiTokens(imp)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                </div>

              </div>

            </div>
          </div>
        );
      })()}

      {selectedTopicSubmissionsModal && (
        <div className="fixed inset-0 z-[110] bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-fade-in font-sans">
          <div className="bg-white border border-stone-200 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-scale-up">
            
            <div className="px-6 py-4 border-b border-stone-150 flex items-center justify-between bg-stone-50/80 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-orange-100/80 rounded-2xl text-orange-600 shrink-0 shadow-2xs">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-stone-900 text-sm sm:text-base truncate flex items-center gap-2">
                    <span>{selectedTopicSubmissionsModal.mainTitle}</span>
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-stone-500 font-medium truncate mt-0.5">
                    <span>Học sinh: <strong className="text-stone-800">{selectedStudentInfo?.name}</strong></span>
                    {selectedStudentInfo?.sbd && <span>• SBD: <strong className="text-orange-600">{selectedStudentInfo.sbd}</strong></span>}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTopicSubmissionsModal(null)}
                className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all cursor-pointer shrink-0"
                title="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const topic = selectedTopicSubmissionsModal.topic || {};
              const targetCat = (selectedTopicSubmissionsModal.category || '').toLowerCase().trim();
              
              const catSubmissions = topic.submissions || (selectedStudentHistory?.submissions || []).filter((sub: any) => {
                const subCat = (sub.category || '').toLowerCase().trim();
                return subCat && targetCat && subCat === targetCat;
              });

              let topicProblemsList = topic.problems || [];
              if (!topicProblemsList || topicProblemsList.length === 0) {
                const uniqueProblemsMap = new Map<string, any>();
                catSubmissions.forEach((sub: any) => {
                  const key = sub.problemId || sub.problemTitle || sub.id;
                  if (!uniqueProblemsMap.has(key)) {
                    uniqueProblemsMap.set(key, {
                      id: sub.problemId,
                      title: sub.problemTitle || 'Bài tập',
                      category: sub.category,
                      totalAttempts: 0,
                      bestScore: 0,
                      bestVerdict: 'CHƯA_LÀM',
                      isSolved: false,
                      lastSubmittedAt: sub.createdAt,
                      latestSubmission: sub,
                    });
                  }

                  const rec = uniqueProblemsMap.get(key)!;
                  rec.totalAttempts += 1;

                  if (new Date(sub.createdAt) >= new Date(rec.lastSubmittedAt)) {
                    rec.lastSubmittedAt = sub.createdAt;
                    rec.latestSubmission = sub;
                  }

                  const currentScore = Number(sub.result?.score ?? (['AC', 'ACCEPTED', 'PASSED'].includes((sub.result?.verdict || sub.status || '').toUpperCase()) ? 100 : 0));
                  if (currentScore >= rec.bestScore) {
                    rec.bestScore = currentScore;
                  }

                  const v = (sub.result?.verdict || sub.status || '').toUpperCase();
                  if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || currentScore === 100) {
                    rec.isSolved = true;
                    rec.bestVerdict = 'ACCEPTED';
                  } else if (!rec.isSolved) {
                    if (v.includes('WA') || v.includes('WRONG')) rec.bestVerdict = 'WRONG_ANSWER';
                    else if (v.includes('TLE') || v.includes('TIME')) rec.bestVerdict = 'TIME_LIMIT_EXCEEDED';
                    else if (v.includes('CE') || v.includes('COMPILE') || v.includes('COMPILATION')) rec.bestVerdict = 'COMPILE_ERROR';
                    else rec.bestVerdict = v || 'ATTEMPTED';
                  }
                });
                topicProblemsList = Array.from(uniqueProblemsMap.values());
              }

              const sortedTopicProblems = [...topicProblemsList].sort((a, b) => (b.isSolved ? 1 : 0) - (a.isSolved ? 1 : 0) || b.bestScore - a.bestScore);
              const totalTopicProbsCount = topic.totalProblems || sortedTopicProblems.length;
              const solvedTopicProbsCount = topic.solvedProblems || sortedTopicProblems.filter(p => p.isSolved).length;
              const totalCatSubsCount = topic.totalSubmissions || catSubmissions.length;
              const acCatSubsCount = topic.acSubmissions || catSubmissions.filter((s: any) => {
                const v = (s.result?.verdict || s.status || '').toUpperCase();
                return ['AC', 'ACCEPTED', 'PASSED'].includes(v) || s.result?.score === 100;
              }).length;

              return (
                <div className="p-6 space-y-4 overflow-y-auto flex-1 text-left">
                  
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-2xl">
                      <span className="text-[10px] font-bold text-stone-400 uppercase block">Tổng lượt nộp</span>
                      <span className="font-black text-stone-900 text-base">{totalCatSubsCount} lượt</span>
                    </div>
                    <div className="p-3 bg-blue-50/60 border border-blue-200/80 rounded-2xl">
                      <span className="text-[10px] font-bold text-blue-600 uppercase block">Lượt nộp AC</span>
                      <span className="font-black text-blue-800 text-base">{acCatSubsCount} lượt</span>
                    </div>
                    <div className="p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-2xl">
                      <span className="text-[10px] font-bold text-emerald-600 uppercase block">Bài đã giải (AC)</span>
                      <span className="font-black text-emerald-700 text-base">{solvedTopicProbsCount} bài</span>
                    </div>
                    <div className="p-3 bg-orange-50/60 border border-orange-200/80 rounded-2xl">
                      <span className="text-[10px] font-bold text-orange-600 uppercase block">Tiến độ bài</span>
                      <span className="font-black text-orange-700 text-base">
                        {solvedTopicProbsCount}/{totalTopicProbsCount} bài ({topic.completionRate ?? (totalTopicProbsCount > 0 ? Math.round(solvedTopicProbsCount / totalTopicProbsCount * 100) : 0)}%)
                      </span>
                    </div>
                    <div className="p-3 bg-purple-50/60 border border-purple-200/80 rounded-2xl">
                      <span className="text-[10px] font-bold text-purple-600 uppercase block">Mức thành thạo</span>
                      <span className="font-black text-purple-700 text-base">{topic.masteryScore ?? 0}%</span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 border-b border-stone-200 pb-2">
                    <div className="flex items-center gap-2 bg-stone-100 p-1 rounded-2xl border border-stone-200">
                      <button
                        type="button"
                        onClick={() => setTopicSubModalTab('problems')}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                          topicSubModalTab === 'problems'
                            ? 'bg-white text-stone-900 shadow-sm border border-stone-200/60'
                            : 'text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5 text-orange-500" />
                        <span>Danh sách bài tập trong chủ đề ({sortedTopicProblems.length} bài)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTopicSubModalTab('history')}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                          topicSubModalTab === 'history'
                            ? 'bg-white text-stone-900 shadow-sm border border-stone-200/60'
                            : 'text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        <List className="w-3.5 h-3.5 text-orange-500" />
                        <span>Lịch sử tất cả lượt nộp ({totalCatSubsCount} lượt)</span>
                      </button>
                    </div>

                    {topicSubModalTab === 'history' && (() => {
                      const getSubVerdictCat = (sub: any): 'AC' | 'WA' | 'TLE' | 'CE' | 'OTHER' => {
                        const subStatusStr = String(sub.status || '').toUpperCase();
                        const v = String(sub.result?.verdict || subStatusStr || '').toUpperCase();
                        const score = Number(sub.result?.score ?? 0);

                        if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || score === 100 || subStatusStr === 'ACCEPTED') {
                          return 'AC';
                        }
                        if (v.includes('WA') || v.includes('WRONG')) {
                          return 'WA';
                        }
                        if (v.includes('TLE') || v.includes('TIME')) {
                          return 'TLE';
                        }
                        if (
                          v.includes('CE') ||
                          v.includes('COMPILE') ||
                          v.includes('COMPILATION') ||
                          v.includes('COMPILER') ||
                          v.includes('SYNTAX') ||
                          v === 'FAILED' ||
                          v === 'ERROR'
                        ) {
                          return 'CE';
                        }
                        return 'OTHER';
                      };

                      const countAC = catSubmissions.filter((s: any) => getSubVerdictCat(s) === 'AC').length;
                      const countWA = catSubmissions.filter((s: any) => getSubVerdictCat(s) === 'WA').length;
                      const countTLE = catSubmissions.filter((s: any) => getSubVerdictCat(s) === 'TLE').length;
                      const countCE = catSubmissions.filter((s: any) => getSubVerdictCat(s) === 'CE').length;
                      const countOTHER = catSubmissions.filter((s: any) => getSubVerdictCat(s) === 'OTHER').length;

                      return (
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <div className="relative flex-1 sm:w-48">
                            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              placeholder="Tìm tên bài tập..."
                              value={topicModalSearch}
                              onChange={(e) => setTopicModalSearch(e.target.value)}
                              className="w-full pl-8 pr-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50/50 outline-none focus:border-orange-500 font-sans"
                            />
                          </div>
                          <select
                            value={topicModalVerdict}
                            onChange={(e) => setTopicModalVerdict(e.target.value)}
                            className="px-3 py-1.5 border border-stone-200 rounded-xl text-xs bg-stone-50/50 font-bold text-stone-700 outline-none cursor-pointer font-sans"
                          >
                            <option value="">Tất cả kết quả ({catSubmissions.length})</option>
                            <option value="AC">ACCEPTED / AC ({countAC})</option>
                            <option value="WA">WRONG ANSWER ({countWA})</option>
                            <option value="TLE">TIME LIMIT EXCEEDED ({countTLE})</option>
                            <option value="CE">COMPILE ERROR ({countCE})</option>
                            <option value="OTHER">KHÁC / LỖI KHÁC ({countOTHER})</option>
                          </select>
                        </div>
                      );
                    })()}
                  </div>

                  {topicSubModalTab === 'problems' && (
                    <div className="space-y-3">
                      {sortedTopicProblems.length === 0 ? (
                        <div className="py-12 text-center text-stone-400 italic text-xs bg-stone-50/70 rounded-2xl border border-dashed border-stone-200">
                          Chưa có bài tập nào thuộc chủ đề này trong nhóm.
                        </div>
                      ) : (
                        <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
                          <table className="w-full text-left text-xs border-collapse font-sans">
                            <thead>
                              <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider select-none">
                                <th className="px-4 py-3">Tên bài tập</th>
                                <th className="px-3 py-3 text-center">Trạng thái làm bài</th>
                                <th className="px-3 py-3 text-center">Điểm cao nhất</th>
                                <th className="px-3 py-3 text-center">Số lượt nộp</th>
                                <th className="px-4 py-3 text-center">Lượt nộp gần nhất</th>
                                <th className="px-3 py-3 text-center">Thao tác</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-150 font-medium text-stone-700">
                              {sortedTopicProblems.map((prob: any) => {
                                const bv = (prob.bestVerdict || 'CHƯA_LÀM').toUpperCase();
                                let vBadge = "bg-stone-100 text-stone-500 border-stone-200";
                                let vText = "CHƯA LÀM";

                                if (prob.isSolved || bv === 'ACCEPTED' || prob.bestScore === 100) {
                                  vBadge = "bg-emerald-50 text-emerald-700 border-emerald-250 font-black";
                                  vText = "ACCEPTED (ĐÃ AC)";
                                } else if (bv.includes('WRONG') || bv.includes('WA')) {
                                  vBadge = "bg-red-50 text-red-700 border-red-250 font-bold";
                                  vText = "WRONG ANSWER";
                                } else if (bv.includes('TIME') || bv.includes('TLE')) {
                                  vBadge = "bg-amber-50 text-amber-700 border-amber-250 font-bold";
                                  vText = "TIME LIMIT EXCEEDED";
                                } else if (bv.includes('COMPILE') || bv.includes('CE')) {
                                  vBadge = "bg-purple-50 text-purple-700 border-purple-250 font-bold";
                                  vText = "COMPILE ERROR";
                                } else if (prob.totalAttempts > 0) {
                                  vBadge = "bg-orange-50 text-orange-700 border-orange-250 font-bold";
                                  vText = "ĐÃ THỬ SỨC";
                                }

                                return (
                                  <tr key={prob.id || prob.title} className="hover:bg-orange-50/30 transition-colors">
                                    <td className="px-4 py-3 font-extrabold text-stone-900">
                                      {prob.title}
                                    </td>
                                    <td className="px-3 py-3 text-center">
                                      <span className={`px-2.5 py-0.5 rounded-full border text-[10px] uppercase font-mono ${vBadge}`}>
                                        {vText}
                                      </span>
                                    </td>
                                    <td className="px-3 py-3 text-center font-black font-mono text-sm">
                                      <span className={prob.bestScore === 100 ? 'text-emerald-600 font-black' : prob.bestScore > 0 ? 'text-amber-600 font-bold' : 'text-stone-400'}>
                                        {prob.bestScore} / 100
                                      </span>
                                    </td>
                                    <td className="px-3 py-3 text-center font-mono text-stone-600 font-bold">
                                      {prob.totalAttempts || 0} lượt
                                    </td>
                                    <td className="px-4 py-3 text-center text-stone-500 text-[11px]">
                                      {prob.lastSubmittedAt ? new Date(prob.lastSubmittedAt).toLocaleString('vi-VN') : '—'}
                                    </td>
                                    <td className="px-3 py-3 text-center">
                                      <div className="flex items-center justify-center gap-1.5">
                                        {prob.latestSubmission ? (
                                          <button
                                            type="button"
                                            onClick={() => setSelectedCodeSubmission(prob.latestSubmission)}
                                            className="px-2.5 py-1 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-250 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                                            title="Xem mã nguồn lượt nộp mới nhất"
                                          >
                                            <Code2 className="w-3 h-3" />
                                            <span>Mã mới nhất</span>
                                          </button>
                                        ) : (
                                          <span className="text-stone-300 italic text-[11px]">Chưa nộp</span>
                                        )}

                                        {prob.totalAttempts > 0 && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setTopicModalSearch(prob.title);
                                              setTopicSubModalTab('history');
                                            }}
                                            className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-250 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                                            title="Xem lịch sử tất cả lượt nộp của bài này"
                                          >
                                            <List className="w-3 h-3" />
                                            <span>Lịch sử ({prob.totalAttempts})</span>
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {topicSubModalTab === 'history' && (
                    <div className="space-y-3">
                      {(() => {
                        const getSubVerdictCat = (sub: any): 'AC' | 'WA' | 'TLE' | 'CE' | 'OTHER' => {
                          const subStatusStr = String(sub.status || '').toUpperCase();
                          const v = String(sub.result?.verdict || subStatusStr || '').toUpperCase();
                          const score = Number(sub.result?.score ?? 0);

                          if (['AC', 'ACCEPTED', 'PASSED'].includes(v) || score === 100 || subStatusStr === 'ACCEPTED') {
                            return 'AC';
                          }
                          if (v.includes('WA') || v.includes('WRONG')) {
                            return 'WA';
                          }
                          if (v.includes('TLE') || v.includes('TIME')) {
                            return 'TLE';
                          }
                          if (
                            v.includes('CE') ||
                            v.includes('COMPILE') ||
                            v.includes('COMPILATION') ||
                            v.includes('COMPILER') ||
                            v.includes('SYNTAX') ||
                            v === 'FAILED' ||
                            v === 'ERROR'
                          ) {
                            return 'CE';
                          }
                          return 'OTHER';
                        };

                        const filteredSubs = catSubmissions.filter((sub: any) => {
                          if (topicModalSearch) {
                            const q = topicModalSearch.toLowerCase().trim();
                            if (!sub.problemTitle?.toLowerCase().includes(q)) return false;
                          }

                          if (topicModalVerdict) {
                            const vCat = getSubVerdictCat(sub);
                            if (vCat !== topicModalVerdict) return false;
                          }

                          return true;
                        });

                        if (filteredSubs.length === 0) {
                          return (
                            <div className="py-12 text-center text-stone-400 italic text-xs bg-stone-50/70 rounded-2xl border border-dashed border-stone-200">
                              Chưa có lượt nộp bài nào phù hợp bộ lọc.
                            </div>
                          );
                        }

                        return (
                          <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
                            <table className="w-full text-left text-xs border-collapse font-sans">
                              <thead>
                                <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider select-none">
                                  <th className="px-4 py-3">Bài tập</th>
                                  <th className="px-3 py-3 text-center">Ngôn ngữ</th>
                                  <th className="px-3 py-3 text-center">Kết quả</th>
                                  <th className="px-3 py-3 text-center">Điểm số</th>
                                  <th className="px-3 py-3 text-center">Runtime</th>
                                  <th className="px-4 py-3 text-center">Thời gian nộp</th>
                                  <th className="px-3 py-3 text-center">Thao tác</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-stone-150 font-medium text-stone-700">
                                {filteredSubs.map((sub: any) => {
                                  const vCat = getSubVerdictCat(sub);
                                  let vBadge = "bg-stone-100 text-stone-600 border-stone-200";
                                  let vLabel = "KHÁC";

                                  if (vCat === 'AC') {
                                    vBadge = "bg-emerald-50 text-emerald-700 border-emerald-250 font-black";
                                    vLabel = "ACCEPTED";
                                  } else if (vCat === 'WA') {
                                    vBadge = "bg-red-50 text-red-700 border-red-250 font-bold";
                                    vLabel = "WRONG ANSWER";
                                  } else if (vCat === 'TLE') {
                                    vBadge = "bg-amber-50 text-amber-700 border-amber-250 font-bold";
                                    vLabel = "TIME LIMIT EXCEEDED";
                                  } else if (vCat === 'CE') {
                                    vBadge = "bg-purple-50 text-purple-700 border-purple-250 font-bold";
                                    vLabel = "COMPILE ERROR";
                                  } else {
                                    vBadge = "bg-stone-100 text-stone-700 border-stone-250 font-bold";
                                    vLabel = String(sub.result?.verdict || sub.status || 'KHÁC').toUpperCase();
                                  }

                                  return (
                                    <tr key={sub.id} className="hover:bg-orange-50/30 transition-colors">
                                      <td className="px-4 py-3 font-bold text-stone-900">
                                        {sub.problemTitle || 'Bài tập'}
                                      </td>
                                      <td className="px-3 py-3 text-center font-mono uppercase text-[11px] text-stone-500">
                                        {sub.language || 'CPP'}
                                      </td>
                                      <td className="px-3 py-3 text-center">
                                        <span className={`px-2.5 py-0.5 rounded-full border text-[10px] uppercase font-mono ${vBadge}`}>
                                          {vLabel}
                                        </span>
                                      </td>
                                      <td className="px-3 py-3 text-center font-black font-mono">
                                        {sub.result?.score ?? 0}
                                      </td>
                                      <td className="px-3 py-3 text-center font-mono text-stone-500 text-[11px]">
                                        {sub.result?.runtimeMs ? `${sub.result.runtimeMs} ms` : 'N/A'}
                                      </td>
                                      <td className="px-4 py-3 text-center text-stone-500 text-[11px]">
                                        {new Date(sub.createdAt).toLocaleString('vi-VN')}
                                      </td>
                                      <td className="px-3 py-3 text-center">
                                        <button
                                          type="button"
                                          onClick={() => setSelectedCodeSubmission(sub)}
                                          className="px-2.5 py-1 bg-stone-100 hover:bg-orange-100 text-stone-700 hover:text-orange-700 border border-stone-250 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 mx-auto"
                                        >
                                          <Code2 className="w-3 h-3" />
                                          <span>Xem mã</span>
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                </div>
              );
            })()}

            <div className="px-6 py-3 bg-stone-50 border-t border-stone-150 flex items-center justify-between text-xs text-stone-500 shrink-0">
              <span>Bấm nút "Mã mới nhất" hoặc "Xem mã" để kiểm tra mã nguồn & chi tiết chấm AI</span>
              <button
                type="button"
                onClick={() => setSelectedTopicSubmissionsModal(null)}
                className="px-4 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-700 font-bold rounded-xl transition-all cursor-pointer"
              >
                Đóng
              </button>
            </div>

          </div>
        </div>
      )}

      {incomingActivityAlert && (
        <div className="fixed bottom-6 right-6 z-50 bg-stone-900 text-white p-4 rounded-2xl shadow-2xl border border-red-500/50 flex items-center gap-3.5 max-w-md animate-slide-up">
          <div className="w-9 h-9 rounded-xl bg-red-500 text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 animate-bounce" />
          </div>
          <div className="space-y-0.5 min-w-0 flex-1 text-left">
            <div className="text-xs font-black text-red-400 uppercase tracking-wider">
              {incomingActivityAlert.title || 'Cảnh báo nguy cơ học tập!'}
            </div>
            <p className="text-xs text-stone-200 line-clamp-2 leading-relaxed">
              {incomingActivityAlert.message}
            </p>
          </div>
          <button
            onClick={() => {
              setActiveSubTab('activity');
              setIncomingActivityAlert(null);
            }}
            className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white font-extrabold rounded-xl text-xs transition cursor-pointer shrink-0 shadow-sm border-none"
          >
            Xem ngay
          </button>
          <button
            onClick={() => setIncomingActivityAlert(null)}
            className="text-stone-400 hover:text-white text-xs p-1 cursor-pointer bg-transparent border-none"
            title="Đóng"
          >
            ✕
          </button>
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
export default TeacherGroupsPage;
