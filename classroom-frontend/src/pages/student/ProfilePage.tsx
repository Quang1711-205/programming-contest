import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import '../../styles/student-theme.css';
import { StructuredFeedbackView } from '../../components/student/StructuredFeedbackView';
import { 
  User, Lock, LogOut,
  Activity, CheckCircle2, XCircle, AlertCircle, 
  Eye, Copy, Check, ChevronLeft, ChevronRight, Calendar, 
  ArrowLeft, BookOpen, TrendingUp,
  Shield, Code, Sparkles, ThumbsUp, Filter
} from 'lucide-react';

interface Submission {
  id: string;
  problemId: string;
  problemTitle: string;
  problemCategory: string;
  problemPoints: number;
  code: string;
  language: string;
  status: string;
  createdAt: string;
  result: {
    success: boolean;
    verdict: string;
    score: number;
    passedCases: number;
    totalCases: number;
    runtimeMs: number;
    detailedLogs?: string;
  } | null;
}

interface TopicRecommendation {
  id: string;
  name: string;
  level: number;
  mastery: number;
  confidence: number;
  unlocked: boolean;
  hasProblems: boolean;
  reason: string;
  lastSolvedAt: string | null;
}

interface ContestStats {
  contestCount: number;
  peakRank: number | null;
  averageScore: string;
}

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { student, isAuthenticated, role, logout } = useAuthStore();

  const [activeTab, setActiveTab] = useState<'info' | 'stats'>('info');

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [submissionsError, setSubmissionsError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const getPastDateStr = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().split('T')[0];
  };

  const getTodayStr = () => {
    return new Date().toISOString().split('T')[0];
  };

  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');

  const [topicSkills, setTopicSkills] = useState<TopicRecommendation[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [selectedRadarTopicFilter, setSelectedRadarTopicFilter] = useState<string>('ALL');

  const [contestStats, setContestStats] = useState<ContestStats>({ contestCount: 0, peakRank: null, averageScore: '0.0' });
  const [contestStatsLoading, setContestStatsLoading] = useState(false);

  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [copied, setCopied] = useState(false);

  const [hoveredBar, setHoveredBar] = useState<{ index: number; count: number; dateStr: string; x: number; y: number } | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ count: number; dateStr: string; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isAuthenticated || role !== 'STUDENT' || !student) {
      navigate('/');
    }
  }, [isAuthenticated, role, student, navigate]);

  const [allProblems, setAllProblems] = useState<any[]>([]);

  useEffect(() => {
    if (student && activeTab === 'stats') {
      fetchSubmissionsHistory();
      fetchSkillMastery();
      fetchContestStats();
      fetchPublicProblems();
    }
  }, [student, activeTab]);

  const fetchPublicProblems = async () => {
    try {
      const res = await api.get('/problems');
      if (Array.isArray(res.data)) {
        setAllProblems(res.data);
      } else if (res.data && Array.isArray(res.data.problems)) {
        setAllProblems(res.data.problems);
      }
    } catch (err) {
      console.error('Failed to fetch public problems in profile:', err);
    }
  };

  const fetchSubmissionsHistory = async () => {
    setSubmissionsLoading(true);
    setSubmissionsError('');
    try {
      const res = await api.get('/problems/submissions/history');
      if (res.data && res.data.success) {
        setSubmissions(res.data.submissions || []);
      } else {
        setSubmissionsError('Không thể tải lịch sử nộp bài.');
      }
    } catch (err: any) {
      console.error(err);
      setSubmissionsError(err.response?.data?.message || 'Có lỗi xảy ra khi tải lịch sử nộp bài.');
    } finally {
      setSubmissionsLoading(false);
    }
  };

  const fetchSkillMastery = async () => {
    setSkillsLoading(true);
    try {
      const res = await api.get('/problems/recommendations');
      if (res.data && res.data.success) {
        setTopicSkills(res.data.topics || []);
      }
    } catch (err) {
      console.error('Failed to fetch recommendations for skill mastery:', err);
    } finally {
      setSkillsLoading(false);
    }
  };

  const fetchContestStats = async () => {
    setContestStatsLoading(true);
    try {
      const res = await api.get('/problems/profile/stats');
      if (res.data && res.data.success) {
        setContestStats({
          contestCount: res.data.contestCount,
          peakRank: res.data.peakRank,
          averageScore: res.data.averageScore
        });
      }
    } catch (err) {
      console.error('Failed to fetch contest stats:', err);
    } finally {
      setContestStatsLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError('Vui lòng điền đầy đủ các thông tin mật khẩu.');
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Xác nhận mật khẩu mới không trùng khớp.');
      return;
    }

    setPasswordLoading(true);
    try {
      const res = await api.post('/problems/profile/change-password', {
        oldPassword,
        newPassword
      });

      if (res.data && res.data.success) {
        setPasswordSuccess('Thay đổi mật khẩu thành công!');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPasswordError('Có lỗi xảy ra khi đổi mật khẩu.');
      }
    } catch (err: any) {
      console.error(err);
      setPasswordError(err.response?.data?.message || 'Mật khẩu hiện tại không chính xác.');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!student) return null;

  const totalAttempts = submissions.length;
  const acSubmissionsList = submissions.filter(s => s.result?.verdict === 'ACCEPTED' || s.status === 'ACCEPTED');
  const acSubmissions = acSubmissionsList.length;
  const accuracyRate = totalAttempts > 0 ? ((acSubmissions / totalAttempts) * 100).toFixed(1) : '0.0';

  const solvedProblemIds = new Set(acSubmissionsList.map(s => s.problemId));
  const distinctSolvedCount = solvedProblemIds.size;
  const attemptedProblemIds = new Set(submissions.map(s => s.problemId));
  const distinctAttemptedCount = attemptedProblemIds.size;

  const solvedProblemsByDiff = { easy: new Set(), medium: new Set(), hard: new Set() };
  const attemptedProblemsByDiff = { easy: new Set(), medium: new Set(), hard: new Set() };

  submissions.forEach(sub => {
    const points = sub.problemPoints || 1.0;
    const isAC = sub.result?.verdict === 'ACCEPTED' || sub.status === 'ACCEPTED';
    
    if (points <= 2.0) {
      attemptedProblemsByDiff.easy.add(sub.problemId);
      if (isAC) solvedProblemsByDiff.easy.add(sub.problemId);
    } else if (points >= 4.0) {
      attemptedProblemsByDiff.hard.add(sub.problemId);
      if (isAC) solvedProblemsByDiff.hard.add(sub.problemId);
    } else {
      attemptedProblemsByDiff.medium.add(sub.problemId);
      if (isAC) solvedProblemsByDiff.medium.add(sub.problemId);
    }
  });

  const languageStats: Record<string, number> = {};
  submissions.forEach(s => {
    const lang = s.language ? s.language.toUpperCase() : 'UNKNOWN';
    languageStats[lang] = (languageStats[lang] || 0) + 1;
  });

  const languagePercentages = Object.entries(languageStats).map(([lang, count]) => {
    return {
      lang,
      count,
      percent: totalAttempts > 0 ? ((count / totalAttempts) * 100).toFixed(0) : '0'
    };
  }).sort((a, b) => b.count - a.count);

  const getFilteredChartData = () => {
    const startStr = filterStartDate || getPastDateStr(13);
    const endStr = filterEndDate || getTodayStr();
    
    const start = new Date(startStr);
    const end = new Date(endStr);
    
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    const dailyCounts: Record<string, number> = {};

    if (start.getTime() > end.getTime()) {
      return [];
    }

    const diffTime = end.getTime() - start.getTime();
    const diffDays = Math.min(Math.ceil(diffTime / (1000 * 60 * 60 * 24)), 45);

    for (let i = 0; i < diffDays; i++) {
      const tempDate = new Date(start);
      tempDate.setDate(start.getDate() + i);
      const tempDateStr = tempDate.toISOString().split('T')[0];
      dailyCounts[tempDateStr] = 0;
    }
    
    const endFormattedStr = end.toISOString().split('T')[0];
    dailyCounts[endFormattedStr] = 0;

    submissions.forEach(sub => {
      const dateStr = new Date(sub.createdAt).toISOString().split('T')[0];
      if (dailyCounts[dateStr] !== undefined) {
        dailyCounts[dateStr] += 1;
      }
    });

    return Object.entries(dailyCounts).map(([dateStr, count]) => {
      const [, m, d] = dateStr.split('-');
      return { dateStr, label: `${d}/${m}`, count };
    });
  };

  const chartData = getFilteredChartData();
  const maxCount = Math.max(...chartData.map(d => d.count), 5);

  const getHeatmapData = () => {
    const dailyCounts: Record<string, number> = {};
    const daysToShow = 365;
    const today = new Date();
    
    for (let i = daysToShow - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      dailyCounts[dateStr] = 0;
    }

    submissions.forEach(sub => {
      const dateStr = new Date(sub.createdAt).toISOString().split('T')[0];
      if (dailyCounts[dateStr] !== undefined) {
        dailyCounts[dateStr] += 1;
      }
    });

    const datesList = Object.entries(dailyCounts).map(([dateStr, count]) => ({
      dateStr,
      count,
      date: new Date(dateStr)
    }));

    const firstDateDay = datesList[0].date.getDay();
    const grid: { dateStr: string; count: number }[][] = [];
    
    let currentWeek: { dateStr: string; count: number }[] = [];
    
    for (let i = 0; i < firstDateDay; i++) {
      currentWeek.push({ dateStr: '', count: -1 });
    }

    datesList.forEach(item => {
      currentWeek.push({ dateStr: item.dateStr, count: item.count });
      if (currentWeek.length === 7) {
        grid.push(currentWeek);
        currentWeek = [];
      }
    });

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push({ dateStr: '', count: -1 });
      }
      grid.push(currentWeek);
    }

    return grid;
  };

  const heatmapGrid = getHeatmapData();

  const getHeatmapColor = (count: number) => {
    if (count < 0) return 'fill-transparent';
    if (count === 0) return 'fill-stone-100 hover:fill-stone-200';
    if (count <= 2) return 'fill-orange-100 hover:fill-orange-200';
    if (count <= 5) return 'fill-orange-300 hover:fill-orange-400';
    if (count <= 8) return 'fill-orange-500 hover:fill-orange-600';
    return 'fill-orange-700 hover:fill-orange-800';
  };

  const getRadarChartCoordinates = () => {
    const center = { x: 140, y: 140 };
    const radius = 90;

    let targetSkills: { id: string; name: string; mastery: number; confidence: number }[] = [];

    const systemSubtopicsMap: Record<string, { id: string; name: string; subtopics: { fullName: string; shortLabel: string }[] }> = {
      programming_cpp: {
        id: 'programming_cpp',
        name: 'Lập trình cơ bản & Cú pháp',
        subtopics: [
          { fullName: 'Cú pháp lập trình cơ bản', shortLabel: 'Cú pháp cơ bản' },
          { fullName: 'Cấu trúc rẽ nhánh & Vòng lặp', shortLabel: 'Rẽ nhánh & Vòng lặp' },
          { fullName: 'Các hàm & Thư viện chuẩn', shortLabel: 'Hàm & Thư viện' },
          { fullName: 'Mảng & Kiểu dữ liệu cấu trúc', shortLabel: 'Mảng & Cấu trúc' },
          { fullName: 'Tối ưu hóa Nhập/Xuất nhanh', shortLabel: 'Nhập/Xuất nhanh (Fast I/O)' },
        ]
      },
      linear_data_structures: {
        id: 'linear_data_structures',
        name: 'Cấu trúc dữ liệu tuyến tính',
        subtopics: [
          { fullName: 'Mảng tĩnh & Mảng động', shortLabel: 'Mảng tĩnh & Động' },
          { fullName: 'Danh sách liên kết đơn/đôi', shortLabel: 'Danh sách liên kết' },
          { fullName: 'Ngăn xếp (Stack - LIFO) & Hàng đợi (Queue - FIFO)', shortLabel: 'Stack & Queue' },
          { fullName: 'Hàng đợi hai đầu (Deque)', shortLabel: 'Deque (Hàng đợi 2 đầu)' },
          { fullName: 'Ngăn xếp / Hàng đợi đơn điệu (Monotonic)', shortLabel: 'Stack/Queue đơn điệu' },
        ]
      },
      array_string_techniques: {
        id: 'array_string_techniques',
        name: 'Kỹ thuật mảng & Chuỗi',
        subtopics: [
          { fullName: 'Xử lý chuỗi ký tự cơ bản', shortLabel: 'Xử lý chuỗi' },
          { fullName: 'Ma trận & Lưới tọa độ 2D', shortLabel: 'Ma trận & Lưới 2D' },
          { fullName: 'Kỹ thuật Hai con trỏ (Two Pointers)', shortLabel: 'Hai con trỏ (Two Pointers)' },
          { fullName: 'Kỹ thuật Cửa sổ trượt (Sliding Window)', shortLabel: 'Cửa sổ trượt (Sliding Window)' },
          { fullName: 'Tổng tiền tố (Prefix Sum) & Mảng hiệu (Difference Array)', shortLabel: 'Tổng tiền tố & Mảng hiệu' },
        ]
      },
      divide_conquer_searching: {
        id: 'divide_conquer_searching',
        name: 'Chia để trị & Tìm kiếm',
        subtopics: [
          { fullName: 'Thuật toán Sắp xếp (Quick Sort, Merge Sort)', shortLabel: 'Thuật toán Sắp xếp' },
          { fullName: 'Tùy biến bộ so sánh (Comparator)', shortLabel: 'Bộ so sánh (Comparator)' },
          { fullName: 'Chặt nhị phân trên mảng', shortLabel: 'Chặt nhị phân trên mảng' },
          { fullName: 'Tìm kiếm nhị phân trên không gian đáp án', shortLabel: 'Chặt nhị phân đáp án' },
          { fullName: 'Tư duy Chia để trị (Divide & Conquer)', shortLabel: 'Chia để trị' },
        ]
      },
      backtracking_state_search: {
        id: 'backtracking_state_search',
        name: 'Duyệt & Tìm kiếm trạng thái',
        subtopics: [
          { fullName: 'Duyệt đệ quy & Nhánh cận', shortLabel: 'Đệ quy & Nhánh cận' },
          { fullName: 'Thuật toán Quay lui (Backtracking)', shortLabel: 'Quay lui (Backtracking)' },
          { fullName: 'Sinh hoán vị, tổ hợp, tập con', shortLabel: 'Sinh hoán vị & Tập con' },
          { fullName: 'Toán tử Bitwise & Thao tác Bit', shortLabel: 'Toán tử Bitwise' },
          { fullName: 'Biểu diễn tập hợp bằng Trạng thái Bit (Bitmask)', shortLabel: 'Bitmask DP' },
        ]
      },
      greedy_ternary_search: {
        id: 'greedy_ternary_search',
        name: 'Tham lam & Tìm cực trị',
        subtopics: [
          { fullName: 'Chiến lược Lựa chọn Tham lam (Greedy Choice)', shortLabel: 'Lựa chọn tham lam' },
          { fullName: 'Bài toán chọn hoạt động & Lập lịch công việc', shortLabel: 'Lập lịch công việc' },
          { fullName: 'Mã hóa Huffman & Nén dữ liệu', shortLabel: 'Mã hóa Huffman' },
          { fullName: 'Tìm kiếm tam phân (Ternary Search) trên hàm số', shortLabel: 'Tìm kiếm tam phân' },
        ]
      },
      nonlinear_data_structures: {
        id: 'nonlinear_data_structures',
        name: 'Cấu trúc dữ liệu phi tuyến tính',
        subtopics: [
          { fullName: 'Bảng băm (Hash Table) & Ánh xạ', shortLabel: 'Bảng băm (Hash Table)' },
          { fullName: 'Cấu trúc Set & Map trong STL', shortLabel: 'Set & Map STL' },
          { fullName: 'Hàng đợi ưu tiên (Priority Queue - Binary Heap)', shortLabel: 'Priority Queue (Heap)' },
          { fullName: 'Tập hợp rời nhau (DSU - Disjoint Set Union)', shortLabel: 'DSU (Union-Find)' },
          { fullName: 'Tối ưu gộp theo rank và nén đường đi', shortLabel: 'Tối ưu gộp & Nén đường đi' },
        ]
      },
      advanced_data_structures: {
        id: 'advanced_data_structures',
        name: 'Cấu trúc dữ liệu nâng cao',
        subtopics: [
          { fullName: 'Bảng thưa (Sparse Table) giải RMQ trong O(1)', shortLabel: 'Bảng thưa (Sparse Table)' },
          { fullName: 'Fenwick Tree (BIT) cập nhật điểm, tính tổng đoạn', shortLabel: 'Fenwick Tree (BIT)' },
          { fullName: 'Segment Tree (Cây phân đoạn) cơ bản', shortLabel: 'Segment Tree (ST)' },
          { fullName: 'Cập nhật đoạn bằng Lazy Propagation', shortLabel: 'Lazy Propagation' },
          { fullName: 'Phân rã căn (SQRT Decomposition) & Thuật toán Mo', shortLabel: 'Phân rã căn & Mo' },
        ]
      },
      basic_graph_algorithms: {
        id: 'basic_graph_algorithms',
        name: 'Giải thuật Đồ thị cơ bản',
        subtopics: [
          { fullName: 'Biểu diễn đồ thị (Danh sách kề, Ma trận kề)', shortLabel: 'Biểu diễn đồ thị' },
          { fullName: 'Duyệt đồ thị bằng DFS & BFS', shortLabel: 'Duyệt DFS & BFS' },
          { fullName: 'Đếm thành phần liên thông & Đồ thị hai phía', shortLabel: 'Thành phần liên thông' },
          { fullName: 'Tìm khớp (Cut-vertices) và cầu (Bridges) đồ thị', shortLabel: 'Khớp & Cầu đồ thị' },
          { fullName: 'Thứ tự topo trên DAG & Tìm thành phần liên thông mạnh (SCC - Tarjan/Kosaraju)', shortLabel: 'Thứ tự Topo & SCC' },
          { fullName: 'Cây khung nhỏ nhất (MST - Kruskal, Prim)', shortLabel: 'Cây khung MST' },
        ]
      },
      dynamic_programming: {
        id: 'dynamic_programming',
        name: 'Quy hoạch động',
        subtopics: [
          { fullName: 'Quy hoạch động cơ bản (Knapsack, LIS, LCS)', shortLabel: 'DP cơ bản (Knapsack/LIS)' },
          { fullName: 'Quy hoạch động trên cây (Tree DP)', shortLabel: 'DP trên cây (Tree DP)' },
          { fullName: 'Quy hoạch động trạng thái (Bitmask DP) & Chữ số (Digit DP)', shortLabel: 'Bitmask & Digit DP' },
          { fullName: 'Tối ưu hóa quy hoạch động (Convex Hull Trick, Knuth, Chia để trị DP)', shortLabel: 'Tối ưu hóa DP' },
        ]
      },
      algorithmic_number_theory: {
        id: 'algorithmic_number_theory',
        name: 'Số học thuật toán',
        subtopics: [
          { fullName: 'Kiểm tra Số nguyên tố nhanh', shortLabel: 'Kiểm tra Số nguyên tố' },
          { fullName: 'Sàng số nguyên tố Eratosthenes', shortLabel: 'Sàng Eratosthenes' },
          { fullName: 'Phân tích thừa số nguyên tố', shortLabel: 'Phân tích thừa số' },
          { fullName: 'Ước chung lớn nhất (GCD) & Bội chung nhỏ nhất (LCM)', shortLabel: 'GCD & BCNN' },
        ]
      },
      modular_matrix_math: {
        id: 'modular_matrix_math',
        name: 'Đồng dư & Nhân ma trận',
        subtopics: [
          { fullName: 'Số học Modulo & Nghịch đảo modulo (Euclid mở rộng)', shortLabel: 'Số học Modulo' },
          { fullName: 'Lũy thừa nhanh số học & Ma trận', shortLabel: 'Lũy thừa nhanh' },
          { fullName: 'Nhân ma trận & Giải hệ thức truy hồi trong O(log N)', shortLabel: 'Nhân ma trận' },
          { fullName: 'Toán tổ hợp (Hoán vị, Chỉnh hợp, Kỳ vọng xác suất)', shortLabel: 'Toán tổ hợp' },
        ]
      }
    };

    const getTopicIdsForProblem = (categoryStr: string | null | undefined, titleStr: string): string[] => {
      const topicAliasesMap: Record<string, string[]> = {
        programming_cpp: ['c++', 'cpp', 'stl', 'hàm', 'con trỏ', 'vector', 'pair', 'tuple', 'nhập xuất', 'cú pháp', 'rẽ nhánh', 'vòng lặp', 'biến', 'lập trình cơ bản'],
        linear_data_structures: ['mảng', 'array', 'dãy số', 'danh sách liên kết', 'linked list', 'stack', 'queue', 'ngăn xếp', 'hàng đợi', 'deque', 'monotonic queue'],
        array_string_techniques: ['xâu', 'chuỗi', 'string', 'ký tự', 'ma trận', 'matrix', 'mảng 2d', 'lưới', 'tiền tố', 'prefix', 'cộng dồn', 'hai con trỏ', 'two pointers', 'sliding window', 'cửa sổ trượt'],
        divide_conquer_searching: ['sắp xếp', 'sorting', 'sort', 'nhị phân', 'binary', 'chặt nhị phân', 'binary_search', 'chia để trị', 'divide and conquer'],
        backtracking_state_search: ['đệ quy', 'quay lui', 'backtracking', 'thao tác bit', 'bitmask', 'bit manipulation'],
        greedy_ternary_search: ['tham lam', 'greedy', 'ternary search', 'tam phân', 'tìm cực trị'],
        nonlinear_data_structures: ['set', 'map', 'unique', 'multiset', 'heap', 'priority queue', 'hàng đợi ưu tiên', 'dsu', 'disjoint set'],
        advanced_data_structures: ['sparse table', 'bảng thưa', 'fenwick', 'bit', 'segment tree', 'segtree', 'lazy propagation', 'phân rã căn', 'mo'],
        basic_graph_algorithms: ['dfs', 'bfs', 'loang', 'duyệt đồ thị', 'thành phần liên thông', 'liên thông', 'bipartite', 'hai phía', 'topo', 'mst', 'cây khung', 'kruskal', 'prim'],
        dynamic_programming: ['quy hoạch động', 'dp', 'knapsack', 'ba lô', 'lcs', 'lis', 'tree dp', 'dp trên cây', 'bitmask'],
        algorithmic_number_theory: ['nguyên tố', 'prime', 'sàng', 'eratosthenes', 'snt', 'ước số'],
        modular_matrix_math: ['modulo', 'nghịch đảo', 'lũy thừa', 'nhân ma trận']
      };

      const matched = new Set<string>();

      if (categoryStr) {
        const catLower = categoryStr.toLowerCase().trim();
        for (const [topicId, aliases] of Object.entries(topicAliasesMap)) {
          if (catLower === topicId || aliases.some(alias => catLower.includes(alias))) {
            matched.add(topicId);
          }
        }
      }

      if (matched.size === 0 && titleStr) {
        const titleLower = titleStr.toLowerCase();
        for (const [topicId, aliases] of Object.entries(topicAliasesMap)) {
          if (aliases.some(alias => titleLower.includes(alias))) {
            matched.add(topicId);
          }
        }
      }

      if (matched.size === 0) {
        matched.add('programming_cpp');
      }

      return Array.from(matched);
    };

    if (selectedRadarTopicFilter === 'ALL') {
      const majorSkills = topicSkills.slice(0, 6);
      while (majorSkills.length < 6) {
        const placeholders = [
          { id: 'programming_cpp', name: 'Lập trình cơ bản & Cú pháp', mastery: 0, confidence: 0 },
          { id: 'linear_data_structures', name: 'Cấu trúc dữ liệu tuyến tính', mastery: 0, confidence: 0 },
          { id: 'array_string_techniques', name: 'Kỹ thuật mảng & Chuỗi', mastery: 0, confidence: 0 },
          { id: 'divide_conquer_searching', name: 'Chia để trị & Tìm kiếm', mastery: 0, confidence: 0 },
          { id: 'backtracking_state_search', name: 'Duyệt & Tìm kiếm trạng thái', mastery: 0, confidence: 0 },
          { id: 'greedy_ternary_search', name: 'Tham lam & Tìm cực trị', mastery: 0, confidence: 0 },
        ];
        const nextIdx = majorSkills.length;
        majorSkills.push(placeholders[nextIdx] as any);
      }
      targetSkills = majorSkills.map(s => {
        const m = s.mastery || 0;
        const c = s.confidence || 0;
        return {
          id: s.id,
          name: s.name,
          mastery: m,
          confidence: Math.min(m, c > 0 ? c : m * 0.85),
        };
      });
    } else {
      let topicConfig = systemSubtopicsMap[selectedRadarTopicFilter];
      if (!topicConfig) {
        const entry = Object.entries(systemSubtopicsMap).find(([k, v]) => 
          k === selectedRadarTopicFilter || v.name === selectedRadarTopicFilter
        );
        if (entry) topicConfig = entry[1];
      }

      const targetTopicId = topicConfig?.id || selectedRadarTopicFilter;
      const topicProblems = allProblems.filter(p => getTopicIdsForProblem(p.category, p.title).includes(targetTopicId));

      const rawSubtopics = topicConfig?.subtopics || [
        { fullName: 'Cú pháp lập trình cơ bản', shortLabel: 'Cú pháp cơ bản' },
        { fullName: 'Cấu trúc rẽ nhánh & Vòng lặp', shortLabel: 'Rẽ nhánh & Vòng lặp' },
        { fullName: 'Các hàm & Thư viện chuẩn', shortLabel: 'Hàm & Thư viện' },
        { fullName: 'Mảng & Kiểu dữ liệu cấu trúc', shortLabel: 'Mảng & Cấu trúc' },
        { fullName: 'Tối ưu hóa Nhập/Xuất nhanh', shortLabel: 'Fast I/O' },
      ];

      targetSkills = rawSubtopics.map((subObj) => {
        const fullNameLower = subObj.fullName.toLowerCase().trim();
        const shortLabelLower = subObj.shortLabel.toLowerCase().trim();

        const subProbs = topicProblems.filter(p => {
          const pSub = (p.subtopic || '').toLowerCase().trim();
          const pTitle = (p.title || '').toLowerCase().trim();
          
          if (pSub) {
            return pSub === fullNameLower || pSub === shortLabelLower || fullNameLower.includes(pSub) || pSub.includes(shortLabelLower);
          }

          const subKeywords = subObj.fullName.split(/[\s()&,/]+/).map(k => k.toLowerCase().trim()).filter(k => k.length >= 3);
          return subKeywords.some(kw => pTitle.includes(kw));
        });

        const totalCount = subProbs.length;
        const solvedCount = subProbs.filter(p => p.isSolved).length;

        const subProbIds = new Set(subProbs.map(p => p.id));
        const subSubmissions = submissions.filter(s => {
          if (subProbIds.has(s.problemId)) return true;

          const sSub = ((s as any).subtopic || s.problemCategory || '').toLowerCase().trim();
          const sTitle = (s.problemTitle || '').toLowerCase().trim();

          return (
            sSub === fullNameLower ||
            sSub === shortLabelLower ||
            (sSub && fullNameLower.includes(sSub)) ||
            sTitle.includes(shortLabelLower)
          );
        });

        const acSubmissions = subSubmissions.filter(s => s.result?.verdict === 'ACCEPTED' || s.status === 'ACCEPTED');

        let subMastery = 0;
        let subConfidence = 0;

        if (totalCount > 0) {
          if (solvedCount > 0) {
            subMastery = solvedCount / totalCount;
            subConfidence = subMastery * Math.min(1.0, 0.5 + (solvedCount / totalCount) * 0.5);
          } else if (acSubmissions.length > 0) {
            subMastery = 1.0;
            subConfidence = 0.85;
          } else {
            subMastery = 0;
            subConfidence = 0;
          }
        } else if (subSubmissions.length > 0) {
          const distinctSolved = new Set(acSubmissions.map(s => s.problemId)).size;
          const distinctAttempted = new Set(subSubmissions.map(s => s.problemId)).size;
          subMastery = distinctSolved / Math.max(1, distinctAttempted);
          subConfidence = subMastery * 0.85;
        } else {
          subMastery = 0;
          subConfidence = 0;
        }

        return {
          id: subObj.fullName,
          name: subObj.shortLabel,
          mastery: subMastery,
          confidence: subConfidence,
        };
      });
    }

    const n = targetSkills.length;
    const coordinates = targetSkills.map((skill, index) => {
      const angle = (index * 2 * Math.PI) / n - Math.PI / 2;

      const masteryR = radius * skill.mastery;
      const confidenceR = radius * skill.confidence;

      return {
        name: skill.name,
        mastery: skill.mastery,
        confidence: skill.confidence,
        angle,
        webX: center.x + radius * Math.cos(angle),
        webY: center.y + radius * Math.sin(angle),
        labelX: center.x + (radius + 24) * Math.cos(angle),
        labelY: center.y + (radius + 10) * Math.sin(angle),
        mX: center.x + masteryR * Math.cos(angle),
        mY: center.y + masteryR * Math.sin(angle),
        cX: center.x + confidenceR * Math.cos(angle),
        cY: center.y + confidenceR * Math.sin(angle),
      };
    });

    return { center, radius, coordinates };
  };

  const radarData = getRadarChartCoordinates();

  const paginatedSubmissions = submissions.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  const totalPages = Math.ceil(submissions.length / itemsPerPage) || 1;

  return (
    <div className="student-theme min-h-screen bg-stone-50 text-stone-850 font-sans flex flex-col justify-between relative overflow-y-auto">
      <div className="absolute top-0 left-1/4 w-[35rem] h-[35rem] bg-orange-500/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[35rem] h-[35rem] bg-amber-500/5 rounded-full blur-[140px] pointer-events-none" />

      <header className="w-full px-6 py-4 flex items-center justify-between border-b border-stone-200/60 bg-white/60 backdrop-blur-md z-10 shadow-sm">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => navigate('/')}
            className="p-2 hover:bg-stone-100 rounded-xl text-stone-500 hover:text-stone-850 transition-colors flex items-center justify-center border border-transparent hover:border-stone-200"
            title="Quay lại Trang chủ"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-[1px] h-6 bg-stone-200 mx-1" />
          <span className="font-bold text-sm tracking-wider text-stone-900">
            HỒ SƠ HỌC SINH <span className="text-orange-500 font-light">ARENA</span>
          </span>
        </div>

        <div className="flex items-center gap-4">
          {student && (
            <div className="group relative flex items-center gap-3.5 cursor-pointer py-1.5">
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex flex-col text-right select-none">
                  <span className="text-xs font-bold text-stone-900">{student.name}</span>
                  <span className="text-[10px] text-stone-500 uppercase tracking-wide font-mono">ID: {student.sbd}</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-orange-100 border border-orange-250 flex items-center justify-center text-orange-600 transition-colors group-hover:bg-orange-200 shadow-sm">
                  <User className="w-4 h-4" />
                </div>
              </div>

              <div className="absolute right-0 top-full mt-1.5 w-40 bg-white border border-stone-200 rounded-xl shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50 py-1.5">
                <button
                  onClick={() => navigate('/profile')}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 hover:text-orange-600 flex items-center gap-2 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <User className="w-3.5 h-3.5" />
                  Hồ sơ
                </button>
                <div className="border-t border-stone-100 my-1" />
                <button
                  onClick={() => { logout(); navigate('/'); }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors cursor-pointer border-none bg-transparent"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="flex-grow max-w-6xl w-full mx-auto p-6 z-10 space-y-6">
        
        <div className="flex border-b border-stone-200 gap-6">
          <button
            onClick={() => setActiveTab('info')}
            className={`py-3.5 px-1 font-bold text-sm uppercase tracking-wide border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'info' 
                ? 'border-orange-500 text-stone-900' 
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <User className="w-4 h-4" />
            Thông tin cá nhân
          </button>
          <button
            onClick={() => setActiveTab('stats')}
            className={`py-3.5 px-1 font-bold text-sm uppercase tracking-wide border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'stats' 
                ? 'border-orange-500 text-stone-900' 
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <Activity className="w-4 h-4" />
            Thống kê & Lịch sử
          </button>
        </div>

        {activeTab === 'info' ? (
          <div className="grid md:grid-cols-5 gap-6 items-start">
            
            <div className="md:col-span-3 light-glass-card rounded-2xl p-6 border border-stone-200/80 shadow-lg bg-white space-y-6">
              <h3 className="text-sm font-bold uppercase tracking-wider text-stone-900 flex items-center gap-2 border-b border-stone-100 pb-3">
                <BookOpen className="w-4.5 h-4.5 text-orange-500" />
                Lý lịch học sinh
              </h3>

              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 bg-stone-50/70 border border-stone-200/50 rounded-xl">
                  <p className="text-[9px] text-stone-400 font-bold uppercase tracking-wide">Mã học sinh (ID)</p>
                  <p className="text-sm font-bold text-stone-800 mt-1 font-mono">{student.sbd}</p>
                </div>
                <div className="p-3.5 bg-stone-50/70 border border-stone-200/50 rounded-xl">
                  <p className="text-[9px] text-stone-400 font-bold uppercase tracking-wide">Họ tên học sinh</p>
                  <p className="text-sm font-bold text-stone-800 mt-1">{student.name}</p>
                </div>
                <div className="p-3.5 bg-stone-50/70 border border-stone-200/50 rounded-xl">
                  <p className="text-[9px] text-stone-400 font-bold uppercase tracking-wide">Địa chỉ Email</p>
                  <p className="text-sm font-bold text-stone-800 mt-1 font-mono">{student.email || 'Chưa cung cấp'}</p>
                </div>
                <div className="p-3.5 bg-stone-50/70 border border-stone-200/50 rounded-xl">
                  <p className="text-[9px] text-stone-400 font-bold uppercase tracking-wide">Số điện thoại</p>
                  <p className="text-sm font-bold text-stone-800 mt-1 font-mono">{student.phone || 'Chưa cung cấp'}</p>
                </div>
                <div className="p-3.5 bg-stone-50/70 border border-stone-200/50 rounded-xl">
                  <p className="text-[9px] text-stone-400 font-bold uppercase tracking-wide">Lớp học</p>
                  <p className="text-sm font-bold text-stone-800 mt-1">{student.class || 'Chưa xếp lớp'}</p>
                </div>
                <div className="p-3.5 bg-stone-50/70 border border-stone-200/50 rounded-xl">
                  <p className="text-[9px] text-stone-400 font-bold uppercase tracking-wide">Trường học</p>
                  <p className="text-sm font-bold text-stone-800 mt-1">{student.school || 'Chưa cập nhật'}</p>
                </div>
              </div>

              <div className="p-4 bg-orange-50/30 border border-orange-100 rounded-xl flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs text-orange-855 leading-relaxed">
                  <p className="font-bold">Lưu ý quan trọng</p>
                  <p className="text-orange-950/80">
                    Các thông tin lý lịch cá nhân được thiết lập bởi ban quản trị hệ thống. 
                    Nếu có thông tin sai lệch về Họ tên, Mã học sinh (ID), hoặc Lớp học, 
                    vui lòng liên hệ trực tiếp với giáo viên hướng dẫn để được cập nhật chính xác.
                  </p>
                </div>
              </div>
            </div>

            <div className="md:col-span-2 light-glass-card rounded-2xl p-6 border border-stone-200/80 shadow-lg bg-white space-y-6">
              <h3 className="text-sm font-bold uppercase tracking-wider text-stone-900 flex items-center gap-2 border-b border-stone-100 pb-3">
                <Lock className="w-4.5 h-4.5 text-orange-500" />
                Thay đổi mật khẩu
              </h3>

              <form onSubmit={handleChangePassword} className="space-y-4 text-xs font-semibold">
                {passwordError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-2 font-bold">
                    <XCircle className="w-4.5 h-4.5 text-red-500" />
                    {passwordError}
                  </div>
                )}

                {passwordSuccess && (
                  <div className="p-3 bg-emerald-50 border border-emerald-250 text-emerald-700 rounded-xl flex items-center gap-2 font-bold animate-pulse">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    {passwordSuccess}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-stone-600 block">Mật khẩu hiện tại</label>
                  <input
                    type="password"
                    placeholder="Nhập mật khẩu hiện tại"
                    value={oldPassword}
                    onChange={e => setOldPassword(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-stone-250 bg-stone-50/50 outline-none focus:border-orange-500 focus:bg-white transition-all text-xs font-mono font-medium"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-stone-600 block">Mật khẩu mới</label>
                  <input
                    type="password"
                    placeholder="Tối thiểu 6 ký tự"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-stone-250 bg-stone-50/50 outline-none focus:border-orange-500 focus:bg-white transition-all text-xs font-mono font-medium"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-stone-600 block">Xác nhận mật khẩu mới</label>
                  <input
                    type="password"
                    placeholder="Nhập lại mật khẩu mới"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-stone-250 bg-stone-50/50 outline-none focus:border-orange-500 focus:bg-white transition-all text-xs font-mono font-medium"
                  />
                </div>

                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="w-full py-3 bg-gradient-to-r from-orange-500 to-red-500 text-white font-extrabold rounded-xl hover:opacity-95 shadow-md active:scale-[0.99] transition-all cursor-pointer disabled:opacity-40 uppercase tracking-wide"
                >
                  {passwordLoading ? 'ĐANG CẬP NHẬT...' : 'CẬP NHẬT MẬT KHẨU'}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
              <div className="bg-white p-4 border border-stone-200/80 rounded-2xl shadow-sm text-center flex flex-col justify-center items-center">
                <p className="text-[9px] text-stone-400 font-extrabold uppercase tracking-wider">Tổng lượt nộp</p>
                <p className="text-xl font-mono font-black text-stone-850 mt-1">{totalAttempts}</p>
              </div>

              <div className="bg-white p-4 border border-stone-200/80 rounded-2xl shadow-sm text-center flex flex-col justify-center items-center">
                <p className="text-[9px] text-stone-400 font-extrabold uppercase tracking-wider">Thử sức (Bài)</p>
                <p className="text-xl font-mono font-black text-stone-700 mt-1">{distinctAttemptedCount}</p>
              </div>

              <div className="bg-white p-4 border border-stone-200/80 rounded-2xl shadow-sm text-center flex flex-col justify-center items-center">
                <p className="text-[9px] text-stone-400 font-extrabold uppercase tracking-wider">Đã giải (AC)</p>
                <p className="text-xl font-mono font-black text-emerald-600 mt-1">
                  <span className="text-emerald-600 font-black">{distinctSolvedCount}</span>
                  <span className="text-[10px] text-stone-400 font-normal ml-0.5">/{distinctAttemptedCount}</span>
                </p>
              </div>

              <div className="bg-white p-4 border border-stone-200/80 rounded-2xl shadow-sm text-center flex flex-col justify-center items-center">
                <p className="text-[9px] text-stone-400 font-extrabold uppercase tracking-wider">Tỷ lệ chính xác</p>
                <p className="text-xl font-mono font-black text-orange-500 mt-1">{accuracyRate}%</p>
              </div>

              <div className="bg-white p-4 border border-stone-200/80 rounded-2xl shadow-sm text-center flex flex-col justify-center items-center">
                <p className="text-[9px] text-stone-400 font-extrabold uppercase tracking-wider">Giải ICPC/Olympic</p>
                <p className="text-xl font-mono font-black text-purple-600 mt-1">
                  {contestStatsLoading ? '...' : contestStats.contestCount}
                </p>
              </div>

              <div className="bg-white p-4 border border-stone-200/80 rounded-2xl shadow-sm text-center flex flex-col justify-center items-center">
                <p className="text-[9px] text-stone-400 font-extrabold uppercase tracking-wider">Hạng cao nhất</p>
                <p className="text-xl font-mono font-black text-amber-600 mt-1">
                  {contestStatsLoading ? '...' : (contestStats.peakRank ? `#${contestStats.peakRank}` : '-')}
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-6 items-stretch">
              
              <div className="md:col-span-1 flex flex-col gap-6">
                
                <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-sm space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 flex items-center gap-2 border-b border-stone-150 pb-3">
                    <Shield className="w-4 h-4 text-orange-500" />
                    Thống kê theo độ khó
                  </h3>

                  <div className="space-y-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex justify-between font-semibold text-stone-700">
                        <span>Dễ (≤ 2.0★)</span>
                        <span className="font-mono text-[10px] text-stone-500">
                          {solvedProblemsByDiff.easy.size} / {attemptedProblemsByDiff.easy.size} AC
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden border border-stone-150/50">
                        <div 
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ 
                            width: attemptedProblemsByDiff.easy.size > 0 
                              ? `${(solvedProblemsByDiff.easy.size / attemptedProblemsByDiff.easy.size) * 100}%` 
                              : '0%' 
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between font-semibold text-stone-700">
                        <span>Trung bình (2.1 - 3.5★)</span>
                        <span className="font-mono text-[10px] text-stone-500">
                          {solvedProblemsByDiff.medium.size} / {attemptedProblemsByDiff.medium.size} AC
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden border border-stone-150/50">
                        <div 
                          className="h-full bg-amber-500 rounded-full"
                          style={{ 
                            width: attemptedProblemsByDiff.medium.size > 0 
                              ? `${(solvedProblemsByDiff.medium.size / attemptedProblemsByDiff.medium.size) * 100}%` 
                              : '0%' 
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between font-semibold text-stone-700">
                        <span>Khó (≥ 4.0★)</span>
                        <span className="font-mono text-[10px] text-stone-500">
                          {solvedProblemsByDiff.hard.size} / {attemptedProblemsByDiff.hard.size} AC
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden border border-stone-150/50">
                        <div 
                          className="h-full bg-red-500 rounded-full"
                          style={{ 
                            width: attemptedProblemsByDiff.hard.size > 0 
                              ? `${(solvedProblemsByDiff.hard.size / attemptedProblemsByDiff.hard.size) * 100}%` 
                              : '0%' 
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-sm flex flex-col flex-grow">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 flex items-center gap-2 border-b border-stone-150 pb-3">
                    <Code className="w-4 h-4 text-orange-500" />
                    Ngôn ngữ lập trình
                  </h3>

                  {languagePercentages.length === 0 ? (
                    <div className="flex-grow flex items-center justify-center text-center py-10 text-stone-400 text-xs select-none">
                      Chưa nộp mã nguồn kiểm thử
                    </div>
                  ) : (
                    <div className="flex-grow flex items-center justify-between gap-4 py-2">
                      <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                        <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                          <circle cx="18" cy="18" r="15.915" fill="transparent" stroke="#f3f4f6" strokeWidth="3" />
                          
                          {(() => {
                            let accumulatedPercent = 0;
                            const colors = ['stroke-orange-500', 'stroke-blue-500', 'stroke-amber-500', 'stroke-emerald-500', 'stroke-stone-400'];
                            
                            return languagePercentages.map((item, idx) => {
                              const p = parseFloat(item.percent);
                              if (p <= 0) return null;
                              
                              const strokeDash = `${p} ${100 - p}`;
                              const strokeOffset = 100 - accumulatedPercent;
                              accumulatedPercent += p;
                              
                              return (
                                <circle 
                                  key={item.lang}
                                  cx="18" 
                                  cy="18" 
                                  r="15.915" 
                                  fill="transparent" 
                                  className={colors[idx % colors.length]}
                                  strokeWidth="3.2" 
                                  strokeDasharray={strokeDash}
                                  strokeDashoffset={strokeOffset}
                                />
                              );
                            });
                          })()}
                        </svg>
                        
                        <div className="absolute flex flex-col items-center justify-center text-center">
                          <span className="text-[10px] text-stone-500 font-extrabold font-mono leading-none">
                            {languagePercentages[0]?.lang}
                          </span>
                          <span className="text-[14px] font-black text-stone-800 leading-none mt-1 font-mono">
                            {languagePercentages[0]?.percent}%
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 space-y-2 text-xs">
                        {languagePercentages.slice(0, 3).map((item, idx) => {
                          const colors = ['bg-orange-500', 'bg-blue-500', 'bg-amber-500', 'bg-emerald-500', 'bg-stone-400'];
                          return (
                            <div key={item.lang} className="flex items-center justify-between text-stone-700">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${colors[idx % colors.length]}`} />
                                <span className="font-semibold truncate">{item.lang}</span>
                              </div>
                              <span className="font-mono text-[10px] text-stone-500 shrink-0">
                                {item.percent}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="md:col-span-2 bg-white border border-stone-200/80 rounded-2xl p-6 shadow-md flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-150 pb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 flex items-center gap-2 select-none">
                      <Activity className="w-4 h-4 text-orange-500" />
                      Biểu đồ năng lực chủ đề
                    </h3>

                    <div className="flex items-center gap-1.5 text-xs">
                      <Filter className="w-3.5 h-3.5 text-stone-400" />
                      <select
                        value={selectedRadarTopicFilter}
                        onChange={(e) => setSelectedRadarTopicFilter(e.target.value)}
                        className="bg-stone-50 border border-stone-250 hover:border-orange-500 rounded-xl px-2.5 py-1 text-xs text-stone-800 font-extrabold focus:outline-none focus:border-orange-500 transition-all cursor-pointer shadow-2xs"
                      >
                        <option value="ALL">🌐 Tất cả chủ đề lớn (Tổng quan)</option>
                        {topicSkills.map((t: any) => (
                          <option key={t.id} value={t.id}>
                            🎯 {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <p className="text-[10px] text-stone-500 select-none">
                    {selectedRadarTopicFilter === 'ALL' ? (
                      <>
                        Đang xem <strong className="text-stone-800">Tổng quan các chủ đề chính</strong>. Ranh giới màu <strong className="text-orange-500">Cam</strong> đại diện cho Độ thành thạo, màu <strong className="text-blue-500">Xanh</strong> đại diện cho Độ tự tin của bạn.
                      </>
                    ) : (
                      <>
                        Đang soi chi tiết <strong className="text-orange-600">các chủ đề con</strong> thuộc: <strong className="text-stone-900">{topicSkills.find(t => t.id === selectedRadarTopicFilter)?.name || 'Chủ đề đã chọn'}</strong>
                      </>
                    )}
                  </p>
                </div>

                {skillsLoading ? (
                  <div className="flex-1 flex items-center justify-center p-8 animate-pulse text-stone-400 text-xs select-none">
                    Đang tính toán mô hình năng lực chủ đề...
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center w-full pt-1 pb-6">
                    <svg 
                      viewBox="0 0 280 280" 
                      className="w-full max-w-[340px] overflow-visible"
                    >
                      {[0.2, 0.4, 0.6, 0.8, 1.0].map((scale) => {
                        const points = radarData.coordinates.map(c => {
                          const x = radarData.center.x + scale * (c.webX - radarData.center.x);
                          const y = radarData.center.y + scale * (c.webY - radarData.center.y);
                          return `${x},${y}`;
                        }).join(' ');
                        
                        return (
                          <polygon 
                            key={scale}
                            points={points} 
                            fill="transparent" 
                            stroke="#e5e7eb" 
                            strokeWidth="0.8" 
                          />
                        );
                      })}

                      {radarData.coordinates.map((c, idx) => (
                        <line 
                          key={idx}
                          x1={radarData.center.x} 
                          y1={radarData.center.y} 
                          x2={c.webX} 
                          y2={c.webY} 
                          stroke="#e5e7eb" 
                          strokeWidth="0.8" 
                        />
                      ))}

                      {(() => {
                        const mPoints = radarData.coordinates.map(c => `${c.mX},${c.mY}`).join(' ');
                        return (
                          <polygon 
                            points={mPoints} 
                            fill="#f97316" 
                            fillOpacity="0.25" 
                            stroke="#ea580c" 
                            strokeWidth="1.5" 
                          />
                        );
                      })()}

                      {(() => {
                        const cPoints = radarData.coordinates.map(c => `${c.cX},${c.cY}`).join(' ');
                        return (
                          <polygon 
                            points={cPoints} 
                            fill="#3b82f6" 
                            fillOpacity="0.2" 
                            stroke="#2563eb" 
                            strokeWidth="1.2" 
                            strokeDasharray="2 2"
                          />
                        );
                      })()}

                      <circle cx={radarData.center.x} cy={radarData.center.y} r="2.5" fill="#9ca3af" />

                      {radarData.coordinates.map((c, idx) => {
                        let textAnchor: "middle" | "start" | "end" = "middle";
                        if (Math.cos(c.angle) > 0.1) textAnchor = "start";
                        else if (Math.cos(c.angle) < -0.1) textAnchor = "end";

                        return (
                          <g key={idx}>
                            <text
                              x={c.labelX}
                              y={c.labelY}
                              textAnchor={textAnchor}
                              fill="#374151"
                              className="text-[9px] font-sans font-bold select-none"
                            >
                              {c.name}
                            </text>
                            <text
                              x={c.labelX}
                              y={c.labelY + 8.5}
                              textAnchor={textAnchor}
                              fill="#ea580c"
                              className="text-[8px] font-mono font-bold select-none"
                            >
                              {(c.mastery * 100).toFixed(0)}% AC
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}

                <div className="flex justify-around items-center border-t border-stone-100 pt-4 text-xs font-semibold text-stone-600">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-orange-500" />
                    Độ thành thạo
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-blue-500" />
                    Độ tự tin
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-stone-200/80 rounded-2xl p-5 pb-4 shadow-md flex flex-col gap-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 flex items-center gap-2 border-b border-stone-150 pb-3 select-none">
                  <Calendar className="w-4 h-4 text-orange-500" />
                  Biểu đồ đóng góp (Activity Heatmap)
                </h3>
                <p className="text-[10px] text-stone-500 mt-1 select-none">
                  Theo dõi sự kiên trì luyện tập hàng ngày của bạn trong suốt 1 năm qua.
                </p>
              </div>

              <div className="w-full overflow-x-auto py-2">
                <div className="relative w-full min-w-[830px] overflow-visible">
                  <svg 
                    viewBox="0 0 830 115" 
                    className="w-full h-auto select-none overflow-visible"
                  >
                    {heatmapGrid.map((week, wIdx) => {
                      return week.map((day, dIdx) => {
                        if (day.count === -1) return null;
                        
                        const rectSize = 12;
                        const cellGap = 3;
                        const x = wIdx * (rectSize + cellGap) + 28;
                        const y = dIdx * (rectSize + cellGap) + 6;

                        return (
                          <rect
                            key={`${wIdx}-${dIdx}`}
                            x={x}
                            y={y}
                            width={rectSize}
                            height={rectSize}
                            rx="1.5"
                            ry="1.5"
                            className={`transition-colors duration-150 cursor-pointer ${getHeatmapColor(day.count)}`}
                            onMouseEnter={() => {
                              setHoveredCell({
                                count: day.count,
                                dateStr: day.dateStr,
                                x: x + rectSize / 2,
                                y: y - 5
                              });
                            }}
                            onMouseLeave={() => setHoveredCell(null)}
                          />
                        );
                      });
                    })}

                    {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((label, dIdx) => (
                      <text
                        key={dIdx}
                        x="8"
                        y={dIdx * 15 + 11}
                        fill="#9ca3af"
                        className="text-[9px] font-sans font-bold text-stone-400"
                      >
                        {label}
                      </text>
                    ))}

                    {hoveredCell && (() => {
                      let tooltipX = hoveredCell.x;
                      let tooltipY = hoveredCell.y - 28;

                      if (tooltipX > 730) tooltipX = 730;
                      if (tooltipX < 85) tooltipX = 85;

                      if (hoveredCell.y < 30) {
                        tooltipY = hoveredCell.y + 20;
                      }

                      return (
                        <g className="pointer-events-none">
                          <rect
                            x={tooltipX - 75}
                            y={tooltipY}
                            width="150"
                            height="24"
                            rx="6"
                            fill="#1e293b"
                            className="shadow-md"
                          />
                          <text
                            x={tooltipX}
                            y={tooltipY + 15}
                            textAnchor="middle"
                            fill="#ffffff"
                            className="text-[9.5px] font-sans font-bold"
                          >
                            {hoveredCell.count === 0 ? 'Không có' : `${hoveredCell.count}`} bài nộp • {new Date(hoveredCell.dateStr).toLocaleDateString('vi-VN')}
                          </text>
                        </g>
                      );
                    })()}
                  </svg>
                </div>
              </div>

              <div className="flex items-center gap-1.5 justify-end w-full text-[9.5px] font-extrabold text-stone-500 pr-2 select-none">
                <span>Ít</span>
                <span className="w-3 h-3 rounded-md bg-stone-100 border border-stone-200" title="0 bài nộp" />
                <span className="w-3 h-3 rounded-md bg-orange-100 border border-orange-200" title="1 - 2 bài nộp" />
                <span className="w-3 h-3 rounded-md bg-orange-300" title="3 - 5 bài nộp" />
                <span className="w-3 h-3 rounded-md bg-orange-500" title="6 - 8 bài nộp" />
                <span className="w-3 h-3 rounded-md bg-orange-700" title="≥ 9 bài nộp" />
                <span>Nhiều</span>
              </div>
            </div>

            <div className="bg-white border border-stone-200/80 rounded-2xl p-5 pb-4 shadow-md flex flex-col gap-4 min-h-[280px]">
              
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-150 pb-3 select-none">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-orange-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900">
                    Tần suất hoạt động chi tiết
                  </h3>
                </div>
                
                <div className="flex items-center gap-2.5 text-xs font-semibold text-stone-600">
                  <div className="flex items-center gap-1">
                    <span>Từ:</span>
                    <input
                      type="date"
                      value={filterStartDate || getPastDateStr(13)}
                      onChange={(e) => setFilterStartDate(e.target.value)}
                      className="px-2 py-1 rounded-lg border border-stone-250 bg-stone-50 outline-none focus:border-orange-500 text-xs font-medium cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <span>Đến:</span>
                    <input
                      type="date"
                      value={filterEndDate || getTodayStr()}
                      onChange={(e) => setFilterEndDate(e.target.value)}
                      className="px-2 py-1 rounded-lg border border-stone-250 bg-stone-50 outline-none focus:border-orange-500 text-xs font-medium cursor-pointer"
                    />
                  </div>
                  {(filterStartDate || filterEndDate) && (
                    <button
                      onClick={() => {
                        setFilterStartDate('');
                        setFilterEndDate('');
                      }}
                      className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-[10px] text-stone-600 font-bold rounded-lg border border-stone-200 cursor-pointer transition-all"
                    >
                      Đặt lại
                    </button>
                  )}
                </div>
              </div>

              {chartData.length === 0 ? (
                <div className="flex-grow flex items-center justify-center p-8 text-stone-400 text-xs select-none">
                  Không tìm thấy hoạt động nộp bài trong khoảng thời gian đã chọn.
                </div>
              ) : (
                <div className="w-full overflow-x-auto py-2">
                  <div className="relative w-full min-w-[830px] overflow-visible">
                    <svg 
                      viewBox="0 0 830 180" 
                      className="w-full h-auto select-none overflow-visible"
                    >
                      <defs>
                        <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f97316" />
                          <stop offset="100%" stopColor="#ea580c" />
                        </linearGradient>
                        <linearGradient id="emptyGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f3f4f6" />
                          <stop offset="100%" stopColor="#e5e7eb" />
                        </linearGradient>
                      </defs>

                      {[0, 0.5, 1].map((ratio, gridIdx) => {
                        const yVal = 10 + ratio * 130;
                        const labelVal = ratio === 0 
                          ? maxCount 
                          : ratio === 0.5 
                            ? Math.round(maxCount / 2) 
                            : 0;

                        return (
                          <g key={gridIdx}>
                            <line 
                              x1="35" 
                              y1={yVal} 
                              x2="815" 
                              y2={yVal} 
                              stroke="#e5e7eb" 
                              strokeWidth="0.8"
                              strokeDasharray="4 4"
                            />
                            <text
                              x="28"
                              y={yVal + 3}
                              textAnchor="end"
                              fill="#9ca3af"
                              className="text-[9px] font-mono font-bold select-none"
                            >
                              {labelVal}
                            </text>
                          </g>
                        );
                      })}

                      {(() => {
                        const numBars = chartData.length;
                        const containerWidth = 760;
                        const spacing = containerWidth / numBars;
                        const barWidth = Math.max(4, spacing * 0.65);
                        const gap = spacing * 0.35;

                        return chartData.map((item, index) => {
                          const x = 42 + index * (barWidth + gap);
                          const h = item.count > 0 ? (item.count / maxCount) * 130 : 6;
                          const y = 140 - h;

                          return (
                            <g key={item.dateStr}>
                              <rect
                                x={x - gap/2}
                                y={10}
                                width={barWidth + gap}
                                height={140}
                                fill="transparent"
                                className="cursor-pointer"
                                onMouseEnter={() => {
                                  setHoveredBar({
                                    index,
                                    count: item.count,
                                    dateStr: item.dateStr,
                                    x: x + barWidth / 2,
                                    y: y - 8
                                  });
                                }}
                                onMouseLeave={() => setHoveredBar(null)}
                              />

                              <rect
                                x={x}
                                y={y}
                                width={barWidth}
                                height={h}
                                rx="3"
                                ry="3"
                                fill={item.count > 0 ? "url(#barGrad)" : "url(#emptyGrad)"}
                                className={`transition-all duration-300 ${
                                  item.count > 0 
                                    ? 'hover:brightness-110 shadow-sm' 
                                    : 'opacity-60'
                                }`}
                                style={{
                                  transformOrigin: `${x + barWidth / 2}px 140px`,
                                  animation: `growUp 0.6s ease-out forwards ${index * 0.03}s`
                                }}
                              />

                              <text
                                x={x + barWidth / 2}
                                y="160"
                                textAnchor="middle"
                                fill={item.count > 0 ? "#4b5563" : "#9ca3af"}
                                className="text-[9px] font-sans font-bold select-none"
                              >
                                {item.label}
                              </text>
                            </g>
                          );
                        });
                      })()}

                      {hoveredBar && (() => {
                        let barTooltipX = hoveredBar.x;
                        let barTooltipY = hoveredBar.y - 28;

                        if (barTooltipX > 730) barTooltipX = 730;
                        if (barTooltipX < 85) barTooltipX = 85;
                        if (barTooltipY < 15) barTooltipY = hoveredBar.y + 20;

                        return (
                          <g className="pointer-events-none">
                            <rect
                              x={barTooltipX - 75}
                              y={barTooltipY}
                              width="150"
                              height="24"
                              rx="6"
                              fill="#1e293b"
                              className="shadow-md"
                            />
                            <text
                              x={barTooltipX}
                              y={barTooltipY + 15}
                              textAnchor="middle"
                              fill="#ffffff"
                              className="text-[9.5px] font-sans font-bold"
                            >
                              {hoveredBar.count} bài nộp ({new Date(hoveredBar.dateStr).toLocaleDateString('vi-VN', {day:'numeric', month:'short'})})
                            </text>
                          </g>
                        );
                      })()}
                  </svg>
                </div>
              </div>
            )}
          </div>

            <div className="bg-white border border-stone-200/80 rounded-2xl shadow-md overflow-hidden flex flex-col">
              <div className="p-4 border-b border-stone-200 bg-stone-50/50 flex justify-between items-center">
                <h3 className="font-sans font-bold text-xs tracking-wider text-stone-900 uppercase flex items-center gap-2">
                  <Activity className="w-4 h-4 text-orange-500" />
                  Lịch sử nộp bài đầy đủ
                </h3>
                <span className="text-[10px] text-stone-500 font-bold font-mono">
                  Tổng số: {submissions.length} bài nộp
                </span>
              </div>

              {submissionsLoading ? (
                <div className="space-y-3 p-4">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-10 student-skeleton-line rounded-lg w-full" />
                  ))}
                </div>
              ) : submissionsError ? (
                <div className="text-center py-16 text-xs text-red-655 font-bold">
                  {submissionsError}
                </div>
              ) : submissions.length === 0 ? (
                <div className="text-center py-16 text-xs text-stone-500 font-sans">
                  Bạn chưa nộp bài tập công khai nào. Hãy làm các bài tập trong danh sách bài luyện tập!
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse font-sans">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50/30 text-stone-600 font-bold uppercase tracking-wider select-none font-sans">
                        <th className="px-6 py-3 font-sans">Thời gian</th>
                        <th className="px-6 py-3 font-sans">Bài tập</th>
                        <th className="px-6 py-3 font-sans">Chủ đề</th>
                        <th className="px-4 py-3 font-sans w-24 text-center">Ngôn ngữ</th>
                        <th className="px-4 py-3 font-sans w-28 text-center">Trạng thái</th>
                        <th className="px-4 py-3 font-sans w-24 text-center">Điểm số</th>
                        <th className="px-6 py-3 font-sans w-28 text-center">Hành động</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                      {paginatedSubmissions.map((sub) => {
                        const isAC = sub.result?.verdict === 'ACCEPTED' || sub.status === 'ACCEPTED';
                        const isWA = sub.result?.verdict === 'WRONG_ANSWER';
                        const isCE = sub.status === 'COMPILE_ERROR' || sub.result?.verdict === 'COMPILE_ERROR';
                        
                        let badgeClass = 'text-stone-600 border-stone-250 bg-stone-50';
                        let label = sub.result?.verdict || sub.status || 'PENDING';

                        if (isAC) {
                          badgeClass = 'text-emerald-700 border-emerald-250 bg-emerald-50';
                          label = 'ACCEPTED';
                        } else if (isWA) {
                          badgeClass = 'text-red-700 border-red-200 bg-red-50';
                          label = 'WRONG ANSWER';
                        } else if (isCE) {
                          badgeClass = 'text-stone-600 border-stone-300 bg-stone-100';
                          label = 'COMPILE ERROR';
                        } else if (label === 'TIME_LIMIT_EXCEEDED') {
                          badgeClass = 'text-amber-700 border-amber-250 bg-amber-50';
                          label = 'TLE';
                        } else if (label === 'MEMORY_LIMIT_EXCEEDED') {
                          badgeClass = 'text-amber-700 border-amber-250 bg-amber-50';
                          label = 'MLE';
                        } else if (label === 'RUNTIME_ERROR') {
                          badgeClass = 'text-red-700 border-red-200 bg-red-50';
                          label = 'RUNTIME ERROR';
                        }

                        return (
                          <tr key={sub.id} className="hover:bg-stone-50/50 transition-colors select-none font-sans">
                            <td className="px-6 py-3.5 text-stone-600">
                              {new Date(sub.createdAt).toLocaleString('vi-VN')}
                            </td>
                            <td className="px-6 py-3.5 font-semibold text-stone-800">
                              {sub.problemTitle}
                            </td>
                            <td className="px-6 py-3.5 text-stone-600 font-medium">
                              {sub.problemCategory}
                            </td>
                            <td className="px-4 py-3.5 text-center font-mono text-[11px] font-bold text-stone-600 uppercase">
                              {sub.language}
                            </td>
                            <td className="px-4 py-3.5 text-center">
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded border uppercase font-sans tracking-wider whitespace-nowrap ${badgeClass}`}>
                                {label}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-center font-mono font-bold text-orange-600">
                              {sub.result ? `${sub.result.score}/100` : '-'}
                            </td>
                            <td className="px-6 py-3.5 text-center">
                              <button
                                onClick={() => setSelectedSubmission(sub)}
                                className="px-3 py-1.5 bg-white hover:bg-stone-50 text-[10px] font-bold text-orange-600 hover:text-orange-700 rounded-lg border border-stone-200 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm mx-auto"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Xem Code
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {totalPages > 1 && (
                <div className="p-4 border-t border-stone-150 bg-stone-50/50 flex justify-between items-center text-xs font-semibold text-stone-600 select-none">
                  <span>Trang {currentPage} / {totalPages}</span>
                  <div className="flex gap-2">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      className="p-1.5 bg-white border border-stone-200 hover:bg-stone-50 rounded-lg cursor-pointer transition-all disabled:opacity-40 flex items-center justify-center"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      className="p-1.5 bg-white border border-stone-200 hover:bg-stone-50 rounded-lg cursor-pointer transition-all disabled:opacity-40 flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>
        )}
      </main>

      {selectedSubmission && (() => {
        const result = selectedSubmission.result;
        let cleanSubmission = selectedSubmission;
        let aiFeedback: { overview?: string; strengths?: string[]; improvements?: string[] } | null = null;

        if (result?.detailedLogs) {
          const parts = result.detailedLogs.split('=== AI_FEEDBACK ===');
          const cleanLogs = parts[0].trim();
          const aiFeedbackPart = parts[1]?.trim();

          if (aiFeedbackPart) {
            try {
              let cleaned = aiFeedbackPart;
              if (cleaned.startsWith('```')) {
                cleaned = cleaned.replace(/^```(json)?\n?/, '');
                cleaned = cleaned.replace(/\n?```$/, '');
              }
              aiFeedback = JSON.parse(cleaned);
            } catch (err) {
              console.error('Failed to parse AI feedback JSON:', err);
              aiFeedback = { overview: aiFeedbackPart };
            }
          }

          cleanSubmission = {
            ...selectedSubmission,
            result: {
              ...selectedSubmission.result!,
              detailedLogs: cleanLogs
            }
          };
        }

        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div 
              className="w-full max-w-3xl border border-stone-200 rounded-2xl overflow-hidden flex flex-col max-h-[85vh] shadow-2xl animate-in fade-in zoom-in-95 text-left"
              style={{
                background: 'linear-gradient(160deg, #f7f3eb 0%, #faedf5 35%, #e8f0fe 70%, #e9f7ee 100%)'
              }}
            >
              
              <div className="p-4 border-b border-stone-200/50 bg-white/40 backdrop-blur-md flex items-center justify-between text-xs select-none">
                <div className="flex flex-wrap items-center gap-4 text-stone-600 font-semibold">
                  <div>
                    <span className="text-stone-500">Mã bài nộp: </span>
                    <span className="font-mono font-bold text-stone-800">#{selectedSubmission.id.slice(0, 12)}</span>
                  </div>
                  <div className="hidden sm:block text-stone-300">|</div>
                  <div>
                    <span className="text-stone-500">Bài tập: </span>
                    <span className="font-bold text-stone-800">{selectedSubmission.problemTitle}</span>
                  </div>
                  <div className="hidden sm:block text-stone-300">|</div>
                  <div>
                    <span className="text-stone-500">Ngôn ngữ: </span>
                    <span className="font-mono font-bold text-orange-600 uppercase">{selectedSubmission.language}</span>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedSubmission(null)}
                  className="text-stone-500 hover:text-stone-850 p-1.5 hover:bg-stone-100/50 rounded-lg transition-colors border-none cursor-pointer"
                >
                  <XCircle className="w-4.5 h-4.5" />
                </button>
              </div>

              <div className="flex-grow overflow-y-auto p-6 space-y-5 bg-white/50 backdrop-blur-sm">
                
                {selectedSubmission.result && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-sm">
                      <p className="text-[10px] text-stone-400 uppercase font-bold">Phán quyết</p>
                      <p className="font-extrabold text-stone-800 mt-1 uppercase text-sm">{selectedSubmission.result.verdict}</p>
                    </div>
                    <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-sm">
                      <p className="text-[10px] text-stone-400 uppercase font-bold">Điểm đạt được</p>
                      <p className="font-extrabold text-stone-800 mt-1 text-sm">{selectedSubmission.result.score} / 100</p>
                    </div>
                    <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-sm">
                      <p className="text-[10px] text-stone-400 uppercase font-bold">Thời gian chạy</p>
                      <p className="font-extrabold text-stone-800 mt-1 text-sm">{selectedSubmission.result.runtimeMs} ms</p>
                    </div>
                    <div className="bg-white p-3 border border-stone-200 rounded-xl shadow-sm">
                      <p className="text-[10px] text-stone-400 uppercase font-bold">Testcase thành công</p>
                      <p className="font-extrabold text-stone-800 mt-1 text-sm">{selectedSubmission.result.passedCases} / {selectedSubmission.result.totalCases}</p>
                    </div>
                  </div>
                )}

                {result ? (
                  <StructuredFeedbackView submission={cleanSubmission} />
                ) : (
                  <div className="flex items-center justify-center py-6 text-stone-500 font-semibold text-xs">
                    Đang lấy thông tin chi tiết chấm bài...
                  </div>
                )}

                {aiFeedback && (
                  <div className="border border-purple-200/85 rounded-2xl bg-gradient-to-br from-purple-50/50 via-white/80 to-orange-50/40 shadow-sm overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="px-4 py-3 bg-gradient-to-r from-purple-600 to-orange-500 flex items-center gap-2 text-white">
                      <Sparkles className="w-4.5 h-4.5 animate-pulse text-yellow-300 fill-yellow-300" />
                      <span className="font-extrabold text-[11px] uppercase tracking-wider">AI Mentor Nhận xét & Phân tích</span>
                    </div>

                    <div className="p-4.5 space-y-4">
                      {aiFeedback.overview && (
                        <div className="bg-purple-50/40 border border-purple-100 p-3 rounded-xl">
                          <p className="text-stone-800 text-[11.5px] leading-relaxed font-semibold italic text-left">
                            "{aiFeedback.overview}"
                          </p>
                        </div>
                      )}

                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="space-y-2 text-left">
                          <div className="flex items-center gap-1.5 text-emerald-700 font-extrabold text-[10.5px] uppercase tracking-wider">
                            <ThumbsUp className="w-3.5 h-3.5 fill-emerald-100" />
                            <span>Điểm mạnh</span>
                          </div>
                          {aiFeedback.strengths && aiFeedback.strengths.length > 0 ? (
                            <ul className="space-y-1.5">
                              {aiFeedback.strengths.map((str, idx) => (
                                <li key={idx} className="flex items-start gap-1.5 text-[11px] text-stone-700 leading-relaxed font-medium">
                                  <span className="text-emerald-500 text-xs shrink-0 mt-0.5">✓</span>
                                  <span>{str}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-[11px] text-stone-400 italic">Không có ghi nhận cụ thể.</p>
                          )}
                        </div>

                        <div className="space-y-2 text-left">
                          <div className="flex items-center gap-1.5 text-amber-700 font-extrabold text-[10.5px] uppercase tracking-wider">
                            <AlertCircle className="w-3.5 h-3.5 fill-amber-100" />
                            <span>Cần cải thiện</span>
                          </div>
                          {aiFeedback.improvements && aiFeedback.improvements.length > 0 ? (
                            <ul className="space-y-1.5">
                              {aiFeedback.improvements.map((imp, idx) => (
                                <li key={idx} className="flex items-start gap-1.5 text-[11px] text-stone-700 leading-relaxed font-medium">
                                  <span className="text-amber-500 text-xs shrink-0 mt-0.5">⚠</span>
                                  <span>{imp}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-[11px] text-stone-400 italic">Không có đề xuất cải thiện nào.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex justify-between items-center select-none">
                    <p className="text-[10px] text-stone-450 uppercase font-bold">Mã nguồn của bạn:</p>
                    <button
                      onClick={() => handleCopyCode(selectedSubmission.code)}
                      className="px-3 py-1.5 bg-white border border-stone-200 text-[10px] font-bold text-stone-600 hover:text-stone-850 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer hover:bg-stone-50"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Đã sao chép!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Sao chép code
                        </>
                      )}
                    </button>
                  </div>
                  <pre 
                    className="p-4 bg-stone-100 border border-stone-200 rounded-xl text-stone-800 overflow-x-auto whitespace-pre font-mono font-medium text-[11.5px] leading-relaxed max-h-[300px] select-text"
                    style={{ fontStyle: 'normal', fontFamily: 'Consolas, Monaco, "Fira Code", monospace' }}
                  >
                    {selectedSubmission.code}
                  </pre>
                </div>
              </div>

              <div className="p-4 border-t border-stone-200/50 bg-white/40 backdrop-blur-md flex justify-end">
                <button
                  onClick={() => setSelectedSubmission(null)}
                  className="px-5 py-2.5 bg-stone-150 hover:bg-stone-200 text-xs font-bold text-stone-700 hover:text-stone-850 rounded-xl transition-all cursor-pointer shadow-sm active:scale-95 border-none"
                >
                  Đóng lại
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <footer className="w-full py-4 text-center border-t border-stone-200 text-xs text-stone-500 flex-shrink-0 bg-white/20 select-none">
        <p>Hệ thống thi lập trình chống gian lận Arena • Hồ sơ cá nhân Học sinh</p>
      </footer>

      <style>{`
        @keyframes growUp {
          from {
            transform: scaleY(0);
          }
          to {
            transform: scaleY(1);
          }
        }
      `}</style>
    </div>
  );
};
export default ProfilePage;
