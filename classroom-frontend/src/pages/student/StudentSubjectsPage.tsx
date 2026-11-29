import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { subjectService, type Subject, type Lesson } from '../../services/subjectService';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { HeaderNav } from '../../components/shared/HeaderNav';
import { Lock, ArrowLeft, Sparkles, Bot } from 'lucide-react';
import { CourseCatalogView } from '../../components/student/subjects/CourseCatalogView';
import { CourseTopicCardGrid } from '../../components/student/subjects/CourseTopicCardGrid';
import { LeetCodeProblemTable } from '../../components/student/subjects/LeetCodeProblemTable';
import { LessonDetailView } from '../../components/student/subjects/LessonDetailView';
import { ArenaChatbot } from '../../components/student/subjects/ArenaChatbot';

export const StudentSubjectsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { student, user, role } = useAuthStore();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [subjectsLoading, setSubjectsLoading] = useState(true);
  const [checkingOnboarding, setCheckingOnboarding] = useState(false);

  const canAccessCourses =
    role === 'ADMIN' || role === 'TEACHER'
      ? Boolean(user?.canAccessCourses || role === 'ADMIN')
      : subjects.length > 0;

  const [problems, setProblems] = useState<any[]>([]);
  const [problemsLoading, setProblemsLoading] = useState(false);

  const currentSubjectId = searchParams.get('subjectId');
  const currentTopicName = searchParams.get('topic');
  const currentLessonId = searchParams.get('lessonId');
  const currentViewAll = searchParams.get('view') === 'all';

  useEffect(() => {
    const fetchSubjects = async () => {
      setSubjectsLoading(true);
      try {
        const data = await subjectService.getSubjects();
        const list = (data || []).filter((s) => s.code !== 'DSA');
        setSubjects(list);
      } catch (err) {
        console.error('Failed to load subjects for student:', err);
      } finally {
        setSubjectsLoading(false);
      }
    };

    fetchSubjects();
  }, []);

  useEffect(() => {
    if (!subjects.length) return;

    if (!currentSubjectId) {
      setSelectedSubject(null);
      setCheckingOnboarding(false);
      return;
    }

    const matched = subjects.find((s) => s.id === currentSubjectId);
    if (!matched) {
      setSelectedSubject(null);
      return;
    }

    if (selectedSubject?.id === currentSubjectId) {
      if (selectedSubject !== matched) {
        setSelectedSubject(matched);
      }
      setCheckingOnboarding(false);
      return;
    }

    const isTeacherOrAdmin = user?.role === 'TEACHER' || user?.role === 'ADMIN' || role === 'TEACHER' || role === 'ADMIN';
    if (isTeacherOrAdmin) {
      setSelectedSubject(matched);
      setCheckingOnboarding(false);
      return;
    }

    let isCancelled = false;
    setCheckingOnboarding(true);

    api.get(`/personalization/onboarding-status/${currentSubjectId}`)
      .then((res) => {
        if (isCancelled) return;
        if (res.data && res.data.hasData === false) {
          setSelectedSubject(null);
          setTimeout(() => {
            if (!isCancelled) {
              navigate(`/student/onboarding-assessment?subjectId=${currentSubjectId}`, { replace: true });
            }
          }, 450);
        } else {
          setSelectedSubject(matched);
          setCheckingOnboarding(false);
        }
      })
      .catch((err) => {
        console.warn('Onboarding check error, opening course:', err);
        if (!isCancelled) {
          setSelectedSubject(matched);
          setCheckingOnboarding(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [currentSubjectId, subjects, canAccessCourses, role, user, student, selectedSubject]);

  useEffect(() => {
    if (!selectedSubject || !canAccessCourses) {
      setProblems([]);
      return;
    }

    const fetchProblems = async () => {
      setProblemsLoading(true);
      try {
        const data = await subjectService.getSubjectProblems(selectedSubject.id);
        setProblems(data || []);
      } catch (err) {
        console.error('Failed to fetch subject problems:', err);
        setProblems([]);
      } finally {
        setProblemsLoading(false);
      }
    };

    fetchProblems();
  }, [selectedSubject, canAccessCourses]);

  const handleSelectSubject = (subject: Subject) => {
    setSearchParams({ subjectId: subject.id });
  };

  const handleSelectTopic = (topicName: string | null) => {
    if (!selectedSubject) return;
    if (topicName === null) {
      setSearchParams({ subjectId: selectedSubject.id, view: 'all' });
    } else {
      setSearchParams({ subjectId: selectedSubject.id, topic: topicName });
    }
  };

  const handleSelectLesson = (lesson: Lesson) => {
    if (!selectedSubject) return;
    setSearchParams({ subjectId: selectedSubject.id, lessonId: lesson.id });
  };

  const handleBackToTopics = () => {
    if (!selectedSubject) return;
    setSearchParams({ subjectId: selectedSubject.id });
  };

  const handleBackToCatalog = () => {
    setSelectedSubject(null);
    setSearchParams({});
  };

  const handleSelectProblem = (problemId: string, problemType?: string) => {
    const codeUpper = selectedSubject ? selectedSubject.code.toUpperCase() : '';
    const typeUpper = (problemType || '').toUpperCase();
    const isSql = typeUpper === 'SQL' || codeUpper.includes('SQL');
    const isWeb =
      typeUpper === 'WEB_FRONTEND' ||
      typeUpper === 'HTML' ||
      typeUpper === 'CSS' ||
      typeUpper === 'JS' ||
      ['WEB_FE', 'HTML', 'CSS', 'JS', 'FRONTEND'].some((c) => codeUpper.includes(c));

    if (isWeb) {
      navigate(`/courses/web/${selectedSubject?.id}/${problemId}`);
    } else if (isSql) {
      navigate(`/courses/sql/${selectedSubject?.id}/${problemId}`);
    } else {
      navigate(`/subject-practice/${problemId}`);
    }
  };

  if (!subjectsLoading && (role === 'STUDENT' || !role) && subjects.length === 0) {
    return (
      <div className="min-h-screen flex flex-col justify-between bright-theme-bg text-stone-800 font-sans grid-bg">
        <style>{`
          body {
            background-color: #f7f3eb !important;
          }
          .bright-theme-bg {
            background: linear-gradient(160deg, #f7f3eb 0%, #faedf5 35%, #e8f0fe 70%, #e9f7ee 100%) !important;
          }
          .grid-bg {
            background-image: radial-gradient(rgba(249, 115, 22, 0.05) 1.5px, transparent 1.5px);
            background-size: 24px 24px;
          }
        `}</style>

        <HeaderNav />

        <main className="flex-1 w-full max-w-xl mx-auto px-4 py-16 flex flex-col items-center justify-center text-center z-10">
          <div className="bg-white/80 backdrop-blur-md border border-stone-200 p-8 rounded-3xl shadow-xl space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 mx-auto shadow-sm">
              <Lock className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-black text-stone-900">Yêu cầu quyền truy cập Học phần</h2>
              <p className="text-xs text-stone-600 leading-relaxed font-medium">
                Tài khoản của bạn chưa được cấp quyền truy cập <strong className="text-orange-600">Học phần</strong> nào. Vui lòng liên hệ với Quản trị viên (Admin) để được phân quyền môn học.
              </p>
            </div>

            <button
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 to-red-600 text-white font-extrabold text-xs rounded-xl cursor-pointer hover:opacity-95 shadow-md transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay về Trang chủ</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (checkingOnboarding) {
    return (
      <div className="fixed inset-0 z-50 bg-gradient-to-br from-amber-50 via-orange-50 to-orange-100 flex flex-col items-center justify-center text-stone-900 p-6 space-y-5 select-none font-sans will-change-transform animate-fadeIn">
        <div className="relative w-20 h-20 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-3 border-orange-200 border-t-orange-600 animate-spin" />
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center shadow-lg shadow-orange-500/30">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
        </div>

        <div className="text-center space-y-1.5 max-w-sm z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 bg-orange-600 text-white rounded-full text-[10px] font-extrabold uppercase tracking-widest shadow-xs">
            <Bot className="w-3.5 h-3.5" />
            <span>KHỞI TẠO BÀI TEST ĐẦU VÀO</span>
          </span>
          <h2 className="text-lg font-black text-stone-900 tracking-tight">
            Đang Kết Nối AI Agent Onboarding...
          </h2>
          <p className="text-xs text-stone-600 leading-relaxed font-semibold">
            Tối ưu lộ trình & chuẩn bị bài test xác minh năng lực cho bạn.
          </p>
        </div>

        <div className="w-48 h-1.5 bg-orange-200 rounded-full overflow-hidden relative">
          <div className="w-full h-full bg-gradient-to-r from-orange-500 via-amber-400 to-orange-600 rounded-full animate-pulse" />
        </div>
      </div>
    );
  }

  let activeLesson: Lesson | null = null;
  let activeLessonTopic: any = null;
  if (selectedSubject && currentLessonId) {
    for (const top of selectedSubject.topics || []) {
      const found = (top.lessons || []).find((l) => l.id === currentLessonId);
      if (found) {
        activeLesson = found;
        activeLessonTopic = top;
        break;
      }
    }
  }

  const isLessonView = Boolean(selectedSubject && activeLesson && activeLessonTopic);
  const isTier3ProblemView = Boolean(selectedSubject && !isLessonView && (currentTopicName !== null || currentViewAll));
  const isTier2TopicView = Boolean(selectedSubject && !isLessonView && !isTier3ProblemView);

  return (
    <div className={`relative ${selectedSubject ? 'h-screen overflow-hidden' : 'min-h-screen'} flex flex-col bright-theme-bg text-stone-800 overflow-x-clip font-sans grid-bg`}>
      <style>{`
        html, body {
          background-color: #f7f3eb !important;
          background: linear-gradient(160deg, #f7f3eb 0%, #faedf5 35%, #e8f0fe 70%, #e9f7ee 100%) fixed !important;
        }
        .bright-theme-bg {
          background: linear-gradient(160deg, #f7f3eb 0%, #faedf5 35%, #e8f0fe 70%, #e9f7ee 100%) fixed !important;
        }
        .grid-bg {
          background-image: radial-gradient(rgba(249, 115, 22, 0.05) 1.5px, transparent 1.5px);
          background-size: 24px 24px;
        }
      `}</style>

      <div className="absolute top-[-10%] left-[-10%] w-[45%] h-[45%] rounded-full bg-orange-400/10 blur-[130px] select-none pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[45%] h-[45%] rounded-full bg-purple-400/10 blur-[130px] select-none pointer-events-none" />

      <HeaderNav activeTab="courses" />

      <main className={`flex-1 w-full z-10 flex flex-col ${selectedSubject ? 'max-w-none p-0 overflow-hidden' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8'}`}>
        {!selectedSubject && (
          <CourseCatalogView
            subjects={subjects}
            loading={subjectsLoading}
            onSelectSubject={handleSelectSubject}
          />
        )}

        {isTier2TopicView && selectedSubject && (
          <CourseTopicCardGrid
            subject={selectedSubject}
            problems={problems}
            loading={problemsLoading}
            onSelectTopic={handleSelectTopic}
            onSelectLesson={handleSelectLesson}
            onSelectProblem={handleSelectProblem}
            onBackToCatalog={handleBackToCatalog}
          />
        )}

        {isLessonView && selectedSubject && activeLesson && activeLessonTopic && (
          <LessonDetailView
            subject={selectedSubject}
            topic={activeLessonTopic}
            lesson={activeLesson}
            allLessons={activeLessonTopic.lessons || []}
            problems={problems}
            onSelectLesson={handleSelectLesson}
            onSelectProblem={handleSelectProblem}
            onBackToTopics={handleBackToTopics}
          />
        )}

        {isTier3ProblemView && selectedSubject && (
          <LeetCodeProblemTable
            subject={selectedSubject}
            activeTopicName={currentTopicName}
            problems={problems}
            loading={problemsLoading}
            onSelectProblem={handleSelectProblem}
            onBackToTopics={handleBackToTopics}
            onBackToCatalog={handleBackToCatalog}
          />
        )}
      </main>

      <ArenaChatbot />
    </div>
  );
};
