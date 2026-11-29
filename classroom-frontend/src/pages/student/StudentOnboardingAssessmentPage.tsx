import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { subjectService, type Subject, type SubjectTopic, type Lesson } from '../../services/subjectService';
import api from '../../services/api';
import { HeaderNav } from '../../components/shared/HeaderNav';
import { GamifiedSpotlightTour } from '../../components/student/onboarding/GamifiedSpotlightTour';
import { MonacoWrapper } from '../../components/shared/MonacoWrapper';
import { AiSubmittingModal } from '../../components/student/AiSubmittingModal';
import {
  Sparkles, CheckCircle2, Circle, ArrowRight, BookOpen, Target, Award, ShieldCheck, HelpCircle, AlertCircle, RefreshCw, Check, ArrowLeft, Code, Play, Terminal, Loader2, ChevronLeft, ChevronRight, List, Clock, Cpu, Zap, Database
} from 'lucide-react';

export const StudentOnboardingAssessmentPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const subjectId = searchParams.get('subjectId');

  const [subject, setSubject] = useState<Subject | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedLessonIds, setSelectedLessonIds] = useState<Set<string>>(new Set());

  const [showTour, setShowTour] = useState<boolean>(true);
  const [tourStep, setTourStep] = useState<number>(1);

  const [flowStage, setFlowStage] = useState<'CHECKLIST' | 'DIAGNOSTIC_TEST' | 'SUMMARY'>('CHECKLIST');
  const [activeTopicId, setActiveTopicId] = useState<string>('');

  const [diagnosticQuestions, setDiagnosticQuestions] = useState<any[]>([]);
  const [testAnswers, setTestAnswers] = useState<Record<string, number>>({});
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState<number>(0);
  const [loadingTest, setLoadingTest] = useState<boolean>(false);
  const [submittingTest, setSubmittingTest] = useState<boolean>(false);

  const [codingSolutions, setCodingSolutions] = useState<Record<string, string>>({});
  const [editorLanguage, setEditorLanguage] = useState<string>('cpp');
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [compileResult, setCompileResult] = useState<any | null>(null);
  const [isProblemListCollapsed, setIsProblemListCollapsed] = useState<boolean>(false);

  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [activeIoTab, setActiveIoTab] = useState<'input' | 'output'>('input');
  const [problemSubmissions, setProblemSubmissions] = useState<Record<string, { submitted: boolean; passed?: boolean; score?: number; verdictText?: string; passedCases?: number; totalCases?: number }>>({});
  const [submittingSingleProblem, setSubmittingSingleProblem] = useState<boolean>(false);
  const [singleProblemGradingResult, setSingleProblemGradingResult] = useState<any | null>(null);

  const [placementResult, setPlacementResult] = useState<any | null>(null);

  useEffect(() => {
    if (!subjectId) {
      navigate('/courses');
      return;
    }

    const fetchSubjectDetails = async () => {
      setLoading(true);
      try {
        const data = await subjectService.getSubjectById(subjectId);
        setSubject(data);
      } catch (err) {
        console.error('Failed to load subject for onboarding:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchSubjectDetails();
  }, [subjectId]);

  if (loading || !subject) {
    return (
      <div className="min-h-screen bg-stone-900 text-white flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-2xl border-4 border-orange-500 border-t-transparent animate-spin mb-4" />
        <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">ĐANG KHỞI TẠO LỘ TRÌNH CÁ NHÂN HÓA...</span>
      </div>
    );
  }

  const allTopics: SubjectTopic[] = subject.topics || [];
  const allLessons: Lesson[] = allTopics.flatMap((t) => t.lessons || []);

  const toggleLessonSelection = (lessonId: string) => {
    setSelectedLessonIds((prev) => {
      const next = new Set(prev);
      if (next.has(lessonId)) {
        next.delete(lessonId);
      } else {
        next.add(lessonId);
      }
      return next;
    });
  };

  const handleSelectAllInTopic = (topicLessons: Lesson[]) => {
    const topicIds = topicLessons.map((l) => l.id);
    const allSelected = topicIds.every((id) => selectedLessonIds.has(id));

    setSelectedLessonIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        topicIds.forEach((id) => next.delete(id));
      } else {
        topicIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleStartDiagnosticTest = async () => {
    if (selectedLessonIds.size === 0) {
      handleCompleteOnboardingWithoutTest();
      return;
    }

    setLoadingTest(true);
    try {
      const res = await api.post(`/personalization/placement/${subject.id}/generate`, {
        selfAssessedLessonIds: Array.from(selectedLessonIds),
      });

      let qList = res.data?.questions || [];

      if (qList.length === 0) {
        const selfAssessedLessons = allLessons.filter((l) => selectedLessonIds.has(l.id));
        qList = selfAssessedLessons.flatMap((l) => [
          {
            id: `place_${l.id}_1`,
            lessonId: l.id,
            lessonTitle: l.title,
            type: 'QUIZ',
            question: `Xác minh bài "${l.title}": Khái niệm nào mô tả đúng nhất về nội dung cốt lõi của bài học này?`,
            options: [
              `Hiểu và làm chủ cấu trúc, nguyên lý thực thi của bài ${l.title}`,
              `Chỉ đọc qua lý thuyết không áp dụng vào bài tập ${l.title}`,
              `Bỏ qua các kiểm tra cú pháp khi thực thi ${l.title}`,
              `Không có giá trị trong thực hành lập trình`
            ]
          },
          {
            id: `place_${l.id}_2`,
            lessonId: l.id,
            lessonTitle: l.title,
            type: 'QUIZ',
            question: `Khi làm việc với bài "${l.title}", quy trình xử lý nào sau đây được coi là chuẩn xác nhất?`,
            options: [
              `Xây dựng logic đúng cú pháp, kiểm soát lỗi & tối ưu cho ${l.title}`,
              `Chạy mã nguồn ngẫu nhiên không kiểm tra kết quả`,
              `Viết chương trình không kiểm soát lỗi`,
              `Chỉ chụp ảnh màn hình mà không thực thi`
            ]
          }
        ]);
      }

      setDiagnosticQuestions(qList);
      setFlowStage('DIAGNOSTIC_TEST');
      setCurrentQuestionIdx(0);
      setTestAnswers({});
    } catch (err) {
      console.error('Failed to generate diagnostic placement test:', err);
      const selfAssessedLessons = allLessons.filter((l) => selectedLessonIds.has(l.id));
      const fallbackList = selfAssessedLessons.flatMap((l) => [
        {
          id: `place_${l.id}_1`,
          lessonId: l.id,
          lessonTitle: l.title,
          type: 'QUIZ',
          question: `Xác minh bài "${l.title}": Khái niệm nào mô tả đúng nhất về nội dung cốt lõi của bài học này?`,
          options: [
            `Hiểu và làm chủ cấu trúc, nguyên lý thực thi của bài ${l.title}`,
            `Chỉ đọc qua lý thuyết không áp dụng vào bài tập ${l.title}`,
            `Bỏ qua các kiểm tra cú pháp khi thực thi ${l.title}`,
            `Không có giá trị trong thực hành lập trình`
          ]
        }
      ]);
      setDiagnosticQuestions(fallbackList);
      setFlowStage('DIAGNOSTIC_TEST');
      setCurrentQuestionIdx(0);
      setTestAnswers({});
    } finally {
      setLoadingTest(false);
    }
  };

  const handleRunCode = async () => {
    const q = diagnosticQuestions[currentQuestionIdx];
    if (!q) return;

    const defaultCode =
      editorLanguage === 'cpp'
        ? `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Viết chương trình giải bài toán tại đây\n    \n    return 0;\n}`
        : editorLanguage === 'c'
        ? `#include <stdio.h>\n\nint main() {\n    // Viết chương trình tại đây\n    return 0;\n}`
        : editorLanguage === 'python'
        ? `# Viết mã nguồn Python tại đây\n`
        : `// Viết mã nguồn JavaScript tại đây\n`;

    const code = codingSolutions[q.id] || defaultCode;
    const input = customInputs[q.id] !== undefined ? customInputs[q.id] : (q.sampleInput || '');

    setIsCompiling(true);
    setCompileResult(null);
    setActiveIoTab('output');

    try {
      const res = await api.post('/arena/compile', {
        code,
        language: editorLanguage,
        input,
      });
      setCompileResult(res.data);
    } catch (err: any) {
      setCompileResult({
        success: false,
        stderr: err.response?.data?.message || 'Lỗi hệ thống khi biên dịch thử mã nguồn.',
      });
    } finally {
      setIsCompiling(false);
    }
  };

  const handleSubmitSingleProblem = async () => {
    const q = diagnosticQuestions[currentQuestionIdx];
    if (!q) return;

    const defaultCode =
      editorLanguage === 'cpp'
        ? `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Viết chương trình giải bài toán tại đây\n    \n    return 0;\n}`
        : editorLanguage === 'c'
        ? `#include <stdio.h>\n\nint main() {\n    // Viết chương trình tại đây\n    return 0;\n}`
        : editorLanguage === 'python'
        ? `# Viết mã nguồn Python tại đây\n`
        : `// Viết mã nguồn JavaScript tại đây\n`;

    const code = codingSolutions[q.id] || defaultCode;
    setSubmittingSingleProblem(true);

    try {
      const res = await api.post('/personalization/placement/grade-problem', {
        problemId: q.id,
        code,
        language: editorLanguage,
      });

      const gradeData = res.data;

      setProblemSubmissions((prev) => ({
        ...prev,
        [q.id]: {
          submitted: true,
          passed: gradeData.success,
          score: gradeData.score,
          verdictText: gradeData.verdictText,
          passedCases: gradeData.passedCases,
          totalCases: gradeData.totalCases,
        },
      }));

      setTestAnswers((prev) => ({
        ...prev,
        [q.id]: gradeData.success ? 0 : 1,
      }));

      setSingleProblemGradingResult(gradeData);
    } catch (err: any) {
      alert('Lỗi khi nộp bài chấm kiểm thử: ' + (err.response?.data?.message || err.message));
    } finally {
      setSubmittingSingleProblem(false);
    }
  };

  const handleSubmitDiagnosticTest = async () => {
    setSubmittingTest(true);
    try {
      const res = await api.post(`/personalization/placement/${subject.id}/submit`, {
        selfAssessedLessonIds: Array.from(selectedLessonIds),
        answers: testAnswers,
        codingSolutions,
        editorLanguage,
      });

      setPlacementResult(res.data);
      setFlowStage('SUMMARY');
    } catch (err) {
      console.error('Failed to submit diagnostic placement test:', err);
      alert('Có lỗi xảy ra khi nộp bài test xác minh.');
    } finally {
      setSubmittingTest(false);
    }
  };

  const handleCompletePlacementDirectly = async () => {
    try {
      const res = await api.post(`/personalization/placement/${subject.id}/submit`, {
        selfAssessedLessonIds: Array.from(selectedLessonIds),
        answers: {},
      });
      setPlacementResult(res.data);
      setFlowStage('SUMMARY');
    } catch (err) {
      handleCompleteOnboardingWithoutTest();
    }
  };

  const handleCompleteOnboardingWithoutTest = () => {
    navigate(`/courses?subjectId=${subject.id}`);
  };

  const getTourConfig = () => {
    switch (tourStep) {
      case 1:
        return {
          targetId: 'spotlight-welcome-banner',
          title: 'Khám Phá Lộ Trình Gốc Học Phần',
          description: `Chào mừng bạn đến với ${subject.name}! Đây là cấu trúc bài học nguyên bản. AI Agent sẽ giúp bạn cá nhân hóa và tối ưu lộ trình này theo đúng năng lực thực tế của bạn.`,
        };
      case 2:
        return {
          targetId: 'spotlight-lesson-checklist',
          title: 'Tích Chọn Các Bài Học Đã Biết',
          description: 'Hãy tích chọn những bài học hoặc kiến thức bạn cảm thấy đã biết hoặc đã học qua ở trường/tự học để tiết kiệm thời gian!',
        };
      case 3:
        return {
          targetId: 'spotlight-verify-button',
          title: 'Xác Nhận & Kiểm Tra Năng Lực',
          description: 'Sau khi chọn xong, bấm nút này để AI chuẩn bị bài test rút gọn xác minh năng lực và chính thức khởi tạo Lộ trình cá nhân hóa cho bạn!',
        };
      default:
        return {
          targetId: 'spotlight-welcome-banner',
          title: 'Dẫn Dắt Hướng Dẫn',
          description: 'Hãy làm theo các bước hướng dẫn để thiết lập lộ trình học tập tối ưu.',
        };
    }
  };

  const currentTourConfig = getTourConfig();

  return (
    <div className="relative min-h-screen flex flex-col bright-theme-bg text-stone-800 font-sans grid-bg">
      <style>{`
        html, body {
          background-color: #f8fafc !important;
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

      {flowStage !== 'DIAGNOSTIC_TEST' && <HeaderNav activeTab="courses" />}

      {showTour && flowStage === 'CHECKLIST' && (
        <GamifiedSpotlightTour
          step={tourStep}
          totalSteps={3}
          targetId={currentTourConfig.targetId}
          title={currentTourConfig.title}
          description={currentTourConfig.description}
          onNext={() => {
            if (tourStep < 3) setTourStep(tourStep + 1);
            else setShowTour(false);
          }}
          onPrev={() => {
            if (tourStep > 1) setTourStep(tourStep - 1);
          }}
          onSkip={() => setShowTour(false)}
        />
      )}

      <main className="flex-1 w-full max-w-[1536px] mx-auto px-2 sm:px-4 lg:px-6 py-6 z-10 space-y-6 animate-scaleUp">
        {flowStage === 'CHECKLIST' && (
          <div className="space-y-6 animate-fadeIn">
            <div
              id="spotlight-welcome-banner"
              className="rounded-2xl p-6 sm:p-7 text-slate-900 relative overflow-hidden flex flex-col lg:flex-row items-center justify-between gap-6 shadow-xs border"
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
                  <pattern id="dotGridHeaderOnboarding" width="12" height="12" patternUnits="userSpaceOnUse">
                    <circle cx="2.5" cy="2.5" r="1.5" fill="#E85D45" />
                  </pattern>
                </defs>
                <rect width="176" height="112" fill="url(#dotGridHeaderOnboarding)" />
              </svg>

              <div className="relative z-10 space-y-2.5 flex-1 min-w-0 max-w-4xl pr-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FFE2D9] border border-[#FFCFBF] rounded-full text-[#E0533C] text-[11px] font-bold tracking-wide shadow-xs">
                  <Sparkles className="w-3.5 h-3.5 text-[#F05A47]" />
                  <span>ONBOARDING & CÁ NHÂN HÓA HỌC PHẦN</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 leading-snug">
                  Chào Mừng Bạn Đến Với Học Phần {subject.name}!
                </h1>
                <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed max-w-3xl">
                  Để không lãng phí thời gian học lại kiến thức đã biết, hãy đánh dấu các bài học bạn đã từng trải qua ở trường hoặc tự học. AI Agent sẽ tạo bài <strong className="text-[#E0533C] font-black underline decoration-orange-300 underline-offset-2">Test Xác Minh Năng Lực</strong> rút gọn để miễn trừ bài học tương ứng cho bạn!
                </p>
              </div>

              <div className="relative z-10 shrink-0">
                <div className="bg-[#FFF3EF]/90 backdrop-blur-md border border-[#FFDACD] rounded-2xl px-5 py-4 flex items-center gap-4 shadow-xs">
                  <div className="w-10 h-10 rounded-xl bg-[#FFE6DC] flex items-center justify-center text-[#F05A47] shrink-0">
                    <Target className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] text-[#C06550] uppercase tracking-wider font-extrabold block">Đánh dấu bài học</span>
                    <span className="text-base font-black text-slate-900 font-mono">
                      {selectedLessonIds.size} / {allLessons.length} bài
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div id="spotlight-lesson-checklist" className="bg-white border-2 border-orange-200/90 rounded-3xl p-4 sm:p-6 shadow-xs relative overflow-hidden space-y-5 animate-fadeIn">
              <div className="space-y-1">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-lg sm:text-xl font-black text-stone-900 tracking-tight">
                    Danh Sách Bài Học Thuộc Lộ Trình Gốc
                  </h3>
                  <span className="text-xs text-stone-500 font-bold bg-orange-50 px-3 py-1 rounded-full border border-orange-200">
                    {allLessons.length} bài học • {allTopics.length} chương
                  </span>
                </div>
                <p className="text-xs text-stone-500 font-medium">
                  Tích chọn các bài bạn <strong className="text-orange-600">Đã biết</strong> dưới từng chặng lộ trình nằm ngang để AI chuẩn bị Bài Test Xác Minh Năng Lực!
                </p>
              </div>

              <div className="overflow-x-auto pb-4 pt-1 no-scrollbar">
                <div className="min-w-[1100px] space-y-5">
                  
                  <div className="relative pt-4 pb-2 px-1">
                    <div className="absolute top-[30px] left-10 right-10 h-1 bg-gradient-to-r from-orange-400 via-amber-400 to-orange-500 rounded-full z-0" />

                    <div className="grid grid-cols-7 gap-3 relative z-10">
                      {allTopics.map((topic, tIdx) => {
                        const topicLessons = topic.lessons || [];
                        const selectedInTopicCount = topicLessons.filter((l) => selectedLessonIds.has(l.id)).length;
                        const isAllSelected = topicLessons.length > 0 && selectedInTopicCount === topicLessons.length;
                        const isActive = activeTopicId === topic.id;

                        return (
                          <div key={topic.id} className="flex justify-center">
                            <button
                              type="button"
                              onClick={() => setActiveTopicId(topic.id)}
                              className={`w-9 h-9 rounded-full font-mono font-black text-xs flex items-center justify-center transition-colors cursor-pointer select-none ${
                                isActive
                                  ? 'bg-orange-600 text-white ring-4 ring-orange-200 shadow-md'
                                  : isAllSelected
                                  ? 'bg-emerald-500 text-white border-2 border-white shadow-xs'
                                  : selectedInTopicCount > 0
                                  ? 'bg-orange-500 text-white border-2 border-white shadow-xs'
                                  : 'bg-white text-orange-600 border-2 border-orange-500 shadow-xs hover:bg-orange-50'
                              }`}
                              title={topic.name}
                            >
                              {isAllSelected ? <Check className="w-4.5 h-4.5 stroke-[3]" /> : tIdx + 1}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-3 items-start px-1">
                    {allTopics.map((topic, tIdx) => {
                      const topicLessons = topic.lessons || [];
                      const selectedInTopicCount = topicLessons.filter((l) => selectedLessonIds.has(l.id)).length;
                      const isAllSelected = topicLessons.length > 0 && selectedInTopicCount === topicLessons.length;
                      const isActive = activeTopicId === topic.id;
                      const displayTitle = topic.name.replace(/^Chương\s*\d+\s*:\s*/i, '').trim();

                      return (
                        <div
                          key={topic.id}
                          onClick={() => setActiveTopicId(topic.id)}
                          className={`space-y-3 p-2.5 rounded-2xl transition-colors cursor-pointer border-2 ${
                            isActive
                              ? 'border-orange-500 bg-orange-50/50 shadow-xs'
                              : 'border-stone-200/80 bg-stone-50/30 hover:border-orange-200 hover:bg-stone-50/70'
                          }`}
                        >
                          <div className="h-[92px] flex flex-col justify-between pb-1 border-b border-stone-200/80">
                            <div>
                              <h4 className="text-xs font-black text-stone-900 leading-snug line-clamp-2" title={displayTitle}>
                                {tIdx + 1}. {displayTitle}
                              </h4>
                              <span className="text-[10px] text-stone-500 font-bold block mt-0.5">
                                {selectedInTopicCount}/{topicLessons.length} đã chọn
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectAllInTopic(topicLessons);
                              }}
                              className="text-[10px] font-extrabold text-orange-600 hover:underline cursor-pointer flex items-center gap-1 self-start"
                            >
                              <span>{isAllSelected ? '✓ Bỏ chọn' : '+ Chọn tất cả'}</span>
                            </button>
                          </div>

                          <div className="space-y-2 pt-0.5">
                            {topicLessons.map((lesson) => {
                              const isChecked = selectedLessonIds.has(lesson.id);
                              return (
                                <div
                                  key={lesson.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleLessonSelection(lesson.id);
                                  }}
                                  className={`h-[58px] p-2.5 rounded-xl border transition-all cursor-pointer flex items-center gap-2 select-none ${
                                    isChecked
                                      ? 'border-orange-500 bg-orange-100/70 font-bold shadow-2xs'
                                      : 'border-stone-200 bg-white hover:bg-stone-50'
                                  }`}
                                >
                                  <div className="shrink-0">
                                    {isChecked ? (
                                      <CheckCircle2 className="w-4 h-4 text-orange-600" />
                                    ) : (
                                      <Circle className="w-4 h-4 text-stone-300" />
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <span className="text-[11px] font-extrabold text-stone-900 block leading-tight line-clamp-2" title={lesson.title}>
                                      {lesson.title}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                </div>
              </div>
            </div>

            <div id="spotlight-verify-button" className="p-5 bg-white/95 backdrop-blur-md text-stone-900 rounded-3xl shadow-2xl flex items-center justify-between flex-wrap gap-4 sticky bottom-6 z-30 border-2 border-orange-300">
              <div>
                <span className="text-[11px] font-extrabold text-stone-500 uppercase tracking-wider block">TRẠNG THÁI ĐÃ CHỌN</span>
                <span className="text-sm font-black text-orange-600">
                  {selectedLessonIds.size === 0
                    ? 'Bạn chưa chọn bài học nào (Bạn là người mới bắt đầu)'
                    : `Đã chọn ${selectedLessonIds.size} bài học để làm bài Test xác minh năng lực`}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {selectedLessonIds.size === 0 ? (
                  <button
                    onClick={handleCompleteOnboardingWithoutTest}
                    className="px-6 py-3 bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-extrabold text-xs rounded-2xl shadow-lg transition-all cursor-pointer flex items-center gap-2 active:scale-95"
                  >
                    <span>Bắt Đầu Học Theo Lộ Trình Gốc</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    onClick={handleStartDiagnosticTest}
                    disabled={loadingTest}
                    className="px-6 py-3 bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-extrabold text-xs rounded-2xl shadow-lg transition-all cursor-pointer flex items-center gap-2 active:scale-95 disabled:opacity-50"
                  >
                    <span>{loadingTest ? 'Đang tạo bài test...' : `Làm Bài Test Xác Minh Năng Lực (${selectedLessonIds.size} bài)`}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {flowStage === 'DIAGNOSTIC_TEST' && (
          <div className="space-y-3 max-w-[1536px] mx-auto animate-fadeIn select-none">
            <div className="flex items-center justify-between bg-white border border-stone-200 px-5 py-2.5 rounded-2xl shadow-xs">
              <div className="flex items-center gap-3">
                <span className="text-xs font-black uppercase text-stone-900 tracking-wider">
                  BÀI TEST XÁC MINH NĂNG LỰC DKT
                </span>
                <span className="text-xs font-mono font-black px-3 py-0.5 bg-orange-100 text-orange-800 rounded-full border border-orange-200">
                  Đang làm: Bài {currentQuestionIdx + 1} / {diagnosticQuestions.length}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsProblemListCollapsed(!isProblemListCollapsed)}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-extrabold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer border border-stone-250 transition-all"
                  title={isProblemListCollapsed ? 'Mở danh sách bài' : 'Thu gọn danh sách bài'}
                >
                  <List className="w-3.5 h-3.5 text-orange-600" />
                  <span>{isProblemListCollapsed ? 'Mở danh sách bài' : 'Đóng danh sách bài'}</span>
                  {isProblemListCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                </button>

                <button
                  onClick={() => setFlowStage('CHECKLIST')}
                  className="text-stone-500 hover:text-stone-800 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Quay lại chọn bài</span>
                </button>
              </div>
            </div>

            {diagnosticQuestions[currentQuestionIdx] && (() => {
              const q = diagnosticQuestions[currentQuestionIdx];
              const qId = q.id;
              const skillBadge = q.skillTag || 'DKT Skill';
              const currentCode = codingSolutions[qId] ?? (
                editorLanguage === 'cpp'
                  ? `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Viết chương trình giải bài toán tại đây\n    \n    return 0;\n}`
                  : editorLanguage === 'c'
                  ? `#include <stdio.h>\n\nint main() {\n    // Viết chương trình tại đây\n    return 0;\n}`
                  : editorLanguage === 'python'
                  ? `# Viết mã nguồn Python tại đây\n`
                  : `// Viết mã nguồn JavaScript tại đây\n`
              );

              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 h-[760px] min-h-0">
                  {!isProblemListCollapsed && (
                    <div className="lg:col-span-3 bg-white border border-stone-200 rounded-3xl p-4 shadow-sm flex flex-col min-h-0 overflow-hidden text-left animate-fadeIn">
                      <div className="flex items-center justify-between border-b border-stone-150 pb-3 mb-3 shrink-0">
                        <div className="flex items-center gap-2">
                          <List className="w-4 h-4 text-orange-600" />
                          <span className="text-xs font-black uppercase text-stone-900 tracking-wider">
                            DANH SÁCH BÀI ({diagnosticQuestions.length})
                          </span>
                        </div>
                        <button
                          onClick={() => setIsProblemListCollapsed(true)}
                          className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 hover:text-stone-900 transition-colors cursor-pointer border border-stone-250 flex items-center gap-1 text-[11px] font-bold"
                          title="Đóng hẳn danh sách bài"
                        >
                          <span>Đóng</span>
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                        {diagnosticQuestions.map((item, idx) => {
                          const sub = problemSubmissions[item.id];
                          const isSubmitted = Boolean(sub && sub.submitted);
                          const isCurrent = idx === currentQuestionIdx;

                          return (
                            <div
                              key={item.id || idx}
                              onClick={() => {
                                setCurrentQuestionIdx(idx);
                                setCompileResult(null);
                              }}
                              className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-2.5 select-none ${
                                isCurrent
                                  ? 'border-orange-500 bg-orange-50/80 font-bold shadow-2xs ring-1 ring-orange-400'
                                  : isSubmitted
                                  ? 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 text-stone-800'
                                  : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
                              }`}
                            >
                              <span className={`w-6 h-6 rounded-lg text-xs font-mono font-black shrink-0 flex items-center justify-center ${
                                isCurrent
                                  ? 'bg-orange-600 text-white'
                                  : isSubmitted
                                  ? sub?.passed
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-rose-600 text-white'
                                  : 'bg-stone-100 text-stone-600'
                              }`}>
                                {idx + 1}
                              </span>

                              <div className="min-w-0 flex-1 space-y-0.5">
                                <span className="text-[11px] font-extrabold text-stone-900 block leading-tight line-clamp-1">
                                  {item.title || item.question}
                                </span>
                                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                  <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded">
                                    {item.skillTag || 'DKT Skill'}
                                  </span>
                                  {isSubmitted && (
                                    <span className={`text-[9px] font-extrabold flex items-center gap-0.5 ${
                                      sub?.passed ? 'text-emerald-700' : 'text-rose-700'
                                    }`}>
                                      {sub?.passed ? (
                                        <>
                                          <Check className="w-3 h-3 text-emerald-600" /> Đã nộp (Đúng)
                                        </>
                                      ) : (
                                        <>
                                          <AlertCircle className="w-3 h-3 text-rose-600" /> Đã nộp (Chưa đúng - {sub?.score || 0}%)
                                        </>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className={`${isProblemListCollapsed ? 'lg:col-span-5' : 'lg:col-span-4'} bg-white border border-stone-200 rounded-3xl p-5 shadow-sm flex flex-col min-h-0 overflow-hidden text-left`}>
                    <div className="border-b border-stone-150 pb-3 space-y-2 shrink-0">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-[10px] font-extrabold text-orange-600 uppercase tracking-wider block">
                          Bài kiểm tra: {q.lessonTitle || 'Kỹ năng DKT'}
                        </span>
                      </div>

                      <h2 className="text-base font-black text-stone-900 leading-snug">
                        {q.title || q.question}
                      </h2>
                    </div>

                    <div className="flex-1 overflow-y-auto pt-4 space-y-4 pr-1 text-xs text-stone-700 leading-relaxed font-medium">
                      {q.description && (
                        <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 space-y-2">
                          <h4 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider">Yêu cầu đề bài:</h4>
                          <p className="whitespace-pre-wrap">{q.description}</p>
                        </div>
                      )}

                      {(q.inputFormat || q.outputFormat) && (
                        <div className="space-y-3 bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs">
                          {q.inputFormat && (
                            <div className="space-y-1">
                              <span className="font-extrabold text-stone-900 text-[11px] uppercase tracking-wider">Định dạng đầu vào:</span>
                              <p className="text-stone-600">{q.inputFormat}</p>
                            </div>
                          )}
                          {q.outputFormat && (
                            <div className="space-y-1">
                              <span className="font-extrabold text-stone-900 text-[11px] uppercase tracking-wider">Định dạng đầu ra:</span>
                              <p className="text-stone-600">{q.outputFormat}</p>
                            </div>
                          )}
                        </div>
                      )}

                      {(q.sampleInput || q.sampleOutput) && (
                        <div className="space-y-3 pt-1">
                          <h4 className="font-extrabold text-stone-900 text-xs uppercase tracking-wider">Ví dụ mẫu:</h4>
                          <div className="grid grid-cols-1 gap-2.5 font-mono text-[11px]">
                            {q.sampleInput && (
                              <div className="bg-slate-100/90 text-slate-900 p-3 rounded-xl border border-slate-300/80 shadow-2xs">
                                <span className="font-sans font-extrabold text-[10px] text-orange-600 uppercase block mb-1">Dữ liệu đầu vào mẫu</span>
                                <pre className="whitespace-pre-wrap font-mono text-slate-800 font-bold">{q.sampleInput}</pre>
                              </div>
                            )}
                            {q.sampleOutput && (
                              <div className="bg-amber-50/80 text-amber-950 p-3 rounded-xl border border-amber-200/90 shadow-2xs">
                                <span className="font-sans font-extrabold text-[10px] text-amber-700 uppercase block mb-1">Kết quả đầu ra mẫu</span>
                                <pre className="whitespace-pre-wrap font-mono text-emerald-700 font-black">{q.sampleOutput}</pre>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className={`${isProblemListCollapsed ? 'lg:col-span-7' : 'lg:col-span-5'} flex flex-col gap-3 min-h-0 text-left`}>
                    <div className="flex-1 bg-stone-50 border border-stone-250 rounded-3xl overflow-hidden flex flex-col shadow-sm min-h-0">
                      <div className="h-11 bg-stone-100/90 border-b border-stone-200 px-4 flex items-center justify-between text-xs text-stone-800 select-none shrink-0">
                        <div className="flex items-center gap-2">
                          <Code className="w-4 h-4 text-orange-600" />
                          <span className="font-extrabold text-stone-900 uppercase tracking-wide">TRÌNH SOẠN THẢO MÃ NGUỒN</span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-[11px] font-bold text-stone-600">Ngôn ngữ:</span>
                          <select
                            value={editorLanguage}
                            onChange={(e) => setEditorLanguage(e.target.value)}
                            className="bg-white text-orange-600 border border-stone-300 px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold outline-none cursor-pointer shadow-2xs"
                          >
                            <option value="cpp">C++ (G++ 17)</option>
                            <option value="c">C (GCC 9)</option>
                            <option value="python">Python 3</option>
                            <option value="javascript">JavaScript (NodeJS)</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 relative bg-white">
                        <MonacoWrapper
                          value={currentCode}
                          onChange={(val) => {
                            setCodingSolutions({
                              ...codingSolutions,
                              [qId]: val || '',
                            });
                          }}
                          language={editorLanguage}
                          theme="vs"
                          readOnly={false}
                        />
                      </div>
                    </div>

                    <div className="h-64 bg-stone-100/90 border border-stone-250 rounded-3xl p-3.5 flex flex-col shrink-0 shadow-inner">
                      <div className="flex items-center justify-between border-b border-stone-250 pb-2.5 mb-2.5 px-1 shrink-0 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <Terminal className="w-4 h-4 text-orange-600" />
                          <span className="text-xs font-black uppercase text-stone-900 tracking-wider">
                            THỰC THI
                          </span>
                          {isCompiling && (
                            <span className="text-[11px] font-bold text-orange-600 animate-pulse flex items-center gap-1 ml-2">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Đang chạy thử...
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            disabled={isCompiling}
                            onClick={handleRunCode}
                            className="px-3.5 py-1.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-extrabold text-xs rounded-xl shadow-md border border-indigo-500/30 cursor-pointer flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
                          >
                            {isCompiling ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-white text-white" />
                            )}
                            <span>Chạy Thử</span>
                          </button>

                          <button
                            onClick={handleSubmitSingleProblem}
                            disabled={submittingSingleProblem}
                            className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-extrabold text-xs rounded-xl cursor-pointer shadow-md disabled:opacity-50 flex items-center gap-1.5 transition-all active:scale-95"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{submittingSingleProblem ? 'Đang chấm...' : 'Nộp Bài Này'}</span>
                          </button>

                          <button
                            onClick={handleSubmitDiagnosticTest}
                            disabled={submittingTest}
                            className="px-4 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs rounded-xl cursor-pointer shadow-md disabled:opacity-50 flex items-center gap-1.5 transition-all active:scale-95"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{submittingTest ? 'Đang nộp...' : 'HOÀN THÀNH BÀI TEST'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="flex flex-col h-full space-y-1 min-h-0">
                          <span className="text-[10px] font-extrabold uppercase text-stone-600 block tracking-wide">
                            Dữ liệu đầu vào:
                          </span>
                          <textarea
                            value={
                              customInputs[q.id] !== undefined
                                ? customInputs[q.id]
                                : (q.sampleInput || '')
                            }
                            onChange={(e) =>
                              setCustomInputs({
                                ...customInputs,
                                [q.id]: e.target.value,
                              })
                            }
                            placeholder="Nhập dữ liệu đầu vào..."
                            className="w-full flex-1 p-2.5 bg-white border border-stone-300 rounded-xl font-mono text-xs text-stone-900 outline-none focus:border-orange-500 resize-none shadow-2xs leading-relaxed"
                          />
                        </div>

                        <div className="flex flex-col h-full space-y-1 min-h-0">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase text-stone-600 block tracking-wide">
                              Kết quả thực thi:
                            </span>
                            {compileResult && (
                              <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded ${compileResult.success ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                {compileResult.success ? 'Thực thi thành công' : 'Lỗi thực thi'}
                              </span>
                            )}
                          </div>

                          <div className="flex-1 min-h-0 bg-white border border-stone-300 rounded-xl p-2.5 overflow-y-auto font-mono text-xs text-stone-800 shadow-2xs select-text">
                            {compileResult ? (
                              compileResult.success ? (
                                <div className="space-y-1 text-emerald-700">
                                  {compileResult.stdout ? (
                                    <pre className="text-stone-900 text-[11px] whitespace-pre-wrap font-bold font-mono">
                                      {compileResult.stdout}
                                    </pre>
                                  ) : (
                                    <p className="text-stone-500 italic text-[11px]">Chương trình thực thi hoàn tất (Không xuất ra màn hình).</p>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-1 text-red-700">
                                  <pre className="text-red-800 text-[11px] whitespace-pre-wrap font-mono font-semibold">
                                    {compileResult.stderr || compileResult.message || 'Lỗi không xác định.'}
                                  </pre>
                                </div>
                              )
                            ) : (
                              <p className="text-stone-400 italic text-[11px] pt-1">
                                Nhập dữ liệu đầu vào bên trái và bấm <strong className="text-indigo-600 font-extrabold">"▶️ Chạy Thử"</strong> để xem kết quả tại đây...
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {flowStage === 'SUMMARY' && placementResult && (
          <div className="max-w-2xl mx-auto space-y-6 animate-fadeIn">
            <div className="bg-white border border-stone-200 rounded-3xl p-8 shadow-2xl text-center space-y-6">
              <div className="w-20 h-20 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-md">
                <Award className="w-10 h-10" />
              </div>

              <div className="space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
                  KẾT QUẢ XÁC MINH NĂNG LỰC DKT
                </span>
                <h2 className="text-2xl font-black text-stone-900">
                  Lộ Trình Cá Nhân Hóa Của Bạn Đã Sẵn Sàng!
                </h2>
                <p className="text-xs text-stone-600 font-medium max-w-md mx-auto">
                  Dựa trên kết quả bài test xác minh, AI Agent đã tối ưu lộ trình môn học <strong className="text-orange-600">{subject.name}</strong> dành riêng cho bạn!
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-left pt-2">
                <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl space-y-1">
                  <span className="text-[10px] text-emerald-800 font-bold block">BÀI HỌC ĐƯỢC MIỄN TRỪ</span>
                  <span className="text-2xl font-black text-emerald-700 font-mono block">
                    {placementResult.skippedLessonCount || 0} bài
                  </span>
                  <span className="text-[10px] text-stone-500 block">Đã được công nhận qua Test đầu vào</span>
                </div>

                <div className="p-4 bg-orange-50/70 border border-orange-200/80 rounded-2xl space-y-1">
                  <span className="text-[10px] text-orange-800 font-bold block">ĐIỂM XÁC MINH TEST</span>
                  <span className="text-2xl font-black text-orange-600 font-mono block">
                    {placementResult.testScore || 0}%
                  </span>
                  <span className="text-[10px] text-stone-500 block">Độ chính xác chấm bộ kiểm thử thực tế</span>
                </div>
              </div>

              {placementResult.problemGradeResults && (
                <div className="space-y-3 text-left border-t border-stone-200 pt-4">
                  <h4 className="text-xs font-black text-stone-900 uppercase tracking-wider">
                    BẢNG KẾT QUẢ CHẤM BỘ KIỂM THỬ THỰC TẾ:
                  </h4>
                  <div className="space-y-2">
                    {Object.entries(placementResult.problemGradeResults).map(([pId, res]: [string, any], idx) => (
                      <div
                        key={pId}
                        className={`p-3 rounded-2xl border flex items-center justify-between text-xs font-medium ${
                          res.passed
                            ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                            : 'bg-red-50/80 border-red-200 text-red-950'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`w-5 h-5 rounded-md font-mono text-[11px] font-black flex items-center justify-center ${
                            res.passed ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                          }`}>
                            {idx + 1}
                          </span>
                          <span className="font-bold">Bài kiểm tra #{idx + 1}</span>
                        </div>

                        <div className="flex items-center gap-3 font-mono text-[11px] font-bold">
                          <span>Bộ kiểm thử: Đạt {res.passedCases}/{res.totalCases}</span>
                          <span className={`px-2 py-0.5 rounded-md ${
                            res.passed ? 'bg-emerald-200 text-emerald-900 font-black' : 'bg-red-200 text-red-900'
                          }`}>
                            {res.passed ? 'ĐẠT MIỄN TRỪ' : 'CHƯA ĐẠT'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={handleCompleteOnboardingWithoutTest}
                className="w-full py-4 bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-black text-sm rounded-2xl shadow-xl transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95"
              >
                <span>KHÁM PHÁ LỘ TRÌNH CÁ NHÂN HÓA CỦA TÔI</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        <AiSubmittingModal
          isOpen={submittingSingleProblem}
          title="Hệ thống đang chấm bộ kiểm thử testcase..."
          badgeText="JUDGE ENGINE GRADING"
          footerText="Vui lòng đợi trong giây lát để hệ thống thực thi mã nguồn qua sandbox cách ly..."
          steps={[
            { id: 1, title: 'Nạp mã nguồn', description: 'Khởi tạo phiên chấm & kiểm tra ngôn ngữ...' },
            { id: 2, title: 'Biên dịch chương trình', description: 'Đóng gói mã nguồn & phân tích cú pháp...' },
            { id: 3, title: 'Thực thi bộ kiểm thử', description: 'Chạy mã nguồn qua các testcase cách ly...' },
            { id: 4, title: 'Tổng hợp báo cáo', description: 'Đang tính toán điểm số & hoàn tất...' },
          ]}
        />

        {singleProblemGradingResult && (
          <div className="fixed inset-0 bg-stone-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 md:p-6 animate-fadeIn">
            <div className="bg-white border border-stone-200 rounded-3xl p-7 max-w-3xl md:max-w-4xl w-full shadow-2xl relative space-y-6 text-left max-h-[92vh] flex flex-col overflow-hidden">
              <div className={`p-4 rounded-2xl border flex items-start gap-3.5 ${
                singleProblemGradingResult.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-950'
              }`}>
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md ${
                  singleProblemGradingResult.success
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white'
                }`}>
                  {singleProblemGradingResult.success ? (
                    <CheckCircle2 className="w-7 h-7" />
                  ) : (
                    <AlertCircle className="w-7 h-7" />
                  )}
                </div>

                <div className="space-y-1 flex-1">
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-block ${
                    singleProblemGradingResult.success
                      ? 'bg-emerald-200/80 text-emerald-900'
                      : 'bg-rose-200/80 text-rose-900'
                  }`}>
                    {singleProblemGradingResult.verdictText}
                  </span>
                  <h3 className="text-base font-black leading-tight">
                    {singleProblemGradingResult.success
                      ? 'Chúc mừng! Mã nguồn vượt qua bài kiểm tra'
                      : 'Rất tiếc! Mã nguồn chưa vượt qua bộ kiểm thử'}
                  </h3>
                </div>
              </div>

              {(() => {
                const tcList = singleProblemGradingResult.testCaseResults || [];
                const maxRunMs = singleProblemGradingResult.maxRuntimeMs !== undefined
                  ? singleProblemGradingResult.maxRuntimeMs
                  : (tcList.length > 0 ? Math.max(...tcList.map((t: any) => t.runtimeMs || 0)) : 0);
                const totalRunMs = singleProblemGradingResult.totalRuntimeMs !== undefined
                  ? singleProblemGradingResult.totalRuntimeMs
                  : tcList.reduce((acc: number, t: any) => acc + (t.runtimeMs || 0), 0);
                const maxMemMb = singleProblemGradingResult.maxMemoryMb !== undefined
                  ? singleProblemGradingResult.maxMemoryMb
                  : (tcList.length > 0 ? Math.max(...tcList.map((t: any) => t.memoryMb || 1.85)) : 1.85);

                return (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-left">
                    <div className="p-3 bg-stone-50 border border-stone-200/90 rounded-2xl space-y-0.5 shadow-2xs">
                      <span className="text-[9px] font-extrabold uppercase text-stone-500 block tracking-wider">
                        BỘ KIỂM THỬ ĐẠT
                      </span>
                      <div className="flex items-baseline gap-1">
                        <span className="text-lg font-black text-stone-900 font-mono">
                          {singleProblemGradingResult.passedCases}
                        </span>
                        <span className="text-xs font-bold text-stone-500 font-mono">
                          / {singleProblemGradingResult.totalCases}
                        </span>
                      </div>
                    </div>

                    <div className="p-3 bg-stone-50 border border-stone-200/90 rounded-2xl space-y-0.5 shadow-2xs">
                      <span className="text-[9px] font-extrabold uppercase text-stone-500 block tracking-wider">
                        ĐIỂM CHẤM THỰC TẾ
                      </span>
                      <span className={`text-lg font-black font-mono block ${
                        singleProblemGradingResult.success ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                        {singleProblemGradingResult.score}%
                      </span>
                    </div>

                    <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-2xl space-y-0.5 shadow-2xs">
                      <span className="text-[9px] font-extrabold uppercase text-amber-800 block tracking-wider flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>TEST LÂU NHẤT</span>
                      </span>
                      <span className="text-lg font-black text-amber-700 font-mono block">
                        {(maxRunMs / 1000).toFixed(3)}s
                      </span>
                    </div>

                    <div className="p-3 bg-indigo-50/70 border border-indigo-200/80 rounded-2xl space-y-0.5 shadow-2xs">
                      <span className="text-[9px] font-extrabold uppercase text-indigo-800 block tracking-wider flex items-center gap-1">
                        <Cpu className="w-3 h-3 text-indigo-600" />
                        <span>TỔNG TÀI NGUYÊN</span>
                      </span>
                      <span className="text-[11px] font-black text-indigo-900 font-mono block pt-0.5 leading-tight">
                        {(totalRunMs / 1000).toFixed(3)}s • {maxMemMb.toFixed(2)} MB
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="flex-1 min-h-0 space-y-2 flex flex-col overflow-hidden">
                <span className="text-[11px] font-extrabold uppercase text-stone-700 block tracking-wide shrink-0">
                  CHI TIẾT CHẤM BỘ KIỂM THỬ:
                </span>

                <div className="flex-1 min-h-0 space-y-2.5 overflow-y-auto pr-1.5 max-h-[380px]">
                  {singleProblemGradingResult.testCaseResults && singleProblemGradingResult.testCaseResults.length > 0 ? (
                    singleProblemGradingResult.testCaseResults.map((tc: any, index: number) => (
                      <div
                        key={tc.testCaseId || index}
                        className={`p-3.5 rounded-2xl border transition-all space-y-2 text-left ${
                          tc.success
                            ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950 shadow-2xs'
                            : 'bg-rose-50/80 border-rose-200 text-rose-950 shadow-2xs'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`w-6 h-6 rounded-lg text-xs font-mono font-black flex items-center justify-center ${
                              tc.success ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                            }`}>
                              #{index + 1}
                            </span>
                            <span className="font-extrabold text-stone-900">Bộ kiểm thử #{index + 1}:</span>
                            <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-black ${
                              tc.success ? 'bg-emerald-200/90 text-emerald-900' : 'bg-rose-200/90 text-rose-900'
                            }`}>
                              {tc.verdictText || (tc.success ? 'Kết quả đúng (AC)' : 'Kết quả chưa đúng (WA)')}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 font-mono text-[11px]">
                            <span className="text-stone-500 font-medium">
                              ⏱️ {tc.runtimeMs ? (tc.runtimeMs / 1000).toFixed(3) : '0.000'}s • 💾 {tc.memoryMb || '1.85'} MB
                            </span>
                            <span className={`font-black ${tc.success ? 'text-emerald-700' : 'text-rose-700'}`}>
                              {tc.success ? '1/1' : '0/1'}
                            </span>
                          </div>
                        </div>

                        {!tc.success && (tc.input || tc.expectedOutput || tc.actualOutput) && (
                          <div className="pt-2.5 border-t border-rose-200/80 grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-[11px]">
                            {tc.input && (
                              <div className="bg-white/90 p-2.5 rounded-xl border border-rose-200/90 shadow-2xs">
                                <span className="font-sans font-extrabold text-[10px] text-stone-500 uppercase block mb-1">Dữ liệu đầu vào:</span>
                                <pre className="whitespace-pre-wrap font-bold text-stone-800 font-mono text-[11px]">{tc.input}</pre>
                              </div>
                            )}
                            {tc.actualOutput !== undefined && (
                              <div className="bg-white/90 p-2.5 rounded-xl border border-rose-200/90 shadow-2xs">
                                <span className="font-sans font-extrabold text-[10px] text-rose-600 uppercase block mb-1">Thực tế xuất ra:</span>
                                <pre className="whitespace-pre-wrap font-bold text-rose-800 font-mono text-[11px]">{tc.actualOutput || '(Không có xuất dữ liệu)'}</pre>
                              </div>
                            )}
                            {tc.expectedOutput && (
                              <div className="bg-white/90 p-2.5 rounded-xl border border-rose-200/90 shadow-2xs">
                                <span className="font-sans font-extrabold text-[10px] text-emerald-700 uppercase block mb-1">Kỳ vọng kết quả:</span>
                                <pre className="whitespace-pre-wrap font-bold text-emerald-800 font-mono text-[11px]">{tc.expectedOutput}</pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="bg-stone-50 border border-stone-200 p-4 rounded-2xl text-xs text-stone-800 space-y-1">
                      <p className="font-bold text-stone-900">Chi tiết thực thi bộ kiểm thử:</p>
                      <p className="text-stone-600 whitespace-pre-wrap font-mono text-[11px]">{singleProblemGradingResult.detailedLogs}</p>
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={() => setSingleProblemGradingResult(null)}
                className={`w-full py-3.5 font-extrabold text-xs rounded-2xl text-white shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95 ${
                  singleProblemGradingResult.success
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700'
                    : 'bg-stone-800 hover:bg-stone-900'
                }`}
              >
                <span>ĐÓNG & TIẾP TỤC LÀM BÀI</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
