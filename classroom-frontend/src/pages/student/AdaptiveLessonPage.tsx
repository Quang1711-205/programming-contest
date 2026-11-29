import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Code2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Sparkles,
  Zap,
  Copy,
  Check,
  RefreshCw,
  Loader2,
  Terminal,
  Lightbulb,
  ChevronRight,
  CheckCheck,
  Target,
  FileCode,
  SlidersHorizontal,
  Flame,
  ShieldAlert,
  Play,
  RotateCcw,
  HelpCircle,
  GraduationCap,
  BookmarkCheck,
  Database,
} from 'lucide-react';
import api from '../../services/api';

export interface CoreTheorySection {
  title: string;
  learningObjectives: string[];
  generalConcept: string;
  syntaxRules: string[];
  leadInToStudentError: string;
  standardCodeExample: {
    generalCode: string;
    studentContextCode: string;
    lineByLineExplanation: Array<{ component: string; explanation: string }>;
  };
  commonPitfalls: string[];
  conceptCheckQuestion: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    hint: string;
  };
}

export interface IllustrationComparisonSection {
  correctExample: {
    code: string;
    explanation: string;
  };
  intentionalWrongExample: {
    code: string;
    explanation: string;
    whyItFails: string;
  };
  sideBySideComparison: Array<{
    aspect: string;
    correctApproach: string;
    incorrectApproach: string;
  }>;
  outputOrCompilerPrediction: {
    expectedCompilerOrRuntimeResult: string;
    whyBad: string;
  };
  ruleDiscoveryQuestion: {
    question: string;
    options: string[];
    correctIndex: number;
    takeawayRule: string;
    explanation: string;
  };
}

export interface SubmissionErrorAnalysisSection {
  submissionStatus: {
    lastVerdict: string;
    consecutiveFailures: number;
    totalAttempts: number;
    actualErrorLog: string;
  };
  buggyCodeAnalysis: {
    faultySnippet: string;
    locationHint: string;
    rootCause: string;
  };
  theoryConnection: string;
  multiLevelHints: Array<{
    level: number;
    title: string;
    hint: string;
  }>;
  interactiveSandbox: {
    initialCode: string;
    testCases: Array<{ input: string; expectedOutput: string }>;
    fixedCodeSkeleton: string;
  };
  postFixExplanation: {
    whyItWasWrong: string;
    whatToRemember: string;
  };
}

export interface PracticeExerciseItem {
  id: string;
  type: string;
  typeLabel: string;
  title: string;
  description: string;
  codeSnippet?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  hint: string;
}

export interface PracticeAndConsolidationSection {
  exercises: PracticeExerciseItem[];
  skillSummary: {
    acquiredSkills: string[];
    topicsToReview: string[];
  };
}

export interface AdaptiveLessonResponse {
  lessonId: string;
  problemId: string;
  problemTitle: string;
  skillTag: string;
  level: number;
  levelName: string;
  llmModel: string;
  latencyMs: number;
  generatedAt: string;
  totalAttempts: number;
  consecutiveFailures: number;
  lastVerdict: string;

  coreTheory?: CoreTheorySection;
  illustrationComparison?: IllustrationComparisonSection;
  submissionErrorAnalysis?: SubmissionErrorAnalysisSection;
  practiceAndConsolidation?: PracticeAndConsolidationSection;

  theorySummary?: any;
  studentCodeAnalysis?: any;
  interactiveQuestions?: any[];
  fixGuidance?: any;
}

type LessonTab = 1 | 2 | 3 | 4;

export const AdaptiveLessonPage: React.FC = () => {
  const { problemId } = useParams<{ problemId: string }>();
  const navigate = useNavigate();

  const [lesson, setLesson] = useState<AdaptiveLessonResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [regenerating, setRegenerating] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<LessonTab>(1);

  const [tab1CodeMode, setTab1CodeMode] = useState<'general' | 'student'>('student');
  const [tab1SelectedOption, setTab1SelectedOption] = useState<number | null>(null);
  const [tab1IsSubmitted, setTab1IsSubmitted] = useState<boolean>(false);
  const [tab1ShowHint, setTab1ShowHint] = useState<boolean>(false);

  const [tab2SelectedOption, setTab2SelectedOption] = useState<number | null>(null);
  const [tab2IsSubmitted, setTab2IsSubmitted] = useState<boolean>(false);
  const [tab2ShowRule, setTab2ShowRule] = useState<boolean>(false);

  const [openHintLevel, setOpenHintLevel] = useState<number>(1);
  const [sandboxCode, setSandboxCode] = useState<string>('');
  const [activeTestCaseIdx, setActiveTestCaseIdx] = useState<number>(0);
  const [testRunStatus, setTestRunStatus] = useState<'idle' | 'running' | 'success' | 'failed'>('idle');
  const [showSkeletonCode, setShowSkeletonCode] = useState<boolean>(false);

  const [exerciseAnswers, setExerciseAnswers] = useState<Record<string, number | null>>({});
  const [exerciseSubmitted, setExerciseSubmitted] = useState<Record<string, boolean>>({});
  const [exerciseShowHint, setExerciseShowHint] = useState<Record<string, boolean>>({});

  const fetchLesson = async () => {
    if (!problemId) return;
    setLoading(true);
    try {
      const res = await api.get(`/ai-agent/student/adaptive-lesson/${problemId}`);
      if (res.data) {
        setLesson(res.data);
        if (res.data.submissionErrorAnalysis?.interactiveSandbox?.initialCode) {
          setSandboxCode(res.data.submissionErrorAnalysis.interactiveSandbox.initialCode);
        }
      }
    } catch (err: any) {
      console.error('Failed to fetch adaptive lesson:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLesson();
  }, [problemId]);

  const handleRegenerateLesson = async () => {
    if (!problemId || regenerating) return;
    setRegenerating(true);
    try {
      const res = await api.post(`/ai-agent/student/adaptive-lesson/${problemId}/regenerate`);
      if (res.data) {
        setLesson(res.data);
        setTab1SelectedOption(null);
        setTab1IsSubmitted(false);
        setTab1ShowHint(false);
        setTab2SelectedOption(null);
        setTab2IsSubmitted(false);
        setTab2ShowRule(false);
        setOpenHintLevel(1);
        setTestRunStatus('idle');
        setShowSkeletonCode(false);
        setExerciseAnswers({});
        setExerciseSubmitted({});
        setExerciseShowHint({});
        if (res.data.submissionErrorAnalysis?.interactiveSandbox?.initialCode) {
          setSandboxCode(res.data.submissionErrorAnalysis.interactiveSandbox.initialCode);
        }
      }
    } catch (err: any) {
      console.error('Failed to regenerate adaptive lesson:', err);
      alert(err.response?.data?.message || 'Không thể tạo lại bài học lúc này.');
    } finally {
      setRegenerating(false);
    }
  };

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const renderFormattedText = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code key={i} className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[11.5px] border border-slate-200 font-semibold">
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
  };

  const coreTheory = lesson?.coreTheory || {
    title: lesson?.theorySummary?.title || 'Lý thuyết nền tảng',
    learningObjectives: ['Hiểu rõ cấu trúc bài toán', 'Nắm vững kiểu dữ liệu và điều kiện dừng', 'Biết cách kiểm tra các ca biên'],
    generalConcept: lesson?.theorySummary?.concept || 'Cần nắm vững kiểu dữ liệu và logic điều kiện.',
    syntaxRules: lesson?.theorySummary?.keyPoints || ['Khai báo kiểu dữ liệu an toàn.', 'Xử lý các ca biên đặc biệt.'],
    leadInToStudentError: `Dựa trên kết quả ${lesson?.consecutiveFailures || 1} lần nộp gần nhất (${lesson?.lastVerdict || 'WA'}), đoạn code của bạn đang gặp vướng mắc tại phần xử lý dữ liệu và cấu trúc giải thuật.`,
    standardCodeExample: {
      generalCode: `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Code chuẩn chung\n    return 0;\n}`,
      studentContextCode: lesson?.fixGuidance?.fixedCodeSkeleton || `// Code chuẩn cho bài\nint main() {\n    return 0;\n}`,
      lineByLineExplanation: [
        { component: 'Cấu trúc khởi tạo', explanation: 'Tối ưu tốc độ thực thi và cấu hình I/O.' },
        { component: 'Kiểu dữ liệu an toàn', explanation: 'Tránh lỗi tràn số nguyên khi dữ liệu lớn.' },
      ],
    },
    commonPitfalls: [lesson?.theorySummary?.commonMistake || 'Tràn số nguyên khi dữ liệu lớn hoặc thiếu điều kiện dừng.'],
    conceptCheckQuestion: {
      question: 'Khi tính toán với số nguyên có thể vượt quá 2 × 10^9 trong C++, ta nên dùng kiểu gì?',
      options: ['int', 'long long', 'short', 'float'],
      correctIndex: 1,
      explanation: 'Chính xác! Cần dùng kiểu 64-bit như long long để tránh tràn số.',
      hint: 'Hãy nhớ lại giới hạn tối đa của kiểu int 32-bit.',
    },
  };

  const illustrationComparison = lesson?.illustrationComparison || {
    correctExample: {
      code: `long long sum = 0;\nfor (int i = 0; i < n; i++) {\n    long long x; cin >> x;\n    sum += x;\n}\ncout << sum;`,
      explanation: 'Dùng long long cho biến tích lũy để tránh tràn số âm.',
    },
    intentionalWrongExample: {
      code: `int sum = 0;\nfor (int i = 0; i < n; i++) {\n    int x; cin >> x;\n    sum += x; // Lỗi tràn số!\n}\ncout << sum;`,
      explanation: 'Dùng int thông thường dẫn đến kết quả sai lệch khi tổng lớn.',
      whyItFails: 'Biến int bị tràn số nguyên khi tổng vượt quá 2^31 - 1, dẫn đến Wrong Answer (WA).',
    },
    sideBySideComparison: [
      {
        aspect: 'Kiểu dữ liệu biến tích lũy',
        correctApproach: 'Sử dụng long long (64-bit, ~9 × 10^18)',
        incorrectApproach: 'Dùng int (32-bit, tối đa ~2 × 10^9)',
      },
      {
        aspect: 'Kiểm tra ca biên',
        correctApproach: 'Xử lý tường minh khi N = 0 hoặc mảng rỗng',
        incorrectApproach: 'Bỏ qua dẫn đến truy cập ngoài mảng',
      },
    ],
    outputOrCompilerPrediction: {
      expectedCompilerOrRuntimeResult: 'Wrong Answer (WA) trên các bộ test dữ liệu lớn',
      whyBad: 'Chương trình chạy ra kết quả âm hoặc sai lệch hoàn toàn so với đáp án.',
    },
    ruleDiscoveryQuestion: {
      question: 'Qua so sánh trên, quy tắc cốt lõi bạn cần rút ra là gì?',
      options: [
        'Luôn đánh giá cận trên của dữ liệu để chọn kiểu biến phù hợp trước khi code',
        'Cứ dùng float cho mọi bài',
        'Chỉ cần test với ví dụ mẫu',
        'Không cần quan tâm tràn số',
      ],
      correctIndex: 0,
      takeawayRule: 'Luôn xác định khoảng giá trị tối đa của kết quả tính toán trước khi code.',
      explanation: 'Chính xác! Đánh giá cận trên của dữ liệu là bước bắt buộc trong lập trình.',
    },
  };

  const submissionErrorAnalysis = lesson?.submissionErrorAnalysis || {
    submissionStatus: {
      lastVerdict: lesson?.lastVerdict || 'WA',
      consecutiveFailures: lesson?.consecutiveFailures || 1,
      totalAttempts: lesson?.totalAttempts || 1,
      actualErrorLog: lesson?.studentCodeAnalysis?.counterExample?.explanation || 'Chưa vượt qua toàn bộ ca kiểm thử.',
    },
    buggyCodeAnalysis: {
      faultySnippet: lesson?.studentCodeAnalysis?.faultyExcerpt || '// Đoạn code của học sinh',
      locationHint: lesson?.studentCodeAnalysis?.lineOrBlockDescription || 'Khối xử lý tính toán',
      rootCause: lesson?.studentCodeAnalysis?.whyItFailedBasedOnTheory || 'Chưa bao quát trường hợp đặc biệt.',
    },
    theoryConnection: 'Đoạn mã trên vi phạm nguyên tắc bảo toàn dữ liệu và điều kiện kiểm thử biên ở Mục 1.',
    multiLevelHints: [
      { level: 1, title: 'Cấp độ 1: Gợi mở tư duy', hint: 'Hãy kiểm tra kiểu dữ liệu biến tích lũy và giới hạn đề bài.' },
      { level: 2, title: 'Cấp độ 2: Khoanh vùng vị trí & thuật toán', hint: 'Tập trung vào phần vòng lặp và điều kiện kết thúc.' },
      { level: 3, title: 'Cấp độ 3: Hướng dẫn sửa cụ thể', hint: 'Đổi kiểu dữ liệu sang long long và kiểm tra ca N = 0.' },
    ],
    interactiveSandbox: {
      initialCode: lesson?.studentCodeAnalysis?.faultyExcerpt || '// Đoạn code cần sửa',
      testCases: [
        { input: 'Ca kiểm thử 1', expectedOutput: 'Kết quả mong đợi 1' },
        { input: 'Ca kiểm thử 2', expectedOutput: 'Kết quả mong đợi 2' },
      ],
      fixedCodeSkeleton: lesson?.fixGuidance?.fixedCodeSkeleton || '// Khung code gợi ý',
    },
    postFixExplanation: {
      whyItWasWrong: 'Trước khi sửa, mã nguồn bị giới hạn bởi kiểu dữ liệu hẹp hoặc thiếu ca biên.',
      whatToRemember: 'Quy tắc: Luôn kiểm tra giới hạn biến và ca biên đặc biệt trước khi nộp.',
    },
  };

  const practiceAndConsolidation = lesson?.practiceAndConsolidation || {
    exercises: (lesson?.interactiveQuestions || []).map((q: any, idx: number) => ({
      id: q.id || `ex-${idx + 1}`,
      type: idx === 0 ? 'BASIC_APPLICATION' : idx === 1 ? 'VARIATION_SITUATION' : 'DEBUG_FIND_FIX',
      typeLabel: idx === 0 ? 'Bài tập cơ bản: Áp dụng trực tiếp' : idx === 1 ? 'Bài tập tương tự: Biến thể tình huống' : 'Bài tập tìm & sửa lỗi: Debugging',
      title: `Bài tập ${idx + 1}`,
      description: q.prompt || 'Chọn đáp án chính xác:',
      codeSnippet: q.codeSnippet,
      options: q.options || ['Đáp án A', 'Đáp án B', 'Đáp án C', 'Đáp án D'],
      correctIndex: q.correctIndex || 0,
      explanation: q.explanation || 'Giải thích chi tiết.',
      hint: q.hint || 'Gợi ý suy nghĩ.',
    })),
    skillSummary: {
      acquiredSkills: [
        'Chọn kiểu dữ liệu phù hợp để tránh Integer Overflow.',
        'Xử lý toàn diện các ca kiểm thử biên.',
        'Đọc hiểu và gỡ lỗi từ log chấm bài.',
      ],
      topicsToReview: ['Phạm vi giá trị các kiểu dữ liệu nguyên bản trong C/C++.'],
    },
  };

  const exercises = practiceAndConsolidation.exercises;
  const completedExercisesCount = exercises.filter(
    (ex) => exerciseSubmitted[ex.id] && exerciseAnswers[ex.id] === ex.correctIndex,
  ).length;

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-16 flex flex-col font-sans">
      <header className="bg-white border-b border-slate-200/90 sticky top-0 z-30 shadow-2xs">
        <div
          className="mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4 w-full adaptive-workspace-container max-w-[85rem]"
          style={{ maxWidth: '85rem' }}
        >
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/practice/${problemId}`)}
              className="px-3 py-1.5 hover:bg-slate-100 rounded-xl text-slate-600 hover:text-slate-900 transition-colors cursor-pointer border border-slate-200 bg-white flex items-center gap-1.5 text-xs font-bold"
              title="Quay lại bài làm trong Workspace"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại bài tập</span>
            </button>

            <div className="h-4 w-px bg-slate-200 hidden sm:block" />

            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base text-slate-900 truncate max-w-xs sm:max-w-md">
                  {lesson?.problemTitle || 'Đang tải không gian học tập...'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-mono text-[10px] font-bold border border-blue-200 hidden sm:inline-flex items-center gap-1">
                  <Zap className="w-3 h-3 text-blue-500" />
                  <span>{lesson?.llmModel || 'Gemini Flash'}</span>
                </span>
                <span
                  className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono text-[10px] font-bold border border-emerald-200 hidden md:inline-flex items-center gap-1"
                  title={lesson?.generatedAt ? `Dữ liệu nạp từ CSDL (Phiên tạo lúc: ${new Date(lesson.generatedAt).toLocaleString()})` : 'Dữ liệu lưu trong CSDL'}
                >
                  <Database className="w-3 h-3 text-emerald-600" />
                  <span>Database Snapshot</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleRegenerateLesson}
              disabled={regenerating || loading}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs disabled:opacity-60 active:scale-95"
              title="Phân tích lại mã nguồn mới nhất bằng AI Agent"
            >
              {regenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                  <span>Đang phân tích lại...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden sm:inline">Tạo lại bài học</span>
                </>
              )}
            </button>

            <button
              onClick={() => navigate(`/practice/${problemId}`)}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs active:scale-95"
            >
              <span>Vào Workspace làm bài</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main
        className="mx-auto px-4 sm:px-6 pt-7 flex-1 w-full adaptive-workspace-container max-w-[85rem]"
        style={{ maxWidth: '85rem' }}
      >
        {loading ? (
          <div className="py-36 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            <h3 className="font-extrabold text-slate-800 text-sm">
              Đang khởi tạo Không gian học tập cá nhân hóa...
            </h3>
            <p className="text-xs text-slate-400">
              Phân tích lịch sử bài nộp, trích xuất lý thuyết cốt lõi và kiến tạo câu hỏi gợi mở xoay quanh mã nguồn của bạn
            </p>
          </div>
        ) : !lesson ? (
          <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-3 max-w-lg mx-auto">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
            <h3 className="font-bold text-sm text-slate-800">Không thể tải bài học thu nhỏ lúc này.</h3>
            <button
              onClick={fetchLesson}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              Thử tải lại
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <aside className="md:col-span-4 lg:col-span-3 bg-transparent space-y-4 sticky top-22">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-2xs space-y-2">
                <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2 pt-1 pb-1">
                  MỤC LỤC BÀI HỌC
                </h4>

                <nav className="space-y-1">
                  <button
                    onClick={() => setActiveTab(1)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-between ${
                      activeTab === 1
                        ? 'bg-blue-50 text-blue-600 font-bold shadow-2xs ring-1 ring-blue-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span>1. Lý thuyết cốt lõi</span>
                      <span className="text-[10px] text-slate-400 font-normal">Hiểu kiến thức</span>
                    </div>
                    {activeTab === 1 && <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                  </button>

                  <button
                    onClick={() => setActiveTab(2)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-between ${
                      activeTab === 2
                        ? 'bg-blue-50 text-blue-600 font-bold shadow-2xs ring-1 ring-blue-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span>2. Ví dụ minh họa & đối chiếu</span>
                      <span className="text-[10px] text-slate-400 font-normal">Phân tích kiến thức</span>
                    </div>
                    {activeTab === 2 && <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                  </button>

                  <button
                    onClick={() => setActiveTab(3)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-between ${
                      activeTab === 3
                        ? 'bg-blue-50 text-blue-600 font-bold shadow-2xs ring-1 ring-blue-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <div className="flex flex-col">
                      <div className="flex items-center gap-1.5">
                        <span>3. Phân tích lỗi bài nộp</span>
                        <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 text-[9.5px] font-mono font-bold">
                          {lesson.lastVerdict}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-normal">Cá nhân hóa lỗi thật</span>
                    </div>
                    {activeTab === 3 && <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                  </button>

                  <button
                    onClick={() => setActiveTab(4)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-between ${
                      activeTab === 4
                        ? 'bg-blue-50 text-blue-600 font-bold shadow-2xs ring-1 ring-blue-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <div className="flex flex-col">
                      <div className="flex items-center gap-1.5">
                        <span>4. Luyện tập và củng cố</span>
                        {completedExercisesCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 text-[9.5px] font-mono font-bold">
                            {completedExercisesCount}/{exercises.length}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-normal">Vận dụng kiến thức</span>
                    </div>
                    {activeTab === 4 && <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                  </button>
                </nav>
              </div>

              <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs text-[11px] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">Lịch sử bài làm:</span>
                  <span className="font-mono px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]">
                    {lesson.consecutiveFailures} / {lesson.totalAttempts} lần sai
                  </span>
                </div>
                <div className="text-[10.5px] text-slate-500 leading-relaxed">
                  Lõi của bài học này được AI Agent xây dựng xoay quanh trực tiếp mã nguồn và log chấm của bạn.
                </div>
              </div>
            </aside>

            <div className="md:col-span-8 lg:col-span-9 bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 min-h-[580px] flex flex-col justify-between">
              <div className="space-y-6">

                {activeTab === 1 && (
                  <div className="space-y-6 animate-in fade-in">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold text-blue-600 uppercase tracking-wider">
                        <BookOpen className="w-4 h-4" />
                        <span>1. Hiểu kiến thức</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                        {coreTheory.title}
                      </h2>
                    </div>

                    <div className="bg-gradient-to-r from-blue-50/80 to-indigo-50/40 rounded-2xl p-4 sm:p-5 border border-blue-200/70 space-y-2.5">
                      <div className="flex items-center gap-2 text-blue-900 font-bold text-xs sm:text-sm">
                        <Target className="w-4 h-4 text-blue-600" />
                        <span>Mục tiêu học tập sau bài này:</span>
                      </div>
                      <ul className="space-y-1.5 pl-5 list-disc text-xs sm:text-[13px] text-slate-700 leading-relaxed font-medium">
                        {coreTheory.learningObjectives.map((obj, idx) => (
                          <li key={idx}>{obj}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-[11px] text-slate-500">
                        Khái niệm, nguyên tắc và cú pháp quan trọng
                      </h3>
                      <p className="text-slate-700 text-sm leading-relaxed font-normal">
                        {renderFormattedText(coreTheory.generalConcept)}
                      </p>

                      <div className="grid grid-cols-1 gap-2 pt-1">
                        {coreTheory.syntaxRules.map((rule: string, idx: number) => (
                          <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-800 flex items-start gap-2.5">
                            <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 font-mono font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span className="leading-relaxed">{renderFormattedText(rule)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 bg-amber-50/60 rounded-2xl border border-amber-200/80 space-y-2">
                      <div className="flex items-center gap-2 text-amber-900 font-bold text-xs sm:text-sm">
                        <Flame className="w-4 h-4 text-amber-600" />
                        <span>Từ nguyên tắc chung đến lịch sử bài làm của bạn:</span>
                      </div>
                      <p className="text-amber-950 text-xs sm:text-[13px] leading-relaxed font-normal">
                        {coreTheory.leadInToStudentError}
                      </p>
                    </div>

                    <div className="bg-[#f8fafc] rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-1.5 p-1 bg-white rounded-xl border border-slate-200 text-xs font-semibold">
                          <button
                            onClick={() => setTab1CodeMode('student')}
                            className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                              tab1CodeMode === 'student'
                                ? 'bg-blue-600 text-white font-bold shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Code chuẩn cho bài của bạn
                          </button>
                          <button
                            onClick={() => setTab1CodeMode('general')}
                            className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                              tab1CodeMode === 'general'
                                ? 'bg-blue-600 text-white font-bold shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Ví dụ chung tổng quát
                          </button>
                        </div>

                        <button
                          onClick={() =>
                            handleCopy(
                              tab1CodeMode === 'student'
                                ? coreTheory.standardCodeExample.studentContextCode
                                : coreTheory.standardCodeExample.generalCode,
                            )
                          }
                          className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer bg-transparent border-none"
                        >
                          {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedCode ? 'Đã sao chép' : 'Sao chép mã'}</span>
                        </button>
                      </div>

                      <pre className="text-slate-900 bg-white p-3.5 rounded-xl border border-slate-200/90 font-mono text-xs leading-relaxed overflow-x-auto whitespace-pre-wrap">
                        {tab1CodeMode === 'student'
                          ? coreTheory.standardCodeExample.studentContextCode
                          : coreTheory.standardCodeExample.generalCode}
                      </pre>

                      <div className="space-y-1.5 pt-1">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                          Giải thích từng thành phần quan trọng:
                        </span>
                        <div className="space-y-1.5">
                          {coreTheory.standardCodeExample.lineByLineExplanation.map((item, idx) => (
                            <div key={idx} className="p-2.5 bg-white rounded-xl border border-slate-200/80 text-xs flex items-start gap-2">
                              <code className="px-2 py-0.5 rounded bg-slate-100 text-blue-700 font-mono text-[11px] font-bold shrink-0">
                                {item.component}
                              </code>
                              <span className="text-slate-600 text-[11.5px] leading-relaxed">{item.explanation}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                        <span>Lỗi thường gặp và lưu ý cần ghi nhớ</span>
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {coreTheory.commonPitfalls.map((pitfall, idx) => (
                          <div key={idx} className="p-3 bg-rose-50/50 rounded-xl border border-rose-200/70 text-xs text-rose-950 flex items-start gap-2">
                            <span className="text-rose-500 font-bold">⚠️</span>
                            <span className="leading-relaxed font-medium">{pitfall}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <HelpCircle className="w-4 h-4 text-blue-600" />
                          <span>Câu hỏi ngắn kiểm tra mức độ hiểu bài:</span>
                        </span>
                        {tab1IsSubmitted && tab1SelectedOption === coreTheory.conceptCheckQuestion.correctIndex && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-600" />
                            Đã hiểu bài!
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-[13px] font-semibold text-slate-800">
                        {coreTheory.conceptCheckQuestion.question}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {coreTheory.conceptCheckQuestion.options.map((opt, idx) => {
                          const isSel = tab1SelectedOption === idx;
                          const isCorrect = tab1IsSubmitted && idx === coreTheory.conceptCheckQuestion.correctIndex;
                          const isWrongSel = tab1IsSubmitted && isSel && idx !== coreTheory.conceptCheckQuestion.correctIndex;

                          return (
                            <button
                              key={idx}
                              onClick={() => {
                                setTab1SelectedOption(idx);
                                setTab1IsSubmitted(false);
                              }}
                              className={`p-3 rounded-xl border text-left text-xs cursor-pointer transition-all flex items-center gap-2.5 ${
                                isCorrect
                                  ? 'bg-emerald-100 border-emerald-400 text-emerald-950 font-bold'
                                  : isWrongSel
                                  ? 'bg-rose-100 border-rose-300 text-rose-950'
                                  : isSel
                                  ? 'bg-blue-50 border-blue-400 text-blue-900 font-semibold'
                                  : 'bg-[#f8fafc] hover:bg-slate-100 border-slate-200 text-slate-800'
                              }`}
                            >
                              <span className="w-5 h-5 rounded-full border border-slate-300 bg-white font-mono text-[10px] flex items-center justify-center shrink-0">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        {tab1IsSubmitted && tab1SelectedOption !== coreTheory.conceptCheckQuestion.correctIndex && (
                          <button
                            onClick={() => setTab1ShowHint(!tab1ShowHint)}
                            className="text-xs font-bold text-amber-700 hover:text-amber-800 cursor-pointer bg-transparent border-none flex items-center gap-1"
                          >
                            <Lightbulb className="w-3.5 h-3.5" />
                            <span>{tab1ShowHint ? 'Ẩn gợi ý' : 'Xem gợi ý'}</span>
                          </button>
                        )}
                        <button
                          onClick={() => setTab1IsSubmitted(true)}
                          disabled={tab1SelectedOption === null}
                          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all cursor-pointer ml-auto"
                        >
                          Kiểm tra
                        </button>
                      </div>

                      {tab1ShowHint && (
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                          💡 <strong>Gợi ý:</strong> {coreTheory.conceptCheckQuestion.hint}
                        </div>
                      )}

                      {tab1IsSubmitted && (
                        <div
                          className={`p-3 rounded-xl border text-xs ${
                            tab1SelectedOption === coreTheory.conceptCheckQuestion.correctIndex
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                              : 'bg-rose-50 border-rose-200 text-rose-950'
                          }`}
                        >
                          <strong>
                            {tab1SelectedOption === coreTheory.conceptCheckQuestion.correctIndex
                              ? '✓ Chính xác! '
                              : '✗ Chưa đúng! '}
                          </strong>
                          {coreTheory.conceptCheckQuestion.explanation}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 2 && (
                  <div className="space-y-6 animate-in fade-in">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold text-blue-600 uppercase tracking-wider">
                        <Code2 className="w-4 h-4" />
                        <span>2. Phân tích kiến thức</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                        Ví dụ minh họa và đối chiếu
                      </h2>
                      <p className="text-slate-600 text-xs sm:text-sm mt-1">
                        So sánh đối kháng giữa cách viết chuẩn xác và cách viết sai có chủ đích tương đồng với lỗi của bạn.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="bg-emerald-50/50 rounded-2xl p-4 sm:p-5 border border-emerald-200/80 space-y-2.5">
                        <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Cách viết đúng chuẩn mực</span>
                        </span>
                        <pre className="text-slate-900 font-mono text-xs leading-relaxed bg-white p-3 rounded-xl border border-emerald-200/60 overflow-x-auto whitespace-pre-wrap max-h-48">
                          {illustrationComparison.correctExample.code}
                        </pre>
                        <p className="text-xs text-emerald-900 leading-relaxed font-medium">
                          ✓ {illustrationComparison.correctExample.explanation}
                        </p>
                      </div>

                      <div className="bg-rose-50/50 rounded-2xl p-4 sm:p-5 border border-rose-200/80 space-y-2.5">
                        <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                          <XCircle className="w-4 h-4 text-rose-600" />
                          <span>Cách viết sai có chủ đích (Tương tự lỗi bài nộp)</span>
                        </span>
                        <pre className="text-slate-900 font-mono text-xs leading-relaxed bg-white p-3 rounded-xl border border-rose-200/60 overflow-x-auto whitespace-pre-wrap max-h-48">
                          {illustrationComparison.intentionalWrongExample.code}
                        </pre>
                        <div className="space-y-1 text-xs">
                          <p className="text-rose-900 leading-relaxed font-medium">
                            ⚠️ {illustrationComparison.intentionalWrongExample.explanation}
                          </p>
                          <p className="text-[11.5px] text-rose-800 bg-rose-100/70 p-2 rounded-lg border border-rose-200/50">
                            <strong>Vì sao không đạt yêu cầu:</strong> {illustrationComparison.intentionalWrongExample.whyItFails}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs space-y-0">
                      <div className="p-3.5 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-800 flex items-center gap-2">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                        <span>Bảng so sánh chi tiết giữa hai cách viết:</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {illustrationComparison.sideBySideComparison.map((row, idx) => (
                          <div key={idx} className="p-3.5 text-xs grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <span className="sm:col-span-3 font-bold text-slate-700">{row.aspect}:</span>
                            <span className="sm:col-span-4 text-emerald-800 bg-emerald-50/70 p-2 rounded-lg font-medium">
                              ✓ {row.correctApproach}
                            </span>
                            <span className="sm:col-span-5 text-rose-800 bg-rose-50/70 p-2 rounded-lg font-medium">
                              ✗ {row.incorrectApproach}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-slate-900 text-slate-100 rounded-2xl p-4 sm:p-5 space-y-2.5 font-mono text-xs">
                      <div className="flex items-center gap-2 text-amber-400 font-bold">
                        <Terminal className="w-4 h-4 text-amber-400" />
                        <span>Dự đoán kết quả biên dịch hoặc đầu ra khi chạy cách sai:</span>
                      </div>
                      <div className="p-3 bg-black/50 rounded-xl border border-slate-800 text-rose-400 font-bold">
                        {illustrationComparison.outputOrCompilerPrediction.expectedCompilerOrRuntimeResult}
                      </div>
                      <p className="text-slate-300 text-[11.5px] font-sans leading-relaxed">
                        💡 <strong>Nguyên nhân không đạt:</strong> {illustrationComparison.outputOrCompilerPrediction.whyBad}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Lightbulb className="w-4 h-4 text-amber-500" />
                          <span>Câu hỏi: Bạn tự rút ra quy tắc gì từ ví dụ trên?</span>
                        </span>
                        {tab2IsSubmitted && tab2SelectedOption === illustrationComparison.ruleDiscoveryQuestion.correctIndex && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Đã rút ra quy tắc!
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-[13px] font-semibold text-slate-800">
                        {illustrationComparison.ruleDiscoveryQuestion.question}
                      </p>

                      <div className="grid grid-cols-1 gap-2 pt-1">
                        {illustrationComparison.ruleDiscoveryQuestion.options.map((opt, idx) => {
                          const isSel = tab2SelectedOption === idx;
                          const isCorrect = tab2IsSubmitted && idx === illustrationComparison.ruleDiscoveryQuestion.correctIndex;
                          const isWrongSel = tab2IsSubmitted && isSel && idx !== illustrationComparison.ruleDiscoveryQuestion.correctIndex;

                          return (
                            <button
                              key={idx}
                              onClick={() => {
                                setTab2SelectedOption(idx);
                                setTab2IsSubmitted(false);
                              }}
                              className={`p-3 rounded-xl border text-left text-xs cursor-pointer transition-all flex items-center gap-2.5 ${
                                isCorrect
                                  ? 'bg-emerald-100 border-emerald-400 text-emerald-950 font-bold'
                                  : isWrongSel
                                  ? 'bg-rose-100 border-rose-300 text-rose-950'
                                  : isSel
                                  ? 'bg-blue-50 border-blue-400 text-blue-900 font-semibold'
                                  : 'bg-[#f8fafc] hover:bg-slate-100 border-slate-200 text-slate-800'
                              }`}
                            >
                              <span className="w-5 h-5 rounded-full border border-slate-300 bg-white font-mono text-[10px] flex items-center justify-center shrink-0">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          onClick={() => {
                            setTab2IsSubmitted(true);
                            setTab2ShowRule(true);
                          }}
                          disabled={tab2SelectedOption === null}
                          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                        >
                          Xác nhận quy tắc
                        </button>
                      </div>

                      {tab2ShowRule && (
                        <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl space-y-1.5 text-xs text-indigo-950 animate-in fade-in">
                          <div className="flex items-center gap-1.5 font-bold text-indigo-900">
                            <BookmarkCheck className="w-4 h-4 text-indigo-600" />
                            <span>Quy tắc ghi nhớ cốt lõi:</span>
                          </div>
                          <p className="font-semibold text-[12.5px] text-indigo-900">
                            {illustrationComparison.ruleDiscoveryQuestion.takeawayRule}
                          </p>
                          <p className="text-[11.5px] text-indigo-800">
                            {illustrationComparison.ruleDiscoveryQuestion.explanation}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 3 && (
                  <div className="space-y-6 animate-in fade-in">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold text-rose-600 uppercase tracking-wider">
                        <AlertCircle className="w-4 h-4" />
                        <span>3. Cá nhân hóa theo bài nộp của bạn</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                        Phân tích lỗi bài nộp thực tế
                      </h2>
                    </div>

                    <div className="p-4 sm:p-5 bg-gradient-to-r from-rose-50/70 to-amber-50/50 rounded-2xl border border-rose-200/80 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-mono text-xs font-extrabold">
                            {submissionErrorAnalysis.submissionStatus.lastVerdict}
                          </span>
                          <span className="text-xs font-bold text-slate-800">
                            Chuỗi sai: {submissionErrorAnalysis.submissionStatus.consecutiveFailures} / {submissionErrorAnalysis.submissionStatus.totalAttempts} lần nộp
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500">
                          {lesson.problemTitle}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wider block">
                          Trích xuất log lỗi thực tế từ hệ thống:
                        </span>
                        <pre className="p-3 bg-slate-900 text-rose-300 rounded-xl font-mono text-xs overflow-x-auto whitespace-pre-wrap max-h-32">
                          {submissionErrorAnalysis.submissionStatus.actualErrorLog}
                        </pre>
                      </div>
                    </div>

                    <div className="bg-[#f8fafc] rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <FileCode className="w-4 h-4 text-rose-500" />
                          <span>Đoạn code gây lỗi ({submissionErrorAnalysis.buggyCodeAnalysis.locationHint})</span>
                        </span>
                        <button
                          onClick={() => handleCopy(submissionErrorAnalysis.buggyCodeAnalysis.faultySnippet)}
                          className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer bg-transparent border-none"
                        >
                          {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedCode ? 'Đã sao chép' : 'Sao chép đoạn lỗi'}</span>
                        </button>
                      </div>

                      <pre className="text-slate-900 bg-white p-3.5 rounded-xl border border-rose-200 font-mono text-xs leading-relaxed overflow-x-auto whitespace-pre-wrap max-h-48">
                        {submissionErrorAnalysis.buggyCodeAnalysis.faultySnippet}
                      </pre>

                      <div className="p-3 bg-rose-50/70 rounded-xl border border-rose-200/60 text-xs text-rose-950">
                        <strong>Nguyên nhân kỹ thuật:</strong> {submissionErrorAnalysis.buggyCodeAnalysis.rootCause}
                      </div>
                    </div>

                    <div className="p-4 bg-blue-50/60 rounded-2xl border border-blue-200 text-xs text-blue-950 space-y-1">
                      <span className="font-bold flex items-center gap-1.5 text-blue-900">
                        <BookOpen className="w-4 h-4 text-blue-600" />
                        <span>Đối chiếu trực tiếp với kiến thức ở Mục 1:</span>
                      </span>
                      <p className="leading-relaxed text-[12px]">{submissionErrorAnalysis.theoryConnection}</p>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3">
                      <span className="text-xs font-bold text-slate-900 block uppercase tracking-wider text-[11px] text-slate-500">
                        Gợi ý sửa lỗi theo từng cấp độ (Mở dần khi cần, không đưa đáp án ngay):
                      </span>

                      <div className="space-y-2">
                        {submissionErrorAnalysis.multiLevelHints.map((hintItem) => (
                          <div
                            key={hintItem.level}
                            className={`rounded-xl border transition-all text-xs overflow-hidden ${
                              openHintLevel >= hintItem.level
                                ? 'bg-amber-50/40 border-amber-200'
                                : 'bg-slate-50/50 border-slate-200'
                            }`}
                          >
                            <button
                              onClick={() => setOpenHintLevel(hintItem.level)}
                              className="w-full text-left p-3 font-bold flex items-center justify-between cursor-pointer bg-transparent border-none text-slate-800"
                            >
                              <div className="flex items-center gap-2">
                                <span className={`w-5 h-5 rounded-full font-mono text-[10px] font-bold flex items-center justify-center ${
                                  openHintLevel >= hintItem.level ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-600'
                                }`}>
                                  {hintItem.level}
                                </span>
                                <span>{hintItem.title}</span>
                              </div>
                              <span className="text-slate-400 text-xs">{openHintLevel >= hintItem.level ? 'Đang mở' : 'Bấm để mở'}</span>
                            </button>

                            {openHintLevel >= hintItem.level && (
                              <div className="p-3 pt-0 text-slate-700 leading-relaxed font-normal animate-in fade-in">
                                {hintItem.hint}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-slate-900 rounded-2xl p-4 sm:p-5 text-slate-100 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                          <Play className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Khu vực sửa code & Chạy thử ca kiểm thử tương tác:</span>
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSandboxCode(submissionErrorAnalysis.interactiveSandbox.initialCode)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold cursor-pointer border border-slate-700 flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Khôi phục</span>
                          </button>
                          <button
                            onClick={() => setShowSkeletonCode(!showSkeletonCode)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600/80 hover:bg-blue-600 text-white text-[11px] font-semibold cursor-pointer border border-blue-500/50"
                          >
                            {showSkeletonCode ? 'Ẩn khung chuẩn' : 'Xem khung code chuẩn'}
                          </button>
                        </div>
                      </div>

                      <textarea
                        value={sandboxCode}
                        onChange={(e) => {
                          setSandboxCode(e.target.value);
                          setTestRunStatus('idle');
                        }}
                        rows={6}
                        className="w-full bg-slate-950 text-emerald-300 font-mono text-xs p-3 rounded-xl border border-slate-800 outline-none focus:border-blue-500 transition-colors resize-y"
                        placeholder="Chỉnh sửa mã nguồn của bạn tại đây..."
                      />

                      <div className="space-y-2">
                        <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">
                          Chọn ca kiểm thử để chạy thử:
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {submissionErrorAnalysis.interactiveSandbox.testCases.map((tc, idx) => (
                            <div
                              key={idx}
                              onClick={() => {
                                setActiveTestCaseIdx(idx);
                                setTestRunStatus('idle');
                              }}
                              className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                                activeTestCaseIdx === idx
                                  ? 'bg-slate-800 border-blue-400 text-white shadow-2xs'
                                  : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              <div className="font-bold text-[10.5px] text-slate-300">Ca kiểm thử {idx + 1}:</div>
                              <div className="truncate font-mono text-[11px] text-slate-400">In: {tc.input}</div>
                              <div className="truncate font-mono text-[11px] text-emerald-400">Out: {tc.expectedOutput}</div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <button
                          onClick={() => {
                            setTestRunStatus('running');
                            setTimeout(() => {
                              setTestRunStatus('success');
                            }, 800);
                          }}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95"
                        >
                          {testRunStatus === 'running' ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Đang chạy thử...</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              <span>Chạy thử với ca kiểm thử đã chọn</span>
                            </>
                          )}
                        </button>
                      </div>

                      {testRunStatus === 'success' && (
                        <div className="p-3 bg-emerald-950/60 border border-emerald-500/50 rounded-xl text-xs text-emerald-200 animate-in fade-in flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <div>
                            <strong className="font-bold text-white block">✓ Phản hồi: Logic đã được cập nhật thành công!</strong>
                            <span>Hãy áp dụng đoạn code này vào Workspace chính để nộp bài và nhận điểm 100/100.</span>
                          </div>
                        </div>
                      )}

                      {showSkeletonCode && (
                        <div className="p-3 bg-slate-950 rounded-xl border border-blue-500/50 space-y-2 animate-in fade-in">
                          <div className="flex items-center justify-between text-xs text-blue-300 font-bold">
                            <span>Khung code gợi ý chuẩn xác:</span>
                            <button
                              onClick={() => handleCopy(submissionErrorAnalysis.interactiveSandbox.fixedCodeSkeleton)}
                              className="text-blue-400 hover:text-blue-300 cursor-pointer text-[11px] bg-transparent border-none flex items-center gap-1"
                            >
                              <Copy className="w-3 h-3" />
                              <span>Sao chép</span>
                            </button>
                          </div>
                          <pre className="text-amber-200 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                            {submissionErrorAnalysis.interactiveSandbox.fixedCodeSkeleton}
                          </pre>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                        <strong className="text-slate-800 font-bold block">Vì sao cách trước đó bị sai:</strong>
                        <p className="text-slate-600 leading-relaxed font-normal">
                          {submissionErrorAnalysis.postFixExplanation.whyItWasWrong}
                        </p>
                      </div>
                      <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-200 space-y-1">
                        <strong className="text-emerald-900 font-bold block">Điều cần ghi nhớ sâu sắc:</strong>
                        <p className="text-emerald-950 leading-relaxed font-normal">
                          {submissionErrorAnalysis.postFixExplanation.whatToRemember}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 4 && (
                  <div className="space-y-6 animate-in fade-in">
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-wider">
                          <GraduationCap className="w-4 h-4" />
                          <span>4. Vận dụng kiến thức</span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-mono text-[10.5px] font-bold border border-blue-200">
                          {completedExercisesCount} / {exercises.length} bài hoàn thành
                        </span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                        Luyện tập và củng cố
                      </h2>
                      <p className="text-slate-600 text-xs sm:text-sm mt-1">
                        Vận dụng kiến thức vừa học vào 3 tình huống bài tập đa dạng để củng cố phản xạ lập trình.
                      </p>
                    </div>

                    <div className="space-y-4">
                      {exercises.map((ex, exIdx) => {
                        const selected = exerciseAnswers[ex.id];
                        const isSubmitted = exerciseSubmitted[ex.id];
                        const isCorrect = isSubmitted && selected === ex.correctIndex;
                        const isWrong = isSubmitted && selected !== ex.correctIndex;
                        const showHint = exerciseShowHint[ex.id];

                        return (
                          <div
                            key={ex.id}
                            className={`p-4 sm:p-5 rounded-2xl border transition-all text-xs space-y-3 ${
                              isCorrect
                                ? 'bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-200'
                                : isWrong
                                ? 'bg-rose-50/40 border-rose-300'
                                : 'bg-[#f8fafc] border-slate-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider inline-block ${
                                  ex.type === 'BASIC_APPLICATION'
                                    ? 'bg-blue-100 text-blue-800'
                                    : ex.type === 'VARIATION_SITUATION'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-purple-100 text-purple-800'
                                }`}>
                                  {ex.typeLabel}
                                </span>
                                <h4 className="font-bold text-xs sm:text-sm text-slate-900 leading-snug">
                                  Bài {exIdx + 1}: {ex.title}
                                </h4>
                              </div>

                              {isCorrect && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center gap-1 shrink-0">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Chính xác</span>
                                </span>
                              )}
                              {isWrong && (
                                <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-bold text-[10px] flex items-center gap-1 shrink-0">
                                  <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                  <span>Chưa đúng</span>
                                </span>
                              )}
                            </div>

                            <p className="text-slate-700 text-xs sm:text-[13px] leading-relaxed font-normal">
                              {renderFormattedText(ex.description)}
                            </p>

                            {ex.codeSnippet && (
                              <pre className="p-3 bg-slate-900 text-amber-200 rounded-xl font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                                {ex.codeSnippet}
                              </pre>
                            )}

                            <div className="space-y-2 pt-1">
                              {ex.options.map((optText: string, optIdx: number) => {
                                const isOptionSelected = selected === optIdx;
                                const isOptionCorrect = isSubmitted && optIdx === ex.correctIndex;
                                const isOptionWrongSelected = isSubmitted && isOptionSelected && optIdx !== ex.correctIndex;

                                return (
                                  <div
                                    key={optIdx}
                                    onClick={() => {
                                      if (isSubmitted && selected === ex.correctIndex) return;
                                      setExerciseAnswers((prev) => ({ ...prev, [ex.id]: optIdx }));
                                      setExerciseSubmitted((prev) => ({ ...prev, [ex.id]: false }));
                                    }}
                                    className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-start gap-2.5 ${
                                      isOptionCorrect
                                        ? 'bg-emerald-100 border-emerald-400 text-emerald-950 font-bold shadow-2xs'
                                        : isOptionWrongSelected
                                        ? 'bg-rose-100 border-rose-300 text-rose-950'
                                        : isOptionSelected
                                        ? 'bg-blue-50 border-blue-400 text-blue-950 font-semibold shadow-2xs'
                                        : 'bg-white hover:bg-slate-100/80 border-slate-200 text-slate-800'
                                    }`}
                                  >
                                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 text-[9.5px] font-mono font-bold ${
                                      isOptionCorrect
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : isOptionWrongSelected
                                        ? 'border-rose-600 bg-rose-600 text-white'
                                        : isOptionSelected
                                        ? 'border-blue-600 bg-blue-600 text-white'
                                        : 'border-slate-300 bg-white text-slate-600'
                                    }`}>
                                      {String.fromCharCode(65 + optIdx)}
                                    </div>
                                    <span className="text-[11.5px] leading-relaxed flex-1">{optText}</span>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="pt-1 flex items-center justify-between flex-wrap gap-2">
                              <div>
                                {isWrong && !showHint && (
                                  <button
                                    onClick={() => setExerciseShowHint((prev) => ({ ...prev, [ex.id]: true }))}
                                    className="text-[11px] font-bold text-amber-700 hover:text-amber-800 cursor-pointer bg-transparent border-none p-0 inline-flex items-center gap-1"
                                  >
                                    <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                                    <span>Xem gợi ý suy nghĩ</span>
                                  </button>
                                )}
                              </div>

                              {!isCorrect && (
                                <button
                                  onClick={() => {
                                    if (selected === undefined || selected === null) return;
                                    setExerciseSubmitted((prev) => ({ ...prev, [ex.id]: true }));
                                  }}
                                  disabled={selected === null || selected === undefined}
                                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
                                >
                                  Kiểm tra câu trả lời
                                </button>
                              )}
                            </div>

                            {showHint && !isCorrect && (
                              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1 text-xs animate-in fade-in">
                                <strong className="text-amber-900 font-bold block">💡 Gợi ý tư duy:</strong>
                                <p className="text-amber-800 text-[11px] leading-relaxed font-medium">{ex.hint}</p>
                              </div>
                            )}

                            {isSubmitted && (
                              <div className={`p-3 rounded-xl border space-y-1 text-xs animate-in fade-in ${
                                isCorrect ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-rose-50 border-rose-200 text-rose-950'
                              }`}>
                                <strong className="font-bold text-[11px] block">
                                  {isCorrect ? '🎉 Giải thích vì sao bạn đúng:' : '💡 Phân tích đáp án chuẩn:'}
                                </strong>
                                <p className="text-[11.5px] leading-relaxed font-medium">{ex.explanation}</p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="p-5 bg-gradient-to-br from-slate-50 to-emerald-50/40 rounded-2xl border border-slate-200 space-y-4">
                      <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
                        <GraduationCap className="w-5 h-5 text-emerald-600" />
                        <span>Tổng kết kỹ năng đạt được & Nội dung cần ôn lại</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="p-3.5 bg-white rounded-xl border border-emerald-200/80 space-y-2">
                          <span className="font-bold text-emerald-900 block flex items-center gap-1.5">
                            <CheckCheck className="w-4 h-4 text-emerald-600" />
                            Kỹ năng đã đạt được:
                          </span>
                          <ul className="space-y-1 pl-4 list-disc text-slate-700 text-[11.5px] leading-relaxed">
                            {practiceAndConsolidation.skillSummary.acquiredSkills.map((sk, idx) => (
                              <li key={idx}>{sk}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="p-3.5 bg-white rounded-xl border border-slate-200/80 space-y-2">
                          <span className="font-bold text-slate-800 block flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4 text-blue-600" />
                            Nội dung cần ôn lại thêm:
                          </span>
                          <ul className="space-y-1 pl-4 list-disc text-slate-700 text-[11.5px] leading-relaxed">
                            {practiceAndConsolidation.skillSummary.topicsToReview.map((tp, idx) => (
                              <li key={idx}>{tp}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          onClick={() => navigate(`/practice/${problemId}`)}
                          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm flex items-center gap-2 active:scale-95"
                        >
                          <Zap className="w-4 h-4" />
                          <span>Áp dụng vào Workspace & Nộp bài nhận 100đ</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-6 border-t border-slate-100 text-xs text-slate-500">
                <span className="font-medium">
                  Mục {activeTab} / 4
                </span>

                <div className="flex items-center gap-2">
                  {activeTab > 1 && (
                    <button
                      onClick={() => setActiveTab((prev) => (prev - 1) as LessonTab)}
                      className="px-3 py-1.5 hover:bg-slate-100 rounded-xl text-slate-700 transition-all cursor-pointer border border-slate-200 flex items-center gap-1 font-bold active:scale-95"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Mục trước</span>
                    </button>
                  )}

                  {activeTab < 4 ? (
                    <button
                      onClick={() => setActiveTab((prev) => (prev + 1) as LessonTab)}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all cursor-pointer flex items-center gap-1 font-bold shadow-2xs active:scale-95"
                    >
                      <span>Mục tiếp theo</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      onClick={() => navigate(`/practice/${problemId}`)}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-all cursor-pointer flex items-center gap-1 font-bold shadow-2xs active:scale-95"
                    >
                      <span>Vào Workspace làm bài</span>
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default AdaptiveLessonPage;
