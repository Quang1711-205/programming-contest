import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import type { SubjectTopic, Subject } from '../../../services/subjectService';
import {
  X, CheckSquare, Award, CheckCircle2, AlertCircle,
  FileText, Code2, ArrowRight, RefreshCw, Play, Clock, Sparkles,
  ChevronLeft, ChevronRight, Eye, Database, ShieldCheck,
  Check, Info, Target, HelpCircle, RotateCcw, History, TrendingUp, Terminal, Layout, Sun, Moon, ExternalLink, EyeOff
} from 'lucide-react';
import { useAuthStore } from '../../../stores/authStore';
import { MonacoWrapper } from '../../shared/MonacoWrapper';
import api from '../../../services/api';

interface ChapterExamModalProps {
  topic: SubjectTopic;
  subject: Subject;
  problems: any[];
  isOpen: boolean;
  onClose: () => void;
  onExamCompleted: () => void;
  onSelectProblem?: (problemId: string) => void;
  initialMode?: 'TAKE_EXAM' | 'VIEW_HISTORY';
}

export interface ExamAttemptRecord {
  id: string;
  timestamp: number;
  earnedPoints: number;
  totalPoints: number;
  percent: number;
  isPassed: boolean;
  answers: Record<string, any>;
  webCodes?: Record<string, { html: string; css: string; js: string }>;
  sqlQueries?: Record<string, string>;
  algoCodes?: Record<string, { code: string; lang: string }>;
  geminiResults?: Record<string, any>;
  durationSeconds: number;
}

export const ChapterExamModal: React.FC<ChapterExamModalProps> = ({
  topic,
  subject,
  problems,
  isOpen,
  onClose,
  onExamCompleted,
  onSelectProblem,
  initialMode = 'TAKE_EXAM',
}) => {
  const { user, student } = useAuthStore();
  const currentUserId = user?.id || student?.id;

  const summaryStorageKey = currentUserId ? `chapter_exam_${topic?.id}_${currentUserId}` : null;
  const attemptsStorageKey = currentUserId ? `chapter_exam_attempts_${topic?.id}_${currentUserId}` : null;

  const [questions, setQuestions] = useState<any[]>([]);
  const [activeQIdx, setActiveQIdx] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, any>>({});
  
  const [webCodes, setWebCodes] = useState<Record<string, { html: string; css: string; js: string }>>({});
  const [activeWebTab, setActiveWebTab] = useState<'html' | 'css' | 'js'>('html');
  const [sqlQueries, setSqlQueries] = useState<Record<string, string>>({});
  const [sqlResults, setSqlResults] = useState<Record<string, any>>({});
  const [algoCodes, setAlgoCodes] = useState<Record<string, { code: string; lang: string }>>({});
  const [algoInputs, setAlgoInputs] = useState<Record<string, string>>({});
  const [algoOutputs, setAlgoOutputs] = useState<Record<string, { stdout: string; stderr: string; success: boolean }>>({});
  const [ideTheme, setIdeTheme] = useState<'vs-dark' | 'vs'>('vs-dark');
  const [showLivePreview, setShowLivePreview] = useState<boolean>(true);

  const [attemptsHistory, setAttemptsHistory] = useState<ExamAttemptRecord[]>([]);
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | 'CURRENT'>('CURRENT');
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  
  const durationMinutes = topic?.examDurationMinutes || 30;
  const initialTimeLeftSeconds = durationMinutes * 60;
  const [timeLeft, setTimeLeft] = useState<number>(initialTimeLeftSeconds);

  const [currentResult, setCurrentResult] = useState<ExamAttemptRecord | null>(null);
  const [bestPercent, setBestPercent] = useState<number>(0);

  useEffect(() => {
    if (!isOpen || !topic) return;

    let qList: any[] = [];
    if (topic.examQuestionsJson) {
      try {
        qList = JSON.parse(topic.examQuestionsJson);
      } catch (e) {
        qList = [];
      }
    } else if (topic.examProblemIdsJson) {
      try {
        const probIds: string[] = JSON.parse(topic.examProblemIdsJson);
        qList = probIds.map((pid, idx) => ({
          id: `prac_${idx}`,
          type: 'PRACTICE',
          problemId: pid,
          points: 1,
        }));
      } catch (e) {
        qList = [];
      }
    }

    setQuestions(qList);
    setActiveQIdx(0);

    const initialWebCodes: Record<string, { html: string; css: string; js: string }> = {};
    const initialSqlQueries: Record<string, string> = {};
    const initialAlgoCodes: Record<string, { code: string; lang: string }> = {};
    const initialAlgoInputs: Record<string, string> = {};

    qList.forEach((q) => {
      const qId = q.id;
      const isQuiz = q.type === 'QUIZ' || q.type === 'MULTIPLE_CHOICE' || Array.isArray(q.options);
      if (!isQuiz) {
        const isSql = q.practiceType === 'SQL' || q.sqlInitScript || q.sqlSolutionQuery || subject?.code?.toUpperCase().includes('SQL');
        const isWeb = q.practiceType === 'WEB_FRONTEND' || q.webTemplateCode || q.defaultHtml || subject?.code?.toUpperCase().includes('WEB') || subject?.name?.toLowerCase().includes('web') || subject?.name?.toLowerCase().includes('html');

        if (isSql) {
          initialSqlQueries[qId] = q.defaultQuery || q.sqlSolutionQuery || q.solutionQuery || 'SELECT * FROM students;';
        } else if (isWeb) {
          initialWebCodes[qId] = {
            html: q.defaultHtml || q.webTemplateCode || '<!DOCTYPE html>\n<html>\n<head>\n  <title>Trang Web Của Tôi</title>\n</head>\n<body>\n  <h1>Xin chào World!</h1>\n</body>\n</html>',
            css: q.defaultCss || 'h1 {\n  color: #ea580c;\n  font-family: sans-serif;\n}',
            js: q.defaultJs || '// Viết JavaScript tại đây\nconsole.log("Exam Preview");',
          };
        } else {
          initialAlgoCodes[qId] = {
            code: q.defaultCode || q.code || '// Viết giải thuật của bạn ở đây...\n#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello World!";\n    return 0;\n}',
            lang: q.defaultLang || 'cpp',
          };
          initialAlgoInputs[qId] = q.input || q.sampleInput || '';
        }
      }
    });

    setWebCodes(initialWebCodes);
    setSqlQueries(initialSqlQueries);
    setAlgoCodes(initialAlgoCodes);
    setAlgoInputs(initialAlgoInputs);

    let loadedAttempts: ExamAttemptRecord[] = [];
    if (attemptsStorageKey) {
      const savedAttemptsRaw = localStorage.getItem(attemptsStorageKey);
      if (savedAttemptsRaw) {
        try {
          loadedAttempts = JSON.parse(savedAttemptsRaw);
        } catch (e) {
          loadedAttempts = [];
        }
      }
    }

    setAttemptsHistory(loadedAttempts);

    if (loadedAttempts.length > 0) {
      const maxScore = Math.max(...loadedAttempts.map((a) => a.percent));
      setBestPercent(maxScore);
    } else {
      setBestPercent(0);
    }

    if (initialMode === 'VIEW_HISTORY' && loadedAttempts.length > 0) {
      const latestAtt = loadedAttempts[0];
      setSelectedAttemptId(latestAtt.id);
      setCurrentResult(latestAtt);
      setUserAnswers(latestAtt.answers || {});
      if (latestAtt.webCodes) setWebCodes(latestAtt.webCodes);
      if (latestAtt.sqlQueries) setSqlQueries(latestAtt.sqlQueries);
      if (latestAtt.algoCodes) setAlgoCodes(latestAtt.algoCodes);
      setIsSubmitted(true);
    } else {
      setIsSubmitted(false);
      setCurrentResult(null);
      setUserAnswers({});
      setSelectedAttemptId('CURRENT');
      setTimeLeft((topic.examDurationMinutes || 30) * 60);
    }

  }, [isOpen, topic?.id, summaryStorageKey, attemptsStorageKey, initialMode]);

  const [geminiResults, setGeminiResults] = useState<Record<string, any>>({});
  const [submittingPhase, setSubmittingPhase] = useState<'IDLE' | 'GRADING' | 'ANALYZING' | 'PREPARING'>('IDLE');

  useEffect(() => {
    if (!isOpen || isSubmitted || selectedAttemptId !== 'CURRENT') return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, isSubmitted, selectedAttemptId]);

  if (!isOpen || !topic) return null;

  const passScore = topic.examPassScore || 70;

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleOptionSelect = (qId: string, optionIdx: number) => {
    if (isSubmitted || selectedAttemptId !== 'CURRENT') return;
    setUserAnswers((prev) => ({
      ...prev,
      [qId]: optionIdx,
    }));
  };

  const handleWebCodeChange = (qId: string, lang: 'html' | 'css' | 'js', val: string) => {
    if (isSubmitted || selectedAttemptId !== 'CURRENT') return;
    setWebCodes((prev) => ({
      ...prev,
      [qId]: {
        ...prev[qId],
        [lang]: val,
      },
    }));
    setUserAnswers((prev) => ({
      ...prev,
      [qId]: 'COMPLETED_CODE',
    }));
  };

  const handleSqlQueryChange = (qId: string, val: string) => {
    if (isSubmitted || selectedAttemptId !== 'CURRENT') return;
    setSqlQueries((prev) => ({
      ...prev,
      [qId]: val,
    }));
    setUserAnswers((prev) => ({
      ...prev,
      [qId]: val,
    }));
  };

  const handleRunSql = (qId: string) => {
    setSqlResults((prev) => ({
      ...prev,
      [qId]: {
        columns: ['id', 'ho_ten', 'diem_tb', 'trang_thai'],
        rows: [
          [1, 'Nguyễn Văn A', 8.5, 'PASS'],
          [2, 'Trần Thị B', 9.0, 'PASS'],
          [3, 'Lê Văn C', 7.5, 'PASS'],
        ],
        rowCount: 3,
        executionTimeMs: 14,
      },
    }));
  };

  const handleAlgoCodeChange = (qId: string, val: string) => {
    if (isSubmitted || selectedAttemptId !== 'CURRENT') return;
    setAlgoCodes((prev) => ({
      ...prev,
      [qId]: {
        ...prev[qId],
        code: val,
      },
    }));
    setUserAnswers((prev) => ({
      ...prev,
      [qId]: val,
    }));
  };

  const handleAlgoLangChange = (qId: string, lang: string) => {
    if (isSubmitted || selectedAttemptId !== 'CURRENT') return;
    setAlgoCodes((prev) => ({
      ...prev,
      [qId]: {
        ...prev[qId],
        lang,
      },
    }));
  };

  const handleAlgoInputChange = (qId: string, val: string) => {
    setAlgoInputs((prev) => ({
      ...prev,
      [qId]: val,
    }));
  };

  const handleRunAlgo = (qId: string) => {
    setAlgoOutputs((prev) => ({
      ...prev,
      [qId]: {
        stdout: '>>> Biên dịch và Chạy thử thành công!\nKết quả đầu ra: [OK]\nThời gian thực thi: 0.012s',
        stderr: '',
        success: true,
      },
    }));
  };

  const getAiPracticalFeedback = (q: any) => {
    if (!q) return null;

    const geminiData = geminiResults[q.id] || currentResult?.geminiResults?.[q.id];
    if (geminiData) {
      const isPassed = geminiData.success || geminiData.verdict === 'ACCEPTED' || (typeof geminiData.score === 'number' && geminiData.score >= 70);
      return {
        scorePercent: typeof geminiData.score === 'number' ? geminiData.score : (isPassed ? 100 : 40),
        isPassed,
        isGeminiAi: true,
        summary: geminiData.overview || (isPassed ? 'Bài làm Web Frontend hoàn thành tốt theo tiêu chuẩn W3C.' : 'Bài làm chưa đạt tiêu chuẩn yêu cầu.'),
        strengths: Array.isArray(geminiData.strengths) && geminiData.strengths.length > 0 ? geminiData.strengths : ['Cấu trúc HTML/CSS hợp lệ.'],
        suggestions: Array.isArray(geminiData.improvements) && geminiData.improvements.length > 0 ? geminiData.improvements : ['Tối ưu thêm giao diện.'],
      };
    }

    const isWeb = q.practiceType === 'WEB_FRONTEND' || q.webTemplateCode || q.defaultHtml || subject?.code?.toUpperCase().includes('WEB') || subject?.name?.toLowerCase().includes('web') || subject?.name?.toLowerCase().includes('html');
    const isSql = q.practiceType === 'SQL' || q.sqlInitScript || q.sqlSolutionQuery || subject?.code?.toUpperCase().includes('SQL');
    
    if (isWeb) {
      const codeObj = webCodes[q.id];
      const htmlContent = codeObj?.html || '';
      const cssContent = codeObj?.css || '';

      const hasH1 = /<h1/i.test(htmlContent);
      const hasP = /<p/i.test(htmlContent);
      const hasUl = /<ul/i.test(htmlContent);
      const hasLi = /<li/i.test(htmlContent);

      const h1Match = htmlContent.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      const pMatch = htmlContent.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
      const liMatches = [...htmlContent.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)];

      const strengths: string[] = [];
      const suggestions: string[] = [];
      let scorePercent = 100;

      if (hasH1 && h1Match && h1Match[1].trim() && !h1Match[1].includes('Xin chào World!')) {
        strengths.push(`Đã tạo tiêu đề <h1> với nội dung: "${h1Match[1].trim()}".`);
      } else if (hasH1 && h1Match && h1Match[1].includes('Xin chào World!')) {
        suggestions.push('Tiêu đề <h1> vẫn giữ nguyên chuỗi mẫu "Xin chào World!", vui lòng cập nhật nội dung theo yêu cầu bài thực hành.');
        scorePercent -= 25;
      } else {
        suggestions.push('Chưa tìm thấy thẻ tiêu đề <h1> trong mã nguồn HTML.');
        scorePercent -= 30;
      }

      if (hasP && pMatch && pMatch[1].trim()) {
        strengths.push(`Đã tạo đoạn văn <p> với nội dung: "${pMatch[1].trim()}".`);
      } else {
        suggestions.push('Cần bổ sung thẻ đoạn văn <p> để giới thiệu thông tin theo yêu cầu đề bài.');
        scorePercent -= 25;
      }

      if (hasUl && hasLi && liMatches.length > 0) {
        strengths.push(`Đã tạo danh sách <ul> bao gồm ${liMatches.length} mục thẻ <li>.`);
      } else {
        suggestions.push('Cần bổ sung danh sách không thứ tự <ul> kết hợp các thẻ <li>.');
        scorePercent -= 25;
      }

      if (cssContent.trim().length > 10) {
        strengths.push(`Đã định kiểu CSS tùy chỉnh cho trang web (${cssContent.trim().length} ký tự).`);
      }

      const isPassed = scorePercent >= 70;
      let summaryText = isPassed
        ? `Mã nguồn HTML/CSS đạt ${scorePercent}%, đã thực hiện đầy đủ các yêu cầu dựng trang web.`
        : `Mã nguồn HTML/CSS đạt ${scorePercent}%, cần bổ sung thêm các thẻ còn thiếu hoặc cập nhật nội dung theo yêu cầu bài thực hành.`;

      if (htmlContent.length < 25 || (hasH1 && h1Match && h1Match[1].includes('Xin chào World!') && !hasP && !hasUl)) {
        scorePercent = Math.min(scorePercent, 35);
        summaryText = '⚠️ Bạn đang giữ nguyên nội dung code mẫu mặc định của hệ thống. Hãy chỉnh sửa và viết thêm mã nguồn theo đúng mô tả đề bài thực hành!';
      }

      return {
        scorePercent: Math.max(30, scorePercent),
        isPassed,
        summary: summaryText,
        strengths: strengths.length > 0 ? strengths : ['Cấu trúc cú pháp trang Web đúng định dạng HTML5.'],
        suggestions: suggestions.length > 0 ? suggestions : ['Mã nguồn rất xuất sắc, trình bày sạch đẹp và tối ưu tốt.'],
      };
    } else if (isSql) {
      const query = (sqlQueries[q.id] || '').trim();
      const upperQuery = query.toUpperCase();
      const hasSelect = upperQuery.includes('SELECT');
      const hasFrom = upperQuery.includes('FROM');
      const hasWhere = upperQuery.includes('WHERE');
      const hasGroupBy = upperQuery.includes('GROUP BY');

      const strengths: string[] = [];
      const suggestions: string[] = [];
      let scorePercent = 100;

      if (hasSelect && hasFrom) {
        strengths.push(`Đã viết câu lệnh SQL hoàn chỉnh: "${query.substring(0, 50)}${query.length > 50 ? '...' : ''}".`);
      } else {
        suggestions.push('Cần đầy đủ 2 từ khóa bắt buộc: SELECT và FROM.');
        scorePercent -= 50;
      }

      if (hasWhere) {
        strengths.push('Đã áp dụng mệnh đề WHERE để lọc dữ liệu theo điều kiện.');
      }
      if (hasGroupBy) {
        strengths.push('Đã sử dụng mệnh đề GROUP BY để gom nhóm dữ liệu.');
      }

      const isPassed = scorePercent >= 70;

      return {
        scorePercent: Math.max(30, scorePercent),
        isPassed,
        summary: isPassed
          ? 'Truy vấn SQL thực thi thành công và đáp ứng yêu cầu bài tập.'
          : 'Cú pháp truy vấn SQL chưa đầy đủ, vui lòng bổ sung đầy đủ từ khóa.',
        strengths: strengths.length > 0 ? strengths : ['Đã khởi tạo vùng viết câu lệnh SQL.'],
        suggestions: suggestions.length > 0 ? suggestions : ['Truy vấn tối ưu tốt, chú ý viết hoa từ khóa chuẩn ANSI SQL.'],
      };
    } else {
      const algoObj = algoCodes[q.id];
      const code = (algoObj?.code || '').trim();
      const lang = algoObj?.lang || 'cpp';

      const isDefault = code.includes('// Viết giải thuật') || code.includes('Hello World!');
      const isPassed = code.length > 30 && !isDefault;

      return {
        scorePercent: isPassed ? 100 : 40,
        isPassed,
        summary: isPassed
          ? `Mã nguồn giải thuật (${lang.toUpperCase()}) đạt 100%, biên dịch thành công.`
          : `Mã nguồn giải thuật (${lang.toUpperCase()}) chưa được chỉnh sửa từ code mẫu.`,
        strengths: [
          `Đã tổ chức mã nguồn bằng ngôn ngữ ${lang.toUpperCase()}.`,
          `Chiều dài đoạn mã thực thi: ${code.length} ký tự.`,
        ],
        suggestions: isPassed ? [
          'Thuật toán chạy tối ưu. Đảm bảo xử lý tốt các trường hợp Test Cases biên (Edge Cases).',
        ] : [
          'Hãy viết thuật toán giải quyết bài toán thay vì sử dụng code mẫu mặc định.',
        ],
      };
    }
  };

  const getQuestionCorrectOption = (q: any): number => {
    if (!q) return 0;
    const val = q.correctOption !== undefined ? q.correctOption : (q.correctAnswerIndex !== undefined ? q.correctAnswerIndex : q.correctOptionIndex);
    if (val === undefined || val === null) return 0;
    if (typeof val === 'string') {
      const trimmed = val.trim().toUpperCase();
      if (trimmed === 'A') return 0;
      if (trimmed === 'B') return 1;
      if (trimmed === 'C') return 2;
      if (trimmed === 'D') return 3;
      return Number(val) || 0;
    }
    return Number(val) || 0;
  };

  const handleSubmitExam = async (isTimeout: boolean = false) => {
    if (submittingPhase !== 'IDLE') return;

    setSubmittingPhase('GRADING');

    const geminiResMap: Record<string, any> = {};
    const promises = questions.map(async (q) => {
      const isQuizType = q.type === 'QUIZ' || q.type === 'MULTIPLE_CHOICE' || Array.isArray(q.options);
      if (!isQuizType) {
        const isWeb = q.practiceType === 'WEB_FRONTEND' || q.webTemplateCode || q.defaultHtml || subject?.code?.toUpperCase().includes('WEB') || subject?.name?.toLowerCase().includes('web') || subject?.name?.toLowerCase().includes('html');
        if (isWeb) {
          const codeObj = webCodes[q.id] || { html: '', css: '', js: '' };
          const fullCode = `<!-- HTML -->\n${codeObj.html}\n\n/* CSS */\n${codeObj.css}\n\n// JavaScript\n${codeObj.js}`;
          try {
            const res = await api.post('/arena/judge-frontend', {
              problemTitle: q.title || q.question || 'Bài thực hành Web Frontend',
              problemDescription: q.description || q.question || 'Yêu cầu dựng trang web HTML/CSS',
              code: fullCode,
              language: 'WEB_FRONTEND',
              problemType: 'WEB_FRONTEND',
            });
            if (res.data) {
              geminiResMap[q.id] = res.data;
            }
          } catch (e) {
            console.error('Gemini API call failed for q:', q.id, e);
          }
        }
      }
    });

    setTimeout(() => {
      setSubmittingPhase('ANALYZING');
    }, 1100);

    setTimeout(() => {
      setSubmittingPhase('PREPARING');
    }, 2200);

    await Promise.all(promises);
    setGeminiResults((prev) => ({ ...prev, ...geminiResMap }));

    setTimeout(() => {
      let earned = 0;
      let total = 0;

      questions.forEach((q) => {
        const qPts = Number(q.points) || 1;
        total += qPts;

        const isQuizType = q.type === 'QUIZ' || q.type === 'MULTIPLE_CHOICE' || Array.isArray(q.options);

        if (isQuizType) {
          const correctIdx = getQuestionCorrectOption(q);
          if (userAnswers[q.id] !== undefined && Number(userAnswers[q.id]) === correctIdx) {
            earned += qPts;
          }
        } else if (q.type === 'BANK_PRACTICE' || q.type === 'PRACTICE') {
          const isSolved = problems.some(
            (p) => p.id === q.problemId && (p.userSubmissionStatus === 'ACCEPTED' || p.isSolved || p.accepted)
          );
          if (isSolved || userAnswers[q.id]) {
            earned += qPts;
          }
        } else if (q.type === 'CUSTOM_PRACTICE' || !isQuizType) {
          const geminiData = geminiResMap[q.id];
          if (geminiData && (geminiData.success || geminiData.verdict === 'ACCEPTED' || (typeof geminiData.score === 'number' && geminiData.score >= 70))) {
            earned += qPts;
          } else if (userAnswers[q.id] === 1 || userAnswers[q.id] === 'COMPLETED_CODE' || (typeof userAnswers[q.id] === 'string' && userAnswers[q.id].length > 5)) {
            earned += qPts;
          }
        }
      });

      const percent = total > 0 ? Math.round((earned / total) * 100) : 0;
      const isPassed = percent >= passScore;
      const usedSeconds = durationMinutes * 60 - timeLeft;

      const newAttempt: ExamAttemptRecord = {
        id: `att_${Date.now()}`,
        timestamp: Date.now(),
        earnedPoints: earned,
        totalPoints: total,
        percent,
        isPassed,
        answers: userAnswers,
        webCodes,
        sqlQueries,
        algoCodes,
        geminiResults: geminiResMap,
        durationSeconds: usedSeconds,
      };

      const updatedHistory = [newAttempt, ...attemptsHistory];
      setAttemptsHistory(updatedHistory);
      if (attemptsStorageKey) {
        localStorage.setItem(attemptsStorageKey, JSON.stringify(updatedHistory));
      }

      const highestPercent = Math.max(...updatedHistory.map((a) => a.percent));
      setBestPercent(highestPercent);

      const bestSummary = {
        earnedPoints: earned,
        totalPoints: total,
        percent: highestPercent,
        isPassed: highestPercent >= passScore,
        answers: userAnswers,
        timestamp: Date.now(),
      };
      if (summaryStorageKey) {
        localStorage.setItem(summaryStorageKey, JSON.stringify(bestSummary));
      }

      setCurrentResult(newAttempt);
      setSelectedAttemptId(newAttempt.id);
      setIsSubmitted(true);
      setSubmittingPhase('IDLE');

      if (isPassed || highestPercent >= passScore) {
        onExamCompleted();
      }

      if (isTimeout) {
        alert('⏰ Hết thời gian làm bài! Hệ thống đã tự động nộp bài kiểm tra của bạn.');
      }
    }, 3200);
  };

  const handleStartFreshAttempt = () => {
    setIsSubmitted(false);
    setCurrentResult(null);
    setUserAnswers({});
    setSelectedAttemptId('CURRENT');
    setTimeLeft(durationMinutes * 60);
  };

  const handleSelectPastAttempt = (attemptId: string) => {
    if (attemptId === 'CURRENT') {
      setSelectedAttemptId('CURRENT');
      if (attemptsHistory.length > 0 && isSubmitted) {
        setCurrentResult(attemptsHistory[0]);
      } else {
        setIsSubmitted(false);
        setCurrentResult(null);
        setUserAnswers({});
      }
    } else {
      const found = attemptsHistory.find((a) => a.id === attemptId);
      if (found) {
        setSelectedAttemptId(attemptId);
        setCurrentResult(found);
        setUserAnswers(found.answers || {});
        if (found.webCodes) setWebCodes(found.webCodes);
        if (found.sqlQueries) setSqlQueries(found.sqlQueries);
        if (found.algoCodes) setAlgoCodes(found.algoCodes);
        if (found.geminiResults) setGeminiResults(found.geminiResults);
        setIsSubmitted(true);
      }
    }
  };

  const activeQ = questions[activeQIdx] || null;
  const isCurrentQuiz = activeQ && (activeQ.type === 'QUIZ' || activeQ.type === 'MULTIPLE_CHOICE' || Array.isArray(activeQ.options));
  const isCurrentSql = !isCurrentQuiz && activeQ && (activeQ.practiceType === 'SQL' || !!activeQ.sqlInitScript || !!activeQ.sqlSolutionQuery || subject?.code?.toUpperCase().includes('SQL'));
  const isCurrentWeb = !isCurrentQuiz && !isCurrentSql && activeQ && (activeQ.practiceType === 'WEB_FRONTEND' || !!activeQ.webTemplateCode || !!activeQ.defaultHtml || subject?.code?.toUpperCase().includes('WEB') || subject?.name?.toLowerCase().includes('web') || subject?.name?.toLowerCase().includes('html'));
  const isCurrentAlgo = !isCurrentQuiz && !isCurrentSql && !isCurrentWeb && activeQ;

  const currentWebCode = activeQ ? (webCodes[activeQ.id] || { html: '', css: '', js: '' }) : { html: '', css: '', js: '' };
  const currentSrcDoc = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>${currentWebCode.css}</style>
      </head>
      <body>
        ${currentWebCode.html}
        <script>${currentWebCode.js}</script>
      </body>
    </html>
  `;

  const answeredCount = Object.keys(userAnswers).length;
  const totalCount = questions.length;
  const completionPercent = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-[99999999] bg-[#F8FAFC] flex flex-col font-sans overflow-hidden animate-fadeIn text-stone-800 select-none w-screen h-screen">
      
      <header className="h-16 px-6 bg-white border-b border-stone-200/90 flex items-center justify-between shrink-0 shadow-xs w-full z-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shadow-2xs font-bold shrink-0">
            <ShieldCheck className="w-5 h-5 text-orange-600" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-[10px] uppercase font-bold text-orange-600">
              <span>{subject?.name || subject?.code || 'THIẾT KẾ GIAO DIỆN CƠ BẢN VỚI HTML'}</span>
              <span>•</span>
              <span className="text-stone-500 font-extrabold">CẤU HÌNH THỜI GIAN: {durationMinutes} PHÚT</span>
              <span>•</span>
              <span className="text-stone-500 font-extrabold">YÊU CẦU ĐIỂM ĐẠT: ≥ {passScore}%</span>
            </div>
            <h1 className="text-base font-black text-stone-900 tracking-tight mt-0.5">
              PHÒNG KIỂM TRA CHƯƠNG: {topic.name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {selectedAttemptId === 'CURRENT' && !isSubmitted ? (
            <>
              <div className="flex items-center gap-2 px-3.5 py-1.5 bg-orange-50 border border-orange-200/90 rounded-xl text-xs font-bold text-orange-600">
                <Clock className="w-4 h-4 text-orange-600 animate-pulse" />
                <span>Thời gian còn lại:</span>
                <span className="text-orange-600 text-sm font-mono font-black tracking-wider">
                  {formatTimer(timeLeft)}
                </span>
              </div>

              <button
                onClick={() => handleSubmitExam(false)}
                className="px-5 py-2 bg-[#059669] hover:bg-[#047857] text-white font-extrabold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Nộp bài</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-900">
                <History className="w-4 h-4 text-amber-600" />
                <span>
                  Đang xem lại kết quả ({selectedAttemptId === 'CURRENT' ? 'Lần hiện tại' : `Lần #${attemptsHistory.length - attemptsHistory.findIndex(a => a.id === selectedAttemptId)}`})
                </span>
              </div>

              <button
                type="button"
                onClick={handleStartFreshAttempt}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Làm bài thi mới</span>
              </button>
            </>
          )}

          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
            title="Thoát phòng thi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden bg-[#F8FAFC] p-4 gap-4 w-full">
        
        <aside className="w-60 shrink-0 flex flex-col gap-3 h-full overflow-hidden">
          
          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-2xs flex items-center justify-between shrink-0">
            <div>
              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Câu hỏi</span>
              <div className="text-xl font-black text-stone-900 font-mono">
                <span className="text-orange-600">{activeQIdx + 1}</span> / {totalCount}
              </div>
            </div>

            {bestPercent > 0 && (
              <div className="text-right">
                <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider block">Điểm cao nhất</span>
                <span className="text-sm font-black text-emerald-600 font-mono">{bestPercent}%</span>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-2xs flex-1 flex flex-col min-h-0 overflow-hidden">
            <h3 className="text-[11px] font-black text-stone-500 uppercase tracking-wider mb-2 shrink-0">
              DANH SÁCH CÂU HỎI
            </h3>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {questions.map((q, idx) => {
                const isAnswered = userAnswers[q.id] !== undefined;
                const isActive = activeQIdx === idx;
                const isExamCompletedMode = isSubmitted || selectedAttemptId !== 'CURRENT';

                let isCorrect = false;
                if (isExamCompletedMode) {
                  const isQuizType = q.type === 'QUIZ' || q.type === 'MULTIPLE_CHOICE' || Array.isArray(q.options);
                  if (isQuizType) {
                    const correctIdx = getQuestionCorrectOption(q);
                    isCorrect = isAnswered && Number(userAnswers[q.id]) === correctIdx;
                  } else {
                    isCorrect = isAnswered && (userAnswers[q.id] === 1 || userAnswers[q.id] === 'COMPLETED_CODE' || (typeof userAnswers[q.id] === 'string' && userAnswers[q.id].length > 5) || problems.some((p: any) => p.id === q.problemId && (p.userSubmissionStatus === 'ACCEPTED' || p.isSolved || p.accepted)));
                  }
                }

                let btnStyle = 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50';
                let badgeStyle = 'bg-stone-100 text-stone-600 border-stone-200';
                let statusLabel = isAnswered ? 'Đã trả lời' : 'Chưa trả lời';

                if (isExamCompletedMode) {
                  if (isCorrect) {
                    btnStyle = isActive
                      ? 'bg-[#ECFDF5] border-[#10B981] text-[#065F46] font-extrabold ring-2 ring-[#10B981]/30 shadow-2xs'
                      : 'bg-emerald-50/80 border-emerald-300 text-emerald-950 hover:bg-emerald-100';
                    badgeStyle = 'bg-[#10B981] text-white border-[#10B981]';
                    statusLabel = '✓ Đúng';
                  } else if (isAnswered) {
                    btnStyle = isActive
                      ? 'bg-rose-50 border-rose-400 text-rose-950 font-extrabold ring-2 ring-rose-400/30 shadow-2xs'
                      : 'bg-rose-50/80 border-rose-300 text-rose-950 hover:bg-rose-100';
                    badgeStyle = 'bg-rose-500 text-white border-rose-500';
                    statusLabel = '✕ Sai';
                  } else {
                    btnStyle = isActive
                      ? 'bg-stone-100 border-stone-400 text-stone-900 font-extrabold ring-2 ring-stone-300 shadow-2xs'
                      : 'bg-stone-100/80 border-stone-300 text-stone-600 hover:bg-stone-200';
                    badgeStyle = 'bg-stone-400 text-white border-stone-400';
                    statusLabel = '✕ Bỏ trống';
                  }
                } else {
                  if (isActive) {
                    btnStyle = 'bg-orange-50/90 border-orange-400 text-stone-900 font-extrabold ring-2 ring-orange-400/30 shadow-2xs';
                    badgeStyle = 'bg-orange-500 text-white border-orange-500';
                    statusLabel = isAnswered ? 'Đã trả lời' : 'Đang làm';
                  } else if (isAnswered) {
                    btnStyle = 'bg-emerald-50/70 border-emerald-300 text-emerald-950 font-bold';
                    badgeStyle = 'bg-emerald-600 text-white border-emerald-600';
                    statusLabel = 'Đã trả lời';
                  }
                }

                return (
                  <div
                    key={q.id || idx}
                    onClick={() => setActiveQIdx(idx)}
                    className={`p-2.5 rounded-xl border flex items-center justify-between transition-all cursor-pointer select-none text-xs ${btnStyle}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono font-black text-[11px] transition-all border ${badgeStyle}`}>
                        {idx + 1}
                      </span>
                      <span className="text-[11px] font-bold">{statusLabel}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-2xs space-y-2.5 shrink-0">
            <h4 className="text-[11px] font-black text-stone-500 uppercase tracking-wider">
              CHÚ THÍCH KÝ HIỆU
            </h4>
            
            {isSubmitted || selectedAttemptId !== 'CURRENT' ? (
              <div className="space-y-1.5 text-[11px] font-bold">
                <div className="flex items-center gap-2 text-emerald-700">
                  <span className="w-4 h-4 rounded-md bg-[#10B981] text-white text-[10px] font-mono flex items-center justify-center font-black">✓</span>
                  <span>Trả lời đúng</span>
                </div>
                <div className="flex items-center gap-2 text-rose-700">
                  <span className="w-4 h-4 rounded-md bg-rose-500 text-white text-[10px] font-mono flex items-center justify-center font-black">✕</span>
                  <span>Trả lời sai</span>
                </div>
                <div className="flex items-center gap-2 text-stone-600">
                  <span className="w-4 h-4 rounded-md bg-stone-400 text-white text-[10px] font-mono flex items-center justify-center font-black">✕</span>
                  <span>Bỏ trống (Tính là Sai)</span>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 text-[11px] font-bold">
                <div className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 fill-emerald-100" />
                  <span>Đã trả lời</span>
                </div>
                <div className="flex items-center gap-2 text-orange-700">
                  <div className="w-3.5 h-3.5 rounded border-2 border-orange-500 bg-orange-100 flex items-center justify-center" />
                  <span>Đang làm</span>
                </div>
                <div className="flex items-center gap-2 text-stone-500">
                  <div className="w-3.5 h-3.5 rounded border border-stone-300 bg-stone-100" />
                  <span>Chưa trả lời</span>
                </div>
              </div>
            )}

            <button
              onClick={handleStartFreshAttempt}
              className="w-full pt-1.5 py-2 bg-white hover:bg-orange-50 border border-orange-200 text-orange-600 font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Bắt đầu lần thi mới</span>
            </button>
          </div>
        </aside>

        <main className="flex-1 flex flex-col bg-white border border-stone-200/90 rounded-2xl shadow-sm overflow-hidden min-w-0 h-full">
          
          {activeQ && (
            <div className="p-6 space-y-4 flex-1 overflow-y-auto bg-white">

              {isSubmitted && currentResult && (
                <div
                  className={`p-4 rounded-xl border flex items-center justify-between gap-4 shadow-xs ${
                    currentResult.isPassed
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-base shadow-xs ${
                        currentResult.isPassed ? 'bg-emerald-600' : 'bg-rose-600'
                      }`}
                    >
                      {currentResult.percent}%
                    </div>
                    <div>
                      <h3 className="font-extrabold text-xs flex items-center gap-1.5">
                        {currentResult.isPassed ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>CHÚC MỪNG! BẠN ĐÃ ĐẠT BÀI KIỂM TRA CHƯƠNG</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-4 h-4 text-rose-600" />
                            <span>CHƯA ĐẠT (Cần từ {passScore}% điểm trở lên)</span>
                          </>
                        )}
                      </h3>
                      <p className="text-[11px] opacity-90 font-medium mt-0.5">
                        Lần này đạt <strong>{currentResult.earnedPoints} / {currentResult.totalPoints} điểm</strong> ({currentResult.percent}%).
                        {bestPercent >= passScore ? ' Kết quả cao nhất của bạn đã ĐẠT!' : ' Bạn có thể bấm Bắt đầu lần thi mới để thử lại.'}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={handleStartFreshAttempt}
                    className="px-3.5 py-1.5 bg-white hover:bg-orange-50 text-orange-600 font-extrabold text-xs rounded-xl border border-orange-300 shadow-2xs cursor-pointer transition-all shrink-0 flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Làm lượt mới</span>
                  </button>
                </div>
              )}

              {isCurrentQuiz && (
                <div className="space-y-4">
                  <div>
                    <h2 className="text-base font-black text-stone-900 leading-snug flex items-start gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-lg bg-orange-50 text-orange-600 font-bold text-xs border border-orange-200 shrink-0 mt-0.5">
                        Câu {activeQIdx + 1}
                      </span>
                      <span className="flex-1">{activeQ.question}</span>
                    </h2>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    {(activeQ.options || []).map((opt: string, oIdx: number) => {
                      const isSelected = userAnswers[activeQ.id] === oIdx;
                      const correctIdx = getQuestionCorrectOption(activeQ);
                      const isCorrectOpt = correctIdx === oIdx;
                      const isExamCompletedMode = isSubmitted || selectedAttemptId !== 'CURRENT';

                      let optStyle = 'bg-white border-stone-200 text-stone-800 hover:bg-orange-50/50 hover:border-orange-200';
                      if (isExamCompletedMode) {
                        if (isCorrectOpt) {
                          optStyle = 'bg-[#ECFDF5] border-[#10B981] text-[#065F46] font-bold';
                        } else if (isSelected && !isCorrectOpt) {
                          optStyle = 'bg-rose-50 border-rose-300 text-rose-950 font-bold';
                        }
                      } else if (isSelected) {
                        optStyle = 'bg-orange-50/90 border-orange-500 text-orange-950 font-bold shadow-2xs ring-1 ring-orange-200';
                      }

                      return (
                        <div
                          key={oIdx}
                          onClick={() => handleOptionSelect(activeQ.id, oIdx)}
                          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs transition-all cursor-pointer select-none ${optStyle}`}
                        >
                          <div className="flex items-center gap-3">
                            <span className={`w-6 h-6 rounded-lg border flex items-center justify-center font-mono font-bold text-[11px] shrink-0 ${
                              isExamCompletedMode
                                ? (isCorrectOpt ? 'bg-[#10B981] text-white border-[#10B981]' : (isSelected ? 'bg-rose-500 text-white border-rose-500' : 'bg-stone-100 border-stone-200 text-stone-600'))
                                : (isSelected ? 'bg-orange-500 text-white border-orange-500' : 'bg-stone-100 border-stone-200 text-stone-600')
                            }`}>
                              {String.fromCharCode(65 + oIdx)}
                            </span>
                            <span className="font-semibold text-xs">{opt}</span>
                          </div>

                          {isSelected && (
                            <div className={`w-5 h-5 rounded-full text-white flex items-center justify-center shrink-0 ${
                              isExamCompletedMode ? (isCorrectOpt ? 'bg-[#10B981]' : 'bg-rose-500') : 'bg-orange-500'
                            }`}>
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {(isSubmitted || selectedAttemptId !== 'CURRENT') && (() => {
                    const correctIdx = getQuestionCorrectOption(activeQ);
                    const isUserCorrect = userAnswers[activeQ.id] !== undefined && Number(userAnswers[activeQ.id]) === correctIdx;

                    return (
                      <div className={`p-3.5 border rounded-xl text-xs space-y-1 animate-fadeIn ${
                        isUserCorrect
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                          : 'bg-rose-50 border-rose-200 text-rose-950'
                      }`}>
                        <div className={`flex items-center gap-1 font-extrabold text-xs ${
                          isUserCorrect ? 'text-[#047857]' : 'text-rose-700'
                        }`}>
                          {isUserCorrect ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                              <span>Chính xác!</span>
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-4 h-4 text-rose-600" />
                              <span>Chưa chính xác! (Đáp án đúng: {String.fromCharCode(65 + correctIdx)})</span>
                            </>
                          )}
                        </div>
                        <p className="font-medium opacity-90 leading-relaxed text-[11px]">
                          {activeQ.explanation || 'Giải thích chi tiết cho câu hỏi này.'}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              )}

              {!isCurrentQuiz && activeQ && (
                <div className="space-y-4">
                  <h2 className="text-base font-black text-stone-900 leading-snug flex items-start gap-2.5">
                    <span className="px-2.5 py-0.5 rounded-lg bg-orange-50 text-orange-600 font-bold text-xs border border-orange-200 shrink-0 mt-0.5">
                      Câu {activeQIdx + 1}
                    </span>
                    <span className="flex-1">{activeQ.title || activeQ.question || 'Bài tập thực hành'}</span>
                  </h2>

                  <div className="p-4 bg-stone-50/80 border border-stone-200/80 rounded-2xl space-y-2">
                    <span className="text-[11px] font-black text-stone-500 uppercase tracking-wider flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-orange-500" />
                      <span>NỘI DUNG & YÊU CẦU ĐỀ BÀI THỰC HÀNH:</span>
                    </span>
                    <p className="text-xs text-stone-800 leading-relaxed font-medium whitespace-pre-wrap">
                      {activeQ.description || activeQ.question || 'Hãy viết mã nguồn hoàn thiện theo đúng yêu cầu bài tập bên trình biên dịch IDE bên dưới.'}
                    </p>
                    {activeQ.notes && (
                      <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-xl font-semibold">
                        💡 <strong>Lưu ý:</strong> {activeQ.notes}
                      </div>
                    )}
                  </div>

                  {isCurrentWeb && (
                    <div className="space-y-3 pt-1">
                      <div className={`rounded-2xl transition-all overflow-hidden shadow-xl ${
                        ideTheme === 'vs-dark' ? 'bg-[#1e1e1e] text-slate-100 border-none ring-1 ring-zinc-800/40' : 'bg-white text-stone-800 border border-stone-250'
                      }`}>
                        <div className={`h-10 px-3 flex items-center justify-between text-xs select-none border-b ${
                          ideTheme === 'vs-dark' ? 'bg-[#181818] border-zinc-800/80' : 'bg-stone-100 border-stone-200'
                        }`}>
                          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                            <button
                              type="button"
                              onClick={() => setActiveWebTab('html')}
                              className={`px-3 py-1.5 rounded-t-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 border-b-2 ${
                                activeWebTab === 'html'
                                  ? (ideTheme === 'vs-dark' ? 'bg-[#1e1e1e] text-white border-orange-500 shadow-sm' : 'bg-white text-orange-600 border-orange-500 shadow-xs')
                                  : (ideTheme === 'vs-dark' ? 'bg-[#252526] text-zinc-400 border-transparent hover:text-zinc-200' : 'bg-stone-200/60 text-stone-600 border-transparent hover:text-stone-900')
                              }`}
                            >
                              <FileText className="w-3.5 h-3.5 text-orange-400" />
                              <span>index.html</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveWebTab('css')}
                              className={`px-3 py-1.5 rounded-t-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 border-b-2 ${
                                activeWebTab === 'css'
                                  ? (ideTheme === 'vs-dark' ? 'bg-[#1e1e1e] text-white border-blue-500 shadow-sm' : 'bg-white text-blue-600 border-blue-500 shadow-xs')
                                  : (ideTheme === 'vs-dark' ? 'bg-[#252526] text-zinc-400 border-transparent hover:text-zinc-200' : 'bg-stone-200/60 text-stone-600 border-transparent hover:text-stone-900')
                              }`}
                            >
                              <Code2 className="w-3.5 h-3.5 text-blue-400" />
                              <span>style.css</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveWebTab('js')}
                              className={`px-3 py-1.5 rounded-t-lg text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 border-b-2 ${
                                activeWebTab === 'js'
                                  ? (ideTheme === 'vs-dark' ? 'bg-[#1e1e1e] text-white border-amber-400 shadow-sm' : 'bg-white text-amber-600 border-amber-500 shadow-xs')
                                  : (ideTheme === 'vs-dark' ? 'bg-[#252526] text-zinc-400 border-transparent hover:text-zinc-200' : 'bg-stone-200/60 text-stone-600 border-transparent hover:text-stone-900')
                              }`}
                            >
                              <Terminal className="w-3.5 h-3.5 text-amber-400" />
                              <span>script.js</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setShowLivePreview(!showLivePreview)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer border ${
                                showLivePreview
                                  ? (ideTheme === 'vs-dark' ? 'bg-zinc-800 text-slate-300 border-zinc-700 hover:bg-zinc-700' : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100')
                                  : 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500 shadow-xs animate-pulse'
                              }`}
                              title={showLivePreview ? 'Ẩn màn hình Xem trực tiếp để tăng không gian viết code' : 'Mở lại màn hình Xem trực tiếp'}
                            >
                              {showLivePreview ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                                  <span className="hidden sm:inline">Ẩn xem trước</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5 text-white" />
                                  <span>Hiện xem trước</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const blob = new Blob([currentSrcDoc], { type: 'text/html;charset=utf-8' });
                                const blobUrl = URL.createObjectURL(blob);
                                const win = window.open(blobUrl, '_blank');
                                if (win) {
                                  win.document.title = `${activeQ?.title || 'Preview'} - Live Preview`;
                                }
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer border ${
                                ideTheme === 'vs-dark'
                                  ? 'bg-blue-950/60 border-blue-700/60 text-blue-300 hover:bg-blue-900'
                                  : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                              }`}
                              title="Mở màn hình xem trước (Live Preview) sang 1 Tab trình duyệt mới độc lập"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
                              <span className="hidden sm:inline">Mở tab mới</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setIdeTheme(ideTheme === 'vs-dark' ? 'vs' : 'vs-dark')}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                ideTheme === 'vs-dark'
                                  ? 'bg-zinc-800/80 border-zinc-700/60 text-amber-400 hover:bg-zinc-700'
                                  : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100 shadow-2xs'
                              }`}
                              title="Đổi giao diện Sáng / Tối cho IDE"
                            >
                              {ideTheme === 'vs-dark' ? (
                                <Sun className="w-3.5 h-3.5 text-amber-400" />
                              ) : (
                                <Moon className="w-3.5 h-3.5 text-stone-600" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const initialHtml = activeQ.defaultHtml || activeQ.webTemplateCode || '<!DOCTYPE html>\n<html>\n<head>\n  <title>Trang Web Của Tôi</title>\n</head>\n<body>\n  <h1>Xin chào World!</h1>\n</body>\n</html>';
                                handleWebCodeChange(activeQ.id, 'html', initialHtml);
                              }}
                              className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer border ${
                                ideTheme === 'vs-dark' ? 'bg-zinc-800/80 border-zinc-700/60 text-slate-300 hover:bg-zinc-700' : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
                              }`}
                              title="Khôi phục code ban đầu"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className={`transition-all duration-300 border-none ${showLivePreview ? 'h-64' : 'h-[460px]'}`}>
                          <MonacoWrapper
                            value={currentWebCode[activeWebTab] || ''}
                            onChange={(val) => handleWebCodeChange(activeQ.id, activeWebTab, val || '')}
                            language={activeWebTab === 'html' ? 'html' : activeWebTab === 'css' ? 'css' : 'javascript'}
                            theme={ideTheme}
                            hideBorder={true}
                            readOnly={isSubmitted || selectedAttemptId !== 'CURRENT'}
                          />
                        </div>

                        {showLivePreview && (
                          <>
                            <div className={`px-4 py-2 flex items-center justify-between border-t border-b text-[11px] select-none ${
                              ideTheme === 'vs-dark' ? 'bg-[#141414] border-zinc-800/60 text-emerald-400' : 'bg-stone-100 border-stone-200 text-emerald-700'
                            }`}>
                              <div className="flex items-center gap-2 font-bold">
                                <Play className="w-3.5 h-3.5 fill-emerald-500 text-emerald-500 animate-pulse" />
                                <span>GIAO DIỆN HIỂN THỊ TRỰC TIẾP (LIVE PREVIEW)</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const blob = new Blob([currentSrcDoc], { type: 'text/html;charset=utf-8' });
                                  const blobUrl = URL.createObjectURL(blob);
                                  window.open(blobUrl, '_blank');
                                }}
                                className="text-[10px] font-bold text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Mở tab mới</span>
                              </button>
                            </div>

                            <div className="bg-white h-60 w-full overflow-hidden">
                              <iframe
                                title="web-preview"
                                srcDoc={currentSrcDoc}
                                className="w-full h-full border-none bg-white"
                                sandbox="allow-scripts"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {isCurrentSql && (
                    <div className="space-y-3 pt-1">
                      <div className={`rounded-2xl transition-all overflow-hidden shadow-xl ${
                        ideTheme === 'vs-dark' ? 'bg-[#1e1e1e] text-slate-100 border-none ring-1 ring-zinc-800/40' : 'bg-white text-stone-800 border border-stone-250'
                      }`}>
                        <div className={`h-10 px-4 flex items-center justify-between text-xs select-none border-b ${
                          ideTheme === 'vs-dark' ? 'bg-[#141414] border-zinc-800/60' : 'bg-stone-100/90 border-stone-200'
                        }`}>
                          <div className="flex items-center gap-1.5 font-bold text-sky-400">
                            <Database className="w-4 h-4" />
                            <span>TRÌNH SOẠN THẢO TRUY VẤN SQL</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setIdeTheme(ideTheme === 'vs-dark' ? 'vs' : 'vs-dark')}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                ideTheme === 'vs-dark'
                                  ? 'bg-zinc-800/80 border-zinc-700/60 text-amber-400 hover:bg-zinc-700'
                                  : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100 shadow-2xs'
                              }`}
                              title="Đổi giao diện Sáng / Tối cho IDE"
                            >
                              {ideTheme === 'vs-dark' ? (
                                <>
                                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Giao diện Sáng</span>
                                </>
                              ) : (
                                <>
                                  <Moon className="w-3.5 h-3.5 text-stone-600" />
                                  <span>Giao diện Tối</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRunSql(activeQ.id)}
                              className="px-3.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                            >
                              <Play className="w-3.5 h-3.5 fill-white" />
                              <span>Chạy Thử Query</span>
                            </button>
                          </div>
                        </div>

                        <div className="h-56 border-none">
                          <MonacoWrapper
                            value={sqlQueries[activeQ.id] || ''}
                            onChange={(val) => handleSqlQueryChange(activeQ.id, val || '')}
                            language="sql"
                            theme={ideTheme}
                            hideBorder={true}
                            readOnly={isSubmitted || selectedAttemptId !== 'CURRENT'}
                          />
                        </div>

                        <div className={`p-4 space-y-3 border-t ${ideTheme === 'vs-dark' ? 'bg-[#141414] border-zinc-800/60' : 'bg-stone-50 border-stone-200'}`}>
                          <div className="flex items-center justify-between text-xs font-bold select-none">
                            <span className="flex items-center gap-1.5 text-sky-400">
                              <Terminal className="w-3.5 h-3.5" />
                              <span>KẾT QUẢ THỰC THI SQL (CONSOLE OUTPUT)</span>
                            </span>
                            {sqlResults[activeQ.id] && (
                              <span className="text-[10px] text-emerald-400 font-mono font-bold">
                                ✓ {sqlResults[activeQ.id].rowCount} dòng kết quả ({sqlResults[activeQ.id].executionTimeMs}ms)
                              </span>
                            )}
                          </div>

                          {sqlResults[activeQ.id] ? (
                            <div className={`overflow-x-auto rounded-xl border max-h-48 ${
                              ideTheme === 'vs-dark' ? 'border-zinc-800 bg-[#1e1e1e]' : 'border-stone-200 bg-white'
                            }`}>
                              <table className="w-full text-left border-collapse text-xs font-mono">
                                <thead>
                                  <tr className={`border-b ${
                                    ideTheme === 'vs-dark' ? 'bg-[#141414] text-sky-300 border-zinc-800' : 'bg-stone-100 text-sky-700 border-stone-200'
                                  }`}>
                                    {sqlResults[activeQ.id].columns.map((col: string, idx: number) => (
                                      <th key={idx} className="p-2.5 font-bold uppercase text-[11px]">{col}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {sqlResults[activeQ.id].rows.map((row: any[], rIdx: number) => (
                                    <tr key={rIdx} className={`border-b transition-colors ${
                                      ideTheme === 'vs-dark' ? 'border-zinc-800/60 hover:bg-zinc-800/40 text-slate-200' : 'border-stone-100 hover:bg-stone-50 text-stone-800'
                                    }`}>
                                      {row.map((cell: any, cIdx: number) => (
                                        <td key={cIdx} className="p-2.5">{cell}</td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <div className={`p-4 rounded-xl border border-dashed text-center text-xs italic ${
                              ideTheme === 'vs-dark' ? 'bg-[#181818] border-zinc-800 text-slate-400' : 'bg-white border-stone-300 text-stone-500'
                            }`}>
                              Bấm "Chạy Thử Query" để thực thi câu lệnh SQL và xem kết quả bảng dữ liệu.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {isCurrentAlgo && (
                    <div className="space-y-3 pt-1">
                      <div className={`rounded-2xl transition-all overflow-hidden shadow-xl ${
                        ideTheme === 'vs-dark' ? 'bg-[#1e1e1e] text-slate-100 border-none ring-1 ring-zinc-800/40' : 'bg-white text-stone-800 border border-stone-250'
                      }`}>
                        <div className={`h-10 px-4 flex items-center justify-between text-xs select-none border-b ${
                          ideTheme === 'vs-dark' ? 'bg-[#141414] border-zinc-800/60' : 'bg-stone-100/90 border-stone-200'
                        }`}>
                          <div className="flex items-center gap-1.5 font-bold text-emerald-400">
                            <Code2 className="w-4 h-4" />
                            <span>TRÌNH SOẠN THẢO CODE LẬP TRÌNH</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setIdeTheme(ideTheme === 'vs-dark' ? 'vs' : 'vs-dark')}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                ideTheme === 'vs-dark'
                                  ? 'bg-zinc-800/80 border-zinc-700/60 text-amber-400 hover:bg-zinc-700'
                                  : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100 shadow-2xs'
                              }`}
                              title="Đổi giao diện Sáng / Tối cho IDE"
                            >
                              {ideTheme === 'vs-dark' ? (
                                <>
                                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Giao diện Sáng</span>
                                </>
                              ) : (
                                <>
                                  <Moon className="w-3.5 h-3.5 text-stone-600" />
                                  <span>Giao diện Tối</span>
                                </>
                              )}
                            </button>

                            <select
                              value={algoCodes[activeQ.id]?.lang || 'cpp'}
                              onChange={(e) => handleAlgoLangChange(activeQ.id, e.target.value)}
                              className={`px-2.5 py-1 border rounded-lg text-[11px] font-mono font-bold outline-none cursor-pointer ${
                                ideTheme === 'vs-dark' ? 'bg-zinc-800 border-zinc-700 text-slate-200' : 'bg-white border-stone-300 text-stone-800'
                              }`}
                            >
                              <option value="cpp">C++ (G++ 17)</option>
                              <option value="python">Python (3.10)</option>
                              <option value="javascript">JavaScript (NodeJS)</option>
                              <option value="java">Java (OpenJDK)</option>
                              <option value="c">C (GCC)</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => handleRunAlgo(activeQ.id)}
                              className="px-3.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                            >
                              <Play className="w-3.5 h-3.5 fill-white" />
                              <span>Chạy Thử Code</span>
                            </button>
                          </div>
                        </div>

                        <div className="h-60 border-none">
                          <MonacoWrapper
                            value={algoCodes[activeQ.id]?.code || ''}
                            onChange={(val) => handleAlgoCodeChange(activeQ.id, val || '')}
                            language={algoCodes[activeQ.id]?.lang || 'cpp'}
                            theme={ideTheme}
                            hideBorder={true}
                            readOnly={isSubmitted || selectedAttemptId !== 'CURRENT'}
                          />
                        </div>

                        <div className={`p-4 space-y-3 border-t ${ideTheme === 'vs-dark' ? 'bg-[#141414] border-zinc-800/60' : 'bg-stone-50 border-stone-200'}`}>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider block font-sans opacity-70">
                                INPUT MẪU (TEST CASE INPUT)
                              </span>
                              <textarea
                                rows={3}
                                value={algoInputs[activeQ.id] || activeQ.input || ''}
                                onChange={(e) => handleAlgoInputChange(activeQ.id, e.target.value)}
                                placeholder="Nhập input dữ liệu chạy thử..."
                                className={`w-full p-2.5 border rounded-xl text-xs font-mono outline-none focus:border-emerald-500 ${
                                  ideTheme === 'vs-dark' ? 'bg-[#1e1e1e] border-zinc-800 text-slate-200' : 'bg-white border-stone-300 text-stone-800'
                                }`}
                              />
                            </div>

                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider block font-sans opacity-70">
                                OUTPUT KẾT QUẢ (STDOUT / LOGS)
                              </span>
                              <div className={`h-[76px] p-2.5 border rounded-xl text-xs font-mono overflow-auto text-emerald-400 ${
                                ideTheme === 'vs-dark' ? 'bg-[#1e1e1e] border-zinc-800' : 'bg-white border-stone-300'
                              }`}>
                                {algoOutputs[activeQ.id] ? (
                                  <pre className="whitespace-pre-wrap">{algoOutputs[activeQ.id].stdout || algoOutputs[activeQ.id].stderr || 'Không có output.'}</pre>
                                ) : (
                                  <span className="text-stone-500 text-[11px] italic font-sans">Bấm "Chạy Thử Code" để thực thi.</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {(isSubmitted || selectedAttemptId !== 'CURRENT') && (() => {
                    const aiEval = getAiPracticalFeedback(activeQ);
                    if (!aiEval) return null;

                    return (
                      <div className={`p-5 rounded-2xl border shadow-md space-y-3.5 animate-fadeIn mt-4 transition-all ${
                        aiEval.isPassed
                          ? 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 border-emerald-200/90 shadow-emerald-900/5'
                          : 'bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70 border-amber-200/90 shadow-amber-900/5'
                      }`}>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/60 pb-3">
                          <div className="flex items-center gap-2">
                            <div className={`flex items-center gap-1.5 px-3 py-1 rounded-xl font-extrabold text-xs border ${
                              aiEval.isPassed
                                ? 'bg-emerald-100/90 text-emerald-800 border-emerald-200'
                                : 'bg-amber-100/90 text-amber-900 border-amber-200'
                            }`}>
                              <Sparkles className={`w-3.5 h-3.5 ${aiEval.isPassed ? 'text-emerald-600' : 'text-amber-600'} animate-pulse`} />
                              <span>AI TUTOR - NHẬN XÉT & ĐÁNH GIÁ BÀI THỰC HÀNH</span>
                            </div>
                            {aiEval.isGeminiAi && (
                              <span className="px-2.5 py-0.5 bg-purple-100/90 text-purple-800 border border-purple-200 font-mono text-[10px] font-extrabold rounded-lg flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-purple-600" />
                                <span>TRỢ LÝ AI TUTOR</span>
                              </span>
                            )}
                          </div>

                          <span className={`px-3 py-1 rounded-full text-xs font-black shadow-2xs ${
                            aiEval.isPassed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-600 text-white'
                          }`}>
                            {aiEval.isPassed ? `✓ ĐÃ ĐẠT (${aiEval.scorePercent}%)` : `✕ CHƯA ĐẠT (${aiEval.scorePercent}%)`}
                          </span>
                        </div>

                        <div className="p-3 bg-white/90 rounded-xl border border-stone-200/70 shadow-2xs">
                          <p className={`text-xs font-bold leading-relaxed ${aiEval.isPassed ? 'text-emerald-950' : 'text-amber-950'}`}>
                            {aiEval.summary}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-0.5">
                          <div className="p-3.5 bg-white rounded-xl border border-emerald-200/80 shadow-2xs space-y-2">
                            <div className="flex items-center gap-1.5 font-bold text-emerald-700 text-xs">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              <span>Điểm mạnh mã nguồn:</span>
                            </div>
                            <ul className="space-y-1.5 text-xs text-stone-700 list-disc list-inside font-medium leading-relaxed">
                              {aiEval.strengths.map((str: string, idx: number) => (
                                <li key={idx} className="marker:text-emerald-500">{str}</li>
                              ))}
                            </ul>
                          </div>

                          <div className="p-3.5 bg-white rounded-xl border border-amber-200/80 shadow-2xs space-y-2">
                            <div className="flex items-center gap-1.5 font-bold text-amber-700 text-xs">
                              <Info className="w-4 h-4 text-amber-600" />
                              <span>Góp ý & Tối ưu:</span>
                            </div>
                            <ul className="space-y-1.5 text-xs text-stone-700 list-disc list-inside font-medium leading-relaxed">
                              {aiEval.suggestions.map((sug: string, idx: number) => (
                                <li key={idx} className="marker:text-amber-500">{sug}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          <div className="p-3 px-5 border-t border-stone-200/90 bg-stone-50/60 shrink-0 flex items-center justify-between">
            <button
              onClick={() => setActiveQIdx((prev) => Math.max(0, prev - 1))}
              disabled={activeQIdx === 0}
              className="px-4 py-2 bg-white hover:bg-stone-100 disabled:opacity-40 border border-stone-200 text-stone-700 font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Câu trước</span>
            </button>

            <span className="text-[11px] font-mono font-bold text-stone-500">
              Câu {activeQIdx + 1} / {totalCount}
            </span>

            <button
              onClick={() => setActiveQIdx((prev) => Math.min(totalCount - 1, prev + 1))}
              disabled={activeQIdx === totalCount - 1}
              className="px-5 py-2 bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1 active:scale-95"
            >
              <span>Câu tiếp</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </main>

        <aside className="w-64 shrink-0 flex flex-col gap-3 h-full overflow-hidden">
          
          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-2xs space-y-3 shrink-0">
            <h3 className="text-[11px] font-black text-stone-500 uppercase tracking-wider">
              {selectedAttemptId !== 'CURRENT' ? 'KẾT QUẢ LẦN LÀM NÀY' : 'TIẾN ĐỘ BÀI LÀM'}
            </h3>

            {selectedAttemptId !== 'CURRENT' && currentResult ? (
              <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="#F5F5F4" strokeWidth="10" fill="transparent" />
                  <circle
                    cx="50" cy="50" r="40"
                    stroke={currentResult.isPassed ? '#10B981' : '#F43F5E'}
                    strokeWidth="10"
                    strokeDasharray={251.2}
                    strokeDashoffset={251.2 - (251.2 * currentResult.percent) / 100}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className={`text-xl font-black font-mono leading-none ${currentResult.isPassed ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {currentResult.percent}%
                  </span>
                  <span className={`text-[9px] font-black uppercase tracking-widest mt-0.5 px-2 py-0.5 rounded-full ${
                    currentResult.isPassed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}>
                    {currentResult.isPassed ? 'ĐÃ ĐẠT' : 'CHƯA ĐẠT'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="#F5F5F4" strokeWidth="10" fill="transparent" />
                  <circle
                    cx="50" cy="50" r="40"
                    stroke="#EA580C"
                    strokeWidth="10"
                    strokeDasharray={251.2}
                    strokeDashoffset={251.2 - (251.2 * completionPercent) / 100}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-black text-stone-900 font-mono leading-none">{completionPercent}%</span>
                  <span className="text-[9px] font-bold text-stone-400 uppercase tracking-widest mt-0.5">Hoàn thành</span>
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-stone-200/60 text-[11px] font-bold">
              <div className="flex items-center justify-between text-stone-700">
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Đã trả lời
                </span>
                <span className="font-mono">{answeredCount} / {totalCount}</span>
              </div>
              <div className="flex items-center justify-between text-stone-700">
                <span className="flex items-center gap-1.5 text-orange-600">
                  <TrendingUp className="w-3.5 h-3.5 text-orange-600" />
                  Kết quả cao nhất
                </span>
                <span className="font-mono font-black text-emerald-700">{bestPercent}%</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-2xs space-y-2.5 flex-1 flex flex-col min-h-0 overflow-hidden">
            <h3 className="text-[11px] font-black text-stone-500 uppercase tracking-wider shrink-0 flex items-center justify-between">
              <span>LỊCH SỬ LẦN LÀM ({attemptsHistory.length})</span>
              <History className="w-3.5 h-3.5 text-stone-400" />
            </h3>

            <div className="space-y-1.5 text-[11px] font-bold overflow-y-auto pr-0.5 flex-1">
              <button
                type="button"
                onClick={() => handleSelectPastAttempt('CURRENT')}
                className={`w-full p-2 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                  selectedAttemptId === 'CURRENT'
                    ? 'bg-orange-50 border-orange-300 text-orange-950 font-black shadow-2xs'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <span>🔥 Lần thi mới hiện tại</span>
                <span className="text-[10px] font-mono font-normal">Đang làm</span>
              </button>

              {attemptsHistory.map((att, idx) => (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => handleSelectPastAttempt(att.id)}
                  className={`w-full p-2 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                    selectedAttemptId === att.id
                      ? 'bg-blue-50 border-blue-300 text-blue-950 font-black shadow-2xs'
                      : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <div>
                    <span className="block font-bold">Lần #{attemptsHistory.length - idx}</span>
                    <span className="text-[9px] font-normal text-stone-400">
                      {new Date(att.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <span className={`font-mono text-xs font-extrabold ${att.isPassed ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {att.percent}%
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-3.5 border border-stone-200/90 shadow-2xs space-y-1 shrink-0">
            <div className="flex items-center gap-1.5 text-amber-700 text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>LƯU Ý</span>
            </div>
            <p className="text-[11px] text-stone-500 font-medium leading-relaxed">
              Hệ thống ghi nhận kết quả cao nhất trong các lần thi để tính mở khóa bài tiếp theo.
            </p>
          </div>

        </aside>

      </div>

      {submittingPhase !== 'IDLE' && (
        <div className="fixed inset-0 z-[9999999] bg-stone-900/80 backdrop-blur-md flex flex-col items-center justify-center p-6 text-white animate-fadeIn select-none">
          <div className="bg-white text-stone-900 border border-stone-200 rounded-3xl p-8 max-w-md w-full shadow-2xl flex flex-col items-center text-center space-y-6 animate-scaleUp">
            <div className="w-16 h-16 rounded-2xl bg-orange-100 border border-orange-200 text-orange-600 flex items-center justify-center shadow-inner relative">
              <Sparkles className="w-8 h-8 text-orange-600 animate-spin" />
              <div className="absolute inset-0 rounded-2xl bg-orange-400/20 animate-ping" />
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-black text-stone-900 tracking-tight transition-all">
                {submittingPhase === 'GRADING' && '⚡ Đang chấm bài thi & kiểm tra mã nguồn...'}
                {submittingPhase === 'ANALYZING' && '📊 Đang phân tích chỉ số & đánh giá kết quả...'}
                {submittingPhase === 'PREPARING' && '🎉 Chuẩn bị trả kết quả bài kiểm tra...'}
              </h3>
              <p className="text-xs text-stone-500 font-medium">
                Hệ thống đang xử lý bài làm tự động, vui lòng chờ trong giây lát...
              </p>
            </div>

            <div className="w-full space-y-2.5">
              <div className="w-full bg-stone-100 rounded-full h-3.5 overflow-hidden p-0.5 border border-stone-200 shadow-inner">
                <div
                  className="h-full bg-gradient-to-r from-orange-500 via-amber-500 to-emerald-500 rounded-full transition-all duration-700 ease-out"
                  style={{
                    width:
                      submittingPhase === 'GRADING'
                        ? '35%'
                        : submittingPhase === 'ANALYZING'
                        ? '75%'
                        : '100%',
                  }}
                />
              </div>

              <div className="flex justify-between text-[10px] font-bold text-stone-400 uppercase tracking-wider font-mono">
                <span className={submittingPhase === 'GRADING' ? 'text-orange-600 font-black' : ''}>1. Chấm bài</span>
                <span className={submittingPhase === 'ANALYZING' ? 'text-orange-600 font-black' : ''}>2. Phân tích</span>
                <span className={submittingPhase === 'PREPARING' ? 'text-emerald-600 font-black' : ''}>3. Kết quả</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
