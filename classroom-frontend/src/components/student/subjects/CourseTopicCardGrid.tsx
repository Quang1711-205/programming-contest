import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { subjectService, type Subject, type SubjectTopic, type Lesson, type LessonProgress } from '../../../services/subjectService';
import { useAuthStore } from '../../../stores/authStore';
import {
  ArrowLeft, BookOpen, Layers, Award, CheckCircle2, ChevronRight, ChevronDown,
  Database, Layout, Code2, FileText, Lock, CheckSquare, Clock,
  HelpCircle, MessageSquare, Info, Download, Check, FileCode, CheckCircle,
  Trophy, Compass, PenLine, Eye, History, Sparkles, BarChart3, Target, Bot, X, Search, Bell, BrainCircuit, RefreshCw
} from 'lucide-react';
import { ChapterExamModal } from './ChapterExamModal';

import { personalizationService } from '../../../services/personalizationService';
import { PlacementTestModal } from './PlacementTestModal';
import { VisualDktSkillProfile } from './VisualDktSkillProfile';
import { AiNotificationHistoryTab } from './AiNotificationHistoryTab';

interface CourseTopicCardGridProps {
  subject: Subject;
  problems: any[];
  loading: boolean;
  onSelectTopic: (topicId: string) => void;
  onSelectLesson: (lesson: Lesson) => void;
  onSelectProblem?: (problemId: string) => void;
  onBackToCatalog: () => void;
}

export const CourseTopicCardGrid: React.FC<CourseTopicCardGridProps> = ({
  subject,
  problems,
  loading,
  onSelectTopic,
  onSelectLesson,
  onSelectProblem,
  onBackToCatalog,
}) => {
  const { user, student } = useAuthStore();
  const topics = subject?.topics || [];

  const [activeTab, setActiveTab] = useState<
    'overview' | 'roadmap' | 'dashboard' | 'dkt_mastery' | 'notifications' | 'lessons' | 'exercises' | 'exams' | 'achievements' | 'discussions' | 'resources' | 'info'
  >('dashboard');

  const [expandedTopicIds, setExpandedTopicIds] = useState<Set<string>>(new Set());
  const [activeExamTopic, setActiveExamTopic] = useState<SubjectTopic | null>(null);
  const [examModalMode, setExamModalMode] = useState<'TAKE_EXAM' | 'VIEW_HISTORY'>('TAKE_EXAM');

  const [showAllLosModal, setShowAllLosModal] = useState(false);
  const [loSearchQuery, setLoSearchQuery] = useState('');

  const [showAllLeaderboardModal, setShowAllLeaderboardModal] = useState(false);
  const [leaderboardSearchQuery, setLeaderboardSearchQuery] = useState('');

  const [showPlacementModal, setShowPlacementModal] = useState(false);
  const [skippedLessonIds, setSkippedLessonIds] = useState<string[]>([]);
  const [placementResult, setPlacementResult] = useState<any>(null);

  const [lessonProgresses, setLessonProgresses] = useState<LessonProgress[]>([]);
  const [subjectStats, setSubjectStats] = useState<{
    totalVideoSeconds: number;
    totalExerciseSeconds: number;
    totalLearningSeconds: number;
    lastLearnedAt: string | null;
  } | null>(null);

  const [dashboardAnalytics, setDashboardAnalytics] = useState<any>(null);
  const [dashboardAnalyticsLoading, setDashboardAnalyticsLoading] = useState<boolean>(false);

  const [hoveredTimelineIndex, setHoveredTimelineIndex] = useState<number | null>(null);
  const [hoveredChapterIndex, setHoveredChapterIndex] = useState<number | null>(null);
  const [hoveredDailyTimeIndex, setHoveredDailyTimeIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!subject?.id) return;
    let isMounted = true;
    setDashboardAnalyticsLoading(true);
    subjectService
      .getStudentSubjectDashboardAnalytics(subject.id)
      .then((data) => {
        if (isMounted && data) {
          setDashboardAnalytics(data);
        }
      })
      .catch((err) => {
        console.error('Failed to load student dashboard analytics:', err);
      })
      .finally(() => {
        if (isMounted) setDashboardAnalyticsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [subject]);

  useEffect(() => {
    if (!subject?.id) return;
    let isMounted = true;

    const fetchProgress = () => {
      subjectService
        .getSubjectProgress(subject.id)
        .then((data: any) => {
          if (isMounted && data) {
            if (Array.isArray(data)) {
              setLessonProgresses(data);
            } else if (data.lessonProgresses) {
              setLessonProgresses(data.lessonProgresses || []);
              setSubjectStats({
                totalVideoSeconds: data.totalVideoSeconds || 0,
                totalExerciseSeconds: data.totalExerciseSeconds || 0,
                totalLearningSeconds: data.totalLearningSeconds || 0,
                lastLearnedAt: data.lastLearnedAt || null,
              });
            }
          }
        })
        .catch((err) => {
          console.error('Failed to load subject progress:', err);
        });
    };

    fetchProgress();

    const handleFocus = () => fetchProgress();
    window.addEventListener('focus', handleFocus);

    try {
      const currentUserId = user?.id || student?.id;
      const activeUserId = localStorage.getItem('active_user_id');

      const keys = Object.keys(localStorage);
      keys.forEach((key) => {
        if (
          key.startsWith('lesson_completed_') ||
          key.includes('_guest') ||
          key.includes('_undefined') ||
          key.includes('_null') ||
          key.endsWith('_guest') ||
          (!currentUserId && key.startsWith('chapter_exam_')) ||
          (activeUserId && currentUserId && activeUserId !== currentUserId && key.startsWith('chapter_exam_'))
        ) {
          localStorage.removeItem(key);
        }
      });

      if (currentUserId) {
        localStorage.setItem('active_user_id', currentUserId);
      } else {
        localStorage.removeItem('active_user_id');
      }
    } catch (e) { }

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleFocus);
    };
  }, [subject, problems, user, student]);

  useEffect(() => {
    if (!subject?.id) return;
    personalizationService
      .getStudentPlacementResult(subject.id)
      .then((res) => {
        if (res) {
          setPlacementResult(res);
          if (res.skippedLessonIds) {
            setSkippedLessonIds(res.skippedLessonIds);
          }
        }
      })
      .catch((err) => console.error('Failed to load placement result:', err));
  }, [subject]);

  const toggleTopicExpand = (topicId: string) => {
    setExpandedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };

  const getTopicExamStatus = (topic: SubjectTopic) => {
    const passScore = topic.examPassScore || 70;
    const currentUserId = user?.id || student?.id;

    if (currentUserId) {
      try {
        const examKey = `chapter_exam_${topic.id}_${currentUserId}`;
        const saved = localStorage.getItem(examKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          const percent = parsed.percent || 0;
          return {
            total: parsed.totalPoints || 100,
            solved: parsed.earnedPoints || 0,
            percent,
            passScore,
            isPassed: Boolean(parsed.isPassed) || percent >= passScore,
            hasAttempted: true,
          };
        }
      } catch (e) { }
    }

    let qCount = 0;
    if (topic.examQuestionsJson) {
      try {
        const qList = JSON.parse(topic.examQuestionsJson);
        qCount = qList.length;
      } catch (e) { }
    }

    let examIds: string[] = [];
    if (topic.examProblemIdsJson) {
      try { examIds = JSON.parse(topic.examProblemIdsJson); } catch (e) { }
    }

    if (examIds.length > 0 && currentUserId) {
      const solvedCount = examIds.filter((id) =>
        problems.some((p) => p.id === id && (p.userSubmissionStatus === 'ACCEPTED' || p.isSolved || p.accepted))
      ).length;
      const percent = Math.round((solvedCount / examIds.length) * 100);
      const hasAttempted = solvedCount > 0;
      return {
        total: examIds.length,
        solved: solvedCount,
        percent,
        passScore,
        isPassed: percent >= passScore,
        hasAttempted,
      };
    }

    return {
      total: qCount || 1,
      solved: 0,
      percent: 0,
      passScore,
      isPassed: false,
      hasAttempted: false,
    };
  };

  const isTopicExamPassed = (topic: SubjectTopic): boolean => {
    return getTopicExamStatus(topic).isPassed;
  };

  const isTopicUnlocked = (index: number): { unlocked: boolean; reason?: string } => {
    if (index === 0) return { unlocked: true };
    const prevTopic = topics[index - 1];
    const prevExamPassed = isTopicExamPassed(prevTopic);
    const prevLessonsCompleted = areAllLessonsCompleted(prevTopic);
    if (prevExamPassed && prevLessonsCompleted) return { unlocked: true };
    return { unlocked: false, reason: `Cần hoàn thành tất cả bài học và bài kiểm tra Chương #${index} để mở khóa.` };
  };

  const isLessonCompleted = (lesson: Lesson): boolean => {
    if (!lesson) return false;

    if (
      skippedLessonIds.includes(lesson.id) ||
      (placementResult?.skippedLessonIds && placementResult.skippedLessonIds.includes(lesson.id))
    ) {
      return true;
    }

    const prog = lessonProgresses.find((p) => p.lessonId === lesson.id);

    if (prog?.isCompleted || (prog as any)?.completedVia === 'PLACEMENT') {
      return true;
    }

    const hasVideo = Boolean(lesson.videoUrl && lesson.videoUrl.trim().length > 0);
    const rawProblems = lesson.problems || [];
    const coreLessonProblems = rawProblems.filter(
      (lp) => !lp.title || !lp.title.includes('[Bài Bổ Trợ')
    );
    const targetLessonProblems = coreLessonProblems.length > 0 ? coreLessonProblems : rawProblems;

    let isVideoCompleted = !hasVideo;
    if (hasVideo) {
      if (prog && prog.durationSeconds > 0) {
        isVideoCompleted = prog.maxPositionSeconds / prog.durationSeconds >= 0.8;
      } else {
        isVideoCompleted = false;
      }
    }

    let isExercisesCompleted = true;
    if (targetLessonProblems.length > 0) {
      isExercisesCompleted = targetLessonProblems.every((lp) =>
        problems.some((p) => {
          const matchId = p.id === lp.id;
          const matchTitle =
            p.title &&
            lp.title &&
            p.title.replace(/\[.*?\]/g, '').trim().toLowerCase() ===
              lp.title.replace(/\[.*?\]/g, '').trim().toLowerCase();
          return (matchId || matchTitle) && (p.isSolved || p.userSubmissionStatus === 'ACCEPTED' || p.accepted);
        })
      );
    }

    if (targetLessonProblems.length > 0 && isExercisesCompleted) {
      return true;
    }

    if (!hasVideo && targetLessonProblems.length === 0) {
      const userId = user?.id || student?.id || 'guest';
      return Boolean(localStorage.getItem(`lesson_opened_${lesson.id}_${userId}`) === 'true');
    }

    return isVideoCompleted && isExercisesCompleted;
  };

  const isLessonUnlockedInTopic = (lessonsList: Lesson[], lIdx: number): boolean => {
    if (lIdx === 0) return true;
    const prevLesson = lessonsList[lIdx - 1];
    return isLessonCompleted(prevLesson);
  };

  const areAllLessonsCompleted = (topic: SubjectTopic): boolean => {
    const lessons = topic.lessons || [];
    if (lessons.length === 0) return true;
    return lessons.every((l) => isLessonCompleted(l));
  };

  const getTopicProblemStats = (topicName: string) => {
    const topicProblems = problems.filter((p) => {
      if (p.subjectTopicId && subject.topics) {
        const topicObj = subject.topics.find((t) => t.id === p.subjectTopicId);
        if (topicObj && topicObj.name.toLowerCase() === topicName.toLowerCase()) return true;
      }
      if (p.topic && p.topic.toLowerCase() === topicName.toLowerCase()) return true;
      return false;
    });
    const count = topicProblems.length;
    const solved = topicProblems.filter((p) => p.userSubmissionStatus === 'ACCEPTED' || p.isSolved || p.accepted).length;
    return { count, solved, percent: count > 0 ? Math.round((solved / count) * 100) : 0 };
  };

  const completedTopicsCount = topics.filter((t) => isTopicExamPassed(t)).length;
  const progressPercent = topics.length > 0 ? Math.round((completedTopicsCount / topics.length) * 100) : 0;
  const totalLessonsCount = topics.reduce((acc, t) => acc + (t.lessons?.length || 0), 0);
  const totalProblemsCount = problems.length;

  const allLessons = topics.flatMap((t) => t.lessons || []);
  const completedLessonsCount = allLessons.filter((l) => isLessonCompleted(l)).length;
  const solvedProblemsCount = problems.filter((p) => p.userSubmissionStatus === 'ACCEPTED' || p.isSolved || p.accepted).length;
  const attemptedProblemsCount = problems.filter((p) => {
    const isSolved = p.userSubmissionStatus === 'ACCEPTED' || p.isSolved || p.accepted;
    const isAttempted = p.userSubmissionStatus && p.userSubmissionStatus !== 'NONE';
    return !isSolved && isAttempted;
  }).length;
  const notStartedProblemsCount = totalProblemsCount - solvedProblemsCount - attemptedProblemsCount;

  const allLearningOutcomes: { id: string; title: string; lessonId: string; lessonTitle: string; achieved: boolean }[] = [];
  allLessons.forEach((lesson) => {
    if (lesson.learningObjectivesJson) {
      try {
        const objectives = JSON.parse(lesson.learningObjectivesJson) as { id: string; title: string; description?: string }[];
        objectives.forEach((obj) => {
          allLearningOutcomes.push({
            id: obj.id,
            title: obj.title,
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            achieved: isLessonCompleted(lesson),
          });
        });
      } catch (e) { }
    }
  });
  const achievedOutcomesCount = allLearningOutcomes.filter((o) => o.achieved).length;
  const totalOutcomesCount = allLearningOutcomes.length;

  const getSubjectIcon = (code: string) => {
    const c = code.toUpperCase();
    if (c.includes('SQL') || c.includes('CSDL')) return <Database className="w-5 h-5 text-white" />;
    if (c.includes('HTML') || c.includes('CSS') || c.includes('WEB')) return <Layout className="w-5 h-5 text-white" />;
    if (c.includes('JS') || c.includes('JAVA') || c.includes('PY')) return <Code2 className="w-5 h-5 text-white" />;
    return <BookOpen className="w-5 h-5 text-white" />;
  };

  const getLearningOutcomes = (code: string) => {
    const c = code.toUpperCase();
    if (c.includes('SQL') || c.includes('CSDL')) return ['Hiểu và sử dụng thành thạo SELECT', 'Kết nối và tổng hợp dữ liệu hiệu quả', 'Làm chủ truy vấn phức tạp', 'Tối ưu truy vấn nâng cao'];
    if (c.includes('HTML')) return ['Nắm vững cấu trúc HTML5 cơ bản', 'Tạo liên kết, chèn hình ảnh, bảng dữ liệu', 'Xây dựng biểu mẫu nhập liệu', 'Hoàn thiện dự án giao diện thực tế'];
    if (c.includes('CSS')) return ['Làm chủ CSS Selectors & Box Model', 'Dàn trang với Flexbox & Grid Layout', 'Thiết kế Responsive đa thiết bị', 'Tạo hiệu ứng Animation & Transition'];
    if (c.includes('JS')) return ['Nắm vững cú pháp ES6+ & Biến/Hàm', 'Thao tác DOM Tree trực tiếp', 'Xử lý sự kiện & Async/Await', 'Kết nối Fetch API & Render động'];
    return ['Nắm vững kiến thức cơ bản đến nâng cao', 'Thực hành bài tập thực tế', 'Xây dựng tư duy phân tích', 'Hoàn thành bài kiểm tra cuối học phần'];
  };

  const formatLearningTime = (totalSeconds: number) => {
    if (!totalSeconds || totalSeconds <= 0) return '0 phút';
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);

    if (hours > 0) {
      return minutes > 0 ? `${hours} giờ ${minutes} phút` : `${hours} giờ`;
    }
    return minutes > 0 ? `${minutes} phút` : '1 phút';
  };

  const formatLastLearnedDate = (dateStr?: string | null) => {
    if (!dateStr) {
      if (lessonProgresses && lessonProgresses.length > 0) {
        return new Date().toLocaleDateString('vi-VN');
      }
      return 'Chưa có';
    }
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('vi-VN');
    } catch (e) {
      return new Date().toLocaleDateString('vi-VN');
    }
  };

  if (loading) {
    return (
      <div className="w-full py-20 flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
        <p className="text-xs text-stone-500 font-bold animate-pulse">Đang tải thông tin học phần...</p>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col animate-fadeIn p-0 font-sans h-full overflow-hidden">
      <div className="w-full flex-1 bg-transparent overflow-hidden flex flex-col lg:flex-row h-full text-left font-sans select-none">
        
        <aside className="w-full lg:w-[240px] shrink-0 bg-white/80 backdrop-blur-md border-b lg:border-b-0 lg:border-r border-stone-200/70 p-4 space-y-4 flex flex-col justify-between select-none h-full overflow-y-auto shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-stone-150">
              <button
                type="button"
                onClick={onBackToCatalog}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition-all cursor-pointer border-none shrink-0"
                title="Quay về danh sách học phần"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black text-stone-900 leading-tight truncate">
                  {subject.name}
                </h2>
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  <span className="px-2 py-0.5 rounded-lg bg-stone-100 text-stone-700 font-mono font-black text-[9.5px]">
                    MÃ: {subject.code}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-orange-50 text-orange-700 font-extrabold text-[9.5px]">
                    {totalLessonsCount || 3} bài
                  </span>
                </div>
              </div>
            </div>

            <nav className="space-y-1">
              {[
                { id: 'dashboard', label: 'Thống kê & phân tích', icon: <BarChart3 className="w-4 h-4" />, badge: null },
                { id: 'roadmap', label: 'Lộ trình học tập', icon: <Layers className="w-4 h-4" />, badge: totalLessonsCount },
                { id: 'dkt_mastery', label: 'Phân tích năng lực', icon: <BrainCircuit className="w-4 h-4" />, badge: 'AI' },
                { id: 'exercises', label: 'Bài tập thực hành', icon: <PenLine className="w-4 h-4" />, badge: totalProblemsCount },
                { id: 'notifications', label: 'Thông báo', icon: <Bell className="w-4 h-4" />, badge: null },
                { id: 'overview', label: 'Thông tin học phần', icon: <Info className="w-4 h-4" />, badge: null },
              ].map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-[12.5px] font-extrabold transition-all cursor-pointer border-none text-left ${
                      isActive
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md'
                        : 'text-stone-700 hover:bg-stone-100/80 hover:text-stone-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <span className={isActive ? 'text-white' : 'text-stone-400'}>{tab.icon}</span>
                      <span className="truncate">{tab.label}</span>
                    </div>
                    {tab.badge !== null && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black shrink-0 ${
                        isActive ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-500'
                      }`}>
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3 pt-3 border-t border-stone-150">
            <div className="p-3 bg-stone-50 rounded-2xl border border-stone-200/80 space-y-1">
              <span className="text-[9.5px] font-extrabold text-stone-400 block uppercase tracking-wider">MÃ MỜI NHÓM</span>
              <div className="flex items-center justify-between">
                <strong className="text-sm font-black text-orange-600 font-mono">
                  {subject.code || '512379'}
                </strong>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(subject.code || '512379')}
                  className="p-1 text-stone-400 hover:text-orange-600 rounded-lg hover:bg-white transition-colors cursor-pointer border-none bg-transparent"
                  title="Sao chép mã"
                >
                  <FileText className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-extrabold rounded-2xl transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none"
            >
              <RefreshCw className="w-3.5 h-3.5 text-stone-500" />
              <span>Làm mới dữ liệu</span>
            </button>
          </div>
        </aside>

        <main className="flex-1 min-w-0 bg-transparent p-5 sm:p-7 space-y-5 text-left font-sans h-full overflow-y-auto">
          {activeTab !== 'dashboard' && activeTab !== 'roadmap' && activeTab !== 'dkt_mastery' && activeTab !== 'exercises' && activeTab !== 'notifications' && activeTab !== 'overview' && activeTab !== 'info' && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-3 border-b border-stone-200/60">
              <h2 className="text-lg sm:text-xl font-black text-stone-900 tracking-tight">
                {((tab: string) => {
                  if (tab === 'exams') return 'Bài kiểm tra học phần';
                  if (tab === 'resources') return 'Tài nguyên & Tài liệu';
                  if (tab === 'discussions') return 'Thảo luận học tập';
                  if (tab === 'achievements') return 'Thành tích học tập';
                  return 'Thông tin học phần';
                })(activeTab)}
              </h2>

              <div className="flex items-center gap-2 flex-wrap text-xs">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200/80 shadow-2xs text-stone-700 font-medium">
                  <span className="text-[10.5px] font-extrabold text-stone-400 uppercase">TỪ</span>
                  <input
                    type="date"
                    className="border-none bg-transparent font-mono font-bold text-xs text-stone-800 focus:outline-none cursor-pointer"
                    defaultValue="2026-08-23"
                  />
                </div>

                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200/80 shadow-2xs text-stone-700 font-medium">
                  <span className="text-[10.5px] font-extrabold text-stone-400 uppercase">ĐẾN</span>
                  <input
                    type="date"
                    className="border-none bg-transparent font-mono font-bold text-xs text-stone-800 focus:outline-none cursor-pointer"
                    defaultValue="2026-09-05"
                  />
                </div>

                <button
                  type="button"
                  className="px-4 py-1.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer border-none active:scale-95"
                >
                  Lọc
                </button>
              </div>
            </div>
          )}
          {activeTab === 'dashboard' && (
            <div className="animate-fadeIn font-sans">
              {dashboardAnalyticsLoading && !dashboardAnalytics ? (
                <div className="w-full py-16 flex flex-col items-center justify-center space-y-3 bg-white rounded-2xl border border-stone-200/80">
                  <div className="w-9 h-9 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
                  <p className="text-xs text-stone-500 font-bold animate-pulse">Đang tải dữ liệu học tập cá nhân...</p>
                </div>
              ) : (() => {
                const studentDisplayName = dashboardAnalytics?.studentInfo?.name || student?.name || user?.name || 'Học viên';
                const dbTotalLessons = dashboardAnalytics?.totalLessonsCount ?? totalLessonsCount;
                const dbCompletedLessons = dashboardAnalytics?.completedLessonsCount ?? completedLessonsCount;
                const dbSolvedProblems = dashboardAnalytics?.solvedProblemsCount ?? solvedProblemsCount;
                const dbTotalProblems = dashboardAnalytics?.totalProblemsCount ?? totalProblemsCount;
                const dbAverageScore = dashboardAnalytics?.averageScore ?? 0;
                const dbLearningSeconds = dashboardAnalytics?.totalLearningSeconds ?? subjectStats?.totalLearningSeconds ?? 0;
                const dbStreakDays = dashboardAnalytics?.learningStreakDays ?? 1;

                const dbPracticeTotal = (dashboardAnalytics?.practiceProblemsCount != null && dashboardAnalytics.practiceProblemsCount > 0)
                  ? dashboardAnalytics.practiceProblemsCount
                  : (problems && problems.length > 0 ? problems.length : 1);
                const dbPracticeSolved = dashboardAnalytics?.practiceSolvedCount ?? Math.min(dbSolvedProblems, dbPracticeTotal);

                const dbAiTotal = dashboardAnalytics?.aiInsertedProblemsCount ?? 0;
                const dbAiSolved = dashboardAnalytics?.aiInsertedSolvedCount ?? 0;

                const dist = dashboardAnalytics?.problemDistribution || {
                  total: dbSolvedProblems,
                  excellent: { count: 0, percent: 0 },
                  good: { count: 0, percent: 0 },
                  average: { count: 0, percent: 0 },
                  weak: { count: 0, percent: 0 },
                };

                const timelineNodes = dashboardAnalytics?.dailyTimeline && dashboardAnalytics.dailyTimeline.length > 0
                  ? dashboardAnalytics.dailyTimeline
                  : [
                    { date: '28/7', lessonCount: 1, timeMinutes: 80 },
                    { date: '29/7', lessonCount: 3, timeMinutes: 140 },
                    { date: '30/7', lessonCount: 1, timeMinutes: 90 },
                    { date: '31/7', lessonCount: 2, timeMinutes: 120 },
                    { date: '1/8', lessonCount: 6, timeMinutes: 200 },
                    { date: '2/8', lessonCount: 5, timeMinutes: 190 },
                    { date: '3/8', lessonCount: 4, timeMinutes: 150 },
                  ];

                const rawMaxTime = Math.max(...timelineNodes.map((n: any) => n.timeMinutes || 0), 20);
                const maxTimelineTime = Math.max(Math.ceil(rawMaxTime / 40) * 40, 120);

                const rawMaxLesson = Math.max(...timelineNodes.map((n: any) => n.lessonCount || 0), 2);
                const maxTimelineLesson = Math.max(Math.ceil(rawMaxLesson / 4) * 4, 8);

                const createSplinePath = (pts: { x: number; y: number }[]) => {
                  if (!pts || pts.length === 0) return '';
                  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
                  let path = `M ${pts[0].x} ${pts[0].y}`;
                  for (let i = 0; i < pts.length - 1; i++) {
                    const curr = pts[i];
                    const next = pts[i + 1];
                    const cx1 = curr.x + (next.x - curr.x) / 2;
                    const cy1 = curr.y;
                    const cx2 = curr.x + (next.x - curr.x) / 2;
                    const cy2 = next.y;
                    path += ` C ${cx1} ${cy1}, ${cx2} ${cy2}, ${next.x} ${next.y}`;
                  }
                  return path;
                };

                const bluePoints = timelineNodes.map((d: any, i: number) => ({
                  x: 60 + i * 72,
                  y: 225 - (Math.min(d.timeMinutes || 0, maxTimelineTime) / maxTimelineTime) * 200,
                }));

                const greenPoints = timelineNodes.map((d: any, i: number) => ({
                  x: 60 + i * 72,
                  y: 225 - (Math.min(d.lessonCount || 0, maxTimelineLesson) / maxTimelineLesson) * 200,
                }));

                const bluePath = createSplinePath(bluePoints);
                const greenPath = createSplinePath(greenPoints);

                const chapterScoresList = dashboardAnalytics?.chapterScores && dashboardAnalytics.chapterScores.length > 0
                  ? dashboardAnalytics.chapterScores
                  : topics.map((t, idx) => ({
                    chapterIndex: idx + 1,
                    topicName: t.name,
                    scorePercent: idx === 0 ? 90 : idx === 1 ? 75 : idx === 2 ? 82 : 65,
                  }));

                const skillMasteryList = dashboardAnalytics?.skillMastery && dashboardAnalytics.skillMastery.length > 0
                  ? dashboardAnalytics.skillMastery
                  : [
                    { skill: 'HTML/CSS', percent: 85 },
                    { skill: 'JavaScript cơ bản', percent: 70 },
                    { skill: 'UI/UX Responsive Design', percent: 60 },
                    { skill: 'Git & GitHub', percent: 65 },
                    { skill: 'Debug & Test', percent: 55 },
                  ];

                const leaderboardList = dashboardAnalytics?.weeklyLeaderboard && dashboardAnalytics.weeklyLeaderboard.length > 0
                  ? dashboardAnalytics.weeklyLeaderboard
                  : [
                    { rank: 1, name: 'Trần Minh Đức', score: 920, isCurrent: false },
                    { rank: 2, name: studentDisplayName, score: 850, isCurrent: true },
                    { rank: 3, name: 'Lê Hoàng Nam', score: 790, isCurrent: false },
                    { rank: 4, name: 'Phạm Thu Hà', score: 720, isCurrent: false },
                    { rank: 5, name: 'Đỗ Thanh Tùng', score: 680, isCurrent: false },
                  ];

                const overallPercent = dashboardAnalytics?.overview?.overallProgressPercent ?? progressPercent;
                const completedChaptersCount = dashboardAnalytics?.overview?.completedTopicsCount ?? completedTopicsCount;
                const totalChaptersCount = dashboardAnalytics?.overview?.totalTopicsCount ?? topics.length;
                const nextGoalText = dashboardAnalytics?.overview?.nextGoal?.title || 'Hoàn thành Bài 3: Biểu mẫu HTML trong chương 3';
                const weeklyGoalSolved = dashboardAnalytics?.overview?.weeklyGoal?.solved ?? dbSolvedProblems;
                const weeklyGoalTarget = dashboardAnalytics?.overview?.weeklyGoal?.target ?? Math.max(dbTotalProblems, 5);

                const circumference = 2 * Math.PI * 38;
                const excDash = ((dist.excellent?.percent || 0) / 100) * circumference;
                const goodDash = ((dist.good?.percent || 0) / 100) * circumference;
                const avgDash = ((dist.average?.percent || 0) / 100) * circumference;
                const weakDash = ((dist.weak?.percent || 0) / 100) * circumference;

                const excOffset = 0;
                const goodOffset = -excDash;
                const avgOffset = -(excDash + goodDash);
                const weakOffset = -(excDash + goodDash + avgDash);

                return (
                  <div className="flex flex-col xl:flex-row gap-5 items-start">

                    <div className="flex-1 min-w-0 space-y-5">

                      <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs relative overflow-hidden flex items-center justify-between min-h-[110px]">
                        <div className="space-y-1 z-10 max-w-md">
                          <h1 className="text-xl font-black text-stone-900 flex items-center gap-2 tracking-tight">
                            <span className="text-amber-500">🔥</span>
                            <span>Xin chào, {studentDisplayName}!</span>
                            <span>👋</span>
                          </h1>
                          <p className="text-xs text-stone-500 font-medium">
                            Hôm nay là một ngày tuyệt vời để học hỏi và tiến bộ!
                          </p>
                        </div>

                        <div className="w-[180px] h-[90px] shrink-0 relative z-10 hidden sm:block">
                          <img
                            src="/assets/dashboard-welcome-illustration.png"
                            alt="Dashboard Welcome Illustration"
                            className="w-full h-full object-contain object-right"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="bg-white rounded-2xl p-3.5 border border-stone-200/80 shadow-xs space-y-2">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                              <BookOpen className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-stone-400 block uppercase leading-none">Tổng bài học</span>
                              <span className="text-lg font-black text-stone-900 font-mono leading-tight">{dbTotalLessons}</span>
                            </div>
                          </div>
                          <span className="text-[10px] text-stone-400 font-medium block">
                            Đã hoàn thành {dbCompletedLessons} bài
                          </span>
                        </div>

                        <div className="bg-white rounded-2xl p-3.5 border border-stone-200/80 shadow-xs space-y-2">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                              <CheckSquare className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-stone-400 block uppercase leading-none">Bài tập thực hành</span>
                              <span className="text-lg font-black text-stone-900 font-mono leading-tight">{dbPracticeSolved}</span>
                            </div>
                          </div>
                          <span className="text-[10px] text-stone-400 font-medium block">
                            {dbPracticeSolved}/{dbPracticeTotal} bài học phần
                          </span>
                        </div>

                        <div className="bg-white rounded-2xl p-3.5 border border-purple-200/80 bg-purple-50/20 shadow-xs space-y-2">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                              <Bot className="w-4 h-4 text-purple-700" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-purple-700 block uppercase leading-none">Bài AI tạo bổ sung</span>
                              <span className="text-lg font-black text-purple-950 font-mono leading-tight">{dbAiSolved}</span>
                            </div>
                          </div>
                          <span className="text-[10px] text-purple-600 font-medium block">
                            {dbAiSolved}/{dbAiTotal} bài AI Insert
                          </span>
                        </div>

                        <div className="bg-white rounded-2xl p-3.5 border border-stone-200/80 shadow-xs space-y-2">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                              <Clock className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-stone-400 block uppercase leading-none">Thời gian học</span>
                              <span className="text-lg font-black text-stone-900 font-mono leading-tight">
                                {formatLearningTime(dbLearningSeconds)}
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] text-stone-400 font-medium block">
                            Tuần này
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">

                        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl p-4 border border-stone-200/80 shadow-xs flex flex-col justify-between h-[430px]">
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-stone-100 pb-2.5 mb-3">
                            <h3 className="text-sm font-extrabold text-stone-900">Tiến độ học tập theo thời gian</h3>
                            <div className="flex items-center gap-4 text-[10.5px] font-extrabold">
                              <span className="flex items-center gap-1.5 text-emerald-600">
                                <span className="w-3 h-0.5 bg-emerald-500 rounded-full" />
                                Bài học hoàn thành
                              </span>
                              <span className="flex items-center gap-1.5 text-blue-600">
                                <span className="w-3 h-0.5 bg-blue-500 rounded-full" />
                                Thời gian học (phút)
                              </span>
                            </div>
                          </div>

                          <div className="relative w-full flex-1 pt-1 pb-1">
                            <svg
                              className="w-full h-full"
                              viewBox="0 0 540 280"
                              fill="none"
                              onMouseLeave={() => setHoveredTimelineIndex(null)}
                            >
                              <line x1="40" y1="25" x2="500" y2="25" stroke="#F5F5F4" strokeDasharray="3 3" />
                              <line x1="40" y1="75" x2="500" y2="75" stroke="#F5F5F4" strokeDasharray="3 3" />
                              <line x1="40" y1="125" x2="500" y2="125" stroke="#F5F5F4" strokeDasharray="3 3" />
                              <line x1="40" y1="175" x2="500" y2="175" stroke="#F5F5F4" strokeDasharray="3 3" />
                              <line x1="40" y1="225" x2="500" y2="225" stroke="#D6D3D1" strokeWidth="1.5" />

                              <text x="30" y="29" textAnchor="end" className="text-[10.5px] font-mono font-bold fill-stone-400">{maxTimelineLesson}</text>
                              <text x="30" y="79" textAnchor="end" className="text-[10.5px] font-mono font-bold fill-stone-400">{Math.round(maxTimelineLesson * 0.75)}</text>
                              <text x="30" y="129" textAnchor="end" className="text-[10.5px] font-mono font-bold fill-stone-400">{Math.round(maxTimelineLesson * 0.5)}</text>
                              <text x="30" y="179" textAnchor="end" className="text-[10.5px] font-mono font-bold fill-stone-400">{Math.round(maxTimelineLesson * 0.25)}</text>
                              <text x="30" y="229" textAnchor="end" className="text-[10.5px] font-mono font-bold fill-stone-400">0</text>

                              <text x="510" y="29" textAnchor="start" className="text-[10.5px] font-mono font-bold fill-stone-400">{maxTimelineTime}</text>
                              <text x="510" y="79" textAnchor="start" className="text-[10.5px] font-mono font-bold fill-stone-400">{Math.round(maxTimelineTime * 0.75)}</text>
                              <text x="510" y="129" textAnchor="start" className="text-[10.5px] font-mono font-bold fill-stone-400">{Math.round(maxTimelineTime * 0.5)}</text>
                              <text x="510" y="179" textAnchor="start" className="text-[10.5px] font-mono font-bold fill-stone-400">{Math.round(maxTimelineTime * 0.25)}</text>
                              <text x="510" y="229" textAnchor="start" className="text-[10.5px] font-mono font-bold fill-stone-400">0</text>

                              <path d={bluePath} fill="none" stroke="#3B82F6" strokeWidth="3.5" strokeLinecap="round" />

                              <path d={greenPath} fill="none" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />

                              {timelineNodes.map((pt: any, pIdx: number) => {
                                const cx = 60 + pIdx * 72;
                                const cyBlue = 225 - (Math.min(pt.timeMinutes || 0, maxTimelineTime) / maxTimelineTime) * 200;
                                const cyGreen = 225 - (Math.min(pt.lessonCount || 0, maxTimelineLesson) / maxTimelineLesson) * 200;
                                const isHovered = hoveredTimelineIndex === pIdx;
                                return (
                                  <g
                                    key={pIdx}
                                    className="cursor-pointer"
                                    onMouseEnter={() => setHoveredTimelineIndex(pIdx)}
                                  >
                                    <rect x={cx - 30} y="15" width="60" height="225" fill="transparent" />

                                    {isHovered && (
                                      <line x1={cx} y1="25" x2={cx} y2="225" stroke="#F97316" strokeDasharray="3 3" strokeWidth="1.5" />
                                    )}

                                    <circle cx={cx} cy={cyBlue} r={isHovered ? "7.5" : "5.5"} fill="#3B82F6" stroke="#FFFFFF" strokeWidth="2.5" className="transition-all duration-150" />
                                    <circle cx={cx} cy={cyGreen} r={isHovered ? "7.5" : "5.5"} fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" className="transition-all duration-150" />
                                    <text x={cx} y="248" textAnchor="middle" className={`text-[11px] font-mono transition-all ${isHovered ? 'fill-orange-600 font-black text-[12px]' : 'fill-stone-600 font-bold'}`}>
                                      {pt.date}
                                    </text>
                                  </g>
                                );
                              })}
                            </svg>

                            {hoveredTimelineIndex !== null && timelineNodes[hoveredTimelineIndex] && (() => {
                              const activeNode = timelineNodes[hoveredTimelineIndex];
                              const tooltipLeft = 60 + hoveredTimelineIndex * 72 - 45;
                              return (
                                <div
                                  style={{ left: `${Math.max(10, Math.min(tooltipLeft, 400))}px` }}
                                  className="absolute top-[35px] bg-stone-900 text-white rounded-lg p-2.5 text-[10px] shadow-xl border border-stone-800 z-20 space-y-0.5 transition-all duration-200 pointer-events-none"
                                >
                                  <span className="font-bold font-mono text-amber-400 block border-b border-stone-800 pb-1 mb-1">Ngày {activeNode.date}</span>
                                  <span className="block text-stone-200 flex items-center justify-between gap-3">
                                    <span>Bài học hoàn thành:</span>
                                    <strong className="text-emerald-400 font-mono">{activeNode.lessonCount || 0} bài</strong>
                                  </span>
                                  <span className="block text-stone-200 flex items-center justify-between gap-3">
                                    <span>Thời gian học:</span>
                                    <strong className="text-blue-400 font-mono">{activeNode.timeMinutes || 0} phút</strong>
                                  </span>
                                </div>
                              );
                            })()}

                          </div>
                        </div>

                        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl p-4 border border-stone-200/80 shadow-xs flex flex-col justify-between h-[430px]">
                          <h3 className="text-sm font-extrabold text-stone-900 border-b border-stone-100 pb-2.5 mb-3">
                            Phân bố kết quả bài tập
                          </h3>

                          <div className="flex-1 flex flex-col items-center justify-center gap-5 pt-1 pb-1">
                            <div className="relative w-44 h-44 shrink-0">
                              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="38" stroke="#F5F5F4" strokeWidth="16" fill="transparent" />
                                {dist.excellent?.percent > 0 && (
                                  <circle cx="50" cy="50" r="38" stroke="#10B981" strokeWidth="16" strokeDasharray={`${excDash} ${circumference - excDash}`} strokeDashoffset={excOffset} fill="transparent" />
                                )}
                                {dist.good?.percent > 0 && (
                                  <circle cx="50" cy="50" r="38" stroke="#3B82F6" strokeWidth="16" strokeDasharray={`${goodDash} ${circumference - goodDash}`} strokeDashoffset={goodOffset} fill="transparent" />
                                )}
                                {dist.average?.percent > 0 && (
                                  <circle cx="50" cy="50" r="38" stroke="#F59E0B" strokeWidth="16" strokeDasharray={`${avgDash} ${circumference - avgDash}`} strokeDashoffset={avgOffset} fill="transparent" />
                                )}
                                {dist.weak?.percent > 0 && (
                                  <circle cx="50" cy="50" r="38" stroke="#EF4444" strokeWidth="16" strokeDasharray={`${weakDash} ${circumference - weakDash}`} strokeDashoffset={weakOffset} fill="transparent" />
                                )}
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="text-3xl font-black text-stone-900 font-mono leading-none">{dist.total ?? dbSolvedProblems}</span>
                                <span className="text-[9px] font-extrabold text-stone-400 uppercase tracking-wider mt-1">Bài tập đã nộp</span>
                              </div>

                            </div>

                            <div className="w-full space-y-2 text-xs">
                              <div className="flex items-center justify-between p-1.5 rounded-lg hover:bg-stone-50 transition-colors">
                                <span className="flex items-center gap-2 font-semibold text-stone-700">
                                  <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                                  Xuất sắc (90-100%)
                                </span>
                                <span className="font-mono font-bold text-stone-900">{dist.excellent?.count ?? 0} ({dist.excellent?.percent ?? 0}%)</span>
                              </div>
                              <div className="flex items-center justify-between p-1.5 rounded-lg hover:bg-stone-50 transition-colors">
                                <span className="flex items-center gap-2 font-semibold text-stone-700">
                                  <span className="w-3 h-3 rounded-full bg-blue-500 shrink-0" />
                                  Giỏi (70-89%)
                                </span>
                                <span className="font-mono font-bold text-stone-900">{dist.good?.count ?? 0} ({dist.good?.percent ?? 0}%)</span>
                              </div>
                              <div className="flex items-center justify-between p-1.5 rounded-lg hover:bg-stone-50 transition-colors">
                                <span className="flex items-center gap-2 font-semibold text-stone-700">
                                  <span className="w-3 h-3 rounded-full bg-amber-500 shrink-0" />
                                  Trung bình (50-69%)
                                </span>
                                <span className="font-mono font-bold text-stone-900">{dist.average?.count ?? 0} ({dist.average?.percent ?? 0}%)</span>
                              </div>
                              <div className="flex items-center justify-between p-1.5 rounded-lg hover:bg-stone-50 transition-colors">
                                <span className="flex items-center gap-2 font-semibold text-stone-700">
                                  <span className="w-3 h-3 rounded-full bg-red-500 shrink-0" />
                                  Yếu (&lt;50%)
                                </span>
                                <span className="font-mono font-bold text-stone-900">{dist.weak?.count ?? 0} ({dist.weak?.percent ?? 0}%)</span>
                              </div>
                            </div>

                          </div>
                        </div>

                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">

                        <div className="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-xs flex flex-col justify-between h-[350px] relative">
                          <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-1.5">
                            <h3 className="text-sm font-extrabold text-stone-900">Thời gian học theo ngày</h3>

                            <div className="flex items-center gap-3.5 text-[11px] font-black">
                              <span className="flex items-center gap-1.5 text-purple-600">
                                <span className="w-2.5 h-2.5 rounded bg-purple-500" /> Thời gian học
                              </span>
                              <span className="flex items-center gap-1.5 text-orange-600">
                                <span className="w-3 h-0.5 bg-orange-500 rounded-full" /> Số bài hoàn thành
                              </span>
                            </div>
                          </div>

                          <div className="relative w-full flex-1 pt-0 pb-0 overflow-hidden">

                            {hoveredDailyTimeIndex !== null && timelineNodes[hoveredDailyTimeIndex] && (() => {
                              const activeNode = timelineNodes[hoveredDailyTimeIndex];
                              const idx = hoveredDailyTimeIndex;
                              const bx = 68 + idx * 58;
                              const leftPercent = (bx / 490) * 100;

                              const timeVal = activeNode.timeMinutes ?? 0;
                              const lessonVal = activeNode.lessonCount ?? 0;
                              const barH = Math.min(Math.round((timeVal / maxTimelineTime) * 160), 160);
                              const barTopY = 172 - barH;
                              const circleY = 172 - Math.min((lessonVal / maxTimelineLesson) * 160, 160);

                              const targetY = Math.min(barH > 0 ? barTopY : 172, circleY);
                              const topPercent = (targetY / 235) * 100;
                              const isNearTop = targetY < 45;

                              const alignClass = idx === 0 ? 'translate-x-0' : idx === timelineNodes.length - 1 ? '-translate-x-full' : '-translate-x-1/2';

                              return (
                                <div
                                  style={{ left: `${leftPercent}%`, top: `${topPercent}%` }}
                                  className={`absolute ${alignClass} ${isNearTop ? 'translate-y-3' : '-translate-y-full -mt-2.5'} bg-stone-900 text-white text-[10px] rounded-md px-2.5 py-1.5 shadow-xl border border-stone-800 z-30 pointer-events-none transition-all duration-150 ease-out whitespace-nowrap animate-fade-in`}
                                >
                                  <span className="font-bold text-amber-400 block border-b border-stone-800 pb-0.5 mb-1">
                                    Ngày {activeNode.date}
                                  </span>
                                  <span className="block text-stone-200">
                                    Học: <strong className="text-purple-400 font-mono">{activeNode.timeMinutes ?? 0} phút</strong> | Xong: <strong className="text-orange-400 font-mono">{activeNode.lessonCount ?? 0} bài</strong>
                                  </span>
                                </div>
                              );
                            })()}

                            <svg className="w-full h-full" viewBox="0 0 490 235" fill="none">
                              <line x1="40" y1="12" x2="450" y2="12" stroke="#F5F5F4" strokeDasharray="3 3" />
                              <line x1="40" y1="52" x2="450" y2="52" stroke="#F5F5F4" strokeDasharray="3 3" />
                              <line x1="40" y1="92" x2="450" y2="92" stroke="#F5F5F4" strokeDasharray="3 3" />
                              <line x1="40" y1="132" x2="450" y2="132" stroke="#F5F5F4" strokeDasharray="3 3" />

                              <line x1="40" y1="172" x2="450" y2="172" stroke="#D1D5DB" strokeWidth="1.5" />

                              <text x="32" y="16" textAnchor="end" className="text-[13.5px] font-mono font-medium fill-stone-600">{maxTimelineTime}</text>
                              <text x="32" y="56" textAnchor="end" className="text-[13.5px] font-mono font-medium fill-stone-600">{Math.round(maxTimelineTime * 0.75)}</text>
                              <text x="32" y="96" textAnchor="end" className="text-[13.5px] font-mono font-medium fill-stone-600">{Math.round(maxTimelineTime * 0.5)}</text>
                              <text x="32" y="136" textAnchor="end" className="text-[13.5px] font-mono font-medium fill-stone-600">{Math.round(maxTimelineTime * 0.25)}</text>
                              <text x="32" y="176" textAnchor="end" className="text-[13.5px] font-mono font-medium fill-stone-600">0</text>

                              <text x="458" y="16" textAnchor="start" className="text-[13.5px] font-mono font-medium fill-stone-600">{maxTimelineLesson}</text>
                              <text x="458" y="56" textAnchor="start" className="text-[13.5px] font-mono font-medium fill-stone-600">{Math.round(maxTimelineLesson * 0.75)}</text>
                              <text x="458" y="96" textAnchor="start" className="text-[13.5px] font-mono font-medium fill-stone-600">{Math.round(maxTimelineLesson * 0.5)}</text>
                              <text x="458" y="136" textAnchor="start" className="text-[13.5px] font-mono font-medium fill-stone-600">{Math.round(maxTimelineLesson * 0.25)}</text>
                              <text x="458" y="176" textAnchor="start" className="text-[13.5px] font-mono font-medium fill-stone-600">0</text>

                              {(() => {
                                const lessonPoints = timelineNodes.map((b: any, i: number) => {
                                  const lessonVal = b.lessonCount ?? 0;
                                  return {
                                    x: 68 + i * 58,
                                    y: 172 - Math.min((lessonVal / maxTimelineLesson) * 160, 160)
                                  };
                                });
                                const lessonSplinePath = createSplinePath(lessonPoints);
                                return (
                                  <path d={lessonSplinePath} fill="none" stroke="#F97316" strokeWidth="3.5" strokeLinecap="round" />
                                );
                              })()}

                              {timelineNodes.map((b: any, i: number) => {
                                const bx = 68 + i * 58;
                                const timeVal = b.timeMinutes ?? 0;
                                const lessonVal = b.lessonCount ?? 0;
                                const barH = Math.min(Math.round((timeVal / maxTimelineTime) * 160), 160);
                                const circleY = 172 - Math.min((lessonVal / maxTimelineLesson) * 160, 160);
                                const isHovered = hoveredDailyTimeIndex === i;
                                return (
                                  <g
                                    key={i}
                                    className="cursor-pointer transition-all"
                                    onMouseEnter={() => setHoveredDailyTimeIndex(i)}
                                    onMouseLeave={() => setHoveredDailyTimeIndex(null)}
                                  >
                                    <rect x={bx - 16} y="8" width="32" height="175" fill="transparent" />
                                    {barH > 0 && (
                                      <rect
                                        x={bx - 12}
                                        y={172 - barH}
                                        width="24"
                                        height={barH}
                                        rx="5"
                                        fill={isHovered ? "#9333EA" : "#A855F7"}
                                        opacity={isHovered ? 1 : 0.88}
                                        className="transition-all duration-150"
                                      />
                                    )}
                                    <circle cx={bx} cy={circleY} r={isHovered ? "7.5" : "5.5"} fill="#F97316" stroke="#FFFFFF" strokeWidth="2.5" className="transition-all duration-150" />

                                    <line x1={bx} y1="172" x2={bx} y2="177" stroke="#9CA3AF" strokeWidth="1.5" />

                                    <text x={bx} y="196" textAnchor="middle" className={`text-[13.5px] font-mono ${isHovered ? 'fill-purple-700 font-bold text-[14px]' : 'fill-stone-600 font-medium'}`}>{b.date}</text>
                                  </g>
                                );
                              })}
                            </svg>
                          </div>
                        </div>

                        {(() => {
                          const defaultSkills = [
                            { skill: 'Cấu trúc & Cú pháp SELECT', lessonTitle: 'Tổng quan về SELECT & WHERE', percent: 100 },
                            { skill: 'Điều kiện lọc dữ liệu WHERE (>= 8.0)', lessonTitle: 'Tổng quan về SELECT & WHERE', percent: 100 },
                            { skill: 'Kết nối 2 bảng với INNER JOIN', lessonTitle: 'Mệnh đề JOIN & Kết nối bảng', percent: 0 },
                            { skill: 'Gộp nhóm dữ liệu GROUP BY & HAVING', lessonTitle: 'Tập hợp & GROUP BY', percent: 0 },
                            { skill: 'Hàm tính toán gộp COUNT, SUM, AVG', lessonTitle: 'Hàm tính toán gộp SQL', percent: 0 },
                          ];
                          const skillsData = (dashboardAnalytics?.skillMastery && dashboardAnalytics.skillMastery.length > 0)
                            ? dashboardAnalytics.skillMastery
                            : defaultSkills;

                          const top4Skills = skillsData.slice(0, 4);

                          return (
                            <div className="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-xs flex flex-col justify-between h-[350px]">
                              <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-2 shrink-0">
                                <div>
                                  <h3 className="text-sm font-extrabold text-stone-900">
                                    Mức độ đạt Chuẩn đầu ra
                                  </h3>
                                  <p className="text-[10px] text-stone-600 font-medium">Theo từng bài học phần</p>
                                </div>
                                <div className="flex items-center gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() => setShowAllLosModal(true)}
                                    className="text-xs font-extrabold text-purple-600 hover:text-purple-800 underline underline-offset-2 cursor-pointer transition-colors"
                                  >
                                    Xem tất cả
                                  </button>
                                  <span className="text-[10px] font-mono font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-lg border border-purple-200 shrink-0">
                                    {skillsData.filter((s: any) => s.percent >= 90).length}/{skillsData.length} Chuẩn đầu ra
                                  </span>
                                </div>
                              </div>

                              <div className="flex-1 space-y-2.5 min-h-0 flex flex-col justify-around">
                                {top4Skills.map((item: any, idx: number) => {
                                  const isMastered = item.percent >= 90;
                                  const isProgressing = item.percent > 0 && item.percent < 90;

                                  return (
                                    <div
                                      key={idx}
                                      className={`p-2.5 rounded-xl border transition-all space-y-1.5 shadow-2xs ${isMastered
                                          ? 'bg-emerald-50/40 border-emerald-200/90 hover:bg-emerald-50/80'
                                          : isProgressing
                                            ? 'bg-purple-50/40 border-purple-200/90 hover:bg-purple-50/80'
                                            : 'bg-stone-50/60 border-stone-200/80 hover:bg-white'
                                        }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span className={`w-5 h-5 rounded-md text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${isMastered ? 'bg-emerald-600 text-white' : isProgressing ? 'bg-purple-600 text-white' : 'bg-stone-200 text-stone-600'
                                            }`}>
                                            LO{idx + 1}
                                          </span>
                                          <div className="min-w-0">
                                            <span className="text-xs font-black text-stone-900 truncate block leading-snug" title={item.skill}>
                                              {item.skill}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className="text-xs font-mono font-black text-stone-900">
                                            {item.percent}%
                                          </span>
                                          {isMastered ? (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                              ✓ Đạt
                                            </span>
                                          ) : isProgressing ? (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-purple-100 text-purple-800 border border-purple-300">
                                              ● Đang học
                                            </span>
                                          ) : (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-stone-100 text-stone-600 border border-stone-300">
                                              ○ Chưa học
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="w-full h-2 bg-stone-200/90 rounded-full overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all duration-500 ${isMastered
                                              ? 'bg-gradient-to-r from-emerald-500 to-teal-600'
                                              : isProgressing
                                                ? 'bg-gradient-to-r from-purple-500 to-indigo-600'
                                                : 'bg-stone-300'
                                            }`}
                                          style={{ width: `${Math.max(3, item.percent)}%` }}
                                        />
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

                    <div className="w-full xl:w-[270px] shrink-0 space-y-4">

                      <div className="bg-white rounded-2xl p-4.5 border border-stone-200/80 shadow-xs space-y-3.5">
                        <h3 className="text-[12px] font-extrabold text-stone-900 uppercase tracking-wide border-b border-stone-100 pb-2">
                          Tiến độ học tập tổng quan
                        </h3>

                        <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
                          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                            <circle cx="50" cy="50" r="40" stroke="#F5F5F4" strokeWidth="9" fill="transparent" />
                            <circle
                              cx="50" cy="50" r="40"
                              stroke="#10B981"
                              strokeWidth="9"
                              strokeDasharray={251.2}
                              strokeDashoffset={251.2 - (251.2 * overallPercent) / 100}
                              strokeLinecap="round"
                              fill="transparent"
                            />
                          </svg>
                          <div className="absolute flex flex-col items-center justify-center">
                            <span className="text-2xl font-black text-stone-900 font-mono leading-none">{overallPercent}%</span>
                            <span className="text-[8px] font-bold text-stone-400 uppercase tracking-widest mt-0.5">Hoàn thành</span>
                          </div>
                        </div>

                        <div className="space-y-2.5 pt-2 border-t border-stone-100 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-stone-500 font-medium">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              Đã hoàn thành
                            </span>
                            <span className="font-bold text-stone-900 font-mono">{completedChaptersCount}/{totalChaptersCount} chương</span>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-stone-500 font-medium">
                              <Clock className="w-4 h-4 text-orange-500 shrink-0" />
                              Thời gian học
                            </span>
                            <span className="font-bold text-stone-900 font-mono">{formatLearningTime(dbLearningSeconds)}</span>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-stone-500 font-medium">
                              <Clock className="w-4 h-4 text-blue-500 shrink-0" />
                              Lần học gần nhất
                            </span>
                            <span className="font-bold text-stone-900 font-mono">
                              {formatLastLearnedDate(dashboardAnalytics?.overview?.lastLearnedAt || subjectStats?.lastLearnedAt)}
                            </span>
                          </div>
                        </div>

                        <div className="p-3.5 bg-gradient-to-r from-orange-50 to-amber-50 rounded-xl border border-orange-200/80 space-y-1">
                          <div className="flex items-center gap-1.5 text-orange-700 font-bold text-[11px]">
                            <Target className="w-3.5 h-3.5 text-orange-600" />
                            <span>Mục tiêu tiếp theo</span>
                          </div>
                          <p className="text-[11px] text-stone-700 font-semibold leading-snug">
                            {nextGoalText}
                          </p>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-3.5">
                        <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                          <h3 className="text-[12px] font-extrabold text-stone-900 uppercase tracking-wide">
                            Xếp hạng học phần
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setShowAllLeaderboardModal(true);
                              setLeaderboardSearchQuery('');
                            }}
                            className="text-xs text-orange-600 font-bold hover:text-orange-700 underline cursor-pointer"
                          >
                            <u>Xem tất cả</u>
                          </button>
                        </div>

                        <div className="space-y-2">
                          {leaderboardList.slice(0, 5).map((st: any) => (
                            <div
                              key={st.rank || st.id}
                              className={`p-2.5 rounded-xl flex items-center justify-between text-xs transition-all ${st.isCurrent
                                  ? 'bg-orange-50/90 border border-orange-200 text-stone-900 font-extrabold shadow-2xs'
                                  : 'bg-stone-50/70 hover:bg-stone-100/70 border border-transparent text-stone-700 font-medium'
                                }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className={`w-5 text-center font-mono font-black ${st.rank === 1 ? 'text-amber-500 text-sm' : st.rank === 2 ? 'text-orange-500' : st.rank === 3 ? 'text-blue-500' : 'text-stone-400'
                                  }`}>
                                  {st.rank}
                                </span>
                                <span className="truncate max-w-[130px] font-bold text-stone-900" title={st.name}>
                                  {st.name} {st.isCurrent ? '(Bạn)' : ''}
                                </span>
                              </div>
                              <span className="font-mono font-black text-stone-900 shrink-0">{st.score} điểm</span>
                            </div>
                          ))}
                        </div>
                      </div>

                    </div>

                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'roadmap' && (
            <div className="bg-white rounded-2xl border border-stone-200/80 shadow-sm overflow-hidden">

              <div className="relative px-7 pt-7 pb-5">
                <div className="absolute top-0 right-0 w-[220px] h-[120px] pointer-events-none hidden sm:block overflow-hidden">
                  <img
                    src="/assets/roadmap-illustration.png"
                    alt="Lộ trình học tập"
                    className="w-full h-full object-contain object-right-top opacity-90"
                    draggable={false}
                  />
                </div>

                <h1 className="text-[24px] font-black text-stone-900 tracking-tight relative z-10 leading-tight">Lộ trình học tập</h1>
                <p className="text-[13px] text-stone-500 font-medium mt-2 max-w-lg leading-relaxed relative z-10">
                  Học theo lộ trình được thiết kế từ cơ bản đến nâng cao,
                  <br />từng bước làm chủ thiết kế giao diện với {subject.name}.
                </p>

                <div className="mt-4 p-4 bg-gradient-to-r from-orange-500/10 via-amber-500/10 to-yellow-500/10 border border-orange-200/80 rounded-2xl flex items-center justify-between gap-4 flex-wrap relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center font-bold shadow-md shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-black text-stone-900">Đánh Giá Năng Lực Đầu Vào (Placement Test)</h3>
                        {skippedLessonIds.length > 0 && (
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-extrabold text-[10px] rounded-full border border-emerald-300">
                            Đã cá nhân hóa: Bỏ qua {skippedLessonIds.length} bài
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-600 font-medium mt-0.5">
                        Tích chọn các bài bạn đã biết → Làm bài test kiểm chứng ngắn để rút ngắn lộ trình học tập!
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => window.location.href = `/student/onboarding-assessment?subjectId=${subject.id}`}
                    className="px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    <Target className="w-4 h-4" />
                    <span>{skippedLessonIds.length > 0 ? 'Đánh Giá Lại Năng Lực' : 'Bắt Đầu Đánh Giá Đầu Vào'}</span>
                  </button>
                </div>
              </div>

              <div className="px-7 relative">
                {topics.map((topic, index) => {
                  const unlockInfo = isTopicUnlocked(index);
                  const isUnlocked = unlockInfo.unlocked;
                  const isPassed = isTopicExamPassed(topic);
                  const examStatus = getTopicExamStatus(topic);
                  const isExpanded = expandedTopicIds.has(topic.id);
                  const lessons = topic.lessons || [];
                  const estimatedMinutes = Math.max(30, lessons.length * 20 + 15);
                  const isLastTopic = index === topics.length - 1;

                  return (
                    <div key={topic.id} className="relative">
                      {!isLastTopic && (
                        <div
                          className={`absolute left-[20px] top-[62px] bottom-[-22px] w-[2px] -translate-x-1/2 z-0 transition-colors ${isPassed ? 'bg-emerald-500' : 'bg-stone-300'
                            }`}
                        />
                      )}

                      {index > 0 && <div className="border-t border-stone-200/70 ml-[56px]" />}

                      <div
                        onClick={() => isUnlocked && toggleTopicExpand(topic.id)}
                        className={`py-5 flex items-start gap-4 select-none transition-colors relative z-10 ${isUnlocked ? 'cursor-pointer hover:bg-stone-50/40' : 'opacity-60'
                          }`}
                      >
                        <div className="flex items-center gap-1.5 shrink-0 pt-0.5 relative">
                          <div
                            className={`w-[40px] h-[40px] rounded-full flex items-center justify-center text-[15px] font-black shadow-2xs transition-all ${isUnlocked
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-200 text-stone-500'
                              }`}
                          >
                            {isUnlocked ? index + 1 : <Lock className="w-[15px] h-[15px]" />}
                          </div>
                          {isPassed && (
                            <div className="w-[20px] h-[20px] rounded-full bg-white border-2 border-emerald-500 flex items-center justify-center shadow-2xs">
                              <Check className="w-[12px] h-[12px] text-emerald-600 stroke-[3]" />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1 pt-0.5">
                          <h3 className="text-[15px] font-extrabold text-stone-900 leading-snug">{topic.name}</h3>
                          <p className="text-[12px] text-stone-500 font-medium leading-relaxed line-clamp-2">
                            {topic.description || 'Nội dung kiến thức cốt lõi của chương bài học.'}
                          </p>

                          <div className="flex items-center gap-4 pt-1 text-[12px] text-stone-400 font-medium">
                            <span className="flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5 text-stone-400" />
                              <span>{lessons.length} bài học</span>
                            </span>
                            <span className="flex items-center gap-1">
                              <PenLine className="w-3.5 h-3.5 text-stone-400" />
                              <span>{examStatus ? examStatus.total : 1} bài tập</span>
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-stone-400" />
                              <span>{estimatedMinutes} phút</span>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 pt-1">
                          {isPassed ? (
                            <span className="px-4 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[12px] font-bold whitespace-nowrap">
                              Hoàn thành
                            </span>
                          ) : isUnlocked ? (
                            <span className="px-4 py-1.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200 text-[12px] font-bold whitespace-nowrap">
                              Đang học
                            </span>
                          ) : (
                            <span className="px-4 py-1.5 rounded-full bg-stone-50 text-stone-400 border border-stone-200 text-[12px] font-medium whitespace-nowrap">
                              Chưa mở khóa
                            </span>
                          )}

                          {isUnlocked ? (
                            <ChevronDown className={`w-5 h-5 text-stone-400 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                          ) : (
                            <ChevronDown className="w-5 h-5 text-stone-300" />
                          )}
                        </div>
                      </div>

                      {isUnlocked && isExpanded && (
                        <div className="pb-5 pl-[60px] pr-2 space-y-2.5 relative z-10">
                          <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider block mb-2">
                            Danh sách bài học (Học theo thứ tự):
                          </span>
                          {lessons.length > 0 ? (
                            <div className="space-y-1.5">
                              {lessons.map((lesson, lIdx) => {
                                const lessonUnlocked = isLessonUnlockedInTopic(lessons, lIdx);
                                const lessonDone = isLessonCompleted(lesson);

                                return (
                                  <div
                                    key={lesson.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!lessonUnlocked) return;
                                      if (!lesson.videoUrl && (!lesson.problems || lesson.problems.length === 0)) {
                                        try { localStorage.setItem(`lesson_opened_${lesson.id}`, 'true'); } catch (err) { }
                                      }
                                      if (onSelectLesson) onSelectLesson(lesson);
                                    }}
                                    className={`py-2.5 px-3 rounded-xl flex items-center justify-between text-[12px] transition-all ${lessonUnlocked
                                      ? 'bg-stone-50/80 hover:bg-orange-50/50 border border-stone-200/70 cursor-pointer'
                                      : 'bg-stone-100/60 border border-stone-200/50 text-stone-400 opacity-60 cursor-not-allowed'
                                      }`}
                                  >
                                    <div className="flex items-center gap-2.5 truncate">
                                      <span
                                        className={`w-[22px] h-[22px] rounded-md border font-mono font-bold text-[11px] flex items-center justify-center shrink-0 ${lessonDone
                                          ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                                          : lessonUnlocked
                                            ? 'bg-white border-stone-200 text-stone-600'
                                            : 'bg-stone-200 text-stone-400 border-stone-300'
                                          }`}
                                      >
                                        {lessonUnlocked ? lIdx + 1 : <Lock className="w-3 h-3" />}
                                      </span>
                                      <span className={`font-semibold truncate ${lessonUnlocked ? 'text-stone-800' : 'text-stone-400'}`}>
                                        {lesson.title}
                                      </span>
                                    </div>

                                    {lessonDone ? (
                                      <span className="text-[11px] font-bold text-emerald-600 shrink-0 flex items-center gap-0.5">
                                        <Check className="w-3.5 h-3.5 stroke-[3]" /> Đã học
                                      </span>
                                    ) : lessonUnlocked ? (
                                      <span className="text-[11px] font-bold text-orange-600 shrink-0 flex items-center gap-0.5 hover:underline">
                                        Vào học <ChevronRight className="w-3 h-3" />
                                      </span>
                                    ) : (
                                      <span className="text-[11px] font-semibold text-stone-400 shrink-0 flex items-center gap-1">
                                        <Lock className="w-3 h-3" /> Chưa mở khóa
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-[12px] text-stone-400 italic">Chương này chưa có bài học.</p>
                          )}

                          {(() => {
                            const lessonsCompleted = areAllLessonsCompleted(topic);
                            const totalLessons = lessons.length;
                            const completedLessonsCount = lessons.filter((l) => isLessonCompleted(l)).length;

                            return (
                              <div className="mt-3 pt-3 border-t border-stone-200/60">
                                <div
                                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border rounded-xl transition-all ${lessonsCompleted
                                    ? 'bg-gradient-to-r from-emerald-50/90 via-teal-50/50 to-emerald-50/70 border-emerald-200/80'
                                    : 'bg-stone-100/70 border-stone-200/80 opacity-80'
                                    }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div
                                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${lessonsCompleted ? 'bg-emerald-600 text-white' : 'bg-stone-300 text-stone-500'
                                        }`}
                                    >
                                      {lessonsCompleted ? <Award className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                                    </div>
                                    <div className="space-y-0.5 min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <h4 className="text-[13px] font-extrabold text-stone-900">Đề kiểm tra chương</h4>
                                        {examStatus.isPassed ? (
                                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                                            Đã Đạt ({examStatus.percent}%)
                                          </span>
                                        ) : !lessonsCompleted ? (
                                          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                                            🔒 Chưa đủ điều kiện ({completedLessonsCount}/{totalLessons} bài học)
                                          </span>
                                        ) : null}
                                      </div>
                                      <p className="text-[11px] text-stone-600 font-medium truncate">
                                        {examStatus.hasAttempted
                                          ? `Kết quả đã lưu: ${examStatus.percent}% (Điểm đạt: ${examStatus.passScore}%)`
                                          : lessonsCompleted
                                            ? `Bài kiểm tra đánh giá kiến thức để hoàn thành ${topic.name}`
                                            : `Phải học hoàn thành đủ ${totalLessons} bài học trước khi làm đề kiểm tra (${completedLessonsCount}/${totalLessons} bài)`}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    {examStatus.hasAttempted && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setExamModalMode('VIEW_HISTORY');
                                          setActiveExamTopic(topic);
                                        }}
                                        className="px-3.5 py-2 text-[12px] font-extrabold text-stone-700 bg-white hover:bg-stone-50 border border-stone-300 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                                        title="Xem chi tiết điểm số và đáp án các lần thi trước"
                                      >
                                        <History className="w-4 h-4 text-orange-500" />
                                        <span>Xem kết quả / Lịch sử</span>
                                      </button>
                                    )}

                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (!lessonsCompleted) return;
                                        setExamModalMode('TAKE_EXAM');
                                        setActiveExamTopic(topic);
                                      }}
                                      disabled={!lessonsCompleted}
                                      className={`px-4 py-2 text-[12px] font-extrabold rounded-lg transition-all flex items-center justify-center gap-1.5 shrink-0 ${lessonsCompleted
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs cursor-pointer active:scale-95'
                                        : 'bg-stone-200 text-stone-400 cursor-not-allowed border border-stone-300'
                                        }`}
                                    >
                                      {lessonsCompleted ? (
                                        <>
                                          <Award className="w-4 h-4" />
                                          <span>{examStatus.hasAttempted ? 'Làm lại đề kiểm tra' : 'Làm Đề Kiểm Tra'}</span>
                                        </>
                                      ) : (
                                        <>
                                          <Lock className="w-4 h-4" />
                                          <span>Chưa đủ điều kiện</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

            </div>
          )}

          {activeTab === 'dkt_mastery' && (
            <VisualDktSkillProfile
              subjectId={subject.id}
              subjectName={subject.name}
            />
          )}

          {activeTab === 'notifications' && (
            <AiNotificationHistoryTab
              subjectId={subject.id}
              subjectName={subject.name}
            />
          )}

          {['overview', 'info', 'lessons', 'exercises', 'exams', 'achievements', 'discussions', 'resources'].includes(activeTab) && (
            <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-sm space-y-5">

              {activeTab !== 'exercises' && activeTab !== 'overview' && activeTab !== 'info' && (
                <div className="border-b border-stone-200/60 pb-3">
                  <h2 className="text-[17px] font-extrabold text-stone-900">
                    {activeTab === 'lessons' && `Danh sách Bài học (${totalLessonsCount})`}
                    {activeTab === 'exams' && 'Đề kiểm tra các chương'}
                    {activeTab === 'achievements' && 'Thành tích & Bảng điểm'}
                    {activeTab === 'discussions' && 'Thảo luận & Hỏi đáp'}
                    {activeTab === 'resources' && 'Tài liệu học tập'}
                  </h2>
                </div>
              )}
              {(activeTab === 'overview' || activeTab === 'info') && (() => {
                const rawDesc = subject.description || 'Mô tả học phần.';

                let mainDescription = rawDesc;
                let highlights: string[] = [];

                if (rawDesc.trim().startsWith('{') && rawDesc.trim().endsWith('}')) {
                  try {
                    const parsed = JSON.parse(rawDesc);
                    if (parsed.text) {
                      mainDescription = parsed.text;
                    }
                    if (parsed.aiGoalConfig?.keyLearningObjectives && Array.isArray(parsed.aiGoalConfig.keyLearningObjectives)) {
                      highlights = parsed.aiGoalConfig.keyLearningObjectives;
                    } else if (parsed.keyLearningObjectives && Array.isArray(parsed.keyLearningObjectives)) {
                      highlights = parsed.keyLearningObjectives;
                    } else if (parsed.learningOutcomes && Array.isArray(parsed.learningOutcomes)) {
                      highlights = parsed.learningOutcomes;
                    }
                  } catch (e) {
                    console.warn('Failed to parse subject JSON description:', e);
                  }
                }

                if (!highlights || highlights.length === 0) {
                  if (rawDesc.includes('Bạn sẽ học được:')) {
                    const parts = rawDesc.split('Bạn sẽ học được:');
                    mainDescription = parts[0].trim();
                    const highlightsText = parts[1].trim();
                    highlights = highlightsText
                      .split(/(?:\.\s*|\;\s*)/)
                      .map((s) => s.trim())
                      .filter((s) => s.length > 3);
                  }
                }

                if (!highlights || highlights.length === 0) {
                  highlights = getLearningOutcomes(subject.code);
                }

                return (
                  <div className="space-y-6 animate-fadeIn">
                    <div
                      className="rounded-2xl p-6 sm:p-7 text-slate-900 relative overflow-hidden space-y-6 shadow-sm border"
                      style={{
                        background: 'linear-gradient(135deg, #FFF0EC 0%, #FFE4DB 50%, #FFDAD0 100%)',
                        borderColor: '#FFD7C9',
                      }}
                    >
                      <div className="absolute top-[-20px] left-[-10px] w-48 h-48 bg-[#FF7E67]/15 rounded-full blur-2xl pointer-events-none" />

                      <svg
                        className="absolute top-0 left-[48%] -translate-x-1/2 w-64 h-16 pointer-events-none z-0"
                        viewBox="0 0 240 60"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M 0 0 C 40 45, 200 45, 240 0 Z"
                          fill="rgba(255, 195, 178, 0.45)"
                        />
                      </svg>

                      <svg
                        className="absolute bottom-0 right-0 w-[550px] h-[130px] pointer-events-none z-0"
                        viewBox="0 0 550 130"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M 0 130 C 180 120, 260 40, 550 0 L 550 130 Z"
                          fill="rgba(255, 205, 190, 0.42)"
                        />
                        <path
                          d="M 120 130 C 280 125, 380 65, 550 25 L 550 130 Z"
                          fill="rgba(255, 185, 168, 0.35)"
                        />
                      </svg>

                      <svg
                        className="absolute top-1 right-2 w-44 h-28 pointer-events-none z-0 opacity-35"
                        width="176"
                        height="112"
                        viewBox="0 0 176 112"
                        fill="none"
                      >
                        <defs>
                          <pattern id="dotGridHeaderOverviewTab" width="12" height="12" patternUnits="userSpaceOnUse">
                            <circle cx="2.5" cy="2.5" r="1.5" fill="#E85D45" />
                          </pattern>
                        </defs>
                        <rect width="176" height="112" fill="url(#dotGridHeaderOverviewTab)" />
                      </svg>

                      <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div className="space-y-2.5 max-w-xl">
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FFE2D9] border border-[#FFCFBF] rounded-full text-[#E0533C] text-[11px] font-extrabold tracking-wide shadow-xs">
                            <Sparkles className="w-3.5 h-3.5 text-[#F05A47]" />
                            <span>HỌC PHẦN CHUẨN: {subject.code}</span>
                          </div>
                          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900">
                            {subject.name}
                          </h1>
                          <p className="text-xs sm:text-sm text-slate-600 font-normal leading-relaxed">
                            Chương trình đào tạo thực hành tương tác trực tiếp trên hệ thống Arena Judge.
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => setActiveTab('roadmap')}
                            className="py-3 px-6 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-md shadow-[#F05A47]/20 hover:shadow-lg hover:shadow-[#F05A47]/30 hover:opacity-95 transition-all border-none cursor-pointer active:scale-95"
                            style={{
                              background: 'linear-gradient(135deg, #FF7E67 0%, #F05A47 100%)',
                            }}
                          >
                            <span>Vào học ngay</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="relative z-10 pt-4 border-t border-[#FFD7C9]/80 grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-[#FFF3EF]/80 backdrop-blur-md border border-[#FFDACD] rounded-2xl p-3.5 flex items-center gap-3 shadow-xs">
                          <div className="w-9 h-9 rounded-xl bg-[#FFE6DC] flex items-center justify-center text-[#F05A47] shrink-0">
                            <Layers className="w-4.5 h-4.5" />
                          </div>
                          <div>
                            <span className="text-[10px] text-[#C06550] uppercase tracking-wider font-extrabold block">Số chương</span>
                            <span className="text-sm font-black text-slate-900 font-mono">{topics.length} chương</span>
                          </div>
                        </div>

                        <div className="bg-[#FFF3EF]/80 backdrop-blur-md border border-[#FFDACD] rounded-2xl p-3.5 flex items-center gap-3 shadow-xs">
                          <div className="w-9 h-9 rounded-xl bg-[#FFE6DC] flex items-center justify-center text-[#F05A47] shrink-0">
                            <FileText className="w-4.5 h-4.5" />
                          </div>
                          <div>
                            <span className="text-[10px] text-[#C06550] uppercase tracking-wider font-extrabold block">Tổng bài học</span>
                            <span className="text-sm font-black text-slate-900 font-mono">{totalLessonsCount} bài</span>
                          </div>
                        </div>

                        <div className="bg-[#FFF3EF]/80 backdrop-blur-md border border-[#FFDACD] rounded-2xl p-3.5 flex items-center gap-3 shadow-xs">
                          <div className="w-9 h-9 rounded-xl bg-[#FFE6DC] flex items-center justify-center text-[#F05A47] shrink-0">
                            <PenLine className="w-4.5 h-4.5" />
                          </div>
                          <div>
                            <span className="text-[10px] text-[#C06550] uppercase tracking-wider font-extrabold block">Ngân hàng bài tập</span>
                            <span className="text-sm font-black text-slate-900 font-mono">{totalProblemsCount} bài</span>
                          </div>
                        </div>

                        <div className="bg-[#FFF3EF]/80 backdrop-blur-md border border-[#FFDACD] rounded-2xl p-3.5 flex items-center gap-3 shadow-xs">
                          <div className="w-9 h-9 rounded-xl bg-[#FFE6DC] flex items-center justify-center text-[#F05A47] shrink-0">
                            <Award className="w-4.5 h-4.5" />
                          </div>
                          <div>
                            <span className="text-[10px] text-[#C06550] uppercase tracking-wider font-extrabold block">Hình thức</span>
                            <span className="text-xs font-bold text-slate-900">Thực hành IDE</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-6 bg-white rounded-2xl border border-stone-200/80 shadow-xs space-y-3">
                      <div className="flex items-center gap-2 text-stone-900 font-extrabold text-base border-b border-stone-100 pb-2.5">
                        <BookOpen className="w-5 h-5 text-orange-500" />
                        <span>Giới thiệu học phần</span>
                      </div>
                      <div className="text-stone-700 text-xs md:text-[13px] leading-relaxed font-normal space-y-3">
                        {mainDescription.split('\n').map((paragraph, pIdx) => (
                          <p key={pIdx} className="leading-relaxed">
                            {paragraph.trim()}
                          </p>
                        ))}
                      </div>
                    </div>

                    <div className="p-6 bg-white rounded-2xl border border-stone-200/80 shadow-xs space-y-4">
                      <div className="flex items-center gap-2 text-stone-900 font-extrabold text-base border-b border-stone-100 pb-2.5">
                        <Award className="w-5 h-5 text-emerald-600" />
                        <span>Kiến thức & Kỹ năng đạt được</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {highlights.map((item, idx) => (
                          <div key={idx} className="p-3.5 bg-stone-50/80 hover:bg-emerald-50/50 rounded-xl border border-stone-200/70 hover:border-emerald-200 transition-all flex items-start gap-3 group">
                            <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                            <span className="text-xs font-semibold text-stone-800 leading-snug pt-0.5">
                              {item}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}
              {activeTab === 'lessons' && (
                <div className="space-y-6">
                  {topics.map((topic, tIdx) => {
                    const lessons = topic.lessons || [];
                    return (
                      <div key={topic.id} className="space-y-2.5">
                        <div className="flex items-center justify-between pb-2 border-b border-stone-200/70 pt-1">
                          <h3 className="text-[14px] font-extrabold text-stone-900">{topic.name}</h3>
                          <span className="text-[11px] font-semibold text-stone-400">
                            {lessons.length} bài học
                          </span>
                        </div>

                        {lessons.length > 0 ? (
                          <div className="space-y-2 pl-1">
                            {lessons.map((lesson, lIdx) => {
                              const topicUnlocked = isTopicUnlocked(tIdx).unlocked;
                              const lessonUnlocked = topicUnlocked && isLessonUnlockedInTopic(lessons, lIdx);
                              const lessonDone = isLessonCompleted(lesson);

                              return (
                                <div
                                  key={lesson.id}
                                  onClick={() => {
                                    if (!lessonUnlocked) return;
                                    if (!lesson.videoUrl && (!lesson.problems || lesson.problems.length === 0)) {
                                      try {
                                        const userId = user?.id || student?.id || 'guest';
                                        localStorage.setItem(`lesson_opened_${lesson.id}_${userId}`, 'true');
                                      } catch (err) { }
                                    }
                                    if (onSelectLesson) onSelectLesson(lesson);
                                  }}
                                  className={`p-3.5 border rounded-xl flex items-center justify-between text-[12px] transition-all group ${lessonUnlocked
                                    ? 'bg-stone-50/80 hover:bg-orange-50/60 border-stone-200/70 hover:border-orange-300 cursor-pointer'
                                    : 'bg-stone-100/60 border-stone-200/50 text-stone-400 opacity-60 cursor-not-allowed'
                                    }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span
                                      className={`w-6 h-6 rounded-lg border font-mono font-bold text-[11px] flex items-center justify-center shrink-0 shadow-2xs ${lessonDone
                                        ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                                        : lessonUnlocked
                                          ? 'bg-white border-stone-200 text-stone-600 group-hover:border-orange-300 group-hover:text-orange-600'
                                          : 'bg-stone-200 text-stone-400 border-stone-300'
                                        }`}
                                    >
                                      {lessonUnlocked ? lIdx + 1 : <Lock className="w-3 h-3" />}
                                    </span>
                                    <span className={`font-semibold truncate ${lessonUnlocked ? 'text-stone-800 group-hover:text-stone-900' : 'text-stone-400'}`}>
                                      {lesson.title}
                                    </span>
                                  </div>
                                  {lessonDone ? (
                                    <span className="text-[11px] font-bold text-emerald-600 shrink-0 flex items-center gap-0.5 ml-2">
                                      <Check className="w-3.5 h-3.5 stroke-[3]" /> Đã học
                                    </span>
                                  ) : lessonUnlocked ? (
                                    <span className="text-[11px] font-bold text-orange-600 group-hover:underline shrink-0 flex items-center gap-0.5 ml-2">
                                      Vào học <ChevronRight className="w-3.5 h-3.5" />
                                    </span>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-stone-400 shrink-0 flex items-center gap-1 ml-2">
                                      <Lock className="w-3.5 h-3.5" /> Chưa mở khóa
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[12px] text-stone-400 italic pl-3">Chương này chưa có bài học.</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {activeTab === 'exercises' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-200/60 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0 shadow-2xs">
                        <PenLine className="w-4.5 h-4.5 stroke-[2.5]" />
                      </span>
                      <h2 className="text-[16px] sm:text-[17px] font-black text-stone-900 tracking-tight">
                        Danh sách Bài tập Thực hành
                      </h2>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-mono font-extrabold bg-orange-50 text-orange-800 border border-orange-200 shadow-2xs">
                      {totalProblemsCount} bài tập
                    </span>
                  </div>

                  <div className="space-y-2">
                    {problems.map((p, idx) => (
                      <div
                        key={p.id}
                        onClick={() => onSelectProblem && onSelectProblem(p.id)}
                        className="p-3.5 bg-white hover:bg-orange-50/20 border border-stone-200/80 hover:border-orange-300 rounded-xl flex items-center justify-between text-[12.5px] cursor-pointer transition-all shadow-2xs group"
                      >
                        <span className="font-bold text-stone-800 group-hover:text-orange-600 transition-colors">
                          {idx + 1}. {p.title}
                        </span>
                        <span className="text-emerald-600 font-mono font-extrabold text-[11.5px] group-hover:translate-x-0.5 transition-transform flex items-center gap-1 shrink-0">
                          Thực hành →
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {activeTab === 'resources' && (() => {
                const allResources: any[] = [];
                topics.forEach((t) => {
                  (t.lessons || []).forEach((l) => {
                    let files: any[] = [];
                    if (l.attachmentFilesJson) {
                      try { files = JSON.parse(l.attachmentFilesJson); } catch (e) { }
                    } else if (l.attachmentFileId && l.attachmentFileId.startsWith('[')) {
                      try { files = JSON.parse(l.attachmentFileId); } catch (e) { }
                    } else if (l.attachmentFile) {
                      files = [l.attachmentFile];
                    }

                    files.forEach((f: any) => {
                      allResources.push({
                        id: f.id || f.url,
                        filename: f.filename || 'Tài liệu bài học',
                        url: f.url,
                        size: f.size,
                        mimeType: f.mimeType,
                        lessonTitle: l.title,
                        topicName: t.name,
                      });
                    });
                  });
                });

                if (allResources.length === 0) {
                  return (
                    <div className="p-8 text-center text-stone-400 bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                      <FileText className="w-10 h-10 mx-auto text-stone-300 mb-2 stroke-[1.5]" />
                      <p className="text-xs font-semibold">Học phần này chưa có tài liệu đính kèm.</p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {allResources.map((res) => {
                      const sizeMb = res.size ? (res.size / (1024 * 1024)).toFixed(2) + ' MB' : 'Document';

                      return (
                        <div
                          key={res.id}
                          className="p-3.5 bg-stone-50 border border-stone-200/80 rounded-xl flex items-center justify-between gap-3 hover:border-blue-200 transition-all"
                        >
                          <div className="flex items-center gap-3 overflow-hidden">
                            <div className="p-2 bg-white rounded-lg shadow-2xs border border-stone-200 shrink-0">
                              <FileText className="w-5 h-5 text-blue-600" />
                            </div>
                            <div className="truncate">
                              <h4 className="text-[12px] font-bold text-stone-900 truncate" title={res.filename}>
                                {res.filename}
                              </h4>
                              <div className="flex items-center gap-2 text-[10px] text-stone-400 font-medium">
                                <span>{res.topicName}</span>
                                <span>•</span>
                                <span>{res.lessonTitle}</span>
                                <span>•</span>
                                <span className="font-mono text-stone-500">{sizeMb}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={res.url}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 font-extrabold text-[11px] rounded-lg border border-amber-200 shadow-2xs flex items-center gap-1 transition-all text-decoration-none"
                              title="Xem trước tệp tin"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-600" />
                              <span>Xem trước</span>
                            </a>

                            <a
                              href={res.url}
                              download={res.filename}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[11px] rounded-lg shadow-2xs flex items-center gap-1 transition-all text-decoration-none"
                              title="Tải tệp tin về máy"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Tải về</span>
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </main>

        {activeTab !== 'dashboard' && activeTab !== 'roadmap' && activeTab !== 'dkt_mastery' && activeTab !== 'exercises' && activeTab !== 'notifications' && activeTab !== 'overview' && activeTab !== 'info' && (
          <aside className="w-full lg:w-[250px] shrink-0 space-y-4 lg:sticky lg:top-5 self-start">

            <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-sm space-y-4">
              <h3 className="text-[13px] font-extrabold text-stone-800 uppercase tracking-wide">
                Tiến độ học tập
              </h3>

              <div className="relative w-[140px] h-[140px] mx-auto flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="#F5F5F4" strokeWidth="10" fill="transparent" />
                  <circle
                    cx="50" cy="50" r="40"
                    stroke="#059669"
                    strokeWidth="10"
                    strokeDasharray={251.2}
                    strokeDashoffset={251.2 - (251.2 * progressPercent) / 100}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center">
                  <span className="text-[28px] font-black text-stone-900 font-mono leading-none">{progressPercent}%</span>
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest mt-1">Hoàn thành</span>
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-stone-200/60">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-1.5 text-stone-500 font-medium">
                    <CheckCircle2 className="w-[15px] h-[15px] text-emerald-600" />
                    Đã hoàn thành
                  </span>
                  <span className="font-bold text-stone-900">{completedTopicsCount}/{topics.length} chương</span>
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-1.5 text-stone-500 font-medium">
                    <Clock className="w-[15px] h-[15px] text-orange-500" />
                    Thời gian học
                  </span>
                  <span className="font-bold text-stone-900">{formatLearningTime(subjectStats?.totalLearningSeconds || 0)}</span>
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-1.5 text-stone-500 font-medium">
                    <Clock className="w-[15px] h-[15px] text-blue-500" />
                    Lần học gần nhất
                  </span>
                  <span className="text-[11px] text-stone-700 font-semibold">{formatLastLearnedDate(subjectStats?.lastLearnedAt)}</span>
                </div>
              </div>
            </div>

                        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-sm space-y-3">
                            <h3 className="text-[13px] font-extrabold text-stone-800 uppercase tracking-wide">
                                Mục tiêu đạt được
                            </h3>
                            <div className="space-y-2.5">
                                {getLearningOutcomes(subject.code).map((item, idx) => {
                                    const isAchieved = idx < completedTopicsCount;
                                    return (
                                        <div key={idx} className="flex items-start gap-2 text-[12px] font-medium">
                                            <Check className={`w-4 h-4 shrink-0 mt-0.5 stroke-[2.5] ${isAchieved ? 'text-emerald-600' : 'text-stone-300'}`} />
                                            <span className={isAchieved ? 'text-stone-700' : 'text-stone-400'}>{item}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </aside>
                )}
            </div>

            {activeExamTopic && (
                <ChapterExamModal
                    topic={activeExamTopic}
                    subject={subject}
                    problems={problems}
                    isOpen={Boolean(activeExamTopic)}
                    initialMode={examModalMode}
                    onClose={() => setActiveExamTopic(null)}
                    onExamCompleted={() => {
                        setActiveExamTopic(null);
                    }}
                    onSelectProblem={(probId) => {
                        setActiveExamTopic(null);
                        if (onSelectProblem) onSelectProblem(probId);
                    }}
                />
            )}
            {showAllLosModal && ReactDOM.createPortal(
                <div className="fixed inset-0 z-[9999999] bg-stone-950/60 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn font-sans">
                    <div className="bg-white rounded-3xl border border-orange-100 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-scaleUp">
                        <div className="p-5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white flex items-center justify-between shrink-0 shadow-md">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/30 text-white flex items-center justify-center font-bold shadow-inner">
                                    <Target className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-100">
                                            THỐNG KÊ TỔNG QUAN HỌC PHẦN
                                        </span>
                                        {(() => {
                                            const allSkills = dashboardAnalytics?.skillMastery || [];
                                            const completedCount = allSkills.filter((s: any) => s.percent >= 90).length;
                                            return (
                                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/20 text-white border border-white/30 shadow-xs">
                                                    Đã đạt {completedCount}/{allSkills.length} LOs
                                                </span>
                                            );
                                        })()}
                                    </div>
                                    <h2 className="text-base font-black text-white mt-0.5 tracking-tight">
                                        DANH SÁCH CHUẨN ĐẦU RA (LOS) HỌC PHẦN
                                    </h2>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    setShowAllLosModal(false);
                                    setLoSearchQuery('');
                                }}
                                className="p-2 text-white/80 hover:text-white hover:bg-white/20 rounded-xl transition-all cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-4 bg-orange-50/50 border-b border-orange-100 flex items-center gap-3 shrink-0">
                            <div className="flex-1 relative">
                                <input
                                    type="text"
                                    value={loSearchQuery}
                                    onChange={(e) => setLoSearchQuery(e.target.value)}
                                    placeholder="Tìm kiếm Chuẩn đầu ra hoặc bài học..."
                                    className="w-full pl-9 pr-4 py-2 bg-white border border-orange-200/80 rounded-xl text-xs font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-orange-500/40 shadow-2xs"
                                />
                                <Search className="w-4 h-4 text-orange-500 absolute left-3 top-2.5" />
                            </div>
                        </div>

                        <div className="p-5 flex-1 overflow-y-auto space-y-3 min-h-0">
                            {(() => {
                                const allSkills = dashboardAnalytics?.skillMastery || [
                                    { skill: 'Cấu trúc & Cú pháp SELECT', lessonTitle: 'Tổng quan về SELECT & WHERE', percent: 100 },
                                    { skill: 'Điều kiện lọc dữ liệu WHERE (>= 8.0)', lessonTitle: 'Tổng quan về SELECT & WHERE', percent: 100 },
                                    { skill: 'Kết nối 2 bảng với INNER JOIN', lessonTitle: 'Mệnh đề JOIN & Kết nối bảng', percent: 0 },
                                    { skill: 'Gộp nhóm dữ liệu GROUP BY & HAVING', lessonTitle: 'Tập hợp & GROUP BY', percent: 0 },
                                    { skill: 'Hàm tính toán gộp COUNT, SUM, AVG', lessonTitle: 'Hàm tính toán gộp SQL', percent: 0 },
                                ];
                                const filtered = allSkills.filter((item: any) =>
                                    !loSearchQuery ||
                                    item.skill.toLowerCase().includes(loSearchQuery.toLowerCase()) ||
                                    (item.lessonTitle && item.lessonTitle.toLowerCase().includes(loSearchQuery.toLowerCase()))
                                );

                                if (filtered.length === 0) {
                                    return (
                                        <div className="text-center py-8 text-stone-500 font-bold text-xs">
                                            Không tìm thấy Chuẩn đầu ra nào khớp với từ khóa "{loSearchQuery}".
                                        </div>
                                    );
                                }

                                return filtered.map((item: any, idx: number) => {
                                    const isMastered = item.percent >= 90;
                                    const isProgressing = item.percent > 0 && item.percent < 90;

                                    return (
                                        <div
                                            key={idx}
                                            className={`p-3.5 rounded-2xl border transition-all space-y-2 shadow-xs ${isMastered
                                                ? 'bg-emerald-50/50 border-emerald-200 hover:bg-emerald-50'
                                                : isProgressing
                                                    ? 'bg-orange-50/50 border-orange-200 hover:bg-orange-50'
                                                    : 'bg-stone-50/80 border-stone-200 hover:bg-white'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="flex items-start gap-2.5 min-w-0">
                                                    <span className={`w-7 h-7 rounded-xl text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${isMastered ? 'bg-emerald-600 text-white' : isProgressing ? 'bg-orange-500 text-white' : 'bg-stone-300 text-stone-700'
                                                        }`}>
                                                        LO{idx + 1}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <h4 className="text-xs sm:text-sm font-black text-stone-900 leading-snug">
                                                            {item.skill}
                                                        </h4>
                                                        {item.lessonTitle && (
                                                            <p className="text-[11px] font-bold text-stone-600 mt-1 flex items-center gap-1">
                                                                <BookOpen className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                                                <span>Bài học: {item.lessonTitle}</span>
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-sm font-mono font-black text-stone-900">
                                                        {item.percent}%
                                                    </span>
                                                    {isMastered ? (
                                                        <span className="px-2.5 py-1 rounded-xl text-xs font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                                            ✓ Đã đạt
                                                        </span>
                                                    ) : isProgressing ? (
                                                        <span className="px-2.5 py-1 rounded-xl text-xs font-mono font-bold bg-orange-100 text-orange-800 border border-orange-300">
                                                            ● Đang học
                                                        </span>
                                                    ) : (
                                                        <span className="px-2.5 py-1 rounded-xl text-xs font-mono font-bold bg-stone-200 text-stone-600 border border-stone-300">
                                                            ○ Chưa học
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="w-full h-2.5 bg-stone-200 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-500 ${isMastered
                                                        ? 'bg-gradient-to-r from-emerald-500 to-teal-600'
                                                        : isProgressing
                                                            ? 'bg-gradient-to-r from-orange-500 to-amber-500'
                                                            : 'bg-stone-300'
                                                        }`}
                                                    style={{ width: `${Math.max(4, item.percent)}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                });
                            })()}
                        </div>

                        <div className="p-4 bg-orange-50/40 border-t border-orange-100 flex items-center justify-between shrink-0">
                            <span className="text-xs text-stone-600 font-bold">
                                Liệt kê đầy đủ Chuẩn đầu ra và mức độ đạt được (%)
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowAllLosModal(false);
                                    setLoSearchQuery('');
                                }}
                                className="px-6 py-2.5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white font-extrabold text-xs rounded-xl shadow-md shadow-orange-500/20 transition-all cursor-pointer"
                            >
                                Đóng cửa sổ
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

      {showAllLeaderboardModal && ReactDOM.createPortal(
        <div className="fixed inset-0 z-[9999999] bg-stone-950/60 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn font-sans">
          <div className="bg-white rounded-3xl border border-orange-100 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-scaleUp">
            <div className="p-5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white flex items-center justify-between shrink-0 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/30 text-white flex items-center justify-center font-bold shadow-inner">
                  <Award className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-100">
                      THỐNG KÊ TỔNG QUAN HỌC PHẦN
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/20 text-white border border-white/30 shadow-xs">
                      {dashboardAnalytics?.weeklyLeaderboard?.length || 0} Học viên
                    </span>
                  </div>
                  <h2 className="text-base font-black text-white mt-0.5 tracking-tight">
                    BẢNG XẾP HẠNG HỌC PHẦN (TẤT CẢ HỌC VIÊN)
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowAllLeaderboardModal(false);
                  setLeaderboardSearchQuery('');
                }}
                className="p-2 text-white/80 hover:text-white hover:bg-white/20 rounded-xl transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-orange-50/50 border-b border-orange-100 flex items-center gap-3 shrink-0">
              <div className="flex-1 relative">
                <input
                  type="text"
                  value={leaderboardSearchQuery}
                  onChange={(e) => setLeaderboardSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm tên học viên..."
                  className="w-full pl-9 pr-4 py-2 bg-white border border-orange-200/80 rounded-xl text-xs font-bold text-stone-800 focus:outline-none focus:ring-2 focus:ring-orange-500/40 shadow-2xs"
                />
                <Search className="w-4 h-4 text-orange-500 absolute left-3 top-2.5" />
              </div>
            </div>

            <div className="p-5 flex-1 overflow-y-auto space-y-2.5 min-h-0">
              {(() => {
                const list = dashboardAnalytics?.weeklyLeaderboard || [];
                const filtered = list.filter((st: any) =>
                  !leaderboardSearchQuery || st.name.toLowerCase().includes(leaderboardSearchQuery.toLowerCase())
                );

                if (filtered.length === 0) {
                  return (
                    <div className="text-center py-8 text-stone-500 font-bold text-xs">
                      Không tìm thấy học viên nào khớp với từ khóa "{leaderboardSearchQuery}".
                    </div>
                  );
                }

                return filtered.map((st: any) => (
                  <div
                    key={st.rank || st.id}
                    className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 shadow-xs ${
                      st.isCurrent
                        ? 'bg-orange-50/90 border-orange-200/90 text-stone-900 font-extrabold shadow-sm'
                        : 'bg-stone-50/80 hover:bg-white border-stone-200/80 text-stone-800 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-7 text-center font-mono font-black text-sm ${
                        st.rank === 1 ? 'text-amber-500 text-base' : st.rank === 2 ? 'text-orange-500' : st.rank === 3 ? 'text-blue-500' : 'text-stone-400'
                      }`}>
                        #{st.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs sm:text-sm font-extrabold text-stone-900 truncate">
                            {st.name}
                          </h4>
                          {st.isCurrent && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500 text-white shadow-2xs shrink-0">
                              Bạn
                            </span>
                          )}
                          {st.rank === 1 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                              🏆 Top 1
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-black text-sm text-stone-900 bg-orange-100/60 px-3 py-1 rounded-xl border border-orange-200/80">
                        {st.score} điểm
                      </span>
                    </div>
                  </div>
                ));
              })()}
            </div>

            <div className="p-4 bg-orange-50/40 border-t border-orange-100 flex items-center justify-between shrink-0">
              <span className="text-xs text-stone-600 font-bold">
                Xếp hạng dựa trên tổng điểm thực hành bài tập, tiến độ và đề kiểm tra
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowAllLeaderboardModal(false);
                  setLeaderboardSearchQuery('');
                }}
                className="px-6 py-2.5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white font-extrabold text-xs rounded-xl shadow-md shadow-orange-500/20 transition-all cursor-pointer"
              >
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <PlacementTestModal
        isOpen={showPlacementModal}
        onClose={() => setShowPlacementModal(false)}
        subjectId={subject?.id || ''}
        subjectTitle={subject?.name || ''}
        topics={topics}
        onCompleted={(skippedIds) => {
          setSkippedLessonIds(skippedIds);
        }}
      />
    </div>
  );
};
