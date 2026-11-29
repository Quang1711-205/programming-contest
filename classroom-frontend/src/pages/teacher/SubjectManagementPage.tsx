import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import {
  subjectService,
  type Subject,
  type SubjectTopic,
  type Lesson,
  type LessonAttachmentFile
} from '../../services/subjectService';
import { personalizationService } from '../../services/personalizationService';
import { teacherMonitorService } from '../../services/teacherMonitorService';
import api from '../../services/api';
import { TeacherSidebar, type SidebarItem } from '../../components/teacher/TeacherSidebar';
import { ChapterExamBuilderModal } from '../../components/teacher/ChapterExamBuilderModal';
import { StudentProgressModal } from '../../components/teacher/StudentProgressModal';
import { TeacherLessonPersonalizationModal } from '../../components/teacher/TeacherLessonPersonalizationModal';
import { AiInsertManagementModal } from '../../components/teacher/AiInsertManagementModal';
import { SubjectGoalSetupModal } from '../../components/teacher/SubjectGoalSetupModal';
import { TeacherOversightPanel } from '../../components/teacher/TeacherOversightPanel';
import { TeacherToolManagementTab } from '../../components/teacher/TeacherToolManagementTab';
import {
  BookOpen, Plus, Trash2, Edit, ChevronRight, ChevronLeft, ChevronDown, Database, Code, Code2, Layout, LayoutDashboard,
  Layers, LogOut, FileText, Video, Paperclip, Upload, X, CheckSquare, Square, Search, Eye, Download,
  Save, MoreVertical, Folder, FolderOpen, PanelLeftClose, PanelLeft, Check, Play, ExternalLink, Users, Zap,
  Clock, CheckCircle2, AlertTriangle, Sparkles, Calendar, Star, TrendingUp, AlertCircle, Info, ArrowRight, Sliders, Bell, RefreshCw,
  ArrowUpDown, ArrowUp, ArrowDown, ArrowLeft, ShieldAlert, Tag, Target, Trophy, Medal
} from 'lucide-react';

const parseSubmissionLogsAndAiFeedback = (detailedLogs?: string | null) => {
  if (!detailedLogs) return { textLogs: [], aiFeedback: null };

  const aiMarker = '=== AI_FEEDBACK ===';
  let textLogsPart = detailedLogs;
  let aiFeedbackJsonStr = '';

  if (detailedLogs.includes(aiMarker)) {
    const parts = detailedLogs.split(aiMarker);
    textLogsPart = parts[0].trim();
    aiFeedbackJsonStr = parts[1].trim();
  }

  const textLogs = textLogsPart
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  let aiFeedback: any = null;
  if (aiFeedbackJsonStr) {
    try {
      const firstBrace = aiFeedbackJsonStr.indexOf('{');
      const lastBrace = aiFeedbackJsonStr.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1) {
        const cleanJson = aiFeedbackJsonStr.substring(firstBrace, lastBrace + 1);
        aiFeedback = JSON.parse(cleanJson);
      }
    } catch (e) {
      console.warn('Could not parse AI feedback JSON:', e);
    }
  }

  return { textLogs, aiFeedback };
};

const getPaginationRange = (current: number, total: number): (number | string)[] => {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | string)[] = [1];

  if (current > 3) {
    pages.push('...');
  }

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  for (let i = start; i <= end; i++) {
    if (!pages.includes(i)) {
      pages.push(i);
    }
  }

  if (current < total - 2) {
    pages.push('...');
  }

  if (!pages.includes(total)) {
    pages.push(total);
  }

  return pages;
};

export const DKT_SKILL_TAGS = [
  { id: 'Input and Output', label: 'Input and Output (Biến & Nhập xuất)' },
  { id: 'Basic Code', label: 'Basic Code (Cú pháp C/C++ cơ bản)' },
  { id: 'Decision', label: 'Decision (Điều kiện if-else / switch)' },
  { id: 'Loop Program', label: 'Loop Program (Vòng lặp for / while)' },
  { id: 'Array', label: 'Array (Mảng 1D & 2D / Ma trận)' },
  { id: 'String', label: 'String (Chuỗi & Xâu ký tự)' },
  { id: 'Pointer', label: 'Pointer (Con trỏ & Bộ nhớ)' },
  { id: 'Recursion', label: 'Recursion (Hàm & Đệ quy)' },
  { id: 'Sort', label: 'Sort (Thuật toán Sắp xếp)' },
  { id: 'Search', label: 'Search (Tìm kiếm nhị phân)' },
  { id: 'Data Structure', label: 'Data Structure (Stack, Queue, List)' },
  { id: 'Dynamic Programming', label: 'Dynamic Programming (Quy hoạch động)' },
  { id: 'Graph Theory', label: 'Graph Theory (Thuật toán Đồ thị)' },
  { id: 'Brute Force', label: 'Brute Force (Vét cạn & Quay lui)' },
  { id: 'Database_SQL', label: 'Database_SQL (Truy vấn CSDL SQL)' },
  { id: 'Web_Frontend', label: 'Web_Frontend (HTML, CSS, JS)' },
];

export const extractDktSkill = (loJson?: string) => {
  if (!loJson) return null;
  try {
    const parsed = JSON.parse(loJson);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed[0].title || parsed[0].id || parsed[0];
    }
    if (typeof parsed === 'string') return parsed;
  } catch {
    if (typeof loJson === 'string' && loJson.trim()) return loJson.trim();
  }
  return null;
};

export const isSqlSubject = (subj?: any, prob?: any) => {
  if (prob && (prob.problemType === 'SQL' || prob.sqlInitScript)) return true;
  if (!subj) return false;
  const code = (subj.code || '').toUpperCase();
  const name = (subj.name || '').toLowerCase();
  const icon = (subj.icon || '');
  return (
    code === 'SQL' ||
    code === 'CSDL' ||
    code.includes('SQL') ||
    code.includes('CSDL') ||
    code.includes('DB') ||
    name.includes('sql') ||
    name.includes('cơ sở dữ liệu') ||
    name.includes('database') ||
    icon === 'Database'
  );
};

export const isWebSubject = (subj?: any, prob?: any) => {
  if (prob && (prob.problemType === 'WEB_FRONTEND' || prob.webTemplateCode)) return true;
  if (!subj) return false;
  const code = (subj.code || '').toUpperCase();
  const name = (subj.name || '').toLowerCase();
  const icon = (subj.icon || '');
  return (
    code === 'WEB_FE' ||
    code === 'WEB' ||
    code === 'CSS' ||
    code === 'JS' ||
    code === 'HTML' ||
    code.includes('WEB') ||
    code.includes('FE') ||
    name.includes('web') ||
    name.includes('frontend') ||
    name.includes('html') ||
    name.includes('css') ||
    name.includes('javascript') ||
    name.includes('js') ||
    icon === 'Layout' ||
    icon === 'Code'
  );
};

export const SubjectManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout } = useAuthStore();

  useEffect(() => {
    if (user && user.role !== 'ADMIN' && !user.canAccessCourses) {
      navigate('/teacher/icpc', { replace: true });
    }
  }, [user, navigate]);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<SubjectTopic | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showPersonalizationModal, setShowPersonalizationModal] = useState(false);

  const [subjectSearchQuery, setSubjectSearchQuery] = useState('');
  const [explorerSearchQuery, setExplorerSearchQuery] = useState('');

  const [expandedCourseIds, setExpandedCourseIds] = useState<Set<string>>(new Set());
  const [expandedTopicIds, setExpandedTopicIds] = useState<Set<string>>(new Set());

  const [workspaceTab, setWorkspaceTab] = useState<'resources' | 'exercises' | 'prerequisites'>('resources');

  const [subjectDashboardTab, setSubjectDashboardTab] = useState<'analytics' | 'curriculum' | 'problems' | 'remedial_problems' | 'announcements' | 'activities' | 'leaderboard' | 'students' | 'tool_management' | 'settings'>('analytics');

  const [remedialSubTab, setRemedialSubTab] = useState<'history' | 'bank' | 'config'>('history');
  const [remedialFilterSkill, setRemedialFilterSkill] = useState<string>('');
  const [remedialMasteryThreshold, setRemedialMasteryThreshold] = useState<number>(70);
  const [remedialFailTriggerCount, setRemedialFailTriggerCount] = useState<number>(3);
  const [remedialMaxExercisesPerBatch, setRemedialMaxExercisesPerBatch] = useState<number>(2);
  const [remedialAutoUnlock, setRemedialAutoUnlock] = useState<boolean>(true);

  const [remedialBankProblems, setRemedialBankProblems] = useState<any[]>([]);
  const [remedialHistoryList, setRemedialHistoryList] = useState<any[]>([]);
  const [loadingRemedialData, setLoadingRemedialData] = useState<boolean>(false);
  const [remedialSearchQuery, setRemedialSearchQuery] = useState<string>('');
  const [remedialBankFilterTab, setRemedialBankFilterTab] = useState<'all' | 'with_problems' | 'empty'>('all');

  const [showRemedialModal, setShowRemedialModal] = useState<boolean>(false);
  const [editingRemedialProblemId, setEditingRemedialProblemId] = useState<string | null>(null);
  const [remSkillTag, setRemSkillTag] = useState<string>('Input and Output');
  const [remTitle, setRemTitle] = useState<string>('');
  const [remDescription, setRemDescription] = useState<string>('');
  const [remDifficulty, setRemDifficulty] = useState<string>('EASY');
  const [remSampleInput, setRemSampleInput] = useState<string>('');
  const [remSampleOutput, setRemSampleOutput] = useState<string>('');
  const [remTestCases, setRemTestCases] = useState<{ input: string; output: string; points: number }[]>([
    { input: '', output: '', points: 5 }
  ]);
  const [savingRemedialProblem, setSavingRemedialProblem] = useState<boolean>(false);
  const [teacherSubjectProgress, setTeacherSubjectProgress] = useState<{ lessons: any[]; students: any[]; progresses: any[] } | null>(null);
  const [loadingSubjectProgress, setLoadingSubjectProgress] = useState(false);
  const [dashboardAnalyticsData, setDashboardAnalyticsData] = useState<any | null>(null);
  const [loadingAnalyticsData, setLoadingAnalyticsData] = useState(false);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [subjectProblemSearch, setSubjectProblemSearch] = useState('');
  const [leaderboardSearchQuery, setLeaderboardSearchQuery] = useState<string>('');
  const [membersSearchQuery, setMembersSearchQuery] = useState<string>('');

  const [selectedFilterPreset, setSelectedFilterPreset] = useState<'all' | 'month' | '7d' | '14d' | '30d' | 'custom'>('all');
  const [filterDisplayText, setFilterDisplayText] = useState<string>('Tất cả thời gian');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState<boolean>(false);
  const [isCustomDateModalOpen, setIsCustomDateModalOpen] = useState<boolean>(false);
  const [isAiInsertModalOpen, setIsAiInsertModalOpen] = useState<boolean>(false);
  const [isAttentionReportOpen, setIsAttentionReportOpen] = useState<boolean>(false);
  const [customStartInput, setCustomStartInput] = useState<string>('2025-05-01');
  const [customEndInput, setCustomEndInput] = useState<string>('2025-05-31');
  const [filterToastMessage, setFilterToastMessage] = useState<string | null>(null);

  const [teacherNotifications, setTeacherNotifications] = useState<any[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState<boolean>(false);
  const [notificationSearch, setNotificationSearch] = useState<string>('');
  const [notificationFilterType, setNotificationFilterType] = useState<string>('ALL');

  const [teacherActivities, setTeacherActivities] = useState<any[]>([]);
  const [loadingActivities, setLoadingActivities] = useState<boolean>(false);
  const [activitySearch, setActivitySearch] = useState<string>('');
  const [activityFilterType, setActivityFilterType] = useState<string>('ALL');
  const [activityCurrentPage, setActivityCurrentPage] = useState<number>(1);
  const ACTIVITY_PAGE_SIZE = 10;
  const [activitySubView, setActivitySubView] = useState<'oversight' | 'audit_log'>('oversight');

  const [isSubjectGoalModalOpen, setIsSubjectGoalModalOpen] = useState<boolean>(false);

  const handleSaveSubjectGoals = async (goalsData: any) => {
    if (!selectedSubject) return;

    let updatedDescription = selectedSubject.description || '';
    let existingObj: any = {};
    try {
      if (updatedDescription.includes('{') && updatedDescription.includes('aiGoalConfig')) {
        existingObj = JSON.parse(updatedDescription);
      } else {
        existingObj = { text: updatedDescription };
      }
    } catch (e) {
      existingObj = { text: updatedDescription };
    }

    existingObj.aiGoalConfig = goalsData;
    const finalDescription = JSON.stringify(existingObj);

    await subjectService.updateSubject(selectedSubject.id, {
      description: finalDescription,
    });

    const updatedSub = await subjectService.getSubjectById(selectedSubject.id);
    setSelectedSubject(updatedSub);
    setFilterToastMessage('Đã lưu cấu hình Mục tiêu AI Học Phần thành công!');
    setTimeout(() => setFilterToastMessage(null), 3000);
  };

  const STUDENT_PAGE_SIZE = 15;
  const [studentCurrentPage, setStudentCurrentPage] = useState<number>(1);
  const [studentSortConfig, setStudentSortConfig] = useState<{
    key: 'sbd' | 'name' | 'videoMinutes' | 'completedCount' | 'pct' | 'statusPriority' | null;
    direction: 'asc' | 'desc';
  }>({ key: null, direction: 'asc' });

  const handleStudentSort = (key: 'sbd' | 'name' | 'videoMinutes' | 'completedCount' | 'pct' | 'statusPriority') => {
    setStudentCurrentPage(1);
    setStudentSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  };

  const handleApplyFilter = async (
    presetKey: 'all' | 'month' | '7d' | '14d' | '30d' | 'custom',
    customStart?: string,
    customEnd?: string,
  ) => {
    if (!selectedSubject?.id) return;
    setLoadingAnalyticsData(true);
    setIsFilterDropdownOpen(false);

    let params: { startDate?: string; endDate?: string; preset?: string } = {};
    let displayText = 'Tất cả thời gian';

    if (presetKey === 'all') {
      params = { preset: 'all' };
      displayText = 'Tất cả thời gian';
    } else if (presetKey === '7d') {
      params = { preset: '7d' };
      const now = new Date();
      const past = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
      displayText = `${past.getDate().toString().padStart(2, '0')}/${(past.getMonth() + 1).toString().padStart(2, '0')} - ${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;
    } else if (presetKey === '14d') {
      params = { preset: '14d' };
      const now = new Date();
      const past = new Date(now.getTime() - 14 * 24 * 3600 * 1000);
      displayText = `${past.getDate().toString().padStart(2, '0')}/${(past.getMonth() + 1).toString().padStart(2, '0')} - ${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;
    } else if (presetKey === '30d') {
      params = { preset: '30d' };
      const now = new Date();
      const past = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
      displayText = `${past.getDate().toString().padStart(2, '0')}/${(past.getMonth() + 1).toString().padStart(2, '0')} - ${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;
    } else if (presetKey === 'month') {
      params = { preset: 'month' };
      displayText = 'Tháng 5/2025 (01/05 - 31/05)';
    } else if (presetKey === 'custom' && customStart && customEnd) {
      params = { startDate: customStart, endDate: customEnd, preset: 'custom' };
      const dStart = new Date(customStart);
      const dEnd = new Date(customEnd);
      displayText = `${dStart.getDate().toString().padStart(2, '0')}/${(dStart.getMonth() + 1).toString().padStart(2, '0')}/${dStart.getFullYear()} - ${dEnd.getDate().toString().padStart(2, '0')}/${(dEnd.getMonth() + 1).toString().padStart(2, '0')}/${dEnd.getFullYear()}`;
    }

    try {
      const data = await subjectService.getTeacherSubjectDashboardAnalytics(selectedSubject.id, params);
      setDashboardAnalyticsData(data);
      setSelectedFilterPreset(presetKey);
      setFilterDisplayText(displayText);
      setFilterToastMessage(`Đã cập nhật dữ liệu bộ lọc: ${displayText}`);
      setTimeout(() => setFilterToastMessage(null), 4000);
    } catch (err) {
      console.error('Filter analytics error:', err);
    } finally {
      setLoadingAnalyticsData(false);
      setIsCustomDateModalOpen(false);
    }
  };

  const [showStudentDetailModal, setShowStudentDetailModal] = useState(false);
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<any | null>(null);
  const [studentDetailProblemSessions, setStudentDetailProblemSessions] = useState<any[]>([]);
  const [loadingStudentDetailSessions, setLoadingStudentDetailSessions] = useState(false);
  const [studentModalTab, setStudentModalTab] = useState<'lessons' | 'exercises' | 'timeline'>('lessons');

  const [showSubmissionHistoryModal, setShowSubmissionHistoryModal] = useState(false);
  const [selectedSubmissionProblem, setSelectedSubmissionProblem] = useState<any | null>(null);
  const [selectedSessionDetail, setSelectedSessionDetail] = useState<any | null>(null);
  const [allStudentSubmissionsList, setAllStudentSubmissionsList] = useState<any[]>([]);
  const [matchedSessionSubmissionsList, setMatchedSessionSubmissionsList] = useState<any[]>([]);
  const [showAllSubmissionsToggle, setShowAllSubmissionsToggle] = useState(false);
  const [loadingSubmissionsList, setLoadingSubmissionsList] = useState(false);
  const [expandedSubmissionId, setExpandedSubmissionId] = useState<string | null>(null);

  const handleViewSessionSubmissions = async (sessOrProblem: any, studentId: string) => {
    if (!sessOrProblem) return;

    const sess = sessOrProblem.problem ? sessOrProblem : null;
    const problem = sessOrProblem.problem || sessOrProblem;
    if (!problem || !problem.id) return;

    setSelectedSessionDetail(sess);
    setSelectedSubmissionProblem(problem);
    setShowSubmissionHistoryModal(true);
    setLoadingSubmissionsList(true);
    setExpandedSubmissionId(null);
    setShowAllSubmissionsToggle(false);

    try {
      const subs = await subjectService.getStudentProblemSubmissions(problem.id, studentId);
      const safeSubs = subs || [];
      setAllStudentSubmissionsList(safeSubs);

      if (sess && safeSubs.length > 0) {
        const sessStart = new Date(sess.startTime).getTime();
        const sessEnd = sess.endTime
          ? new Date(sess.endTime).getTime()
          : (sess.lastActiveAt ? new Date(sess.lastActiveAt).getTime() : sessStart);

        const matched = safeSubs.filter((sub: any) => {
          const subTime = new Date(sub.createdAt).getTime();
          return subTime >= sessStart - 300000 && subTime <= sessEnd + 300000;
        });

        if (matched.length > 0) {
          setMatchedSessionSubmissionsList(matched);
          setExpandedSubmissionId(matched[0].id);
        } else {
          const closestSub = safeSubs.reduce((closest: any, curr: any) => {
            const closestDiff = Math.abs(new Date(closest.createdAt).getTime() - sessEnd);
            const currDiff = Math.abs(new Date(curr.createdAt).getTime() - sessEnd);
            return currDiff < closestDiff ? curr : closest;
          }, safeSubs[0]);

          setMatchedSessionSubmissionsList([closestSub]);
          setExpandedSubmissionId(closestSub.id);
        }
      } else {
        setMatchedSessionSubmissionsList(safeSubs);
        if (safeSubs.length > 0) {
          setExpandedSubmissionId(safeSubs[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch student submissions:', err);
      setAllStudentSubmissionsList([]);
      setMatchedSessionSubmissionsList([]);
    } finally {
      setLoadingSubmissionsList(false);
    }
  };

  const handleOpenStudentDetail = async (std: any) => {
    setSelectedStudentDetail(std);
    setShowStudentDetailModal(true);
    if (selectedSubject) {
      setLoadingStudentDetailSessions(true);
      try {
        const res = await subjectService.getTeacherProblemSessions({ subjectId: selectedSubject.id });
        if (res.success) {
          const stdSessions = (res.sessions || []).filter((s: any) => s.student?.id === std.id || s.studentId === std.id);
          setStudentDetailProblemSessions(stdSessions);
        }
      } catch (e) {
        console.error('Failed to fetch student problem sessions:', e);
      } finally {
        setLoadingStudentDetailSessions(false);
      }
    }
  };

  const [settingsSubjName, setSettingsSubjName] = useState('');
  const [settingsSubjCode, setSettingsSubjCode] = useState('');
  const [settingsSubjDesc, setSettingsSubjDesc] = useState('');
  const [savingSubjectSettings, setSavingSubjectSettings] = useState(false);

  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjName, setSubjName] = useState('');
  const [subjCode, setSubjCode] = useState('');
  const [subjDesc, setSubjDesc] = useState('');
  const [subjIcon, setSubjIcon] = useState('BookOpen');

  const [showTopicModal, setShowTopicModal] = useState(false);
  const [editingTopic, setEditingTopic] = useState<SubjectTopic | null>(null);
  const [topicName, setTopicName] = useState('');
  const [topicDesc, setTopicDesc] = useState('');
  const [collapsedTopicIds, setCollapsedTopicIds] = useState<Set<string>>(new Set());

  const toggleTopicCollapse = (topicId: string) => {
    setCollapsedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) {
        next.delete(topicId);
      } else {
        next.add(topicId);
      }
      return next;
    });
  };

  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [lessonAttachmentFiles, setLessonAttachmentFiles] = useState<LessonAttachmentFile[]>([]);
  const [lessonProblemIds, setLessonProblemIds] = useState<string[]>([]);
  const [lessonPrerequisiteIds, setLessonPrerequisiteIds] = useState<string[]>([]);
  const [fileUploading, setFileUploading] = useState(false);
  const [savingLesson, setSavingLesson] = useState(false);

  const [topicExamPassScore, setTopicExamPassScore] = useState<number>(70);
  const [topicExamProblemIds, setTopicExamProblemIds] = useState<string[]>([]);
  const [topicExamQuestions, setTopicExamQuestions] = useState<any[]>([]);
  const [examTab, setExamTab] = useState<'QUIZ' | 'PRACTICE'>('QUIZ');
  const [savingTopicExam, setSavingTopicExam] = useState(false);

  const [quizText, setQuizText] = useState('');
  const [quizOptA, setQuizOptA] = useState('');
  const [quizOptB, setQuizOptB] = useState('');
  const [quizOptC, setQuizOptC] = useState('');
  const [quizOptD, setQuizOptD] = useState('');
  const [quizCorrect, setQuizCorrect] = useState<number>(0);
  const [quizPoints, setQuizPoints] = useState<number>(1);
  const [quizExplanation, setQuizExplanation] = useState('');

  const [subjectProblems, setSubjectProblems] = useState<any[]>([]);
  const [probLoading, setProbLoading] = useState(false);
  const [showProblemModal, setShowProblemModal] = useState(false);
  const [editingProblem, setEditingProblem] = useState<any | null>(null);

  const dedicatedLessonProblems = useMemo(() => {
    if (!selectedLesson) return [];
    return subjectProblems
      .filter((prob) => lessonProblemIds.includes(prob.id))
      .filter((prob) => !prob.title || (!prob.title.includes('[Bài Bổ Trợ') && !prob.title.includes('[Bài Bổ Trợ AI]') && !prob.title.includes('[Bài Bổ Trợ DKT]') && !prob.title.includes('[Bài Bổ Trợ Agent]')));
  }, [selectedLesson?.id, lessonProblemIds, subjectProblems]);

  const regularSubjectProblems = useMemo(() => {
    return subjectProblems.filter(
      (p: any) => !p.title || (!p.title.includes('[Bài Bổ Trợ') && !p.title.includes('[Bài Bổ Trợ AI]') && !p.title.includes('[Bài Bổ Trợ DKT]') && !p.title.includes('[Bài Bổ Trợ Agent]'))
    );
  }, [subjectProblems]);

  const [probTitle, setProbTitle] = useState('');
  const [probDesc, setProbDesc] = useState('');
  const [probDescMode, setProbDescMode] = useState<'fields' | 'markdown'>('fields');
  const [probRequirement, setProbRequirement] = useState('');
  const [probExpectedResult, setProbExpectedResult] = useState('');
  const [probNotes, setProbNotes] = useState('');
  const [probPoints, setProbPoints] = useState(1.0);
  const [probTime, setProbTime] = useState(1000);
  const [probMem, setProbMem] = useState(256);
  const [probProblemType, setProbProblemType] = useState<'ALGORITHM' | 'SQL' | 'WEB_FRONTEND'>('ALGORITHM');

  const [probSqlInitScript, setProbSqlInitScript] = useState('');
  const [probSqlSolutionQuery, setProbSqlSolutionQuery] = useState('');

  const [probWebTemplateCode, setProbWebTemplateCode] = useState('');

  const [probInputFormat, setProbInputFormat] = useState('');
  const [probOutputFormat, setProbOutputFormat] = useState('');
  const [probSampleInput, setProbSampleInput] = useState('');
  const [probSampleOutput, setProbSampleOutput] = useState('');
  const [probTestCases, setProbTestCases] = useState<{ input: string; output: string; points: number }[]>([]);
  const [probTargetLessonId, setProbTargetLessonId] = useState<string | null>(null);

  const [probSubtopic, setProbSubtopic] = useState('');
  const [lessonDktSkillTag, setLessonDktSkillTag] = useState('');

  const fetchSubjects = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await subjectService.getSubjects();
      const filtered = (data || []).filter(
        (s) => s.code !== 'DSA' && !s.name.toLowerCase().includes('cấu trúc dữ liệu')
      );
      setSubjects(filtered);

      if (filtered.length > 0) {
        setExpandedCourseIds(new Set(filtered.map((s) => s.id)));
        const allTopicIds: string[] = [];
        filtered.forEach((s) => {
          (s.topics || []).forEach((t) => allTopicIds.push(t.id));
        });
        setExpandedTopicIds(new Set(allTopicIds));

        const paramSubjId = searchParams.get('subjectId');
        if (paramSubjId) {
          const matched = filtered.find((s) => s.id === paramSubjId);
          setSelectedSubject(matched || null);
        } else {
          setSelectedSubject(null);
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Không thể tải danh sách môn học.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubjects();
  }, []);

  useEffect(() => {
    const paramSubjId = searchParams.get('subjectId');
    if (paramSubjId && subjects.length > 0) {
      const matched = subjects.find((s) => s.id === paramSubjId);
      if (matched && matched.id !== selectedSubject?.id) {
        setSelectedSubject(matched);
      }
    } else if (!paramSubjId && selectedSubject !== null) {
      setSelectedSubject(null);
      setSelectedTopic(null);
      setSelectedLesson(null);
    }
  }, [searchParams, subjects]);

  const fetchRemedialData = async () => {
    if (!selectedSubject) return;
    setLoadingRemedialData(true);
    try {
      const bankData = await subjectService.getRemedialProblems(selectedSubject.id);
      setRemedialBankProblems(bankData || []);

      const aiData = await subjectService.getTeacherSubjectAiInsertList(selectedSubject.id);
      const rawExercises = aiData?.exercises || [];
      const formattedHistory = rawExercises.map((ae: any) => ({
        id: ae.id,
        studentName: ae.student?.name || 'Học sinh',
        studentSbd: ae.student?.sbd || ae.student?.username || 'SV',
        lessonTitle: ae.lesson?.title || 'Bài học',
        skillTag: ae.knowledgeTag || 'Input and Output',
        problemTitle: ae.title || 'Bài tập bổ sung AI',
        triggerReason: ae.aiFeedbackJson
          ? (typeof ae.aiFeedbackJson === 'string' ? (JSON.parse(ae.aiFeedbackJson)?.triggerReason || ae.aiFeedbackJson) : 'Làm sai bài tập chính nhiều lần')
          : 'DKT Skill Mastery < 70%',
        insertedAt: new Date(ae.createdAt).toLocaleString('vi-VN'),
        status: ae.isCompleted ? 'SOLVED' : 'IN_PROGRESS',
        score: ae.isCompleted ? 100 : (ae.studentCode ? 40 : 0),
        difficulty: ae.difficulty || 'EASY',
      }));
      setRemedialHistoryList(formattedHistory);
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu bài tập bổ sung AI:', err);
    } finally {
      setLoadingRemedialData(false);
    }
  };

  useEffect(() => {
    if (selectedSubject && subjectDashboardTab === 'remedial_problems') {
      fetchRemedialData();
    }
  }, [selectedSubject?.id, subjectDashboardTab]);

  const handleEditRemedialProblem = (prob: any) => {
    setEditingRemedialProblemId(prob.id);
    setRemSkillTag(prob.skillTag || prob.subtopic || 'Input and Output');
    setRemTitle(prob.title || '');
    setRemDescription(prob.description || '');
    setRemDifficulty(prob.difficulty || 'EASY');
    setRemSampleInput(prob.sampleInput || '');
    setRemSampleOutput(prob.sampleOutput || '');

    let tcArray: any[] = [];
    if (prob.testCasesJson) {
      try {
        tcArray = typeof prob.testCasesJson === 'string' ? JSON.parse(prob.testCasesJson) : prob.testCasesJson;
      } catch (e) {}
    } else if (Array.isArray(prob.testCases)) {
      tcArray = prob.testCases;
    }
    setRemTestCases(tcArray && tcArray.length > 0 ? tcArray : [{ input: '', output: '', points: 5 }]);
    setShowRemedialModal(true);
  };

  const handleSaveRemedialProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || !remTitle.trim()) return;

    setSavingRemedialProblem(true);
    try {
      const validTestCases = remTestCases.filter((tc) => tc.input || tc.output);
      const payload = {
        skillTag: remSkillTag,
        title: remTitle,
        description: remDescription,
        difficulty: remDifficulty,
        sampleInput: remSampleInput,
        sampleOutput: remSampleOutput,
        testCases: validTestCases,
        problemType: 'ALGORITHM',
      };

      if (editingRemedialProblemId) {
        await subjectService.updateRemedialProblem(editingRemedialProblemId, payload);
        alert('🎉 Đã cập nhật bài tập bổ sung thành công!');
      } else {
        await subjectService.createRemedialProblem(selectedSubject.id, payload);
        alert('🎉 Đã thêm bài tập bổ sung mới vào CSDL bảng riêng (remedial_problem_bank) thành công!');
      }

      setShowRemedialModal(false);
      setEditingRemedialProblemId(null);
      setRemTitle('');
      setRemDescription('');
      setRemSampleInput('');
      setRemSampleOutput('');
      setRemTestCases([{ input: '', output: '', points: 5 }]);
      fetchRemedialData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu bài tập bổ sung.');
    } finally {
      setSavingRemedialProblem(false);
    }
  };

  const handleExportRemedialSampleJson = () => {
    if (!selectedSubject) return;

    const sampleData = [
      {
        skillTag: 'Input and Output',
        title: 'Củng cố Nhập xuất biến số thực với 2 chữ số thập phân',
        description: 'Viết chương trình nhập vào một số thực X. In ra màn hình giá trị X được làm tròn lấy đúng 2 chữ số sau dấu phẩy.',
        difficulty: 'EASY',
        sampleInput: '5.2568',
        sampleOutput: '5.26',
        testCases: [
          { input: '5.2568', output: '5.26', points: 5 },
          { input: '12.000', output: '12.00', points: 5 }
        ]
      },
      {
        skillTag: 'Loop Program',
        title: 'Củng cố Vòng lặp For đếm số chia hết cho 3',
        description: 'Viết chương trình nhập số nguyên N. Đếm số lượng các số từ 1 đến N chia hết cho 3.',
        difficulty: 'EASY',
        sampleInput: '10',
        sampleOutput: '3',
        testCases: [
          { input: '10', output: '3', points: 5 },
          { input: '100', output: '33', points: 5 }
        ]
      }
    ];

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(sampleData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `mau_bai_tap_bo_sung_${selectedSubject.code.toLowerCase()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportRemedialJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSubject) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const raw = event.target?.result as string;
        const parsed = JSON.parse(raw);
        const problemsArray = Array.isArray(parsed) ? parsed : [parsed];

        if (problemsArray.length === 0) {
          alert('File JSON không chứa bài tập bổ sung nào.');
          return;
        }

        let successCount = 0;
        for (const item of problemsArray) {
          if (!item.title) continue;

          await subjectService.createRemedialProblem(selectedSubject.id, {
            skillTag: item.skillTag || item.subtopic || 'Input and Output',
            title: item.title,
            description: item.description || item.requirement || '',
            difficulty: item.difficulty || 'EASY',
            sampleInput: item.sampleInput || '',
            sampleOutput: item.sampleOutput || '',
            testCases: item.testCases || [],
            problemType: 'ALGORITHM',
          });
          successCount++;
        }

        fetchRemedialData();
        alert(`🎉 Đã import thành công ${successCount} bài tập bổ sung vào CSDL bảng riêng (remedial_problem_bank)!`);
      } catch (err: any) {
        console.error('Lỗi khi import file JSON bài tập bổ sung:', err);
        alert(err.response?.data?.message || 'Lỗi khi đọc file JSON bài tập bổ sung.');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleDeleteRemedialBankProblem = async (problemId: string) => {
    if (!window.confirm('Bạn có chắc muốn xóa bài tập bổ sung này khỏi CSDL?')) return;
    try {
      await subjectService.deleteRemedialProblem(problemId);
      fetchRemedialData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa bài tập bổ sung.');
    }
  };

  const handleDeleteAiInsertHistoryItem = async (exerciseId: string) => {
    if (!window.confirm('Bạn có chắc muốn gỡ lượt bổ sung bài tập này của học sinh?')) return;
    try {
      await subjectService.deleteTeacherAiInsertExercise(exerciseId);
      fetchRemedialData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi gỡ bài tập bổ sung.');
    }
  };

  useEffect(() => {
    if (!selectedSubject) {
      setSubjectProblems([]);
      return;
    }
    const fetchProblems = async () => {
      setProbLoading(true);
      try {
        const probs = await subjectService.getSubjectProblems(selectedSubject.id);
        setSubjectProblems(probs || []);
      } catch (err) {
        console.error('Failed to load subject problems:', err);
      } finally {
        setProbLoading(false);
      }
    };

    fetchProblems();
  }, [selectedSubject?.id]);

  useEffect(() => {
    if (!selectedSubject) {
      setTeacherSubjectProgress(null);
      setDashboardAnalyticsData(null);
      return;
    }
    setSettingsSubjName(selectedSubject.name || '');
    setSettingsSubjCode(selectedSubject.code || '');
    setSettingsSubjDesc(selectedSubject.description || '');

    const fetchProgress = async () => {
      setLoadingSubjectProgress(true);
      try {
        const res = await subjectService.getTeacherSubjectProgress(selectedSubject.id);
        setTeacherSubjectProgress(res || { lessons: [], students: [], progresses: [] });
      } catch (err) {
        console.error('Failed to load teacher subject progress:', err);
      } finally {
        setLoadingSubjectProgress(false);
      }
    };

    const fetchAnalytics = async () => {
      setLoadingAnalyticsData(true);
      try {
        const analytics = await subjectService.getTeacherSubjectDashboardAnalytics(selectedSubject.id);
        setDashboardAnalyticsData(analytics);
      } catch (err) {
        console.error('Failed to load dashboard analytics:', err);
      } finally {
        setLoadingAnalyticsData(false);
      }
    };

    const fetchNotifications = async () => {
      setLoadingNotifications(true);
      try {
        const res = await personalizationService.getTeacherClassNotifications(selectedSubject.id);
        setTeacherNotifications(res.notifications || []);
      } catch (err) {
        console.error('Failed to load teacher class notifications:', err);
      } finally {
        setLoadingNotifications(false);
      }
    };

    const fetchActivities = async () => {
      setLoadingActivities(true);
      try {
        const res = await personalizationService.getTeacherClassActivities(selectedSubject.id);
        setTeacherActivities(res.activities || []);
      } catch (err) {
        console.error('Failed to load teacher class activities:', err);
      } finally {
        setLoadingActivities(false);
      }
    };

    fetchProgress();
    fetchAnalytics();
    fetchNotifications();
    fetchActivities();
  }, [selectedSubject?.id]);

  const handleSaveSubjectSettings = async () => {
    if (!selectedSubject) return;
    if (!settingsSubjName.trim() || !settingsSubjCode.trim()) {
      alert('Vui lòng nhập tên môn và mã môn học.');
      return;
    }
    setSavingSubjectSettings(true);
    try {
      const updated = await subjectService.updateSubject(selectedSubject.id, {
        name: settingsSubjName.trim(),
        code: settingsSubjCode.trim(),
        description: settingsSubjDesc.trim(),
      });
      setSelectedSubject(updated);
      fetchSubjects();
      alert('Đã lưu cấu hình môn học thành công!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi khi lưu cấu hình môn học.');
    } finally {
      setSavingSubjectSettings(false);
    }
  };

  const handleExportProgressCsv = () => {
    if (!selectedSubject || !teacherSubjectProgress) return;
    const students = teacherSubjectProgress.students || [];
    const lessons = teacherSubjectProgress.lessons || [];
    const progresses = teacherSubjectProgress.progresses || [];

    const headers = ['Mã Sinh Viên (SBD)', 'Họ và Tên', 'Email', 'Thời Gian Xem Video (Phút)', 'Số Bài Học Hoàn Thành', 'Tổng Bài Học', 'Tỉ Lệ Hoàn Thành (%)'];

    const rows = students.map((std: any) => {
      const stdProgs = progresses.filter((p: any) => p.studentId === std.id);
      const completedCount = stdProgs.filter((p: any) => p.isCompleted).length;
      let totalVideoSeconds = 0;
      for (const p of stdProgs) {
        totalVideoSeconds += Math.max(p.watchedSeconds || 0, p.maxPositionSeconds || 0);
      }
      const videoMinutes = (totalVideoSeconds / 60).toFixed(1);
      const percent = lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;

      return [
        `"${std.sbd || ''}"`,
        `"${std.name || ''}"`,
        `"${std.email || ''}"`,
        videoMinutes,
        completedCount,
        lessons.length,
        `"${percent}%"`,
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bao_Cao_Tien_Do_${selectedSubject.code || 'Mon_Hoc'}.csv`;
    link.click();
  };

  useEffect(() => {
    if (selectedTopic) {
      setTopicExamPassScore(selectedTopic.examPassScore || 70);
      let probIds: string[] = [];
      let questions: any[] = [];

      if (selectedTopic.examQuestionsJson) {
        try {
          questions = JSON.parse(selectedTopic.examQuestionsJson);
        } catch (e) {
          questions = [];
        }
      } else if (selectedTopic.examProblemIdsJson) {
        try {
          probIds = JSON.parse(selectedTopic.examProblemIdsJson);
          questions = probIds.map((pid, idx) => ({
            id: `prac_${idx}_${Date.now()}`,
            type: 'PRACTICE',
            problemId: pid,
            points: 1,
          }));
        } catch (e) {
          questions = [];
        }
      }

      setTopicExamQuestions(questions);
      setTopicExamProblemIds(probIds);
    } else {
      setTopicExamQuestions([]);
      setTopicExamProblemIds([]);
    }
  }, [
    selectedTopic?.id,
    selectedTopic?.examQuestionsJson,
    selectedTopic?.examProblemIdsJson,
    selectedTopic?.examPassScore,
  ]);

  const [showExamBuilderModal, setShowExamBuilderModal] = useState(false);

  const handleSaveExamModal = async (data: {
    examPassScore: number;
    examDurationMinutes: number;
    examQuestionsJson: string;
    examProblemIdsJson: string;
  }) => {
    if (!selectedTopic) return;
    try {
      const updated = await subjectService.updateTopic(selectedTopic.id, {
        examPassScore: data.examPassScore,
        examDurationMinutes: data.examDurationMinutes,
        examQuestionsJson: data.examQuestionsJson,
        examProblemIdsJson: data.examProblemIdsJson,
      });

      setSelectedTopic(updated);

      setSelectedSubject((prevSubj) => {
        if (!prevSubj) return prevSubj;
        return {
          ...prevSubj,
          topics: (prevSubj.topics || []).map((t) => (t.id === updated.id ? updated : t)),
        };
      });

      fetchSubjects();
      alert('Đã lưu đề kiểm tra chương thành công!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Có lỗi khi lưu đề thi.');
    }
  };

  const handleDeleteChapterExam = async () => {
    if (!selectedTopic) return;
    if (!confirm(`BẠN CÓ CHẮC CHẮN MUỐN XÓA ĐỀ KIỂM TRA CHƯƠNG "${selectedTopic.name}"?`)) return;

    try {
      const updated = await subjectService.updateTopic(selectedTopic.id, {
        examPassScore: 70,
        examQuestionsJson: '[]',
        examProblemIdsJson: '[]',
      });
      setSelectedTopic(updated);
      fetchSubjects();
      alert('Đã xóa đề kiểm tra chương.');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa đề kiểm tra.');
    }
  };

  const handleAddQuizQuestion = () => {
    if (!quizText.trim()) {
      alert('Vui lòng nhập nội dung câu hỏi trắc nghiệm.');
      return;
    }
    if (!quizOptA.trim() || !quizOptB.trim()) {
      alert('Vui lòng nhập ít nhất 2 đáp án (A và B).');
      return;
    }

    const newQuestion = {
      id: `quiz_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'QUIZ',
      question: quizText.trim(),
      options: [quizOptA.trim(), quizOptB.trim(), quizOptC.trim(), quizOptD.trim()].filter(Boolean),
      correctOption: Number(quizCorrect),
      points: Number(quizPoints) || 1,
      explanation: quizExplanation.trim(),
    };

    setTopicExamQuestions((prev) => [...prev, newQuestion]);

    setQuizText('');
    setQuizOptA('');
    setQuizOptB('');
    setQuizOptC('');
    setQuizOptD('');
    setQuizCorrect(0);
    setQuizPoints(1);
    setQuizExplanation('');
  };

  const handleAddPracticeQuestion = (prob: any) => {
    const exists = topicExamQuestions.some((q) => q.type === 'PRACTICE' && q.problemId === prob.id);
    if (exists) {
      setTopicExamQuestions((prev) => prev.filter((q) => !(q.type === 'PRACTICE' && q.problemId === prob.id)));
    } else {
      setTopicExamQuestions((prev) => [
        ...prev,
        {
          id: `prac_${prob.id}`,
          type: 'PRACTICE',
          problemId: prob.id,
          problemTitle: prob.title,
          points: prob.points || 1,
        },
      ]);
    }
  };

  const handleRemoveQuestion = (qId: string) => {
    setTopicExamQuestions((prev) => prev.filter((q) => q.id !== qId));
  };

  const handleSaveChapterExam = async () => {
    if (!selectedTopic) return;
    setSavingTopicExam(true);
    try {
      const practiceIds = topicExamQuestions
        .filter((q) => q.type === 'PRACTICE' && q.problemId)
        .map((q) => q.problemId);

      const updated = await subjectService.updateTopic(selectedTopic.id, {
        examPassScore: Number(topicExamPassScore),
        examQuestionsJson: JSON.stringify(topicExamQuestions),
        examProblemIdsJson: JSON.stringify(practiceIds),
      });
      setSelectedTopic(updated);
      fetchSubjects();
      alert('Đã lưu cấu hình Đề kiểm tra chương thành công!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu bài kiểm tra.');
    } finally {
      setSavingTopicExam(false);
    }
  };

  useEffect(() => {
    if (selectedLesson) {
      setLessonTitle(selectedLesson.title || '');
      setLessonContent(selectedLesson.content || '');
      setLessonVideoUrl(selectedLesson.videoUrl || '');

      const extractedSkill = extractDktSkill(selectedLesson.learningObjectivesJson);
      setLessonDktSkillTag(extractedSkill || '');

      let files: LessonAttachmentFile[] = [];
      if (selectedLesson.attachmentFilesJson) {
        try {
          files = JSON.parse(selectedLesson.attachmentFilesJson);
        } catch (e) {
          files = [];
        }
      } else if (selectedLesson.attachmentFileId && selectedLesson.attachmentFileId.startsWith('[')) {
        try {
          files = JSON.parse(selectedLesson.attachmentFileId);
        } catch (e) {
          files = [];
        }
      } else if (selectedLesson.attachmentFile) {
        files = [selectedLesson.attachmentFile];
      }
      setLessonAttachmentFiles(files);
      setLessonProblemIds((selectedLesson.problems || []).map((p: any) => p.id));

      let prereqs: string[] = [];
      if ((selectedLesson as any).prerequisitesJson) {
        try {
          prereqs = JSON.parse((selectedLesson as any).prerequisitesJson);
        } catch (e) {
          prereqs = [];
        }
      } else if ((selectedLesson as any).prerequisites) {
        prereqs = (selectedLesson as any).prerequisites;
      }
      setLessonPrerequisiteIds(prereqs);
      setWorkspaceTab('resources');
    }
  }, [selectedLesson?.id]);

  const toggleTopicExpand = (topicId: string) => {
    setExpandedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };

  const handleSelectCourse = (subj: Subject) => {
    setSelectedSubject(subj);
    setSelectedTopic(null);
    setSelectedLesson(null);
    setSearchParams({ subjectId: subj.id });
    if (subj.topics && subj.topics.length > 0) {
      setExpandedTopicIds(new Set(subj.topics.map((t) => t.id)));
    }
  };

  const handleBackToSubjectCatalog = () => {
    setSelectedSubject(null);
    setSelectedTopic(null);
    setSelectedLesson(null);
    setSearchParams({});
  };

  const handleSelectTopicNode = (topic: SubjectTopic) => {
    setSelectedTopic(topic);
    setSelectedLesson(null);
    if (!expandedTopicIds.has(topic.id)) {
      toggleTopicExpand(topic.id);
    }
  };

  const handleSelectLessonNode = (topic: SubjectTopic, lesson: Lesson) => {
    setSelectedTopic(topic);
    setSelectedLesson(lesson);
  };

  const handleOpenSubjectModal = (subj?: Subject) => {
    if (subj) {
      setEditingSubject(subj);
      setSubjName(subj.name);
      setSubjCode(subj.code);
      setSubjDesc(subj.description || '');
      setSubjIcon(subj.icon || 'BookOpen');
    } else {
      setEditingSubject(null);
      setSubjName('');
      setSubjCode('');
      setSubjDesc('');
      setSubjIcon('BookOpen');
    }
    setShowSubjectModal(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjName.trim() || !subjCode.trim()) return;

    try {
      if (editingSubject) {
        await subjectService.updateSubject(editingSubject.id, {
          name: subjName,
          code: subjCode,
          description: subjDesc,
          icon: subjIcon,
        });
      } else {
        await subjectService.createSubject({
          name: subjName,
          code: subjCode,
          description: subjDesc,
          icon: subjIcon,
        });
      }
      setShowSubjectModal(false);
      fetchSubjects();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu môn học.');
    }
  };

  const handleDeleteSubject = async (id: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa môn học này không?')) return;
    try {
      await subjectService.deleteSubject(id);
      if (selectedSubject?.id === id) {
        setSelectedSubject(null);
        setSelectedTopic(null);
        setSelectedLesson(null);
      }
      fetchSubjects();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa môn học.');
    }
  };

  const handleOpenTopicModal = (topic?: SubjectTopic) => {
    if (topic) {
      setEditingTopic(topic);
      setTopicName(topic.name);
      setTopicDesc(topic.description || '');
    } else {
      setEditingTopic(null);
      setTopicName('');
      setTopicDesc('');
    }
    setShowTopicModal(true);
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicName.trim() || !selectedSubject) return;

    try {
      if (editingTopic) {
        await subjectService.updateTopic(editingTopic.id, {
          name: topicName,
          description: topicDesc,
        });
      } else {
        const newTopic = await subjectService.createTopic(selectedSubject.id, {
          name: topicName,
          description: topicDesc,
        });
        setExpandedTopicIds((prev) => new Set(prev).add(newTopic.id));
      }
      setShowTopicModal(false);
      fetchSubjects();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu chương.');
    }
  };

  const handleDeleteTopic = async (topicId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa chương bài học này không?')) return;
    try {
      await subjectService.deleteTopic(topicId);
      if (selectedTopic?.id === topicId) {
        setSelectedTopic(null);
        setSelectedLesson(null);
      }
      fetchSubjects();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa chương.');
    }
  };

  const handleCreateNewLesson = async (topicId: string, isPractice = false) => {
    const defaultPrefix = isPractice ? '[Luyện tập] ' : '';
    const promptMsg = isPractice ? 'Nhập tiêu đề Bài Luyện Tập mới:' : 'Nhập tiêu đề Bài học mới:';
    const title = prompt(promptMsg, defaultPrefix);
    if (!title || !title.trim()) return;

    try {
      const newLesson = await subjectService.createLesson(topicId, {
        title: title.trim(),
        content: isPractice ? '## Bài Luyện Tập Thực Hành\nHọc viên hoàn thành các bài tập bên dưới trước khi chuyển sang bài tiếp theo.' : '',
        lessonType: isPractice ? 'PRACTICE' : 'THEORY',
      } as any);
      fetchSubjects();
      const topicObj = selectedSubject?.topics.find((t) => t.id === topicId);
      if (topicObj) {
        setSelectedTopic(topicObj);
        setSelectedLesson(newLesson);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tạo bài học.');
    }
  };

  const handleUploadAttachmentFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setFileUploading(true);
    try {
      const uploadedFiles: LessonAttachmentFile[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await api.post('/files/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        if (res.data && res.data.file) {
          uploadedFiles.push(res.data.file);
        }
      }
      setLessonAttachmentFiles((prev) => [...prev, ...uploadedFiles]);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi tải file tài liệu.');
    } finally {
      setFileUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachmentFile = (fileId: string) => {
    setLessonAttachmentFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  const handleToggleLessonProblem = (problemId: string) => {
    setLessonProblemIds((prev) =>
      prev.includes(problemId) ? prev.filter((id) => id !== problemId) : [...prev, problemId]
    );
  };

  const handleSaveActiveLesson = async () => {
    if (!selectedLesson || !lessonTitle.trim()) return;

    setSavingLesson(true);
    try {
      const firstFileId = lessonAttachmentFiles.length > 0 ? lessonAttachmentFiles[0].id : '';
      const filesJson = lessonAttachmentFiles.length > 0 ? JSON.stringify(lessonAttachmentFiles) : '';
      const prereqsJson = lessonPrerequisiteIds.length > 0 ? JSON.stringify(lessonPrerequisiteIds) : '';
      const loJson = lessonDktSkillTag ? JSON.stringify([{ id: lessonDktSkillTag, title: lessonDktSkillTag }]) : '';

      const updated = await subjectService.updateLesson(selectedLesson.id, {
        title: lessonTitle,
        content: lessonContent,
        videoUrl: lessonVideoUrl,
        attachmentFileId: firstFileId,
        attachmentFilesJson: filesJson,
        problemIds: lessonProblemIds,
        prerequisitesJson: prereqsJson,
        learningObjectivesJson: loJson,
      } as any);
      setSelectedLesson(updated);
      fetchSubjects();
      setFilterToastMessage('Đã lưu bài học & điều kiện tiên quyết thành công!');
      setTimeout(() => setFilterToastMessage(null), 3000);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu bài học.');
    } finally {
      setSavingLesson(false);
    }
  };

  const handleExportCurriculumSampleJson = () => {
    const sampleData = {
      subjectCode: selectedSubject?.code || 'CPP',
      subjectName: selectedSubject?.name || 'Lập trình C/C++',
      topics: [
        {
          name: 'Chương 1: Cấu trúc cơ bản & Khai báo biến',
          description: 'Giới thiệu cú pháp, biến và câu lệnh điều kiện',
          examPassScore: 80,
          examDurationMinutes: 30,
          examQuestions: [
            {
              id: 'EQ_01',
              type: 'QUIZ',
              question: 'Cú pháp nhập dữ liệu từ bàn phím trong C++ là câu lệnh nào?',
              options: ['cout << x;', 'cin >> x;', 'printf(x);', 'scanf(x);'],
              correctIndex: 1,
              points: 2,
              explanation: 'Sử dụng cin >> x để đọc dữ liệu từ bàn phím vào biến x trong C++.'
            },
            {
              id: 'EQ_02',
              type: 'QUIZ',
              question: 'Để khai báo biến số nguyên 32-bit trong C++, ta dùng kiểu dữ liệu nào?',
              options: ['float', 'char', 'int', 'bool'],
              correctIndex: 2,
              points: 2,
              explanation: 'Kiểu dữ liệu int dùng để khai báo số nguyên trong C++.'
            }
          ],
          lessons: [
            {
              code: 'LESSON_01',
              title: 'Bài 1: Khai báo biến & Nhập xuất',
              lessonType: 'THEORY',
              content: 'Hướng dẫn sử dụng cin, cout và các kiểu dữ liệu căn bản',
              videoUrl: 'https://www.youtube.com/watch?v=sample1',
              prerequisites: [],
              learningObjectives: [
                { id: 'LO1', title: 'Hiểu cú pháp nhập xuất cin/cout', description: 'Sử dụng thành thạo cin và cout' },
                { id: 'LO2', title: 'Phân biệt kiểu dữ liệu int/float/string', description: 'Khai báo đúng kiểu dữ liệu' }
              ]
            },
            {
              code: 'LESSON_02',
              title: 'Bài 2: Thực hành Khai báo biến & Cú pháp',
              lessonType: 'PRACTICE',
              content: '## Bài Luyện Tập Thực Hành\nHọc viên làm các bài tập thực hành về khai báo biến và phép toán số học.',
              videoUrl: '',
              prerequisites: ['LESSON_01'],
              learningObjectives: [
                { id: 'LO3', title: 'Vận dụng phép toán số học + - * /', description: 'Tính toán giá trị biểu thức' }
              ]
            },
            {
              code: 'LESSON_03',
              title: 'Bài 3: Câu lệnh điều kiện if-else',
              lessonType: 'THEORY',
              content: 'Rẽ nhánh câu lệnh điều kiện trong C++',
              videoUrl: 'https://www.youtube.com/watch?v=sample2',
              prerequisites: ['LESSON_01', 'LESSON_02'],
              learningObjectives: [
                { id: 'LO4', title: 'Sử dụng câu lệnh if-else rẽ nhánh', description: 'Viết câu lệnh rẽ nhánh điều kiện' }
              ]
            }
          ]
        },
        {
          name: 'Chương 2: Vòng lặp & Mảng 1 Chiều',
          description: 'Học về vòng lặp for, while và mảng 1 chiều',
          examPassScore: 75,
          examDurationMinutes: 45,
          examQuestions: [
            {
              id: 'EQ_03',
              type: 'QUIZ',
              question: 'Vòng lặp for (int i = 0; i < 5; i++) sẽ thực hiện bao nhiêu lần?',
              options: ['4 lần', '5 lần', '6 lần', 'Vô tận'],
              correctIndex: 1,
              points: 3,
              explanation: 'Giá trị i chạy từ 0 đến 4 (0, 1, 2, 3, 4) nên lặp đúng 5 lần.'
            }
          ],
          lessons: [
            {
              code: 'LESSON_04',
              title: 'Bài 4: Vòng lặp For & While',
              lessonType: 'THEORY',
              content: 'Lặp lại khối lệnh với số lần xác định',
              videoUrl: '',
              prerequisites: ['LESSON_01', 'LESSON_03'],
              learningObjectives: [
                { id: 'LO5', title: 'Hiểu cơ chế vòng lặp For', description: 'Viết vòng lặp với số lần lặp xác định' }
              ]
            },
            {
              code: 'LESSON_05',
              title: 'Bài 5: Luyện tập Thuật toán Vòng lặp',
              lessonType: 'PRACTICE',
              content: '## Bài Luyện Tập Thực Hành\nHọc viên giải các bài tập tính tổng dãy số và đếm số thỏa điều kiện.',
              videoUrl: '',
              prerequisites: ['LESSON_04'],
              learningObjectives: [
                { id: 'LO6', title: 'Tối ưu hóa vòng lặp lồng nhau', description: 'Tránh lặp vô tận và tối ưu độ phức tạp' }
              ]
            }
          ]
        }
      ]
    };

    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(sampleData, null, 2))}`;
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', jsonString);
    downloadAnchor.setAttribute('download', `File_Mau_Lo_Trinh_${selectedSubject?.code || 'MON_HOC'}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportCurriculumJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSubject) return;

    try {
      const text = await file.text();
      const importedData = JSON.parse(text);

      const topicsToImport = importedData.topics || importedData.chapters || [];
      if (!Array.isArray(topicsToImport) || topicsToImport.length === 0) {
        alert('File JSON không hợp lệ hoặc không có danh sách chương (topics). Vui lòng dùng file mẫu.');
        return;
      }

      let createdTopicsCount = 0;
      let createdLessonsCount = 0;

      for (const t of topicsToImport) {
        if (!t.name) continue;

        const examQuestions = t.examQuestions || t.examQuestionsJson || [];
        const examQuestionsJsonStr = Array.isArray(examQuestions)
          ? JSON.stringify(examQuestions)
          : (typeof examQuestions === 'string' ? examQuestions : '[]');

        const newTopic = await subjectService.createTopic(selectedSubject.id, {
          name: t.name,
          description: t.description || '',
          examPassScore: t.examPassScore !== undefined ? Number(t.examPassScore) : 70,
          examDurationMinutes: t.examDurationMinutes !== undefined ? Number(t.examDurationMinutes) : 30,
          examQuestionsJson: examQuestionsJsonStr,
        });
        createdTopicsCount++;

        const lessons = t.lessons || [];
        for (const l of lessons) {
          if (!l.title) continue;

          const loList = l.learningObjectives || l.learningObjectivesJson || [];
          const loJsonStr = Array.isArray(loList)
            ? JSON.stringify(loList)
            : (typeof loList === 'string' ? loList : '[]');

          const type = l.lessonType || (l.title.toLowerCase().includes('luyện tập') || l.title.toLowerCase().includes('thực hành') ? 'PRACTICE' : 'THEORY');

          await subjectService.createLesson(newTopic.id, {
            title: l.title,
            content: l.content || '',
            videoUrl: l.videoUrl || '',
            lessonType: type,
            learningObjectivesJson: loJsonStr,
            prerequisitesJson: JSON.stringify(l.prerequisites || []),
          } as any);
          createdLessonsCount++;
        }
      }

      fetchSubjects();
      setFilterToastMessage(`🎉 Đã Import thành công ${createdTopicsCount} chương và ${createdLessonsCount} bài học (kèm bài luyện tập & đề thi)!`);
      setTimeout(() => setFilterToastMessage(null), 4000);
    } catch (err: any) {
      console.error('Import curriculum error:', err);
      alert('Lỗi khi đọc file JSON. Vui lòng kiểm tra lại định dạng file mẫu.');
    } finally {
      e.target.value = '';
    }
  };

  const handleEditLessonQuick = async (lesson: Lesson) => {
    const newTitle = prompt('Chỉnh sửa tiêu đề bài học:', lesson.title);
    if (newTitle === null || !newTitle.trim() || newTitle.trim() === lesson.title) return;

    try {
      await subjectService.updateLesson(lesson.id, {
        title: newTitle.trim(),
      });
      fetchSubjects();
      setFilterToastMessage('Đã cập nhật tên bài học thành công!');
      setTimeout(() => setFilterToastMessage(null), 3000);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi cập nhật tên bài học.');
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa bài học này không?')) return;
    try {
      await subjectService.deleteLesson(lessonId);
      if (selectedLesson?.id === lessonId) {
        setSelectedLesson(null);
      }
      fetchSubjects();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa bài học.');
    }
  };

  const handleOpenProblemModal = async (prob?: any, targetLessonId?: string) => {
    if (!selectedSubject) return;

    setProbTargetLessonId(targetLessonId || selectedLesson?.id || null);

    if (prob) {
      let fullProb = prob;
      try {
        const res = await api.get(`/teacher/problems/${prob.id}`);
        if (res.data?.problem) {
          fullProb = res.data.problem;
        } else if (res.data) {
          fullProb = res.data;
        }
      } catch (err) {
        console.warn('Unable to fetch detailed problem info:', err);
      }

      setEditingProblem(fullProb);
      setProbTitle(fullProb.title || '');
      setProbDesc(fullProb.description || '');
      setProbPoints(fullProb.points || 1.0);
      setProbTime(fullProb.timeLimitMs || 1000);
      setProbMem(fullProb.memoryLimitMb || 256);
      const computedType = fullProb.problemType || (isSqlSubject(selectedSubject, fullProb) ? 'SQL' : isWebSubject(selectedSubject, fullProb) ? 'WEB_FRONTEND' : 'ALGORITHM');
      setProbProblemType(computedType);

      setProbSqlInitScript(fullProb.sqlInitScript || '');
      setProbSqlSolutionQuery(fullProb.sqlSolutionQuery || fullProb.expectedOutputJson || '');
      setProbWebTemplateCode(fullProb.webTemplateCode || '');
      setProbSubtopic(fullProb.subtopic || fullProb.category || '');

      if (Array.isArray(fullProb.testCases) && fullProb.testCases.length > 0) {
        setProbTestCases(
          fullProb.testCases.map((tc: any) => ({
            id: tc.id,
            input: tc.input || '',
            output: tc.expectedOutput || tc.output || '',
            points: 1,
          }))
        );
      } else {
        setProbTestCases([]);
      }

      const desc = fullProb.description || '';
      const reqMatch = desc.match(/###[^\n]*?Yêu cầu[^\n]*\n([\s\S]*?)(?=\n\n### |$)/i);
      const expMatch = desc.match(/###[^\n]*?Kết quả[^\n]*\n([\s\S]*?)(?=\n\n### |$)/i);
      const notesMatch = desc.match(/###[^\n]*?(?:Ghi chú|Lưu ý)[^\n]*\n([\s\S]*?)(?=\n\n### |$)/i);
      const inputFormatMatch = desc.match(/###[^\n]*?Dữ liệu đầu vào[^\n]*\n([\s\S]*?)(?=\n\n### |$)/i);
      const outputFormatMatch = desc.match(/###[^\n]*?Dữ liệu đầu ra[^\n]*\n([\s\S]*?)(?=\n\n### |$)/i);
      const sampleMatch = desc.match(/###[^\n]*?Ví dụ Mẫu[\s\S]*?\*\*Input:\*\*\s*\n\`\`\`[^\n]*\n([\s\S]*?)\`\`\`\s*\n\*\*Output:\*\*\s*\n\`\`\`[^\n]*\n([\s\S]*?)\`\`\`/i);

      setProbRequirement(reqMatch ? reqMatch[1].trim() : (desc.split('\n\n### ')[0] || desc));
      setProbExpectedResult(expMatch ? expMatch[1].trim() : '');
      setProbNotes(notesMatch ? notesMatch[1].trim() : '');
      setProbInputFormat(fullProb.inputFormat || (inputFormatMatch ? inputFormatMatch[1].trim() : ''));
      setProbOutputFormat(fullProb.outputFormat || (outputFormatMatch ? outputFormatMatch[1].trim() : ''));
      setProbSampleInput(fullProb.sampleInput || (sampleMatch ? sampleMatch[1].trim() : ''));
      setProbSampleOutput(fullProb.sampleOutput || (sampleMatch ? sampleMatch[2].trim() : ''));
      setProbDescMode('fields');
    } else {
      setEditingProblem(null);
      setProbTitle('');
      setProbDesc('');
      setProbRequirement('');
      setProbExpectedResult('');
      setProbNotes('');
      setProbInputFormat('');
      setProbOutputFormat('');
      setProbSampleInput('');
      setProbSampleOutput('');
      setProbTestCases([]);
      setProbSubtopic('');
      setProbPoints(1.0);
      setProbTime(1000);
      setProbMem(256);

      const defaultType = isSqlSubject(selectedSubject) ? 'SQL' : isWebSubject(selectedSubject) ? 'WEB_FRONTEND' : 'ALGORITHM';
      setProbProblemType(defaultType);

      setProbSqlInitScript('');
      setProbSqlSolutionQuery('');
      setProbWebTemplateCode('');
      setProbDescMode('fields');
    }

    setShowProblemModal(true);
  };

  const handleSaveProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!probTitle.trim() || !selectedSubject) return;

    let finalDesc = probDesc;
    if (probDescMode === 'fields') {
      if (probProblemType === 'ALGORITHM') {
        finalDesc = `### Yêu cầu đề bài\n${probRequirement}\n\n### Dữ liệu đầu vào (Input Format)\n${probInputFormat || 'Chưa cung cấp'}\n\n### Dữ liệu đầu ra (Output Format)\n${probOutputFormat || 'Chưa cung cấp'}\n\n### Ví dụ Mẫu (Sample Test Case)\n**Input:**\n\`\`\`\n${probSampleInput || ''}\n\`\`\`\n**Output:**\n\`\`\`\n${probSampleOutput || ''}\n\`\`\`${probNotes ? `\n\n### Ghi chú\n${probNotes}` : ''}`;
      } else if (probProblemType === 'SQL') {
        finalDesc = `### Yêu cầu đề bài\n${probRequirement}\n\n### Kết quả cần hiển thị\n${probExpectedResult}${probNotes ? `\n\n### Ghi chú\n${probNotes}` : ''}`;
      } else {
        finalDesc = `### Yêu cầu đề bài\n${probRequirement}${probNotes ? `\n\n### Ghi chú\n${probNotes}` : ''}`;
      }
    }

    const payload: any = {
      title: probTitle,
      description: finalDesc,
      points: Number(probPoints),
      timeLimitMs: Number(probTime),
      memoryLimitMb: Number(probMem),
      subjectId: selectedSubject.id,
      problemType: probProblemType,
      inputFormat: probInputFormat,
      outputFormat: probOutputFormat,
      sampleInput: probSampleInput,
      sampleOutput: probSampleOutput,
      testCases: probTestCases,
      subtopic: probSubtopic || 'Input and Output',
      category: probSubtopic || 'C/C++',
    };

    if (probProblemType === 'SQL') {
      payload.sqlInitScript = probSqlInitScript;
      payload.sqlSolutionQuery = probSqlSolutionQuery;
    }

    if (probProblemType === 'WEB_FRONTEND') {
      payload.webTemplateCode = probWebTemplateCode;
    }

    try {
      let createdOrUpdated: any = null;
      if (editingProblem) {
        const res = await api.patch(`/teacher/problems/${editingProblem.id}`, payload);
        createdOrUpdated = res.data?.problem || res.data || editingProblem;
      } else {
        const res = await api.post('/teacher/problems', payload);
        createdOrUpdated = res.data?.problem || res.data;
      }

      if (createdOrUpdated?.id && Array.isArray(probTestCases) && probTestCases.length > 0) {
        for (const tc of probTestCases) {
          if (tc.input || tc.output) {
            await api.post(`/teacher/problems/${createdOrUpdated.id}/test-cases`, {
              input: tc.input || '',
              expectedOutput: tc.output || '',
              isSample: true,
              isHidden: false,
            }).catch(() => {});
          }
        }
      }

      const targetLId = probTargetLessonId || selectedLesson?.id;
      if (!editingProblem && createdOrUpdated?.id && targetLId && selectedLesson && selectedLesson.id === targetLId) {
        const updatedProblemIds = Array.from(new Set([...lessonProblemIds, createdOrUpdated.id]));
        setLessonProblemIds(updatedProblemIds);
        await subjectService.updateLesson(selectedLesson.id, {
          problemIds: updatedProblemIds,
        } as any);
        fetchSubjects();
      }

      setShowProblemModal(false);
      const probs = await subjectService.getSubjectProblems(selectedSubject.id);
      setSubjectProblems(probs || []);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi lưu bài tập.');
    }
  };

  const handleDeleteProblem = async (probId: string) => {
    if (!window.confirm('Bạn có chắc muốn xóa bài tập này khỏi môn học?')) return;
    try {
      await api.delete(`/teacher/problems/${probId}`);
      if (selectedSubject) {
        const probs = await subjectService.getSubjectProblems(selectedSubject.id);
        setSubjectProblems(probs || []);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa bài tập.');
    }
  };

  const handleExportSubjectSampleJson = () => {
    if (!selectedSubject) return;

    const sampleData = [
      {
        problemType: 'ALGORITHM',
        subtopic: 'Input and Output',
        title: 'Tính tổng N số nguyên dương',
        requirement: 'Viết chương trình nhập vào số nguyên dương N và in ra tổng S = 1 + 2 + ... + N.',
        inputFormat: 'Dòng duy nhất chứa một số nguyên dương N (1 <= N <= 10^6).',
        outputFormat: 'In ra một số nguyên duy nhất là tổng S.',
        sampleInput: '5',
        sampleOutput: '15',
        timeLimitMs: 1000,
        memoryLimitMb: 256,
        testCases: [
          { input: '5', output: '15', points: 5 },
          { input: '100', output: '5050', points: 5 }
        ]
      },
      {
        problemType: 'SQL',
        subtopic: 'Database_SQL',
        title: 'Truy vấn danh sách sinh viên đạt học bổng',
        requirement: 'Viết câu lệnh SQL để lấy danh sách tất cả sinh viên có điểm lớn hơn hoặc bằng 8.0.',
        expectedResult: 'Hiển thị đầy đủ tất cả các cột của bảng Students.',
        notes: 'Chú ý tên bảng viết đúng chữ hoa/thường theo đề bài.',
        sqlInitScript: 'CREATE TABLE Students (id INT, name TEXT, score REAL);\nINSERT INTO Students VALUES (1, \'Nguyen Van A\', 8.5), (2, \'Tran Thi B\', 7.0), (3, \'Le Van C\', 9.0);',
        sqlSolutionQuery: 'SELECT * FROM Students WHERE score >= 8.0;'
      },
      {
        problemType: 'WEB_FRONTEND',
        subtopic: 'Web_Frontend',
        title: 'Tạo thẻ Tiêu đề H1 với CSS',
        requirement: 'Tạo thẻ h1 có id="main-title" chứa nội dung "Hello Web" và màu chữ màu đỏ.',
        webTemplateCode: '<!DOCTYPE html>\n<html>\n<head>\n  <style>\n    #main-title { color: red; }\n  </style>\n</head>\n<body>\n  <h1 id="main-title">Hello Web</h1>\n</body>\n</html>'
      }
    ];

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(sampleData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `mau_bai_tap_${selectedSubject.code.toLowerCase()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportSubjectProblemsJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSubject) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const raw = event.target?.result as string;
        const parsed = JSON.parse(raw);
        const problemsArray = Array.isArray(parsed) ? parsed : [parsed];

        if (problemsArray.length === 0) {
          alert('File JSON không chứa bài tập nào.');
          return;
        }

        const isSql = isSqlSubject(selectedSubject);
        const isWeb = isWebSubject(selectedSubject);
        const defaultType = isSql ? 'SQL' : isWeb ? 'WEB_FRONTEND' : 'ALGORITHM';

        let successCount = 0;
        const newProblemIds: string[] = [];

        for (const item of problemsArray) {
          if (!item.title) continue;

          let desc = item.description || '';
          if (!desc) {
            if (item.problemType === 'ALGORITHM' || (!item.problemType && !item.sqlInitScript && !item.webTemplateCode)) {
              desc = `### Yêu cầu đề bài\n${item.requirement || ''}\n\n### Dữ liệu đầu vào (Input Format)\n${item.inputFormat || ''}\n\n### Dữ liệu đầu ra (Output Format)\n${item.outputFormat || ''}\n\n### Ví dụ Mẫu (Sample Test Case)\n**Input:**\n\`\`\`\n${item.sampleInput || ''}\n\`\`\`\n**Output:**\n\`\`\`\n${item.sampleOutput || ''}\n\`\`\``;
            } else {
              desc = `### Yêu cầu đề bài\n${item.requirement || ''}\n\n### Kết quả cần hiển thị\n${item.expectedResult || ''}`;
            }
          }
          if (item.notes && !desc.includes('### Ghi chú')) {
            desc += `\n\n### Ghi chú\n${item.notes}`;
          }

          const inferredType = item.problemType || (item.sqlInitScript ? 'SQL' : item.webTemplateCode ? 'WEB_FRONTEND' : defaultType);
          const skillTag = item.subtopic || item.dktSkillTag || item.category || 'Input and Output';

          const payload: any = {
            title: item.title,
            description: desc,
            points: item.points !== undefined ? Number(item.points) : 1,
            timeLimitMs: item.timeLimitMs !== undefined ? Number(item.timeLimitMs) : 1000,
            memoryLimitMb: item.memoryLimitMb !== undefined ? Number(item.memoryLimitMb) : 256,
            subjectId: selectedSubject.id,
            problemType: inferredType,
            category: skillTag,
            subtopic: skillTag,
            inputFormat: item.inputFormat || '',
            outputFormat: item.outputFormat || '',
            sampleInput: item.sampleInput || '',
            sampleOutput: item.sampleOutput || '',
            testCases: item.testCases || [],
          };

          if (payload.problemType === 'SQL') {
            payload.sqlInitScript = item.sqlInitScript || '';
            payload.sqlSolutionQuery = item.sqlSolutionQuery || item.expectedOutputJson || '';
          } else if (payload.problemType === 'WEB_FRONTEND') {
            payload.webTemplateCode = item.webTemplateCode || '';
          }

          const res = await api.post('/teacher/problems', payload);
          const createdProb = res.data?.problem || res.data;

          if (createdProb?.id) {
            newProblemIds.push(createdProb.id);

            if (Array.isArray(item.testCases) && item.testCases.length > 0) {
              for (const tc of item.testCases) {
                if (tc.input || tc.output || tc.expectedOutput) {
                  await api.post(`/teacher/problems/${createdProb.id}/test-cases`, {
                    input: tc.input || '',
                    expectedOutput: tc.output || tc.expectedOutput || '',
                    isSample: tc.isSample !== undefined ? tc.isSample : true,
                    isHidden: tc.isHidden !== undefined ? tc.isHidden : false,
                  }).catch(() => {});
                }
              }
            }
          }

          successCount++;
        }

        if (selectedLesson && newProblemIds.length > 0) {
          const updatedProblemIds = Array.from(new Set([...lessonProblemIds, ...newProblemIds]));
          setLessonProblemIds(updatedProblemIds);
          await subjectService.updateLesson(selectedLesson.id, {
            problemIds: updatedProblemIds,
          } as any);
          fetchSubjects();
        }

        const probs = await subjectService.getSubjectProblems(selectedSubject.id);
        setSubjectProblems(probs || []);

        alert(`🎉 Đã import thành công ${successCount} bài tập vào môn ${selectedSubject.name}${selectedLesson ? ` và gắn vào bài học "${selectedLesson.title}"` : ''}!`);
      } catch (err: any) {
        console.error('Import subject problems error:', err);
        alert(err.response?.data?.message || 'Lỗi khi đọc file JSON bài tập.');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const getEmbedVideoUrl = (url?: string) => {
    if (!url) return null;
    if (url.includes('youtube.com/watch?v=')) {
      const videoId = url.split('watch?v=')[1]?.split('&')[0];
      return `https://www.youtube.com/embed/${videoId}`;
    }
    if (url.includes('youtu.be/')) {
      const videoId = url.split('youtu.be/')[1]?.split('?')[0];
      return `https://www.youtube.com/embed/${videoId}`;
    }
    return url;
  };

  const filteredSubjects = subjects.filter(
    (s) =>
      s.name.toLowerCase().includes(subjectSearchQuery.toLowerCase()) ||
      s.code.toLowerCase().includes(subjectSearchQuery.toLowerCase())
  );

  const toggleCourseExpand = (courseId: string) => {
    setExpandedCourseIds((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  };

  const targetExplorerSubjects = selectedSubject
    ? subjects.filter((s) => s.id === selectedSubject.id)
    : filteredSubjects;

  const unifiedExplorerItems: SidebarItem[] = targetExplorerSubjects.map((subj) => {
    const isCourseExpanded = expandedCourseIds.has(subj.id);
    const isCourseSelected = selectedSubject?.id === subj.id && !selectedTopic && !selectedLesson;

    const topicNodes: SidebarItem[] = (subj.topics || [])
      .filter((topic) => {
        if (!explorerSearchQuery.trim()) return true;
        const q = explorerSearchQuery.toLowerCase();
        const matchTopic = topic.name.toLowerCase().includes(q);
        const matchLesson = (topic.lessons || []).some((l) => l.title.toLowerCase().includes(q));
        return matchTopic || matchLesson;
      })
      .map((topic) => {
        const isTopicExpanded = expandedTopicIds.has(topic.id);
        const lessons = topic.lessons || [];

        const lessonNodes: SidebarItem[] = lessons
          .filter((l) => {
            if (!explorerSearchQuery.trim()) return true;
            return l.title.toLowerCase().includes(explorerSearchQuery.toLowerCase());
          })
          .map((lesson) => ({
            id: `lesson_${lesson.id}`,
            title: lesson.title,
            icon: (
              <FileText
                className={`w-3.5 h-3.5 shrink-0 ${selectedLesson?.id === lesson.id ? 'text-white' : 'text-stone-400'
                  }`}
              />
            ),
            actions: (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteLesson(lesson.id);
                }}
                className="p-0.5 text-stone-400 hover:text-red-600 rounded"
                title="Xóa bài"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            ),
          }));

        return {
          id: `topic_${topic.id}`,
          title: topic.name,
          isExpanded: isTopicExpanded,
          icon: isTopicExpanded ? (
            <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ),
          actions: (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleCreateNewLesson(topic.id);
                }}
                className="p-0.5 text-stone-400 hover:text-orange-600 rounded"
                title="Thêm bài"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenTopicModal(topic);
                }}
                className="p-0.5 text-stone-400 hover:text-stone-700 rounded"
                title="Sửa chương"
              >
                <Edit className="w-3 h-3" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteTopic(topic.id);
                }}
                className="p-0.5 text-stone-400 hover:text-red-600 rounded"
                title="Xóa chương"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </>
          ),
          children: lessonNodes,
        };
      });

    return {
      id: `course_${subj.id}`,
      title: subj.name,
      badge: subj.code,
      isExpanded: isCourseExpanded,
      icon: <BookOpen className={`w-3.5 h-3.5 shrink-0 ${isCourseSelected ? 'text-orange-600' : 'text-slate-400'}`} />,
      actions: (
        <>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleSelectCourse(subj);
              handleOpenTopicModal();
            }}
            className="p-0.5 text-stone-400 hover:text-orange-600 rounded"
            title="Tạo chương mới"
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleOpenSubjectModal(subj);
            }}
            className="p-0.5 text-stone-400 hover:text-stone-700 rounded"
            title="Sửa môn"
          >
            <Edit className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteSubject(subj.id);
            }}
            className="p-0.5 text-stone-400 hover:text-red-600 rounded"
            title="Xóa môn"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </>
      ),
      children: topicNodes,
    };
  });

  return (
    <div className="teacher-theme h-screen text-stone-800 font-sans flex flex-col overflow-hidden">
      <input
        id="subject-import-file-input"
        type="file"
        accept=".json"
        onChange={handleImportSubjectProblemsJson}
        className="hidden"
      />
      <header className="h-16 border-b border-stone-200/60 bg-white/60 backdrop-blur-md flex items-center justify-between px-6 flex-shrink-0 z-20">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate('/teacher')}>
            <div className="w-8 h-8 rounded-lg bg-orange-500 text-white flex items-center justify-center font-bold shadow-sm shadow-orange-500/10">
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm tracking-wider text-stone-850">
              ARENA<span className="text-orange-600 font-light">TEACHER</span>
            </span>
          </div>
          <span className="text-xs text-stone-500 font-mono mr-4 border-r pr-4 border-stone-250">
            Xin chào, {user?.name || 'Giáo viên'}
          </span>

          <nav className="hidden md:flex items-center gap-6 text-xs font-bold uppercase tracking-wider text-stone-600">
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
                className="pb-1 border-b-2 border-orange-500 text-stone-900 font-extrabold transition-all cursor-pointer"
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
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="px-3 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-lg text-xs font-semibold cursor-pointer transition-all"
          >
            Đăng xuất
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-transparent">
        {!selectedSubject ? (
          <div className="flex-1 h-full min-h-0 overflow-y-auto font-sans">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 py-6 space-y-6 animate-fadeIn">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 bg-white p-5 md:p-6 rounded-2xl border border-stone-200/90 shadow-2xs relative overflow-hidden">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-500 via-amber-500 to-amber-600 text-white flex items-center justify-center font-bold shadow-md shadow-orange-500/20 shrink-0">
                    <BookOpen className="w-5.5 h-5.5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-xl md:text-2xl font-black text-stone-900 tracking-tight">
                        Danh mục Học phần
                      </h1>
                      <span className="px-2.5 py-0.5 rounded-full bg-orange-100/80 text-orange-800 text-[10px] font-bold uppercase tracking-wider">
                        {subjects.length} Môn học
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 font-medium mt-0.5">
                      Quản lý các chương trình học, bài giảng và theo dõi tiến độ sinh viên theo từng môn
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative min-w-[240px]">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Tìm kiếm môn học theo tên, mã..."
                      value={subjectSearchQuery}
                      onChange={(e) => setSubjectSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-8 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium transition-all"
                    />
                    {subjectSearchQuery && (
                      <button
                        onClick={() => setSubjectSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => handleOpenSubjectModal()}
                    className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold text-xs rounded-xl shadow-md shadow-orange-500/20 transition-all cursor-pointer flex items-center gap-2 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tạo học phần mới</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 bg-white border border-stone-200/80 rounded-2xl flex items-center gap-3.5 shadow-2xs hover:shadow-md transition-all">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 border border-orange-100">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">TỔNG MÔN HỌC</span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-xl font-bold text-stone-900 font-mono">{subjects.length}</span>
                      <span className="text-[10px] text-emerald-600 font-bold">Đang quản lý</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-white border border-stone-200/80 rounded-2xl flex items-center gap-3.5 shadow-2xs hover:shadow-md transition-all">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">TỔNG BÀI HỌC</span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-xl font-bold text-stone-900 font-mono">
                        {subjects.reduce((acc, s) => acc + (s.topics || []).reduce((tAcc, t) => tAcc + (t.lessons || []).length, 0), 0)}
                      </span>
                      <span className="text-[10px] text-blue-600 font-bold">Nội dung học tập</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-white border border-stone-200/80 rounded-2xl flex items-center gap-3.5 shadow-2xs hover:shadow-md transition-all">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-100">
                    <Folder className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">TỔNG CHƯƠNG BÀI</span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-xl font-bold text-stone-900 font-mono">
                        {subjects.reduce((acc, s) => acc + (s.topics || []).length, 0)}
                      </span>
                      <span className="text-[10px] text-purple-600 font-bold">Cấu trúc chủ đề</span>
                    </div>
                  </div>
                </div>
              </div>

              {filteredSubjects.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredSubjects.map((subj) => {
                    const lessonCount = (subj.topics || []).reduce((acc, t) => acc + (t.lessons || []).length, 0);
                    const topicCount = (subj.topics || []).length;
                    const isSql = isSqlSubject(subj);
                    const isWeb = isWebSubject(subj);

                    const ThemeIcon = isSql ? Database : isWeb ? Code2 : BookOpen;
                    const categoryTag = isSql ? 'Cơ sở dữ liệu & SQL' : isWeb ? 'Phát triển Web Frontend' : 'Công nghệ thông tin';

                    return (
                      <div
                        key={subj.id}
                        onClick={() => handleSelectCourse(subj)}
                        className="group bg-white border border-stone-200/90 hover:border-orange-400 rounded-2xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer relative overflow-hidden"
                      >
                        <div
                          className={`absolute top-0 left-0 right-0 h-1.5 ${
                            isSql
                              ? 'bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-600'
                              : isWeb
                              ? 'bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-600'
                              : 'bg-gradient-to-r from-orange-500 via-amber-500 to-yellow-500'
                          }`}
                        />

                        <div className="space-y-4 pt-0.5">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 shadow-2xs ${
                                  isSql
                                    ? 'bg-blue-50 text-blue-600 border border-blue-150'
                                    : isWeb
                                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-150'
                                    : 'bg-orange-50 text-orange-600 border border-orange-150'
                                }`}
                              >
                                <ThemeIcon className="w-4 h-4" />
                              </div>
                              <div>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider block w-fit ${
                                    isSql
                                      ? 'bg-blue-100/70 text-blue-800'
                                      : isWeb
                                      ? 'bg-emerald-100/70 text-emerald-800'
                                      : 'bg-orange-100/70 text-orange-800'
                                  }`}
                                >
                                  {subj.code || 'SUBJECT'}
                                </span>
                                <span className="text-[10px] text-stone-400 font-semibold block mt-0.5">{categoryTag}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={() => handleOpenSubjectModal(subj)}
                                className="p-1.5 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition-colors"
                                title="Sửa môn học"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSubject(subj.id)}
                                className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                title="Xóa môn học"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <h3 className="text-base font-bold text-stone-900 group-hover:text-orange-600 transition-colors line-clamp-1">
                              {subj.name}
                            </h3>
                            <p className="text-xs text-stone-500 line-clamp-2 leading-relaxed min-h-[32px]">
                              {subj.description || 'Chương trình đào tạo chi tiết với các bài giảng tương tác và bài tập tự động chấm.'}
                            </p>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-stone-100 text-xs font-medium">
                            <div className="bg-stone-50/90 p-2 rounded-xl border border-stone-200/60 text-center">
                              <span className="text-[10px] text-stone-400 uppercase font-bold tracking-wider block">Chương</span>
                              <span className="text-xs font-bold text-stone-900 font-mono block mt-0.5">{topicCount}</span>
                            </div>

                            <div className="bg-stone-50/90 p-2 rounded-xl border border-stone-200/60 text-center">
                              <span className="text-[10px] text-stone-400 uppercase font-bold tracking-wider block">Bài học</span>
                              <span className="text-xs font-bold text-stone-900 font-mono block mt-0.5">{lessonCount}</span>
                            </div>

                            <div className="bg-stone-50/90 p-2 rounded-xl border border-stone-200/60 text-center">
                              <span className="text-[10px] text-stone-400 uppercase font-bold tracking-wider block">Sinh viên</span>
                              <span className="text-xs font-bold text-stone-900 font-mono block mt-0.5">5</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-5 pt-3 border-t border-stone-100 flex items-center justify-between">
                          <span className="text-xs font-bold text-orange-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-1.5">
                            <span>Quản lý Bài học & Tiến độ</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                          <div className="w-7 h-7 rounded-full bg-orange-50 group-hover:bg-orange-500 text-orange-600 group-hover:text-white flex items-center justify-center transition-all shadow-2xs">
                            <ChevronRight className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white border border-stone-200/80 rounded-2xl p-10 text-center space-y-3 shadow-2xs">
                  <BookOpen className="w-10 h-10 text-stone-300 mx-auto" />
                  <h3 className="text-base font-bold text-stone-800">Không tìm thấy học phần phù hợp</h3>
                  <p className="text-xs text-stone-500 max-w-sm mx-auto">
                    Thử tìm kiếm với từ khóa khác hoặc tạo học phần mới để bắt đầu.
                  </p>
                  <button
                    onClick={() => handleOpenSubjectModal()}
                    className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all inline-flex items-center gap-2 mt-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tạo học phần mới</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 h-full min-h-0 flex overflow-hidden">
            <div className={`${isSidebarCollapsed ? 'w-16' : 'w-[263px]'} shrink-0 h-full max-h-full bg-white border-r border-stone-200 flex flex-col justify-between overflow-hidden transition-all duration-300`}>
              <div className="p-4 border-b border-stone-150 shrink-0 bg-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={handleBackToSubjectCatalog}
                    className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center transition-all cursor-pointer shrink-0 border border-stone-200"
                    title="Quay lại Danh mục Môn học"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {!isSidebarCollapsed && (
                    <div className="truncate min-w-0 flex-1">
                      <h2 className="font-extrabold text-xs text-stone-900 truncate">
                        {selectedSubject.name} <span className="font-mono font-bold text-orange-600 ml-1">({selectedSubject.code})</span>
                      </h2>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 font-sans">
                <button
                  onClick={() => {
                    setSelectedTopic(null);
                    setSelectedLesson(null);
                    setSubjectDashboardTab('analytics');
                  }}
                  title="Dashboard"
                  className={`w-full py-2.5 px-3 rounded-xl flex items-center text-xs font-bold leading-snug transition-all cursor-pointer min-h-[40px] ${
                    isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
                  } ${
                    subjectDashboardTab === 'analytics' && !selectedLesson
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <LayoutDashboard className={`w-4 h-4 shrink-0 ${subjectDashboardTab === 'analytics' && !selectedLesson ? 'text-white' : 'text-orange-500'}`} />
                  {!isSidebarCollapsed && <span className="truncate py-0.5">Dashboard</span>}
                </button>

                <button
                  onClick={() => {
                    setSelectedTopic(null);
                    setSelectedLesson(null);
                    setSubjectDashboardTab('curriculum');
                  }}
                  title="Lộ trình"
                  className={`w-full py-2.5 px-3 rounded-xl flex items-center text-xs font-bold leading-snug transition-all cursor-pointer min-h-[40px] ${
                    isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
                  } ${
                    (subjectDashboardTab === 'curriculum' || selectedLesson)
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Layers className={`w-4 h-4 shrink-0 ${subjectDashboardTab === 'curriculum' || selectedLesson ? 'text-white' : 'text-amber-500'}`} />
                  {!isSidebarCollapsed && <span className="truncate py-0.5">Lộ trình</span>}
                </button>

                <button
                  onClick={() => {
                    setSelectedTopic(null);
                    setSelectedLesson(null);
                    setSubjectDashboardTab('problems');
                  }}
                  title="Bài tập"
                  className={`w-full py-2.5 px-3 rounded-xl flex items-center text-xs font-bold leading-snug transition-all cursor-pointer min-h-[40px] ${
                    isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
                  } ${
                    subjectDashboardTab === 'problems' && !selectedLesson
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <FileText className={`w-4 h-4 shrink-0 ${subjectDashboardTab === 'problems' && !selectedLesson ? 'text-white' : 'text-blue-500'}`} />
                  {!isSidebarCollapsed && <span className="truncate py-0.5">Bài tập</span>}
                </button>

                <button
                  onClick={() => {
                    setSelectedTopic(null);
                    setSelectedLesson(null);
                    setSubjectDashboardTab('remedial_problems');
                  }}
                  title="Bài tập bổ sung (AI)"
                  className={`w-full py-2.5 px-3 rounded-xl flex items-center text-xs font-bold leading-snug transition-all cursor-pointer min-h-[40px] ${
                    isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
                  } ${
                    subjectDashboardTab === 'remedial_problems' && !selectedLesson
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Zap className={`w-4 h-4 shrink-0 ${subjectDashboardTab === 'remedial_problems' && !selectedLesson ? 'text-white' : 'text-purple-600'}`} />
                  {!isSidebarCollapsed && (
                    <div className="flex items-center justify-between w-full min-w-0">
                      <span className="truncate py-0.5">Bài tập bổ sung (AI)</span>
                      <span className="px-1.5 py-0.2 bg-purple-100 text-purple-800 rounded text-[9px] font-mono font-extrabold ml-1 border border-purple-200">
                        AI
                      </span>
                    </div>
                  )}
                </button>

                <button
                  onClick={() => {
                    setSelectedTopic(null);
                    setSelectedLesson(null);
                    setSubjectDashboardTab('activities');
                  }}
                  title="Hoạt động lớp học"
                  className={`w-full py-2.5 px-3 rounded-xl flex items-center text-xs font-bold leading-snug transition-all cursor-pointer min-h-[40px] ${
                    isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
                  } ${
                    subjectDashboardTab === 'activities' && !selectedLesson
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Sparkles className={`w-4 h-4 shrink-0 ${subjectDashboardTab === 'activities' && !selectedLesson ? 'text-white' : 'text-purple-500'}`} />
                  {!isSidebarCollapsed && <span className="truncate py-0.5">Hoạt động lớp học</span>}
                </button>

                <button
                  onClick={() => {
                    setSelectedTopic(null);
                    setSelectedLesson(null);
                    setSubjectDashboardTab('leaderboard');
                  }}
                  title="Bảng xếp hạng"
                  className={`w-full py-2.5 px-3 rounded-xl flex items-center text-xs font-bold leading-snug transition-all cursor-pointer min-h-[40px] ${
                    isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
                  } ${
                    subjectDashboardTab === 'leaderboard' && !selectedLesson
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Star className={`w-4 h-4 shrink-0 ${subjectDashboardTab === 'leaderboard' && !selectedLesson ? 'text-white' : 'text-amber-500'}`} />
                  {!isSidebarCollapsed && <span className="truncate py-0.5">Bảng xếp hạng</span>}
                </button>

                <button
                  onClick={() => {
                    setSelectedTopic(null);
                    setSelectedLesson(null);
                    setSubjectDashboardTab('students');
                  }}
                  title="Thành viên"
                  className={`w-full py-2.5 px-3 rounded-xl flex items-center text-xs font-bold leading-snug transition-all cursor-pointer min-h-[40px] ${
                    isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
                  } ${
                    subjectDashboardTab === 'students' && !selectedLesson
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Users className={`w-4 h-4 shrink-0 ${subjectDashboardTab === 'students' && !selectedLesson ? 'text-white' : 'text-emerald-500'}`} />
                  {!isSidebarCollapsed && <span className="truncate py-0.5">Thành viên</span>}
                </button>

                <button
                  onClick={() => {
                    setSelectedTopic(null);
                    setSelectedLesson(null);
                    setSubjectDashboardTab('tool_management');
                  }}
                  title="Quản lý công cụ"
                  className={`w-full py-2.5 px-3 rounded-xl flex items-center text-xs font-bold leading-snug transition-all cursor-pointer min-h-[40px] ${
                    isSidebarCollapsed ? 'justify-center' : 'gap-2.5'
                  } ${
                    subjectDashboardTab === 'tool_management' && !selectedLesson
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Sliders className={`w-4 h-4 shrink-0 ${subjectDashboardTab === 'tool_management' && !selectedLesson ? 'text-white' : 'text-indigo-600'}`} />
                  {!isSidebarCollapsed && (
                    <div className="flex items-center justify-between w-full min-w-0">
                      <span className="truncate py-0.5">Quản lý công cụ</span>
                      <span className="px-1.5 py-0.2 bg-indigo-50 text-indigo-700 rounded text-[9px] font-mono font-extrabold ml-1 border border-indigo-200">
                        FLAG
                      </span>
                    </div>
                  )}
                </button>
              </div>

              <div className="p-3 border-t border-stone-150 bg-white shrink-0">
                <button
                  onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                  className={`w-full py-2 px-3 bg-stone-50 hover:bg-stone-100 text-stone-600 hover:text-stone-900 font-bold text-xs rounded-xl border border-stone-200 transition-all cursor-pointer flex items-center ${
                    isSidebarCollapsed ? 'justify-center' : 'justify-between'
                  }`}
                  title={isSidebarCollapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
                >
                  <div className="flex items-center gap-2">
                    {isSidebarCollapsed ? (
                      <PanelLeft className="w-4 h-4 text-orange-500 shrink-0" />
                    ) : (
                      <>
                        <PanelLeftClose className="w-4 h-4 text-stone-500 shrink-0" />
                        <span>Thu gọn sidebar</span>
                      </>
                    )}
                  </div>
                  {!isSidebarCollapsed && (
                    <ChevronLeft className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  )}
                </button>
              </div>
            </div>

            <section className="flex-1 h-full max-h-full min-h-0 bg-stone-50/40 overflow-y-auto flex flex-col">
              <div className="flex-1 flex flex-col">
              {selectedLesson && selectedTopic ? (
                <div className="flex-1 flex flex-col animate-fadeIn">
                  <div className="px-8 py-4 border-b border-stone-150 flex items-center justify-between shrink-0 bg-white">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-500 truncate">
                      <span className="hover:text-stone-900 cursor-pointer flex items-center gap-1 shrink-0" onClick={() => handleSelectCourse(selectedSubject)}>
                        <BookOpen className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                        <span>{selectedSubject.code}</span>
                      </span>
                      <span className="text-stone-300">/</span>
                      <span className="hover:text-stone-900 cursor-pointer flex items-center gap-1 shrink-0 max-w-[200px]" onClick={() => handleSelectTopicNode(selectedTopic)}>
                        <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="truncate">{selectedTopic.name}</span>
                      </span>
                      <span className="text-stone-300">/</span>
                      <span className="text-stone-900 font-extrabold truncate flex items-center gap-1 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span className="truncate">{selectedLesson.title}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        onClick={() => setShowPersonalizationModal(true)}
                        className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 font-extrabold text-xs rounded-xl border border-amber-300 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                        title="Quản lý Chuẩn đầu ra (LOs) & Bài test Thử thách"
                      >
                        <Zap className="w-3.5 h-3.5 text-amber-600" />
                        <span>Cá nhân hóa & Thử thách</span>
                      </button>

                      <button
                        onClick={() => setShowProgressModal(true)}
                        className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-extrabold text-xs rounded-xl border border-blue-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                        title="Xem thống kê tiến độ học tập của học viên"
                      >
                        <Users className="w-3.5 h-3.5 text-blue-600" />
                        <span>Tiến độ Học viên</span>
                      </button>

                      <button
                        onClick={handleSaveActiveLesson}
                        disabled={savingLesson}
                        className="px-4 py-1.5 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingLesson ? 'Lưu...' : 'Lưu Thay Đổi'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 w-full px-8 py-6 space-y-6 flex flex-col">
                    <div className="space-y-4 pt-1">
                      <div className="flex items-center justify-between gap-4 flex-wrap w-full">
                        <h1 className="text-2xl sm:text-3xl font-black text-stone-900 leading-tight">
                          {lessonTitle || selectedLesson.title}
                        </h1>

                        <select
                          value={lessonDktSkillTag}
                          onChange={(e) => setLessonDktSkillTag(e.target.value)}
                          className="ml-auto px-3 py-1.5 text-xs font-extrabold bg-indigo-50/80 hover:bg-indigo-100/80 text-indigo-950 border border-indigo-200 rounded-xl outline-none cursor-pointer shadow-2xs transition-all shrink-0"
                        >
                          <option value="">-- Chọn kỹ năng DKT cho bài học --</option>
                          {DKT_SKILL_TAGS.map((t) => (
                            <option key={t.id} value={t.id}>{t.label}</option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-6 border-b border-stone-200/60 pb-0 text-xs font-extrabold">
                        <button
                          onClick={() => setWorkspaceTab('resources')}
                          className={`pb-2.5 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${workspaceTab === 'resources'
                              ? 'border-orange-500 text-orange-600'
                              : 'border-transparent text-stone-400 hover:text-stone-700'
                            }`}
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>Tài Liệu & Video</span>
                          {(lessonAttachmentFiles.length > 0 || lessonVideoUrl) && (
                            <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                          )}
                        </button>

                        <button
                          onClick={() => setWorkspaceTab('exercises')}
                          className={`pb-2.5 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${workspaceTab === 'exercises'
                              ? 'border-orange-500 text-orange-600'
                              : 'border-transparent text-stone-400 hover:text-stone-700'
                            }`}
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          <span>Bài Tập Thực Hành ({dedicatedLessonProblems.length})</span>
                        </button>

                        <button
                          onClick={() => setWorkspaceTab('prerequisites')}
                          className={`pb-2.5 border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${workspaceTab === 'prerequisites'
                              ? 'border-orange-500 text-orange-600'
                              : 'border-transparent text-stone-400 hover:text-stone-700'
                            }`}
                        >
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                          <span>Điều Kiện Tiên Quyết ({lessonPrerequisiteIds.length})</span>
                          {lessonPrerequisiteIds.length > 0 && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          )}
                        </button>
                      </div>
                    </div>

                    {workspaceTab === 'resources' && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fadeIn items-start">
                        <div className="space-y-3 p-5 bg-stone-50/60 border border-stone-200/80 rounded-2xl">
                          <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                            <span className="flex items-center gap-1.5">
                              <Paperclip className="w-4 h-4 text-blue-600" />
                              <span>Tài Liệu Đính Kèm ({lessonAttachmentFiles.length} file)</span>
                            </span>
                            <span className="text-[10px] text-stone-400 font-normal">Hỗ trợ .pdf, .docx, .pptx, .zip, .xlsx</span>
                          </div>

                          {lessonAttachmentFiles.length > 0 && (
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                              {lessonAttachmentFiles.map((file) => (
                                <div key={file.id} className="flex items-center justify-between p-3 bg-white border border-blue-200/80 rounded-xl shadow-2xs">
                                  <div className="flex items-center gap-3 overflow-hidden">
                                    <FileText className="w-4.5 h-4.5 text-blue-600 shrink-0" />
                                    <div className="truncate">
                                      <h4 className="text-xs font-bold text-stone-900 truncate" title={file.filename}>
                                        {file.filename}
                                      </h4>
                                      <p className="text-[10px] text-stone-400 font-mono">
                                        {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.mimeType || 'Document'}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <a
                                      href={file.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-[11px] rounded-lg border border-amber-200 cursor-pointer transition-colors flex items-center gap-1 text-decoration-none"
                                      title="Xem trước file trong tab mới"
                                    >
                                      <Eye className="w-3 h-3 text-amber-600" />
                                      <span>Xem trước</span>
                                    </a>
                                    <a
                                      href={file.url}
                                      download={file.filename}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] rounded-lg border border-blue-200 cursor-pointer transition-colors flex items-center gap-1 text-decoration-none"
                                      title="Tải file về máy"
                                    >
                                      <Download className="w-3 h-3 text-blue-600" />
                                      <span>Tải về</span>
                                    </a>
                                    <button
                                      onClick={() => handleRemoveAttachmentFile(file.id)}
                                      className="p-1 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                      title="Xóa file"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <div>
                            <button
                              disabled={fileUploading}
                              onClick={() => document.getElementById('workspace-lesson-file-input')?.click()}
                              className="w-full py-4 px-4 border-2 border-dashed border-stone-200 hover:border-orange-400 bg-white rounded-2xl text-xs font-bold text-stone-600 hover:text-orange-600 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
                            >
                              <Upload className="w-4 h-4 text-orange-500" />
                              <span>{fileUploading ? 'Đang tải file lên...' : '+ Tải lên File Tài liệu (chọn nhiều file)'}</span>
                            </button>
                            <input
                              id="workspace-lesson-file-input"
                              type="file"
                              multiple
                              accept=".pdf,.docx,.doc,.pptx,.ppt,.zip,.xlsx,.xls,.rar,.7z"
                              onChange={handleUploadAttachmentFiles}
                              className="hidden"
                            />
                          </div>
                        </div>

                        <div className="space-y-3 p-5 bg-stone-50/60 border border-stone-200/80 rounded-2xl">
                          <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                            <span className="flex items-center gap-1.5">
                              <Video className="w-4 h-4 text-rose-600" />
                              <span>Đường Dẫn Video Giảng Dạy (Tùy chọn)</span>
                            </span>
                          </div>

                          <input
                            type="url"
                            placeholder="https://www.youtube.com/watch?v=... hoặc URL MP4"
                            value={lessonVideoUrl}
                            onChange={(e) => setLessonVideoUrl(e.target.value)}
                            className="w-full px-4 py-2.5 border border-stone-200 rounded-xl text-xs outline-none focus:border-orange-500 font-mono bg-white shadow-2xs"
                          />

                          {lessonVideoUrl && getEmbedVideoUrl(lessonVideoUrl) && (
                            <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black shadow-md border border-stone-200">
                              {getEmbedVideoUrl(lessonVideoUrl)?.includes('youtube.com') ? (
                                <iframe
                                  src={getEmbedVideoUrl(lessonVideoUrl)!}
                                  title={lessonTitle}
                                  className="w-full h-full border-none"
                                  allowFullScreen
                                />
                              ) : (
                                <video src={lessonVideoUrl} controls className="w-full h-full object-contain" />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {workspaceTab === 'exercises' && (
                      <div className="space-y-4 animate-fadeIn">
                        <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                          <span className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                            <Code2 className="w-4 h-4 text-emerald-600" />
                            <span>Danh Sách Bài Tập Riêng Của Bài Học Này ({dedicatedLessonProblems.length})</span>
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => document.getElementById('subject-import-file-input')?.click()}
                              className="px-3 py-1.5 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                              title="Import file JSON bài tập trực tiếp vào bài học này"
                            >
                              <Upload className="w-3.5 h-3.5 text-blue-600" />
                              <span>Import File</span>
                            </button>
                            <button
                              onClick={handleExportSubjectSampleJson}
                              className="px-3 py-1.5 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                              title="Tải file mẫu JSON để chuẩn bị danh sách bài tập"
                            >
                              <Download className="w-3.5 h-3.5 text-amber-600" />
                              <span>Tải File Mẫu</span>
                            </button>
                            <button
                              onClick={() => handleOpenProblemModal(undefined, selectedLesson.id)}
                              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold rounded-xl text-xs transition-all cursor-pointer shadow-sm flex items-center gap-1.5"
                            >
                              <span>+ Tạo bài tập mới</span>
                            </button>
                          </div>
                        </div>

                        <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
                          {(() => {
                            if (dedicatedLessonProblems.length === 0) {
                              return (
                                <div className="p-10 text-center space-y-3 bg-stone-50/80 rounded-2xl border border-dashed border-stone-250">
                                  <div className="w-10 h-10 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto">
                                    <Code2 className="w-5 h-5" />
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-bold text-stone-800">Bài học này chưa có bài tập riêng nào.</p>
                                    <p className="text-[11px] text-stone-500">Bấm nút "+ Tạo bài tập mới" ở góc trên để khởi tạo bài tập dành riêng cho bài học này.</p>
                                  </div>
                                </div>
                              );
                            }

                            return dedicatedLessonProblems.map((prob, idx) => (
                              <div
                                key={prob.id}
                                className="p-3.5 rounded-2xl border border-stone-200/90 bg-white hover:border-stone-300 transition-all flex items-center justify-between gap-3 text-xs shadow-2xs"
                              >
                                <div className="flex items-center gap-3 truncate min-w-0">
                                  <span className="w-6 h-6 rounded-lg bg-orange-50 text-orange-600 font-mono font-bold text-[11px] flex items-center justify-center shrink-0 border border-orange-200">
                                    {idx + 1}
                                  </span>
                                  <div className="truncate min-w-0">
                                    <h4 className="font-bold text-stone-900 truncate text-xs">{prob.title}</h4>
                                    <p className="text-[10px] text-stone-400 font-mono">ID: {prob.id}</p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-extrabold rounded-full text-[10px] border border-indigo-200 flex items-center gap-1" title="Nhãn kỹ năng DKT dành cho AI Agent">
                                    <Tag className="w-3 h-3 text-indigo-600" />
                                    <span>Skill: {prob.subtopic || prob.category || 'Input and Output'}</span>
                                  </span>

                                  <span
                                    className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                                      prob.problemType === 'SQL'
                                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                                        : prob.problemType === 'WEB_FRONTEND'
                                        ? 'bg-purple-50 text-purple-800 border-purple-200'
                                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    }`}
                                  >
                                    {prob.problemType || 'ALGORITHM'}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={() => handleOpenProblemModal(prob, selectedLesson.id)}
                                    className="px-2.5 py-1 text-stone-600 hover:text-orange-600 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer flex items-center gap-1 border border-stone-200 bg-white font-bold"
                                    title="Chỉnh sửa bài tập"
                                  >
                                    <Edit className="w-3.5 h-3.5 text-orange-500" />
                                    <span>Sửa</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (confirm(`Gỡ bài tập "${prob.title}" khỏi bài học này?`)) {
                                        setLessonProblemIds((prev) => prev.filter((id) => id !== prob.id));
                                      }
                                    }}
                                    className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                    title="Gỡ bài tập này khỏi bài học"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ));
                          })()}
                        </div>
                      </div>
                    )}

                    {workspaceTab === 'prerequisites' && (
                      <div className="space-y-4 animate-fadeIn">
                        <div className="p-5 bg-stone-50/60 border border-stone-200/80 rounded-2xl space-y-4">
                          <div className="flex items-center justify-between border-b border-stone-200/60 pb-3">
                            <div>
                              <h3 className="text-xs font-extrabold text-stone-900 flex items-center gap-2">
                                <ShieldAlert className="w-4 h-4 text-amber-600" />
                                <span>Ràng Buộc Điều Kiện Tiên Quyết (Cần Hoàn Thành Trước Khi Học Bài Này)</span>
                              </h3>
                              <p className="text-[11px] text-stone-500 font-normal mt-0.5">
                                Chọn các bài học trước đó trong môn học mà học viên bắt buộc phải học xong trước khi mở khóa bài <strong>"{lessonTitle}"</strong>.
                              </p>
                            </div>
                            <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200">
                              Đã chọn: {lessonPrerequisiteIds.length} bài học ràng buộc
                            </span>
                          </div>

                          {(() => {
                            const allOtherLessons = (selectedSubject?.topics || []).flatMap((t) =>
                              (t.lessons || []).map((l) => ({ ...l, topicName: t.name }))
                            ).filter((l) => l.id !== selectedLesson.id);

                            if (allOtherLessons.length === 0) {
                              return (
                                <div className="p-6 text-center text-xs text-stone-400 italic bg-white rounded-xl border border-dashed border-stone-200">
                                  Chưa có bài học khác trong môn học này để chọn làm điều kiện tiên quyết.
                                </div>
                              );
                            }

                            return (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-80 overflow-y-auto pr-1">
                                {allOtherLessons.map((otherLesson) => {
                                  const isChecked = lessonPrerequisiteIds.includes(otherLesson.id);
                                  return (
                                    <div
                                      key={otherLesson.id}
                                      onClick={() => {
                                        setLessonPrerequisiteIds((prev) =>
                                          isChecked ? prev.filter((id) => id !== otherLesson.id) : [...prev, otherLesson.id]
                                        );
                                      }}
                                      className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-3 text-xs ${
                                        isChecked
                                          ? 'bg-amber-50/90 border-amber-300 text-amber-950 font-bold shadow-2xs'
                                          : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                                      }`}
                                    >
                                      <div className="flex items-center gap-3 truncate min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() => {}}
                                          className="w-4 h-4 accent-amber-600 rounded cursor-pointer shrink-0"
                                        />
                                        <div className="truncate min-w-0">
                                          <span className="truncate block text-stone-900 font-bold">{otherLesson.title}</span>
                                          <span className="text-[10px] text-stone-400 font-normal truncate block">Thuộc: {otherLesson.topicName}</span>
                                        </div>
                                      </div>

                                      {isChecked && (
                                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-lg border border-amber-200 shrink-0">
                                          🔒 Bắt buộc
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                  </div>
                </div>
              ) : selectedTopic ? (
                <div className="flex-1 w-full px-8 py-6 space-y-6 animate-fadeIn">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-500">
                      <span
                        className="hover:text-stone-900 cursor-pointer flex items-center gap-1 hover:underline"
                        onClick={() => {
                          setSelectedTopic(null);
                          setSelectedLesson(null);
                          setSubjectDashboardTab('curriculum');
                        }}
                      >
                        <BookOpen className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                        <span>{selectedSubject.code}</span>
                      </span>
                      <span className="text-stone-300">/</span>
                      <span className="text-stone-900 font-extrabold flex items-center gap-1 truncate max-w-md">
                        <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="truncate">{selectedTopic.name}</span>
                      </span>
                    </div>

                    <button
                      onClick={() => {
                        setSelectedTopic(null);
                        setSelectedLesson(null);
                        setSubjectDashboardTab('curriculum');
                      }}
                      className="px-3.5 py-1.5 bg-white hover:bg-stone-100 text-stone-700 font-extrabold text-xs rounded-xl border border-stone-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                      title="Quay lại danh sách tất cả các chương"
                    >
                      <ChevronLeft className="w-3.5 h-3.5 text-stone-600" />
                      <span>Xem Tất Cả Chương</span>
                    </button>
                  </div>

                  <div className="space-y-4 border-b border-stone-150 pb-6">
                    <div className="flex items-center justify-between">
                      <h1 className="text-2xl font-black text-stone-900">{selectedTopic.name}</h1>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setShowProgressModal(true)}
                          className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                          title="Xem thống kê tiến độ học tập của học viên"
                        >
                          <Users className="w-4 h-4 text-blue-600" />
                          <span>Tiến độ học viên</span>
                        </button>

                        <button
                          onClick={() => handleCreateNewLesson(selectedTopic.id, false)}
                          className="px-3.5 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                          title="Thêm bài học lý thuyết / video mới"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Thêm bài học mới</span>
                        </button>

                        <button
                          onClick={() => handleCreateNewLesson(selectedTopic.id, true)}
                          className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-xl border border-emerald-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                          title="Thêm buổi / bài tập thực hành đi kèm bài học"
                        >
                          <Code2 className="w-4 h-4 text-emerald-600" />
                          <span>Thêm bài luyện tập</span>
                        </button>

                        <button
                          onClick={() => setShowExamBuilderModal(true)}
                          className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                          title="Cấu hình bài kiểm tra chương"
                        >
                          <CheckSquare className="w-4 h-4 text-blue-600" />
                          <span>Đề thi chương</span>
                        </button>

                        <button
                          onClick={() => handleOpenTopicModal(selectedTopic)}
                          className="p-2 text-stone-500 hover:text-stone-800 bg-stone-100 rounded-xl cursor-pointer"
                          title="Sửa chương"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {selectedTopic.description && (
                      <p className="text-xs text-stone-500 leading-relaxed font-normal">{selectedTopic.description}</p>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-stone-800">Danh Sách Bài Học Thuộc Chương Này:</h3>
                    {selectedTopic.lessons && selectedTopic.lessons.length > 0 ? (
                      <div className="space-y-2">
                        {selectedTopic.lessons.map((lesson, idx) => (
                          <div
                            key={lesson.id}
                            onClick={() => handleSelectLessonNode(selectedTopic, lesson)}
                            className="p-3.5 bg-stone-50 hover:bg-orange-50/50 border border-stone-200/80 rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-3 group"
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-6 h-6 rounded-md bg-stone-200 text-stone-700 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span className="font-bold text-xs text-stone-900 group-hover:text-orange-600 transition-colors">
                                {lesson.title}
                              </span>
                            </div>

                            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                              {lesson.attachmentFile && (
                                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-bold border border-blue-200 flex items-center gap-1">
                                  <FileText className="w-3 h-3 text-blue-600" />
                                  <span>File</span>
                                </span>
                              )}
                              {lesson.videoUrl && (
                                <span className="px-2 py-0.5 bg-rose-50 text-rose-700 rounded text-[10px] font-bold border border-rose-200 flex items-center gap-1">
                                  <Video className="w-3 h-3 text-rose-600" />
                                  <span>Video</span>
                                </span>
                              )}
                              {((lesson as any).lessonType === 'PRACTICE' || lesson.title.toLowerCase().includes('luyện tập') || lesson.title.toLowerCase().includes('thực hành')) && (
                                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded text-[10px] font-bold border border-emerald-200 flex items-center gap-1" title="Bài luyện tập thực hành đi kèm">
                                  <Code2 className="w-3 h-3 text-emerald-600" />
                                  <span>Luyện tập</span>
                                </span>
                              )}
                              {((lesson as any).prerequisitesJson || (lesson as any).prerequisites) && (
                                <span className="px-2 py-0.5 bg-amber-50 text-amber-800 rounded text-[10px] font-bold border border-amber-200 flex items-center gap-1" title="Có bài học ràng buộc điều kiện tiên quyết">
                                  <ShieldAlert className="w-3 h-3 text-amber-600" />
                                  <span>Ràng buộc</span>
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditLessonQuick(lesson);
                                }}
                                className="px-2.5 py-1 bg-stone-100 hover:bg-orange-100 text-stone-700 hover:text-orange-700 rounded-lg text-xs font-bold border border-stone-200 transition-colors flex items-center gap-1 cursor-pointer"
                                title="Chỉnh sửa tên bài học ở bên ngoài"
                              >
                                <Edit className="w-3.5 h-3.5 text-orange-500" />
                                <span>Sửa</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteLesson(lesson.id);
                                }}
                                className="px-2.5 py-1 bg-stone-100 hover:bg-red-100 text-stone-700 hover:text-red-700 rounded-lg text-xs font-bold border border-stone-200 transition-colors flex items-center gap-1 cursor-pointer"
                                title="Xóa bài học này"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-red-500" />
                                <span>Xóa</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowProgressModal(true);
                                }}
                                className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold border border-blue-200 transition-colors flex items-center gap-1 cursor-pointer"
                                title="Phân tích tiến độ & hiệu quả bài học này"
                              >
                                <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                                <span>Phân tích</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-8 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-200 space-y-2">
                        <p className="text-xs text-stone-500 font-bold">Chương này chưa có bài học nào.</p>
                        <button
                          onClick={() => handleCreateNewLesson(selectedTopic.id)}
                          className="text-xs text-orange-600 font-bold hover:underline cursor-pointer"
                        >
                          + Click để tạo bài học đầu tiên
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4 pt-6 border-t border-stone-200/80">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                          <CheckSquare className="w-5 h-5 text-emerald-600" />
                          <span>Đề Kiểm Tra Chương ({selectedTopic.name})</span>
                        </h3>
                        <p className="text-xs text-stone-500 font-normal mt-0.5">
                          Tổ hợp câu hỏi trắc nghiệm lý thuyết và bài tập thực hành. Học viên cần vượt qua để mở khóa chương tiếp theo.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setShowExamBuilderModal(true)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>{topicExamQuestions.length > 0 ? 'Chỉnh Sửa Đề Thi' : '+ Tạo Đề Thi Mới'}</span>
                        </button>

                        {topicExamQuestions.length > 0 && (
                          <button
                            onClick={handleDeleteChapterExam}
                            className="p-2 bg-stone-100 hover:bg-red-50 text-stone-500 hover:text-red-600 rounded-xl transition-all cursor-pointer"
                            title="Xóa đề kiểm tra chương này"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {topicExamQuestions.length > 0 ? (
                      <div className="bg-gradient-to-br from-emerald-50/60 via-stone-50 to-stone-50 border border-emerald-200/80 rounded-2xl p-5 space-y-4 shadow-2xs">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div className="p-3 bg-white border border-stone-200 rounded-xl space-y-1">
                            <span className="text-xs font-bold text-stone-500 uppercase tracking-wider block">Tổng số câu hỏi</span>
                            <span className="text-sm font-bold text-stone-900 font-mono block">{topicExamQuestions.length} câu</span>
                          </div>

                          <div className="p-3 bg-white border border-stone-200 rounded-xl space-y-1">
                            <span className="text-xs font-bold text-stone-500 uppercase tracking-wider block">Tổng số điểm</span>
                            <span className="text-sm font-bold text-emerald-700 font-mono block">
                              {topicExamQuestions.reduce((sum, q) => sum + (q.points || 1), 0)} điểm
                            </span>
                          </div>

                          <div className="p-3 bg-white border border-stone-200 rounded-xl space-y-1">
                            <span className="text-xs font-bold text-stone-500 uppercase tracking-wider block">Yêu cầu điểm đạt</span>
                            <span className="text-sm font-bold text-orange-600 font-mono block">{selectedTopic.examPassScore || 70}%</span>
                          </div>

                          <div className="p-3 bg-white border border-stone-200 rounded-xl space-y-1">
                            <span className="text-xs font-bold text-stone-500 uppercase tracking-wider block">Phân loại câu hỏi</span>
                            <span className="text-sm font-bold text-stone-800 block truncate">
                              ✍️ {topicExamQuestions.filter(q => q.type === 'QUIZ').length} Quiz • 💻 {topicExamQuestions.filter(q => q.type !== 'QUIZ').length} Thực hành
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2 border-t border-stone-200/60 pt-3">
                          <span className="text-[11px] font-extrabold text-stone-500 uppercase tracking-wider block">
                            Bảng tổng hợp nhanh các câu hỏi trong đề:
                          </span>
                          <div className="space-y-1.5 max-h-48 overflow-y-auto">
                            {topicExamQuestions.map((q, idx) => (
                              <div key={q.id || idx} className="p-2.5 bg-white border border-stone-200/80 rounded-xl text-xs flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 truncate">
                                  <span className="w-5 h-5 rounded bg-stone-100 text-stone-700 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  {q.type === 'QUIZ' ? (
                                    <span className="px-1.5 py-0.5 bg-orange-50 text-orange-700 border border-orange-200 rounded text-[9px] font-black shrink-0">
                                      ✍️ TRẮC NGHIỆM
                                    </span>
                                  ) : q.type === 'CUSTOM_PRACTICE' ? (
                                    <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[9px] font-black shrink-0">
                                      ⚡ THỰC HÀNH RIÊNG
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[9px] font-black shrink-0">
                                      💻 THỰC HÀNH NGÂN HÀNG
                                    </span>
                                  )}
                                  <span className="font-bold text-stone-800 truncate">
                                    {q.type === 'QUIZ' ? q.question : (q.title || q.problemTitle || q.problemId)}
                                  </span>
                                </div>
                                <span className="font-mono font-bold text-stone-500 text-[11px] shrink-0">★ {q.points || 1}Đ</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-8 text-center bg-stone-50/80 border border-dashed border-stone-200 rounded-2xl space-y-3">
                        <CheckSquare className="w-8 h-8 text-stone-300 mx-auto" />
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-stone-700">Chương này hiện chưa tạo Đề kiểm tra.</p>
                          <p className="text-[11px] text-stone-400">
                            Tạo đề kiểm tra gồm câu hỏi trắc nghiệm lý thuyết và bài tập thực hành để học viên vượt qua trước khi sang chương tiếp theo.
                          </p>
                        </div>
                        <button
                          onClick={() => setShowExamBuilderModal(true)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>+ Tạo Đề Kiểm Tra Ngay</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 w-full px-8 py-6 space-y-6 animate-fadeIn">
                  {subjectDashboardTab === 'analytics' && (
                    <div className="space-y-6 animate-fadeIn">
                      <div className="flex items-center justify-between gap-4 border-b border-stone-200 pb-3">
                        <div className="flex items-center gap-2 text-xs text-stone-500 font-medium">
                          <Users className="w-3.5 h-3.5 text-stone-400" />
                          <span>Số sinh viên tham gia: <strong className="text-stone-900 font-mono">{dashboardAnalyticsData?.subject?.studentsCount ?? (teacherSubjectProgress?.students?.length || 0)}</strong></span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            onClick={() => handleOpenSubjectModal(selectedSubject)}
                            className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1"
                            title="Sửa tên / mã học phần"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Sửa môn học</span>
                          </button>

                          <div className="relative">
                            <button
                              onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
                              className="px-3.5 py-1.5 bg-white hover:bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-bold text-stone-700 flex items-center gap-2 transition-all cursor-pointer shadow-2xs"
                              title="Bấm để chọn khoảng thời gian bộ lọc"
                            >
                              <Calendar className="w-4 h-4 text-blue-600" />
                              <span>{filterDisplayText}</span>
                              <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
                            </button>

                            {isFilterDropdownOpen && (
                              <div className="absolute right-0 mt-2 w-64 bg-white border border-stone-200 rounded-2xl shadow-2xl z-50 p-2.5 space-y-1">
                                <div className="px-2 py-1 text-[10px] font-black uppercase text-stone-400 tracking-wider">Chọn khoảng thời gian bộ lọc</div>

                                <button
                                  onClick={() => handleApplyFilter('all')}
                                  className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === 'all' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                                >
                                  <span>🌐 Tất cả (Từ trước tới nay)</span>
                                  {selectedFilterPreset === 'all' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                                </button>

                                <button
                                  onClick={() => handleApplyFilter('month')}
                                  className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === 'month' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                                >
                                  <span>Tháng 5/2025 (01/05 - 31/05)</span>
                                  {selectedFilterPreset === 'month' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                                </button>

                                <button
                                  onClick={() => handleApplyFilter('7d')}
                                  className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === '7d' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                                >
                                  <span>7 ngày qua</span>
                                  {selectedFilterPreset === '7d' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                                </button>

                                <button
                                  onClick={() => handleApplyFilter('14d')}
                                  className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === '14d' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                                >
                                  <span>14 ngày qua</span>
                                  {selectedFilterPreset === '14d' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                                </button>

                                <button
                                  onClick={() => handleApplyFilter('30d')}
                                  className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === '30d' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                                >
                                  <span>30 ngày qua</span>
                                  {selectedFilterPreset === '30d' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                                </button>

                                <div className="border-t border-stone-100 pt-1">
                                  <button
                                    onClick={() => {
                                      setIsFilterDropdownOpen(false);
                                      setIsCustomDateModalOpen(true);
                                    }}
                                    className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === 'custom' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                                  >
                                    <span className="flex items-center gap-1.5">
                                      <Sliders className="w-3.5 h-3.5 text-stone-500" />
                                      <span>Tùy chọn khoảng ngày...</span>
                                    </span>
                                    {selectedFilterPreset === 'custom' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          <button
                            onClick={handleExportProgressCsv}
                            className="px-4 py-1.5 bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                          >
                            <Download className="w-4 h-4 text-blue-600" />
                            <span>Xuất báo cáo</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
                        <div className="p-3.5 bg-white border border-stone-200 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-wider block truncate">TỶ LỆ HOÀN THÀNH</span>
                            <div className="text-xl sm:text-2xl font-black text-stone-900 font-mono">
                              {dashboardAnalyticsData?.kpis?.completionRatePct ?? 0}%
                            </div>
                            <span className="text-[10px] text-stone-500 font-medium block truncate">
                              {dashboardAnalyticsData?.kpis?.completedStudentsCount ?? 0} / {dashboardAnalyticsData?.kpis?.totalStudentsCount ?? 0} sinh viên
                            </span>
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 pt-0.5 whitespace-nowrap">
                              <TrendingUp className="w-3 h-3 shrink-0" /> ↑ {dashboardAnalyticsData?.kpis?.completionTrendPct ?? 12.6}% so với tháng trước
                            </span>
                          </div>
                          <div className="relative w-10 h-10 shrink-0 flex items-center justify-center ml-2">
                            <svg className="w-10 h-10 transform -rotate-90" viewBox="0 0 36 36">
                              <circle cx="18" cy="18" r="14" stroke="#f1f5f9" strokeWidth="4" fill="none" />
                              <circle
                                cx="18"
                                cy="18"
                                r="14"
                                stroke="#2563eb"
                                strokeWidth="4"
                                fill="none"
                                strokeDasharray={`${((dashboardAnalyticsData?.kpis?.completionRatePct ?? 0) / 100) * 88} 88`}
                                strokeLinecap="round"
                              />
                            </svg>
                          </div>
                        </div>

                        <div className="p-3.5 bg-white border border-stone-200 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <span className="text-[10px] font-extrabold text-purple-600 uppercase tracking-wider block truncate">THỬ THÁCH (PRE-CHECK)</span>
                            <div className="text-xl sm:text-2xl font-black text-stone-900 font-mono">
                              {dashboardAnalyticsData?.kpis?.precheckRatePct ?? 0}%
                            </div>
                            <span className="text-[10px] text-stone-500 font-medium block truncate">
                              {dashboardAnalyticsData?.kpis?.precheckStudentsCount ?? 0} / {dashboardAnalyticsData?.kpis?.totalStudentsCount ?? 0} sinh viên
                            </span>
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 pt-0.5 whitespace-nowrap">
                              <TrendingUp className="w-3 h-3 shrink-0" /> ↑ {dashboardAnalyticsData?.kpis?.precheckTrendPct ?? 8.3}% so với tháng trước
                            </span>
                          </div>
                          <div className="relative w-10 h-10 shrink-0 flex items-center justify-center ml-2">
                            <svg className="w-10 h-10 transform -rotate-90" viewBox="0 0 36 36">
                              <circle cx="18" cy="18" r="14" stroke="#f1f5f9" strokeWidth="4" fill="none" />
                              <circle
                                cx="18"
                                cy="18"
                                r="14"
                                stroke="#8b5cf6"
                                strokeWidth="4"
                                fill="none"
                                strokeDasharray={`${((dashboardAnalyticsData?.kpis?.precheckRatePct ?? 0) / 100) * 88} 88`}
                                strokeLinecap="round"
                              />
                            </svg>
                          </div>
                        </div>

                        <div className="p-3.5 bg-white border border-stone-200 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-wider block truncate">TỶ LỆ VƯỢT QUA</span>
                            <div className="text-xl sm:text-2xl font-black text-stone-900 font-mono">
                              {dashboardAnalyticsData?.kpis?.precheckPassRatePct ?? 0}%
                            </div>
                            <span className="text-[10px] text-stone-500 font-medium block truncate">
                              {dashboardAnalyticsData?.kpis?.precheckPassedCount ?? 0} / {dashboardAnalyticsData?.kpis?.precheckStudentsCount ?? 0} sinh viên
                            </span>
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 pt-0.5 whitespace-nowrap">
                              <TrendingUp className="w-3 h-3 shrink-0" /> ↑ {dashboardAnalyticsData?.kpis?.precheckPassTrendPct ?? 15.2}% so với tháng trước
                            </span>
                          </div>
                          <div className="relative w-10 h-10 shrink-0 flex items-center justify-center ml-2">
                            <svg className="w-10 h-10 transform -rotate-90" viewBox="0 0 36 36">
                              <circle cx="18" cy="18" r="14" stroke="#f1f5f9" strokeWidth="4" fill="none" />
                              <circle
                                cx="18"
                                cy="18"
                                r="14"
                                stroke="#10b981"
                                strokeWidth="4"
                                fill="none"
                                strokeDasharray={`${((dashboardAnalyticsData?.kpis?.precheckPassRatePct ?? 0) / 100) * 88} 88`}
                                strokeLinecap="round"
                              />
                            </svg>
                          </div>
                        </div>

                        <div className="p-3.5 bg-white border border-stone-200 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <span className="text-[10px] font-extrabold text-orange-600 uppercase tracking-wider block truncate">AI INSERT</span>
                            <div className="text-xl sm:text-2xl font-black text-stone-900 font-mono">
                              {dashboardAnalyticsData?.kpis?.aiInsertStudentsCount ?? 0} <span className="text-xs font-normal text-stone-500">SV</span>
                            </div>
                            <span className="text-[10px] text-stone-400 font-medium block truncate">(cần ôn tập thêm)</span>
                          </div>
                          <div className="relative w-10 h-10 shrink-0 flex items-center justify-center ml-2">
                            <svg className="w-10 h-10 transform -rotate-90" viewBox="0 0 36 36">
                              <circle cx="18" cy="18" r="14" stroke="#f1f5f9" strokeWidth="4" fill="none" />
                              <circle cx="18" cy="18" r="14" stroke="#f97316" strokeWidth="4" fill="none" strokeDasharray="50 88" strokeLinecap="round" />
                            </svg>
                            <Sparkles className="w-3.5 h-3.5 text-purple-500 absolute" />
                          </div>
                        </div>

                        <div className="p-3.5 bg-white border border-stone-200 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-wider block truncate">ĐIỂM TRUNG BÌNH</span>
                            <div className="text-xl sm:text-2xl font-black text-stone-900 font-mono">
                              {dashboardAnalyticsData?.kpis?.averageScore ?? 0} <span className="text-xs font-normal text-stone-400">/ 10</span>
                            </div>
                            <span className="text-[10px] text-stone-400 font-medium block truncate">(Tổng hợp mọi hoạt động)</span>
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 pt-0.5 whitespace-nowrap">
                              <TrendingUp className="w-3 h-3 shrink-0" /> ↑ {dashboardAnalyticsData?.kpis?.scoreTrend ?? 0.6} điểm
                            </span>
                          </div>
                          <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center shrink-0 border border-amber-200 shadow-2xs ml-2">
                            <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                        <div className="xl:col-span-5 bg-white border border-stone-200 rounded-xl p-4 space-y-3 flex flex-col justify-between shadow-2xs">
                          <div>
                            <h3 className="text-xs font-extrabold text-stone-900">Tiến độ theo từng học phần</h3>
                            <div className="overflow-x-auto mt-2">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="border-b border-stone-150 text-[10px] font-extrabold text-stone-400 uppercase tracking-wider">
                                    <th className="pb-2">CHƯƠNG / BÀI HỌC</th>
                                    <th className="pb-2">HOÀN THÀNH</th>
                                    <th className="pb-2">PRE-CHECK</th>
                                    <th className="pb-2 text-center">AI INSERT</th>
                                    <th className="pb-2 text-right">ĐIỂM TB</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-stone-100 font-medium">
                                  {(dashboardAnalyticsData?.topicsProgress || []).length > 0 ? (
                                    (dashboardAnalyticsData?.topicsProgress || []).map((t: any, idx: number) => (
                                      <tr key={t.topicId} className="hover:bg-stone-50 transition-colors">
                                        <td className="py-2 font-bold text-stone-800 truncate max-w-[160px] pr-2" title={t.topicName}>
                                          {t.topicName?.startsWith('Chương') ? t.topicName : `Chương ${idx + 1}: ${t.topicName}`}
                                        </td>
                                        <td className="py-2 pr-2">
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-mono text-[11px] font-bold text-stone-700 w-7">{t.completionPct}%</span>
                                            <div className="w-10 h-1.5 rounded-full bg-stone-100 overflow-hidden">
                                              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${t.completionPct}%` }} />
                                            </div>
                                          </div>
                                        </td>
                                        <td className="py-2 pr-2">
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-mono text-[11px] font-bold text-stone-700 w-7">{t.precheckPct}%</span>
                                            <div className="w-10 h-1.5 rounded-full bg-stone-100 overflow-hidden">
                                              <div className="h-full bg-purple-500 rounded-full" style={{ width: `${t.precheckPct}%` }} />
                                            </div>
                                          </div>
                                        </td>
                                        <td className="py-2 text-center font-mono font-bold text-orange-600">{t.aiInsertCount}</td>
                                        <td className="py-2 text-right font-mono font-bold text-stone-900">{t.averageScore}</td>
                                      </tr>
                                    ))
                                  ) : (
                                    <tr>
                                      <td colSpan={5} className="py-6 text-center text-xs text-stone-400 italic">Chưa có thông tin chương bài học.</td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          <button
                            onClick={() => setSubjectDashboardTab('curriculum')}
                            className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1 pt-1 cursor-pointer"
                          >
                            <span>Xem chi tiết từng bài học</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="xl:col-span-4 bg-white border border-stone-200 rounded-xl p-4 flex flex-col justify-start shadow-2xs">
                          <h3 className="text-xs font-extrabold text-stone-900 mb-2">Phân bố kết quả Pre-check</h3>

                          {(() => {
                            const dist = dashboardAnalyticsData?.precheckDistribution;
                            const totalP = dist?.totalParticipated ?? 54;
                            const pPct = dist?.passed?.pct ?? 61.1;
                            const aPct = dist?.average?.pct ?? 27.8;
                            const lPct = dist?.low?.pct ?? 11.1;

                            const circ = 238.76;
                            const pDash = (pPct / 100) * circ;
                            const aDash = (aPct / 100) * circ;
                            const lDash = (lPct / 100) * circ;

                            return (
                              <div className="flex-1 flex items-center justify-start gap-4 xl:gap-6 my-auto py-1">
                                <div className="relative w-32 h-32 xl:w-36 xl:h-36 shrink-0 flex items-center justify-center transition-all">
                                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                                    <circle cx="50" cy="50" r="38" stroke="#f1f5f9" strokeWidth="14" fill="none" />
                                    <circle cx="50" cy="50" r="38" stroke="#10b981" strokeWidth="14" fill="none" strokeDasharray={`${pDash} ${circ}`} strokeDashoffset={0} strokeLinecap="butt" />
                                    <circle cx="50" cy="50" r="38" stroke="#f97316" strokeWidth="14" fill="none" strokeDasharray={`${aDash} ${circ}`} strokeDashoffset={-pDash} strokeLinecap="butt" />
                                    <circle cx="50" cy="50" r="38" stroke="#ef4444" strokeWidth="14" fill="none" strokeDasharray={`${lDash} ${circ}`} strokeDashoffset={-(pDash + aDash)} strokeLinecap="butt" />
                                  </svg>

                                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                                    <span className="text-xl xl:text-2xl font-black text-stone-900 font-mono leading-none">{totalP}</span>
                                    <span className="text-[10px] text-stone-400 font-bold mt-1">Lượt làm</span>
                                  </div>
                                </div>

                                <div className="space-y-2.5 text-xs flex-1 min-w-0">
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 shadow-2xs" />
                                      <span className="font-extrabold text-stone-800 text-xs">Vượt qua (&gt;=90%)</span>
                                    </div>
                                    <span className="text-stone-500 font-mono text-[11px] pl-4 block whitespace-nowrap">
                                      {dist?.passed?.count ?? 33} ({pPct}%)
                                    </span>
                                  </div>

                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0 shadow-2xs" />
                                      <span className="font-extrabold text-stone-800 text-xs">Không đạt (50-89%)</span>
                                    </div>
                                    <span className="text-stone-500 font-mono text-[11px] pl-4 block whitespace-nowrap">
                                      {dist?.average?.count ?? 15} ({aPct}%)
                                    </span>
                                  </div>

                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0 shadow-2xs" />
                                      <span className="font-extrabold text-stone-800 text-xs">Thấp (&lt;50%)</span>
                                    </div>
                                    <span className="text-stone-500 font-mono text-[11px] pl-4 block whitespace-nowrap">
                                      {dist?.low?.count ?? 6} ({lPct}%)
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        <div className="xl:col-span-3 bg-white border border-stone-200 rounded-xl p-4 space-y-3 flex flex-col justify-between shadow-2xs">
                          <div>
                            <h3 className="text-xs font-extrabold text-stone-900">Hoạt động AI Insert</h3>

                            <div className="space-y-2.5 mt-3">
                              <div className="p-3 bg-rose-50/60 border border-rose-100 rounded-xl flex items-center justify-between">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <div className="w-8 h-8 rounded-lg bg-rose-500 text-white flex items-center justify-center font-bold shrink-0">
                                    <FileText className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <span className="text-xs font-bold text-stone-800 block truncate">Quiz lý thuyết</span>
                                    <span className="text-[10px] text-stone-500 font-medium block truncate">
                                      Cho {dashboardAnalyticsData?.aiInsertActivities?.studentCount ?? 0} sinh viên
                                    </span>
                                  </div>
                                </div>
                                <span className="text-sm font-black text-stone-900 font-mono shrink-0 ml-1 text-right">
                                  {dashboardAnalyticsData?.aiInsertActivities?.totalQuizQuestions ?? (dashboardAnalyticsData?.aiInsertActivities?.quizCount ? dashboardAnalyticsData.aiInsertActivities.quizCount * 7 : 0)} câu
                                  <span className="text-[10px] font-normal text-stone-500 block">({dashboardAnalyticsData?.aiInsertActivities?.quizCount ?? 0} đề bài)</span>
                                </span>
                              </div>

                              <div className="p-3 bg-amber-50/60 border border-amber-100 rounded-xl flex items-center justify-between">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold shrink-0">
                                    <Edit className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <span className="text-xs font-bold text-stone-800 block truncate">Bài thực hành</span>
                                    <span className="text-[10px] text-stone-500 font-medium block truncate">
                                      Cho {dashboardAnalyticsData?.aiInsertActivities?.studentCount ?? 0} sinh viên
                                    </span>
                                  </div>
                                </div>
                                <span className="text-sm font-black text-stone-900 font-mono shrink-0 ml-1">
                                  {dashboardAnalyticsData?.aiInsertActivities?.practiceCount ?? 0} bài
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => setIsAiInsertModalOpen(true)}
                            className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1 pt-1 cursor-pointer"
                          >
                            <span>Xem danh sách AI Insert</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                        <div className="xl:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-4 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-extrabold text-stone-900">Xu hướng học tập theo thời gian</h3>
                          </div>

                          <div className="flex items-center justify-start gap-3.5 text-[10px] font-semibold text-stone-500 flex-wrap">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-1 rounded-full bg-blue-600 inline-flex items-center justify-center shrink-0">
                                <span className="w-0.5 h-0.5 rounded-full bg-white" />
                              </span>
                              <span>Hoàn thành bài học (%)</span>
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-1 rounded-full bg-purple-600 inline-flex items-center justify-center shrink-0">
                                <span className="w-0.5 h-0.5 rounded-full bg-white" />
                              </span>
                              <span>Tham gia Pre-check (%)</span>
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span className="w-2.5 h-1 rounded-full bg-emerald-500 inline-flex items-center justify-center shrink-0">
                                <span className="w-0.5 h-0.5 rounded-full bg-white" />
                              </span>
                              <span>Điểm trung bình</span>
                            </span>
                          </div>

                          <div className="w-full overflow-x-auto py-2">
                            {(() => {
                              const trends = dashboardAnalyticsData?.timeSeriesTrend || [];
                              if (trends.length === 0) {
                                return (
                                  <div className="p-8 text-center text-xs font-bold text-stone-400">
                                    Không có dữ liệu xu hướng trong khoảng thời gian này
                                  </div>
                                );
                              }

                              const svgW = 470;
                              const svgH = 260;
                              const padLeft = 54;
                              const padRight = 40;
                              const padTop = 20;
                              const padBottom = 36;

                              const chartW = svgW - padLeft - padRight;
                              const chartH = svgH - padTop - padBottom;
                              const step = trends.length > 1 ? chartW / (trends.length - 1) : 0;

                              const bluePoints = trends.map((t: any, i: number) => ({
                                x: padLeft + i * step,
                                y: (padTop + chartH) - (t.lessonCompletionPct / 100) * chartH,
                              }));

                              const purplePoints = trends.map((t: any, i: number) => ({
                                x: padLeft + i * step,
                                y: (padTop + chartH) - (t.precheckPct / 100) * chartH,
                              }));

                              const greenPoints = trends.map((t: any, i: number) => ({
                                x: padLeft + i * step,
                                y: (padTop + chartH) - ((t.averageScore * 10) / 100) * chartH,
                              }));

                              const bPath = bluePoints.map((p: any, i: number) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                              const pPath = purplePoints.map((p: any, i: number) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                              const gPath = greenPoints.map((p: any, i: number) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

                              const gridLevels = [
                                { pct: '100%', score: '10', y: padTop },
                                { pct: '75%', score: '7.5', y: padTop + chartH * 0.25 },
                                { pct: '50%', score: '5', y: padTop + chartH * 0.5 },
                                { pct: '25%', score: '2.5', y: padTop + chartH * 0.75 },
                                { pct: '0%', score: '0', y: padTop + chartH },
                              ];

                              return (
                                <svg className="w-full h-64" viewBox={`0 0 ${svgW} ${svgH}`}>
                                  <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + chartH} stroke="#cbd5e1" strokeWidth="1.25" />
                                  <line x1={svgW - padRight} y1={padTop} x2={svgW - padRight} y2={padTop + chartH} stroke="#cbd5e1" strokeWidth="1.25" />

                                  {trends.map((_: any, i: number) => (
                                    <line
                                      key={`vgrid-${i}`}
                                      x1={padLeft + i * step}
                                      y1={padTop}
                                      x2={padLeft + i * step}
                                      y2={padTop + chartH}
                                      stroke="#f1f5f9"
                                      strokeWidth="1"
                                      strokeDasharray="3 3"
                                    />
                                  ))}

                                  {gridLevels.map((lvl, idx) => (
                                    <g key={idx}>
                                      <line
                                        x1={padLeft}
                                        y1={lvl.y}
                                        x2={svgW - padRight}
                                        y2={lvl.y}
                                        stroke={idx === 4 ? '#94a3b8' : '#e2e8f0'}
                                        strokeWidth={idx === 4 ? '1.75' : '1.25'}
                                      />
                                      <text x={padLeft - 8} y={lvl.y + 4} textAnchor="end" fontSize="12.5" fill="#475569" fontWeight="600" fontFamily="sans-serif">
                                        {lvl.pct}
                                      </text>
                                      <text x={svgW - padRight + 8} y={lvl.y + 4} textAnchor="start" fontSize="12.5" fill="#475569" fontWeight="600" fontFamily="sans-serif">
                                        {lvl.score}
                                      </text>
                                    </g>
                                  ))}

                                  <path d={bPath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                                  <path d={gPath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                                  <path d={pPath} fill="none" stroke="#8b5cf6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                                  {bluePoints.map((p: any, i: number) => (
                                    <circle key={`b-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#ffffff" stroke="#2563eb" strokeWidth="2.5" />
                                  ))}

                                  {purplePoints.map((p: any, i: number) => (
                                    <circle key={`p-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#ffffff" stroke="#8b5cf6" strokeWidth="2.5" />
                                  ))}

                                  {greenPoints.map((p: any, i: number) => (
                                    <circle key={`g-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#ffffff" stroke="#10b981" strokeWidth="2.5" />
                                  ))}

                                  {trends.map((t: any, i: number) => (
                                    <text key={`x-${i}`} x={padLeft + i * step} y={svgH - 6} textAnchor="middle" fontSize="12.5" fill="#475569" fontWeight="600" fontFamily="sans-serif">
                                      {t.dateLabel}
                                    </text>
                                  ))}
                                </svg>
                              );
                            })()}
                          </div>
                        </div>

                        <div className="xl:col-span-4 bg-white border border-stone-200 rounded-xl p-4 space-y-3 flex flex-col justify-between shadow-2xs">
                          <div>
                            <h3 className="text-xs font-extrabold text-stone-900">Top sinh viên tích cực</h3>

                            <div className="space-y-2 mt-2">
                              {(dashboardAnalyticsData?.topStudents || []).length > 0 ? (
                                (dashboardAnalyticsData?.topStudents || []).map((std: any) => (
                                  <div key={std.rank} className="flex items-center justify-between text-xs p-1.5 hover:bg-stone-50 rounded-xl transition-colors">
                                    <div className="flex items-center gap-2.5">
                                      <span className="w-4 font-mono font-bold text-stone-400 text-center">{std.rank}</span>
                                      <div className="w-6 h-6 rounded-full bg-orange-100 text-orange-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                                        {std.avatarLetter || std.name.charAt(0)}
                                      </div>
                                      <span className="font-bold text-stone-800 line-clamp-1">{std.name}</span>
                                    </div>

                                    <div className="flex items-center gap-3 shrink-0">
                                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">{std.statusBadge}</span>
                                      <span className="font-mono font-black text-stone-900">{std.score}</span>
                                    </div>
                                  </div>
                                ))
                              ) : (
                                <div className="p-6 text-center text-xs text-stone-400 italic">Chưa có dữ liệu xếp hạng sinh viên.</div>
                              )}
                            </div>
                          </div>

                          <button className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1 pt-1 cursor-pointer">
                            <span>Xem bảng xếp hạng</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="xl:col-span-3 bg-white border border-stone-200 rounded-xl p-4 space-y-3 flex flex-col justify-between shadow-2xs">
                          <div>
                            <h3 className="text-xs font-extrabold text-stone-900">Các vấn đề cần lưu ý</h3>

                            <div className="space-y-2 mt-2">
                              {(dashboardAnalyticsData?.attentionIssues || []).map((issue: any, idx: number) => {
                                const isDanger = issue.type === 'DANGER';
                                const isWarning = issue.type === 'WARNING';
                                const bgStyle = isDanger
                                  ? 'bg-rose-50 border-rose-150 text-rose-800'
                                  : isWarning
                                    ? 'bg-amber-50 border-amber-150 text-amber-900'
                                    : 'bg-blue-50 border-blue-150 text-blue-900';

                                return (
                                  <div key={idx} className={`p-2.5 border rounded-xl space-y-0.5 ${bgStyle}`}>
                                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                                      {isDanger ? (
                                        <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                      ) : isWarning ? (
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                      ) : (
                                        <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                      )}
                                      <span>{issue.title}</span>
                                    </div>
                                    <p className="text-[10px] opacity-90 pl-5">{issue.subtitle}</p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <button
                            onClick={() => setIsAttentionReportOpen(true)}
                            className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1 pt-1 cursor-pointer"
                          >
                            <span>Xem chi tiết báo cáo</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="overflow-hidden border border-stone-200 rounded-2xl bg-white shadow-2xs">
                        {loadingSubjectProgress ? (
                          <div className="p-12 text-center text-xs text-stone-400">Đang tải dữ liệu tiến độ sinh viên...</div>
                        ) : (() => {
                          const allStudents = teacherSubjectProgress?.students || [];
                          const totalL = (selectedSubject.topics || []).reduce((acc, t) => acc + (t.lessons?.length || 0), 0);

                          let processedRows = allStudents.map((std: any) => {
                            const stdProgs = (teacherSubjectProgress?.progresses || []).filter((p: any) => p.studentId === std.id);
                            const completedCount = stdProgs.filter((p: any) => p.isCompleted).length;

                            let totalVideoSec = 0;
                            for (const p of stdProgs) {
                              totalVideoSec += Math.max(p.watchedSeconds || 0, p.maxPositionSeconds || 0);
                            }
                            const videoMinutes = Math.round(totalVideoSec / 60);
                            const pct = totalL > 0 ? Math.round((completedCount / totalL) * 100) : 0;
                            const statusPriority = pct >= 80 ? 3 : pct >= 50 ? 2 : 1;

                            return {
                              std,
                              sbd: std.sbd || '',
                              name: std.name || '',
                              videoMinutes,
                              completedCount,
                              totalL,
                              pct,
                              statusPriority,
                            };
                          });

                          if (studentSearchQuery.trim()) {
                            const q = studentSearchQuery.toLowerCase();
                            processedRows = processedRows.filter(
                              (r) => r.name.toLowerCase().includes(q) || r.sbd.toLowerCase().includes(q)
                            );
                          }

                          if (studentSortConfig.key) {
                            const k = studentSortConfig.key;
                            const dir = studentSortConfig.direction === 'asc' ? 1 : -1;
                            processedRows.sort((a, b) => {
                              let valA = a[k];
                              let valB = b[k];

                              if (typeof valA === 'string') {
                                return valA.localeCompare(valB as string, 'vi', { sensitivity: 'base' }) * dir;
                              }
                              return ((valA as number) - (valB as number)) * dir;
                            });
                          }

                          const totalItems = processedRows.length;
                          const totalPages = Math.max(1, Math.ceil(totalItems / STUDENT_PAGE_SIZE));
                          const safePage = Math.min(Math.max(1, studentCurrentPage), totalPages);
                          const startIndex = (safePage - 1) * STUDENT_PAGE_SIZE;
                          const endIndex = Math.min(startIndex + STUDENT_PAGE_SIZE, totalItems);
                          const pagedRows = processedRows.slice(startIndex, endIndex);

                          if (totalItems === 0) {
                            return (
                              <div className="p-8 text-center text-xs text-stone-400 italic">
                                Chưa có học viên nào tương tác trong học phần này.
                              </div>
                            );
                          }

                          return (
                            <div className="flex flex-col">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-extrabold uppercase text-[10px] tracking-wider select-none">
                                    <th className="p-3 w-10 text-stone-400">#</th>

                                    <th onClick={() => handleStudentSort('sbd')} className="p-3 cursor-pointer hover:bg-stone-100 transition-colors group">
                                      <div className="flex items-center gap-1">
                                        <span>SBD / Mã SV</span>
                                        {studentSortConfig.key === 'sbd' ? (
                                          studentSortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-600 shrink-0" /> : <ArrowDown className="w-3 h-3 text-blue-600 shrink-0" />
                                        ) : (
                                          <ArrowUpDown className="w-3 h-3 text-stone-400 opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                                        )}
                                      </div>
                                    </th>

                                    <th onClick={() => handleStudentSort('name')} className="p-3 cursor-pointer hover:bg-stone-100 transition-colors group">
                                      <div className="flex items-center gap-1">
                                        <span>Họ và Tên</span>
                                        {studentSortConfig.key === 'name' ? (
                                          studentSortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-600 shrink-0" /> : <ArrowDown className="w-3 h-3 text-blue-600 shrink-0" />
                                        ) : (
                                          <ArrowUpDown className="w-3 h-3 text-stone-400 opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                                        )}
                                      </div>
                                    </th>

                                    <th onClick={() => handleStudentSort('videoMinutes')} className="p-3 cursor-pointer hover:bg-stone-100 transition-colors group">
                                      <div className="flex items-center gap-1">
                                        <span>Thời gian học Video</span>
                                        {studentSortConfig.key === 'videoMinutes' ? (
                                          studentSortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-600 shrink-0" /> : <ArrowDown className="w-3 h-3 text-blue-600 shrink-0" />
                                        ) : (
                                          <ArrowUpDown className="w-3 h-3 text-stone-400 opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                                        )}
                                      </div>
                                    </th>

                                    <th onClick={() => handleStudentSort('completedCount')} className="p-3 cursor-pointer hover:bg-stone-100 transition-colors group">
                                      <div className="flex items-center gap-1">
                                        <span>Bài học đã xong</span>
                                        {studentSortConfig.key === 'completedCount' ? (
                                          studentSortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-600 shrink-0" /> : <ArrowDown className="w-3 h-3 text-blue-600 shrink-0" />
                                        ) : (
                                          <ArrowUpDown className="w-3 h-3 text-stone-400 opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                                        )}
                                      </div>
                                    </th>

                                    <th onClick={() => handleStudentSort('pct')} className="p-3 cursor-pointer hover:bg-stone-100 transition-colors group">
                                      <div className="flex items-center gap-1">
                                        <span>Tỉ lệ hoàn thành</span>
                                        {studentSortConfig.key === 'pct' ? (
                                          studentSortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-600 shrink-0" /> : <ArrowDown className="w-3 h-3 text-blue-600 shrink-0" />
                                        ) : (
                                          <ArrowUpDown className="w-3 h-3 text-stone-400 opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                                        )}
                                      </div>
                                    </th>

                                    <th onClick={() => handleStudentSort('statusPriority')} className="p-3 text-right cursor-pointer hover:bg-stone-100 transition-colors group">
                                      <div className="flex items-center justify-end gap-1">
                                        <span>Trạng thái</span>
                                        {studentSortConfig.key === 'statusPriority' ? (
                                          studentSortConfig.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-600 shrink-0" /> : <ArrowDown className="w-3 h-3 text-blue-600 shrink-0" />
                                        ) : (
                                          <ArrowUpDown className="w-3 h-3 text-stone-400 opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                                        )}
                                      </div>
                                    </th>
                                  </tr>
                                </thead>

                                <tbody className="divide-y divide-stone-150">
                                  {pagedRows.map((row, idx) => {
                                    const { std, sbd, name, videoMinutes, completedCount, totalL, pct } = row;
                                    const rowNum = startIndex + idx + 1;
                                    return (
                                      <tr
                                        key={std.id}
                                        onClick={() => handleOpenStudentDetail(std)}
                                        className="hover:bg-orange-50/60 cursor-pointer transition-colors group"
                                        title="Click để xem chi tiết kết quả học tập của học viên này"
                                      >
                                        <td className="p-3 font-mono text-stone-400 text-[11px]">{rowNum}</td>
                                        <td className="p-3 font-mono font-bold text-stone-800">{sbd || '---'}</td>
                                        <td className="p-3 font-bold text-stone-900 group-hover:text-orange-600 transition-colors">{name}</td>
                                        <td className="p-3 font-mono text-stone-600">{videoMinutes} phút</td>
                                        <td className="p-3 font-mono font-bold text-stone-700">{completedCount} / {totalL} bài</td>
                                        <td className="p-3">
                                          <div className="flex items-center gap-2">
                                            <div className="w-24 h-2 rounded-full bg-stone-100 overflow-hidden border border-stone-200">
                                              <div
                                                className={`h-full transition-all ${pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                                style={{ width: `${pct}%` }}
                                              />
                                            </div>
                                            <span className="font-mono font-bold text-[11px] text-stone-700">{pct}%</span>
                                          </div>
                                        </td>
                                        <td className="p-3 text-right">
                                          {pct >= 80 ? (
                                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold border border-emerald-200">
                                              HOÀN THÀNH
                                            </span>
                                          ) : pct >= 50 ? (
                                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold border border-amber-200">
                                              ĐANG HỌC
                                            </span>
                                          ) : (
                                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-extrabold border border-rose-200">
                                              CHẬM TIẾN ĐỘ
                                            </span>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>

                              <div className="px-4 py-3 border-t border-stone-200 bg-stone-50/60 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-stone-600 shrink-0">
                                <div>
                                  <span>Hiển thị </span>
                                  <span className="font-mono text-stone-900">{totalItems > 0 ? startIndex + 1 : 0} - {endIndex}</span>
                                  <span> trên tổng số </span>
                                  <span className="font-mono text-stone-900">{totalItems}</span>
                                  <span> sinh viên</span>
                                </div>

                                {totalPages > 1 && (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      disabled={safePage <= 1}
                                      onClick={() => setStudentCurrentPage((p) => Math.max(1, p - 1))}
                                      className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                      title="Trang trước"
                                    >
                                      <ChevronLeft className="w-4 h-4 text-stone-600" />
                                    </button>

                                    {getPaginationRange(safePage, totalPages).map((p, idx) => {
                                      if (typeof p === 'string') {
                                        return (
                                          <span key={`ellipsis-std-${idx}`} className="w-7 h-7 flex items-center justify-center text-xs font-mono font-bold text-stone-400">
                                            ...
                                          </span>
                                        );
                                      }
                                      return (
                                        <button
                                          key={p}
                                          onClick={() => setStudentCurrentPage(p)}
                                          className={`w-7 h-7 rounded-lg text-xs font-mono font-extrabold transition-all cursor-pointer ${
                                            p === safePage
                                              ? 'bg-stone-900 text-white shadow-2xs'
                                              : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
                                          }`}
                                        >
                                          {p}
                                        </button>
                                      );
                                    })}

                                    <button
                                      disabled={safePage >= totalPages}
                                      onClick={() => setStudentCurrentPage((p) => Math.min(totalPages, p + 1))}
                                      className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                      title="Trang tiếp theo"
                                    >
                                      <ChevronRight className="w-4 h-4 text-stone-600" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}

                  {subjectDashboardTab === 'curriculum' && (
                    <div className="space-y-6 animate-fadeIn">
                      <div className="flex items-center justify-between border-b border-stone-150 pb-3 flex-wrap gap-3">
                        <div>
                          <h3 className="text-sm font-extrabold text-stone-900">Danh Sách Chương & Bài Học Nằm Trong Môn</h3>
                          <p className="text-xs text-stone-500 font-normal">Quản lý cấu trúc nội dung, điều kiện tiên quyết và bài thi tổng hợp từng chương.</p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            onClick={() => setIsSubjectGoalModalOpen(true)}
                            className="px-3.5 py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 shrink-0"
                            title="Thiết lập Mục tiêu & Ngữ cảnh học phần cho AI Agent"
                          >
                            <Target className="w-4 h-4 text-white" />
                            <span>Mục tiêu học phần</span>
                          </button>

                          <button
                            onClick={() => document.getElementById('curriculum-file-input')?.click()}
                            className="px-3.5 py-2 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                            title="Import danh sách chương & bài học từ tệp JSON mẫu"
                          >
                            <Upload className="w-4 h-4 text-blue-600" />
                            <span>Import File Bài Học</span>
                          </button>
                          <input
                            id="curriculum-file-input"
                            type="file"
                            accept=".json"
                            onChange={handleImportCurriculumJson}
                            className="hidden"
                          />

                          <button
                            onClick={handleExportCurriculumSampleJson}
                            className="px-3.5 py-2 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 font-extrabold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                            title="Tải file mẫu JSON để chuẩn bị danh sách bài học & điều kiện tiên quyết"
                          >
                            <Download className="w-4 h-4 text-amber-600" />
                            <span>Tải File Mẫu (JSON)</span>
                          </button>

                          <button
                            onClick={() => handleOpenTopicModal()}
                            className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0 active:scale-95"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Thêm chương mới</span>
                          </button>
                        </div>
                      </div>

                      {selectedSubject.topics && selectedSubject.topics.length > 0 ? (
                        <div className="space-y-4">
                          {selectedSubject.topics.map((topic, tIdx) => (
                            <div key={topic.id} className="p-4 bg-stone-50/80 border border-stone-200 rounded-2xl space-y-3">
                              <div className="flex items-center justify-between gap-3 border-b border-stone-200/80 pb-2">
                                <div
                                  onClick={() => {
                                    setSelectedTopic(topic);
                                    setSelectedLesson(null);
                                  }}
                                  className="flex items-center gap-2 cursor-pointer group hover:opacity-90 transition-all select-none"
                                  title="Click để mở giao diện quản lý chi tiết chương này"
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleTopicCollapse(topic.id);
                                    }}
                                    className="p-1 rounded-lg hover:bg-stone-200 text-stone-600 transition-colors"
                                    title={collapsedTopicIds.has(topic.id) ? "Mở rộng danh sách bài học" : "Thu gọn danh sách bài học"}
                                  >
                                    {collapsedTopicIds.has(topic.id) ? (
                                      <ChevronRight className="w-4 h-4 text-stone-600" />
                                    ) : (
                                      <ChevronDown className="w-4 h-4 text-stone-600" />
                                    )}
                                  </button>

                                  <span className="w-6 h-6 rounded-lg bg-orange-500 text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                                    {tIdx + 1}
                                  </span>
                                  <h4 className="font-extrabold text-sm text-stone-900 group-hover:text-orange-600 transition-colors flex items-center gap-1.5">
                                    <span>{topic.name}</span>
                                  </h4>
                                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-stone-200 text-stone-700">
                                    {topic.lessons?.length || 0} bài học
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 flex-wrap">
                                  <button
                                    onClick={() => handleCreateNewLesson(topic.id, false)}
                                    className="px-3 py-1 bg-white hover:bg-orange-50 text-orange-600 font-bold text-xs rounded-xl border border-stone-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1"
                                    title="Thêm bài học mới (Lý thuyết / Video)"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Thêm bài học</span>
                                  </button>

                                  <button
                                    onClick={() => handleCreateNewLesson(topic.id, true)}
                                    className="px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-xl border border-emerald-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1"
                                    title="Thêm buổi/bài luyện tập thực hành đi kèm bài học"
                                  >
                                    <Code2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Thêm bài luyện tập</span>
                                  </button>

                                  <button
                                    onClick={() => {
                                      setSelectedTopic(topic);
                                      setShowExamBuilderModal(true);
                                    }}
                                    className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-extrabold text-xs rounded-xl border border-blue-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1"
                                    title="Tạo hoặc chỉnh sửa Đề kiểm tra tổng hợp cuối chương này"
                                  >
                                    <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                                    <span>Đề thi chương</span>
                                  </button>

                                  <button
                                    onClick={() => handleOpenTopicModal(topic)}
                                    className="p-1.5 text-stone-500 hover:text-stone-800 bg-white border border-stone-200 rounded-xl cursor-pointer"
                                    title="Sửa chương"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    onClick={() => handleDeleteTopic(topic.id)}
                                    className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 bg-white border border-stone-200 rounded-xl cursor-pointer transition-colors"
                                    title="Xóa chương này"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-red-500" />
                                  </button>
                                </div>
                              </div>

                              {!collapsedTopicIds.has(topic.id) && (
                                topic.lessons && topic.lessons.length > 0 ? (
                                  <div className="space-y-2 animate-fadeIn">
                                    {topic.lessons.map((lesson, lIdx) => (
                                      <div
                                        key={lesson.id}
                                        onClick={() => handleSelectLessonNode(topic, lesson)}
                                        className="p-3 bg-white hover:bg-orange-50/50 border border-stone-200 rounded-xl transition-all cursor-pointer flex items-center justify-between gap-3 group"
                                      >
                                        <div className="flex items-center gap-3">
                                          <span className="w-5 h-5 rounded bg-stone-100 text-stone-600 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                                            {lIdx + 1}
                                          </span>
                                          <span className="font-bold text-xs text-stone-900 group-hover:text-orange-600 transition-colors">
                                            {lesson.title}
                                          </span>
                                        </div>

                                        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                          {extractDktSkill(lesson.learningObjectivesJson) && (
                                            <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-extrabold rounded text-[10px] border border-indigo-200 flex items-center gap-1" title="Nhãn kỹ năng DKT dành cho AI Agent">
                                              <Tag className="w-3 h-3 text-indigo-600" />
                                              <span>Skill: {extractDktSkill(lesson.learningObjectivesJson)}</span>
                                            </span>
                                          )}
                                          {lesson.attachmentFile && (
                                            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-bold border border-blue-200 flex items-center gap-1">
                                              <FileText className="w-3 h-3 text-blue-600" />
                                              <span>File</span>
                                            </span>
                                          )}
                                          {lesson.videoUrl && (
                                            <span className="px-2 py-0.5 bg-rose-50 text-rose-700 rounded text-[10px] font-bold border border-rose-200 flex items-center gap-1">
                                              <Video className="w-3 h-3 text-rose-600" />
                                              <span>Video</span>
                                            </span>
                                          )}
                                          {((lesson as any).lessonType === 'PRACTICE' || lesson.title.toLowerCase().includes('luyện tập') || lesson.title.toLowerCase().includes('thực hành')) && (
                                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded text-[10px] font-bold border border-emerald-200 flex items-center gap-1" title="Bài luyện tập thực hành đi kèm">
                                              <Code2 className="w-3 h-3 text-emerald-600" />
                                              <span>Luyện tập</span>
                                            </span>
                                          )}
                                          {((lesson as any).prerequisitesJson || (lesson as any).prerequisites) && (
                                            <span className="px-2 py-0.5 bg-amber-50 text-amber-800 rounded text-[10px] font-bold border border-amber-200 flex items-center gap-1" title="Có bài học ràng buộc điều kiện tiên quyết">
                                              <ShieldAlert className="w-3 h-3 text-amber-600" />
                                              <span>Ràng buộc</span>
                                            </span>
                                          )}

                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleEditLessonQuick(lesson);
                                            }}
                                            className="px-2.5 py-1 bg-stone-100 hover:bg-orange-100 text-stone-700 hover:text-orange-700 rounded-lg text-[11px] font-extrabold border border-stone-200 transition-colors flex items-center gap-1 cursor-pointer"
                                            title="Chỉnh sửa tên bài học ở bên ngoài"
                                          >
                                            <Edit className="w-3 h-3 text-orange-500" />
                                            <span>Sửa</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleDeleteLesson(lesson.id);
                                            }}
                                            className="px-2.5 py-1 bg-stone-100 hover:bg-red-100 text-stone-700 hover:text-red-700 rounded-lg text-[11px] font-extrabold border border-stone-200 transition-colors flex items-center gap-1 cursor-pointer"
                                            title="Xóa bài học này"
                                          >
                                            <Trash2 className="w-3 h-3 text-red-500" />
                                            <span>Xóa</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setShowProgressModal(true);
                                            }}
                                            className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-extrabold border border-blue-200 transition-colors flex items-center gap-1 cursor-pointer"
                                            title="Phân tích tiến độ & hiệu quả bài học này"
                                          >
                                            <TrendingUp className="w-3 h-3 text-blue-600" />
                                            <span>Phân tích</span>
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="p-4 text-center text-xs text-stone-400 italic bg-white rounded-xl border border-dashed border-stone-200">
                                    Chương này chưa có bài học nào. Hãy bấm "+ Thêm bài học" ở góc phải.
                                  </div>
                                )
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-12 text-center bg-stone-50 rounded-2xl border border-dashed border-stone-200 space-y-2">
                          <p className="text-xs text-stone-500 font-bold">Học phần này chưa có chương nào.</p>
                          <button
                            onClick={() => handleOpenTopicModal()}
                            className="text-xs text-orange-600 font-bold hover:underline cursor-pointer"
                          >
                            + Click để tạo chương đầu tiên
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {subjectDashboardTab === 'problems' && (
                    <div className="space-y-4 animate-fadeIn">
                      <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs font-bold text-stone-800">Kho Bài Tập Thuộc Môn ({regularSubjectProblems.length}):</h3>
                          <input
                            type="text"
                            value={subjectProblemSearch}
                            onChange={(e) => setSubjectProblemSearch(e.target.value)}
                            placeholder="Lọc bài tập..."
                            className="px-2.5 py-1 text-xs bg-stone-50 border border-stone-200 rounded-lg"
                          />
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => document.getElementById('subject-import-file-input')?.click()}
                            className="text-xs text-blue-600 font-bold hover:underline cursor-pointer flex items-center gap-1"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Import File</span>
                          </button>
                          <span className="text-stone-300">•</span>
                          <button
                            onClick={handleExportSubjectSampleJson}
                            className="text-xs text-amber-600 font-bold hover:underline cursor-pointer flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Xuất File Mẫu</span>
                          </button>
                          <span className="text-stone-300">•</span>
                          <button
                            onClick={() => handleOpenProblemModal()}
                            className="text-xs text-orange-600 font-bold hover:underline cursor-pointer"
                          >
                            + Tạo bài tập mới
                          </button>
                        </div>
                      </div>

                      {regularSubjectProblems.length > 0 ? (
                        <div className="divide-y divide-stone-150 overflow-hidden rounded-2xl border border-stone-200">
                          {regularSubjectProblems
                            .filter((p: any) => !subjectProblemSearch.trim() || (p.title || '').toLowerCase().includes(subjectProblemSearch.toLowerCase()))
                            .map((prob, pIdx) => (
                              <div
                                key={prob.id}
                                className="p-3 bg-white hover:bg-stone-50 flex items-center justify-between gap-3 transition-colors"
                              >
                                <div className="flex items-center gap-3">
                                  <span className="w-5 h-5 rounded bg-stone-100 text-stone-600 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                                    {pIdx + 1}
                                  </span>
                                  <span className="font-bold text-xs text-stone-900">{prob.title}</span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    onClick={() => handleOpenProblemModal(prob)}
                                    className="p-1.5 text-stone-400 hover:text-orange-600 rounded-lg hover:bg-stone-100 cursor-pointer"
                                    title="Sửa bài tập"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteProblem(prob.id)}
                                    className="p-1.5 text-stone-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                                    title="Xóa bài tập"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <div className="p-8 text-center text-xs text-stone-400 italic bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                          Chưa có bài tập nào thuộc môn học này.
                        </div>
                      )}
                    </div>
                  )}

                  {subjectDashboardTab === 'remedial_problems' && (
                    <div className="space-y-6 animate-fadeIn">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="bg-white p-4 rounded-2xl border border-stone-200 space-y-1 shadow-2xs">
                          <span className="text-[10px] font-extrabold text-stone-500 uppercase tracking-wider block">
                            BÀI TẬP TRONG CSDL RIÊNG
                          </span>
                          <div className="text-xl font-black font-mono text-stone-900 flex items-center justify-between">
                            <span>{remedialBankProblems.length} Bài</span>
                            <span className="text-[10px] px-2 py-0.5 bg-orange-50 text-orange-700 rounded-md font-sans font-bold border border-orange-200">
                              Remedial Bank
                            </span>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-2xl border border-stone-200 space-y-1 shadow-2xs">
                          <span className="text-[10px] font-extrabold text-stone-500 uppercase tracking-wider block">
                            ĐÃ BỔ SUNG TỰ ĐỘNG
                          </span>
                          <div className="text-xl font-black font-mono text-stone-900 flex items-center justify-between">
                            <span>{remedialHistoryList.length} Bài tập</span>
                            <span className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md font-sans font-bold border border-emerald-200">
                              ↑ Live
                            </span>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-2xl border border-stone-200 space-y-1 shadow-2xs">
                          <span className="text-[10px] font-extrabold text-stone-500 uppercase tracking-wider block">
                            HỌC SINH CẦN CỦNG CỐ
                          </span>
                          <div className="text-xl font-black font-mono text-stone-900 flex items-center justify-between">
                            <span>{new Set(remedialHistoryList.map(r => r.studentSbd)).size} Học sinh</span>
                            <span className="text-[10px] px-2 py-0.5 bg-amber-50 text-amber-800 rounded-md font-sans font-bold border border-amber-200">
                              AI theo dõi
                            </span>
                          </div>
                        </div>

                        <div className="bg-white p-4 rounded-2xl border border-stone-200 space-y-1 shadow-2xs">
                          <span className="text-[10px] font-extrabold text-stone-500 uppercase tracking-wider block">
                            NGƯỠNG KÍCH HOẠT DKT
                          </span>
                          <div className="text-xl font-black font-mono text-orange-600 flex items-center justify-between">
                            <span>Mastery &lt; {remedialMasteryThreshold}%</span>
                            <span className="text-[10px] px-2 py-0.5 bg-orange-50 text-orange-700 rounded-md font-sans font-bold border border-orange-200">
                              Sai ≥ {remedialFailTriggerCount}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 border-b border-stone-200 pb-2">
                        <button
                          onClick={() => setRemedialSubTab('bank')}
                          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
                            remedialSubTab === 'bank'
                              ? 'bg-orange-600 text-white shadow-md'
                              : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Kho Bài Tập Bổ Sung ({remedialBankProblems.length})</span>
                        </button>

                        <button
                          onClick={() => setRemedialSubTab('history')}
                          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
                            remedialSubTab === 'history'
                              ? 'bg-orange-600 text-white shadow-md'
                              : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Lịch Sử AI Chèn Bài Bổ Sung ({remedialHistoryList.length})</span>
                        </button>

                        <button
                          onClick={() => setRemedialSubTab('config')}
                          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
                            remedialSubTab === 'config'
                              ? 'bg-orange-600 text-white shadow-md'
                              : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200'
                          }`}
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Cấu Hình Quy Tắc AI</span>
                        </button>

                        <button
                          onClick={() => setIsSubjectGoalModalOpen(true)}
                          className="px-3.5 py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-xs ml-auto active:scale-95 shrink-0"
                          title="Cấu hình Mục tiêu & Ngữ cảnh Sư phạm môn học cho AI Agent"
                        >
                          <Target className="w-4 h-4 text-white" />
                          <span>Mục tiêu học phần</span>
                        </button>
                      </div>

                      {remedialSubTab === 'bank' && (
                        <div className="space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-stone-200 pb-3 gap-3">
                            <div>
                              <h4 className="text-xs font-black text-stone-900 flex items-center gap-1.5">
                                <FileText className="w-4 h-4 text-orange-600" />
                                <span>Kho Bài Tập Bổ Sung Thuộc Bảng Riêng (remedial_problem_bank)</span>
                              </h4>
                              <p className="text-[11px] text-stone-500">Lưu trữ độc lập ở CSDL riêng biệt, phục vụ mục đích hạ độ khó ZPD & củng cố kiến thức theo từng DKT Skill Tag.</p>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                              <label className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl border border-stone-300 transition-all cursor-pointer flex items-center gap-1.5">
                                <Upload className="w-3.5 h-3.5 text-stone-600" />
                                <span>Import File</span>
                                <input
                                  type="file"
                                  accept=".json"
                                  onChange={handleImportRemedialJson}
                                  className="hidden"
                                />
                              </label>

                              <button
                                onClick={handleExportRemedialSampleJson}
                                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs rounded-xl border border-amber-200 transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <Download className="w-3.5 h-3.5 text-amber-600" />
                                <span>Xuất File Mẫu</span>
                              </button>

                              <button
                                onClick={() => {
                                  setEditingRemedialProblemId(null);
                                  setRemTitle('');
                                  setRemDescription('');
                                  setRemSampleInput('');
                                  setRemSampleOutput('');
                                  setRemTestCases([{ input: '', output: '', points: 5 }]);
                                  setShowRemedialModal(true);
                                }}
                                className="px-3.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                              >
                                <Plus className="w-4 h-4" />
                                <span>Thêm bài tập bổ sung</span>
                              </button>
                            </div>
                          </div>

                          {remedialBankProblems.length === 0 ? (
                            <div className="p-10 text-center bg-white rounded-3xl border border-dashed border-stone-300 space-y-4 max-w-xl mx-auto shadow-2xs my-4">
                              <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center mx-auto">
                                <Zap className="w-7 h-7" />
                              </div>
                              <div className="space-y-1">
                                <h3 className="text-base font-black text-stone-900">Kho Bài Tập Bổ Sung Hiện Đang Trống</h3>
                                <p className="text-xs text-stone-500 leading-relaxed">
                                  Chưa có bài tập củng cố nào trong bảng CSDL riêng biệt <code className="bg-stone-100 px-1.5 py-0.5 rounded text-orange-600 font-mono">remedial_problem_bank</code>. 
                                  Hãy tạo bài tập đầu tiên hoặc nhập file JSON mẫu để AI tự động phân bổ cho học sinh khi gặp khó khăn.
                                </p>
                              </div>
                              <div className="flex items-center justify-center gap-3 pt-2">
                                <label className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs rounded-xl border border-stone-300 transition-all cursor-pointer flex items-center gap-1.5">
                                  <Upload className="w-3.5 h-3.5 text-stone-600" />
                                  <span>Import File JSON</span>
                                  <input type="file" accept=".json" onChange={handleImportRemedialJson} className="hidden" />
                                </label>
                                <button
                                  onClick={() => {
                                    setEditingRemedialProblemId(null);
                                    setRemTitle('');
                                    setRemDescription('');
                                    setRemSampleInput('');
                                    setRemSampleOutput('');
                                    setRemTestCases([{ input: '', output: '', points: 5 }]);
                                    setShowRemedialModal(true);
                                  }}
                                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                                >
                                  <Plus className="w-4 h-4" />
                                  <span>+ Thêm Bài Tập Bổ Sung Đầu Tiên</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-stone-50 p-3 rounded-2xl border border-stone-200">
                                <div className="relative flex-1 max-w-md">
                                  <input
                                    type="text"
                                    value={remedialSearchQuery}
                                    onChange={(e) => setRemedialSearchQuery(e.target.value)}
                                    placeholder="Lọc theo tên bài tập bổ sung..."
                                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-stone-200 rounded-xl outline-none focus:border-orange-500 font-medium text-stone-900"
                                  />
                                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2" />
                                  {remedialSearchQuery && (
                                    <button
                                      onClick={() => setRemedialSearchQuery('')}
                                      className="absolute right-2.5 top-2 text-stone-400 hover:text-stone-600"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    onClick={() => setRemedialBankFilterTab('all')}
                                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                      remedialBankFilterTab === 'all'
                                        ? 'bg-stone-900 text-white shadow-2xs'
                                        : 'bg-white text-stone-600 hover:bg-stone-200 border border-stone-200'
                                    }`}
                                  >
                                    Tất cả ({DKT_SKILL_TAGS.length})
                                  </button>

                                  <button
                                    onClick={() => setRemedialBankFilterTab('with_problems')}
                                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                      remedialBankFilterTab === 'with_problems'
                                        ? 'bg-emerald-600 text-white shadow-2xs'
                                        : 'bg-white text-stone-600 hover:bg-stone-200 border border-stone-200'
                                    }`}
                                  >
                                    Đã có bài tập ({
                                      DKT_SKILL_TAGS.filter(tag =>
                                        remedialBankProblems.some((p: any) => p.skillTag === tag.id || p.subtopic === tag.id)
                                      ).length
                                    })
                                  </button>

                                  <button
                                    onClick={() => setRemedialBankFilterTab('empty')}
                                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                      remedialBankFilterTab === 'empty'
                                        ? 'bg-amber-600 text-white shadow-2xs'
                                        : 'bg-white text-stone-600 hover:bg-stone-200 border border-stone-200'
                                    }`}
                                  >
                                    Chưa có bài tập ({
                                      DKT_SKILL_TAGS.filter(tag =>
                                        !remedialBankProblems.some((p: any) => p.skillTag === tag.id || p.subtopic === tag.id)
                                      ).length
                                    })
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {DKT_SKILL_TAGS.filter((tag) => {
                                  const matchingProbs = remedialBankProblems.filter(
                                    (p: any) => p.skillTag === tag.id || p.subtopic === tag.id
                                  );
                                  const hasProbs = matchingProbs.length > 0;

                                  if (!hasProbs && remedialBankFilterTab !== 'empty') return false;
                                  if (remedialBankFilterTab === 'empty' && hasProbs) return false;

                                  if (remedialSearchQuery.trim()) {
                                    const q = remedialSearchQuery.toLowerCase();
                                    const matchTag = tag.label.toLowerCase().includes(q) || tag.id.toLowerCase().includes(q);
                                    const matchProbs = matchingProbs.some((p: any) => (p.title || '').toLowerCase().includes(q));
                                    return matchTag || matchProbs;
                                  }

                                  return true;
                                }).map((tag) => {
                                  const matchingProbs = remedialBankProblems.filter(
                                    (p: any) =>
                                      (p.skillTag === tag.id || p.subtopic === tag.id) &&
                                      (!remedialSearchQuery.trim() || (p.title || '').toLowerCase().includes(remedialSearchQuery.toLowerCase()))
                                  );
                                  const hasProbs = matchingProbs.length > 0;

                                  return (
                                    <div
                                      key={tag.id}
                                      className={`p-4 bg-white border rounded-2xl space-y-3 shadow-2xs transition-all ${
                                        hasProbs ? 'border-stone-250 hover:border-orange-300' : 'border-stone-200 opacity-80 hover:opacity-100'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                                        <span className="font-extrabold text-xs text-stone-900 flex items-center gap-1.5">
                                          <Tag className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                                          <span>{tag.label}</span>
                                        </span>

                                        {hasProbs ? (
                                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-mono font-bold border border-emerald-200">
                                            {matchingProbs.length} Bài tập
                                          </span>
                                        ) : (
                                          <button
                                            onClick={() => {
                                              setEditingRemedialProblemId(null);
                                              setRemSkillTag(tag.id);
                                              setRemTitle('');
                                              setRemDescription('');
                                              setRemSampleInput('');
                                              setRemSampleOutput('');
                                              setRemTestCases([{ input: '', output: '', points: 5 }]);
                                              setShowRemedialModal(true);
                                            }}
                                            className="px-2 py-0.5 bg-stone-100 hover:bg-orange-50 text-stone-600 hover:text-orange-700 rounded-md text-[10px] font-bold border border-stone-200 transition-colors flex items-center gap-1 cursor-pointer"
                                          >
                                            <Plus className="w-3 h-3 text-orange-500" />
                                            <span>Thêm bài</span>
                                          </button>
                                        )}
                                      </div>

                                      <div className="space-y-1.5">
                                        {hasProbs ? (
                                          matchingProbs.map((prob: any) => (
                                            <div
                                              key={prob.id}
                                              className="text-xs font-bold text-stone-800 flex items-center justify-between bg-stone-50 hover:bg-orange-50/50 p-2.5 rounded-xl border border-stone-200/60 transition-colors"
                                            >
                                              <div className="truncate min-w-0 pr-2">
                                                <div className="flex items-center gap-2">
                                                  <span className="truncate block font-bold text-stone-900">{prob.title}</span>
                                                  {prob.difficulty && (
                                                    <span className="px-1.5 py-0.2 bg-orange-100 text-orange-800 rounded text-[9px] font-mono font-bold shrink-0">
                                                      {prob.difficulty}
                                                    </span>
                                                  )}
                                                </div>
                                                <span className="text-[10px] text-stone-400 font-mono block">ID: {prob.id.substring(0, 8)}</span>
                                              </div>

                                              <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                  type="button"
                                                  onClick={() => handleEditRemedialProblem(prob)}
                                                  className="p-1 text-stone-500 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                                                  title="Chỉnh sửa bài tập bổ sung này"
                                                >
                                                  <Edit className="w-3.5 h-3.5 text-orange-600" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleDeleteRemedialBankProblem(prob.id)}
                                                  className="p-1 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                  title="Xóa bài tập bổ sung này khỏi CSDL"
                                                >
                                                  <Trash2 className="w-3.5 h-3.5 text-red-500" />
                                                </button>
                                              </div>
                                            </div>
                                          ))
                                        ) : (
                                          <div className="flex items-center justify-between text-[11px] text-stone-400 italic bg-stone-50/50 px-3 py-2 rounded-xl">
                                            <span>Chưa có bài tập bổ sung nào cho skill này.</span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {remedialSubTab === 'history' && (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-stone-700">
                              Danh sách lượt chèn bài tập bổ sung tự động từ AI Agent:
                            </span>
                            <div className="flex items-center gap-2">
                              <select
                                value={remedialFilterSkill}
                                onChange={(e) => setRemedialFilterSkill(e.target.value)}
                                className="px-3 py-1.5 text-xs bg-white border border-stone-200 rounded-xl font-bold outline-none cursor-pointer focus:border-orange-500 text-stone-900"
                              >
                                <option value="">-- Tất cả Skill Tags DKT --</option>
                                {DKT_SKILL_TAGS.map((t) => (
                                  <option key={t.id} value={t.id}>{t.label}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {remedialHistoryList.length > 0 ? (
                            <div className="divide-y divide-stone-200 border border-stone-200 rounded-2xl bg-white overflow-hidden shadow-2xs">
                              {remedialHistoryList
                                .filter((r) => !remedialFilterSkill || r.skillTag === remedialFilterSkill)
                                .map((item) => (
                                  <div key={item.id} className="p-4 hover:bg-orange-50/30 transition-colors flex items-center justify-between gap-4">
                                    <div className="space-y-1.5 min-w-0 flex-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="px-2 py-0.5 bg-orange-100 text-orange-950 rounded-md font-mono text-[10px] font-extrabold border border-orange-200">
                                          🏷️ Skill: {item.skillTag}
                                        </span>
                                        <span className="text-xs font-bold text-stone-900">
                                          Học sinh: {item.studentName} <span className="font-mono text-stone-400">({item.studentSbd})</span>
                                        </span>
                                        <span className="text-[10px] text-stone-400 font-mono">• {item.insertedAt}</span>
                                      </div>

                                      <div className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                                        <Code2 className="w-4 h-4 text-orange-600 shrink-0" />
                                        <span>{item.problemTitle}</span>
                                      </div>

                                      <div className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200/80 w-fit flex items-center gap-1 font-medium">
                                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                        <span>Lý do AI chèn bài: {item.triggerReason}</span>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-3 shrink-0">
                                      {item.status === 'SOLVED' ? (
                                        <span className="px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-black rounded-xl border border-emerald-200 flex items-center gap-1">
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                          <span>ĐÃ HOÀN THÀNH ({item.score}đ)</span>
                                        </span>
                                      ) : (
                                        <span className="px-3 py-1 bg-amber-100 text-amber-900 text-xs font-black rounded-xl border border-amber-200 flex items-center gap-1">
                                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                                          <span>ĐANG LÀM ({item.score}đ)</span>
                                        </span>
                                      )}

                                      <button
                                        onClick={() => handleDeleteAiInsertHistoryItem(item.id)}
                                        className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                        title="Gỡ lượt bài tập bổ sung này"
                                      >
                                        <Trash2 className="w-4 h-4 text-red-500" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          ) : (
                            <div className="p-10 text-center space-y-2 bg-white rounded-2xl border border-dashed border-stone-250">
                              <Sparkles className="w-8 h-8 text-orange-400 mx-auto" />
                              <p className="text-xs font-bold text-stone-800">Chưa có lượt chèn bài tập bổ sung nào được ghi nhận từ AI Agent.</p>
                              <p className="text-[11px] text-stone-500">Khi học sinh làm sai nhiều liên tiếp hoặc có điểm DKT Mastery dưới {remedialMasteryThreshold}%, AI sẽ tự động kích hoạt và ghi nhận tại đây.</p>
                            </div>
                          )}
                        </div>
                      )}

                      {remedialSubTab === 'config' && (
                        <div className="space-y-6 max-w-2xl bg-white p-6 border border-stone-200 rounded-3xl shadow-2xs">
                          <div className="space-y-1 border-b border-stone-200 pb-3">
                            <h4 className="text-sm font-black text-stone-900 flex items-center gap-2">
                              <Sliders className="w-4 h-4 text-orange-600" />
                              <span>Cấu Hình Quy Tắc Thích Ứng AI Agent (Adaptive Trigger Rules)</span>
                            </h4>
                            <p className="text-xs text-stone-500">Điều chỉnh các ngưỡng kích hoạt việc tự động chèn bài tập bổ sung cho học sinh.</p>
                          </div>

                          <div className="space-y-4">
                            <div className="space-y-1.5">
                              <label className="text-xs font-extrabold text-stone-800 block">
                                ⚙️ Ngưỡng Điểm Thành Thạo DKT Skill Mastery Kích Hoạt (Mastery Threshold):
                              </label>
                              <select
                                value={remedialMasteryThreshold}
                                onChange={(e) => setRemedialMasteryThreshold(Number(e.target.value))}
                                className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-bold bg-stone-50 text-stone-900 outline-none focus:border-orange-500"
                              >
                                <option value={50}>Dưới 50% (Rất yếu mới chèn bài bổ sung)</option>
                                <option value={60}>Dưới 60% (Yếu)</option>
                                <option value={70}>Dưới 70% (Mặc định khuyến nghị của DKT Agent)</option>
                                <option value={80}>Dưới 80% (Tiêu chuẩn cao)</option>
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-extrabold text-stone-800 block">
                                ⚙️ Số Lần Làm Sai Liên Tiếp Kích Hoạt Bài Bổ Sung (Consecutive Failures Trigger):
                              </label>
                              <select
                                value={remedialFailTriggerCount}
                                onChange={(e) => setRemedialFailTriggerCount(Number(e.target.value))}
                                className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-bold bg-stone-50 text-stone-900 outline-none focus:border-orange-500"
                              >
                                <option value={2}>Làm sai 2 lần liên tiếp</option>
                                <option value={3}>Làm sai 3 lần liên tiếp (Mặc định khuyến nghị)</option>
                                <option value={4}>Làm sai 4 lần liên tiếp</option>
                                <option value={5}>Làm sai 5 lần liên tiếp</option>
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-extrabold text-stone-800 block">
                                ⚙️ Số Lượng Bài Tập Bổ Sung Tối Đa AI Chèn Mỗi Lần:
                              </label>
                              <select
                                value={remedialMaxExercisesPerBatch}
                                onChange={(e) => setRemedialMaxExercisesPerBatch(Number(e.target.value))}
                                className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-bold bg-stone-50 text-stone-900 outline-none focus:border-orange-500"
                              >
                                <option value={1}>1 Bài tập củng cố</option>
                                <option value={2}>2 Bài tập củng cố (Mặc định khuyến nghị)</option>
                                <option value={3}>3 Bài tập củng cố</option>
                              </select>
                            </div>

                            <div className="pt-3 border-t border-stone-150 flex items-center justify-between">
                              <div className="space-y-0.5">
                                <span className="text-xs font-extrabold text-stone-900 block">Tự Động Mở Khóa Bài Tiếp Theo</span>
                                <span className="text-[11px] text-stone-500 block">Cho phép học sinh mở khóa bài tiếp theo sau khi làm xong 100% bài bổ sung.</span>
                              </div>
                              <input
                                type="checkbox"
                                checked={remedialAutoUnlock}
                                onChange={(e) => setRemedialAutoUnlock(e.target.checked)}
                                className="w-4 h-4 text-orange-600 rounded cursor-pointer accent-orange-600"
                              />
                            </div>

                            <button
                              onClick={() => {
                                alert('🎉 Đã cập nhật Cấu hình Quy tắc Thích ứng AI thành công!');
                              }}
                              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-2"
                            >
                              <Save className="w-4 h-4" />
                              <span>Lưu Cấu Hình AI Rules</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {subjectDashboardTab === 'settings' && (
                    <div className="space-y-6 animate-fadeIn max-w-2xl">
                      <div className="space-y-1 border-b border-stone-150 pb-3">
                        <h3 className="text-sm font-extrabold text-stone-900">Thiết Lập Thông Tin Học Phần</h3>
                        <p className="text-xs text-stone-500 font-normal">Cập nhật tên, mã định danh và cấu hình AI Engine học phần.</p>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <label className="text-xs font-bold text-stone-700 block mb-1">Tên Học Phần (*):</label>
                          <input
                            type="text"
                            value={settingsSubjName}
                            onChange={(e) => setSettingsSubjName(e.target.value)}
                            className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                          />
                        </div>

                        <div>
                          <label className="text-xs font-bold text-stone-700 block mb-1">Mã Học Phần (*):</label>
                          <input
                            type="text"
                            value={settingsSubjCode}
                            onChange={(e) => setSettingsSubjCode(e.target.value.toUpperCase())}
                            className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                          />
                        </div>

                        <div>
                          <label className="text-xs font-bold text-stone-700 block mb-1">Mô Tả Học Phần:</label>
                          <textarea
                            rows={4}
                            value={settingsSubjDesc}
                            onChange={(e) => setSettingsSubjDesc(e.target.value)}
                            className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                          />
                        </div>

                        <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2">
                          <h4 className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                            <Zap className="w-4 h-4 text-amber-600" />
                            <span>Cấu hình Engine Cá nhân hóa AI</span>
                          </h4>
                          <p className="text-[11px] text-amber-800 leading-relaxed font-normal">
                            Khi sinh viên thi không đạt bài test Thử thách AI (dưới ngưỡng điểm quy định), hệ thống tự động trích xuất các chuẩn đầu ra (LOs) yếu để sinh câu hỏi trắc nghiệm và bài tập củng cố cá nhân hóa.
                          </p>
                        </div>

                        <div className="pt-3">
                          <button
                            onClick={handleSaveSubjectSettings}
                            disabled={savingSubjectSettings}
                            className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Save className="w-4 h-4" />
                            <span>{savingSubjectSettings ? 'Đang lưu...' : 'Lưu Cấu Hình Học Phần'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {subjectDashboardTab === 'announcements' && (
                    <div className="space-y-6 animate-fadeIn">
                      <div className="flex items-center justify-between border-b border-stone-200 pb-3 flex-wrap gap-3">
                        <div>
                          <h3 className="text-base font-extrabold text-stone-900 flex items-center gap-2">
                            <Bell className="w-5 h-5 text-rose-500" />
                            <span>Thông Báo Lớp Học & Cảnh Báo Bất Thường (AI Monitoring)</span>
                          </h3>
                          <p className="text-xs text-stone-500 font-medium mt-0.5">
                            Tổng hợp thông báo rủi ro cao, bài tập bổ sung tự động từ AI Agent và lịch sử nộp bài của sinh viên trong lớp.
                          </p>
                        </div>

                        <button
                          onClick={() => {
                            if (selectedSubject) {
                              setLoadingNotifications(true);
                              personalizationService
                                .getTeacherClassNotifications(selectedSubject.id)
                                .then((res) => setTeacherNotifications(res.notifications || []))
                                .finally(() => setLoadingNotifications(false));
                            }
                          }}
                          className="px-3.5 py-1.5 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 text-stone-500 ${loadingNotifications ? 'animate-spin' : ''}`} />
                          <span>Làm mới thông báo</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="p-3.5 bg-white border border-stone-200 rounded-2xl flex items-center justify-between shadow-2xs">
                          <div>
                            <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-wider block">TỔNG THÔNG BÁO</span>
                            <span className="text-xl font-black text-stone-900 font-mono mt-0.5 block">{teacherNotifications.length}</span>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-stone-100 text-stone-600 flex items-center justify-center shrink-0">
                            <Bell className="w-4.5 h-4.5" />
                          </div>
                        </div>

                        <div className="p-3.5 bg-white border border-rose-200/80 rounded-2xl flex items-center justify-between shadow-2xs">
                          <div>
                            <span className="text-[10px] font-extrabold text-rose-600 uppercase tracking-wider block">CẢNH BÁO RỦI RO CAO</span>
                            <span className="text-xl font-black text-rose-900 font-mono mt-0.5 block">
                              {teacherNotifications.filter((n) => n.type === 'HIGH_RISK_WARNING').length}
                            </span>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-100">
                            <AlertCircle className="w-4.5 h-4.5" />
                          </div>
                        </div>

                        <div className="p-3.5 bg-white border border-purple-200/80 rounded-2xl flex items-center justify-between shadow-2xs">
                          <div>
                            <span className="text-[10px] font-extrabold text-purple-600 uppercase tracking-wider block">AI BÀI TẬP BỔ SUNG</span>
                            <span className="text-xl font-black text-purple-900 font-mono mt-0.5 block">
                              {teacherNotifications.filter((n) => n.type === 'AI_INSERTION').length}
                            </span>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 border border-purple-100">
                            <Sparkles className="w-4.5 h-4.5" />
                          </div>
                        </div>

                        <div className="p-3.5 bg-white border border-blue-200/80 rounded-2xl flex items-center justify-between shadow-2xs">
                          <div>
                            <span className="text-[10px] font-extrabold text-blue-600 uppercase tracking-wider block">THÔNG BÁO BÀI NỘP</span>
                            <span className="text-xl font-black text-blue-900 font-mono mt-0.5 block">
                              {teacherNotifications.filter((n) => n.type === 'SUBMISSION_ALERT').length}
                            </span>
                          </div>
                          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                            <FileText className="w-4.5 h-4.5" />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-stone-200">
                        <div className="relative flex-1 max-w-md">
                          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Tìm thông báo theo tên sinh viên, SBD, nội dung..."
                            value={notificationSearch}
                            onChange={(e) => setNotificationSearch(e.target.value)}
                            className="w-full pl-9 pr-8 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                          />
                          {notificationSearch && (
                            <button onClick={() => setNotificationSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            onClick={() => setNotificationFilterType('ALL')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              notificationFilterType === 'ALL' ? 'bg-stone-900 text-white shadow-2xs' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            Tất cả
                          </button>
                          <button
                            onClick={() => setNotificationFilterType('HIGH_RISK_WARNING')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              notificationFilterType === 'HIGH_RISK_WARNING' ? 'bg-rose-600 text-white shadow-2xs' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            🚨 Cảnh báo rủi ro
                          </button>
                          <button
                            onClick={() => setNotificationFilterType('AI_INSERTION')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              notificationFilterType === 'AI_INSERTION' ? 'bg-purple-600 text-white shadow-2xs' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            🤖 AI Insert
                          </button>
                          <button
                            onClick={() => setNotificationFilterType('SUBMISSION_ALERT')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              notificationFilterType === 'SUBMISSION_ALERT' ? 'bg-blue-600 text-white shadow-2xs' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            💻 Bài nộp
                          </button>
                        </div>
                      </div>

                      {loadingNotifications ? (
                        <div className="p-12 text-center text-xs text-stone-400 font-bold bg-white rounded-2xl border border-stone-200">
                          Đang tải danh sách thông báo lớp học...
                        </div>
                      ) : (() => {
                        let filteredNotifs = teacherNotifications.filter((n) => {
                          if (notificationFilterType !== 'ALL' && n.type !== notificationFilterType) return false;
                          if (notificationSearch.trim()) {
                            const q = notificationSearch.toLowerCase();
                            const matchName = (n.studentName || '').toLowerCase().includes(q);
                            const matchSbd = (n.studentSbd || '').toLowerCase().includes(q);
                            const matchTitle = (n.title || '').toLowerCase().includes(q);
                            const matchDesc = (n.description || '').toLowerCase().includes(q);
                            return matchName || matchSbd || matchTitle || matchDesc;
                          }
                          return true;
                        });

                        if (filteredNotifs.length === 0) {
                          return (
                            <div className="p-12 text-center bg-white border border-dashed border-stone-200 rounded-3xl space-y-3">
                              <Bell className="w-8 h-8 text-stone-300 mx-auto" />
                              <p className="text-xs font-bold text-stone-700">Chưa có thông báo hoặc cảnh báo nào cho bộ lọc này.</p>
                              <p className="text-[11px] text-stone-400">Các thông báo tự động về rủi ro học sinh, bài tập bổ sung AI và các bài nộp sẽ hiển thị tại đây.</p>
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-3">
                            {filteredNotifs.map((notif) => {
                              const isRisk = notif.type === 'HIGH_RISK_WARNING';
                              const isAiInsert = notif.type === 'AI_INSERTION';

                              const cardBorder = isRisk ? 'border-rose-200 bg-rose-50/20' : isAiInsert ? 'border-purple-200 bg-purple-50/20' : 'border-stone-200 bg-white';
                              const badgeBg = isRisk ? 'bg-rose-100 text-rose-800 border-rose-300' : isAiInsert ? 'bg-purple-100 text-purple-800 border-purple-300' : 'bg-blue-100 text-blue-800 border-blue-300';
                              const Icon = isRisk ? ShieldAlert : isAiInsert ? Sparkles : FileText;

                              return (
                                <div key={notif.id} className={`p-5 rounded-2xl border ${cardBorder} shadow-2xs hover:shadow-md transition-all space-y-3`}>
                                  <div className="flex items-start justify-between gap-4">
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                      <span className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border flex items-center gap-1.5 ${badgeBg}`}>
                                        <Icon className="w-3.5 h-3.5 shrink-0" />
                                        <span>{isRisk ? 'CẢNH BÁO RỦI RO CAO' : isAiInsert ? 'AI INSERT BỔ SUNG' : 'THÔNG BÁO BÀI NỘP'}</span>
                                      </span>

                                      {isRisk && (
                                        <span className="px-2 py-0.5 bg-rose-500 text-white font-mono text-[10px] font-extrabold rounded-md shadow-2xs">
                                          Rủi ro: {notif.riskLevel || 'HIGH'}
                                        </span>
                                      )}

                                      <span className="text-xs font-bold text-stone-900">
                                        Học sinh: <strong className="text-orange-600">{notif.studentName}</strong> <span className="font-mono text-stone-500">({notif.studentSbd})</span>
                                      </span>
                                    </div>

                                    <div className="text-[11px] font-mono font-extrabold text-stone-500 bg-stone-100 px-3 py-1 rounded-xl border border-stone-200 shrink-0 whitespace-nowrap">
                                      ⏰ {notif.timestamp}
                                    </div>
                                  </div>

                                  <div className="space-y-1 pl-1">
                                    <h4 className="text-sm font-extrabold text-stone-900">{notif.title}</h4>
                                    <p className="text-xs text-stone-600 leading-relaxed font-normal">{notif.description}</p>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-stone-200/60 text-xs font-medium">
                                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200/80 flex items-center justify-between">
                                      <span className="text-[10px] text-stone-400 uppercase font-bold">Điểm thành thạo DKT</span>
                                      <span className="text-xs font-black text-stone-900 font-mono">{notif.masteryScore ?? 35.5}%</span>
                                    </div>

                                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200/80 flex items-center justify-between">
                                      <span className="text-[10px] text-stone-400 uppercase font-bold">Xác suất AC bài tiếp theo</span>
                                      <span className="text-xs font-black text-emerald-700 font-mono">{notif.acProbability ?? 42.0}%</span>
                                    </div>

                                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200/80 flex items-center justify-between">
                                      <span className="text-[10px] text-stone-400 uppercase font-bold">Mức độ rủi ro</span>
                                      <span className={`text-xs font-black font-mono ${isRisk ? 'text-rose-600' : 'text-stone-700'}`}>
                                        {isRisk ? 'High Risk' : 'Normal'}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-xs font-normal text-amber-900 flex items-start gap-2">
                                    <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                    <span>
                                      <strong>Ghi chú hệ thống:</strong> Hệ thống dựa trên quá trình làm bài và phát hiện các kiến thức còn thiếu đã tự động cá nhân hóa bổ sung các bài tập phù hợp nhằm hỗ trợ học sinh khắc phục lỗ hổng kiến thức.
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between pt-1 text-xs">
                                    <span className="text-[11px] font-bold text-stone-500 flex items-center gap-1">
                                      <Zap className="w-3.5 h-3.5 text-orange-500" />
                                      <span>{notif.actionRecommendation || 'Khuyến nghị: Theo dõi tiến độ học sinh.'}</span>
                                    </span>

                                    <button
                                      onClick={() => {
                                        const std = (teacherSubjectProgress?.students || []).find((s: any) => s.sbd === notif.studentSbd || s.name === notif.studentName);
                                        if (std) {
                                          handleOpenStudentDetail(std);
                                        } else {
                                          setShowProgressModal(true);
                                        }
                                      }}
                                      className="px-3.5 py-1.5 bg-white hover:bg-stone-100 text-stone-800 font-extrabold text-xs rounded-xl border border-stone-200 shadow-2xs transition-all cursor-pointer flex items-center gap-1"
                                    >
                                      <span>Xem chi tiết học viên</span>
                                      <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {subjectDashboardTab === 'activities' && (
                    <div className="space-y-6 animate-fadeIn">
                      {activitySubView === 'oversight' && selectedSubject && (
                        <TeacherOversightPanel
                          groupId={selectedSubject.id}
                          groupName={selectedSubject.name}
                          onViewRawStream={() => {
                            setActivitySubView('audit_log');
                            if (selectedSubject && teacherActivities.length === 0) {
                              setLoadingActivities(true);
                              personalizationService
                                .getTeacherClassActivities(selectedSubject.id)
                                .then((res) => setTeacherActivities(res.activities || []))
                                .finally(() => setLoadingActivities(false));
                            }
                          }}
                        />
                      )}

                      {activitySubView === 'audit_log' && (
                        <div className="space-y-6">
                          <div className="flex items-center justify-between border-b border-stone-200 pb-3 flex-wrap gap-3">
                            <div>
                              <h3 className="text-base font-extrabold text-stone-900 flex items-center gap-2">
                                <Sparkles className="w-5 h-5 text-purple-500" />
                                <span>Nhật Ký Hoạt Động Lớp Học (Class Activity Audit Log)</span>
                              </h3>
                              <p className="text-xs text-stone-500 font-medium mt-0.5">
                                Theo dõi chi tiết theo dòng thời gian toàn bộ các bài nộp, lượt bài bổ sung từ AI, lượt thử thách và phán đoán rủi ro trong lớp.
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => setActivitySubView('oversight')}
                                className="px-3.5 py-1.5 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <ShieldAlert className="w-3.5 h-3.5 text-blue-600" />
                                <span>Quay lại Không gian Quản lý</span>
                              </button>

                              <button
                                onClick={() => {
                                  if (selectedSubject) {
                                    setLoadingActivities(true);
                                    personalizationService
                                      .getTeacherClassActivities(selectedSubject.id)
                                      .then((res) => setTeacherActivities(res.activities || []))
                                      .finally(() => setLoadingActivities(false));
                                  }
                                }}
                                className="px-3.5 py-1.5 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 text-stone-500 ${loadingActivities ? 'animate-spin' : ''}`} />
                                <span>Tải lại hoạt động</span>
                              </button>
                            </div>
                          </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-stone-200">
                        <div className="relative flex-1 max-w-md">
                          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Lọc hoạt động theo tên sinh viên, SBD, bài tập..."
                            value={activitySearch}
                            onChange={(e) => {
                              setActivitySearch(e.target.value);
                              setActivityCurrentPage(1);
                            }}
                            className="w-full pl-9 pr-8 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                          />
                          {activitySearch && (
                            <button onClick={() => setActivitySearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            onClick={() => { setActivityFilterType('ALL'); setActivityCurrentPage(1); }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              activityFilterType === 'ALL' ? 'bg-stone-900 text-white shadow-2xs' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            🌐 Tất cả
                          </button>
                          <button
                            onClick={() => { setActivityFilterType('SUBMISSION'); setActivityCurrentPage(1); }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              activityFilterType === 'SUBMISSION' ? 'bg-blue-600 text-white shadow-2xs' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            💻 Các bài nộp
                          </button>
                          <button
                            onClick={() => { setActivityFilterType('AI_INSERTION'); setActivityCurrentPage(1); }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              activityFilterType === 'AI_INSERTION' ? 'bg-purple-600 text-white shadow-2xs' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            🤖 Các bài chèn (AI)
                          </button>
                          <button
                            onClick={() => { setActivityFilterType('RISK_ALERT'); setActivityCurrentPage(1); }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                              activityFilterType === 'RISK_ALERT' ? 'bg-rose-600 text-white shadow-2xs' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                            }`}
                          >
                            🚨 Cảnh báo rủi ro
                          </button>
                        </div>
                      </div>

                      {loadingActivities ? (
                        <div className="p-12 text-center text-xs text-stone-400 font-bold bg-white rounded-2xl border border-stone-200">
                          Đang tải nhật ký hoạt động lớp học...
                        </div>
                      ) : (() => {
                        let filteredActs = teacherActivities.filter((act) => {
                          if (activityFilterType !== 'ALL' && act.activityType !== activityFilterType) return false;
                          if (activitySearch.trim()) {
                            const q = activitySearch.toLowerCase();
                            const matchName = (act.studentName || '').toLowerCase().includes(q);
                            const matchSbd = (act.studentSbd || '').toLowerCase().includes(q);
                            const matchTitle = (act.title || '').toLowerCase().includes(q);
                            const matchProb = (act.problemTitle || '').toLowerCase().includes(q);
                            return matchName || matchSbd || matchTitle || matchProb;
                          }
                          return true;
                        });

                        const totalItems = filteredActs.length;
                        const totalPages = Math.max(1, Math.ceil(totalItems / ACTIVITY_PAGE_SIZE));
                        const safePage = Math.min(Math.max(1, activityCurrentPage), totalPages);
                        const startIndex = (safePage - 1) * ACTIVITY_PAGE_SIZE;
                        const pagedActs = filteredActs.slice(startIndex, startIndex + ACTIVITY_PAGE_SIZE);

                        if (totalItems === 0) {
                          return (
                            <div className="p-12 text-center bg-white border border-dashed border-stone-200 rounded-3xl space-y-3">
                              <Clock className="w-8 h-8 text-stone-300 mx-auto" />
                              <p className="text-xs font-bold text-stone-700">Chưa có nhật ký hoạt động nào phù hợp.</p>
                              <p className="text-[11px] text-stone-400">Tất cả các lần nộp bài, các bài chèn tự động và thông báo rủi ro sẽ được ghi lại chi tiết theo thời gian thực.</p>
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-4">
                            <div className="divide-y divide-stone-200 border border-stone-200 rounded-2xl bg-white overflow-hidden shadow-2xs">
                              {pagedActs.map((act) => {
                                const isSub = act.activityType === 'SUBMISSION';
                                const isAi = act.activityType === 'AI_INSERTION';
                                const isRisk = act.activityType === 'RISK_ALERT';

                                return (
                                  <div key={act.id} className="p-4 hover:bg-stone-50/80 transition-colors space-y-2">
                                    <div className="flex items-start justify-between gap-4">
                                      <div className="flex items-center gap-2.5 flex-wrap">
                                        <span className="font-extrabold text-xs text-stone-900">
                                          Sinh viên: <strong className="text-orange-600">{act.studentName}</strong> <span className="font-mono text-stone-500">({act.studentSbd})</span>
                                        </span>

                                        <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded-md font-mono border ${
                                          isSub ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                          isAi ? 'bg-purple-50 text-purple-700 border-purple-200' :
                                          isRisk ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                          'bg-amber-50 text-amber-800 border-amber-200'
                                        }`}>
                                          {isSub ? '💻 BÀI NỘP' : isAi ? '🤖 BÀI CHÈN AI' : isRisk ? '🚨 CẢNH BÁO' : '🏆 THỬ THÁCH'}
                                        </span>
                                      </div>

                                      <span className="text-[11px] font-mono font-extrabold text-stone-500 bg-stone-100 px-2.5 py-0.5 rounded-lg border border-stone-200 shrink-0">
                                        ⏰ {act.timestamp}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-4">
                                      <div className="space-y-1">
                                        <h4 className="text-xs font-black text-stone-900 flex items-center gap-1.5">
                                          <span>{act.title}</span>
                                        </h4>
                                        <p className="text-xs text-stone-600 font-normal">{act.description}</p>
                                      </div>

                                      {(() => {
                                        const getVietnameseVerdictLabel = (verdict?: string, status?: string, riskVal?: number) => {
                                          if (!verdict) return status === 'SUCCESS' ? 'ĐÃ HOÀN THÀNH' : 'ĐANG THỰC HIỆN';
                                          const v = String(verdict).toUpperCase();
                                          if (v === 'HIGH_RISK') return `RỦI RO CAO (${riskVal ?? 50}% rủi ro)`;
                                          if (v === 'MEDIUM_RISK') return `RỦI RO TRUNG BÌNH (${riskVal ?? 30}% rủi ro)`;
                                          if (v === 'SOLVED' || v === 'COMPLETED') return 'ĐÃ HOÀN THÀNH';
                                          if (v === 'IN_PROGRESS' || v === 'PENDING') return 'ĐANG THỰC HIỆN';
                                          if (v === 'ACCEPTED' || v === 'AC') return 'ĐÃ ĐẠT (ACCEPTED)';
                                          if (v === 'COMPILATION_ERROR' || v === 'CE') return 'LỖI BIÊN DỊCH';
                                          if (v === 'WRONG_ANSWER' || v === 'WA') return 'KẾT QUẢ SAI';
                                          if (v === 'TIME_LIMIT_EXCEEDED' || v === 'TLE') return 'QUÁ THỜI GIAN';
                                          if (v === 'PASSED') return 'ĐÃ VƯỢT QUA';
                                          if (v === 'FAILED') return 'CHƯA ĐẠT';
                                          return verdict;
                                        };
                                        const label = getVietnameseVerdictLabel(act.verdict, act.status, act.riskPercent || act.score);

                                        return (
                                          <div className="flex items-center gap-2 shrink-0">
                                            {isRisk || act.verdict === 'HIGH_RISK' || act.verdict === 'MEDIUM_RISK' ? (
                                              <span className="px-2.5 py-1 bg-rose-100 text-rose-800 text-[10px] font-black rounded-lg border border-rose-200">
                                                🚨 {label}
                                              </span>
                                            ) : (
                                              <>
                                                {act.status === 'SUCCESS' && (
                                                  <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-[10px] font-black rounded-lg border border-emerald-200">
                                                    {label} ({act.score}đ)
                                                  </span>
                                                )}
                                                {act.status === 'DANGER' && (
                                                  <span className="px-2.5 py-1 bg-rose-100 text-rose-800 text-[10px] font-black rounded-lg border border-rose-200">
                                                    {label} ({act.score}đ)
                                                  </span>
                                                )}
                                                {act.status === 'WARNING' && (
                                                  <span className="px-2.5 py-1 bg-purple-100 text-purple-800 text-[10px] font-black rounded-lg border border-purple-200">
                                                    {label}
                                                  </span>
                                                )}
                                                {act.status === 'INFO' && (
                                                  <span className="px-2.5 py-1 bg-amber-100 text-amber-900 text-[10px] font-black rounded-lg border border-amber-200">
                                                    {label}
                                                  </span>
                                                )}
                                              </>
                                            )}

                                            {(act.code || act.activityType === 'SUBMISSION') && (
                                              <button
                                                onClick={() => {
                                                  const probId = act.problemId || 'prob_default';
                                                  const stdId = act.studentId || 'std_default';
                                                  setSelectedSubmissionProblem({ id: probId, title: act.problemTitle || 'Bài tập thực hành' });
                                                  setSelectedStudentDetail({ id: stdId, name: act.studentName, sbd: act.studentSbd });
                                                  setSelectedSessionDetail(act);

                                                  const initialSub = {
                                                    id: act.id,
                                                    createdAt: act.createdAt,
                                                    language: act.language || 'cpp',
                                                    code: act.code || '// Học sinh đã tham gia thực hành phiên bài tập này trên IDE',
                                                    result: {
                                                      verdict: act.verdict || 'COMPLETED',
                                                      score: act.score ?? 0,
                                                      runtimeMs: act.runtimeMs || 0,
                                                      passedCases: act.passedCases,
                                                      totalCases: act.totalCases,
                                                      detailedLogs: act.detailedLogs,
                                                    }
                                                  };

                                                  setMatchedSessionSubmissionsList([initialSub]);
                                                  setAllStudentSubmissionsList([initialSub]);
                                                  setShowSubmissionHistoryModal(true);

                                                  if (act.problemId && act.studentId) {
                                                    handleViewSessionSubmissions({ id: act.problemId, title: act.problemTitle }, act.studentId);
                                                  }
                                                }}
                                                className="px-2.5 py-1 bg-stone-100 hover:bg-orange-100 text-stone-700 hover:text-orange-800 rounded-lg text-[10px] font-bold border border-stone-200 transition-colors cursor-pointer"
                                              >
                                                Xem mã nguồn
                                              </button>
                                            )}
                                          </div>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {totalPages > 1 && (
                              <div className="px-4 py-3 bg-white border border-stone-200 rounded-2xl flex items-center justify-between text-xs font-bold text-stone-600">
                                <div>
                                  <span>Hiển thị </span>
                                  <span className="font-mono text-stone-900">{startIndex + 1} - {Math.min(startIndex + ACTIVITY_PAGE_SIZE, totalItems)}</span>
                                  <span> trên tổng số </span>
                                  <span className="font-mono text-stone-900">{totalItems}</span>
                                  <span> hoạt động</span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    disabled={safePage <= 1}
                                    onClick={() => setActivityCurrentPage((p) => Math.max(1, p - 1))}
                                    className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                  >
                                    <ChevronLeft className="w-4 h-4 text-stone-600" />
                                  </button>

                                  {getPaginationRange(safePage, totalPages).map((p, idx) => {
                                    if (typeof p === 'string') {
                                      return (
                                        <span key={`ellipsis-act-${idx}`} className="w-7 h-7 flex items-center justify-center text-xs font-mono font-bold text-stone-400">
                                          ...
                                        </span>
                                      );
                                    }
                                    return (
                                      <button
                                        key={p}
                                        onClick={() => setActivityCurrentPage(p)}
                                        className={`w-7 h-7 rounded-lg text-xs font-mono font-extrabold transition-all cursor-pointer ${
                                          p === safePage ? 'bg-stone-900 text-white shadow-2xs' : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
                                        }`}
                                      >
                                        {p}
                                      </button>
                                    );
                                  })}

                                  <button
                                    disabled={safePage >= totalPages}
                                    onClick={() => setActivityCurrentPage((p) => Math.min(totalPages, p + 1))}
                                    className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                  >
                                    <ChevronRight className="w-4 h-4 text-stone-600" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                        </div>
                      )}
                    </div>
                  )}

                {subjectDashboardTab === 'leaderboard' && !selectedLesson && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-150 pb-4">
                        <div>
                          <h2 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                            <Trophy className="w-4 h-4 text-amber-500" />
                            <span>Bảng Xếp Hạng Lớp Học</span>
                          </h2>
                          <p className="text-xs text-stone-500 font-normal mt-0.5">
                            Thống kê & xếp hạng theo bài học hoàn thành, bài giải và số lần AC.
                          </p>
                        </div>

                        <div className="relative w-full sm:w-60">
                          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Tìm học viên..."
                            value={leaderboardSearchQuery}
                            onChange={(e) => setLeaderboardSearchQuery(e.target.value)}
                            className="w-full pl-8 pr-7 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                          {leaderboardSearchQuery && (
                            <button onClick={() => setLeaderboardSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600">
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {(() => {
                        const rawStudents = teacherSubjectProgress?.students || dashboardAnalyticsData?.students || [];
                        const rawProgresses = teacherSubjectProgress?.progresses || [];
                        const totalLessonsCount = (teacherSubjectProgress?.lessons || []).length;

                        const leaderboardData = rawStudents.map((std: any) => {
                          const stdProgresses = rawProgresses.filter((p: any) => p.studentId === std.id);
                          const completedLessons = stdProgresses.filter((p: any) => p.isCompleted).length;

                          let solvedProblems = 0;
                          stdProgresses.forEach((p: any) => {
                            solvedProblems += p.solvedProblems || 0;
                          });

                          const stdActs = teacherActivities.filter((a: any) => a.studentId === std.id || a.studentSbd === std.sbd);
                          const acSubmissions = stdActs.filter((a: any) => a.status === 'SUCCESS' || a.verdict === 'ACCEPTED' || a.verdict === 'AC').length;
                          const totalScore = stdActs.reduce((acc: number, a: any) => acc + (a.score || 0), 0);

                          return {
                            id: std.id,
                            name: std.name || 'Học sinh',
                            sbd: std.sbd || '---',
                            email: std.email || '---',
                            completedLessons,
                            solvedProblems,
                            acSubmissions,
                            totalScore,
                          };
                        });

                        leaderboardData.sort((a: any, b: any) => {
                          if (b.completedLessons !== a.completedLessons) return b.completedLessons - a.completedLessons;
                          if (b.solvedProblems !== a.solvedProblems) return b.solvedProblems - a.solvedProblems;
                          if (b.acSubmissions !== a.acSubmissions) return b.acSubmissions - a.acSubmissions;
                          return b.totalScore - a.totalScore;
                        });

                        const filtered = leaderboardData.filter((item: any) => {
                          if (!leaderboardSearchQuery.trim()) return true;
                          const q = leaderboardSearchQuery.toLowerCase();
                          return item.name.toLowerCase().includes(q) || item.sbd.toLowerCase().includes(q);
                        });

                        if (filtered.length === 0) {
                          return (
                            <div className="p-8 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200 text-xs text-stone-400 space-y-1">
                              <p className="font-bold text-stone-600">Chưa có dữ liệu bảng xếp hạng.</p>
                            </div>
                          );
                        }

                        return (
                          <div className="border border-stone-200 rounded-xl overflow-hidden bg-white divide-y divide-stone-150">
                            <div className="grid grid-cols-12 gap-3 px-4 py-2.5 bg-stone-50 text-[11px] font-bold text-stone-500 uppercase">
                              <div className="col-span-1 text-center">Thứ hạng</div>
                              <div className="col-span-4">Học viên</div>
                              <div className="col-span-2 text-center">Bài học xong</div>
                              <div className="col-span-2 text-center">Bài tập đã giải</div>
                              <div className="col-span-2 text-center">Số lần AC</div>
                              <div className="col-span-1 text-right">Điểm</div>
                            </div>

                            {filtered.map((item: any, idx: number) => {
                              const rank = idx + 1;
                              const isTop1 = rank === 1;
                              const isTop2 = rank === 2;
                              const isTop3 = rank === 3;

                              return (
                                <div key={item.id} className="grid grid-cols-12 gap-3 px-4 py-3 items-center hover:bg-stone-50 transition-colors text-xs">
                                  <div className="col-span-1 text-center font-mono font-bold text-stone-700">
                                    {rank}
                                  </div>

                                  <div className="col-span-4 min-w-0">
                                    <div className="font-bold text-stone-900 truncate flex items-center gap-1.5">
                                      <span>{item.name}</span>
                                      <span className="font-mono text-[10px] px-1.5 py-0.2 bg-stone-100 text-stone-600 rounded border border-stone-200">{item.sbd}</span>
                                    </div>
                                    <div className="text-[11px] text-stone-400 truncate">{item.email}</div>
                                  </div>

                                  <div className="col-span-2 text-center font-mono font-bold text-stone-700">
                                    {item.completedLessons}{totalLessonsCount > 0 ? `/${totalLessonsCount}` : ''} bài
                                  </div>

                                  <div className="col-span-2 text-center font-mono font-bold text-stone-700">
                                    {item.solvedProblems} bài
                                  </div>

                                  <div className="col-span-2 text-center font-mono font-bold text-emerald-600">
                                    {item.acSubmissions} lần AC
                                  </div>

                                  <div className="col-span-1 text-right font-mono font-bold text-stone-900">
                                    {item.totalScore.toLocaleString()}đ
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {subjectDashboardTab === 'students' && !selectedLesson && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-150 pb-4">
                        <div>
                          <h2 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                            <Users className="w-4 h-4 text-emerald-600" />
                            <span>Danh Sách Thành Viên Lớp Học</span>
                          </h2>
                          <p className="text-xs text-stone-500 font-normal mt-0.5">
                            Danh sách tất cả sinh viên được ghi danh trong môn học.
                          </p>
                        </div>

                        <div className="relative w-full sm:w-60">
                          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Tìm sinh viên..."
                            value={membersSearchQuery}
                            onChange={(e) => setMembersSearchQuery(e.target.value)}
                            className="w-full pl-8 pr-7 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                          />
                          {membersSearchQuery && (
                            <button onClick={() => setMembersSearchQuery('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600">
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {(() => {
                        const rawStudents = teacherSubjectProgress?.students || dashboardAnalyticsData?.students || [];
                        const rawProgresses = teacherSubjectProgress?.progresses || [];
                        const totalLessonsCount = (teacherSubjectProgress?.lessons || []).length;

                        const filtered = rawStudents.filter((std: any) => {
                          if (!membersSearchQuery.trim()) return true;
                          const q = membersSearchQuery.toLowerCase();
                          const name = (std.name || '').toLowerCase();
                          const sbd = (std.sbd || '').toLowerCase();
                          const email = (std.email || '').toLowerCase();
                          return name.includes(q) || sbd.includes(q) || email.includes(q);
                        });

                        if (filtered.length === 0) {
                          return (
                            <div className="p-8 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200 text-xs text-stone-400">
                              Chưa có thành viên nào trong danh sách.
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-3">
                            <div className="text-xs font-bold text-stone-500 px-1">
                              Tổng số: <strong className="text-stone-900">{filtered.length}</strong> sinh viên
                            </div>

                            <div className="border border-stone-200 rounded-xl overflow-hidden bg-white divide-y divide-stone-150">
                              <div className="grid grid-cols-12 gap-3 px-4 py-2.5 bg-stone-50 text-[11px] font-bold text-stone-500 uppercase">
                                <div className="col-span-1 text-center">STT</div>
                                <div className="col-span-5">Thông tin sinh viên</div>
                                <div className="col-span-3 text-center">Tiến độ bài học</div>
                                <div className="col-span-3 text-right">Trạng thái</div>
                              </div>

                              {filtered.map((std: any, idx: number) => {
                                const stdProgresses = rawProgresses.filter((p: any) => p.studentId === std.id);
                                const completedCount = stdProgresses.filter((p: any) => p.isCompleted).length;
                                const completionPct = totalLessonsCount > 0 ? Math.round((completedCount / totalLessonsCount) * 100) : 0;

                                return (
                                  <div key={std.id} className="grid grid-cols-12 gap-3 px-4 py-3 items-center hover:bg-stone-50 transition-colors text-xs">
                                    <div className="col-span-1 text-center font-mono font-bold text-stone-400">
                                      {idx + 1}
                                    </div>

                                    <div className="col-span-5 min-w-0">
                                      <div className="font-bold text-stone-900 truncate flex items-center gap-1.5">
                                        <span>{std.name || 'Học sinh'}</span>
                                        <span className="font-mono text-[10px] px-1.5 py-0.2 bg-stone-100 text-stone-600 rounded border border-stone-200">{std.sbd || '---'}</span>
                                      </div>
                                      <div className="text-[11px] text-stone-400 truncate">{std.email || std.username || '---'}</div>
                                    </div>

                                    <div className="col-span-3 space-y-1 text-center">
                                      <div className="flex items-center justify-between text-[11px] font-mono font-bold text-stone-600">
                                        <span>Hoàn thành:</span>
                                        <span>{completedCount}/{totalLessonsCount} bài ({completionPct}%)</span>
                                      </div>
                                      <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden border border-stone-200">
                                        <div
                                          className="h-full bg-emerald-500 rounded-full transition-all"
                                          style={{ width: `${completionPct}%` }}
                                        />
                                      </div>
                                    </div>

                                    <div className="col-span-3 flex items-center justify-end gap-2">
                                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-bold">
                                        Đã cấp quyền
                                      </span>

                                      <button
                                        onClick={() => setShowProgressModal(true)}
                                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                      >
                                        Chi tiết
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {subjectDashboardTab === 'tool_management' && !selectedLesson && selectedSubject && (
                  <TeacherToolManagementTab subject={selectedSubject} />
                )}
              </div>
            )}
            </div>
          </section>
        </div>
      )}
    </main>

      {showSubjectModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 border border-stone-200">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <h3 className="font-extrabold text-stone-900 text-sm">
                {editingSubject ? 'CHỈNH SỬA MÔN HỌC' : 'TẠO MÔN HỌC MỚI'}
              </h3>
              <button onClick={() => setShowSubjectModal(false)} className="p-1 text-stone-400 hover:text-stone-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubject} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Mã Môn Học (CODE) *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: SQL, WEB_FE, DSA"
                  value={subjCode}
                  onChange={(e) => setSubjCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs font-mono font-bold uppercase focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Tên Môn Học *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Cơ sở dữ liệu SQL"
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs font-bold focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Mô Tả Môn Học</label>
                <textarea
                  rows={3}
                  placeholder="Mô tả nội dung học phần..."
                  value={subjDesc}
                  onChange={(e) => setSubjDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs outline-none focus:border-orange-500 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowSubjectModal(false)}
                  className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-xs"
                >
                  Lưu Môn Học
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showTopicModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 border border-stone-200">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <h3 className="font-extrabold text-stone-900 text-sm">
                {editingTopic ? 'CHỈNH SỬA CHƯƠNG' : 'TẠO CHƯƠNG MỚI'}
              </h3>
              <button onClick={() => setShowTopicModal(false)} className="p-1 text-stone-400 hover:text-stone-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTopic} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Tên Chương *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Chương 1: Truy vấn SELECT & Lọc WHERE"
                  value={topicName}
                  onChange={(e) => setTopicName(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs font-bold focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Mô Tả Chương</label>
                <textarea
                  rows={3}
                  placeholder="Mô tả nội dung kiến thức trong chương..."
                  value={topicDesc}
                  onChange={(e) => setTopicDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs outline-none focus:border-orange-500 resize-none"
                />
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-stone-200">
                {editingTopic ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowTopicModal(false);
                      handleDeleteTopic(editingTopic.id);
                    }}
                    className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs rounded-xl border border-red-200 cursor-pointer flex items-center gap-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa Chương</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTopicModal(false)}
                    className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-xs"
                  >
                    Lưu Chương
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {showProblemModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-stone-200">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <h3 className="font-extrabold text-stone-900 text-base flex items-center gap-2">
                <Code2 className="w-5 h-5 text-orange-600" />
                <span>{editingProblem ? 'CHỈNH SỬA BÀI TẬP' : 'TẠO BÀI TẬP MỚI KHÓA HỌC'}</span>
              </h3>
              <button onClick={() => setShowProblemModal(false)} className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProblem} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Loại Bài Tập *</label>
                <select
                  value={probProblemType}
                  onChange={(e) => setProbProblemType(e.target.value as any)}
                  className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-bold outline-none cursor-pointer bg-orange-50/50 text-orange-950 focus:border-orange-500 shadow-2xs"
                >
                  <option value="ALGORITHM">💻 Lập trình Thuật toán (DSA / C++ / Python / Java)</option>
                  <option value="SQL">🗄️ Cơ sở dữ liệu - SQL Query (SQLite Sandbox)</option>
                  <option value="WEB_FRONTEND">🌐 Web Frontend (Live Preview & AI Judge)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Gán Nhãn Kỹ Năng / Concept DKT (Dành cho AI Agent & LightGBM) *</span>
                </label>
                <select
                  value={probSubtopic}
                  onChange={(e) => setProbSubtopic(e.target.value)}
                  className="w-full px-3.5 py-2 border border-indigo-200 rounded-xl text-xs font-bold outline-none cursor-pointer bg-indigo-50/40 text-indigo-950 focus:border-indigo-500 shadow-2xs"
                >
                  <option value="">-- Chọn Nhãn Kỹ Năng DKT cho Bài Tập --</option>
                  {DKT_SKILL_TAGS.map((tag) => (
                    <option key={tag.id} value={tag.id}>{tag.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Tên Bài Tập *</label>
                <input
                  type="text"
                  required
                  placeholder={
                    probProblemType === 'ALGORITHM'
                      ? 'Ví dụ: Tính tổng N số nguyên dương'
                      : probProblemType === 'SQL'
                      ? 'Ví dụ: Truy vấn danh sách sinh viên đạt học bổng'
                      : 'Ví dụ: Thiết kế thẻ thông tin người dùng với HTML & CSS'
                  }
                  value={probTitle}
                  onChange={(e) => setProbTitle(e.target.value)}
                  className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-bold focus:border-orange-500 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1.5">Mô Tả & Yêu Cầu Đề Bài *</label>

                <div className="space-y-2.5 p-3 bg-stone-50 rounded-xl border border-stone-200">
                  <div>
                    <label className="text-[11px] font-bold text-stone-700 block mb-1">1. Yêu cầu đề bài *</label>
                    <textarea
                      required
                      rows={2}
                      placeholder={
                        probProblemType === 'ALGORITHM'
                          ? 'Ví dụ: Viết chương trình nhập vào số nguyên N và tính tổng S = 1 + 2 + ... + N.'
                          : probProblemType === 'SQL'
                          ? 'Ví dụ: Viết câu lệnh SQL để lấy danh sách tất cả sinh viên có điểm lớn hơn hoặc bằng 8.0.'
                          : 'Ví dụ: Tạo thẻ H1 có id="main-title" chứa nội dung "Hello Web" và màu chữ màu đỏ.'
                      }
                      value={probRequirement}
                      onChange={(e) => setProbRequirement(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs outline-none bg-white font-medium focus:border-orange-500"
                    />
                  </div>

                  {probProblemType === 'SQL' && (
                    <div>
                      <label className="text-[11px] font-bold text-stone-700 block mb-1">2. Kết quả cần hiển thị</label>
                      <textarea
                        rows={2}
                        placeholder="Ví dụ: Hiển thị đầy đủ tất cả các cột của bảng Students."
                        value={probExpectedResult}
                        onChange={(e) => setProbExpectedResult(e.target.value)}
                        className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs outline-none bg-white font-medium focus:border-orange-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] font-bold text-stone-700 block mb-1">Ghi chú / Lưu ý (nếu có)</label>
                    <textarea
                      rows={1}
                      placeholder="Ví dụ: Chú ý giới hạn thời gian chạy và bộ nhớ."
                      value={probNotes}
                      onChange={(e) => setProbNotes(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs outline-none bg-white font-medium focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>

              {probProblemType === 'ALGORITHM' && (
                <div className="space-y-3.5 p-4 bg-emerald-50/60 rounded-2xl border border-emerald-200">
                  <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                    <Code2 className="w-4 h-4 text-emerald-600" />
                    CẤU HÌNH BÀI TẬP THUẬT TOÁN (DSA / C++ / PYTHON / JAVA)
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-stone-700 block mb-1">Định dạng Dữ liệu Đầu vào (Input Format)</label>
                      <textarea
                        rows={2}
                        placeholder="Dòng duy nhất chứa số nguyên N (1 <= N <= 10^6)."
                        value={probInputFormat}
                        onChange={(e) => setProbInputFormat(e.target.value)}
                        className="w-full px-3 py-1.5 border border-emerald-300 rounded-xl text-xs bg-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-stone-700 block mb-1">Định dạng Dữ liệu Đầu ra (Output Format)</label>
                      <textarea
                        rows={2}
                        placeholder="In ra một số nguyên duy nhất là tổng tính được."
                        value={probOutputFormat}
                        onChange={(e) => setProbOutputFormat(e.target.value)}
                        className="w-full px-3 py-1.5 border border-emerald-300 rounded-xl text-xs bg-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-stone-700 block mb-1">Ví dụ Input Mẫu (Sample Input)</label>
                      <textarea
                        rows={2}
                        placeholder="5"
                        value={probSampleInput}
                        onChange={(e) => setProbSampleInput(e.target.value)}
                        className="w-full px-3 py-1.5 border border-emerald-300 rounded-xl text-xs font-mono bg-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-stone-700 block mb-1">Ví dụ Output Mẫu (Sample Output)</label>
                      <textarea
                        rows={2}
                        placeholder="15"
                        value={probSampleOutput}
                        onChange={(e) => setProbSampleOutput(e.target.value)}
                        className="w-full px-3 py-1.5 border border-emerald-300 rounded-xl text-xs font-mono bg-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-emerald-200">
                    <div>
                      <label className="text-[11px] font-bold text-stone-700 block mb-1">Giới hạn thời gian (Time Limit ms)</label>
                      <input
                        type="number"
                        value={probTime}
                        onChange={(e) => setProbTime(Number(e.target.value))}
                        className="w-full px-3 py-1.5 border border-emerald-300 rounded-xl text-xs font-mono font-bold bg-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-stone-700 block mb-1">Giới hạn bộ nhớ (Memory Limit MB)</label>
                      <input
                        type="number"
                        value={probMem}
                        onChange={(e) => setProbMem(Number(e.target.value))}
                        className="w-full px-3 py-1.5 border border-emerald-300 rounded-xl text-xs font-mono font-bold bg-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-900">Danh sách Test Cases Ẩn ({probTestCases.length})</span>
                      <button
                        type="button"
                        onClick={() =>
                          setProbTestCases((prev) => [
                            ...prev,
                            { input: '', output: '', points: 1 }
                          ])
                        }
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg transition-colors cursor-pointer"
                      >
                        + Thêm Test Case
                      </button>
                    </div>

                    {probTestCases.map((tc, idx) => (
                      <div key={idx} className="p-2.5 bg-white border border-emerald-300 rounded-xl space-y-2 text-xs">
                        <div className="flex items-center justify-between text-[11px] font-bold text-stone-600">
                          <span>Test Case #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => setProbTestCases((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-600 hover:underline cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Input test case..."
                            value={tc.input}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProbTestCases((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, input: val } : item))
                              );
                            }}
                            className="px-2 py-1 border border-stone-200 rounded-lg text-xs font-mono"
                          />
                          <input
                            type="text"
                            placeholder="Expected Output..."
                            value={tc.output}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProbTestCases((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, output: val } : item))
                              );
                            }}
                            className="px-2 py-1 border border-stone-200 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {probProblemType === 'SQL' && (
                <div className="space-y-3 p-3.5 bg-blue-50/60 rounded-xl border border-blue-200">
                  <span className="text-xs font-bold text-blue-800 flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-blue-600" />
                    CẤU HÌNH BÀI TẬP SQL
                  </span>

                  <div>
                    <label className="text-[11px] font-bold text-stone-700 block mb-1">Script Khởi Tạo Bảng & Dữ Liệu Test (SQLite SQL)</label>
                    <textarea
                      rows={4}
                      placeholder="CREATE TABLE Students (id INT, name TEXT, score REAL);..."
                      value={probSqlInitScript}
                      onChange={(e) => setProbSqlInitScript(e.target.value)}
                      className="w-full px-3 py-2 border border-blue-300 rounded-xl text-xs font-mono bg-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-stone-700 block mb-1">Câu Lệnh Đáp Án Chuẩn (Solution Query)</label>
                    <textarea
                      rows={2}
                      placeholder="SELECT * FROM Students WHERE score >= 8.0;"
                      value={probSqlSolutionQuery}
                      onChange={(e) => setProbSqlSolutionQuery(e.target.value)}
                      className="w-full px-3 py-2 border border-blue-300 rounded-xl text-xs font-mono bg-white outline-none"
                    />
                  </div>
                </div>
              )}

              {probProblemType === 'WEB_FRONTEND' && (
                <div className="space-y-3 p-3.5 bg-purple-50/60 rounded-xl border border-purple-200">
                  <span className="text-xs font-bold text-purple-800 flex items-center gap-1.5">
                    <Layout className="w-4 h-4 text-purple-600" />
                    CẤU HÌNH WEB FRONTEND
                  </span>
                  <div>
                    <label className="text-[11px] font-bold text-stone-700 block mb-1">Mẫu Code Ban Đầu (Template Code)</label>
                    <textarea
                      rows={4}
                      placeholder="<!DOCTYPE html><html>...</html>"
                      value={probWebTemplateCode}
                      onChange={(e) => setProbWebTemplateCode(e.target.value)}
                      className="w-full px-3 py-2 border border-purple-300 rounded-xl text-xs font-mono bg-white outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProblemModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Lưu Bài Tập
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showExamBuilderModal && selectedTopic && selectedSubject && (
        <ChapterExamBuilderModal
          topic={selectedTopic}
          subject={selectedSubject}
          subjectProblems={subjectProblems}
          isOpen={showExamBuilderModal}
          onClose={() => setShowExamBuilderModal(false)}
          onSaveExam={handleSaveExamModal}
        />
      )}

      {showProgressModal && selectedSubject && (
        <StudentProgressModal
          subject={selectedSubject}
          initialLessonId={selectedLesson?.id}
          onClose={() => setShowProgressModal(false)}
        />
      )}

      {showPersonalizationModal && selectedLesson && (
        <TeacherLessonPersonalizationModal
          lessonId={selectedLesson.id}
          lessonTitle={selectedLesson.title}
          isOpen={showPersonalizationModal}
          onClose={() => setShowPersonalizationModal(false)}
        />
      )}

      {showStudentDetailModal && selectedStudentDetail && selectedSubject && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-stone-200">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/80 shrink-0">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center font-black text-xl shadow-md">
                  {selectedStudentDetail.name ? selectedStudentDetail.name.charAt(0).toUpperCase() : 'S'}
                </div>
                <div>
                  <h2 className="text-base font-black text-stone-900 flex items-center gap-2">
                    <span>{selectedStudentDetail.name}</span>
                    {selectedStudentDetail.sbd && (
                      <span className="px-2.5 py-0.5 bg-orange-100 text-orange-800 text-[11px] font-mono font-bold rounded-lg border border-orange-200">
                        SBD: {selectedStudentDetail.sbd}
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-stone-500 font-medium flex items-center gap-2 mt-0.5">
                    <span>Học phần: <strong>{selectedSubject.name}</strong> ({selectedSubject.code})</span>
                    <span className="text-stone-300">•</span>
                    <span className="text-stone-400 font-mono">{selectedStudentDetail.email || selectedStudentDetail.username}</span>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowStudentDetailModal(false)}
                className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 pt-3 bg-white border-b border-stone-200 flex items-center gap-2 shrink-0">
              <button
                onClick={() => setStudentModalTab('lessons')}
                className={`px-4 py-2.5 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${studentModalTab === 'lessons'
                    ? 'border-orange-600 text-orange-700 bg-orange-50/60'
                    : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>1. Tiến Độ Tất Cả Bài Học</span>
              </button>

              <button
                onClick={() => setStudentModalTab('exercises')}
                className={`px-4 py-2.5 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${studentModalTab === 'exercises'
                    ? 'border-orange-600 text-orange-700 bg-orange-50/60'
                    : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
              >
                <Code className="w-4 h-4" />
                <span>2. Kết Quả Phiên Làm Bài Tập ({studentDetailProblemSessions.length})</span>
              </button>

              <button
                onClick={() => setStudentModalTab('timeline')}
                className={`px-4 py-2.5 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${studentModalTab === 'timeline'
                    ? 'border-orange-600 text-orange-700 bg-orange-50/60'
                    : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
              >
                <Clock className="w-4 h-4" />
                <span>3. Nhật Ký Hành Vi Học Tập</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {(() => {
                const stdProgs = (teacherSubjectProgress?.progresses || []).filter((p: any) => p.studentId === selectedStudentDetail.id);
                const totalL = (selectedSubject.topics || []).reduce((acc, t) => acc + (t.lessons?.length || 0), 0);
                const completedCount = stdProgs.filter((p: any) => p.isCompleted).length;

                let totalVideoSec = 0;
                for (const p of stdProgs) {
                  totalVideoSec += Math.max(p.watchedSeconds || 0, p.maxPositionSeconds || 0);
                }
                const videoMinutes = Math.round(totalVideoSec / 60);
                const pct = totalL > 0 ? Math.round((completedCount / totalL) * 100) : 0;
                const acSessions = studentDetailProblemSessions.filter((s: any) => s.isSolved || s.verdict === 'AC' || s.verdict === 'ACCEPTED').length;

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 bg-orange-50/90 border border-orange-200 rounded-2xl space-y-1">
                      <span className="text-[10px] font-bold text-orange-800 uppercase block">⏱️ Thời gian Video</span>
                      <span className="text-lg font-black text-stone-900 font-mono">{videoMinutes} phút</span>
                      <span className="text-[10px] text-stone-500 block">Tích lũy xem bài giảng</span>
                    </div>

                    <div className="p-3.5 bg-emerald-50/90 border border-emerald-200 rounded-2xl space-y-1">
                      <span className="text-[10px] font-bold text-emerald-800 uppercase block">📚 Tiến độ Bài học</span>
                      <span className="text-lg font-black text-emerald-950 font-mono">{completedCount} / {totalL} bài</span>
                      <span className="text-[10px] text-emerald-700 font-bold block">Đạt {pct}% học phần</span>
                    </div>

                    <div className="p-3.5 bg-purple-50/90 border border-purple-200 rounded-2xl space-y-1">
                      <span className="text-[10px] font-bold text-purple-800 uppercase block">💻 Bài tập đã nộp AC</span>
                      <span className="text-lg font-black text-purple-950 font-mono">{acSessions} / {studentDetailProblemSessions.length} bài</span>
                      <span className="text-[10px] text-purple-700 font-bold block">Tỉ lệ AC: {studentDetailProblemSessions.length > 0 ? Math.round((acSessions / studentDetailProblemSessions.length) * 100) : 0}%</span>
                    </div>

                    <div className="p-3.5 bg-blue-50/90 border border-blue-200 rounded-2xl space-y-1">
                      <span className="text-[10px] font-bold text-blue-800 uppercase block">🔥 Thời gian làm bài</span>
                      <span className="text-lg font-black text-blue-950 font-mono">
                        {Math.round(studentDetailProblemSessions.reduce((acc: number, s: any) => acc + (s.durationSeconds || 0), 0) / 60)} phút
                      </span>
                      <span className="text-[10px] text-blue-700 font-bold block">Tổng thời gian nộp code</span>
                    </div>
                  </div>
                );
              })()}

              {studentModalTab === 'lessons' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-orange-600" />
                      <span>Danh Sách Tất Cả Bài Học & Chi Tiết Tiến Độ Video ({selectedSubject.name})</span>
                    </h3>
                  </div>

                  <div className="space-y-4">
                    {(selectedSubject.topics || []).map((topic, tIdx) => (
                      <div key={topic.id} className="p-4 bg-stone-50/60 border border-stone-200 rounded-2xl space-y-3">
                        <div className="flex items-center gap-2 border-b border-stone-200/80 pb-2">
                          <span className="w-5 h-5 rounded bg-orange-500 text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                            {tIdx + 1}
                          </span>
                          <h4 className="font-extrabold text-xs text-stone-900">{topic.name}</h4>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-stone-200 text-stone-700">
                            {topic.lessons?.length || 0} bài học
                          </span>
                        </div>

                        {topic.lessons && topic.lessons.length > 0 ? (
                          <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl bg-white overflow-hidden">
                            {topic.lessons.map((les, lIdx) => {
                              const prog = (teacherSubjectProgress?.progresses || []).find(
                                (p: any) => p.studentId === selectedStudentDetail.id && p.lessonId === les.id
                              );
                              const dur = prog?.durationSeconds || 0;
                              const maxPos = prog?.maxPositionSeconds || 0;
                              const curPos = prog?.lastPositionSeconds || 0;
                              const effDur = dur > 0 ? dur : 1;
                              const vPct = Math.min(100, Math.round((maxPos / effDur) * 100));

                              const totalProbs = les.problems?.length || prog?.totalProblems || 0;
                              const solvedProbs = prog?.solvedProblems || 0;
                              const isExerciseComp = totalProbs === 0 || solvedProbs >= totalProbs;

                              const hasInteracted = Boolean(
                                prog && (
                                  (prog.watchedSeconds && prog.watchedSeconds > 0) ||
                                  (prog.lastPositionSeconds && prog.lastPositionSeconds > 0) ||
                                  maxPos > 0 || curPos > 0 || dur > 0 ||
                                  prog.lastWatchedAt ||
                                  solvedProbs > 0
                                )
                              );

                              const isVideoComp = !les.videoUrl || vPct >= 80;
                              const isDone = hasInteracted && Boolean(prog?.isCompleted || (isVideoComp && isExerciseComp));

                              return (
                                <div key={les.id} className="p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:bg-stone-50 transition-colors text-xs">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <span className="w-4 h-4 rounded bg-stone-100 text-stone-600 text-[9px] font-mono font-bold flex items-center justify-center shrink-0">
                                        {lIdx + 1}
                                      </span>
                                      <span className="font-bold text-stone-900">{les.title}</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-[10px] text-stone-500 pl-6">
                                      {les.videoUrl ? (
                                        <span className="flex items-center gap-1 text-rose-600 font-semibold">
                                          <Video className="w-3 h-3" />
                                          <span>Video giảng ({Math.floor(dur / 60)} phút)</span>
                                        </span>
                                      ) : (
                                        <span className="text-stone-400">Không có video</span>
                                      )}
                                      {totalProbs > 0 && (
                                        <span className="flex items-center gap-1 text-orange-600 font-semibold">
                                          <Code className="w-3 h-3" />
                                          <span>Bài tập: {solvedProbs} / {totalProbs} đã AC</span>
                                        </span>
                                      )}
                                      {prog?.lastWatchedAt && (
                                        <span className="text-stone-400 font-mono">Lần học gần nhất: {new Date(prog.lastWatchedAt).toLocaleString('vi-VN')}</span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-4 text-right shrink-0 pl-6 sm:pl-0">
                                    <div className="space-y-1 text-center">
                                      <div className="flex items-center gap-1.5">
                                        <div className="w-20 h-2 bg-stone-100 rounded-full overflow-hidden border border-stone-200">
                                          <div
                                            className={`h-full ${isDone ? 'bg-emerald-500' : vPct > 0 ? 'bg-amber-500' : 'bg-stone-300'}`}
                                            style={{ width: `${Math.max(2, vPct)}%` }}
                                          />
                                        </div>
                                        <span className="font-mono font-bold text-[11px] text-stone-700">{vPct}%</span>
                                      </div>
                                      <span className="text-[10px] font-mono text-stone-400 block">
                                        {Math.floor(curPos / 60)}:{Math.floor(curPos % 60).toString().padStart(2, '0')} / {Math.floor(dur / 60)}:{Math.floor(dur % 60).toString().padStart(2, '0')}
                                      </span>
                                    </div>

                                    <div>
                                      {!hasInteracted ? (
                                        <span className="px-2.5 py-1 bg-stone-100 text-stone-500 text-[10px] font-bold rounded-lg border border-stone-200 block">
                                          Chưa học
                                        </span>
                                      ) : isDone ? (
                                        prog?.completedVia === 'CHALLENGE' ? (
                                          <span className="px-2.5 py-1 bg-gradient-to-r from-amber-500 to-orange-600 text-white text-[10px] font-black rounded-lg border border-amber-300 shadow-2xs block">
                                            ✓ Vượt Thử thách
                                          </span>
                                        ) : (
                                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-[10px] font-extrabold rounded-lg border border-emerald-200 block">
                                            ✓ Hoàn thành
                                          </span>
                                        )
                                      ) : (
                                        <span className="px-2.5 py-1 bg-amber-50 text-amber-800 text-[10px] font-bold rounded-lg border border-amber-200 block">
                                          Đang học ({vPct}%)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="p-3 text-center text-xs text-stone-400 italic">Chương này chưa có bài học nào.</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {studentModalTab === 'exercises' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-purple-600" />
                      <span>Nhật Ký & Kết Quả Phiên Làm Bài Tập Thực Hành ({studentDetailProblemSessions.length} phiên)</span>
                    </h3>
                  </div>

                  {loadingStudentDetailSessions ? (
                    <div className="p-8 text-center text-xs text-stone-400">Đang tải lịch sử phiên làm bài...</div>
                  ) : studentDetailProblemSessions.length > 0 ? (
                    <div className="border border-stone-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-stone-100/80 text-stone-700 font-extrabold border-b border-stone-200">
                            <th className="py-3 px-4">Tên bài tập</th>
                            <th className="py-3 px-4 text-center">Bắt đầu — Kết thúc</th>
                            <th className="py-3 px-4 text-center">Thời gian làm bài</th>
                            <th className="py-3 px-4 text-center">Kết quả nộp bài</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-200 bg-white font-medium">
                          {studentDetailProblemSessions.map((sess: any) => {
                            const hasSubmissionResult = Boolean(
                              sess.verdict &&
                              sess.verdict.trim().length > 0 &&
                              sess.verdict !== 'Chưa nộp'
                            );
                            const isAC = hasSubmissionResult && (sess.isSolved || sess.verdict === 'ACCEPTED' || sess.verdict === 'AC');
                            const isDoing = !sess.endTime && !hasSubmissionResult;
                            const durMin = Math.floor((sess.durationSeconds || 0) / 60);
                            const durSec = Math.floor((sess.durationSeconds || 0) % 60);

                            return (
                              <tr key={sess.id} className="hover:bg-stone-50 transition-colors">
                                <td className="py-3.5 px-4 font-bold text-stone-900 max-w-xs">
                                  <div className="flex items-start gap-2">
                                    <Code className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                                    <span className="line-clamp-2 leading-snug" title={sess.problem?.title}>
                                      {sess.problem?.title || 'Bài tập thực hành'}
                                    </span>
                                  </div>
                                </td>

                                <td className="py-3.5 px-4 text-center font-mono text-[10px] text-stone-600">
                                  <div>{sess.startTime ? new Date(sess.startTime).toLocaleString('vi-VN') : '---'}</div>
                                  <div className="text-stone-400">
                                    {sess.endTime ? new Date(sess.endTime).toLocaleString('vi-VN') : '🔥 Đang thực hiện'}
                                  </div>
                                </td>

                                <td className="py-3.5 px-4 text-center font-mono font-bold text-stone-800">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 border border-stone-200 text-[11px]">
                                    <Clock className="w-3 h-3 text-orange-500" />
                                    <span>{durMin > 0 ? `${durMin} phút ${durSec}s` : `${durSec} giây`}</span>
                                  </span>
                                </td>

                                <td className="py-3.5 px-4 text-center">
                                  {hasSubmissionResult ? (
                                    <div className="flex items-center justify-center gap-2">
                                      {isAC ? (
                                        <button
                                          onClick={() => handleViewSessionSubmissions(sess, selectedStudentDetail.id)}
                                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200 transition-colors cursor-pointer"
                                          title="Click xem lịch sử các lần nộp bài"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                          <span>AC ({sess.score || 100}/100đ)</span>
                                        </button>
                                      ) : (
                                        <button
                                          onClick={() => handleViewSessionSubmissions(sess, selectedStudentDetail.id)}
                                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
                                          title="Click xem lịch sử các lần nộp bài"
                                        >
                                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                          <span>{sess.verdict} ({sess.score || 0}đ)</span>
                                        </button>
                                      )}

                                      <button
                                        onClick={() => handleViewSessionSubmissions(sess, selectedStudentDetail.id)}
                                        className="p-1 text-stone-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                                        title="Xem mã nguồn nộp bài chi tiết"
                                      >
                                        <FileText className="w-3.5 h-3.5 text-stone-500" />
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-medium bg-stone-100 text-stone-400 border border-stone-200">
                                      <span>Vào bài (Chưa nộp code)</span>
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-stone-400 italic bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                      Sinh viên này chưa thực hiện bài tập thực hành nào trong môn học này.
                    </div>
                  )}
                </div>
              )}

              {studentModalTab === 'timeline' && (
                <div className="space-y-4">
                  <h3 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-blue-600" />
                    <span>Dòng Thời Gian Nhật Ký Hành Vi Học Tập (Chronological Activity Log)</span>
                  </h3>

                  {(() => {
                    const stdId = selectedStudentDetail.id;
                    const events: { id: string; time: Date; title: string; detail: string; badge: string; color: string }[] = [];

                    const stdProgs = (teacherSubjectProgress?.progresses || []).filter((p: any) => p.studentId === stdId);
                    for (const p of stdProgs) {
                      const les = (selectedSubject?.topics || []).flatMap((t) => t.lessons || []).find((l) => l.id === p.lessonId);
                      if (!les) continue;
                      if (p.lastWatchedAt) {
                        const watchedMin = Math.round((p.watchedSeconds || 0) / 60);
                        events.push({
                          id: `vid_${p.id}_${p.lastWatchedAt}`,
                          time: new Date(p.lastWatchedAt),
                          title: `Học video bài giảng: "${les.title}"`,
                          detail: `Đã xem: ${watchedMin} phút • Tiến độ xem video: ${Math.round((p.maxPositionSeconds / (p.durationSeconds || 1)) * 100)}%`,
                          badge: 'XEM VIDEO',
                          color: 'bg-blue-500',
                        });
                      }
                      if (p.completedAt && p.isCompleted) {
                        events.push({
                          id: `comp_${p.id}_${p.completedAt}`,
                          time: new Date(p.completedAt),
                          title: `Hoàn thành bài học: "${les.title}"`,
                          detail: p.completedVia === 'CHALLENGE' ? 'Vượt qua Bài test Thử thách AI thành công' : 'Đã đạt điều kiện (Xem video ≥80% + Giải 100% bài tập)',
                          badge: 'HOÀN THÀNH',
                          color: 'bg-emerald-500',
                        });
                      }
                    }

                    for (const sess of studentDetailProblemSessions) {
                      if (sess.startTime) {
                        events.push({
                          id: `sess_start_${sess.id}`,
                          time: new Date(sess.startTime),
                          title: `Bắt đầu làm bài tập: "${sess.problem?.title || 'Bài tập'}"`,
                          detail: `Mở IDE / Trình chỉnh sửa code thực hành`,
                          badge: 'BẮT ĐẦU BÀI TẬP',
                          color: 'bg-orange-500',
                        });
                      }
                      if (sess.endTime || sess.isSolved || sess.lastActiveAt) {
                        const actTime = sess.endTime || sess.lastActiveAt;
                        const durationMin = Math.round((sess.durationSeconds || 0) / 60);
                        const isAC = sess.isSolved || sess.verdict === 'AC' || sess.verdict === 'ACCEPTED';
                        events.push({
                          id: `sess_end_${sess.id}`,
                          time: new Date(actTime),
                          title: `Kết quả nộp bài: "${sess.problem?.title || 'Bài tập'}"`,
                          detail: `Thời gian nộp: ${durationMin} phút • ${sess.attemptCount || 1} lần thử nộp • Kết quả: ${sess.verdict || (isAC ? 'ACCEPTED' : 'CHƯA ĐẠT')} (${sess.score || 0}đ)`,
                          badge: isAC ? 'NỘP BÀI AC' : 'NỘP BÀI THỬ',
                          color: isAC ? 'bg-emerald-600' : 'bg-amber-500',
                        });
                      }
                    }

                    events.sort((a, b) => b.time.getTime() - a.time.getTime());

                    if (events.length === 0) {
                      return (
                        <div className="p-8 text-center text-xs text-stone-400 italic bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                          Chưa có nhật ký hành vi học tập nào được ghi nhận cho học viên này.
                        </div>
                      );
                    }

                    return (
                      <div className="relative pl-6 border-l-2 border-stone-200 space-y-6 py-2">
                        {events.map((ev) => (
                          <div key={ev.id} className="relative group">
                            <div className={`absolute -left-[31px] top-1 w-4 h-4 rounded-full ${ev.color} border-4 border-white shadow-xs`} />
                            <div className="p-3.5 bg-white border border-stone-200 rounded-xl space-y-1 shadow-2xs hover:shadow-md transition-shadow">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-extrabold text-xs text-stone-900">{ev.title}</span>
                                <span className="font-mono text-[10px] font-bold text-stone-400">{ev.time.toLocaleString('vi-VN')}</span>
                              </div>
                              <p className="text-xs text-stone-600 font-normal">{ev.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            <div className="p-4 bg-stone-50 border-t border-stone-200 flex justify-end shrink-0">
              <button
                onClick={() => setShowStudentDetailModal(false)}
                className="px-5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold text-xs rounded-xl cursor-pointer transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {showSubmissionHistoryModal && selectedSubmissionProblem && selectedStudentDetail && (
        <div className="fixed inset-0 bg-stone-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-[60] animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden border border-stone-200">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-orange-500 text-white flex items-center justify-center font-bold shrink-0 shadow-2xs">
                  <Code2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-stone-900 line-clamp-1">
                    Lịch Sử Mã Nộp Bài: {selectedSubmissionProblem.title}
                  </h3>
                  <div className="text-xs text-stone-500 font-medium flex items-center gap-2 flex-wrap mt-0.5">
                    <span>Học viên: <strong>{selectedStudentDetail.name}</strong> ({selectedStudentDetail.sbd || selectedStudentDetail.email})</span>
                    {selectedSessionDetail && (
                      <span className="px-2 py-0.5 rounded-md bg-stone-200/80 text-stone-700 text-[11px] font-mono font-bold">
                        Thời gian: {new Date(selectedSessionDetail.startTime).toLocaleString('vi-VN')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowSubmissionHistoryModal(false)}
                className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-stone-50/50">
              {loadingSubmissionsList ? (
                <div className="p-12 text-center text-xs text-stone-500 font-bold space-y-2">
                  <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p>Đang tải chi tiết mã nguồn nộp bài của phiên này...</p>
                </div>
              ) : (() => {
                const displayList = matchedSessionSubmissionsList.length > 0
                  ? matchedSessionSubmissionsList
                  : allStudentSubmissionsList;

                if (displayList.length === 0) {
                  return (
                    <div className="p-8 text-center bg-white rounded-2xl border border-dashed border-stone-200 text-xs text-stone-400 space-y-2">
                      <p className="font-bold text-stone-600">Chưa có mã nguồn nộp chi tiết cho phiên làm bài này.</p>
                      <p className="text-[11px]">Học viên đã vào thực hành nhưng chưa nhấn nút "Nộp bài" chính thức trên IDE.</p>
                    </div>
                  );
                }

                const targetSub = displayList[0];
                const res = targetSub.result;
                const verdict = res?.verdict || targetSub.status || 'CHƯA_ĐẠT';
                const isAC = verdict === 'AC' || verdict === 'ACCEPTED' || res?.success;

                return (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-stone-200 shadow-2xs">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-stone-800">Kết quả lượt nộp bài này:</span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 uppercase">
                          {targetSub.language || 'SQL'}
                        </span>
                      </div>

                      <div>
                        {isAC ? (
                          <span className="px-3.5 py-1 bg-emerald-100 text-emerald-800 text-xs font-extrabold rounded-full border border-emerald-300 flex items-center gap-1.5 shadow-2xs">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>AC ({res?.score ?? 100}/100đ)</span>
                          </span>
                        ) : (
                          <span className="px-3.5 py-1 bg-amber-50 text-amber-800 text-xs font-bold rounded-full border border-amber-200 flex items-center gap-1.5 shadow-2xs">
                            <AlertTriangle className="w-4 h-4 text-amber-600" />
                            <span>{verdict} ({res?.score ?? 0}đ)</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between text-xs font-bold text-stone-700 border-b border-stone-100 pb-2">
                        <span className="flex items-center gap-1.5 text-stone-800">
                          <FileText className="w-4 h-4 text-orange-500" />
                          <span>Mã nguồn đã nộp ({targetSub.language || 'SQL'})</span>
                        </span>
                        {res && (
                          <span className="font-mono text-[11px] text-stone-500 font-normal">
                            Testcases: <strong>{res.passedCases ?? 0}/{res.totalCases ?? 0}</strong> • Thời gian chạy: <strong>{res.runtimeMs ?? 0}ms</strong>
                          </span>
                        )}
                      </div>

                      <pre className="p-4 bg-slate-100/90 font-mono text-xs text-slate-800 rounded-xl overflow-x-auto max-h-72 whitespace-pre-wrap break-all leading-relaxed border border-slate-200">
                        {targetSub.code || '// Không tìm thấy mã nguồn nộp'}
                      </pre>
                    </div>

                    {res?.detailedLogs && (() => {
                      const { textLogs, aiFeedback } = parseSubmissionLogsAndAiFeedback(res.detailedLogs);

                      return (
                        <div className="space-y-4">
                          {textLogs.length > 0 && (
                            <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-2 shadow-2xs">
                              <h4 className="text-xs font-extrabold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                <span>Nhật ký kết quả chấm</span>
                              </h4>
                              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/80 space-y-1 font-mono text-xs text-stone-700">
                                {textLogs.map((logLine: string, idx: number) => (
                                  <div key={idx} className="flex items-start gap-2">
                                    <span className="text-emerald-600 font-bold shrink-0">•</span>
                                    <span>{logLine}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {aiFeedback && (
                            <div className="bg-gradient-to-br from-amber-50/60 to-orange-50/40 border border-amber-200/80 rounded-2xl p-4 space-y-3 shadow-2xs">
                              <h4 className="text-xs font-extrabold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                                <Sparkles className="w-4 h-4 text-amber-600" />
                                <span>Phản hồi & Đánh giá của AI</span>
                              </h4>

                              {aiFeedback.overview && (
                                <div className="p-3 bg-white/90 rounded-xl border border-amber-200 text-xs text-stone-800 leading-relaxed font-medium">
                                  <strong className="text-amber-800 block mb-1">💡 Đánh giá tổng quan:</strong>
                                  <p>{aiFeedback.overview}</p>
                                </div>
                              )}

                              {Array.isArray(aiFeedback.strengths) && aiFeedback.strengths.length > 0 && (
                                <div className="p-3 bg-emerald-50/80 rounded-xl border border-emerald-200 text-xs space-y-1.5">
                                  <strong className="text-emerald-900 block font-extrabold flex items-center gap-1">
                                    <span>✨ Điểm mạnh:</span>
                                  </strong>
                                  <ul className="space-y-1 pl-1">
                                    {aiFeedback.strengths.map((str: string, sIdx: number) => (
                                      <li key={sIdx} className="flex items-start gap-2 text-emerald-800">
                                        <span className="text-emerald-600 font-bold">✓</span>
                                        <span>{str}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {(Array.isArray(aiFeedback.improvements) && aiFeedback.improvements.length > 0) ||
                                (Array.isArray(aiFeedback.suggestions) && aiFeedback.suggestions.length > 0) ? (
                                <div className="p-3 bg-blue-50/80 rounded-xl border border-blue-200 text-xs space-y-1.5">
                                  <strong className="text-blue-900 block font-extrabold">
                                    🚀 Gợi ý cải thiện:
                                  </strong>
                                  <ul className="space-y-1 pl-1">
                                    {(aiFeedback.improvements || aiFeedback.suggestions || []).map((imp: string, iIdx: number) => (
                                      <li key={iIdx} className="flex items-start gap-2 text-blue-800">
                                        <span className="text-blue-600 font-bold">→</span>
                                        <span>{imp}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}
            </div>

            <div className="p-4 bg-stone-50 border-t border-stone-200 flex justify-end shrink-0">
              <button
                onClick={() => setShowSubmissionHistoryModal(false)}
                className="px-5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold text-xs rounded-xl cursor-pointer transition-colors"
              >
                Đóng Lịch Sử Nộp Bài
              </button>
            </div>
          </div>
        </div>
      )}

      {isCustomDateModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-stone-200 rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>Tùy chọn bộ lọc khoảng ngày</span>
              </h3>
              <button onClick={() => setIsCustomDateModalOpen(false)} className="text-stone-400 hover:text-stone-600 text-xs font-bold cursor-pointer">✕</button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-stone-600 block mb-1">Từ ngày (Start Date):</label>
                <input
                  type="date"
                  value={customStartInput}
                  onChange={(e) => setCustomStartInput(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-bold text-stone-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-stone-600 block mb-1">Đến ngày (End Date):</label>
                <input
                  type="date"
                  value={customEndInput}
                  onChange={(e) => setCustomEndInput(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-bold text-stone-800 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setIsCustomDateModalOpen(false)}
                className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={() => handleApplyFilter('custom', customStartInput, customEndInput)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Áp dụng bộ lọc</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <AiInsertManagementModal
        isOpen={isAiInsertModalOpen}
        onClose={() => setIsAiInsertModalOpen(false)}
        subjectId={selectedSubject?.id || ''}
        subjectName={selectedSubject?.name}
        onDataChanged={() => handleApplyFilter(selectedFilterPreset)}
      />

      {isAttentionReportOpen && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-fadeIn">
          <div className="bg-white border border-stone-200 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden relative">
            <div className="bg-gradient-to-r from-rose-600 via-orange-500 to-amber-500 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-base font-black text-white tracking-tight">Báo Cáo Chi Tiết — Các Vấn Đề Cần Lưu Ý</h2>
                  <p className="text-[11px] text-white/80 font-medium">{selectedSubject?.name || 'Học phần'}</p>
                </div>
              </div>
              <button
                onClick={() => setIsAttentionReportOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center"><TrendingUp className="w-3.5 h-3.5" /></span>
                    Tỷ Lệ AC (Accepted) Theo Sinh Viên
                  </h3>
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Top 10 thấp nhất</span>
                </div>

                {(() => {
                  const rows = dashboardAnalyticsData?.studentInsights?.lowestAcStudents || [];
                  if (rows.length === 0) return <p className="text-xs text-stone-400 italic p-4 text-center">Chưa có dữ liệu bài nộp.</p>;

                  const maxSubs = Math.max(...rows.map((r: any) => r.totalSubmissions), 1);

                  return (
                    <div className="space-y-2">
                      {rows.map((r: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-3 text-xs group hover:bg-stone-50 rounded-xl p-2 transition-colors">
                          <span className="w-5 font-mono font-bold text-stone-400 text-center shrink-0">{idx + 1}</span>
                          <div className="w-36 min-w-0 shrink-0">
                            <span className="font-bold text-stone-800 block truncate">{r.name}</span>
                            <span className="text-[10px] text-stone-400 font-mono">{r.sbd || '---'}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="w-full h-5 bg-stone-100 rounded-full overflow-hidden border border-stone-200 relative">
                              <div
                                className={`h-full rounded-full transition-all ${r.acRate >= 70 ? 'bg-emerald-500' : r.acRate >= 40 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                style={{ width: `${Math.max(2, r.acRate)}%` }}
                              />
                              <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-stone-700">
                                {r.acRate}%
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-stone-500 shrink-0 w-20 text-right">
                            {r.acCount}/{r.totalSubmissions} bài
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                    <h3 className="text-xs font-extrabold text-stone-900 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center"><Clock className="w-3 h-3" /></span>
                      Sinh Viên Học Chậm Nhất
                    </h3>
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Ít giờ học</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-stone-150 text-[10px] text-stone-500 font-bold uppercase tracking-wider">
                          <th className="py-2 pr-2 w-6">#</th>
                          <th className="py-2 pr-2">Họ tên</th>
                          <th className="py-2 pr-2 text-right">Thời gian</th>
                          <th className="py-2 text-right">Bài hoàn thành</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {(dashboardAnalyticsData?.studentInsights?.slowestLearners || []).length > 0 ? (
                          (dashboardAnalyticsData?.studentInsights?.slowestLearners || []).map((r: any, idx: number) => (
                            <tr key={idx} className="hover:bg-amber-50/40 transition-colors">
                              <td className="py-2 pr-2 font-mono text-stone-400">{idx + 1}</td>
                              <td className="py-2 pr-2">
                                <span className="font-bold text-stone-800">{r.name}</span>
                                <span className="text-[10px] text-stone-400 block font-mono">{r.sbd || '---'}</span>
                              </td>
                              <td className="py-2 pr-2 text-right font-mono font-bold">
                                <span className={r.watchedMinutes < 30 ? 'text-rose-600' : r.watchedMinutes < 120 ? 'text-amber-600' : 'text-stone-700'}>
                                  {r.watchedMinutes} phút
                                </span>
                              </td>
                              <td className="py-2 text-right font-mono font-bold text-stone-600">{r.completedLessons} bài</td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan={4} className="py-4 text-center text-stone-400 italic">Chưa có dữ liệu.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                    <h3 className="text-xs font-extrabold text-stone-900 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center"><AlertCircle className="w-3 h-3" /></span>
                      Sinh Viên Điểm Yếu Nhất
                    </h3>
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Điểm TB thấp</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-stone-150 text-[10px] text-stone-500 font-bold uppercase tracking-wider">
                          <th className="py-2 pr-2 w-6">#</th>
                          <th className="py-2 pr-2">Họ tên</th>
                          <th className="py-2 pr-2 text-right">Điểm TB</th>
                          <th className="py-2 text-right">Tổng bài nộp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {(dashboardAnalyticsData?.studentInsights?.weakestStudents || []).length > 0 ? (
                          (dashboardAnalyticsData?.studentInsights?.weakestStudents || []).map((r: any, idx: number) => (
                            <tr key={idx} className="hover:bg-rose-50/40 transition-colors">
                              <td className="py-2 pr-2 font-mono text-stone-400">{idx + 1}</td>
                              <td className="py-2 pr-2">
                                <span className="font-bold text-stone-800">{r.name}</span>
                                <span className="text-[10px] text-stone-400 block font-mono">{r.sbd || '---'}</span>
                              </td>
                              <td className="py-2 pr-2 text-right">
                                <span className={`font-mono font-black px-2 py-0.5 rounded-lg text-[11px] ${r.avgScore < 5 ? 'bg-rose-100 text-rose-700' : r.avgScore < 7 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                  {r.avgScore}
                                </span>
                              </td>
                              <td className="py-2 text-right font-mono font-bold text-stone-600">{r.totalSubmissions}</td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan={4} className="py-4 text-center text-stone-400 italic">Chưa có dữ liệu.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <h3 className="text-xs font-extrabold text-stone-900 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center"><Users className="w-3 h-3" /></span>
                    Sinh Viên Ít Tham Gia Pre-check / Thử Thách
                  </h3>
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">Ít lượt nhất</span>
                </div>

                {(() => {
                  const rows = dashboardAnalyticsData?.studentInsights?.leastPrecheck || [];
                  if (rows.length === 0) return <p className="text-xs text-stone-400 italic p-4 text-center">Chưa có dữ liệu.</p>;

                  const maxAttempt = Math.max(...rows.map((r: any) => r.attemptCount), 1);

                  return (
                    <div className="space-y-1.5">
                      {rows.map((r: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-3 text-xs hover:bg-purple-50/40 rounded-xl p-2 transition-colors">
                          <span className="w-5 font-mono font-bold text-stone-400 text-center shrink-0">{idx + 1}</span>
                          <div className="w-36 min-w-0 shrink-0">
                            <span className="font-bold text-stone-800 block truncate">{r.name}</span>
                            <span className="text-[10px] text-stone-400 font-mono">{r.sbd || '---'}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="w-full h-4 bg-stone-100 rounded-full overflow-hidden border border-stone-200 relative">
                              <div
                                className={`h-full rounded-full transition-all ${r.attemptCount === 0 ? 'bg-rose-400' : r.attemptCount <= 2 ? 'bg-amber-400' : 'bg-purple-500'}`}
                                style={{ width: `${Math.max(3, (r.attemptCount / maxAttempt) * 100)}%` }}
                              />
                            </div>
                          </div>
                          <span className={`font-mono font-black text-[11px] shrink-0 w-16 text-right px-2 py-0.5 rounded-lg ${r.attemptCount === 0 ? 'bg-rose-100 text-rose-700' : 'bg-stone-100 text-stone-700'}`}>
                            {r.attemptCount} lượt
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-5 shadow-xs space-y-3">
                <h3 className="text-xs font-extrabold text-stone-900 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center"><Info className="w-3 h-3" /></span>
                  Tổng Hợp Tất Cả Cảnh Báo
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(dashboardAnalyticsData?.attentionIssues || []).map((issue: any, idx: number) => {
                    const isDanger = issue.type === 'DANGER';
                    const isWarning = issue.type === 'WARNING';
                    const bgStyle = isDanger
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : isWarning
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-blue-50 border-blue-200 text-blue-900';

                    return (
                      <div key={idx} className={`p-3 border rounded-xl space-y-0.5 ${bgStyle}`}>
                        <div className="flex items-center gap-1.5 text-xs font-extrabold">
                          {isDanger ? (
                            <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          ) : isWarning ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          )}
                          <span>{issue.title}</span>
                        </div>
                        <p className="text-[10px] opacity-90 pl-5">{issue.subtitle}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showRemedialModal && (
        <div className="fixed inset-0 bg-stone-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-[60] animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl space-y-4 border border-stone-200 overflow-hidden">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3 shrink-0">
              <h3 className="font-black text-stone-900 text-base flex items-center gap-2">
                <Zap className="w-5 h-5 text-orange-600 fill-orange-600" />
                <span>{editingRemedialProblemId ? 'Chỉnh Sửa Bài Tập Bổ Sung (AI Remedial Bank)' : 'Thêm Bài Tập Bổ Sung (AI Remedial Bank)'}</span>
              </h3>
              <button onClick={() => setShowRemedialModal(false)} className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRemedialProblem} className="space-y-4 overflow-y-auto pr-1 flex-1">
              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Gán Nhãn DKT Skill Tag (*):</label>
                <select
                  value={remSkillTag}
                  onChange={(e) => setRemSkillTag(e.target.value)}
                  className="w-full px-3.5 py-2 border border-orange-200 rounded-xl text-xs font-bold outline-none bg-orange-50/40 text-stone-900 focus:border-orange-500"
                >
                  {DKT_SKILL_TAGS.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Tên Bài Tập Bổ Sung (*):</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Củng cố nhập xuất biến số thực với 2 chữ số thập phân"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-bold outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-stone-800 block mb-1">Nội Dung Đề Bài & Yêu Cầu Củng Cố:</label>
                <textarea
                  rows={3}
                  placeholder="Mô tả đề bài đơn giản, hạ độ khó ZPD cho học sinh yếu..."
                  value={remDescription}
                  onChange={(e) => setRemDescription(e.target.value)}
                  className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-medium outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-stone-800 block mb-1">Mức Độ Khó ZPD:</label>
                  <select
                    value={remDifficulty}
                    onChange={(e) => setRemDifficulty(e.target.value)}
                    className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-bold outline-none focus:border-orange-500"
                  >
                    <option value="EASY">Dễ (Easy ZPD Fit - Cho học sinh yếu)</option>
                    <option value="MEDIUM">Trung bình (Medium ZPD Fit)</option>
                    <option value="HARD">Nâng cao (Hard)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-stone-800 block mb-1">Dữ liệu Mẫu Input (Sample Input):</label>
                  <textarea
                    rows={2}
                    placeholder="Ví dụ: 5.25"
                    value={remSampleInput}
                    onChange={(e) => setRemSampleInput(e.target.value)}
                    className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-mono outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-stone-800 block mb-1">Dữ liệu Mẫu Output (Sample Output):</label>
                  <textarea
                    rows={2}
                    placeholder="Ví dụ: 5.25"
                    value={remSampleOutput}
                    onChange={(e) => setRemSampleOutput(e.target.value)}
                    className="w-full px-3.5 py-2 border border-stone-300 rounded-xl text-xs font-mono outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-stone-200">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-orange-600" />
                      <span>Danh Sách Test Cases Ẩn Dùng Để Chấm Bài (Online Judge)</span>
                    </span>
                    <p className="text-[11px] text-stone-500">Trình chấm code tự động sẽ kiểm tra các bộ test cases này để tính điểm cho học sinh.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRemTestCases([...remTestCases, { input: '', output: '', points: 5 }])}
                    className="px-3 py-1 bg-orange-50 hover:bg-orange-100 text-orange-800 text-xs font-extrabold rounded-lg border border-orange-200 transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Thêm Test Case</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {remTestCases.map((tc, idx) => (
                    <div key={idx} className="p-3 bg-stone-50 border border-stone-200 rounded-xl space-y-2 relative group">
                      <div className="flex items-center justify-between border-b border-stone-200/80 pb-1">
                        <span className="text-[11px] font-mono font-bold text-stone-700">Test Case #{idx + 1} (Test ẩn)</span>
                        {remTestCases.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setRemTestCases(remTestCases.filter((_, i) => i !== idx))}
                            className="text-[11px] text-red-500 font-bold hover:underline cursor-pointer"
                          >
                            Xóa test
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-stone-600 block mb-0.5">Input (Đầu vào):</label>
                          <textarea
                            rows={2}
                            placeholder="Nhập dữ liệu đầu vào test case..."
                            value={tc.input}
                            onChange={(e) => {
                              const updated = [...remTestCases];
                              updated[idx].input = e.target.value;
                              setRemTestCases(updated);
                            }}
                            className="w-full p-2 text-xs font-mono bg-white border border-stone-200 rounded-lg outline-none focus:border-orange-500"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-stone-600 block mb-0.5">Output (Kỳ vọng):</label>
                          <textarea
                            rows={2}
                            placeholder="Nhập kết quả kỳ vọng..."
                            value={tc.output}
                            onChange={(e) => {
                              const updated = [...remTestCases];
                              updated[idx].output = e.target.value;
                              setRemTestCases(updated);
                            }}
                            className="w-full p-2 text-xs font-mono bg-white border border-stone-200 rounded-lg outline-none focus:border-orange-500"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowRemedialModal(false)}
                  className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingRemedialProblem}
                  className="px-5 py-2 text-xs bg-orange-600 hover:bg-orange-700 text-white font-extrabold rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingRemedialProblem ? 'Đang lưu...' : (editingRemedialProblemId ? 'Cập Nhật Bài Tập' : 'Lưu Bài Tập Bổ Sung')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <SubjectGoalSetupModal
        isOpen={isSubjectGoalModalOpen}
        onClose={() => setIsSubjectGoalModalOpen(false)}
        subject={selectedSubject}
        onSaveGoals={handleSaveSubjectGoals}
      />

      {filterToastMessage && (
        <div className="fixed bottom-6 right-6 bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-2.5 text-xs font-bold border border-stone-700 animate-bounce">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{filterToastMessage}</span>
        </div>
      )}
    </div>
  );
};

export default SubjectManagementPage;
