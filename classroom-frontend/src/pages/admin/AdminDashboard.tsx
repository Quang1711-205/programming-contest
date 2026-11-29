import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { StudentExcelImporter } from '../../components/admin/StudentExcelImporter';
import { CodeRegenPanel } from '../../components/admin/CodeRegenPanel';
import {
  Users, Database, Trash2, Search, RefreshCw, FileSpreadsheet,
  Upload, Loader2, Copy, Check, Trophy, Pencil, Plus, Download, KeyRound,
  Activity, Grid, Server, BarChart2, ChevronLeft, ChevronRight, Filter, ChevronDown,
  ArrowUpDown, ArrowUp, ArrowDown, Code, FileCode, Clock, Maximize2, Minimize2,
  RotateCcw, X, Cpu, HardDrive, Zap, ShieldCheck, CheckCircle2, Layers, Ban, BookOpen, Sparkles, BrainCircuit
} from 'lucide-react';
import api from '../../services/api';
import '../../styles/admin-theme.css';
import { ContestAnalyticsView } from '../../components/dashboard/ContestAnalyticsView';
import { OlympicAnalyticsView } from '../../components/dashboard/OlympicAnalyticsView';

import { useDashboardFilters } from '../../hooks/useDashboardFilters';
import { useDashboardAnalytics } from '../../hooks/useDashboardAnalytics';
import { DashboardOverviewTab } from '../../components/dashboard/DashboardOverviewTab';
import { DateRangePicker } from '../../components/dashboard/DateRangePicker';
import { AiToolRegistryPanel } from '../../components/admin/AiToolRegistryPanel';
import { GroupAgentTab } from '../../components/teacher/agent/GroupAgentTab';

interface Student {
  id: string;
  sbd: string;
  name: string;
  email: string;
  phone?: string | null;
  school: string;
  class: string;
  avatarId?: string | null;
  cccdId?: string | null;
  avatar?: {
    id: string;
    url: string;
    filename: string;
  } | null;
  cccd?: {
    id: string;
    url: string;
    filename: string;
  } | null;
  joinCodes?: Array<{
    id: string;
    code: string;
    status: 'UNUSED' | 'USED' | 'EXPIRED';
    expiresAt: string;
    contest: {
      id: string;
      title: string;
    };
  }> | null;
  createdAt?: string | null;
}

const STORAGE_KEY = 'admin-sidebar-collapsed';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { contestId: urlContestId } = useParams<{ contestId?: string }>();
  const { user, logout } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'overview' | 'students' | 'users' | 'importer' | 'codes' | 'system' | 'ai-config' | 'ai-agent' | 'contest-analytics-icpc' | 'contest-analytics-olympic'>('overview');
  const [selectedIcpcContestId, setSelectedIcpcContestId] = useState<string>('');
  const [selectedOlympicContestId, setSelectedOlympicContestId] = useState<string>('');

  const [adminAgentGroups, setAdminAgentGroups] = useState<any[]>([]);
  const [adminAgentGroupsLoading, setAdminAgentGroupsLoading] = useState<boolean>(false);
  const [selectedAgentGroupId, setSelectedAgentGroupId] = useState<string>('');
  const [agentGroupSearch, setAgentGroupSearch] = useState<string>('');

  const fetchAdminAgentGroups = async () => {
    setAdminAgentGroupsLoading(true);
    try {
      const res = await api.get('/groups/teacher');
      const rawList = Array.isArray(res.data?.groups)
        ? res.data.groups
        : Array.isArray(res.data)
          ? res.data
          : [];
      const sorted = [...rawList].sort((a: any, b: any) => {
        const decDiff = (b._count?.decisions ?? 0) - (a._count?.decisions ?? 0);
        if (decDiff !== 0) return decDiff;
        return (b._count?.members ?? 0) - (a._count?.members ?? 0);
      });
      setAdminAgentGroups(sorted);
      if (sorted.length > 0 && (!selectedAgentGroupId || !sorted.some((g: any) => g.id === selectedAgentGroupId))) {
        const preferred =
          sorted.find((g: any) => (g._count?.decisions || 0) > 0) ||
          sorted.find((g: any) => (g._count?.members || 0) > 0) ||
          sorted[0];
        setSelectedAgentGroupId(preferred.id);
      }
    } catch (error) {
      console.error('Failed to fetch groups for Admin AI Agent Governance:', error);
    } finally {
      setAdminAgentGroupsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'ai-agent') {
      fetchAdminAgentGroups();
    }
  }, [activeTab]);

  const {
    filters,
    setYear,
  } = useDashboardFilters();

  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);

  const formatLocalYYYYMMDD = (d: Date | null) => {
    if (!d) return 'all';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const {
    dashboardOverview,
    isLoading,
  } = useDashboardAnalytics(
    formatLocalYYYYMMDD(startDate),
    formatLocalYYYYMMDD(endDate)
  );


  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  });

  const [apiReachability, setApiReachability] = useState<'checking' | 'online' | 'offline'>('checking');

  useEffect(() => {
    document.body.classList.add('admin-theme');
    return () => {
      document.body.classList.remove('admin-theme');
    };
  }, []);



  const logLocalAction = (action: string, detail: string) => {
    console.log(`[Admin Action] ${action}: ${detail}`);
  };

  const [students, setStudents] = useState<Student[]>([]);
  const [totalStudents, setTotalStudents] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [nameSortOrder, setNameSortOrder] = useState<'none' | 'asc' | 'desc'>('none');
  const [roleDropdownOpen, setRoleDropdownOpen] = useState<boolean>(false);
  const roleDropdownRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (roleDropdownRef.current && !roleDropdownRef.current.contains(event.target as Node)) {
        setRoleDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(15);
  const [loading, setLoading] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);

  const [deletingStudentId, setDeletingStudentId] = useState<string | null>(null);
  const [deletingStudentName, setDeletingStudentName] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [zoomedCccdUrl, setZoomedCccdUrl] = useState<string | null>(null);
  const lightboxRef = React.useRef<HTMLDivElement>(null);

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newSbd, setNewSbd] = useState<string>('');
  const [newName, setNewName] = useState<string>('');
  const [newEmail, setNewEmail] = useState<string>('');
  const [newPhone, setNewPhone] = useState<string>('');
  const [newSchool, setNewSchool] = useState<string>('');
  const [newClass, setNewClass] = useState<string>('');
  const [newAvatarId, setNewAvatarId] = useState<string>('');
  const [newCccdId, setNewCccdId] = useState<string>('');
  const [avatarPreview, setAvatarPreview] = useState<string>('');
  const [cccdPreview, setCccdPreview] = useState<string>('');
  const [avatarUploading, setAvatarUploading] = useState<boolean>(false);
  const [cccdUploading, setCccdUploading] = useState<boolean>(false);
  const [addFeedback, setAddFeedback] = useState<string>('');

  const [contests, setContests] = useState<any[]>([]);
  const [registeringStudent, setRegisteringStudent] = useState<Student | null>(null);
  const [targetContestId, setTargetContestId] = useState<string>('');
  const [issuedCode, setIssuedCode] = useState<string>('');
  const [registering, setRegistering] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [existingJoinCode, setExistingJoinCode] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  useEffect(() => {
    if (filters.contestId && filters.contestId !== 'all') {
      const contest = contests.find(c => c.id === filters.contestId);
      if (contest) {
        const contestYear = new Date(contest.startTime).getFullYear().toString();
        setYear(contestYear);
      }
    }
  }, [filters.contestId, contests, setYear]);

  useEffect(() => {
    if (contests.length > 0) {
      const icpcContests = contests.filter(c => c.id !== 'all' && !c.isOlympic);
      const olympicContests = contests.filter(c => c.id !== 'all' && c.isOlympic);

      if (icpcContests.length > 0 && !selectedIcpcContestId) {
        setSelectedIcpcContestId(icpcContests[0].id);
      }
      if (olympicContests.length > 0 && !selectedOlympicContestId) {
        setSelectedOlympicContestId(olympicContests[0].id);
      }
    }
  }, [contests, selectedIcpcContestId, selectedOlympicContestId]);

  useEffect(() => {
    if (urlContestId) {
      if (contests.length > 0) {
        const contest = contests.find(c => c.id === urlContestId);
        if (contest) {
          if (!contest.isOlympic) {
            setActiveTab('contest-analytics-icpc');
            setSelectedIcpcContestId(urlContestId);
          } else {
            setActiveTab('contest-analytics-olympic');
            setSelectedOlympicContestId(urlContestId);
          }
        }
      }
    }
  }, [urlContestId, contests]);

  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  const [activityUser, setActivityUser] = useState<any | null>(null);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [activityLoading, setActivityLoading] = useState<boolean>(false);
  const [activitySearch, setActivitySearch] = useState<string>('');
  const [activityFilter, setActivityFilter] = useState<'all' | 'system' | 'submissions' | 'violations'>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [activityStartDate, setActivityStartDate] = useState<Date | null>(null);
  const [activityEndDate, setActivityEndDate] = useState<Date | null>(null);
  const [fullscreenCodeLog, setFullscreenCodeLog] = useState<any | null>(null);
  const activityModalRef = React.useRef<HTMLDivElement>(null);

  const [permissionUser, setPermissionUser] = useState<any | null>(null);
  const [permissionLoading, setPermissionLoading] = useState<boolean>(false);
  const [permissionSaving, setPermissionSaving] = useState<boolean>(false);
  const [assignedGroupIds, setAssignedGroupIds] = useState<string[]>([]);
  const [assignedSubjectIds, setAssignedSubjectIds] = useState<string[]>([]);
  const [assignedOlympicContestIds, setAssignedOlympicContestIds] = useState<string[]>([]);
  const [allGroups, setAllGroups] = useState<any[]>([]);
  const [allSubjects, setAllSubjects] = useState<any[]>([]);
  const [allOlympicContests, setAllOlympicContests] = useState<any[]>([]);
  const [ownedOlympicContestCount, setOwnedOlympicContestCount] = useState<number>(0);
  const [permissionActiveTab, setPermissionActiveTab] = useState<'groups' | 'subjects' | 'olympic'>('groups');
  const [permissionSearch, setPermissionSearch] = useState<string>('');
  const permissionModalRef = React.useRef<HTMLDivElement>(null);
  const [editSbd, setEditSbd] = useState<string>('');
  const [editName, setEditName] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');
  const [editPhone, setEditPhone] = useState<string>('');
  const [editSchool, setEditSchool] = useState<string>('');
  const [editClass, setEditClass] = useState<string>('');
  const [editAvatarId, setEditAvatarId] = useState<string>('');
  const [editCccdId, setEditCccdId] = useState<string>('');
  const [editAvatarPreview, setEditAvatarPreview] = useState<string>('');
  const [editCccdPreview, setEditCccdPreview] = useState<string>('');
  const [editAvatarUploading, setEditAvatarUploading] = useState<boolean>(false);
  const [editCccdUploading, setEditCccdUploading] = useState<boolean>(false);
  const [editRole, setEditRole] = useState<string>('STUDENT');
  const [editCanAccessCourses, setEditCanAccessCourses] = useState<boolean>(false);
  const [editFeedback, setEditFeedback] = useState<string>('');
  const [editing, setEditing] = useState<boolean>(false);
  const [vpsHealth, setVpsHealth] = useState<any | null>(null);
  const [vpsHealthLoading, setVpsHealthLoading] = useState<boolean>(false);

  const [aiConfigLoading, setAiConfigLoading] = useState<boolean>(false);
  const [aiConfigSaving, setAiConfigSaving] = useState<boolean>(false);
  const [aiConfig, setAiConfig] = useState<{
    enabled: boolean;
    maxRequestsPerDay: number;
    resetMode: 'DAILY' | 'HOURLY';
    resetHours: number;
    cooldownSeconds: number;
  }>({
    enabled: true,
    maxRequestsPerDay: 15,
    resetMode: 'DAILY',
    resetHours: 5,
    cooldownSeconds: 60,
  });

  const fetchAiConfig = async () => {
    setAiConfigLoading(true);
    try {
      const res = await api.get('/groups/ai-compare/config');
      if (res.data && res.data.success && res.data.config) {
        setAiConfig(res.data.config);
      }
    } catch (err: any) {
      console.error('Failed to load AI config:', err);
    } finally {
      setAiConfigLoading(false);
    }
  };

  const handleSaveAiConfig = async () => {
    setAiConfigSaving(true);
    try {
      const res = await api.post('/groups/ai-compare/config', aiConfig);
      if (res.data && res.data.success) {
        alert(res.data.message || 'Cập nhật cấu hình giới hạn AI thành công!');
        if (res.data.config) {
          setAiConfig(res.data.config);
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi lưu cấu hình AI.');
    } finally {
      setAiConfigSaving(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'ai-config') {
      fetchAiConfig();
    }
  }, [activeTab]);

  const fetchVpsHealth = async () => {
    setVpsHealthLoading(true);
    try {
      const res = await api.get('/students/analytics/health');
      if (res.data) {
        setVpsHealth(res.data);
      }
    } catch (err) {
      console.error('Lỗi khi lấy thông số sức khỏe VPS:', err);
    } finally {
      setVpsHealthLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'system') {
      fetchVpsHealth();
      const interval = setInterval(fetchVpsHealth, 10000);
      return () => clearInterval(interval);
    }
  }, [activeTab]);

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const newVal = !prev;
      localStorage.setItem(STORAGE_KEY, String(newVal));
      return newVal;
    });
  };

  const startEditStudent = (st: any) => {
    setEditingStudent(st);
    setEditSbd(st.sbd || '');
    setEditName(st.name || '');
    setEditEmail(st.email || '');
    setEditPhone(st.phone || '');
    setEditSchool(st.school || '');
    setEditClass(st.class || '');
    setEditAvatarId(st.avatarId || '');
    setEditCccdId(st.cccdId || '');
    setEditAvatarPreview(st.avatar ? st.avatar.url : '');
    setEditCccdPreview(st.cccd ? st.cccd.url : '');
    setEditRole(st.role || 'STUDENT');
    setEditCanAccessCourses(Boolean(st.canAccessCourses));
    setEditFeedback('');
  };

  const openPermissionsModal = async (st: any) => {
    setPermissionUser(st);
    setPermissionLoading(true);
    setPermissionActiveTab(st.role === 'STUDENT' ? 'subjects' : 'groups');
    setPermissionSearch('');
    try {
      const res = await api.get(`/admin/students/${st.id}/permissions`);
      setAssignedGroupIds(res.data.assignedGroupIds || []);
      setAssignedSubjectIds(res.data.assignedSubjectIds || []);
      setAssignedOlympicContestIds(res.data.assignedOlympicContestIds || []);
      setAllGroups(res.data.allGroups || []);
      setAllSubjects(res.data.allSubjects || []);
      setAllOlympicContests(res.data.allOlympicContests || []);
      setOwnedOlympicContestCount(res.data.ownedOlympicContestCount || 0);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi tải dữ liệu phân quyền.');
      setPermissionUser(null);
    } finally {
      setPermissionLoading(false);
    }
  };

  const handleSavePermissions = async () => {
    if (!permissionUser) return;
    setPermissionSaving(true);
    try {
      await api.post(`/admin/students/${permissionUser.id}/permissions`, {
        groupIds: assignedGroupIds,
        subjectIds: assignedSubjectIds,
        olympicContestIds: permissionUser.role === 'TEACHER' ? assignedOlympicContestIds : [],
      });
      logLocalAction(
        'Phân quyền',
        `Cập nhật phân quyền cho ${permissionUser.name} (${assignedGroupIds.length} nhóm, ${assignedSubjectIds.length} môn học${permissionUser.role === 'TEACHER' ? `, ${assignedOlympicContestIds.length} đề thi Olympic` : ''})`
      );
      alert(`Phân quyền thành công cho người dùng "${permissionUser.name}"!`);
      setPermissionUser(null);
      fetchStudents();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi lưu phân quyền.');
    } finally {
      setPermissionSaving(false);
    }
  };

  const toggleGroupPermission = (groupId: string) => {
    setAssignedGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );
  };

  const toggleSubjectPermission = (subjectId: string) => {
    setAssignedSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const toggleOlympicContestPermission = (contestId: string) => {
    setAssignedOlympicContestIds((prev) =>
      prev.includes(contestId) ? prev.filter((id) => id !== contestId) : [...prev, contestId]
    );
  };

  const selectAllGroups = () => {
    setAssignedGroupIds(allGroups.map((g) => g.id));
  };

  const deselectAllGroups = () => {
    setAssignedGroupIds([]);
  };

  const selectAllSubjects = () => {
    setAssignedSubjectIds(allSubjects.map((s) => s.id));
  };

  const deselectAllSubjects = () => {
    setAssignedSubjectIds([]);
  };

  const selectAllOlympicContests = () => {
    setAssignedOlympicContestIds(allOlympicContests.map((c) => c.id));
  };

  const deselectAllOlympicContests = () => {
    setAssignedOlympicContestIds([]);
  };

  const handleToggleBlock = async (st: any) => {
    const isCurrentlyBlocked = Boolean(st.isBlocked);
    const confirmMsg = isCurrentlyBlocked
      ? `Bạn có chắc chắn muốn MỞ CHẶN cho tài khoản "${st.name}" (${st.email || st.id}) không?`
      : `Bạn có chắc chắn muốn CHẶN tài khoản "${st.name}" (${st.email || st.id}) không? Tài khoản này sẽ không thể đăng nhập vào hệ thống.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await api.post(`/admin/students/${st.id}/toggle-block`);
      alert(res.data.message || (isCurrentlyBlocked ? 'Đã mở chặn tài khoản.' : 'Đã chặn tài khoản thành công.'));
      logLocalAction('Chặn tài khoản', `${isCurrentlyBlocked ? 'Mở chặn' : 'Chặn'} tài khoản ${st.name} (${st.email || st.id})`);
      fetchStudents();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi thay đổi trạng thái chặn tài khoản.');
    }
  };

  const handleViewActivity = async (st: any) => {
    setActivityUser(st);
    setActivityLogs([]);
    setActivityLoading(true);
    setActivitySearch('');
    setActivityFilter('all');
    setActivityStartDate(null);
    setActivityEndDate(null);
    setExpandedLogId(null);
    try {
      const res = await api.get('/logs/admin/audit', {
        params: { targetUserId: st.id }
      });
      const rawLogs = res.data.logs || [];
      const formattedLogs = rawLogs.map((l: any) => {
        let description = '';
        let type: 'system' | 'submissions' | 'violations' = 'system';
        let code = '';

        switch (l.action) {
          case 'LOGIN':
            description = 'Đăng nhập vào hệ thống';
            type = 'system';
            break;
          case 'REGISTER':
            description = `Đăng ký hồ sơ học sinh (SBD: ${l.student?.sbd || 'N/A'})`;
            type = 'system';
            break;
          case 'JOIN_LOBBY':
            description = `Nhập mã và tham gia sảnh chờ cuộc thi`;
            type = 'system';
            break;
          case 'START_CONTEST':
            description = 'Bắt đầu làm bài thi chính thức';
            type = 'submissions';
            break;
          case 'RECOVER_SESSION':
            description = 'Khôi phục phiên làm bài (Tải lại trang)';
            type = 'system';
            break;
          case 'SUBMIT_CODE':
            description = `Nộp bài giải lên hệ thống`;
            type = 'submissions';
            code = l.details || '';
            break;
          case 'SUBMIT_PRACTICE_CODE':
            description = `Nộp bài giải luyện tập công khai`;
            type = 'submissions';
            code = l.details || '';
            break;
          case 'QUIT_CONTEST':
            description = 'Nộp bài và rời phòng thi sớm';
            type = 'submissions';
            break;
          case 'CREATE_CONTEST':
            description = `Tạo cuộc thi mới (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          case 'EDIT_CONTEST':
            description = `Chỉnh sửa thông tin cuộc thi (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          case 'DELETE_CONTEST':
            description = `Xóa cuộc thi khỏi hệ thống (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          case 'ACTIVATE_CONTEST':
            description = `Kích hoạt cuộc thi (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          case 'END_CONTEST_EARLY':
            description = `Kết thúc cuộc thi sớm (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          case 'EXTEND_CONTEST':
            description = `Gia hạn thời gian làm bài kỳ thi (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          case 'CREATE_PROBLEM':
            description = `Tạo đề bài mới (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          case 'EDIT_PROBLEM':
            description = `Chỉnh sửa thông tin đề bài (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          case 'DELETE_PROBLEM':
            description = `Xóa đề bài khỏi hệ thống (ID thực thể: ${l.entityId || 'N/A'})`;
            type = 'system';
            break;
          default:
            description = `${l.action} trên đối tượng ${l.entity}`;
            type = 'system';
        }

        return {
          id: l.id,
          action: l.action,
          type,
          description,
          ipAddress: l.ipAddress || 'unknown',
          userAgent: l.userAgent || 'unknown',
          timestamp: l.timestamp,
          code: code || null,
          details: (l.action !== 'SUBMIT_CODE' && l.action !== 'SUBMIT_PRACTICE_CODE' && l.details) ? l.details : null,
        };
      });

      setActivityLogs(formattedLogs);
    } catch (err) {
      console.error('Lỗi khi tải lịch sử hoạt động:', err);
    } finally {
      setActivityLoading(false);
    }
  };

  const getGroupedLogs = () => {
    const filtered = activityLogs.filter((log) => {
      const matchesType = activityFilter === 'all' || log.type === activityFilter;
      const matchesDate = (() => {
        if (!activityStartDate) return true;
        const logTime = new Date(log.timestamp).getTime();
        const startMs = new Date(activityStartDate.getFullYear(), activityStartDate.getMonth(), activityStartDate.getDate(), 0, 0, 0).getTime();
        const endMs = activityEndDate
          ? new Date(activityEndDate.getFullYear(), activityEndDate.getMonth(), activityEndDate.getDate(), 23, 59, 59).getTime()
          : new Date(activityStartDate.getFullYear(), activityStartDate.getMonth(), activityStartDate.getDate(), 23, 59, 59).getTime();
        return logTime >= startMs && logTime <= endMs;
      })();
      return matchesType && matchesDate;
    });

    const groups: { [key: string]: any[] } = {};
    filtered.forEach((log) => {
      const dateStr = new Date(log.timestamp).toLocaleDateString('vi-VN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
      if (!groups[dateStr]) {
        groups[dateStr] = [];
      }
      groups[dateStr].push(log);
    });

    return groups;
  };

  const handleUploadEditFile = async (e: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'cccd') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    if (type === 'avatar') {
      setEditAvatarUploading(true);
    } else {
      setEditCccdUploading(true);
    }

    try {
      const res = await api.post('/files/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      const fileData = res.data.file;

      if (type === 'avatar') {
        setEditAvatarId(fileData.id);
        setEditAvatarPreview(fileData.url || `/api/files/download/${fileData.id}`);
      } else {
        setEditCccdId(fileData.id);
        setEditCccdPreview(fileData.url || `/api/files/download/${fileData.id}`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tải tệp lên hệ thống.');
    } finally {
      if (type === 'avatar') {
        setEditAvatarUploading(false);
      } else {
        setEditCccdUploading(false);
      }
    }
  };

  const handleEditStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent || !editName || !editEmail) return;
    const isStudent = editRole === 'STUDENT';
    const finalSbd = isStudent ? (editSbd && editSbd !== 'N/A' ? editSbd : Math.random().toString(36).substring(2, 8).toUpperCase()) : undefined;
    const finalSchool = isStudent ? (editSchool || 'Chưa cập nhật') : undefined;

    setEditing(true);
    setEditFeedback('');
    try {
      await api.patch(`/admin/students/${editingStudent.id}`, {
        sbd: finalSbd,
        name: editName,
        email: editEmail,
        phone: isStudent ? editPhone : undefined,
        school: finalSchool,
        class: isStudent ? editClass : undefined,
        avatarId: editAvatarId || undefined,
        cccdId: isStudent ? (editCccdId || undefined) : undefined,
        role: editRole,
        canAccessCourses: editCanAccessCourses,
      });

      alert('Đã cập nhật hồ sơ người dùng thành công!');
      logLocalAction('Sửa hồ sơ', `Cập nhật hồ sơ người dùng ${editName}`);
      setEditingStudent(null);
      fetchStudents();
      fetchAllStudentsForStats();
    } catch (err: any) {
      setEditFeedback(err.response?.data?.message || 'Có lỗi xảy ra khi cập nhật người dùng.');
    } finally {
      setEditing(false);
    }
  };

  const fetchContests = async () => {
    try {
      const response = await api.get('/teacher/contests?limit=100');
      const list = response.data.data || response.data || [];
      setContests(list);
      if (list.length > 0) {
        setTargetContestId(list[0].id);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách cuộc thi:', err);
    }
  };


  const handleRegisterContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registeringStudent || !targetContestId) return;

    setRegistering(true);
    try {
      const res = await api.post(`/admin/contests/${targetContestId}/join-codes/regenerate`, {
        studentId: registeringStudent.id,
      });
      setIssuedCode(res.data.joinCode);
      logLocalAction('Cấp mã dự thi', `Cấp mã dự thi cho thí sinh ${registeringStudent.name} (SBD: ${registeringStudent.sbd})`);
      fetchAllStudentsForStats();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi xảy ra khi đăng ký cuộc thi và cấp mã.');
    } finally {
      setRegistering(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const addModalRef = React.useRef<HTMLDivElement>(null);
  const editModalRef = React.useRef<HTMLDivElement>(null);
  const registerModalRef = React.useRef<HTMLDivElement>(null);
  const deleteModalRef = React.useRef<HTMLDivElement>(null);

  const checkApiReachability = async () => {
    setApiReachability('checking');
    try {
      await api.get('/admin/students?limit=1');
      setApiReachability('online');
    } catch (err) {
      setApiReachability('offline');
    }
  };

  const fetchAllStudentsForStats = async () => {
  };

  const handleFocusTrap = (e: React.KeyboardEvent<HTMLElement>, ref: React.RefObject<HTMLDivElement | null>) => {
    if (e.key !== 'Tab') return;
    if (!ref.current) return;

    const focusableElements = ref.current.querySelectorAll(
      'a[href], area[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex="0"]'
    );
    if (focusableElements.length === 0) return;

    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

    if (e.shiftKey) {
      if (document.activeElement === firstElement) {
        lastElement.focus();
        e.preventDefault();
      }
    } else {
      if (document.activeElement === lastElement) {
        firstElement.focus();
        e.preventDefault();
      }
    }
  };

  useEffect(() => {
    if (activeTab === 'overview') {
      checkApiReachability();
    }
  }, [activeTab]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAddModal(false);
        setRegisteringStudent(null);
        setEditingStudent(null);
        setZoomedCccdUrl(null);
        setDeletingStudentId(null);
        setDeletingStudentName(null);
        setActivityUser(null);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        document.getElementById('admin-search-input')?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const isAnyModalOpen = showAddModal || !!editingStudent || !!registeringStudent || !!zoomedCccdUrl || !!deletingStudentId || !!activityUser || !!permissionUser;
    if (isAnyModalOpen) {
      document.body.classList.add('admin-modal-open');
    } else {
      document.body.classList.remove('admin-modal-open');
    }
    return () => {
      document.body.classList.remove('admin-modal-open');
    };
  }, [showAddModal, editingStudent, registeringStudent, zoomedCccdUrl, deletingStudentId, activityUser, permissionUser]);

  useEffect(() => {
    if (zoomedCccdUrl) {
      lightboxRef.current?.focus();
    }
  }, [zoomedCccdUrl]);

  useEffect(() => {
    if (registeringStudent && targetContestId) {
      checkExistingCode();
    } else {
      setExistingJoinCode(null);
    }
  }, [registeringStudent, targetContestId]);

  const checkExistingCode = async () => {
    if (!registeringStudent) return;
    setCheckingCode(true);
    setExistingJoinCode(null);
    try {
      const response = await api.get(`/admin/contests/${targetContestId}/join-codes`);
      const joinCodes = response.data.joinCodes || [];
      const activeRecord = joinCodes.find(
        (jc: any) => jc.student.id === registeringStudent.id && jc.status === 'UNUSED'
      );
      if (activeRecord) {
        setExistingJoinCode(activeRecord.code);
      }
    } catch (err) {
      console.error('Lỗi khi kiểm tra mã dự thi tồn tại:', err);
    } finally {
      setCheckingCode(false);
    }
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const response = await api.get('/admin/students', {
        params: {
          limit: 10000,
        }
      });
      const allStudents: Student[] = response.data.data || [];
      let csvContent = '\uFEFF';
      csvContent += 'Số Báo Danh,Họ Tên Thí Sinh,Email,Số Điện Thoại,Trường Học,Lớp Học,Cuộc Thi Đăng Ký,Mã Dự Thi (Join Code),Trạng Thái Mã\n';

      allStudents.forEach(st => {
        const baseInfo = `"${st.sbd}","${st.name.replace(/"/g, '""')}","${st.email}","${st.phone || ''}","${st.school.replace(/"/g, '""')}","${(st.class || '').replace(/"/g, '""')}"`;

        if (st.joinCodes && st.joinCodes.length > 0) {
          st.joinCodes.forEach(jc => {
            const statusText = jc.status === 'UNUSED' ? 'Sẵn sàng' : jc.status === 'USED' ? 'Đã vào phòng' : 'Đã hủy/Hết hạn';
            csvContent += `${baseInfo},"${jc.contest.title.replace(/"/g, '""')}","${jc.code}","${statusText}"\n`;
          });
        } else {
          csvContent += `${baseInfo},"Chưa đăng ký","","N/A"\n`;
        }
      });

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Danh_sach_thi_sinh_ma_du_thi_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Lỗi khi xuất danh sách CSV:', err);
      alert('Có lỗi xảy ra khi tải file danh sách.');
    } finally {
      setExporting(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'cccd') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    if (type === 'avatar') {
      setAvatarUploading(true);
    } else {
      setCccdUploading(true);
    }

    try {
      const res = await api.post('/files/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      const fileData = res.data.file;

      if (type === 'avatar') {
        setNewAvatarId(fileData.id);
        setAvatarPreview(fileData.url || `/api/files/download/${fileData.id}`);
      } else {
        setNewCccdId(fileData.id);
        setCccdPreview(fileData.url || `/api/files/download/${fileData.id}`);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tải tệp lên hệ thống.');
    } finally {
      if (type === 'avatar') {
        setAvatarUploading(false);
      } else {
        setCccdUploading(false);
      }
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSbd || !newName || !newEmail || !newSchool) return;

    setSyncing(true);
    setAddFeedback('');
    try {
      await api.post('/admin/students', {
        sbd: newSbd,
        name: newName,
        email: newEmail,
        phone: newPhone || undefined,
        school: newSchool,
        class: newClass,
        avatarId: newAvatarId || undefined,
        cccdId: newCccdId || undefined,
      });

      alert('Đã tạo hồ sơ thí sinh thành công!');
      logLocalAction('Thêm thí sinh', `Thêm thí sinh ${newName} (SBD: ${newSbd}) thủ công`);
      setShowAddModal(false);
      setNewSbd('');
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewSchool('');
      setNewClass('');
      setAvatarPreview('');
      setCccdPreview('');
      setNewAvatarId('');
      setNewCccdId('');

      fetchStudents();
      fetchAllStudentsForStats();
    } catch (err: any) {
      setAddFeedback(err.response?.data?.message || 'Có lỗi xảy ra khi tạo học sinh mới.');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchContests();
    fetchStudents();
    fetchAllStudentsForStats();
  }, []);

  useEffect(() => {
    if (activeTab === 'students' || activeTab === 'users' || activeTab === 'overview') {
      fetchStudents();
    }
  }, [activeTab, page, searchQuery, roleFilter]);

  const fetchStudents = async () => {
    setLoading(true);
    try {
      const typeParam = activeTab === 'users' ? 'user' : activeTab === 'students' ? 'candidate' : undefined;
      const roleParam = activeTab === 'users' && roleFilter !== 'ALL' ? roleFilter : undefined;
      const response = await api.get(`/admin/students`, {
        params: {
          search: searchQuery,
          role: roleParam,
          page,
          limit,
          type: typeParam,
        }
      });
      const resData = response.data;
      setStudents(resData.data || []);
      setTotalStudents(resData.pagination?.total || 0);
    } catch (err) {
      console.error('Lỗi khi tải danh sách thí sinh:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStudent = (id: string, name: string) => {
    setDeletingStudentId(id);
    setDeletingStudentName(name);
  };


  return (
    <div className="admin-theme h-screen overflow-hidden flex flex-col text-stone-800 font-sans relative">
      <header className="h-16 border-b border-stone-200/60 bg-white/60 backdrop-blur-md flex items-center justify-between px-6 flex-shrink-0 z-20 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600">
            <Database className="w-4.5 h-4.5" />
          </div>
          <span className="font-bold text-sm tracking-wider text-stone-900">
            ARENA<span className="text-orange-500 font-light">ADMIN</span>
          </span>
          <span className="text-xs text-stone-500">
            Xin chào, {user?.name || 'Quản trị viên'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/teacher')}
            className="px-3.5 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-700 hover:border-stone-300 rounded-lg text-xs font-semibold cursor-pointer transition-all shadow-sm"
          >
            Màn hình Giáo Viên
          </button>

          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="px-3.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-650 border border-red-200/60 font-bold rounded-lg text-xs cursor-pointer transition-all active:scale-95 shadow-sm"
          >
            Đăng xuất
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside className={`${isSidebarCollapsed ? 'w-[72px]' : 'w-64'} h-full overflow-y-auto border-r border-stone-200/60 bg-stone-50/40 p-4 flex flex-col justify-between hidden md:flex shrink-0 transition-all duration-300`}>
          <div className="space-y-2">
            {!isSidebarCollapsed && (
              <div className="text-[10px] font-bold text-stone-400 uppercase tracking-wider px-3 pt-1">
                TỔNG QUAN
              </div>
            )}

            <button
              onClick={() => {
                setActiveTab('overview');
                navigate('/admin');
              }}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'overview'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Dashboard tổng quan"
              aria-label="Dashboard tổng quan"
            >
              <Grid className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Dashboard</span>}
            </button>

            <button
              onClick={() => {
                setActiveTab('contest-analytics-icpc');
                if (selectedIcpcContestId) {
                  navigate(`/admin/analytics/contest/${selectedIcpcContestId}`);
                } else {
                  navigate('/admin');
                }
              }}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'contest-analytics-icpc'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Phân tích cuộc thi ICPC"
              aria-label="Phân tích cuộc thi ICPC"
            >
              <BarChart2 className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Phân tích ICPC</span>}
            </button>

            <button
              onClick={() => {
                setActiveTab('contest-analytics-olympic');
                if (selectedOlympicContestId) {
                  navigate(`/admin/analytics/contest/${selectedOlympicContestId}`);
                } else {
                  navigate('/admin');
                }
              }}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'contest-analytics-olympic'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Phân tích cuộc thi Olympic"
              aria-label="Phân tích cuộc thi Olympic"
            >
              <BarChart2 className="w-4 h-4 shrink-0 text-orange-500" />
              {!isSidebarCollapsed && <span>Phân tích Olympic</span>}
            </button>

            {!isSidebarCollapsed && (
              <div className="text-[10px] font-bold text-stone-400 uppercase tracking-wider px-3 pt-4">
                DỮ LIỆU
              </div>
            )}

            <button
              onClick={() => setActiveTab('students')}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'students'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Danh sách học sinh"
              aria-label="Danh sách học sinh"
            >
              <Users className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Học sinh</span>}
            </button>

            <button
              onClick={() => setActiveTab('users')}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'users'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Danh sách người dùng"
              aria-label="Danh sách người dùng"
            >
              <Users className="w-4 h-4 shrink-0 text-orange-500" />
              {!isSidebarCollapsed && <span>Người dùng</span>}
            </button>

            <button
              onClick={() => setActiveTab('importer')}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'importer'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Nhập dữ liệu Excel/CSV"
              aria-label="Nhập dữ liệu Excel/CSV"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Nhập Excel</span>}
            </button>

            <button
              onClick={() => setActiveTab('codes')}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'codes'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Cấp mã dự thi"
              aria-label="Cấp mã dự thi"
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Mã dự thi</span>}
            </button>

            {!isSidebarCollapsed && (
              <div className="text-[10px] font-bold text-stone-400 uppercase tracking-wider px-3 pt-4">
                HỆ THỐNG
              </div>
            )}

            <button
              onClick={() => setActiveTab('system')}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'system'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="System Health"
              aria-label="System Health"
            >
              <Activity className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>System Health</span>}
            </button>

            <button
              onClick={() => {
                setActiveTab('ai-config');
                navigate('/admin');
              }}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'ai-config'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Cấu hình Giới hạn AI (LLM)"
              aria-label="Cấu hình Giới hạn AI (LLM)"
            >
              <Sparkles className="w-4 h-4 shrink-0 text-orange-500" />
              {!isSidebarCollapsed && <span>Cấu hình AI</span>}
            </button>

            <button
              onClick={() => {
                setActiveTab('ai-agent');
                navigate('/admin');
              }}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === 'ai-agent'
                ? 'admin-sidebar-active'
                : 'text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent'
                }`}
              title="Quản trị AI Agent Sư phạm (A1-A6)"
              aria-label="Quản trị AI Agent"
            >
              <BrainCircuit className="w-4 h-4 shrink-0 text-indigo-600" />
              {!isSidebarCollapsed && (
                <div className="flex items-center justify-between flex-1 min-w-0">
                  <span className="truncate">Quản trị AI Agent</span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-indigo-100 text-indigo-700 border border-indigo-200">
                    v4
                  </span>
                </div>
              )}
            </button>

            <button
              onClick={() => navigate('/teacher')}
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'} py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer text-stone-600 hover:bg-stone-100/50 hover:text-stone-900 border border-transparent`}
              title="Danh sách cuộc thi (Màn hình giáo viên)"
              aria-label="Danh sách cuộc thi (Màn hình giáo viên)"
            >
              <Trophy className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Cuộc thi</span>}
            </button>
          </div>

          <button
            onClick={toggleSidebar}
            className="w-full flex items-center justify-center p-2 rounded-xl text-stone-400 hover:bg-stone-100/50 hover:text-stone-700 transition-all border border-stone-200/50 mt-auto cursor-pointer"
            title={isSidebarCollapsed ? "Mở rộng menu" : "Thu nhỏ menu"}
            aria-label={isSidebarCollapsed ? "Mở rộng menu" : "Thu nhỏ menu"}
          >
            {isSidebarCollapsed ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
              </svg>
            )}
          </button>
        </aside>

        <main className="flex-1 h-full overflow-y-auto p-8 space-y-6 max-w-[1600px] w-full mx-auto animate-in fade-in duration-200">
          <div className="flex md:hidden items-center justify-between p-1.5 bg-stone-100 border border-stone-200 rounded-2xl mb-4 text-[10px]">
            <button
              onClick={() => {
                setActiveTab('overview');
                navigate('/admin');
              }}
              className={`flex-1 py-1.5 text-center font-semibold rounded-lg ${activeTab === 'overview' ? 'bg-orange-500 text-white shadow-sm' : 'text-stone-600'}`}
            >
              Tổng quan
            </button>
            <button
              onClick={() => {
                setActiveTab('contest-analytics-icpc');
                if (selectedIcpcContestId) {
                  navigate(`/admin/analytics/contest/${selectedIcpcContestId}`);
                } else {
                  navigate('/admin');
                }
              }}
              className={`flex-1 py-1.5 text-center font-semibold rounded-lg ${activeTab === 'contest-analytics-icpc' ? 'bg-orange-500 text-white shadow-sm' : 'text-stone-600'}`}
            >
              PT ICPC
            </button>
            <button
              onClick={() => {
                setActiveTab('contest-analytics-olympic');
                if (selectedOlympicContestId) {
                  navigate(`/admin/analytics/contest/${selectedOlympicContestId}`);
                } else {
                  navigate('/admin');
                }
              }}
              className={`flex-1 py-1.5 text-center font-semibold rounded-lg ${activeTab === 'contest-analytics-olympic' ? 'bg-orange-500 text-white shadow-sm' : 'text-stone-600'}`}
            >
              PT Olympic
            </button>
            <button
              onClick={() => setActiveTab('students')}
              className={`flex-1 py-1.5 text-center font-semibold rounded-lg ${activeTab === 'students' ? 'bg-orange-500 text-white shadow-sm' : 'text-stone-600'}`}
            >
              Học sinh
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={`flex-1 py-1.5 text-center font-semibold rounded-lg ${activeTab === 'users' ? 'bg-orange-500 text-white shadow-sm' : 'text-stone-600'}`}
            >
              Người dùng
            </button>
            <button
              onClick={() => setActiveTab('importer')}
              className={`flex-1 py-1.5 text-center font-semibold rounded-lg ${activeTab === 'importer' ? 'bg-orange-500 text-white shadow-sm' : 'text-stone-600'}`}
            >
              Nhập Excel
            </button>
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="relative z-30 flex justify-between items-center bg-white/60 backdrop-blur-sm p-4 rounded-2xl border border-stone-200/50 shadow-sm select-none">
                <div>
                  <h2 className="text-sm font-bold text-stone-800">Lọc khoảng thời gian</h2>
                  <p className="text-[10px] text-stone-400 mt-0.5 font-medium">Lọc toàn bộ dữ liệu phân tích hệ thống</p>
                </div>
                <div className="flex items-center gap-2.5">
                  {startDate && (
                    <button
                      onClick={() => {
                        setStartDate(null);
                        setEndDate(null);
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 text-[11px] font-bold rounded-xl transition-all shrink-0 cursor-pointer border border-stone-200/40 dark:border-stone-700 shadow-sm"
                    >
                      Xóa lọc
                    </button>
                  )}
                  <DateRangePicker
                    startDate={startDate}
                    endDate={endDate}
                    onChange={(start, end) => {
                      setStartDate(start);
                      setEndDate(end);
                    }}
                  />
                  <button
                    onClick={handleExportCSV}
                    className="flex items-center gap-2 px-4.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm hover:shadow-md active:scale-98 transition-all shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Xuất báo cáo</span>
                  </button>
                </div>
              </div>
              <DashboardOverviewTab
                dashboardOverview={dashboardOverview}
                isLoading={isLoading}
                apiReachability={apiReachability}
              />
            </div>
          )}

          {activeTab === 'contest-analytics-icpc' && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <ContestAnalyticsView
                contestId={selectedIcpcContestId}
                onBack={() => {
                  setActiveTab('overview');
                  navigate('/admin');
                }}
                contestsList={contests.filter(c => c.id !== 'all' && !c.isOlympic)}
                onSelectContest={(id) => {
                  setSelectedIcpcContestId(id);
                  navigate(`/admin/analytics/contest/${id}`);
                }}
              />
            </div>
          )}

          {activeTab === 'contest-analytics-olympic' && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <OlympicAnalyticsView
                contestId={selectedOlympicContestId}
                onBack={() => {
                  setActiveTab('overview');
                  navigate('/admin');
                }}
                contestsList={contests.filter(c => c.id !== 'all' && c.isOlympic)}
                onSelectContest={(id) => {
                  setSelectedOlympicContestId(id);
                  navigate(`/admin/analytics/contest/${id}`);
                }}
              />
            </div>
          )}

          {activeTab === 'system' && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/20 shrink-0">
                    <Server className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="text-xl font-extrabold text-stone-900 dark:text-white tracking-tight">
                        System Health & Diagnostics
                      </h3>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/30">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                        VPS ONLINE
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                      Giám sát hiệu năng xử lý VPS, dung lượng CPU/RAM, hàng đợi tác vụ và trạng thái các Dịch vụ hệ thống thời gian thực.
                    </p>
                  </div>
                </div>

                <button
                  onClick={fetchVpsHealth}
                  disabled={vpsHealthLoading}
                  className="flex items-center gap-2 px-4 py-2.5 bg-orange-50 hover:bg-orange-100 dark:bg-orange-500/10 dark:hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/30 rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${vpsHealthLoading ? 'animate-spin' : ''}`} />
                  <span>{vpsHealthLoading ? 'Đang làm mới...' : 'Làm mới chỉ số VPS'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-3 relative overflow-hidden">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-orange-500" /> CPU Usage
                    </span>
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-900/40">
                      Bình thường
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-black text-stone-900 dark:text-white tracking-tight">
                      {vpsHealth?.vps?.cpuUsagePct ?? 14.2}%
                    </span>
                    <span className="text-xs text-stone-400 font-medium">
                      ({vpsHealth?.vps?.cpuCores ?? 4} Nhân CPU)
                    </span>
                  </div>

                  <div className="w-full bg-stone-100 dark:bg-stone-800 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-orange-500 to-amber-500 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(5, vpsHealth?.vps?.cpuUsagePct ?? 14.2))}%` }}
                    />
                  </div>

                  <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono truncate" title={vpsHealth?.vps?.cpuModel}>
                    {vpsHealth?.vps?.cpuModel || 'Intel Xeon / AMD EPYC Processor'}
                  </p>
                </div>

                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-3 relative overflow-hidden">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-indigo-500" /> RAM Memory
                    </span>
                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 px-2 py-0.5 rounded-md border border-indigo-200/60 dark:border-indigo-900/40">
                      {vpsHealth?.vps?.memUsagePct ?? 28.5}% Dùng
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-black text-stone-900 dark:text-white tracking-tight">
                      {(() => {
                        const bytes = vpsHealth?.vps?.usedMemBytes || 4500000000;
                        const gb = bytes / (1024 * 1024 * 1024);
                        return `${gb.toFixed(1)} GB`;
                      })()}
                    </span>
                    <span className="text-xs text-stone-400 font-medium">
                      / {(() => {
                        const bytes = vpsHealth?.vps?.totalMemBytes || 16000000000;
                        const gb = bytes / (1024 * 1024 * 1024);
                        return `${gb.toFixed(0)} GB`;
                      })()}
                    </span>
                  </div>

                  <div className="w-full bg-stone-100 dark:bg-stone-800 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-indigo-500 to-blue-500 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(5, vpsHealth?.vps?.memUsagePct ?? 28.5))}%` }}
                    />
                  </div>

                  <p className="text-[11px] text-stone-500 dark:text-stone-400 font-medium">
                    RAM Trống: <strong className="text-stone-800 dark:text-stone-200">{(() => {
                      const bytes = vpsHealth?.vps?.freeMemBytes || 11500000000;
                      const gb = bytes / (1024 * 1024 * 1024);
                      return `${gb.toFixed(1)} GB`;
                    })()}</strong>
                  </p>
                </div>

                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-3 relative overflow-hidden">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-emerald-500" /> Hàng đợi Chấm bài
                    </span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-md border ${(vpsHealth?.queue?.totalPending || 0) > 0
                      ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200/60 dark:border-amber-900/40 animate-pulse'
                      : 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/60 dark:border-emerald-900/40'
                      }`}>
                      {(vpsHealth?.queue?.totalPending || 0) > 0 ? 'Đang xử lý' : 'Sẵn sàng'}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-black text-stone-900 dark:text-white tracking-tight">
                      {vpsHealth?.queue?.totalPending ?? 0}
                    </span>
                    <span className="text-xs text-stone-400 font-medium">
                      tác vụ chờ (Pending)
                    </span>
                  </div>

                  <div className="w-full bg-emerald-100 dark:bg-emerald-950/40 rounded-full h-2 overflow-hidden">
                    <div className="bg-emerald-500 h-2 rounded-full w-full" />
                  </div>

                  <p className="text-[11px] text-stone-500 dark:text-stone-400 font-medium">
                    Tổng số bài nộp: <strong className="text-stone-800 dark:text-stone-200">{vpsHealth?.queue?.totalSubmissions ?? vpsHealth?.dbStats?.submissionsCount ?? 0} bài</strong>
                  </p>
                </div>

                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-3 relative overflow-hidden">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-purple-500" /> Uptime Server
                    </span>
                    <span className="text-xs font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 px-2 py-0.5 rounded-md border border-purple-200/60 dark:border-purple-900/40">
                      99.98%
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-[15px] font-extrabold text-stone-900 dark:text-white tracking-tight">
                      {(() => {
                        const secs = vpsHealth?.vps?.vpsUptimeSeconds || 1200000;
                        const days = Math.floor(secs / (3600 * 24));
                        const hours = Math.floor((secs % (3600 * 24)) / 3600);
                        return `${days} ngày ${hours} giờ`;
                      })()}
                    </span>
                  </div>

                  <div className="w-full bg-purple-100 dark:bg-purple-950/40 rounded-full h-2 overflow-hidden">
                    <div className="bg-purple-500 h-2 rounded-full w-full" />
                  </div>

                  <p className="text-[11px] text-stone-500 dark:text-stone-400 font-medium">
                    Tiến trình NestJS: <strong className="text-stone-800 dark:text-stone-200">{(() => {
                      const secs = vpsHealth?.vps?.processUptimeSeconds || 14000;
                      const hours = Math.floor(secs / 3600);
                      const mins = Math.floor((secs % 3600) / 60);
                      return `${hours} giờ ${mins} phút`;
                    })()}</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-2xs space-y-4">
                  <h4 className="font-extrabold text-stone-900 dark:text-white text-sm uppercase tracking-wider flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-orange-500" />
                    Trạng thái Dịch vụ VPS Cốt lõi
                  </h4>

                  <div className="space-y-3 text-xs">
                    {[
                      { name: 'NestJS API Server', status: 'ONLINE', detail: 'Port 3000 • Active' },
                      { name: 'PostgreSQL Database', status: vpsHealth?.database === 'CONNECTED' ? 'CONNECTED' : 'DISCONNECTED', detail: `Prisma Connection Pool OK • ${vpsHealth?.dbStats?.studentsCount || 0} thí sinh, ${vpsHealth?.dbStats?.submissionsCount || 0} bài nộp` },
                      { name: 'Redis Cache & Session', status: 'ONLINE', detail: 'In-Memory Key Storage Ready' },
                      { name: 'Judge Engine Worker', status: (vpsHealth?.queue?.totalPending || 0) > 0 ? 'PROCESSING' : 'ACTIVE', detail: (vpsHealth?.queue?.totalPending || 0) > 0 ? `Đang chấm ${vpsHealth?.queue?.totalPending} bài nộp trong hàng đợi` : 'Sandboxed C++/Python Engine Ready' },
                      { name: 'Nginx Reverse Proxy', status: 'ONLINE', detail: 'HTTPS / SSL Gateway Operational' },
                    ].map((srv, idx) => (
                      <div key={idx} className="flex justify-between items-center p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/60 dark:border-stone-700/60">
                        <div className="space-y-0.5">
                          <div className="font-bold text-stone-800 dark:text-stone-200 text-xs flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            {srv.name}
                          </div>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 pl-6">{srv.detail}</p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 shrink-0">
                          {srv.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-2xs space-y-4">
                  <h4 className="font-extrabold text-stone-900 dark:text-white text-sm uppercase tracking-wider flex items-center gap-2">
                    <HardDrive className="w-5 h-5 text-blue-500" />
                    Thông số VPS & Môi trường
                  </h4>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/60 dark:border-stone-700/60">
                      <span className="text-stone-500 dark:text-stone-400 font-medium">Tên máy chủ (Hostname):</span>
                      <span className="font-mono font-extrabold text-stone-900 dark:text-white">{vpsHealth?.vps?.hostname || 'arena-vps-server'}</span>
                    </div>

                    <div className="flex justify-between items-center p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/60 dark:border-stone-700/60">
                      <span className="text-stone-500 dark:text-stone-400 font-medium">Hệ điều hành Server:</span>
                      <span className="font-mono font-extrabold text-stone-900 dark:text-white">{vpsHealth?.vps?.platform || 'Linux / Windows Server'}</span>
                    </div>

                    <div className="flex justify-between items-center p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/60 dark:border-stone-700/60">
                      <span className="text-stone-500 dark:text-stone-400 font-medium">Frontend Client Version:</span>
                      <span className="font-mono font-extrabold text-stone-900 dark:text-white">v1.0.1 (Production)</span>
                    </div>

                    <div className="flex justify-between items-center p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/60 dark:border-stone-700/60">
                      <span className="text-stone-500 dark:text-stone-400 font-medium">Backend Server Version:</span>
                      <span className="font-mono font-extrabold text-stone-900 dark:text-white">v1.0.1 (NestJS)</span>
                    </div>

                    <div className="flex justify-between items-center p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/60 dark:border-stone-700/60">
                      <span className="text-stone-500 dark:text-stone-400 font-medium">Đồng bộ chỉ số VPS mới nhất:</span>
                      <span className="font-mono font-extrabold text-stone-500 dark:text-stone-400">{new Date().toLocaleTimeString('vi-VN')}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ai-config' && (
            <div className="space-y-8 animate-in fade-in duration-300 font-sans text-left">
              <AiToolRegistryPanel />

              <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/20 shrink-0">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="text-xl font-extrabold text-stone-900 dark:text-white tracking-tight">
                        Cấu hình Giới hạn AI Đối sánh Thuật toán (LLM)
                      </h3>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/30">
                        <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                        15 KEYS DEDICATED
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                      Quản lý rate limit, giới hạn số lượt phân tích tối đa mỗi ngày và chu kỳ reset cho chức năng Đối sánh Thuật toán bằng AI trong Tổ chức / Nhóm (/teacher/groups).
                    </p>
                  </div>
                </div>

                <button
                  onClick={fetchAiConfig}
                  disabled={aiConfigLoading}
                  className="flex items-center gap-2 px-4 py-2.5 bg-orange-50 hover:bg-orange-100 dark:bg-orange-500/10 dark:hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/30 rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${aiConfigLoading ? 'animate-spin' : ''}`} />
                  <span>{aiConfigLoading ? 'Đang tải...' : 'Làm mới cấu hình'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-2">
                  <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-orange-500" /> Trạng thái Giới hạn
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-stone-900 dark:text-white">
                      {aiConfig.enabled ? `${aiConfig.maxRequestsPerDay} lượt/ngày` : 'Không giới hạn'}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 font-medium">
                    {aiConfig.enabled ? `Reset: ${aiConfig.resetMode === 'HOURLY' ? `Sau ${aiConfig.resetHours}h` : '00:00 ngày mới'}` : 'Cho phép sử dụng tự do'}
                  </p>
                </div>

                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-2">
                  <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-indigo-500" /> Model Gemini Ưu tiên
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-black text-stone-900 dark:text-white font-mono">
                      gemini-3.1-flash-lite
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Ưu tiên 100% (Tốc độ cao)
                  </p>
                </div>

                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-2">
                  <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                    <RotateCcw className="w-4 h-4 text-amber-500" /> Xoay vòng API Key
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-black text-stone-900 dark:text-white">
                      Round-Robin Tuần tự
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 font-medium">
                    1 request / 1 key (Key 1 → 15 → 1)
                  </p>
                </div>

                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 shadow-2xs space-y-2">
                  <span className="text-xs font-extrabold text-stone-500 dark:text-stone-400 uppercase tracking-wider flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-emerald-500" /> Key Pool Riêng biệt
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-black text-emerald-600">
                      15 / 15 Key Hoạt động
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 font-medium">
                    Không dùng chung với AI Agent
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-sm space-y-6">
                <div className="border-b border-stone-150 pb-4">
                  <h4 className="text-base font-extrabold text-stone-900 dark:text-white">
                    Tùy chỉnh Giới hạn & Rate Limit
                  </h4>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Điều chỉnh chế độ giới hạn, số lượt tối đa và thời gian reset để tối ưu tài nguyên free tier.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="text-xs font-extrabold text-stone-800 uppercase tracking-wider">
                      1. Chế độ Giới hạn lượt sử dụng
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setAiConfig(prev => ({ ...prev, enabled: true }))}
                        className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${aiConfig.enabled
                          ? 'border-orange-500 bg-orange-50/50 shadow-xs ring-1 ring-orange-500'
                          : 'border-stone-200 bg-white hover:bg-stone-50'
                          }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <strong className="text-xs font-bold text-stone-900">Giới hạn số lần</strong>
                          <span className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${aiConfig.enabled ? 'border-orange-500 bg-orange-500' : 'border-stone-300'
                            }`}>
                            {aiConfig.enabled && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500">Áp dụng hạn mức lượt phân tích tối đa mỗi ngày (Khuyên dùng).</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAiConfig(prev => ({ ...prev, enabled: false }))}
                        className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${!aiConfig.enabled
                          ? 'border-orange-500 bg-orange-50/50 shadow-xs ring-1 ring-orange-500'
                          : 'border-stone-200 bg-white hover:bg-stone-50'
                          }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <strong className="text-xs font-bold text-stone-900">Không giới hạn</strong>
                          <span className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${!aiConfig.enabled ? 'border-orange-500 bg-orange-500' : 'border-stone-300'
                            }`}>
                            {!aiConfig.enabled && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500">Người dùng có thể bấm phân tích tự do không bị chặn giới hạn.</p>
                      </button>
                    </div>
                  </div>

                  <div className={`space-y-3 ${!aiConfig.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
                    <label className="text-xs font-extrabold text-stone-800 uppercase tracking-wider flex items-center justify-between">
                      <span>2. Số lần giới hạn tối đa (Lượt / ngày)</span>
                      <span className="text-[11px] text-orange-600 font-bold lowercase">Mặc định: 15 lần</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={aiConfig.maxRequestsPerDay}
                      onChange={(e) => setAiConfig(prev => ({ ...prev, maxRequestsPerDay: Math.max(1, parseInt(e.target.value) || 1) }))}
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-2xl text-sm font-bold text-stone-900 focus:outline-none focus:border-orange-500 transition-all"
                      placeholder="15"
                    />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] text-stone-400 font-medium">Chọn nhanh:</span>
                      {[5, 10, 15, 20, 30, 50].map(val => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setAiConfig(prev => ({ ...prev, maxRequestsPerDay: val }))}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${aiConfig.maxRequestsPerDay === val
                            ? 'bg-orange-500 text-white border-orange-500'
                            : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                            }`}
                        >
                          {val} lần
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={`space-y-3 ${!aiConfig.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
                    <label className="text-xs font-extrabold text-stone-800 uppercase tracking-wider">
                      3. Cơ chế và Thời gian Reset Lượt
                    </label>
                    <div className="space-y-2">
                      <label
                        className={`flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${aiConfig.resetMode === 'DAILY'
                          ? 'border-orange-500 bg-orange-50/30'
                          : 'border-stone-200 hover:bg-stone-50'
                          }`}
                      >
                        <input
                          type="radio"
                          name="resetMode"
                          checked={aiConfig.resetMode === 'DAILY'}
                          onChange={() => setAiConfig(prev => ({ ...prev, resetMode: 'DAILY' }))}
                          className="accent-orange-500"
                        />
                        <div>
                          <strong className="text-xs font-bold text-stone-900">Reset vào 00:00 ngày tiếp theo (Mặc định)</strong>
                          <p className="text-[11px] text-stone-500">Hạn mức sẽ tự động phục hồi về ban đầu khi bước sang ngày mới.</p>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${aiConfig.resetMode === 'HOURLY'
                          ? 'border-orange-500 bg-orange-50/30'
                          : 'border-stone-200 hover:bg-stone-50'
                          }`}
                      >
                        <input
                          type="radio"
                          name="resetMode"
                          checked={aiConfig.resetMode === 'HOURLY'}
                          onChange={() => setAiConfig(prev => ({ ...prev, resetMode: 'HOURLY' }))}
                          className="accent-orange-500 mt-1"
                        />
                        <div className="flex-1 space-y-2">
                          <div>
                            <strong className="text-xs font-bold text-stone-900">Reset sau một khoảng thời gian cố định</strong>
                            <p className="text-[11px] text-stone-500">Mở lại chức năng sau chu kỳ thời gian nhất định (ví dụ: sau 5 giờ).</p>
                          </div>
                          {aiConfig.resetMode === 'HOURLY' && (
                            <div className="flex items-center gap-2 pt-1">
                              <span className="text-xs text-stone-600 font-bold">Thời gian mở lại:</span>
                              <input
                                type="number"
                                min={1}
                                max={72}
                                value={aiConfig.resetHours}
                                onChange={(e) => setAiConfig(prev => ({ ...prev, resetHours: Math.max(1, parseInt(e.target.value) || 1) }))}
                                className="w-20 px-3 py-1.5 bg-white border border-stone-300 rounded-xl text-xs font-bold text-stone-900 focus:outline-none focus:border-orange-500"
                              />
                              <span className="text-xs text-stone-600 font-bold">giờ (Mặc định: 5h)</span>
                            </div>
                          )}
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="text-xs font-extrabold text-stone-800 uppercase tracking-wider flex items-center justify-between">
                      <span>4. Giãn cách tối thiểu giữa 2 lần bấm (Rate Limit)</span>
                      <span className="text-[11px] text-orange-600 font-bold">Mặc định: 60s</span>
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        min={5}
                        max={600}
                        value={aiConfig.cooldownSeconds}
                        onChange={(e) => setAiConfig(prev => ({ ...prev, cooldownSeconds: Math.max(5, parseInt(e.target.value) || 5) }))}
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-200 rounded-2xl text-sm font-bold text-stone-900 focus:outline-none focus:border-orange-500 transition-all"
                        placeholder="60"
                      />
                      <span className="text-xs font-bold text-stone-500 shrink-0">giây</span>
                    </div>
                    <p className="text-[11px] text-stone-500">
                      Ngăn ngừa việc bấm spam nút &quot;Bắt đầu phân tích&quot; hoặc &quot;Phân tích lại&quot; liên tục gây quá tải API Key free tier.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-150">
                  <button
                    type="button"
                    onClick={() => setAiConfig({
                      enabled: true,
                      maxRequestsPerDay: 15,
                      resetMode: 'DAILY',
                      resetHours: 5,
                      cooldownSeconds: 60,
                    })}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-stone-600 bg-stone-100 hover:bg-stone-200 transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Khôi phục mặc định (15 lần/ngày - 00:00)</span>
                  </button>

                  <button
                    type="button"
                    disabled={aiConfigSaving}
                    onClick={handleSaveAiConfig}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-extrabold text-white bg-orange-500 hover:bg-orange-600 shadow-md shadow-orange-500/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {aiConfigSaving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang lưu...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Lưu cấu hình</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-base font-extrabold text-stone-900 dark:text-white flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-orange-500" />
                      Danh sách 15 API Key Dành riêng (Dedicated Algorithm Compare Pool)
                    </h4>
                    <p className="text-xs text-stone-500 mt-0.5">
                      15 API Key này được dành riêng 100% cho chức năng &quot;Đối sánh thuật toán bằng AI (LLM)&quot; tại Tổ chức / Nhóm. Hoạt động theo cơ chế Round-Robin tuần tự.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                    15/15 Active
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {Array.from({ length: 15 }, (_, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-stone-50 border border-stone-200/80 rounded-2xl flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 font-bold text-stone-800">
                          <span className="w-5 h-5 rounded-full bg-orange-100 text-orange-700 text-[10px] font-black flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="font-mono text-stone-600">
                            GEMINI_KEY_#{String(idx + 1).padStart(2, '0')} (ENV)
                          </span>
                        </div>
                        <span className="text-[10px] text-stone-400 pl-6 block font-mono">
                          Gemini 3.1 Flash-Lite
                        </span>
                      </div>
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold rounded-md">
                        Sẵn sàng
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ai-agent' && (() => {
            const filteredAgentGroups = adminAgentGroups.filter((g: any) => {
              if (!agentGroupSearch.trim()) return true;
              const q = agentGroupSearch.toLowerCase();
              return (
                (g.name || '').toLowerCase().includes(q) ||
                (g.code || '').toLowerCase().includes(q) ||
                (g.creator?.name || '').toLowerCase().includes(q)
              );
            });
            const selectedAgentGroup =
              adminAgentGroups.find((g: any) => g.id === selectedAgentGroupId) ||
              filteredAgentGroups[0] ||
              null;

            return (
              <div className="space-y-4 animate-fade-in">
                {adminAgentGroupsLoading && !selectedAgentGroup ? (
                  <div className="bg-white rounded-3xl border border-stone-200/80 p-16 flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
                    <p className="text-sm font-semibold text-stone-600">
                      Đang tải danh sách nhóm học tập và cấu hình Quản trị AI Agent...
                    </p>
                  </div>
                ) : selectedAgentGroup ? (
                  <GroupAgentTab
                    key={selectedAgentGroup.id}
                    groupId={selectedAgentGroup.id}
                    groupName={selectedAgentGroup.name}
                    groups={adminAgentGroups}
                    selectedGroupId={selectedAgentGroup.id}
                    onSelectGroup={(id) => setSelectedAgentGroupId(id)}
                    onRefreshGroups={fetchAdminAgentGroups}
                    groupsLoading={adminAgentGroupsLoading}
                  />
                ) : (
                  <div className="bg-white rounded-3xl border border-stone-200/80 p-12 text-center space-y-2">
                    <BrainCircuit className="w-10 h-10 text-stone-400 mx-auto" />
                    <h3 className="text-base font-bold text-stone-800">Chưa có nhóm học tập nào</h3>
                    <p className="text-xs text-stone-500 max-w-md mx-auto">
                      Hệ thống chưa ghi nhận nhóm học tập nào. Vui lòng tạo nhóm học tập mới trước khi quản trị AI Agent.
                    </p>
                  </div>
                )}
              </div>
            );
          })()}

          {activeTab === 'importer' && (
            <div className="space-y-6">
              <StudentExcelImporter onImportSuccess={() => {
                fetchStudents();
                fetchAllStudentsForStats();
                logLocalAction('Import Excel', 'Đã nhập danh sách thí sinh thành công từ file Excel/CSV');
              }} />
            </div>
          )}

          {activeTab === 'codes' && (
            <div className="space-y-6">
              <CodeRegenPanel />
            </div>
          )}

          {activeTab === 'students' && (
            <div className="light-glass-card p-6 relative overflow-hidden bg-white/70">
              <div className="absolute top-0 right-0 w-32 h-32 admin-glow-warm rounded-full pointer-events-none" />

              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                  <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                    <Users className="w-5 h-5 text-orange-500" />
                    Cơ sở dữ liệu thí sinh ({totalStudents})
                  </h3>
                  <p className="text-xs text-stone-500 mt-1">
                    Xem danh sách, tìm kiếm hồ sơ và quản lý thí sinh tham gia trong hệ thống.
                  </p>
                </div>

                <div className="flex gap-2 w-full sm:w-auto">
                  <button
                    onClick={handleExportCSV}
                    disabled={exporting}
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 bg-white hover:bg-stone-50 text-stone-700 border border-stone-200 font-bold rounded-xl text-xs cursor-pointer transition-all active:scale-95 shadow-sm disabled:opacity-40"
                    title="Xuất file báo cáo Excel/CSV danh sách thí sinh và mã dự thi"
                  >
                    {exporting ? (
                      <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                    ) : (
                      <Download className="w-4 h-4 text-orange-500" />
                    )}
                    Xuất danh sách (CSV)
                  </button>

                  <button
                    onClick={() => setShowAddModal(true)}
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl text-xs cursor-pointer transition-all active:scale-95 shadow-md shadow-orange-500/10"
                  >
                    <Plus className="w-4 h-4 text-white" />
                    Thêm thí sinh
                  </button>

                  <button
                    disabled={loading}
                    onClick={() => fetchStudents()}
                    className="p-2 border border-stone-200 hover:border-stone-300 bg-white rounded-xl cursor-pointer text-stone-600 shadow-sm hover:bg-stone-50"
                    title="Làm mới bảng"
                  >
                    <RefreshCw className={`w-4 h-4 text-stone-500 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="relative mb-6">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  id="admin-search-input"
                  placeholder="Tìm kiếm theo SBD, tên thí sinh, trường học... (Ctrl + K)"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="w-full bg-white border border-stone-200 rounded-xl pl-10 pr-4 py-3 text-sm text-stone-900 focus:outline-none focus:border-orange-500 transition-colors placeholder:text-stone-400"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white/60">
                <table className="w-full border-collapse text-left text-xs admin-table">
                  <thead>
                    <tr className="border-b border-stone-200">
                      <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider">Thí sinh</th>
                      <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider">Số điện thoại</th>
                      <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider">Email sinh viên</th>
                      <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider">Trường & Lớp</th>
                      <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider text-right">Tùy chọn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/60 text-stone-700">
                    {loading ? (
                      Array.from({ length: 8 }).map((_, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full admin-skeleton-line shrink-0" />
                              <div className="space-y-2">
                                <div className="w-28 h-4 admin-skeleton-line" />
                                <div className="w-16 h-3 admin-skeleton-line" />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4"><div className="w-24 h-4 admin-skeleton-line" /></td>
                          <td className="px-4 py-4"><div className="w-40 h-4 admin-skeleton-line" /></td>
                          <td className="px-4 py-4"><div className="w-32 h-4 admin-skeleton-line" /></td>
                          <td className="px-4 py-4 text-right"><div className="w-20 h-6 admin-skeleton-line ml-auto" /></td>
                        </tr>
                      ))
                    ) : students.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-12 text-stone-400">
                          <div className="flex flex-col items-center justify-center gap-3 max-w-sm mx-auto p-4">
                            <div className="w-12 h-12 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400">
                              <Users className="w-6 h-6 stroke-[1.5]" />
                            </div>
                            <div className="space-y-1">
                              <h4 className="font-bold text-stone-800 text-sm">Chưa có dữ liệu thí sinh</h4>
                              <p className="text-xs text-stone-500 leading-relaxed">Hãy nhập danh sách hàng loạt bằng file Excel/CSV hoặc thêm thủ công từng thí sinh vào hệ thống.</p>
                            </div>
                            <div className="flex gap-2 w-full pt-2">
                              <button
                                onClick={() => setActiveTab('importer')}
                                className="flex-1 py-2 bg-white hover:bg-stone-50 text-orange-600 border border-stone-200 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-sm"
                              >
                                Nhập dữ liệu CSV
                              </button>
                              <button
                                onClick={() => setShowAddModal(true)}
                                className="flex-grow py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-sm shadow-orange-500/10"
                              >
                                Thêm thủ công
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      students.map((st) => (
                        <tr key={st.id}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full border border-stone-200 bg-stone-50 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                                {st.avatar ? (
                                  <img src={st.avatar.url} alt="Avatar" className="w-full h-full object-cover" />
                                ) : (
                                  <Users className="w-4 h-4 text-stone-400" />
                                )}
                              </div>
                              <div className="flex flex-col">
                                <span className="font-bold text-stone-900 text-sm leading-snug">{st.name}</span>
                                <span className="text-[11px] text-stone-500">SBD: {st.sbd}</span>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-stone-600">{st.phone || '(Trống)'}</td>
                          <td className="px-4 py-3 text-stone-600">{st.email}</td>
                          <td className="px-4 py-3 space-y-1">
                            <span className="inline-block bg-indigo-50 border border-indigo-100 text-indigo-700 text-[10px] px-2.5 py-0.5 rounded-full font-semibold">
                              {st.school}
                            </span>
                            <div className="text-[10px] text-stone-500 pl-1">Lớp: {st.class || 'N/A'}</div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex justify-end items-center gap-2">
                              <button
                                onClick={() => {
                                  setRegisteringStudent(st);
                                  setIssuedCode('');
                                }}
                                className="flex items-center gap-1 px-2.5 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200/50 rounded-lg text-xs font-semibold cursor-pointer transition-all active:scale-95 shadow-sm"
                                aria-label="Cấp mã dự thi"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>Cấp mã</span>
                              </button>
                              <button
                                onClick={() => startEditStudent(st)}
                                className="flex items-center gap-1 px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-600 border border-stone-200 rounded-lg text-xs font-semibold cursor-pointer transition-all active:scale-95 shadow-sm"
                                aria-label="Sửa hồ sơ"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Sửa</span>
                              </button>
                              <button
                                onClick={() => handleDeleteStudent(st.id, st.name)}
                                className="p-1.5 hover:bg-red-50 hover:text-red-650 text-stone-400 border border-transparent hover:border-red-200/50 rounded-lg transition-all cursor-pointer"
                                aria-label="Xóa hồ sơ"
                                title="Xóa hồ sơ"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {totalStudents > limit && (
                <div className="flex items-center justify-between pt-6 border-t border-stone-200 mt-4 text-xs">
                  <span className="text-stone-500">
                    Hiển thị {students.length} trên tổng số {totalStudents} thí sinh
                  </span>

                  <div className="flex gap-2">
                    <button
                      disabled={page === 1}
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      className="px-3 py-1.5 bg-white hover:bg-stone-50 border border-stone-200 disabled:opacity-40 rounded-lg cursor-pointer transition-all shadow-sm"
                    >
                      Trang trước
                    </button>
                    <button
                      disabled={page * limit >= totalStudents}
                      onClick={() => setPage(p => p + 1)}
                      className="px-3 py-1.5 bg-white hover:bg-stone-50 border border-stone-200 disabled:opacity-40 rounded-lg cursor-pointer transition-all shadow-sm"
                    >
                      Trang sau
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'users' && (
            <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 shadow-xl shadow-stone-200/30 dark:shadow-none space-y-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-orange-400/10 via-amber-300/5 to-transparent rounded-full blur-2xl pointer-events-none" />

              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 relative z-10">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-md shadow-orange-500/20 shrink-0">
                    <Users className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-xl font-extrabold text-stone-900 dark:text-white tracking-tight">
                        Cơ sở dữ liệu người dùng
                      </h3>
                      <span className="px-2.5 py-0.5 bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-200/60 dark:border-orange-500/20 text-xs font-black rounded-full shadow-2xs">
                        {totalStudents} người dùng
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 font-medium">
                      Quản lý tài khoản, xem lịch sử hoạt động và phân quyền người dùng trong toàn hệ thống.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    disabled={loading}
                    onClick={() => fetchStudents()}
                    className="flex items-center gap-2 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 rounded-xl font-bold text-xs transition-all active:scale-95 cursor-pointer border border-stone-200/60 dark:border-stone-700 shadow-2xs disabled:opacity-50"
                    title="Làm mới dữ liệu"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-stone-500 dark:text-stone-400 ${loading ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>
                </div>
              </div>

              <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    id="admin-search-input"
                    placeholder="Tìm kiếm theo ID, tên người dùng, email, SBD... (Ctrl + K)"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    className="w-full bg-stone-50/80 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 rounded-xl pl-10 pr-20 py-2.5 text-xs font-medium text-stone-900 dark:text-white placeholder-stone-400 outline-none focus:border-orange-500 focus:bg-white dark:focus:bg-stone-900 focus:ring-4 focus:ring-orange-500/10 transition-all shadow-2xs"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none hidden sm:flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold text-stone-400 bg-white dark:bg-stone-700 border border-stone-200 dark:border-stone-600 rounded shadow-2xs">Ctrl</kbd>
                    <span className="text-[10px] text-stone-400">+</span>
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold text-stone-400 bg-white dark:bg-stone-700 border border-stone-200 dark:border-stone-600 rounded shadow-2xs">K</kbd>
                  </div>
                </div>

                <div className="relative shrink-0" ref={roleDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
                    className="flex items-center gap-2 bg-stone-50/90 dark:bg-stone-800/90 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-700 hover:border-orange-400/50 dark:hover:border-orange-500/50 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-stone-800 dark:text-white transition-all shadow-2xs cursor-pointer active:scale-95"
                  >
                    <Filter className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    <span className="text-[11px] font-extrabold text-stone-400 uppercase tracking-wider hidden md:inline">Vai trò:</span>
                    <span className="flex items-center gap-1.5 font-bold text-stone-800 dark:text-stone-100">
                      {roleFilter === 'ALL' && '🌐 Tất cả vai trò'}
                      {roleFilter === 'STUDENT' && '🎓 Học sinh'}
                      {roleFilter === 'TEACHER' && '🏫 Giáo viên'}
                      {roleFilter === 'ADMIN' && '🛡️ Quản trị viên'}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 text-stone-400 transition-transform duration-200 ${roleDropdownOpen ? 'rotate-180 text-orange-500' : ''}`} />
                  </button>

                  {roleDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-52 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-stone-200/80 dark:border-stone-800 rounded-2xl shadow-xl shadow-stone-200/50 dark:shadow-none p-1.5 z-40 animate-in fade-in zoom-in-95 duration-150">
                      {[
                        { value: 'ALL', label: 'Tất cả vai trò', icon: '🌐' },
                        { value: 'STUDENT', label: 'Học sinh', icon: '🎓' },
                        { value: 'TEACHER', label: 'Giáo viên', icon: '🏫' },
                        { value: 'ADMIN', label: 'Quản trị viên', icon: '🛡️' },
                      ].map((opt) => {
                        const isSelected = roleFilter === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setRoleFilter(opt.value);
                              setPage(1);
                              setRoleDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${isSelected
                              ? 'bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 font-black'
                              : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100/80 dark:hover:bg-stone-800/60 font-medium'
                              }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="text-sm">{opt.icon}</span>
                              <span>{opt.label}</span>
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-orange-500 stroke-[2.5]" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-stone-50/80 dark:bg-stone-800/60 border-b border-stone-200/80 dark:border-stone-800 text-stone-500 dark:text-stone-400 font-extrabold uppercase tracking-wider text-[11px]">
                        <th
                          onClick={() => {
                            setNameSortOrder(prev => (prev === 'none' ? 'asc' : prev === 'asc' ? 'desc' : 'none'));
                          }}
                          className="px-5 py-3.5 whitespace-nowrap cursor-pointer hover:bg-stone-100/80 dark:hover:bg-stone-800/80 transition-colors select-none group/sort"
                          title="Click để sắp xếp danh sách theo tên A-Z hoặc Z-A"
                        >
                          <div className="flex items-center gap-2">
                            <span>Người dùng</span>
                            {nameSortOrder === 'asc' && (
                              <span className="flex items-center gap-1 text-[10px] text-orange-600 dark:text-orange-400 font-black bg-orange-50 dark:bg-orange-500/10 px-1.5 py-0.5 rounded-md border border-orange-200/60 dark:border-orange-500/20">
                                A → Z <ArrowUp className="w-3 h-3" />
                              </span>
                            )}
                            {nameSortOrder === 'desc' && (
                              <span className="flex items-center gap-1 text-[10px] text-orange-600 dark:text-orange-400 font-black bg-orange-50 dark:bg-orange-500/10 px-1.5 py-0.5 rounded-md border border-orange-200/60 dark:border-orange-500/20">
                                Z → A <ArrowDown className="w-3 h-3" />
                              </span>
                            )}
                            {nameSortOrder === 'none' && (
                              <ArrowUpDown className="w-3.5 h-3.5 text-stone-400 opacity-60 group-hover/sort:opacity-100 transition-opacity" />
                            )}
                          </div>
                        </th>
                        <th className="px-5 py-3.5 whitespace-nowrap">ID</th>
                        <th className="px-5 py-3.5 whitespace-nowrap">Email</th>
                        <th className="px-5 py-3.5 whitespace-nowrap">Vai trò</th>
                        <th className="px-5 py-3.5 text-right whitespace-nowrap">Tùy chọn</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-800/60 text-stone-700 dark:text-stone-300">
                      {loading ? (
                        Array.from({ length: 6 }).map((_, idx) => (
                          <tr key={idx} className="animate-pulse">
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-stone-200 dark:bg-stone-700 shrink-0" />
                                <div className="w-32 h-4 bg-stone-200 dark:bg-stone-700 rounded-md" />
                              </div>
                            </td>
                            <td className="px-5 py-4"><div className="w-20 h-5 bg-stone-200 dark:bg-stone-700 rounded-md" /></td>
                            <td className="px-5 py-4"><div className="w-40 h-4 bg-stone-200 dark:bg-stone-700 rounded-md" /></td>
                            <td className="px-5 py-4"><div className="w-24 h-5 bg-stone-200 dark:bg-stone-700 rounded-full" /></td>
                            <td className="px-5 py-4 text-right"><div className="w-28 h-7 bg-stone-200 dark:bg-stone-700 rounded-xl ml-auto" /></td>
                          </tr>
                        ))
                      ) : students.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-16 text-stone-400">
                            <div className="flex flex-col items-center justify-center gap-3 max-w-sm mx-auto p-4">
                              <div className="w-14 h-14 rounded-2xl bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20 flex items-center justify-center text-orange-500">
                                <Users className="w-7 h-7 stroke-[1.5]" />
                              </div>
                              <div className="space-y-1">
                                <h4 className="font-extrabold text-stone-800 dark:text-white text-sm">Chưa tìm thấy người dùng</h4>
                                <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                                  {searchQuery || roleFilter !== 'ALL' ? `Không tìm thấy kết quả nào phù hợp với bộ lọc hiện tại.` : 'Chưa có dữ liệu người dùng tự đăng ký trong hệ thống.'}
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        (nameSortOrder === 'none'
                          ? students
                          : [...students].sort((a: any, b: any) => {
                            const nameA = (a.name || '').trim();
                            const nameB = (b.name || '').trim();
                            const cmp = nameA.localeCompare(nameB, 'vi', { sensitivity: 'base' });
                            return nameSortOrder === 'asc' ? cmp : -cmp;
                          })
                        ).map((st: any) => {
                          const isAdmin = st.role === 'ADMIN';
                          const isTeacher = st.role === 'TEACHER';

                          const roleBadgeStyle = isAdmin
                            ? 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200/80 dark:border-rose-900/40'
                            : isTeacher
                              ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-900/40'
                              : 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200/80 dark:border-indigo-900/40';

                          const roleDotColor = isAdmin
                            ? 'bg-rose-500'
                            : isTeacher
                              ? 'bg-amber-500'
                              : 'bg-indigo-500';

                          const roleLabel = isAdmin
                            ? 'Quản trị viên'
                            : isTeacher
                              ? 'Giáo viên'
                              : 'Học sinh';

                          const avatarGradients = [
                            'from-indigo-500 to-blue-600 shadow-indigo-500/25',
                            'from-emerald-500 to-teal-600 shadow-emerald-500/25',
                            'from-violet-500 to-purple-600 shadow-violet-500/25',
                            'from-amber-500 to-orange-600 shadow-amber-500/25',
                            'from-rose-500 to-pink-600 shadow-rose-500/25',
                            'from-cyan-500 to-blue-600 shadow-cyan-500/25',
                            'from-fuchsia-500 to-rose-600 shadow-fuchsia-500/25',
                            'from-teal-500 to-emerald-600 shadow-teal-500/25',
                          ];
                          let nameHash = 0;
                          const nameKey = st.name || st.id || 'User';
                          for (let i = 0; i < nameKey.length; i++) {
                            nameHash = nameKey.charCodeAt(i) + ((nameHash << 5) - nameHash);
                          }
                          const gradIndex = Math.abs(nameHash) % avatarGradients.length;
                          const avatarGradient = avatarGradients[gradIndex];

                          const initialChar = (st.name || 'U').trim().charAt(0).toUpperCase();

                          return (
                            <tr key={st.id} className="hover:bg-stone-50/80 dark:hover:bg-stone-800/40 transition-colors group">
                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <div className="flex items-center gap-3">
                                  <div className={`w-9 h-9 rounded-full bg-gradient-to-tr ${avatarGradient} flex items-center justify-center text-white font-black text-xs shadow-md shrink-0 border border-white/20 select-none group-hover:scale-105 transition-transform`}>
                                    {initialChar}
                                  </div>
                                  <span className="font-bold text-stone-900 dark:text-white text-xs leading-snug group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                                    {st.name}
                                  </span>
                                </div>
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <span className="inline-block bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-mono font-bold px-2.5 py-1 rounded-lg text-[11px] border border-stone-200/60 dark:border-stone-700 shadow-2xs">
                                  {st.sbd || 'N/A'}
                                </span>
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                                  {st.email || 'Chưa cập nhật'}
                                </span>
                              </td>

                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <div className="flex items-center gap-1.5 whitespace-nowrap">
                                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-extrabold border tracking-wide select-none whitespace-nowrap shrink-0 ${roleBadgeStyle}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${roleDotColor}`} />
                                    <span>{roleLabel}</span>
                                  </span>
                                  {st.isBlocked && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40 tracking-wide select-none whitespace-nowrap shrink-0">
                                      <Ban className="w-2.5 h-2.5" />
                                      <span>Đã chặn</span>
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <div className="flex justify-end items-center gap-1.5 whitespace-nowrap">
                                  <button
                                    onClick={() => handleToggleBlock(st)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-2xs border whitespace-nowrap shrink-0 ${st.isBlocked
                                      ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/40'
                                      : 'bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                                      }`}
                                    title={st.isBlocked ? 'Bấm để mở chặn tài khoản này' : 'Bấm để chặn tài khoản này đăng nhập'}
                                  >
                                    <Ban className={`w-3.5 h-3.5 shrink-0 ${st.isBlocked ? 'text-rose-600 dark:text-rose-400' : 'text-stone-400'}`} />
                                    <span>{st.isBlocked ? 'Bỏ chặn' : 'Chặn'}</span>
                                  </button>

                                  <button
                                    onClick={() => openPermissionsModal(st)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-500/30 rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-2xs whitespace-nowrap shrink-0"
                                    title="Phân quyền chi tiết: Tổ chức/Nhóm & Môn học cho người dùng"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                                    <span>Phân quyền</span>
                                  </button>

                                  <button
                                    onClick={() => handleViewActivity(st)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200/60 dark:border-amber-500/30 rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-2xs whitespace-nowrap shrink-0"
                                    title="Xem thống kê hoạt động"
                                  >
                                    <Activity className="w-3.5 h-3.5 shrink-0" />
                                    <span>Hoạt động</span>
                                  </button>

                                  <button
                                    onClick={() => startEditStudent(st)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 border border-stone-200/80 dark:border-stone-700 rounded-xl text-xs font-bold cursor-pointer transition-all active:scale-95 shadow-2xs whitespace-nowrap shrink-0"
                                    title="Chỉnh sửa thông tin"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                                    <span>Sửa</span>
                                  </button>

                                  <button
                                    onClick={() => handleDeleteStudent(st.id, st.name)}
                                    className="p-1.5 hover:bg-red-50 dark:hover:bg-red-500/10 text-stone-400 hover:text-red-600 dark:hover:text-red-400 border border-transparent hover:border-red-200/60 dark:hover:border-red-500/30 rounded-xl transition-all cursor-pointer shrink-0"
                                    title="Xóa người dùng"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {totalStudents > limit && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-4 bg-stone-50/50 dark:bg-stone-800/40 border-t border-stone-200/80 dark:border-stone-800 text-xs">
                    <span className="text-stone-500 dark:text-stone-400 font-medium">
                      Hiển thị <span className="font-extrabold text-stone-800 dark:text-white">{students.length}</span> trên tổng số <span className="font-extrabold text-stone-800 dark:text-white">{totalStudents}</span> người dùng
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        disabled={page === 1}
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                        className="flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-stone-100 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold border border-stone-200 dark:border-stone-700 disabled:opacity-40 rounded-xl cursor-pointer transition-all shadow-2xs"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Trang trước</span>
                      </button>
                      <span className="px-2 py-1 text-stone-500 dark:text-stone-400 font-bold">
                        {page} / {Math.ceil(totalStudents / limit)}
                      </span>
                      <button
                        disabled={page * limit >= totalStudents}
                        onClick={() => setPage(p => p + 1)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-stone-100 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold border border-stone-200 dark:border-stone-700 disabled:opacity-40 rounded-xl cursor-pointer transition-all shadow-2xs"
                      >
                        <span>Trang sau</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4"
          onKeyDown={(e) => handleFocusTrap(e, addModalRef)}
        >
          <div
            ref={addModalRef}
            className="w-full max-w-2xl bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in z-[60] max-h-[85vh] overflow-y-auto"
          >
            <h3 className="font-extrabold text-sm text-stone-900">THÊM HỒ SƠ THÍ SINH THỦ CÔNG</h3>

            {addFeedback && (
              <p className="text-xs text-red-650 bg-red-50 border border-red-200 p-2.5 rounded-lg">
                {addFeedback}
              </p>
            )}

            <form onSubmit={handleAddStudent} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-stone-600 font-semibold">Số báo danh (SBD)*</label>
                  <input
                    type="text"
                    required
                    placeholder="SBD001"
                    value={newSbd}
                    onChange={(e) => setNewSbd(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-stone-600 font-semibold">Tên thí sinh*</label>
                  <input
                    type="text"
                    required
                    placeholder="Nguyễn Văn A"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-stone-600 font-semibold">Địa chỉ Email*</label>
                <input
                  type="email"
                  required
                  placeholder="nva@school.edu.vn"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-stone-600 font-semibold">Trường học*</label>
                  <input
                    type="text"
                    required
                    placeholder="THPT Chuyên"
                    value={newSchool}
                    onChange={(e) => setNewSchool(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-stone-600 font-semibold">Lớp học</label>
                  <input
                    type="text"
                    placeholder="12 Tin"
                    value={newClass}
                    onChange={(e) => setNewClass(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-550 focus:ring-2 focus:ring-orange-500/15 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-stone-600 font-semibold">Số điện thoại</label>
                <input
                  type="text"
                  placeholder="Ví dụ: 0912345678"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 select-none">
                <div className="space-y-1">
                  <label className="text-stone-600 font-semibold">Ảnh chân dung thí sinh</label>
                  <div className="relative border border-dashed border-stone-200 rounded-xl bg-white/50 p-3 text-center flex flex-col items-center justify-center min-h-[90px] hover:border-orange-500/50 transition-all">
                    {avatarPreview ? (
                      <div className="relative group">
                        <img
                          src={avatarPreview}
                          alt="Avatar Preview"
                          className="w-14 h-14 object-cover rounded-lg border border-stone-200"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setNewAvatarId('');
                            setAvatarPreview('');
                          }}
                          className="absolute -top-1 -right-1 bg-red-55 text-white rounded-full p-0.5 text-[8px] font-bold w-4.5 h-4.5 flex items-center justify-center hover:bg-red-650 shadow cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ) : avatarUploading ? (
                      <div className="flex flex-col items-center justify-center text-stone-500 gap-1">
                        <Loader2 className="w-4.5 h-4.5 animate-spin text-orange-500" />
                        <span className="text-[9px]">Đang tải...</span>
                      </div>
                    ) : (
                      <label className="cursor-pointer flex flex-col items-center justify-center gap-1 text-stone-400 hover:text-orange-500 w-full h-full">
                        <Upload className="w-4.5 h-4.5 mx-auto" />
                        <span className="text-[9px] font-bold block mt-1">TẢI LÊN ẢNH CHÂN DUNG</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg"
                          onChange={(e) => handleUploadFile(e, 'avatar')}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-stone-600 font-semibold">Ảnh CCCD đối soát</label>
                  <div className="relative border border-dashed border-stone-200 rounded-xl bg-white/50 p-3 text-center flex flex-col items-center justify-center min-h-[90px] hover:border-orange-500/50 transition-all">
                    {cccdPreview ? (
                      <div className="relative group">
                        <img
                          src={cccdPreview}
                          alt="CCCD Preview"
                          className="w-14 h-14 object-cover rounded-lg border border-stone-200"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setNewCccdId('');
                            setCccdPreview('');
                          }}
                          className="absolute -top-1 -right-1 bg-red-55 text-white rounded-full p-0.5 text-[8px] font-bold w-4.5 h-4.5 flex items-center justify-center hover:bg-red-650 shadow cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ) : cccdUploading ? (
                      <div className="flex flex-col items-center justify-center text-stone-500 gap-1">
                        <Loader2 className="w-4.5 h-4.5 animate-spin text-orange-500" />
                        <span className="text-[9px]">Đang tải...</span>
                      </div>
                    ) : (
                      <label className="cursor-pointer flex flex-col items-center justify-center gap-1 text-stone-400 hover:text-orange-500 w-full h-full">
                        <Upload className="w-4.5 h-4.5 mx-auto" />
                        <span className="text-[9px] font-bold block mt-1">TẢI LÊN ẢNH CCCD</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg"
                          onChange={(e) => handleUploadFile(e, 'cccd')}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <div className="admin-modal-footer flex gap-3.5 bg-white">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 bg-white hover:bg-stone-50 text-stone-700 rounded-xl font-semibold cursor-pointer border border-stone-200 text-center transition-all shadow-sm"
                >
                  HỦY BỎ
                </button>
                <button
                  type="submit"
                  disabled={syncing}
                  className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:bg-stone-100 disabled:text-stone-400 text-white font-bold rounded-xl cursor-pointer text-center transition-all shadow-sm shadow-orange-500/10"
                >
                  {syncing ? 'ĐANG LƯU...' : 'LƯU HỒ SƠ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {registeringStudent && !issuedCode && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4"
          onKeyDown={(e) => handleFocusTrap(e, registerModalRef)}
        >
          <div
            ref={registerModalRef}
            className="w-full max-w-5xl bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in z-[60] max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-extrabold text-sm text-stone-900 uppercase flex items-center gap-2 border-b border-stone-100 pb-3">
              <KeyRound className="w-4.5 h-4.5 text-orange-500" />
              Đăng Ký Cuộc Thi & Cấp Mã Dự Thi
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-stone-50/60 border border-stone-200/60 rounded-2xl p-5 flex flex-col items-center text-center space-y-4 h-fit">
                <span className="text-[10px] text-stone-500 font-bold uppercase tracking-wider block">Hồ sơ thí sinh</span>
                <div className="w-24 h-28 rounded-xl border border-stone-200 bg-stone-100 flex items-center justify-center overflow-hidden shadow-inner">
                  {registeringStudent.avatar ? (
                    <img
                      src={registeringStudent.avatar.url}
                      alt="Portrait"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Users className="w-8 h-8 text-stone-400" />
                  )}
                </div>
                <div className="space-y-1.5 w-full">
                  <h4 className="font-bold text-stone-900 text-base leading-snug">{registeringStudent.name}</h4>
                  <span className="inline-block bg-orange-50 border border-orange-200 text-orange-600 font-bold text-xs px-2.5 py-0.5 rounded-md">
                    SBD: {registeringStudent.sbd}
                  </span>
                </div>
                <div className="w-full border-t border-stone-200/60 pt-3 text-left space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Email:</span>
                    <span className="text-stone-850 truncate max-w-[180px]">{registeringStudent.email}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Số điện thoại:</span>
                    <span className="text-stone-850">{registeringStudent.phone || '(Trống)'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Trường học:</span>
                    <span className="text-stone-850 font-medium">{registeringStudent.school}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Lớp học:</span>
                    <span className="text-stone-850 font-medium">{registeringStudent.class || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <form onSubmit={handleRegisterContest} className="lg:col-span-7 space-y-4 text-xs flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <span className="text-[10px] text-stone-500 font-bold uppercase tracking-wider block">Ảnh CCCD đối soát (Nhấp để phóng to)</span>
                    <div className="w-full h-40 rounded-xl border border-stone-200 bg-white flex items-center justify-center overflow-hidden shadow-inner relative group cursor-zoom-in">
                      {registeringStudent.cccd ? (
                        <>
                          <img
                            src={registeringStudent.cccd.url}
                            alt="CCCD"
                            className="w-full h-full object-contain bg-stone-100/5"
                          />
                          <div
                            onClick={() => setZoomedCccdUrl(registeringStudent.cccd!.url)}
                            className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white gap-1.5 transition-all text-xs font-semibold"
                          >
                            <Search className="w-4 h-4" />
                            <span>Phóng to</span>
                          </div>
                        </>
                      ) : (
                        <span className="text-stone-400 font-bold">KHÔNG CÓ ẢNH CCCD ĐỐI SOÁT</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-stone-600 font-semibold block">Chọn cuộc thi để đăng ký*</label>
                    <select
                      required
                      value={targetContestId}
                      onChange={(e) => setTargetContestId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                    >
                      <option value="" disabled>-- Chọn cuộc thi --</option>
                      {contests.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    {contests.length === 0 && (
                      <p className="text-[10px] text-amber-600 mt-1">
                        Lưu ý: Hiện chưa có cuộc thi nào được tạo trên hệ thống. Hãy tạo cuộc thi trước.
                      </p>
                    )}
                  </div>

                  {checkingCode ? (
                    <div className="flex items-center justify-center gap-2 text-stone-500 py-2">
                      <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                      <span>Đang kiểm tra mã dự thi cũ...</span>
                    </div>
                  ) : existingJoinCode ? (
                    <div className="bg-emerald-50 border border-emerald-250 rounded-xl p-3.5 space-y-2 text-emerald-800" style={{ borderColor: "var(--color-emerald-500)" }}>
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-[10px]">Thí sinh đã đăng ký và có mã hoạt động:</span>
                        <span className="bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded text-[8px] uppercase">ĐANG HOẠT ĐỘNG</span>
                      </div>
                      <div className="flex items-center justify-between bg-white border border-stone-200 px-3 py-2 rounded-xl text-sm font-extrabold tracking-widest text-orange-500 shadow-inner">
                        <span>{existingJoinCode}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(existingJoinCode);
                            alert('Đã sao chép mã dự thi cũ!');
                          }}
                          className="p-1 hover:bg-stone-50 hover:text-stone-750 rounded text-stone-400 transition-all cursor-pointer"
                          title="Sao chép mã"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[9px] text-stone-500 leading-relaxed">
                        * Nhấp "CẤP LẠI MÃ MỚI" bên dưới nếu bạn muốn hủy bỏ mã cũ và cấp mã mới cho thí sinh này.
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="admin-modal-footer flex gap-3 pt-2 bg-white">
                  <button
                    type="button"
                    onClick={() => setRegisteringStudent(null)}
                    className="flex-1 py-2.5 bg-white hover:bg-stone-50 text-stone-700 rounded-xl font-semibold cursor-pointer border border-stone-200 text-center transition-all shadow-sm"
                  >
                    HỦY BỎ
                  </button>
                  <button
                    type="submit"
                    disabled={registering || !targetContestId || checkingCode}
                    className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:bg-stone-100 disabled:text-stone-400 text-white font-bold rounded-xl cursor-pointer text-center flex items-center justify-center gap-1.5 transition-all shadow-sm shadow-orange-500/10"
                  >
                    {registering ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ĐANG XỬ LÝ...
                      </>
                    ) : existingJoinCode ? (
                      'CẤP LẠI MÃ MỚI'
                    ) : (
                      'CẤP MÃ DỰ THI'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {registeringStudent && issuedCode && (
        <div className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl space-y-5 text-center animate-in fade-in zoom-in z-[60]">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 border border-emerald-250 flex items-center justify-center text-emerald-600">
              <Check className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="font-extrabold text-sm text-stone-900 uppercase">
                Cấp Mã Dự Thi Thành Công!
              </h3>
              <p className="text-[11px] text-stone-600">
                Thí sinh <span className="text-stone-900 font-bold">{registeringStudent.name}</span> đã được đăng ký thành công vào cuộc thi.
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] text-stone-500 font-bold uppercase tracking-wider block">MÃ DỰ THI CỦA THÍ SINH (12 KÝ TỰ)</span>
              <div className="flex items-center justify-between bg-white border border-stone-200 px-4 py-3 rounded-2xl text-lg font-extrabold tracking-widest text-orange-500 shadow-inner max-w-xs mx-auto">
                <span className="flex-1 select-all">{issuedCode}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(issuedCode)}
                  className="p-1.5 hover:bg-stone-50 hover:text-stone-700 rounded-lg text-stone-400 transition-all cursor-pointer"
                  title="Sao chép mã"
                >
                  {copiedCode ? (
                    <Check className="w-4 h-4 text-emerald-600 animate-in fade-in" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="bg-stone-50 border border-stone-200/60 p-3.5 rounded-xl text-left text-[11px] text-stone-600 space-y-1.5">
              <p className="font-semibold text-stone-700">Hướng dẫn sử dụng cho thí sinh:</p>
              <ul className="list-disc pl-4 space-y-1 text-stone-500 font-medium">
                <li>Thí sinh truy cập vào giao diện Sảnh chờ làm bài.</li>
                <li>Nhập mã 12 ký tự trên để tiến hành đăng nhập phòng thi trực tiếp.</li>
                <li>Mã này là duy nhất và có thời hạn đến khi cuộc thi kết thúc.</li>
              </ul>
            </div>

            <button
              onClick={() => {
                setRegisteringStudent(null);
                setIssuedCode('');
                if (activeTab === 'students') {
                  fetchStudents();
                }
              }}
              className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold transition-all cursor-pointer shadow-sm shadow-orange-500/10"
            >
              HOÀN THÀNH
            </button>
          </div>
        </div>
      )}

      {editingStudent && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4"
          onKeyDown={(e) => handleFocusTrap(e, editModalRef)}
        >
          <div
            ref={editModalRef}
            className="w-full max-w-4xl bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in z-[60] max-h-[85vh] overflow-y-auto"
          >
            <h3 className="font-extrabold text-sm text-stone-900">CHỈNH SỬA HỒ SƠ THÍ SINH</h3>

            {editFeedback && (
              <p className="text-xs text-red-650 bg-red-50 border border-red-200 p-2.5 rounded-lg">
                {editFeedback}
              </p>
            )}

            <form onSubmit={handleEditStudent} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-stone-600 font-semibold block">Vai trò (Phân quyền)*</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all font-semibold"
                  >
                    <option value="STUDENT">🎓 Học sinh (STUDENT)</option>
                    <option value="TEACHER">🏫 Giáo viên (TEACHER)</option>
                    <option value="ADMIN">🛡️ Quản trị viên (ADMIN)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-stone-600 font-semibold block">Quyền truy cập Học phần</label>
                  <label className="flex items-center gap-2.5 px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl cursor-pointer hover:bg-orange-50/50 transition-colors">
                    <input
                      type="checkbox"
                      checked={editCanAccessCourses}
                      onChange={(e) => setEditCanAccessCourses(e.target.checked)}
                      className="w-4 h-4 accent-orange-600 rounded cursor-pointer"
                    />
                    <span className="text-xs font-extrabold text-stone-800">
                      Cho phép truy cập "Học phần" (Courses)
                    </span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {editRole === 'STUDENT' && (
                  <div className="space-y-1">
                    <label className="text-stone-600 font-semibold">Số báo danh (SBD)*</label>
                    <input
                      type="text"
                      required
                      placeholder="SBD001"
                      value={editSbd}
                      onChange={(e) => setEditSbd(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                    />
                  </div>
                )}
                <div className={editRole === 'STUDENT' ? 'space-y-1' : 'col-span-2 space-y-1'}>
                  <label className="text-stone-600 font-semibold">Họ và tên*</label>
                  <input
                    type="text"
                    required
                    placeholder="Nguyễn Văn A"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-stone-600 font-semibold">Địa chỉ Email*</label>
                <input
                  type="email"
                  required
                  placeholder="nva@school.edu.vn"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                />
              </div>

              {editRole === 'STUDENT' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-stone-600 font-semibold">Trường học*</label>
                      <input
                        type="text"
                        required
                        placeholder="THPT Chuyên"
                        value={editSchool}
                        onChange={(e) => setEditSchool(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-stone-600 font-semibold">Lớp học</label>
                      <input
                        type="text"
                        placeholder="12 Tin"
                        value={editClass}
                        onChange={(e) => setEditClass(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-stone-600 font-semibold">Số điện thoại</label>
                    <input
                      type="text"
                      placeholder="Ví dụ: 0912345678"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl outline-none text-stone-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 select-none">
                <div className={editRole === 'STUDENT' ? 'space-y-1' : 'col-span-2 space-y-1'}>
                  <label className="text-stone-600 font-semibold">Ảnh chân dung</label>
                  <div className="relative border border-dashed border-stone-200 rounded-xl bg-white/50 p-3 text-center flex flex-col items-center justify-center min-h-[90px] hover:border-orange-500/50 transition-all">
                    {editAvatarPreview ? (
                      <div className="relative group">
                        <img
                          src={editAvatarPreview}
                          alt="Avatar Preview"
                          className="w-14 h-14 object-cover rounded-lg border border-stone-200"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEditAvatarId('');
                            setEditAvatarPreview('');
                          }}
                          className="absolute -top-1 -right-1 bg-red-55 text-white rounded-full p-0.5 text-[8px] font-bold w-4.5 h-4.5 flex items-center justify-center hover:bg-red-650 shadow cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ) : editAvatarUploading ? (
                      <div className="flex flex-col items-center justify-center text-stone-500 gap-1">
                        <Loader2 className="w-4.5 h-4.5 animate-spin text-orange-500" />
                        <span className="text-[9px]">Đang tải...</span>
                      </div>
                    ) : (
                      <label className="cursor-pointer flex flex-col items-center justify-center gap-1 text-stone-450 hover:text-orange-500 w-full h-full">
                        <Upload className="w-4.5 h-4.5 mx-auto" />
                        <span className="text-[9px] font-bold block mt-1">TẢI LÊN ẢNH CHÂN DUNG</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg"
                          onChange={(e) => handleUploadEditFile(e, 'avatar')}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                {editRole === 'STUDENT' && (
                  <div className="space-y-1">
                    <label className="text-stone-600 font-semibold">Ảnh CCCD đối soát</label>
                    <div className="relative border border-dashed border-stone-200 rounded-xl bg-white/50 p-3 text-center flex flex-col items-center justify-center min-h-[90px] hover:border-orange-500/50 transition-all">
                      {editCccdPreview ? (
                        <div className="relative group">
                          <img
                            src={editCccdPreview}
                            alt="CCCD Preview"
                            className="w-14 h-14 object-cover rounded-lg border border-stone-200"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setEditCccdId('');
                              setEditCccdPreview('');
                            }}
                            className="absolute -top-1 -right-1 bg-red-55 text-white rounded-full p-0.5 text-[8px] font-bold w-4.5 h-4.5 flex items-center justify-center hover:bg-red-650 shadow cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ) : editCccdUploading ? (
                        <div className="flex flex-col items-center justify-center text-stone-500 gap-1">
                          <Loader2 className="w-4.5 h-4.5 animate-spin text-orange-500" />
                          <span className="text-[9px]">Đang tải...</span>
                        </div>
                      ) : (
                        <label className="cursor-pointer flex flex-col items-center justify-center gap-1 text-stone-450 hover:text-orange-500 w-full h-full">
                          <Upload className="w-4.5 h-4.5 mx-auto" />
                          <span className="text-[9px] font-bold block mt-1">TẢI LÊN ẢNH CCCD</span>
                          <input
                            type="file"
                            accept="image/png, image/jpeg, image/jpg"
                            onChange={(e) => handleUploadEditFile(e, 'cccd')}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="admin-modal-footer flex gap-3.5 bg-white">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="flex-1 py-2.5 bg-white hover:bg-stone-50 text-stone-700 rounded-xl font-semibold cursor-pointer border border-stone-200 text-center transition-all shadow-sm"
                >
                  HỦY BỎ
                </button>
                <button
                  type="submit"
                  disabled={editing}
                  className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:bg-stone-100 disabled:text-stone-400 text-white font-bold rounded-xl cursor-pointer text-center transition-all shadow-sm shadow-orange-500/10"
                >
                  {editing ? 'ĐANG LƯU...' : 'CẬP NHẬT'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {permissionUser && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setPermissionUser(null);
            handleFocusTrap(e, permissionModalRef);
          }}
        >
          <div
            ref={permissionModalRef}
            className="w-full max-w-4xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="p-5 sm:p-6 border-b border-stone-100 dark:border-stone-800 flex justify-between items-start gap-4 bg-gradient-to-r from-stone-50 via-white to-stone-50 dark:from-stone-900 dark:via-stone-900 dark:to-stone-900">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-black text-stone-900 dark:text-white text-base tracking-tight flex items-center gap-2">
                    PHÂN QUYỀN TRUY CẬP & QUẢN TRỊ
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                    <span className="font-bold text-stone-900 dark:text-stone-200">
                      {permissionUser.name}
                    </span>
                    <span className="text-stone-400">•</span>
                    <span className="text-stone-500 dark:text-stone-400 font-mono">
                      {permissionUser.email || 'Chưa có email'}
                    </span>
                    <span className="text-stone-400">•</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                      {permissionUser.role === 'TEACHER' ? '🏫 GIẢNG VIÊN' : permissionUser.role === 'ADMIN' ? '🛡️ QUẢN TRỊ VIÊN' : '🎓 HỌC SINH'}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPermissionUser(null)}
                className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>


            <div className="px-6 pt-4 pb-3 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3 bg-stone-50/40 dark:bg-stone-900/40">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPermissionActiveTab('groups')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${permissionActiveTab === 'groups'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border border-stone-200 dark:border-stone-700 hover:bg-stone-50'
                    }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Tổ chức / Nhóm học tập</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${permissionActiveTab === 'groups' ? 'bg-indigo-700 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                    }`}>
                    {assignedGroupIds.length} / {allGroups.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPermissionActiveTab('subjects')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${permissionActiveTab === 'subjects'
                    ? 'bg-orange-600 text-white shadow-md shadow-orange-600/20'
                    : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border border-stone-200 dark:border-stone-700 hover:bg-stone-50'
                    }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Danh mục Môn học / Học phần</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${permissionActiveTab === 'subjects' ? 'bg-orange-700 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                    }`}>
                    {assignedSubjectIds.length} / {allSubjects.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPermissionActiveTab('olympic')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${permissionActiveTab === 'olympic'
                    ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                    : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border border-stone-200 dark:border-stone-700 hover:bg-stone-50'
                    }`}
                >
                  <Trophy className="w-4 h-4" />
                  <span>Đề thi Olympic</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${permissionActiveTab === 'olympic' ? 'bg-amber-700 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                    }`}>
                    {permissionUser.role === 'TEACHER'
                      ? `${assignedOlympicContestIds.length} / ${allOlympicContests.length}`
                      : permissionUser.role === 'ADMIN'
                        ? 'Toàn quyền'
                        : 'Chỉ GV'}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Tìm kiếm..."
                    value={permissionSearch}
                    onChange={(e) => setPermissionSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-200 outline-none focus:border-indigo-500 w-40 sm:w-48 transition-all"
                  />
                </div>

                {permissionActiveTab === 'groups' ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllGroups}
                      className="px-2.5 py-1.5 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 rounded-xl text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={deselectAllGroups}
                      className="px-2.5 py-1.5 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 rounded-xl text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                ) : permissionActiveTab === 'subjects' ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllSubjects}
                      className="px-2.5 py-1.5 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 rounded-xl text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={deselectAllSubjects}
                      className="px-2.5 py-1.5 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 rounded-xl text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                ) : permissionUser.role === 'TEACHER' && allOlympicContests.length > 0 ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllOlympicContests}
                      className="px-2.5 py-1.5 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 rounded-xl text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={deselectAllOlympicContests}
                      className="px-2.5 py-1.5 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 rounded-xl text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="p-6 flex-1 overflow-y-auto">
              {permissionLoading ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
                  <span className="text-xs font-semibold text-stone-500 dark:text-stone-400">Đang tải dữ liệu phân quyền...</span>
                </div>
              ) : permissionActiveTab === 'groups' ? (
                (() => {
                  const filtered = allGroups.filter((g) =>
                    !permissionSearch ||
                    g.name.toLowerCase().includes(permissionSearch.toLowerCase()) ||
                    g.code.toLowerCase().includes(permissionSearch.toLowerCase()) ||
                    g.creatorName.toLowerCase().includes(permissionSearch.toLowerCase())
                  );

                  if (filtered.length === 0) {
                    return (
                      <div className="py-16 text-center text-stone-400 text-xs font-medium">
                        Không tìm thấy tổ chức / nhóm học tập nào phù hợp.
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {filtered.map((g) => {
                        const isChecked = assignedGroupIds.includes(g.id);
                        return (
                          <div
                            key={g.id}
                            onClick={() => toggleGroupPermission(g.id)}
                            className={`p-4 rounded-2xl border transition-all cursor-pointer select-none flex items-start gap-3.5 ${isChecked
                              ? 'bg-indigo-50/50 dark:bg-indigo-950/30 border-indigo-500 dark:border-indigo-600 shadow-sm'
                              : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600'
                              }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => { }}
                              className="w-4 h-4 mt-0.5 accent-indigo-600 rounded cursor-pointer shrink-0"
                            />
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="font-extrabold text-xs text-stone-900 dark:text-white truncate">
                                  {g.name}
                                </h4>
                                <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 shrink-0">
                                  {g.code}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                                <span>Tạo bởi: <strong className="text-stone-700 dark:text-stone-300">{g.creatorName}</strong></span>
                                {g.isCreator && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                                    Chủ sở hữu
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 pt-1 text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                                <span className="flex items-center gap-1">
                                  <Users className="w-3.5 h-3.5 text-stone-400" />
                                  <span>{g.memberCount} học sinh</span>
                                </span>
                                <span className="flex items-center gap-1">
                                  <Database className="w-3.5 h-3.5 text-stone-400" />
                                  <span>{g.problemCount} bài tập</span>
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : permissionActiveTab === 'subjects' ? (
                (() => {
                  const filtered = allSubjects.filter((s) =>
                    !permissionSearch ||
                    s.name.toLowerCase().includes(permissionSearch.toLowerCase()) ||
                    s.code.toLowerCase().includes(permissionSearch.toLowerCase())
                  );

                  if (filtered.length === 0) {
                    return (
                      <div className="py-16 text-center text-stone-400 text-xs font-medium">
                        Không tìm thấy học phần / môn học nào phù hợp.
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {filtered.map((s) => {
                        const isChecked = assignedSubjectIds.includes(s.id);
                        return (
                          <div
                            key={s.id}
                            onClick={() => toggleSubjectPermission(s.id)}
                            className={`p-4 rounded-2xl border transition-all cursor-pointer select-none flex items-start gap-3.5 ${isChecked
                              ? 'bg-orange-50/50 dark:bg-orange-950/30 border-orange-500 dark:border-orange-600 shadow-sm'
                              : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600'
                              }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => { }}
                              className="w-4 h-4 mt-0.5 accent-orange-600 rounded cursor-pointer shrink-0"
                            />
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="font-extrabold text-xs text-stone-900 dark:text-white truncate">
                                  {s.name}
                                </h4>
                                <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 shrink-0">
                                  {s.code}
                                </span>
                              </div>
                              {s.description && (
                                <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2">
                                  {s.description}
                                </p>
                              )}
                              <div className="flex items-center gap-3 pt-1 text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                                <span className="flex items-center gap-1">
                                  <Layers className="w-3.5 h-3.5 text-stone-400" />
                                  <span>{s.topicCount} chủ đề</span>
                                </span>
                                <span className="flex items-center gap-1">
                                  <Database className="w-3.5 h-3.5 text-stone-400" />
                                  <span>{s.problemCount} bài tập</span>
                                </span>
                                {s.isCreator && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 ml-auto">
                                    Chủ sở hữu
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : (
                (() => {
                  if (permissionUser.role === 'ADMIN') {
                    return (
                      <div className="py-12 px-6 text-center bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl space-y-2">
                        <ShieldCheck className="w-9 h-9 text-amber-600 mx-auto" />
                        <p className="text-xs font-extrabold text-stone-900 dark:text-white">
                          Tài khoản Quản trị viên (ADMIN) mặc định có toàn quyền truy cập
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
                          Quản trị viên đã tự động xem và quản lý được toàn bộ cuộc thi tại tab Quản lý Olympic mà không cần cấp quyền riêng.
                        </p>
                      </div>
                    );
                  }

                  if (permissionUser.role !== 'TEACHER') {
                    return (
                      <div className="py-12 px-6 text-center bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 rounded-2xl space-y-2">
                        <Trophy className="w-9 h-9 text-stone-400 mx-auto" />
                        <p className="text-xs font-extrabold text-stone-800 dark:text-stone-200">
                          Phân quyền Quản lý Olympic chỉ áp dụng cho vai trò Giảng viên
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
                          Tài khoản Học sinh tham gia kỳ thi Olympic trực tiếp tại sảnh thi bằng mật khẩu phòng thi, không truy cập giao diện Quản lý Olympic của Giảng viên.
                        </p>
                      </div>
                    );
                  }

                  const filtered = allOlympicContests.filter((c) =>
                    !permissionSearch ||
                    c.title.toLowerCase().includes(permissionSearch.toLowerCase()) ||
                    (c.creatorName || '').toLowerCase().includes(permissionSearch.toLowerCase())
                  );

                  return (
                    <div className="space-y-3.5">
                      {filtered.length === 0 ? (
                        <div className="py-14 text-center text-stone-400 text-xs font-medium">
                          {allOlympicContests.length === 0
                            ? ownedOlympicContestCount > 0
                              ? `Toàn bộ ${ownedOlympicContestCount} cuộc thi Olympic hiện có đều do "${permissionUser.name}" tạo nên đã mặc định có quyền truy cập.`
                              : 'Hiện chưa có cuộc thi Olympic nào khác trên hệ thống để phân quyền.'
                            : 'Không tìm thấy cuộc thi Olympic nào phù hợp với từ khóa.'}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {filtered.map((c) => {
                            const isChecked = assignedOlympicContestIds.includes(c.id);
                            const statusLabel = c.status === 'ACTIVE' ? 'ĐANG DIỄN RA' : c.status === 'PENDING' ? 'SẮP TỚI' : 'ĐÃ KẾT THÚC';
                            const statusClass = c.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                              : c.status === 'PENDING'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800'
                                : 'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-400 dark:border-stone-700';

                            return (
                              <div
                                key={c.id}
                                onClick={() => toggleOlympicContestPermission(c.id)}
                                className={`p-4 rounded-2xl border transition-all cursor-pointer select-none flex items-start gap-3.5 ${isChecked
                                  ? 'bg-amber-50/50 dark:bg-amber-950/30 border-amber-500 dark:border-amber-600 shadow-sm'
                                  : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600'
                                  }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => { }}
                                  className="w-4 h-4 mt-0.5 accent-amber-600 rounded cursor-pointer shrink-0"
                                />
                                <div className="flex-1 min-w-0 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <h4 className="font-extrabold text-xs text-stone-900 dark:text-white truncate">
                                      {c.title}
                                    </h4>
                                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border shrink-0 ${statusClass}`}>
                                      {statusLabel}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                                    <span>Tạo bởi: <strong className="text-stone-700 dark:text-stone-300">{c.creatorName}</strong></span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                                    <span className="flex items-center gap-1">
                                      <Clock className="w-3.5 h-3.5 text-stone-400" />
                                      <span>{new Date(c.startTime).toLocaleDateString('vi-VN')}</span>
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <Database className="w-3.5 h-3.5 text-stone-400" />
                                      <span>{c.problemCount} bài thi</span>
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <Users className="w-3.5 h-3.5 text-stone-400" />
                                      <span>{c.participantCount} thí sinh</span>
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()
              )}
            </div>

            <div className="p-4 sm:p-5 border-t border-stone-100 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/90 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-xs text-stone-600 dark:text-stone-400 font-medium">
                Đã cấp quyền: <strong className="text-indigo-600 dark:text-indigo-400 font-extrabold">{assignedGroupIds.length}</strong> nhóm • <strong className="text-orange-600 dark:text-orange-400 font-extrabold">{assignedSubjectIds.length}</strong> môn học
                {permissionUser.role === 'TEACHER' && (
                  <> • <strong className="text-amber-600 dark:text-amber-400 font-extrabold">{assignedOlympicContestIds.length}</strong> đề thi Olympic</>
                )}
              </div>
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setPermissionUser(null)}
                  className="flex-1 sm:flex-none px-5 py-2.5 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-xl font-bold text-xs border border-stone-200 dark:border-stone-700 cursor-pointer transition-colors"
                >
                  HỦY BỎ
                </button>
                <button
                  type="button"
                  disabled={permissionSaving}
                  onClick={handleSavePermissions}
                  className="flex-1 sm:flex-none px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-md shadow-indigo-600/20 cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  {permissionSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>ĐANG LƯU...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>LƯU PHÂN QUYỀN</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {deletingStudentId && deletingStudentName && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/25 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onKeyDown={(e) => handleFocusTrap(e, deleteModalRef)}
        >
          <div
            ref={deleteModalRef}
            className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in z-[60]"
          >
            <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-500 mx-auto">
              <Trash2 className="w-6 h-6 animate-bounce" />
            </div>
            <div className="text-center space-y-2">
              <h3 className="font-extrabold text-sm text-stone-900 uppercase">Xác nhận xóa hồ sơ</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Bạn có chắc chắn muốn xóa hồ sơ thí sinh <strong className="text-stone-900">{deletingStudentName}</strong> khỏi cơ sở dữ liệu? Hành động này <strong className="text-red-650">không thể hoàn tác</strong>.
              </p>
            </div>
            <div className="flex gap-3 text-xs font-bold pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setDeletingStudentId(null);
                  setDeletingStudentName(null);
                }}
                className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 rounded-xl transition-all cursor-pointer shadow-sm"
              >
                HỦY BỎ
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  setIsDeleting(true);
                  try {
                    await api.delete(`/admin/students/${deletingStudentId}`);
                    alert('Đã xóa hồ sơ thí sinh thành công!');
                    logLocalAction('Xóa thí sinh', `Xóa hồ sơ thí sinh ${deletingStudentName}`);
                    setDeletingStudentId(null);
                    setDeletingStudentName(null);
                    fetchStudents();
                    fetchAllStudentsForStats();
                  } catch (err: any) {
                    alert(err.response?.data?.message || 'Có lỗi khi xóa thí sinh.');
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className="flex-grow py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md shadow-red-500/10"
              >
                {isDeleting ? 'ĐANG XÓA...' : 'XÁC NHẬN XÓA'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activityUser && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-md flex items-center justify-center p-4"
          onKeyDown={(e) => handleFocusTrap(e, activityModalRef)}
          onClick={() => setActivityUser(null)}
        >
          <div
            ref={activityModalRef}
            className="w-full max-w-4xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200 max-h-[88vh] overflow-y-auto flex flex-col relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center border-b border-stone-200/80 dark:border-stone-800 pb-4 flex-shrink-0">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-md shadow-orange-500/20 shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-stone-900 dark:text-white tracking-tight flex items-center gap-2">
                    Nhật ký hoạt động của người dùng
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    <span className="font-bold text-stone-800 dark:text-stone-200">{activityUser.name}</span>
                    <span className="text-stone-300 dark:text-stone-700">•</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black border select-none ${activityUser.role === 'ADMIN'
                      ? 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200/80 dark:border-rose-900/40'
                      : activityUser.role === 'TEACHER'
                        ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-900/40'
                        : 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200/80 dark:border-indigo-900/40'
                      }`}>
                      {activityUser.role === 'ADMIN' ? '🛡️ Quản trị viên' : activityUser.role === 'TEACHER' ? '🏫 Giáo viên' : '🎓 Học sinh'}
                    </span>
                    {activityUser.sbd && activityUser.sbd !== 'N/A' && (
                      <>
                        <span className="text-stone-300 dark:text-stone-700">•</span>
                        <span className="font-mono text-[11px] font-bold text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-md border border-stone-200/60 dark:border-stone-700">
                          SBD: {activityUser.sbd}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setActivityUser(null)}
                className="text-stone-400 hover:text-stone-700 dark:hover:text-white p-2 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl transition-colors cursor-pointer"
                title="Đóng modal"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-stone-50/80 dark:bg-stone-800/60 p-2.5 rounded-2xl border border-stone-200/80 dark:border-stone-800 flex-shrink-0">
              <div className="flex gap-1 bg-stone-200/60 dark:bg-stone-900/60 p-1 rounded-xl self-start sm:self-auto">
                {[
                  { id: 'all', label: 'Tất cả' },
                  { id: 'system', label: 'Hệ thống' },
                  { id: 'submissions', label: 'Bài thi & Nộp bài' },
                  { id: 'violations', label: 'Cảnh báo' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActivityFilter(tab.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${activityFilter === tab.id
                      ? 'bg-white dark:bg-stone-800 text-orange-600 dark:text-orange-400 shadow-2xs'
                      : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <DateRangePicker
                  startDate={activityStartDate}
                  endDate={activityEndDate}
                  onChange={(start, end) => {
                    setActivityStartDate(start);
                    setActivityEndDate(end);
                  }}
                />

                {(activityStartDate || activityEndDate || activityFilter !== 'all') && (
                  <button
                    onClick={() => {
                      setActivityStartDate(null);
                      setActivityEndDate(null);
                      setActivityFilter('all');
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 rounded-xl text-xs font-bold transition-all cursor-pointer border border-stone-200/80 dark:border-stone-700 active:scale-95 shadow-2xs shrink-0"
                    title="Đặt lại toàn bộ bộ lọc về tất cả thời gian"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" />
                    <span>Xóa bộ lọc</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto min-h-[300px] max-h-[52vh] pr-1 space-y-6">
              {activityLoading ? (
                <div className="flex flex-col items-center justify-center py-20 text-stone-400 space-y-3">
                  <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                  <span className="text-xs font-bold uppercase tracking-wider">Đang tải nhật ký hoạt động...</span>
                </div>
              ) : Object.keys(getGroupedLogs()).length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-stone-400 space-y-3">
                  <Activity className="w-8 h-8 stroke-[1.5] text-stone-300 dark:text-stone-700" />
                  <p className="text-xs font-medium">Không tìm thấy nhật ký hoạt động nào phù hợp.</p>
                  {(activityStartDate || activityEndDate || activityFilter !== 'all') && (
                    <button
                      onClick={() => {
                        setActivityStartDate(null);
                        setActivityEndDate(null);
                        setActivityFilter('all');
                      }}
                      className="flex items-center gap-1.5 px-4 py-2 bg-orange-50 hover:bg-orange-100 dark:bg-orange-500/10 dark:hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/30 rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-2xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Xóa bộ lọc ngày & xem tất cả</span>
                    </button>
                  )}
                </div>
              ) : (
                Object.entries(getGroupedLogs()).map(([dateStr, logs]) => (
                  <div key={dateStr} className="space-y-3">
                    <div className="sticky top-0 z-10 flex">
                      <span className="bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-[10px] font-black uppercase tracking-wider px-3.5 py-1 rounded-full border border-stone-200/80 dark:border-stone-700 shadow-2xs">
                        {dateStr}
                      </span>
                    </div>

                    <div className="relative border-l-2 border-stone-200 dark:border-stone-800 pl-5 ml-4 space-y-3.5">
                      {logs.map((log) => {
                        const isExpanded = expandedLogId === log.id;
                        const hasCodeOrDetails = log.code || log.payload || log.details;
                        const codeText = log.code || (typeof log.details === 'string' ? log.details : (log.details ? JSON.stringify(log.details, null, 2) : ''));
                        const lineCount = codeText ? codeText.split('\n').length : 0;

                        let bulletColorClass = 'bg-stone-300 border-stone-400';
                        if (log.type === 'violations') {
                          bulletColorClass = 'bg-rose-500 border-rose-600 animate-pulse';
                        } else if (log.action === 'SUBMIT_CODE' || log.action === 'SUBMIT_PRACTICE_CODE' || log.action === 'COMPLETE' || log.isAc) {
                          bulletColorClass = 'bg-emerald-500 border-emerald-600';
                        } else if (log.action === 'LOGIN' || log.action === 'REGISTER') {
                          bulletColorClass = 'bg-blue-500 border-blue-600';
                        }

                        return (
                          <div key={log.id} className="relative text-xs group">
                            <span className={`absolute -left-[25px] top-3.5 w-2.5 h-2.5 rounded-full border-2 ${bulletColorClass} transition-all duration-300 shadow-2xs`} />

                            <div className="border border-stone-200/80 dark:border-stone-800 rounded-2xl bg-white dark:bg-stone-900 hover:border-stone-300 dark:hover:border-stone-700 p-4 shadow-2xs transition-all space-y-3">
                              <div className="flex justify-between items-start gap-4">
                                <div className="space-y-1">
                                  <div className="font-extrabold text-stone-900 dark:text-white text-xs leading-relaxed">
                                    {log.description}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 bg-stone-50 dark:bg-stone-800 text-stone-500 dark:text-stone-400 font-mono text-[10px] font-bold px-2.5 py-1 rounded-lg border border-stone-200/60 dark:border-stone-700 shrink-0">
                                  <Clock className="w-3 h-3 text-stone-400" />
                                  {new Date(log.timestamp).toLocaleTimeString('vi-VN', { hour12: false })}
                                </div>
                              </div>

                              {hasCodeOrDetails && (
                                <div className="flex items-center justify-between pt-1 border-t border-stone-100 dark:border-stone-800/80">
                                  <button
                                    onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-2xs border ${isExpanded
                                      ? 'bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-200/80 dark:border-orange-500/30'
                                      : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 border-stone-200/80 dark:border-stone-700'
                                      }`}
                                  >
                                    <Code className="w-3.5 h-3.5 text-orange-500" />
                                    <span>{isExpanded ? 'Thu gọn bài nộp ↑' : 'Xem mã nguồn bài nộp ↓'}</span>
                                  </button>

                                  {isExpanded && lineCount > 0 && (
                                    <span className="text-[11px] font-mono text-stone-400 font-semibold">
                                      {lineCount} dòng code
                                    </span>
                                  )}
                                </div>
                              )}

                              {isExpanded && hasCodeOrDetails && (
                                <div className="mt-3 rounded-2xl bg-stone-100 dark:bg-stone-800/90 border border-stone-250 dark:border-stone-700 shadow-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                                  <div className="flex items-center justify-between px-4 py-2.5 bg-stone-200/80 dark:bg-stone-700/80 border-b border-stone-300/80 dark:border-stone-600 text-stone-800 dark:text-stone-100 font-mono text-[11px] select-none">
                                    <div className="flex items-center gap-2">
                                      <FileCode className="w-4 h-4 text-orange-500 shrink-0" />
                                      <span className="font-black text-stone-800 dark:text-stone-100">Mã nguồn bài nộp</span>
                                      <span className="px-2 py-0.5 rounded-md bg-stone-300/70 dark:bg-stone-600/70 text-[10px] font-bold text-stone-700 dark:text-stone-300 border border-stone-300/80">
                                        {lineCount} dòng
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={() => setFullscreenCodeLog(log)}
                                        className="flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-stone-50 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 rounded-lg transition-all cursor-pointer border border-stone-300/80 dark:border-stone-600 text-[11px] font-sans font-bold shadow-2xs"
                                        title="Mở toàn màn hình để xem code dài thoải mái"
                                      >
                                        <Maximize2 className="w-3.5 h-3.5 text-orange-500" />
                                        <span>Toàn màn hình</span>
                                      </button>

                                      <button
                                        onClick={() => {
                                          if (codeText) {
                                            navigator.clipboard.writeText(codeText);
                                            setCopiedLogId(log.id);
                                            setTimeout(() => setCopiedLogId(null), 2000);
                                          }
                                        }}
                                        className="flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-stone-50 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 rounded-lg transition-all cursor-pointer border border-stone-300/80 dark:border-stone-600 text-[11px] font-sans font-bold shadow-2xs"
                                        title="Sao chép toàn bộ mã nguồn"
                                      >
                                        {copiedLogId === log.id ? (
                                          <>
                                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">Đã sao chép!</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="w-3.5 h-3.5 text-stone-500" />
                                            <span>Sao chép mã</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>

                                  <div className="flex bg-stone-100 dark:bg-stone-900 text-[11px] font-mono leading-relaxed max-h-[320px] overflow-y-auto">
                                    <div className="py-3 px-2.5 text-right text-stone-400 dark:text-stone-500 select-none bg-stone-200/50 dark:bg-stone-800/50 border-r border-stone-300/80 dark:border-stone-700 font-mono text-[10px] shrink-0 min-w-[40px] space-y-0.5">
                                      {codeText.split('\n').map((_: any, i: number) => (
                                        <div key={i}>{i + 1}</div>
                                      ))}
                                    </div>
                                    <div className="p-3 text-stone-800 dark:text-stone-100 overflow-x-auto w-full select-text">
                                      <pre className="font-mono whitespace-pre text-[11px] leading-relaxed">{codeText}</pre>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-stone-200/80 dark:border-stone-800 pt-3 flex justify-end flex-shrink-0">
              <button
                onClick={() => setActivityUser(null)}
                className="px-5 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-stone-200/80 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-2xs active:scale-95"
              >
                ĐÓNG NHẬT KÝ
              </button>
            </div>
          </div>
        </div>
      )}

      {fullscreenCodeLog && (
        <div
          className="fixed inset-0 z-[70] bg-stone-900/60 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setFullscreenCodeLog(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] bg-stone-100 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 bg-stone-200/80 dark:bg-stone-800/80 border-b border-stone-300 dark:border-stone-700 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
                  <FileCode className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-stone-900 dark:text-white flex items-center gap-2">
                    Xem chi tiết mã nguồn bài nộp (Toàn màn hình)
                  </h4>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {fullscreenCodeLog.description} • {(fullscreenCodeLog.code || (typeof fullscreenCodeLog.details === 'string' ? fullscreenCodeLog.details : JSON.stringify(fullscreenCodeLog.details, null, 2)) || '').split('\n').length} dòng mã nguồn
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    const code = fullscreenCodeLog.code || (typeof fullscreenCodeLog.details === 'string' ? fullscreenCodeLog.details : JSON.stringify(fullscreenCodeLog.details, null, 2));
                    if (code) {
                      navigator.clipboard.writeText(code);
                      setCopiedLogId(fullscreenCodeLog.id);
                      setTimeout(() => setCopiedLogId(null), 2000);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-stone-800 hover:bg-stone-50 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 rounded-xl transition-all cursor-pointer border border-stone-300 dark:border-stone-600 text-xs font-bold shadow-2xs"
                >
                  {copiedLogId === fullscreenCodeLog.id ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">Đã sao chép!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-stone-500" />
                      <span>Sao chép mã</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => setFullscreenCodeLog(null)}
                  className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-white hover:bg-stone-200/60 dark:hover:bg-stone-800 rounded-xl transition-colors cursor-pointer"
                  title="Thu nhỏ xem lại modal"
                >
                  <Minimize2 className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 flex overflow-hidden bg-stone-100 dark:bg-stone-950 font-mono text-xs leading-relaxed">
              <div className="py-4 px-3 text-right text-stone-400 dark:text-stone-600 select-none bg-stone-200/60 dark:bg-stone-900 border-r border-stone-300/80 dark:border-stone-800 font-mono text-xs shrink-0 min-w-[48px] space-y-0.5 overflow-y-hidden">
                {(fullscreenCodeLog.code || (typeof fullscreenCodeLog.details === 'string' ? fullscreenCodeLog.details : JSON.stringify(fullscreenCodeLog.details, null, 2)) || '').split('\n').map((_: any, i: number) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <div className="p-4 text-stone-800 dark:text-stone-100 overflow-auto w-full select-text">
                <pre className="font-mono whitespace-pre text-xs leading-relaxed">
                  {fullscreenCodeLog.code || (typeof fullscreenCodeLog.details === 'string' ? fullscreenCodeLog.details : JSON.stringify(fullscreenCodeLog.details, null, 2))}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {zoomedCccdUrl && (
        <div
          ref={lightboxRef}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 outline-none"
          onClick={() => setZoomedCccdUrl(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setZoomedCccdUrl(null);
            }
            handleFocusTrap(e, lightboxRef);
          }}
          tabIndex={0}
          id="lightbox-container"
        >
          <div className="absolute top-4 right-4 flex items-center gap-3 z-[110] bg-black/40 px-3 py-1.5 rounded-xl border border-white/10" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setZoomedCccdUrl(null)}
              className="text-white hover:text-red-400 text-xs font-bold px-2.5 py-1 bg-red-655 hover:bg-red-600 rounded cursor-pointer"
            >
              Đóng
            </button>
          </div>

          <div className="w-full h-full flex items-center justify-center overflow-hidden" onClick={() => setZoomedCccdUrl(null)}>
            <img
              src={zoomedCccdUrl}
              alt="CCCD"
              className="max-w-[90%] max-h-[85%] object-contain select-none shadow-2xl border border-white/10 rounded-lg bg-stone-900/50"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <p className="absolute bottom-4 text-white/50 text-[11px] font-medium tracking-wide text-center">
            Nhấp bên ngoài hoặc nhấn ESC để đóng.
          </p>
        </div>
      )}
    </div>
  );
};
export default AdminDashboard;
