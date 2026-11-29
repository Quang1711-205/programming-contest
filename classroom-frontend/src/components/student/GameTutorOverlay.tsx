import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  X,
  ChevronRight,
  ChevronLeft,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Maximize2,
  Bot,
  Terminal,
  HelpCircle,
  RotateCcw,
  Target,
  ShieldAlert,
  Info,
  Loader2,
  Clock,
} from 'lucide-react';
import { parseGradingLogs } from './StructuredFeedbackView';
import api from '../../services/api';

export interface GameTutorOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  submission: any;
  studentCode: string;
  language: string;
  problemTitle?: string;
  onSwitchToFullModal?: () => void;
  onHighlightLineInEditor?: (lineNumber: number) => void;
  onOpenScaffolding?: () => void;
  onOpenGroupAgent?: () => void;
  isGroupContext?: boolean;
  groupId?: string;
  problem?: any;
}

interface CodeErrorDiagnostic {
  errorLine: number;
  codeSnippet: string;
  whyFailed: string;
  howToFix: string;
  fixSnippet: string;
  improvementTip: string;
}

export const GameTutorOverlay: React.FC<GameTutorOverlayProps> = ({
  isOpen,
  onClose,
  submission,
  studentCode,
  language,
  problemTitle,
  onSwitchToFullModal,
  onHighlightLineInEditor,
  onOpenScaffolding,
  onOpenGroupAgent,
  isGroupContext,
  groupId,
  problem,
}) => {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [isPostSubmissionAiActive, setIsPostSubmissionAiActive] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const cached = sessionStorage.getItem('POST_SUBMISSION_AI_FEEDBACK_STATUS');
      if (cached !== null) {
        return cached === 'true';
      }
    }
    return true;
  });
  const [groupSkillsData, setGroupSkillsData] = useState<any>(null);
  const [skillsLoading, setSkillsLoading] = useState(false);

  const isFromGroup = Boolean(
    isGroupContext ||
    (typeof window !== 'undefined' && (
      window.location.search.includes('fromGroup=true') ||
      Boolean(new URLSearchParams(window.location.search).get('groupId')) ||
      window.location.pathname.includes('/groups')
    ))
  );

  const isFromProblems = Boolean(
    typeof window !== 'undefined' && (
      new URLSearchParams(window.location.search).get('from') === 'problems' ||
      (window.location.pathname.startsWith('/practice/') && !isFromGroup)
    )
  );

  const result = submission?.result || {};
  const score = result.score ?? 0;
  const verdict = (result.verdict || 'WA').toUpperCase();
  const isPassed = score === 100 || ['AC', 'ACCEPTED', 'PASSED'].includes(verdict);
  const logs = result.detailedLogs || '';
  const parsed = parseGradingLogs(submission || {});

  const effectiveGroupId = groupId || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('groupId') : null);
  const effectiveProblemId = submission?.problemId || submission?.problem?.id || problem?.id || (typeof window !== 'undefined' ? window.location.pathname.split('/').pop() : null);

  useEffect(() => {
    if (!isOpen || !isFromGroup) return;

    let isMounted = true;
    api.get(`/ai-tools/status?keys=POST_SUBMISSION_AI_FEEDBACK&t=${Date.now()}`)
      .then((res) => {
        if (!isMounted) return;
        if (res.data?.success && res.data?.statuses) {
          const isActive = res.data.statuses.POST_SUBMISSION_AI_FEEDBACK !== false;
          setIsPostSubmissionAiActive(isActive);
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('POST_SUBMISSION_AI_FEEDBACK_STATUS', String(isActive));
          }
        }
      })
      .catch((err) => {
        console.warn('Could not check POST_SUBMISSION_AI_FEEDBACK status:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, isFromGroup]);

  useEffect(() => {
    if (isOpen) {
      setActiveStep(1);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isFromGroup && !isPostSubmissionAiActive && activeStep > 2) {
      setActiveStep(1);
    }
  }, [isFromGroup, isPostSubmissionAiActive, activeStep]);

  useEffect(() => {
    if (!isOpen || !isFromGroup || !effectiveGroupId) return;

    let isMounted = true;

    if (result?.detailedLogs && result.detailedLogs.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
      try {
        const parts = result.detailedLogs.split('=== GROUP_SKILL_SNAPSHOT ===');
        const saved = JSON.parse(parts[1]?.trim() || '{}');
        if (saved && saved.skills && saved.skills.length > 0) {
          setGroupSkillsData(saved);
          setSkillsLoading(false);
          return;
        }
      } catch (e) {
        console.warn('Could not parse local GROUP_SKILL_SNAPSHOT:', e);
      }
    }

    setSkillsLoading(true);
    const subParam = submission?.id ? `&submissionId=${submission.id}` : '';

    api.get(`/groups/${effectiveGroupId}/student-skills?t=${Date.now()}${subParam}`)
      .then((res) => {
        if (!isMounted) return;
        if (res.data && res.data.skills) {
          setGroupSkillsData(res.data);
          if (submission?.result && !submission.result.detailedLogs?.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
            submission.result.detailedLogs = (submission.result.detailedLogs ? submission.result.detailedLogs + '\n\n' : '') + '=== GROUP_SKILL_SNAPSHOT ===\n' + JSON.stringify(res.data);
          }
        }
      })
      .catch((err) => {
        console.warn('Could not load student group skills in overlay:', err);
      })
      .finally(() => {
        if (isMounted) setSkillsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, isFromGroup, effectiveGroupId, submission?.id, result?.detailedLogs]);

  const matchedSkill = useMemo(() => {
    if (!groupSkillsData?.skills || groupSkillsData.skills.length === 0) return null;
    const skills = groupSkillsData.skills;

    if (effectiveProblemId) {
      const byProb = skills.find((s: any) => s.problemIds?.includes(effectiveProblemId));
      if (byProb) return byProb;
    }

    const probSubtopic = submission?.problem?.subtopic || problem?.subtopic || problemTitle || '';
    const probCategory = submission?.problem?.category || problem?.category || '';

    if (probSubtopic) {
      const bySub = skills.find((s: any) => s.subtopic?.toLowerCase() === probSubtopic.toLowerCase());
      if (bySub) return bySub;
    }

    if (probCategory) {
      const byCat = skills.find((s: any) => s.category?.toLowerCase() === probCategory.toLowerCase());
      if (byCat) return byCat;
    }

    return skills[0] || null;
  }, [groupSkillsData, effectiveProblemId, submission, problem, problemTitle]);

  const codeLines = (studentCode || '').split('\n');

  const parseAiFeedbackJson = (raw: string): any => {
    if (!raw) return null;
    let cleanJson = raw.trim();
    if (cleanJson.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
      cleanJson = cleanJson.split('=== GROUP_SKILL_SNAPSHOT ===')[0].trim();
    }
    if (cleanJson.startsWith('```')) {
      cleanJson = cleanJson.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?\s*```$/, '').trim();
    }
    const firstBrace = cleanJson.indexOf('{');
    const lastBrace = cleanJson.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      cleanJson = cleanJson.substring(firstBrace, lastBrace + 1).trim();
    }

    try {
      return JSON.parse(cleanJson);
    } catch (e1) {
      try {
        const sanitized = cleanJson.replace(/\\([^"\\\/bfnrtu])/g, '$1');
        return JSON.parse(sanitized);
      } catch (e2) {
        try {
          const sanitized2 = cleanJson.replace(/\\(?!["\\\/bfnrtu]|u[0-9a-fA-F]{4})/g, '\\\\');
          return JSON.parse(sanitized2);
        } catch (e3) {
          try {
            const overviewMatch = cleanJson.match(/"overview"\s*:\s*"((?:\\.|[^"\\])*)"/);
            const whyFailedMatch = cleanJson.match(/"whyFailed"\s*:\s*"((?:\\.|[^"\\])*)"/);
            const howToFixMatch = cleanJson.match(/"howToFix"\s*:\s*"((?:\\.|[^"\\])*)"/);
            const fixSnippetMatch = cleanJson.match(/"fixSnippet"\s*:\s*"((?:\\.|[^"\\])*)"/);
            const errorLineMatch = cleanJson.match(/"errorLine"\s*:\s*(\d+)/);

            const strengthsMatch = cleanJson.match(/"strengths"\s*:\s*\[([\s\S]*?)\]/);
            let strengths: string[] = [];
            if (strengthsMatch) {
              strengths = Array.from(strengthsMatch[1].matchAll(/"((?:\\.|[^"\\])*)"/g)).map((m) => m[1]);
            }

            const improvementsMatch = cleanJson.match(/"improvements"\s*:\s*\[([\s\S]*?)\]/);
            let improvements: string[] = [];
            if (improvementsMatch) {
              improvements = Array.from(improvementsMatch[1].matchAll(/"((?:\\.|[^"\\])*)"/g)).map((m) => m[1]);
            }

            if (overviewMatch || whyFailedMatch || howToFixMatch || strengths.length > 0 || improvements.length > 0) {
              return {
                errorLine: errorLineMatch ? parseInt(errorLineMatch[1], 10) : undefined,
                overview: overviewMatch ? overviewMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : undefined,
                whyFailed: whyFailedMatch ? whyFailedMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : undefined,
                howToFix: howToFixMatch ? howToFixMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : undefined,
                fixSnippet: fixSnippetMatch ? fixSnippetMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : undefined,
                strengths: strengths.map((s) => s.replace(/\\n/g, '\n').replace(/\\"/g, '"')),
                improvements: improvements.map((s) => s.replace(/\\n/g, '\n').replace(/\\"/g, '"')),
              };
            }
          } catch (e4) {
            console.error('All JSON parsing attempts failed in GameTutorOverlay:', e4);
          }
          return null;
        }
      }
    }
  };

  let aiFeedback: any = null;
  if (result?.detailedLogs && result.detailedLogs.includes('=== AI_FEEDBACK ===')) {
    try {
      const parts = result.detailedLogs.split('=== AI_FEEDBACK ===');
      aiFeedback = parseAiFeedbackJson(parts[1] || '');
    } catch (e) {
      console.error('Failed to parse AI feedback in GameTutorOverlay:', e);
    }
  }

  const analyzeCodeDiagnostics = (): CodeErrorDiagnostic => {
    let errorLine = 1;
    let codeSnippet = '';
    let whyFailed = '';
    let howToFix = '';
    let fixSnippet = '';
    let improvementTip = '';

    if (aiFeedback?.errorLine && typeof aiFeedback.errorLine === 'number') {
      const parsedAiLine = Math.floor(aiFeedback.errorLine);
      if (parsedAiLine >= 1 && parsedAiLine <= codeLines.length) {
        errorLine = parsedAiLine;
      }
    }

    if (errorLine === 1) {
      const lineMatch = logs.match(/(?:line|:\s*)(\d+)(?::\d+)?(?::\s*error|:\s*warning)?/i);
      if (lineMatch) {
        const parsedLine = parseInt(lineMatch[1], 10);
        if (!isNaN(parsedLine) && parsedLine <= codeLines.length) {
          errorLine = Math.max(1, parsedLine);
        }
      }
    }

    if (errorLine === 1 && !isPassed) {
      const firstLineTrim = (codeLines[0] || '').trim();
      if (firstLineTrim.startsWith('#include') || firstLineTrim.startsWith('//') || firstLineTrim.startsWith('/*')) {
        const outputLineIdx = codeLines.findIndex((l) =>
          /cout\s*<<|printf\s*\(|print\s*\(|console\.log|System\.out|return\s+/i.test(l),
        );
        if (outputLineIdx !== -1) {
          errorLine = outputLineIdx + 1;
        } else {
          const mainLineIdx = codeLines.findIndex((l) => /main\s*\(/i.test(l));
          if (mainLineIdx !== -1 && mainLineIdx + 1 < codeLines.length) {
            errorLine = mainLineIdx + 2;
          }
        }
      }
    }

    const hasAiWhy = Boolean(aiFeedback?.whyFailed && typeof aiFeedback.whyFailed === 'string' && aiFeedback.whyFailed.trim());
    const hasAiFix = Boolean(aiFeedback?.howToFix && typeof aiFeedback.howToFix === 'string' && aiFeedback.howToFix.trim());
    const hasAiOverview = Boolean(aiFeedback?.overview && typeof aiFeedback.overview === 'string' && aiFeedback.overview.trim());

    if (hasAiWhy) {
      whyFailed = aiFeedback.whyFailed.trim();
    } else if (hasAiOverview) {
      whyFailed = aiFeedback.overview.trim();
    }

    if (hasAiFix) {
      howToFix = aiFeedback.howToFix.trim();
    } else if (hasAiOverview && !whyFailed.includes(aiFeedback.overview)) {
      howToFix = aiFeedback.overview.trim();
    }

    if (aiFeedback?.fixSnippet && typeof aiFeedback.fixSnippet === 'string') {
      fixSnippet = aiFeedback.fixSnippet.trim();
    }

    if (aiFeedback?.improvements) {
      if (Array.isArray(aiFeedback.improvements) && aiFeedback.improvements.length > 0) {
        improvementTip = aiFeedback.improvements.join(' • ');
      } else if (typeof aiFeedback.improvements === 'string' && aiFeedback.improvements.trim()) {
        improvementTip = aiFeedback.improvements.trim();
      }
    }

    if (verdict === 'CE' || logs.includes('Compilation Error') || logs.includes('error:')) {
      if (!whyFailed) {
        whyFailed = `🎯 KỲ VỌNG: Mã nguồn biên dịch thành công mà không phát sinh lỗi cú pháp.\n⚠️ THỰC TẾ: Chương trình gặp lỗi biên dịch (Compilation Error) tại dòng ${errorLine}.\n❌ NGUYÊN NHÂN: Trình biên dịch báo lỗi tại câu lệnh \`${codeLines[errorLine - 1]?.trim() || ''}\`. Vui lòng rà soát lại cú pháp.`;
      }
      if (!howToFix) {
        howToFix = `Rà soát các cú pháp khai báo biến, thư viện và mở/đóng ngoặc tại dòng ${errorLine}.`;
      }
      if (!fixSnippet) {
        fixSnippet = codeLines[errorLine - 1] || '// Kiểm tra cú pháp';
      }
      if (!improvementTip) {
        improvementTip = 'Đọc kỹ thông báo lỗi chi tiết của Trình biên dịch trong bảng điều khiển bên dưới.';
      }
    } else if (verdict === 'WA' || verdict === 'WRONG_ANSWER' || score < 100) {
      const faultyLineStr = codeLines[errorLine - 1]?.trim() || '';
      const matchStr = faultyLineStr.match(/cout\s*<<\s*["']([^"']*)["']|printf\s*\(\s*["']([^"']*)["']|print\s*\(\s*["']([^"']*)["']|console\.log\s*\(\s*["']([^"']*)["']/i);

      const actualDisplay = matchStr
        ? `"${matchStr[1] || matchStr[2] || matchStr[3] || matchStr[4]}"`
        : `Kết quả tính toán từ câu lệnh \`${faultyLineStr}\``;

      const expectedStr = (problemTitle && /hello\s*world/i.test(problemTitle))
        ? '"Hello, World!"'
        : `Đáp án mẫu chuẩn của bài toán "${problemTitle || 'thực hành'}"`;

      if (!whyFailed) {
        whyFailed = `🎯 ĐẦU RA KỲ VỌNG (EXPECTED):\n${expectedStr}\n⚠️ ĐẦU RA THỰC TẾ (ACTUAL):\n${actualDisplay}\n❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI:\nCâu lệnh tại dòng ${errorLine} (\`${faultyLineStr}\`) đang xử lý kết quả cho ra giá trị chưa trùng khớp với đáp án mẫu của đề bài. Vui lòng kiểm tra lại phép tính toán và các biến đầu vào.`;
      }
      if (!howToFix) {
        howToFix = `- Bước 1 (Lý thuyết): Kiểm tra lại cú pháp và phép toán lập trình tại dòng ${errorLine}.\n- Bước 2 (Chỉ dẫn): So sánh câu lệnh \`${faultyLineStr}\` với bài toán **"${problemTitle || 'thực hành'}"** để điều chỉnh phép tính/từ ngữ đúng.\n- Bước 3 (Kiểm tra): Bấm Chạy thử để xác nhận kết quả.`;
      }
      if (!improvementTip) {
        improvementTip = 'Chạy thử với Custom Input ở bảng điều khiển bên dưới trước khi bấm Nộp bài.';
      }
    } else if (verdict === 'TLE') {
      if (!whyFailed) {
        whyFailed = `🎯 ĐẦU RA KỲ VỌNG (EXPECTED):\nChương trình thực thi hoàn tất trong giới hạn thời gian.\n⚠️ ĐẦU RA THỰC TẾ (ACTUAL):\nVượt quá giới hạn thời gian thực thi (Time Limit Exceeded).\n❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI:\nThuật toán có độ phức tạp quá cao hoặc lặp vô tận tại dòng ${errorLine}.`;
      }
      if (!howToFix) {
        howToFix = 'Tối ưu lại thuật toán và kiểm tra điều kiện dừng của các vòng lặp.';
      }
      if (!fixSnippet) {
        fixSnippet = '// Cập nhật điều kiện dừng vòng lặp';
      }
      if (!improvementTip) {
        improvementTip = 'Giảm độ phức tạp thuật toán để đáp ứng giới hạn thời gian thực thi.';
      }
    } else {
      if (!whyFailed) {
        whyFailed = 'Bài làm của bạn đã chính xác 100% và vượt qua toàn bộ Testcases của đề bài!';
      }
      if (!howToFix) {
        howToFix = 'Tiếp tục duy trì phong độ và thử sức với các bài tập tiếp theo!';
      }
      if (!fixSnippet) {
        fixSnippet = '// Code của bạn đã chuẩn tối ưu!';
      }
      if (!improvementTip) {
        improvementTip = (language === 'cpp' || language === 'c++')
          ? 'Tối ưu tốc độ I/O bằng cách thêm ios_base::sync_with_stdio(false); cin.tie(NULL); ở đầu hàm main().'
          : 'Sử dụng các cấu trúc dữ liệu và kiểu dữ liệu phù hợp để tối ưu bộ nhớ.';
      }
    }

    errorLine = Math.min(Math.max(1, errorLine), Math.max(1, codeLines.length));
    codeSnippet = codeLines[errorLine - 1] || studentCode.slice(0, 50) || '';

    return {
      errorLine,
      codeSnippet: codeSnippet.trim(),
      whyFailed,
      howToFix,
      fixSnippet,
      improvementTip,
    };
  };

  const diag = analyzeCodeDiagnostics();

  const getImprovementItems = (): string[] => {
    if (aiFeedback?.improvements) {
      if (Array.isArray(aiFeedback.improvements) && aiFeedback.improvements.length > 0) {
        return aiFeedback.improvements.flatMap((item: any) =>
          typeof item === 'string' ? item.split(/\s*•\s*/).filter(Boolean) : []
        );
      }
      if (typeof aiFeedback.improvements === 'string' && aiFeedback.improvements.trim()) {
        return aiFeedback.improvements.split(/\s*•\s*|\n+/).map((s: string) => s.trim()).filter(Boolean);
      }
    }
    if (diag.improvementTip) {
      return diag.improvementTip
        .split(/\s*•\s*|\n+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return [];
  };

  const improvementItems = getImprovementItems();

  const getAdvancedOverviewItems = (): string[] => {
    const rawText = aiFeedback?.overview || '';
    if (!rawText.trim()) {
      return [
        'Bạn đã làm rất tốt! Hãy tiếp tục duy trì phong độ và thử sức với các bài tập có độ phức tạp cao hơn hoặc tối ưu thời gian thực thi bằng các kỹ thuật thuật toán nâng cao.',
      ];
    }

    let text = rawText.trim();
    text = text.replace(/^[-*•]\s*/, '');

    const items = text
      .split(/(?:\r?\n+|(?:^|\s+)[-•*]\s+)/)
      .map((s: string) => s.trim())
      .filter(Boolean);

    return items.length > 0 ? items : [rawText.trim()];
  };

  const advancedOverviewItems = getAdvancedOverviewItems();

  const formatCodeInText = (text: string): string => {
    let formatted = text.trim();
    if (!formatted.includes('`')) {
      formatted = formatted.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*\(\))/g, '`$1`');
      formatted = formatted.replace(/(?<![`\w])([a-zA-Z_][a-zA-Z0-9_]*\(\))/g, '`$1`');
      formatted = formatted.replace(/(?<=(?:kiểu dữ liệu|kiểu|lớp|đối tượng)\s+)\b(int|long|double|float|char|boolean|String|Scanner|vector|long long)\b/gi, '`$1`');
      formatted = formatted.replace(/(?<=(?:thay vì|hoặc|sang)\s+)\b(int|long|double|float|char|boolean|String|Scanner|vector|long long)\b/gi, '`$1`');
      formatted = formatted.replace(/\((try-catch)\)/gi, '(`$1`)');
    }
    return formatted;
  };

  const triggerLineHighlight = (lineNum: number) => {
    if (onHighlightLineInEditor) {
      onHighlightLineInEditor(lineNum);
    }
  };

  const renderCleanInlineTokens = (text: string, customCodeStyle?: string) => {
    if (!text) return null;

    const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|'[^'\n]+')/g);

    return tokens.map((token, tIdx) => {
      if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        const boldContent = token.slice(2, -2);
        return (
          <strong key={tIdx} className="font-extrabold text-stone-950">
            {boldContent}
          </strong>
        );
      }
      if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
        const codeContent = token.slice(1, -1);
        return (
          <code
            key={tIdx}
            className={
              customCodeStyle ||
              'mx-1 px-1.5 py-0.5 bg-emerald-100/90 text-emerald-950 font-mono text-[11px] font-bold rounded-md border border-emerald-300/80 inline-block shadow-2xs'
            }
          >
            {codeContent}
          </code>
        );
      }
      if (token.startsWith("'") && token.endsWith("'") && token.length > 2) {
        const codeContent = token.slice(1, -1);
        return (
          <code
            key={tIdx}
            className={
              customCodeStyle ||
              'mx-1 px-1.5 py-0.5 bg-emerald-100/90 text-emerald-950 font-mono text-[11px] font-bold rounded-md border border-emerald-300/80 inline-block shadow-2xs'
            }
          >
            {codeContent}
          </code>
        );
      }
      return token;
    });
  };

  const renderOverviewItemCard = (itemText: string, idx: number) => {
    const colonMatch = itemText.match(/^([^:\n]{3,80}):\s*([\s\S]*)$/);

    if (colonMatch) {
      const labelPart = colonMatch[1].trim();
      const contentPart = colonMatch[2].trim();

      return (
        <div
          key={idx}
          className="p-3 bg-white border border-emerald-200/90 rounded-xl text-[11.5px] text-stone-850 font-medium leading-relaxed flex items-start gap-2.5 shadow-2xs hover:border-emerald-300 transition-colors"
        >
          <span className="w-5 h-5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-black flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
            {idx + 1}
          </span>
          <div className="flex-1 text-stone-850 leading-relaxed font-sans">
            <span className="font-extrabold text-stone-950 block mb-0.5">
              {renderCleanInlineTokens(labelPart)}:
            </span>
            <div className="text-stone-750 font-medium">
              {renderCleanInlineTokens(contentPart)}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        key={idx}
        className="p-3 bg-white border border-emerald-200/90 rounded-xl text-[11.5px] text-stone-850 font-medium leading-relaxed flex items-start gap-2.5 shadow-2xs hover:border-emerald-300 transition-colors"
      >
        <span className="w-5 h-5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10.5px] font-black flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
          {idx + 1}
        </span>
        <div className="flex-1 text-stone-850 leading-relaxed font-sans">
          {renderCleanInlineTokens(itemText)}
        </div>
      </div>
    );
  };

  const renderGptFormattedText = (text: string, customCodeStyle?: string) => {
    if (!text) return null;

    const rawLines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);

    return (
      <div className="space-y-2 font-sans text-[11.5px] text-stone-850 leading-relaxed text-left">
        {rawLines.map((line, idx) => {
          const isBullet = /^[-*•]\s*/.test(line);
          const isNumbered = /^\d+[\.\)]\s*/.test(line);
          const cleanLine = line.replace(/^([-*•]|\d+[\.\)])\s*/, '');
          const numMatch = line.match(/^(\d+)[\.\)]\s*/);

          const tokens = cleanLine.split(/(`[^`]+`|\*\*[^*]+\*\*|'[^'\n]+')/g);

          const renderedTokens = tokens.map((token, tIdx) => {
            if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
              const codeContent = token.slice(1, -1);
              return (
                <code
                  key={tIdx}
                  className={
                    customCodeStyle ||
                    'mx-1 px-1.5 py-0.5 bg-stone-200/90 text-rose-800 font-mono text-[11px] font-bold rounded-md border border-stone-300/80 inline-block shadow-2xs'
                  }
                >
                  {codeContent}
                </code>
              );
            }
            if (token.startsWith("'") && token.endsWith("'") && token.length > 2) {
              const codeContent = token.slice(1, -1);
              return (
                <code
                  key={tIdx}
                  className={
                    customCodeStyle ||
                    'mx-1 px-1.5 py-0.5 bg-stone-200/90 text-rose-800 font-mono text-[11px] font-bold rounded-md border border-stone-300/80 inline-block shadow-2xs'
                  }
                >
                  {codeContent}
                </code>
              );
            }
            if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
              const boldContent = token.slice(2, -2);
              return (
                <strong key={tIdx} className="font-extrabold text-stone-950">
                  {boldContent}
                </strong>
              );
            }
            return token;
          });

          if (isBullet || isNumbered) {
            return (
              <div key={idx} className="flex items-start gap-2 bg-white/80 p-2 rounded-xl border border-stone-200/70 shadow-2xs">
                {isNumbered ? (
                  <span className="w-4 h-4 rounded-full bg-orange-500 text-white font-mono text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                    {numMatch ? numMatch[1] : idx + 1}
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-2 shrink-0" />
                )}
                <div className="flex-1 font-medium leading-relaxed">{renderedTokens}</div>
              </div>
            );
          }

          return (
            <p key={idx} className="m-0 leading-relaxed font-medium">
              {renderedTokens}
            </p>
          );
        })}
      </div>
    );
  };

  const renderFormattedWhyFailed = (text: string) => {
    if (!text) return null;

    const hasStructuredMarkers = /🎯|⚠️|❌|KỲ VỌNG:|THỰC TẾ:|NGUYÊN NHÂN:/i.test(text);

    if (hasStructuredMarkers) {
      let expectedText = '';
      let actualText = '';
      let reasonText = '';

      const expMatch = text.match(/(?:🎯|KỲ VỌNG:)([\s\S]*?)(?=(?:⚠️|THỰC TẾ:|❌|NGUYÊN NHÂN:|$))/i);
      if (expMatch) expectedText = expMatch[1].trim().replace(/^ĐẦU RA KỲ VỌNG\s*\(EXPECTED\)\s*:?/i, '').trim();

      const actMatch = text.match(/(?:⚠️|THỰC TẾ:)([\s\S]*?)(?=(?:❌|NGUYÊN NHÂN:|$))/i);
      if (actMatch) actualText = actMatch[1].trim().replace(/^ĐẦU RA THỰC TẾ\s*\(ACTUAL\)\s*:?/i, '').trim();

      const reaMatch = text.match(/(?:❌|NGUYÊN NHÂN:)([\s\S]*?)$/i);
      if (reaMatch) reasonText = reaMatch[1].trim().replace(/^NGUYÊN NHÂN CHI TIẾT BỊ SAI\s*:?/i, '').trim();

      return (
        <div className="space-y-2.5 font-sans">
          {expectedText && (
            <div className="p-3 bg-emerald-50/90 border border-emerald-200/90 rounded-xl space-y-1 text-left">
              <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                🎯 ĐẦU RA KỲ VỌNG (EXPECTED):
              </span>
              <p className="text-[11.5px] text-emerald-950 font-semibold font-mono whitespace-pre-wrap leading-relaxed">
                {expectedText}
              </p>
            </div>
          )}

          {actualText && (
            <div className="p-3 bg-rose-50/90 border border-rose-200/90 rounded-xl space-y-1 text-left">
              <span className="text-[10px] font-black text-rose-800 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                ⚠️ ĐẦU RA THỰC TẾ (ACTUAL):
              </span>
              <p className="text-[11.5px] text-rose-950 font-semibold font-mono whitespace-pre-wrap leading-relaxed">
                {actualText}
              </p>
            </div>
          )}

          {reasonText && (
            <div className="p-3 bg-amber-50/90 border border-amber-250 rounded-xl space-y-1 text-left">
              <span className="text-[10px] font-black text-amber-800 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                ❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI:
              </span>
              {renderGptFormattedText(
                reasonText,
                'mx-1 px-1.5 py-0.5 bg-amber-200/90 text-amber-950 font-mono text-[11px] font-bold rounded-md border border-amber-300/90 inline-block shadow-2xs'
              )}
            </div>
          )}
        </div>
      );
    }

    const splitLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    if (splitLines.length > 1) {
      return (
        <ul className="space-y-2 font-sans pl-0 list-none text-left">
          {splitLines.map((line, idx) => (
            <li key={idx} className="p-2.5 bg-stone-100/90 border border-stone-200/80 rounded-xl text-[11.5px] text-stone-850 font-medium leading-relaxed flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-1.5 shrink-0" />
              <span>{line.replace(/^[-*•]\s*/, '')}</span>
            </li>
          ))}
        </ul>
      );
    }

    return (
      <div className="p-3 bg-stone-100/90 border border-stone-200 rounded-xl text-[11.5px] text-stone-850 font-medium leading-relaxed font-sans text-left">
        {text}
      </div>
    );
  };

  if (!isOpen || !submission) return null;

  return (
    <div className="fixed inset-0 z-[200] pointer-events-none flex items-end md:items-center justify-center md:justify-start p-4 md:pl-8 font-sans text-left animate-fadeIn">

      <div
        className="fixed inset-0 pointer-events-auto transition-opacity duration-300 z-[150]"
        onClick={onClose}
      />

      <div className="relative pointer-events-auto w-full md:w-[470px] h-[600px] max-h-[88vh] bg-white border border-stone-200 rounded-3xl text-stone-900 shadow-2xl animate-slideUp z-[210] flex flex-col">

        <div className="hidden md:block absolute top-14 -right-[18px] w-0 h-0 border-t-[14px] border-t-transparent border-b-[14px] border-b-transparent border-l-[18px] border-l-stone-300 z-[250]" />
        <div className="hidden md:block absolute top-[58px] -right-[14px] w-0 h-0 border-t-[12px] border-t-transparent border-b-[12px] border-b-transparent border-l-[16px] border-l-white z-[251]" />

        <div className="p-5 flex-1 min-h-0 flex flex-col justify-between overflow-hidden rounded-3xl space-y-3">

          <div className="flex items-center justify-between border-b border-stone-200/90 pb-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-orange-500 flex items-center justify-center text-white font-bold shadow-md shadow-orange-500/20 shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-black text-stone-950 uppercase tracking-wider font-sans">
                    {isFromGroup && !isPostSubmissionAiActive ? 'Kết quả bài làm' : 'Kết quả bài làm'}
                  </h3>
                </div>
                <p className="text-[11px] text-stone-500 font-semibold truncate max-w-[260px]">
                  {isFromGroup && !isPostSubmissionAiActive
                    ? 'Kết quả chấm & Đánh giá kỹ năng'
                    : (problemTitle || 'Phân tích bài làm & chỉ dẫn sửa lỗi')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {!isFromGroup && !isFromProblems && onOpenScaffolding && (
                <button
                  type="button"
                  onClick={onOpenScaffolding}
                  className="p-1.5 text-orange-500 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center active:scale-90"
                  title="Mở Can thiệp Sư phạm AI (CodeAdapt Pedagogical Agent)"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
              )}

              {!isFromGroup && !isFromProblems && onSwitchToFullModal && (
                <button
                  type="button"
                  onClick={onSwitchToFullModal}
                  className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors text-[10.5px] font-bold flex items-center gap-1 border-none bg-transparent cursor-pointer"
                  title="Xem Bảng Kết Quả Đầy Đủ"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors border-none bg-transparent cursor-pointer"
                title="Đóng Hướng Dẫn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className={`grid ${isFromGroup
            ? (!isPostSubmissionAiActive ? 'grid-cols-2' : (isPassed ? 'grid-cols-3' : 'grid-cols-4'))
            : (isPassed ? 'grid-cols-2' : 'grid-cols-3')
            } gap-1 bg-stone-100 p-1 rounded-2xl border border-stone-200/80 text-[10.5px] font-bold select-none shrink-0`}>
            {isFromGroup && !isPostSubmissionAiActive ? (
              <>
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className={`py-1.5 px-1 rounded-xl transition-all border-none cursor-pointer flex items-center justify-center gap-1 ${activeStep === 1
                    ? 'bg-orange-500 text-white font-extrabold shadow-sm'
                    : 'text-stone-600 hover:text-stone-900 bg-transparent'
                    }`}
                >
                  <span>1. Kết quả</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveStep(2)}
                  className={`py-1.5 px-1 rounded-xl transition-all border-none cursor-pointer flex items-center justify-center gap-1 ${activeStep === 2
                    ? 'bg-orange-500 text-white font-extrabold shadow-sm'
                    : 'text-stone-600 hover:text-stone-900 bg-transparent'
                    }`}
                >
                  <span>2. Kỹ năng</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className={`py-1.5 px-1 rounded-xl transition-all border-none cursor-pointer flex items-center justify-center gap-1 ${activeStep === 1
                    ? 'bg-orange-500 text-white font-extrabold shadow-sm'
                    : 'text-stone-600 hover:text-stone-900 bg-transparent'
                    }`}
                >
                  <span>1. Kết quả</span>
                </button>

                {!isPassed && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveStep(2);
                      triggerLineHighlight(diag.errorLine);
                    }}
                    className={`py-1.5 px-1 rounded-xl transition-all border-none cursor-pointer flex items-center justify-center gap-1 ${activeStep === 2
                      ? 'bg-orange-500 text-white font-extrabold shadow-sm'
                      : 'text-stone-600 hover:text-stone-900 bg-transparent'
                      }`}
                  >
                    <span>2. Chẩn đoán</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setActiveStep(isPassed ? 2 : 3);
                    if (!isPassed) triggerLineHighlight(diag.errorLine);
                  }}
                  className={`py-1.5 px-1 rounded-xl transition-all border-none cursor-pointer flex items-center justify-center gap-1 ${(isPassed ? activeStep === 2 : activeStep === 3)
                    ? 'bg-orange-500 text-white font-extrabold shadow-sm'
                    : 'text-stone-600 hover:text-stone-900 bg-transparent'
                    }`}
                >
                  <span>{isPassed ? '2. Lời khuyên' : '3. Cách sửa'}</span>
                </button>

                {isFromGroup && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveStep(isPassed ? 3 : 4);
                    }}
                    className={`py-1.5 px-1 rounded-xl transition-all border-none cursor-pointer flex items-center justify-center gap-1 ${(isPassed ? activeStep === 3 : activeStep === 4)
                      ? 'bg-orange-500 text-white font-extrabold shadow-sm'
                      : 'text-stone-600 hover:text-stone-900 bg-transparent'
                      }`}
                  >
                    <span>{isPassed ? '3. Kỹ năng' : '4. Kỹ năng'}</span>
                  </button>
                )}
              </>
            )}
          </div>

          {activeStep === 1 && (
            <div className="h-full flex-1 min-h-0 flex flex-col justify-between animate-fadeIn text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                <div className={`p-4 rounded-2xl border flex items-center justify-between shrink-0 ${isPassed
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-950'
                  }`}>
                  <div className="flex items-center gap-3">
                    {isPassed ? (
                      <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-8 h-8 text-rose-600 shrink-0" />
                    )}
                    <div>
                      <h4 className="font-extrabold text-xs uppercase tracking-wide text-stone-900 font-sans">
                        {isPassed ? 'ACCEPTED (CHẤP NHẬN BÀI)' : `KẾT QUẢ: ${verdict}`}
                      </h4>
                      <p className="text-[11px] text-stone-600 font-medium">
                        {isPassed ? 'Bài làm chính xác 100%' : 'Chương trình cần chỉnh sửa để đạt điểm'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right font-mono">
                    <span className="text-2xl font-black text-orange-600 block">{score}</span>
                    <span className="text-[10px] text-stone-500 uppercase font-bold">/ 100 điểm</span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1 p-2 bg-stone-100/90 border border-stone-200/90 rounded-xl text-center font-sans shadow-2xs shrink-0 select-none">
                  <div className="p-0.5 min-w-0">
                    <span className="text-[8.5px] text-stone-500 font-bold uppercase block truncate">Thời gian</span>
                    <span className="text-[11px] font-black text-stone-800 font-mono block truncate" title="Thời gian chấm">
                      {parsed.totalTime || '0,000s'}
                    </span>
                  </div>
                  <div className="p-0.5 border-l border-stone-200 min-w-0">
                    <span className="text-[8.5px] text-stone-500 font-bold uppercase block truncate">Lâu nhất</span>
                    <span className="text-[11px] font-black text-stone-800 font-mono block truncate" title="Test case chạy lâu nhất">
                      {parsed.maxTime || '0,000s'}
                    </span>
                  </div>
                  <div className="p-0.5 border-l border-stone-200 min-w-0">
                    <span className="text-[8.5px] text-stone-500 font-bold uppercase block truncate">Bộ nhớ</span>
                    <span className="text-[11px] font-black text-stone-800 font-mono block truncate" title="Bộ nhớ tối đa">
                      {parsed.maxMemory || '0 MB'}
                    </span>
                  </div>
                  <div className="p-0.5 border-l border-stone-200 min-w-0">
                    <span className="text-[8.5px] text-stone-500 font-bold uppercase block truncate">Test case</span>
                    <span className="text-[11px] font-black text-orange-600 font-mono block truncate" title="Kết quả Test case">
                      {result.totalCases ? `${result.passedCases ?? 0}/${result.totalCases}` : (parsed.testCases.length > 0 ? `${parsed.testCases.filter(t => t.isAC).length}/${parsed.testCases.length}` : (score === 100 ? 'Đạt' : '0 test'))}
                    </span>
                  </div>
                </div>

                {parsed.testCases.length > 0 && (
                  <div className="bg-white border border-stone-200/90 rounded-2xl p-2.5 space-y-1.5 shadow-2xs text-left shrink-0">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-600 flex items-center gap-1.5 font-sans">
                        <Terminal className="w-3.5 h-3.5 text-orange-500" />
                        Chi tiết từng Test Case ({parsed.testCases.filter(t => t.isAC).length}/{parsed.testCases.length} AC)
                      </span>
                      <span className="text-[9.5px] font-mono font-bold text-stone-500">
                        {parsed.maxTime && `Lâu nhất: ${parsed.maxTime}`}
                      </span>
                    </div>

                    <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                      {parsed.testCases.map((tc) => (
                        <div
                          key={tc.num}
                          className={`flex items-center justify-between p-1.5 px-2.5 rounded-xl border text-[10.5px] transition-all ${tc.isAC
                            ? 'bg-emerald-50/40 border-emerald-200/80 text-emerald-900'
                            : 'bg-rose-50/40 border-rose-200/80 text-rose-900'
                            }`}
                        >
                          <div className="flex items-center gap-1.5 font-bold min-w-0">
                            {tc.isAC ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            )}
                            <span className="text-stone-850 font-mono text-[11px]">Test #{tc.num}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-extrabold uppercase font-sans ${tc.isAC ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                              }`}>
                              {tc.isAC ? 'AC' : (tc.verdict.includes('TLE') ? 'TLE' : tc.verdict.includes('MLE') ? 'MLE' : 'WA')}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-stone-600 shrink-0">
                            {tc.time && (
                              <span className="bg-stone-100/90 px-1.5 py-0.5 rounded text-stone-700">
                                ⏱️ {tc.time}
                              </span>
                            )}
                            {tc.memory && (
                              <span className="bg-stone-100/90 px-1.5 py-0.5 rounded text-stone-700">
                                💾 {tc.memory}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(!isFromGroup || isPostSubmissionAiActive) && (
                  <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2 text-left font-sans shadow-2xs">
                    <span className="text-[10.5px] font-extrabold text-orange-700 uppercase tracking-wider flex items-center gap-1.5 font-sans sticky top-0 bg-stone-50 py-0.5">
                      <Lightbulb className="w-3.5 h-3.5 text-orange-500" /> 💡 TỔNG QUAN PHÂN TÍCH:
                    </span>
                    {renderGptFormattedText(
                      aiFeedback?.overview || (
                        !isPassed
                          ? `Bài làm chưa đạt kết quả tối đa cho bài toán "${problemTitle || 'thực hành'}". Đã phát hiện sự khác biệt giữa kết quả xuất ra từ câu lệnh ở dòng ${diag.errorLine} (\`${diag.codeSnippet}\`) và đáp án chuẩn mẫu của đề bài. Vui lòng rà soát lại chính xác từng từ ngữ, khoảng trắng và dấu xuống dòng.`
                          : 'Mã nguồn của bạn đã tuân thủ đúng định dạng và giải quyết bài toán với độ phức tạp tối ưu. Không phát sinh lỗi cú pháp hay lỗi logic nào.'
                      )
                    )}

                    {aiFeedback?.strengths && Array.isArray(aiFeedback.strengths) && aiFeedback.strengths.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-stone-200/60 space-y-1">
                        <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider block font-sans">
                          ✨ Điểm đã hoàn thành tốt:
                        </span>
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-stone-700 font-medium">
                          {aiFeedback.strengths.map((str: string, sIdx: number) => (
                            <li key={sIdx}>{str}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 shrink-0 border-t border-stone-100 flex items-center justify-between gap-2.5">
                {isFromGroup && onOpenGroupAgent && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenGroupAgent();
                    }}
                    className="flex-1 py-2.5 px-3 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white font-extrabold rounded-xl shadow-md shadow-violet-500/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none active:scale-95 text-xs whitespace-nowrap"
                  >
                    <span>Hướng dẫn chi tiết</span>
                  </button>
                )}
                {isFromGroup && !isPostSubmissionAiActive ? (
                  <button
                    type="button"
                    onClick={() => setActiveStep(2)}
                    className={`${isFromGroup && onOpenGroupAgent ? 'flex-1' : 'w-full'} py-2.5 px-3 bg-orange-500 hover:bg-orange-600 text-white font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none active:scale-95 text-xs whitespace-nowrap`}
                  >
                    <span>Xem đánh giá kỹ năng</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveStep(2);
                      if (!isPassed) triggerLineHighlight(diag.errorLine);
                    }}
                    className={`${isFromGroup && onOpenGroupAgent ? 'flex-1' : 'w-full'} py-2.5 px-3 bg-orange-500 hover:bg-orange-600 text-white font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none active:scale-95 text-xs whitespace-nowrap`}
                  >
                    <span>{isPassed ? 'Xem nhận xét & Lời khuyên tối ưu' : 'Chuẩn đoán lỗi'}</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>
                )}
              </div>
            </div>
          )}

          {!isPassed && (!isFromGroup || isPostSubmissionAiActive) && activeStep === 2 && (
            <div className="h-full flex-1 min-h-0 flex flex-col justify-between animate-fadeIn text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl space-y-2 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-rose-800 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                      📍 SAI Ở DÒNG SỐ {diag.errorLine}:
                    </span>
                    <button
                      type="button"
                      onClick={() => triggerLineHighlight(diag.errorLine)}
                      className="px-2.5 py-1 bg-rose-600 text-white border-none rounded-lg font-mono text-[10.5px] font-bold hover:bg-rose-700 transition-colors cursor-pointer"
                    >
                      📍 Cuộn đến dòng này
                    </button>
                  </div>

                  <div className="p-3 bg-stone-100 border border-rose-200 rounded-xl font-mono text-[11.5px] text-stone-850 overflow-x-auto">
                    <span className="text-stone-400 mr-2">{diag.errorLine} |</span>
                    <code className="text-rose-900 font-semibold">{diag.codeSnippet}</code>
                  </div>
                </div>

                <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2 text-left font-sans shadow-2xs">
                  <span className="text-[10.5px] font-extrabold text-orange-700 uppercase tracking-wider flex items-center gap-1 font-sans sticky top-0 bg-stone-50 py-0.5 z-10">
                    <HelpCircle className="w-3.5 h-3.5 text-orange-500" /> ❓ PHÂN TÍCH CHẨN ĐOÁN LỖI BÀI LÀM:
                  </span>
                  {renderFormattedWhyFailed(diag.whyFailed)}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 shrink-0 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-750 font-bold rounded-xl transition-all flex items-center gap-1 border-none cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Quay lại</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveStep(3);
                    triggerLineHighlight(diag.errorLine);
                  }}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-extrabold rounded-xl transition-all flex items-center gap-1 cursor-pointer border-none active:scale-95"
                >
                  <span>Xem mã sửa mẫu</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {isPassed && (!isFromGroup || isPostSubmissionAiActive) && activeStep === 2 && (
            <div className="h-full flex-1 min-h-0 flex flex-col justify-between animate-fadeIn text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2.5 text-left font-sans">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      🚀 Nhận xét:
                    </span>
                    {advancedOverviewItems.length > 1 && (
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-full border border-emerald-200">
                        {advancedOverviewItems.length} mục
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {advancedOverviewItems.map((item, idx) => renderOverviewItemCard(item, idx))}
                  </div>
                </div>

                <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2.5 text-left font-sans">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-extrabold text-amber-700 uppercase tracking-wider flex items-center gap-1 font-sans">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-500" /> 🚀 GỢI Ý CẢI THIỆN:
                    </span>
                    {improvementItems.length > 1 && (
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-100/90 px-2 py-0.5 rounded-full border border-amber-200">
                        {improvementItems.length} gợi ý
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {improvementItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-white border border-stone-200/90 rounded-xl text-[11.5px] text-stone-850 font-medium leading-relaxed flex items-start gap-2.5 shadow-2xs hover:border-amber-300 transition-colors"
                      >
                        <span className="w-5 h-5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[10.5px] font-black flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                          {idx + 1}
                        </span>
                        <div className="flex-1 text-stone-850 leading-relaxed font-sans">
                          {renderGptFormattedText(
                            formatCodeInText(item),
                            'mx-1 px-1.5 py-0.5 bg-amber-50 text-amber-900 font-mono text-[11px] font-semibold rounded-md border border-amber-200/80 inline-block shadow-2xs'
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 shrink-0 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-750 font-bold rounded-xl transition-all flex items-center gap-1 border-none cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Quay lại</span>
                </button>

                <button
                  type="button"
                  onClick={isFromGroup ? () => setActiveStep(3) : onClose}
                  className="px-5 py-2 text-white font-extrabold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border-none active:scale-95 bg-orange-500 hover:bg-orange-600 shadow-md"
                >
                  <span>{isFromGroup ? 'Xem điểm kỹ năng' : 'Đóng'}</span>
                  {isFromGroup && <ChevronRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {!isPassed && (!isFromGroup || isPostSubmissionAiActive) && activeStep === 3 && (
            <div className="h-full flex-1 min-h-0 flex flex-col justify-between animate-fadeIn text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                <div className="p-3.5 bg-emerald-50/90 border border-emerald-200/90 rounded-2xl space-y-2.5 text-left">
                  <span className="text-[11px] font-black text-emerald-850 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    🛠️ HƯỚNG DẪN SỬA CODE TỪNG BƯỚC (SƯ PHẠM):
                  </span>
                  {renderGptFormattedText(
                    diag.howToFix,
                    'mx-1 px-1.5 py-0.5 bg-emerald-200/90 text-emerald-950 font-mono text-[11px] font-bold rounded-md border border-emerald-300/90 inline-block shadow-2xs'
                  )}
                </div>

                <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2 text-left font-sans shadow-2xs">
                  <span className="text-[10.5px] font-extrabold text-amber-700 uppercase tracking-wider flex items-center gap-1 font-sans sticky top-0 bg-stone-50 py-0.5 z-10">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-500" /> 🚀 GỢI Ý TỐI ƯU THUẬT TOÁN & KIỂM THỬ:
                  </span>
                  {improvementItems.length > 0 ? (
                    <div className="space-y-2">
                      {improvementItems.map((imp: string, iIdx: number) => (
                        <div key={iIdx} className="p-2.5 bg-white border border-stone-200/90 rounded-xl text-[11px] text-stone-850 font-medium leading-relaxed flex items-start gap-2 shadow-2xs">
                          <span className="w-4.5 h-4.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                            ⚡
                          </span>
                          <div className="flex-1">
                            {renderGptFormattedText(
                              formatCodeInText(imp),
                              'mx-1 px-1.5 py-0.5 bg-amber-50 text-amber-900 font-mono text-[11px] font-semibold rounded-md border border-amber-200/80 inline-block shadow-2xs'
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-2.5 bg-white border border-stone-200/90 rounded-xl text-[11px] text-stone-850 font-medium leading-relaxed shadow-2xs">
                      {renderGptFormattedText(diag.improvementTip)}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 shrink-0 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => {
                    setActiveStep(2);
                    triggerLineHighlight(diag.errorLine);
                  }}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-750 font-bold rounded-xl transition-all flex items-center gap-1 border-none cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Xem dòng lỗi</span>
                </button>

                {isFromGroup ? (
                  <button
                    type="button"
                    onClick={() => setActiveStep(4)}
                    className="px-4 py-2 text-white font-extrabold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border-none active:scale-95 bg-orange-500 hover:bg-orange-600 shadow-md"
                  >
                    <span>Xem điểm kỹ năng</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-white font-extrabold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border-none active:scale-95 bg-emerald-600 hover:bg-emerald-700 shadow-md"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Sửa code ngay</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {isFromGroup && (!isPostSubmissionAiActive ? activeStep === 2 : ((isPassed && activeStep === 3) || (!isPassed && activeStep === 4))) && (
            <div className="h-full flex-1 min-h-0 flex flex-col justify-between animate-fadeIn text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                {skillsLoading ? (
                  <div className="py-20 flex flex-col items-center justify-center space-y-3 text-stone-400">
                    <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                    <span className="text-xs font-bold text-stone-600">Đang tính toán điểm thành thạo & rủi ro...</span>
                    <span className="text-[10px] text-stone-400 font-medium">Áp dụng công thức Rule-based riêng của nhóm</span>
                  </div>
                ) : matchedSkill ? (
                  <>
                    <div className="p-3 bg-gradient-to-r from-orange-50/80 to-amber-50/60 border border-orange-200/90 rounded-2xl text-left space-y-1.5 shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-extrabold text-orange-700 uppercase tracking-wider block truncate font-sans">
                            CHỦ ĐỀ: {matchedSkill.categoryLabel || matchedSkill.category}
                          </span>
                          <h4 className="font-black text-stone-900 text-sm leading-tight mt-0.5 truncate">
                            {matchedSkill.subtopic}
                          </h4>
                        </div>

                        <div className="shrink-0">
                          {matchedSkill.isInsufficientData ? (
                            <span className="px-2 py-0.5 bg-sky-50 border border-sky-200 text-sky-700 rounded-lg text-[10px] font-extrabold flex items-center gap-1">
                              <Info className="w-3 h-3" /> Chưa đủ dữ liệu
                            </span>
                          ) : matchedSkill.status === 'HIGH_RISK' ? (
                            <span className="px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-[10px] font-extrabold flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Nguy cơ cao
                            </span>
                          ) : matchedSkill.status === 'MODERATE_RISK' ? (
                            <span className="px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-700 rounded-lg text-[10px] font-extrabold flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Cần chú ý
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-[10px] font-extrabold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Đã thành thạo
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-[10.5px] text-stone-500 font-medium">
                        {matchedSkill.totalProblems} bài trong nhóm • Đã giải: {matchedSkill.solvedProblems} bài • {matchedSkill.totalSubmissions} lần làm bài
                        {submission?.createdAt && (
                          <span className="ml-1.5 text-stone-550 font-sans">
                            • <span className="text-orange-600 font-bold font-mono">Phiên: {new Date(submission.createdAt).toLocaleTimeString()}</span>
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-left">
                      <div className="p-3 bg-white border border-stone-200/90 rounded-2xl space-y-1.5 shadow-2xs">
                        <div className="flex items-center justify-between text-stone-600">
                          <span className="text-[10px] font-extrabold uppercase flex items-center gap-1">
                            <Target className="w-3.5 h-3.5 text-orange-500" /> Thành thạo (M)
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1 font-mono">
                          <span className="text-xl font-black text-stone-900 leading-none">
                            {matchedSkill.masteryScore}
                          </span>
                          <span className="text-[10.5px] font-bold text-stone-400">/100</span>
                        </div>
                        <div className="w-full bg-stone-100 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${matchedSkill.masteryScore >= 70 ? 'bg-emerald-500' : matchedSkill.masteryScore >= 40 ? 'bg-orange-500' : 'bg-stone-400'
                              }`}
                            style={{ width: `${matchedSkill.masteryScore}%` }}
                          />
                        </div>
                      </div>

                      <div className="p-3 bg-white border border-stone-200/90 rounded-2xl space-y-1.5 shadow-2xs">
                        <div className="flex items-center justify-between text-stone-600">
                          <span className="text-[10px] font-extrabold uppercase flex items-center gap-1">
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-500" /> Rủi ro (R)
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1 font-mono">
                          <span className={`text-xl font-black leading-none ${matchedSkill.status === 'HIGH_RISK' ? 'text-rose-600' : matchedSkill.status === 'MODERATE_RISK' ? 'text-amber-600' : 'text-emerald-600'
                            }`}>
                            {matchedSkill.riskScore}
                          </span>
                          <span className="text-[10.5px] font-bold text-stone-400">/100</span>
                        </div>
                        <div className="w-full bg-stone-100 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${matchedSkill.status === 'HIGH_RISK' ? 'bg-rose-500' : matchedSkill.status === 'MODERATE_RISK' ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                            style={{ width: `${matchedSkill.riskScore}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-white border border-stone-200/90 rounded-2xl flex items-center justify-between text-[11px] shadow-2xs">
                      <span className="text-stone-600 font-bold font-sans">5 lượt nộp gần nhất:</span>
                      <div className="flex items-center gap-1.5">
                        {[0, 1, 2, 3, 4].map((i) => {
                          const sub = matchedSkill.recentSubmissions?.[i];
                          if (!sub) {
                            return <span key={i} className="w-3.5 h-3.5 rounded-full border border-dashed border-stone-300 inline-block" title="Chưa có lượt nộp" />;
                          }
                          return (
                            <span
                              key={i}
                              className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[8px] font-black text-white ${sub.isAc ? 'bg-emerald-500' : 'bg-rose-500'
                                }`}
                              title={`${sub.verdict} (${sub.score}đ)`}
                            >
                              {sub.isAc ? '✓' : '✗'}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-16 text-center text-stone-400 space-y-1">
                    <Info className="w-8 h-8 text-stone-300 mx-auto" />
                    <p className="text-xs font-bold text-stone-500">Chưa tìm thấy dữ liệu kỹ năng của bài tập trong nhóm này.</p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 shrink-0 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => {
                    if (!isPostSubmissionAiActive) {
                      setActiveStep(1);
                    } else {
                      setActiveStep(isPassed ? 2 : 3);
                    }
                  }}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-750 font-bold rounded-xl transition-all flex items-center gap-1 border-none cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{!isPostSubmissionAiActive ? 'Xem kết quả' : 'Quay lại'}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 text-white font-extrabold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border-none active:scale-95 bg-orange-500 hover:bg-orange-600 shadow-md"
                >
                  <span>{isPassed ? 'Đóng' : 'Sửa code ngay'}</span>
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
