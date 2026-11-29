import React, { useState, useEffect, useMemo } from 'react';
import api from '../../../../services/api';
import {
  X,
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Sparkles,
  BarChart2,
  FileCode,
  Send,
  Loader2,
  RefreshCw,
  Search,
  Check,
  ChevronRight,
  TrendingUp,
  Copy,
  Terminal,
  Cpu,
  HardDrive,
  XCircle,
  Code2,
  Layers,
  Lightbulb,
  ThumbsUp,
  Target,
  Brain,
} from 'lucide-react';
import { RadarChart } from '../charts/RadarChart';
import { DonutChart } from '../charts/DonutChart';
import { StudentEvaluationTab } from './StudentEvaluationTab';

const getVerdictBadge = (verdict?: string, score?: number) => {
  const v = (verdict || 'PENDING').toUpperCase();
  const isAc = ['AC', 'ACCEPTED', 'PASSED'].includes(v) || score === 100;
  if (isAc) {
    return {
      short: 'AC',
      label: 'Đạt tối đa',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-300 font-black',
      boxClass: 'bg-emerald-50 border-emerald-300 text-emerald-800',
      color: '#10b981',
    };
  }
  if (v.includes('CE') || v.includes('COMPILE')) {
    return {
      short: 'CE',
      label: 'Lỗi biên dịch',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-300 font-bold',
      boxClass: 'bg-purple-50 border-purple-200 text-purple-800',
      color: '#a855f7',
    };
  }
  if (v.includes('TLE') || v.includes('TIME')) {
    return {
      short: 'TLE',
      label: 'Quá thời gian',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-300 font-bold',
      boxClass: 'bg-amber-50 border-amber-200 text-amber-800',
      color: '#f59e0b',
    };
  }
  if (v.includes('MLE') || v.includes('MEMORY')) {
    return {
      short: 'MLE',
      label: 'Quá bộ nhớ',
      badgeClass: 'bg-orange-50 text-orange-700 border-orange-300 font-bold',
      boxClass: 'bg-orange-50 border-orange-200 text-orange-800',
      color: '#f97316',
    };
  }
  if (v.includes('RTE') || v.includes('RUNTIME')) {
    return {
      short: 'RTE',
      label: 'Lỗi thực thi',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-300 font-bold',
      boxClass: 'bg-rose-50 border-rose-200 text-rose-800',
      color: '#e11d48',
    };
  }
  return {
    short: 'WA',
    label: 'Kết quả sai',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 font-bold',
    boxClass: 'bg-rose-50 border-rose-200 text-rose-800',
    color: '#ef4444',
  };
};

const formatDuration = (totalSeconds?: number | null) => {
  if (!totalSeconds || totalSeconds <= 0) return '0s';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
};

const renderCleanAiTokens = (text: string) => {
  if (!text) return null;
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 font-sans">
      {lines.map((line, lIdx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={lIdx} className="h-1" />;

        const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ');
        const content = isBullet ? trimmed.slice(2) : trimmed;

        const tokens = content.split(/(`[^`]+`|\*\*[^*]+\*\*|'[^'\n]+')/g);

        const renderedTokens = tokens.map((token, tIdx) => {
          if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
            return (
              <strong key={tIdx} className="font-extrabold text-stone-900">
                {token.slice(2, -2)}
              </strong>
            );
          }
          if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
            return (
              <code
                key={tIdx}
                className="mx-0.5 px-1.5 py-0.5 bg-orange-100 text-orange-950 font-mono text-[11px] font-bold rounded border border-orange-200 inline-block shadow-2xs"
              >
                {token.slice(1, -1)}
              </code>
            );
          }
          if (token.startsWith("'") && token.endsWith("'") && token.length > 2) {
            return (
              <code
                key={tIdx}
                className="mx-0.5 px-1.5 py-0.5 bg-stone-100 text-stone-900 font-mono text-[11px] font-semibold rounded border border-stone-200 inline-block shadow-2xs"
              >
                {token.slice(1, -1)}
              </code>
            );
          }
          return token;
        });

        if (isBullet) {
          return (
            <div key={lIdx} className="flex items-start gap-2 text-xs leading-relaxed text-stone-800">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-2 shrink-0" />
              <div className="flex-1">{renderedTokens}</div>
            </div>
          );
        }

        return (
          <p key={lIdx} className="text-xs leading-relaxed text-stone-800">
            {renderedTokens}
          </p>
        );
      })}
    </div>
  );
};

interface ParsedAiAnalysis {
  isStructured: boolean;
  overview?: string;
  whyFailed?: string;
  howToFix?: string;
  fixSnippet?: string;
  errorLine?: number | null;
  strengths: string[];
  improvements: string[];
  rawText?: string;
}

const parseAiComment = (rawComment?: string | null): ParsedAiAnalysis | null => {
  if (!rawComment || !rawComment.trim()) return null;

  const unescapeStr = (str?: string | null): string => {
    if (!str) return '';
    return str
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
      .trim();
  };

  let cleanStr = rawComment.trim();

  if (cleanStr.startsWith('```')) {
    cleanStr = cleanStr.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  }

  const firstBrace = cleanStr.indexOf('{');
  const lastBrace = cleanStr.lastIndexOf('}');

  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const jsonCandidate = cleanStr.substring(firstBrace, lastBrace + 1).trim();
    try {
      const parsed = JSON.parse(jsonCandidate);
      if (parsed && typeof parsed === 'object') {
        const errorLine = typeof parsed.errorLine === 'number'
          ? parsed.errorLine
          : (parsed.errorLine ? parseInt(parsed.errorLine, 10) : null);

        const overview = typeof parsed.overview === 'string' ? unescapeStr(parsed.overview) : undefined;
        const whyFailed = typeof parsed.whyFailed === 'string' ? unescapeStr(parsed.whyFailed) : undefined;
        const howToFix = typeof parsed.howToFix === 'string' ? unescapeStr(parsed.howToFix) : undefined;
        const fixSnippet = typeof parsed.fixSnippet === 'string' ? unescapeStr(parsed.fixSnippet) : undefined;

        let strengths: string[] = [];
        if (Array.isArray(parsed.strengths)) {
          strengths = parsed.strengths.filter((s: any) => typeof s === 'string').map((s: string) => unescapeStr(s));
        }

        let improvements: string[] = [];
        if (Array.isArray(parsed.improvements)) {
          improvements = parsed.improvements.filter((s: any) => typeof s === 'string').map((s: string) => unescapeStr(s));
        }

        if (overview || whyFailed || howToFix || strengths.length > 0 || improvements.length > 0) {
          return {
            isStructured: true,
            overview,
            whyFailed,
            howToFix,
            fixSnippet,
            errorLine,
            strengths,
            improvements,
          };
        }
      }
    } catch (e) {
      try {
        const overviewMatch = jsonCandidate.match(/"overview"\s*:\s*"((?:\\.|[^"\\])*)"/);
        const whyFailedMatch = jsonCandidate.match(/"whyFailed"\s*:\s*"((?:\\.|[^"\\])*)"/);
        const howToFixMatch = jsonCandidate.match(/"howToFix"\s*:\s*"((?:\\.|[^"\\])*)"/);
        const fixSnippetMatch = jsonCandidate.match(/"fixSnippet"\s*:\s*"((?:\\.|[^"\\])*)"/);
        const errorLineMatch = jsonCandidate.match(/"errorLine"\s*:\s*(\d+)/);

        let strengths: string[] = [];
        const strengthsMatch = jsonCandidate.match(/"strengths"\s*:\s*\[([\s\S]*?)\]/);
        if (strengthsMatch) {
          strengths = Array.from(strengthsMatch[1].matchAll(/"((?:\\.|[^"\\])*)"/g)).map((m) => unescapeStr(m[1]));
        }

        let improvements: string[] = [];
        const improvementsMatch = jsonCandidate.match(/"improvements"\s*:\s*\[([\s\S]*?)\]/);
        if (improvementsMatch) {
          improvements = Array.from(improvementsMatch[1].matchAll(/"((?:\\.|[^"\\])*)"/g)).map((m) => unescapeStr(m[1]));
        }

        if (overviewMatch || whyFailedMatch || howToFixMatch || strengths.length > 0 || improvements.length > 0) {
          return {
            isStructured: true,
            overview: overviewMatch ? unescapeStr(overviewMatch[1]) : undefined,
            whyFailed: whyFailedMatch ? unescapeStr(whyFailedMatch[1]) : undefined,
            howToFix: howToFixMatch ? unescapeStr(howToFixMatch[1]) : undefined,
            fixSnippet: fixSnippetMatch ? unescapeStr(fixSnippetMatch[1]) : undefined,
            errorLine: errorLineMatch ? parseInt(errorLineMatch[1], 10) : null,
            strengths,
            improvements,
          };
        }
      } catch (regexErr) {}
    }
  }

  return {
    isStructured: false,
    rawText: cleanStr,
    strengths: [],
    improvements: [],
  };
};

const parseSubmissionDetailedLogs = (
  detailedLogs?: string | null,
  verdict?: string,
  totalCasesFallback?: number,
  passedCasesFallback?: number
) => {
  if (!detailedLogs) {
    const isCe = (verdict || '').toUpperCase().includes('CE') || (verdict || '').toUpperCase().includes('COMPILE');
    return {
      testCases: [] as {
        name: string;
        verdict: string;
        isAc: boolean;
        time: string;
        timeMs: number;
        memory: string;
        memoryMb: number;
        score: string;
      }[],
      passedCount: passedCasesFallback || 0,
      totalCount: totalCasesFallback || 0,
      maxTimeStr: '',
      maxTimeMs: 0,
      maxMemoryStr: '',
      maxMemoryMb: 0,
      compilerError: isCe ? 'Lỗi biên dịch: Không thể thực thi mã nguồn để chạy testcase.' : null,
      subtaskReports: [] as string[],
      rawSummary: '',
    };
  }

  let text = detailedLogs;
  if (text.includes('=== GROUP_SKILL_SNAPSHOT ===')) {
    text = text.split('=== GROUP_SKILL_SNAPSHOT ===')[0].trim();
  }
  if (text.includes('=== AI_FEEDBACK ===')) {
    text = text.split('=== AI_FEEDBACK ===')[0].trim();
  }
  if (text.includes('=== AI_REVIEW ===')) {
    text = text.split('=== AI_REVIEW ===')[0].trim();
  }
  if (text.includes('=== AI_EXPLANATION ===')) {
    text = text.split('=== AI_EXPLANATION ===')[0].trim();
  }

  const lines = text.split('\n');
  const testCases: {
    name: string;
    verdict: string;
    isAc: boolean;
    time: string;
    timeMs: number;
    memory: string;
    memoryMb: number;
    score: string;
  }[] = [];
  const subtaskReports: string[] = [];
  const errorLines: string[] = [];
  let rawSummary = '';

  let maxTimeMs = 0;
  let maxTimeStr = '';
  let maxMemoryMb = 0;
  let maxMemoryStr = '';

  const parseTimeToMs = (timeStr: string): number => {
    if (!timeStr) return 0;
    const clean = timeStr.replace(',', '.').trim();
    if (clean.endsWith('ms')) {
      return parseFloat(clean.replace('ms', '').trim()) || 0;
    }
    if (clean.endsWith('s')) {
      return Math.round((parseFloat(clean.replace('s', '').trim()) || 0) * 1000);
    }
    return parseFloat(clean) || 0;
  };

  const parseMemoryToMb = (memStr: string): number => {
    if (!memStr) return 0;
    const clean = memStr.replace(',', '.').trim();
    if (clean.toUpperCase().endsWith('MB')) {
      return parseFloat(clean.replace(/mb/i, '').trim()) || 0;
    }
    if (clean.toUpperCase().endsWith('KB')) {
      return (parseFloat(clean.replace(/kb/i, '').trim()) || 0) / 1024;
    }
    if (clean.toUpperCase().endsWith('B')) {
      return (parseFloat(clean.replace(/b/i, '').trim()) || 0) / (1024 * 1024);
    }
    return parseFloat(clean) || 0;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/(?:Test\s*case|Test\s*Case)\s*#?\d+/i.test(trimmed)) {
      const isAc =
        trimmed.includes('(AC)') ||
        trimmed.includes('Kết quả đúng') ||
        trimmed.includes('ACCEPTED') ||
        trimmed.includes('Đúng');

      let tcVerdict = isAc ? 'AC' : 'WA';
      if (trimmed.includes('TLE') || trimmed.includes('Quá thời gian')) tcVerdict = 'TLE';
      else if (trimmed.includes('MLE') || trimmed.includes('Quá bộ nhớ')) tcVerdict = 'MLE';
      else if (trimmed.includes('RTE') || trimmed.includes('Lỗi thực thi')) tcVerdict = 'RTE';
      else if (trimmed.includes('CE') || trimmed.includes('Lỗi biên dịch')) tcVerdict = 'CE';

      const matchName = trimmed.match(/(?:Test\s*case|Test\s*Case)\s*#?\d+/i);
      const name = matchName ? matchName[0] : `Test #${testCases.length + 1}`;

      const matchBracket = trimmed.match(/\[(.*?)\]/);
      let time = '';
      let memory = '';
      if (matchBracket) {
        const bracketStr = matchBracket[1];
        const timeMatch = bracketStr.match(/([\d.,]+\s*(?:ms|s))/i);
        const memMatch = bracketStr.match(/([\d.,]+\s*(?:MB|KB|GB|B))/i);
        time = timeMatch ? timeMatch[1] : '';
        memory = memMatch ? memMatch[1] : '';
      }

      const matchScore = trimmed.match(/\((\d+\/\d+)\)$/);
      const score = matchScore ? matchScore[1] : (isAc ? '1/1' : '0/1');

      const timeMs = parseTimeToMs(time);
      const memoryMb = parseMemoryToMb(memory);

      if (timeMs > maxTimeMs) {
        maxTimeMs = timeMs;
        maxTimeStr = time;
      }
      if (memoryMb > maxMemoryMb) {
        maxMemoryMb = memoryMb;
        maxMemoryStr = memory;
      }

      testCases.push({
        name,
        verdict: tcVerdict,
        isAc,
        time,
        timeMs,
        memory,
        memoryMb,
        score,
      });
    } else if (trimmed.toLowerCase().startsWith('subtask') || trimmed.toLowerCase().includes('subtask')) {
      subtaskReports.push(trimmed);
    } else if (
      trimmed.startsWith('Tải tài nguyên') ||
      trimmed.startsWith('Thời gian') ||
      trimmed.startsWith('Điểm cuối') ||
      trimmed.startsWith('Tài nguyên:')
    ) {
      rawSummary += (rawSummary ? '\n' : '') + trimmed;
    } else {
      errorLines.push(trimmed);
    }
  }

  const isCe =
    (verdict || '').toUpperCase().includes('CE') ||
    (verdict || '').toUpperCase().includes('COMPILE') ||
    errorLines.some((l) => /error:|fatal error:|warning:/i.test(l));

  const compilerError = isCe && (errorLines.length > 0 || testCases.length === 0)
    ? (errorLines.length > 0 ? errorLines.join('\n') : text)
    : null;

  const passedCount = testCases.length > 0
    ? testCases.filter((t) => t.isAc).length
    : (passedCasesFallback || 0);

  const totalCount = testCases.length > 0
    ? testCases.length
    : (totalCasesFallback || 0);

  return {
    testCases,
    passedCount,
    totalCount,
    maxTimeStr: maxTimeStr || (maxTimeMs > 0 ? `${maxTimeMs}ms` : ''),
    maxTimeMs,
    maxMemoryStr: maxMemoryStr || (maxMemoryMb > 0 ? `${maxMemoryMb.toFixed(2)} MB` : ''),
    maxMemoryMb,
    compilerError,
    subtaskReports,
    rawSummary,
  };
};

interface Props {
  groupId: string;
  studentId: string;
  studentName: string;
  sbd?: string;
  initialTab?: 'overview' | 'evaluation' | 'skills' | 'history' | 'alerts';
  onClose: () => void;
}

export const StudentProfileModal: React.FC<Props> = ({
  groupId,
  studentId,
  studentName,
  sbd,
  initialTab = 'overview',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'evaluation' | 'skills' | 'history' | 'alerts'>(initialTab);

  const [overviewLoading, setOverviewLoading] = useState(true);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [overviewData, setOverviewData] = useState<any>(null);
  const [timelineDays, setTimelineDays] = useState(14);
  const [hoveredTimelineIdx, setHoveredTimelineIdx] = useState<number | null>(null);

  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsData, setSkillsData] = useState<any>(null);
  const [inspectingSkill, setInspectingSkill] = useState<any | null>(null);
  const [hoveredProgressionIdx, setHoveredProgressionIdx] = useState<number | null>(null);
  const [skillScopeFilter, setSkillScopeFilter] = useState<'all' | 'recent10'>('all');
  const [skillResultFilter, setSkillResultFilter] = useState<'all' | 'ac' | 'failed'>('all');

  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState<any>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyVerdict, setHistoryVerdict] = useState('ALL');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [submissionDetail, setSubmissionDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [testCaseFilter, setTestCaseFilter] = useState<'all' | 'ac' | 'failed'>('all');
  const [copiedCodeSuccess, setCopiedCodeSuccess] = useState(false);
  const [copiedErrorSuccess, setCopiedErrorSuccess] = useState(false);
  const [submissionModalTab, setSubmissionModalTab] = useState<'results_code' | 'ai_feedback'>('results_code');

  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsData, setAlertsData] = useState<any>(null);
  const [expandedAlertNoteId, setExpandedAlertNoteId] = useState<string | null>(null);
  const [noteInputs, setNoteInputs] = useState<Record<string, { text: string; submitting: boolean }>>({});
  const [noteSuccess, setNoteSuccess] = useState<Record<string, string>>({});

  const skillsWithData = useMemo(() => {
    if (!skillsData?.skills) return [];
    return skillsData.skills.filter((s: any) => (s.totalSubmissions ?? 0) > 0);
  }, [skillsData]);

  const radarSkills = useMemo(() => {
    return skillsWithData.slice(0, 8);
  }, [skillsWithData]);

  const strongestSkill = useMemo(() => {
    if (!skillsWithData.length) return null;
    return [...skillsWithData].sort((a, b) => (b.masteryScore ?? 0) - (a.masteryScore ?? 0))[0];
  }, [skillsWithData]);

  const needReinforceSkill = useMemo(() => {
    if (!skillsWithData.length) return null;
    return [...skillsWithData].sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0))[0];
  }, [skillsWithData]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedSubmissionId) {
          setSelectedSubmissionId(null);
        } else if (inspectingSkill) {
          setInspectingSkill(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSubmissionId, inspectingSkill, onClose]);

  const fetchOverview = async () => {
    setOverviewLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/activity-analytics/students/${studentId}/overview?days=${timelineDays}`);
      const data = res.data?.data !== undefined ? res.data.data : res.data;
      setOverviewData(data);
    } catch (e) {
      console.error('Lỗi khi tải tổng quan học viên:', e);
    } finally {
      setOverviewLoading(false);
    }
  };

  const handleTimelineDaysChange = async (days: number) => {
    if (days === timelineDays || timelineLoading) return;
    setTimelineDays(days);
    setTimelineLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/activity-analytics/students/${studentId}/overview?days=${days}`);
      const data = res.data?.data !== undefined ? res.data.data : res.data;
      setOverviewData(data);
    } catch (e) {
      console.error('Lỗi khi cập nhật mốc thời gian tiến độ:', e);
    } finally {
      setTimelineLoading(false);
    }
  };

  const fetchSkills = async () => {
    setSkillsLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/activity-analytics/students/${studentId}/skills`);
      const data = res.data?.data !== undefined ? res.data.data : res.data;
      setSkillsData(data);
    } catch (e) {
      console.error('Lỗi khi tải kỹ năng học viên:', e);
    } finally {
      setSkillsLoading(false);
    }
  };

  const fetchHistory = async () => {
    setHistoryLoading(true);
    try {
      const params: any = { page: historyPage, limit: 10 };
      if (historyVerdict !== 'ALL') params.verdict = historyVerdict;
      if (historySearch.trim()) params.search = historySearch.trim();
      const res = await api.get(`/groups/${groupId}/activity-analytics/students/${studentId}/submissions`, { params });
      const data = res.data?.data !== undefined ? res.data.data : res.data;
      setHistoryData(data);
    } catch (e) {
      console.error('Lỗi khi tải lịch sử nộp bài:', e);
    } finally {
      setHistoryLoading(false);
    }
  };

  const fetchAlerts = async () => {
    setAlertsLoading(true);
    try {
      const res = await api.get(`/groups/${groupId}/activity-analytics/alerts?studentId=${studentId}`);
      const data = res.data?.data !== undefined ? res.data.data : res.data;
      setAlertsData(data);
    } catch (e) {
      console.error('Lỗi khi tải cảnh báo:', e);
    } finally {
      setAlertsLoading(false);
    }
  };

  const fetchSubmissionDetail = async (subId: string) => {
    setDetailLoading(true);
    setSelectedSubmissionId(subId);
    setSubmissionModalTab('results_code');
    try {
      const res = await api.get(`/groups/${groupId}/activity-analytics/submissions/${subId}`);
      const data = res.data?.data !== undefined ? res.data.data : res.data;
      setSubmissionDetail(data);
    } catch (e) {
      console.error('Lỗi khi tải chi tiết bài nộp:', e);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'overview' && !overviewData) fetchOverview();
    if (activeTab === 'skills' && !skillsData) fetchSkills();
    if (activeTab === 'history') fetchHistory();
    if (activeTab === 'alerts' && !alertsData) fetchAlerts();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'history') {
      fetchHistory();
    }
  }, [historyPage, historyVerdict]);

  const handleSendNote = async (alertId: string) => {
    const input = noteInputs[alertId];
    if (!input || !input.text.trim()) return;

    setNoteInputs((prev) => ({
      ...prev,
      [alertId]: { ...prev[alertId], submitting: true },
    }));

    try {
      const res = await api.post(`/groups/${groupId}/activity-analytics/alerts/${alertId}/notes`, {
        text: input.text.trim(),
      });

      if (res.data?.success) {
        setNoteSuccess((prev) => ({
          ...prev,
          [alertId]: 'Đã gửi ghi chú tới học viên thành công!',
        }));
        setNoteInputs((prev) => ({
          ...prev,
          [alertId]: { text: '', submitting: false },
        }));
        fetchAlerts();
        setTimeout(() => {
          setNoteSuccess((prev) => {
            const next = { ...prev };
            delete next[alertId];
            return next;
          });
        }, 3500);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Gửi ghi chú thất bại.');
      setNoteInputs((prev) => ({
        ...prev,
        [alertId]: { ...prev[alertId], submitting: false },
      }));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-100 flex flex-col overflow-hidden animate-fadeIn font-sans text-left"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
    >
      <div className="bg-white border-b border-stone-200 px-6 py-3 flex items-center justify-between shadow-xs shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-none shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-stone-600" />
            <span>Quay lại</span>
          </button>

          <div className="h-6 w-px bg-stone-200 mx-1 hidden sm:block" />

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm md:text-base font-bold text-stone-900 truncate">
                {studentName}
              </h2>
              {sbd && (
                <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-mono text-[11px] font-bold">
                  SBD: {sbd}
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-500 font-medium mt-0.5">
              Hồ sơ phân tích hoạt động, tiến độ luyện tập và cảnh báo rủi ro cá nhân
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                activeTab === 'overview'
                  ? 'bg-white text-orange-600 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900 bg-transparent'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>Tổng quan</span>
            </button>
            <button
              onClick={() => setActiveTab('evaluation')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                activeTab === 'evaluation'
                  ? 'bg-white text-orange-600 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900 bg-transparent'
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>Đánh giá & Nhận xét</span>
            </button>
            <button
              onClick={() => setActiveTab('skills')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                activeTab === 'skills'
                  ? 'bg-white text-orange-600 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900 bg-transparent'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Thành thạo & Rủi ro</span>
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                activeTab === 'history'
                  ? 'bg-white text-orange-600 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900 bg-transparent'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Lịch sử nộp bài</span>
            </button>
            <button
              onClick={() => setActiveTab('alerts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                activeTab === 'alerts'
                  ? 'bg-white text-orange-600 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900 bg-transparent'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Cảnh báo & Ghi chú</span>
              {alertsData?.unreadCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black">
                  {alertsData.unreadCount}
                </span>
              )}
            </button>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-all cursor-pointer border-none bg-transparent"
            title="Đóng (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 md:p-8">
        <div className="max-w-6xl mx-auto space-y-6 pb-2">

          {activeTab === 'overview' && (
            <div className="space-y-6 animate-fadeIn">
              {overviewLoading ? (
                <div className="py-24 flex flex-col items-center justify-center space-y-2 bg-white rounded-3xl border border-stone-200">
                  <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
                  <p className="text-xs text-stone-500 font-bold">Đang tải dữ liệu tổng quan...</p>
                </div>
              ) : overviewData ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[11px] font-extrabold text-stone-400 uppercase tracking-wider block">
                        Các bài đã làm
                      </span>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-2xl font-black text-stone-900 font-mono">
                          {overviewData.kpis.solvedProblems}
                        </span>
                        <span className="text-xs text-stone-500 font-medium">
                          bài tập
                        </span>
                      </div>
                      <span className="text-[10.5px] text-stone-400 mt-1 block">
                        {overviewData.kpis.totalSubmissions} lượt nộp tổng cộng
                      </span>
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[11px] font-extrabold text-stone-400 uppercase tracking-wider block">
                        Các bài AC
                      </span>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-2xl font-black text-emerald-600 font-mono">
                          {overviewData.kpis.acSubmissions}
                        </span>
                        <span className="text-xs text-emerald-700 font-bold">
                          lượt đạt
                        </span>
                      </div>
                      <span className="text-[10.5px] text-emerald-800 font-bold mt-1 block">
                        Tỷ lệ AC: {overviewData.kpis.acRate}%
                      </span>
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[11px] font-extrabold text-stone-400 uppercase tracking-wider block">
                        Tổng thời gian
                      </span>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-2xl font-black text-stone-900 font-mono">
                          {Math.floor((overviewData.kpis.totalDurationSeconds || 0) / 60)}
                        </span>
                        <span className="text-xs text-stone-500 font-medium">
                          phút
                        </span>
                      </div>
                      <span className="text-[10.5px] text-stone-400 mt-1 block">
                        {(overviewData.kpis.totalDurationSeconds || 0) % 60} giây làm thực tế
                      </span>
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[11px] font-extrabold text-blue-800 uppercase tracking-wider block">
                        Thành thạo TB (M)
                      </span>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-2xl font-black text-blue-600 font-mono">
                          {overviewData.kpis.averageMastery}%
                        </span>
                      </div>
                      <span className="text-[10.5px] text-blue-700 font-medium mt-1 block">
                        Theo trọng số thời gian
                      </span>
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[11px] font-extrabold text-orange-800 uppercase tracking-wider block">
                        Rủi ro TB (R)
                      </span>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span
                          className={`text-2xl font-black font-mono ${
                            overviewData.kpis.averageRisk >= 70
                              ? 'text-rose-600'
                              : overviewData.kpis.averageRisk > 50
                              ? 'text-orange-600'
                              : 'text-stone-800'
                          }`}
                        >
                          {overviewData.kpis.averageRisk}%
                        </span>
                      </div>
                      <span className="text-[10.5px] text-orange-700 font-medium mt-1 block">
                        Nguy cơ cần hỗ trợ
                      </span>
                    </div>
                  </div>

                  <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-150 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-800">
                            TIẾN ĐỘ LUYỆN TẬP
                          </h4>
                          {timelineLoading && (
                            <span className="flex items-center gap-1 text-[11px] font-bold text-orange-600 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Đang cập nhật...
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-500 font-normal mt-0.5">
                          Rê chuột vào từng mốc thời gian để xem chi tiết bài giải, bài AC và bài làm sai (!AC)
                        </p>
                      </div>

                      <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-xl self-start sm:self-auto">
                        {[7, 14, 30].map((d) => (
                          <button
                            key={d}
                            type="button"
                            disabled={timelineLoading}
                            onClick={() => handleTimelineDaysChange(d)}
                            className={`px-3 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer border-none disabled:opacity-50 ${
                              timelineDays === d
                                ? 'bg-white text-orange-600 shadow-xs'
                                : 'text-stone-500 hover:text-stone-800 bg-transparent'
                            }`}
                          >
                            {d} ngày qua
                          </button>
                        ))}
                      </div>
                    </div>

                    {(() => {
                      const timeline: Array<{ date: string; total: number; acCount: number; failedCount: number }> =
                        overviewData.timeline || [];

                      if (timeline.length === 0) {
                        return (
                          <div className="py-16 text-center text-stone-400 text-xs italic">
                            Chưa có dữ liệu tiến độ luyện tập trong khoảng thời gian này
                          </div>
                        );
                      }

                      const width = 960;
                      const height = 280;
                      const paddingX = 28;
                      const paddingTop = 25;
                      const paddingBottom = 40;
                      const chartW = width - paddingX * 2;
                      const chartH = height - paddingTop - paddingBottom;

                      const maxVal = Math.max(5, ...timeline.map((t) => t.total));

                      const getX = (idx: number) =>
                        timeline.length <= 1
                          ? paddingX + chartW / 2
                          : paddingX + (idx / (timeline.length - 1)) * chartW;
                      const getY = (val: number) =>
                        paddingTop + chartH - (val / maxVal) * chartH;

                      const totalPoints = timeline.map((t, i) => `${getX(i)},${getY(t.total)}`).join(' ');
                      const acPoints = timeline.map((t, i) => `${getX(i)},${getY(t.acCount)}`).join(' ');
                      const failedPoints = timeline.map((t, i) => `${getX(i)},${getY(t.failedCount)}`).join(' ');

                      const yTicks = [0, 0.25, 0.5, 0.75, 1.0].map((frac) => Math.round(frac * maxVal));
                      const uniqueYTicks = Array.from(new Set(yTicks)).sort((a, b) => a - b);

                      const hoveredItem = hoveredTimelineIdx !== null ? timeline[hoveredTimelineIdx] : null;

                      return (
                        <div className={`pt-2 relative transition-opacity duration-200 ${timelineLoading ? 'opacity-60' : 'opacity-100'}`}>
                          <svg
                            viewBox={`0 0 ${width} ${height}`}
                            className="w-full h-auto max-h-72 select-none overflow-visible"
                            onMouseLeave={() => setHoveredTimelineIdx(null)}
                          >
                            <defs>
                              <linearGradient id="timelineTotalGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#f97316" stopOpacity="0.18" />
                                <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
                              </linearGradient>
                              <linearGradient id="timelineAcGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
                                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                              </linearGradient>
                            </defs>

                            {uniqueYTicks.map((val, idx) => {
                              const y = getY(val);
                              return (
                                <g key={idx}>
                                  <line
                                    x1={paddingX}
                                    y1={y}
                                    x2={width - paddingX}
                                    y2={y}
                                    stroke="#e2e8f0"
                                    strokeWidth="1"
                                    strokeDasharray={val === 0 ? undefined : '4 4'}
                                  />
                                  <text
                                    x={paddingX - 8}
                                    y={y + 3.5}
                                    textAnchor="end"
                                    fontSize="10"
                                    fontWeight="700"
                                    fill="#94a3b8"
                                    className="font-mono"
                                  >
                                    {val}
                                  </text>
                                </g>
                              );
                            })}

                            <line
                              x1={paddingX}
                              y1={paddingTop}
                              x2={paddingX}
                              y2={paddingTop + chartH}
                              stroke="#cbd5e1"
                              strokeWidth="1"
                            />

                            <line
                              x1={paddingX}
                              y1={paddingTop + chartH}
                              x2={width - paddingX}
                              y2={paddingTop + chartH}
                              stroke="#cbd5e1"
                              strokeWidth="1"
                            />

                            {timeline.length > 1 && (
                              <polygon
                                points={`${getX(0)},${paddingTop + chartH} ${totalPoints} ${getX(timeline.length - 1)},${paddingTop + chartH}`}
                                fill="url(#timelineTotalGrad)"
                              />
                            )}

                            {timeline.length > 1 && (
                              <polygon
                                points={`${getX(0)},${paddingTop + chartH} ${acPoints} ${getX(timeline.length - 1)},${paddingTop + chartH}`}
                                fill="url(#timelineAcGrad)"
                              />
                            )}

                            <path
                              d={`M ${totalPoints}`}
                              fill="none"
                              stroke="#f97316"
                              strokeWidth="2.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d={`M ${acPoints}`}
                              fill="none"
                              stroke="#10b981"
                              strokeWidth="2.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d={`M ${failedPoints}`}
                              fill="none"
                              stroke="#ef4444"
                              strokeWidth="2.2"
                              strokeDasharray="4 2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />

                            {hoveredTimelineIdx !== null && (
                              <line
                                x1={getX(hoveredTimelineIdx)}
                                y1={paddingTop}
                                x2={getX(hoveredTimelineIdx)}
                                y2={paddingTop + chartH}
                                stroke="#94a3b8"
                                strokeDasharray="3 3"
                                strokeWidth="1.5"
                              />
                            )}

                            {timeline.map((_, i) => {
                              const x = getX(i);
                              const colWidth = chartW / Math.max(1, timeline.length - 1);
                              return (
                                <rect
                                  key={`hover-zone-${i}`}
                                  x={x - colWidth / 2}
                                  y={paddingTop}
                                  width={colWidth}
                                  height={chartH + paddingBottom}
                                  fill="transparent"
                                  className="cursor-pointer"
                                  onMouseEnter={() => setHoveredTimelineIdx(i)}
                                />
                              );
                            })}

                            {timeline.map((t, i) => {
                              const x = getX(i);
                              const isHovered = hoveredTimelineIdx === i;
                              const step = timeline.length <= 10 ? 1 : timeline.length <= 16 ? 2 : Math.ceil(timeline.length / 10);
                              const showLabel = i === 0 || i === timeline.length - 1 || i % step === 0;

                              return (
                                <g key={i} className="pointer-events-none">
                                  {(t.total > 0 || isHovered) && (
                                    <circle
                                      cx={x}
                                      cy={getY(t.total)}
                                      r={isHovered ? 5.5 : 3.5}
                                      fill="#f97316"
                                      stroke="#fff"
                                      strokeWidth={isHovered ? 2.5 : 1.5}
                                    />
                                  )}
                                  {(t.acCount > 0 || isHovered) && (
                                    <circle
                                      cx={x}
                                      cy={getY(t.acCount)}
                                      r={isHovered ? 5.5 : 3.5}
                                      fill="#10b981"
                                      stroke="#fff"
                                      strokeWidth={isHovered ? 2.5 : 1.5}
                                    />
                                  )}
                                  {(t.failedCount > 0 || isHovered) && (
                                    <circle
                                      cx={x}
                                      cy={getY(t.failedCount)}
                                      r={isHovered ? 5 : 3}
                                      fill="#ef4444"
                                      stroke="#fff"
                                      strokeWidth={isHovered ? 2 : 1.5}
                                    />
                                  )}

                                  {showLabel && (
                                    <text
                                      x={x}
                                      y={paddingTop + chartH + 18}
                                      textAnchor="middle"
                                      fontSize="10"
                                      fontWeight={isHovered ? '800' : '600'}
                                      fill={isHovered ? '#0f172a' : '#64748b'}
                                      className="font-mono select-none"
                                    >
                                      {t.date.slice(5)}
                                    </text>
                                  )}
                                </g>
                              );
                            })}
                          </svg>

                          {hoveredItem && hoveredTimelineIdx !== null && (() => {
                            const timelineXRatio = chartW > 0 ? (getX(hoveredTimelineIdx) - paddingX) / chartW : 0;
                            const isRightSide = timelineXRatio > 0.55;

                            return (
                              <div
                                className="absolute bg-stone-900/95 text-white text-xs px-3.5 py-2.5 rounded-xl shadow-xl backdrop-blur-xs pointer-events-none z-20 space-y-1 transition-all border border-stone-700/60 whitespace-nowrap min-w-[210px]"
                                style={{
                                  left: `${timelineXRatio * 100}%`,
                                  transform: isRightSide ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)',
                                  top: '8px',
                                }}
                              >
                                <div className="font-extrabold text-stone-200 border-b border-stone-700/80 pb-1 flex items-center justify-between gap-3">
                                  <span>Ngày {hoveredItem.date}</span>
                                  <span className="text-[10px] text-stone-400 font-mono">
                                    {hoveredItem.total > 0
                                      ? `AC: ${Math.round((hoveredItem.acCount / hoveredItem.total) * 100)}%`
                                      : 'Chưa nộp bài'}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-4 text-[11px]">
                                  <span className="flex items-center gap-1.5 text-orange-300">
                                    <span className="w-2 h-2 rounded-full bg-orange-500" />
                                    Tổng bài nộp:
                                  </span>
                                  <strong className="font-mono text-white">{hoveredItem.total}</strong>
                                </div>
                                <div className="flex items-center justify-between gap-4 text-[11px]">
                                  <span className="flex items-center gap-1.5 text-emerald-300">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                    Bài đạt (AC):
                                  </span>
                                  <strong className="font-mono text-emerald-300">{hoveredItem.acCount}</strong>
                                </div>
                                <div className="flex items-center justify-between gap-4 text-[11px]">
                                  <span className="flex items-center gap-1.5 text-rose-300">
                                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                                    Bài làm sai (!AC):
                                  </span>
                                  <strong className="font-mono text-rose-300">{hoveredItem.failedCount}</strong>
                                </div>
                              </div>
                            );
                          })()}

                          <div className="flex flex-wrap items-center justify-center gap-6 mt-3 text-xs font-bold text-stone-600">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                              <span>Bài tập đã giải</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                              <span>Bài tập AC</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                              <span>Bài làm sai (!AC)</span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs flex flex-col h-[430px]">
                      <DonutChart
                        data={(overviewData.donuts.verdictDistribution || []).map((v: any) => ({
                          name: v.name,
                          value: v.value,
                          percent: v.percent,
                        }))}
                        title="TỶ LỆ KẾT QUẢ CHẤM"
                        subtitle="Phân bố các bài nộp theo verdict"
                        className="h-full flex flex-col"
                      />
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs flex flex-col h-[430px]">
                      <DonutChart
                        data={(overviewData.donuts.languageDistribution || []).map((l: any) => ({
                          name: l.name,
                          value: l.value,
                          percent: l.percent,
                        }))}
                        title="NGÔN NGỮ SỬ DỤNG"
                        subtitle="Tỷ lệ ngôn ngữ lập trình nộp"
                        className="h-full flex flex-col"
                      />
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs flex flex-col h-[430px]">
                      <DonutChart
                        data={(overviewData.donuts.topicDistribution || []).map((t: any) => ({
                          name: t.name,
                          value: t.value,
                          percent: t.percent,
                        }))}
                        title="CHỦ ĐỀ ĐÃ THỰC HÀNH"
                        subtitle="Phân bố số bài nộp theo kỹ năng"
                        className="h-full flex flex-col"
                      />
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {activeTab === 'evaluation' && (
            <StudentEvaluationTab groupId={groupId} studentId={studentId} />
          )}

          {activeTab === 'skills' && (
            <div className="space-y-6 animate-fadeIn">
              {skillsLoading ? (
                <div className="py-24 flex flex-col items-center justify-center space-y-2 bg-white rounded-3xl border border-stone-200">
                  <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
                  <p className="text-xs text-stone-500 font-bold">Đang tải biểu đồ năng lực kỹ năng...</p>
                </div>
              ) : skillsData ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[10.5px] font-bold text-stone-400 uppercase">Độ thành thạo TB</span>
                      <p className="text-2xl font-black text-blue-600 font-mono mt-1">
                        {skillsData.summary.averageMastery}%
                      </p>
                      <span className="text-[10px] text-stone-500">
                        {skillsWithData.length} kỹ năng có dữ liệu
                      </span>
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[10.5px] font-bold text-stone-400 uppercase">Tỷ lệ AC tổng</span>
                      <p className="text-2xl font-black text-emerald-600 font-mono mt-1">
                        {skillsData.summary.overallAccuracy}%
                      </p>
                      <span className="text-[10px] text-emerald-700 font-medium">
                        {skillsData.summary.correctAttempts}/{skillsData.summary.totalAttempts} bài đạt
                      </span>
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[10.5px] font-bold text-stone-400 uppercase">Rủi ro trung bình</span>
                      <p
                        className={`text-2xl font-black font-mono mt-1 ${
                          skillsData.summary.averageRisk >= 70
                            ? 'text-rose-600'
                            : skillsData.summary.averageRisk > 50
                            ? 'text-orange-600'
                            : 'text-stone-900'
                        }`}
                      >
                        {skillsData.summary.averageRisk}%
                      </p>
                      {skillsData.summary.averageRisk > 50 && (
                        <span className="text-[10px] text-orange-800 font-bold bg-orange-100 px-2 py-0.5 rounded-full inline-block mt-0.5">
                          ⚠ Cần can thiệp
                        </span>
                      )}
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[10.5px] font-bold text-blue-800 uppercase">Mạnh nhất</span>
                      <p className="text-sm font-bold text-stone-900 truncate mt-1">
                        {strongestSkill?.subtopic || 'Chưa có'}
                      </p>
                      <span className="text-[11px] font-black text-blue-700 font-mono">
                        {strongestSkill?.masteryScore || 0}%
                      </span>
                    </div>

                    <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs">
                      <span className="text-[10.5px] font-bold text-orange-800 uppercase">Cần củng cố</span>
                      <p className="text-sm font-bold text-stone-900 truncate mt-1">
                        {needReinforceSkill?.subtopic || 'Chưa có'}
                      </p>
                      <span className="text-[11px] font-black text-orange-700 font-mono">
                        Rủi ro: {needReinforceSkill?.riskScore || 0}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-5 bg-white border border-stone-200/90 rounded-3xl p-5 shadow-xs flex flex-col items-center justify-between">
                      <div className="w-full text-left border-b border-stone-150 pb-3 flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-800">
                              BIỂU ĐỒ NĂNG LỰC TỪNG SKILL
                            </h4>
                            {skillsWithData.length > 0 && (
                              <span className="text-[10px] font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
                                Top {radarSkills.length} có dữ liệu
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-stone-500 font-normal mt-0.5">
                            Phân tích song song mức độ thành thạo và mức độ rủi ro ({radarSkills.length > 0 ? `Top ${radarSkills.length} kỹ năng có dữ liệu` : 'kỹ năng có dữ liệu'})
                          </p>
                        </div>
                      </div>

                      <div className="py-4 flex-1 flex items-center justify-center w-full">
                        {radarSkills.length === 0 ? (
                          <div className="py-16 text-center text-stone-400 text-xs italic">
                            Chưa có kỹ năng nào có dữ liệu để vẽ biểu đồ
                          </div>
                        ) : (
                          <RadarChart
                            data={radarSkills.map((s: any) => ({
                              label: s.subtopic,
                              mastery: s.masteryScore,
                              risk: s.riskScore,
                              subCount: s.totalSubmissions,
                            }))}
                            size={340}
                            onSkillClick={(tag) => {
                              const found = skillsWithData.find((s: any) => s.subtopic === tag);
                              if (found) setInspectingSkill(found);
                            }}
                          />
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-7 bg-white border border-stone-200/90 rounded-3xl p-5 shadow-xs space-y-4">
                      <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-800">
                          SO SÁNH CÁC CHỈ SỐ NĂNG LỰC
                        </h4>
                        <span className="text-xs font-bold text-stone-600 bg-stone-100 px-2.5 py-0.5 rounded-full border border-stone-200">
                          {skillsWithData.length} kỹ năng có dữ liệu
                        </span>
                      </div>

                      <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                        {skillsWithData.length === 0 ? (
                          <div className="py-16 text-center text-stone-400 text-xs italic bg-stone-50/50 rounded-2xl border border-stone-200">
                            Học viên chưa có dữ liệu kỹ năng nào được ghi nhận
                          </div>
                        ) : (
                          skillsWithData.map((s: any) => (
                            <div
                              key={s.subtopic}
                              className="p-4 bg-stone-50/70 border border-stone-200 rounded-2xl space-y-2.5 text-left hover:border-orange-300 transition-all cursor-pointer group"
                              onClick={() => setInspectingSkill(s)}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <h5 className="font-bold text-stone-900 group-hover:text-orange-600 transition-colors text-xs md:text-sm truncate">
                                  {s.subtopic}
                                </h5>
                                <div className="flex items-center gap-1.5 shrink-0 text-[10.5px] font-mono font-bold">
                                  <span className="bg-blue-50 text-blue-800 px-2 py-0.5 rounded border border-blue-200">
                                    M: {s.masteryScore}%
                                  </span>
                                  <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                                    AC: {s.accuracy}%
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded border ${
                                      s.riskScore >= 70
                                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                                        : s.riskScore > 50
                                        ? 'bg-orange-50 text-orange-800 border-orange-200'
                                        : 'bg-stone-100 text-stone-700 border-stone-200'
                                    }`}
                                  >
                                    R: {s.riskScore}%
                                  </span>
                                </div>
                              </div>

                              <div className="space-y-1.5 text-[11px]">
                                <div className="flex items-center justify-between text-stone-600">
                                  <span>1. Điểm thành thạo</span>
                                  <span className="font-mono font-bold text-blue-700">{s.masteryScore}%</span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-stone-200 overflow-hidden">
                                  <div className="h-full bg-blue-600 rounded-full" style={{ width: `${s.masteryScore}%` }} />
                                </div>

                                <div className="flex items-center justify-between text-stone-600 pt-0.5">
                                  <span>2. Tỷ lệ AC</span>
                                  <span className="font-mono font-bold text-emerald-700">{s.accuracy}%</span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-stone-200 overflow-hidden">
                                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${s.accuracy}%` }} />
                                </div>

                                <div className="flex items-center justify-between text-stone-600 pt-0.5">
                                  <span>3. Mức độ rủi ro</span>
                                  <span
                                    className={`font-mono font-bold ${
                                      s.riskScore >= 70 ? 'text-rose-600' : s.riskScore > 50 ? 'text-orange-600' : 'text-stone-700'
                                    }`}
                                  >
                                    {s.riskScore}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-stone-200 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      s.riskScore >= 70 ? 'bg-rose-500' : s.riskScore > 50 ? 'bg-orange-500' : 'bg-stone-400'
                                    }`}
                                    style={{ width: `${s.riskScore}%` }}
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-1 border-t border-stone-150 text-[10.5px]">
                                <span className="text-stone-500">
                                  {s.totalSubmissions} lượt nộp ({s.correctSubmissions} bài đạt)
                                  {s.consecutiveFailures >= 2 && (
                                    <span className="text-rose-600 font-bold ml-2">
                                      • ⚠ {s.consecutiveFailures} lần làm sai liên tiếp
                                    </span>
                                  )}
                                </span>
                                <span className="text-orange-600 font-bold flex items-center gap-0.5 group-hover:underline">
                                  Xem thêm <ChevronRight className="w-3 h-3" />
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 px-3 py-1.5 rounded-xl text-stone-600 w-64 shadow-inner focus-within:border-orange-500">
                    <Search className="w-4 h-4 text-stone-400 shrink-0" />
                    <input
                      type="text"
                      placeholder="Tìm bài tập..."
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && fetchHistory()}
                      className="bg-transparent border-none outline-none text-xs text-stone-800 placeholder-stone-400 w-full font-medium"
                    />
                  </div>

                  <select
                    value={historyVerdict}
                    onChange={(e) => {
                      setHistoryVerdict(e.target.value);
                      setHistoryPage(1);
                    }}
                    className="px-3 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 outline-none cursor-pointer"
                  >
                    <option value="ALL">Tất cả kết quả</option>
                    <option value="AC">Accepted (AC)</option>
                    <option value="WA">Wrong Answer (WA)</option>
                    <option value="TLE">Time Limit (TLE)</option>
                    <option value="RTE">Runtime Error (RTE)</option>
                    <option value="CE">Compile Error (CE)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={fetchHistory}
                  className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-none"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Làm mới</span>
                </button>
              </div>

              {historyLoading ? (
                <div className="py-24 flex flex-col items-center justify-center space-y-2 bg-white rounded-3xl border border-stone-200">
                  <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
                  <p className="text-xs text-stone-500 font-bold">Đang tải lịch sử nộp bài...</p>
                </div>
              ) : historyData && historyData.submissions ? (
                <div className="space-y-2.5">
                  {historyData.submissions.length === 0 ? (
                    <div className="p-12 text-center text-stone-400 text-xs italic bg-white rounded-2xl border border-stone-200">
                      Chưa có bài nộp nào phù hợp với bộ lọc
                    </div>
                  ) : (
                    historyData.submissions.map((sub: any) => {
                      const vBadge = getVerdictBadge(sub.verdict, sub.score);
                      return (
                        <div
                          key={sub.id}
                          className="bg-white border border-stone-200 hover:border-orange-300 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div
                              className={`min-w-[72px] px-2 py-2 rounded-xl flex flex-col items-center justify-center border font-mono shrink-0 shadow-2xs ${vBadge.boxClass}`}
                            >
                              <span className="text-xs font-black">{sub.score}/100</span>
                              <span className="text-[11px] uppercase font-extrabold tracking-wider">{vBadge.short}</span>
                            </div>

                            <div className="space-y-1.5 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-xs md:text-sm font-bold text-stone-900 truncate">
                                  {sub.problemTitle || 'Bài tập'}
                                </h4>
                                <span className={`px-2 py-0.5 rounded-md text-[10.5px] border ${vBadge.badgeClass}`}>
                                  {vBadge.short} • {vBadge.label}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 text-[10.5px] font-bold">
                                  {sub.skillTag}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 flex-wrap text-[11px] text-stone-500 font-medium">
                                <span className="font-mono text-stone-700 font-bold px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200">
                                  {sub.language?.toUpperCase()}
                                </span>
                                <span>•</span>
                                <span className="flex items-center gap-1 text-orange-600 font-bold" title="Thời gian làm bài">
                                  <Clock className="w-3.5 h-3.5 text-orange-500" />
                                  Làm trong: {formatDuration(sub.durationSeconds)}
                                </span>
                                <span>•</span>
                                <span title="Thời gian chạy test">Chạy: {sub.runtimeMs} ms</span>
                                <span>•</span>
                                <span title="Thời điểm nộp bài">Nộp: {new Date(sub.createdAt).toLocaleString('vi-VN')}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {sub.masteryScore !== null && sub.riskScore !== null && (
                              <div className="flex items-center gap-1.5 text-[10.5px] font-mono font-bold">
                                <span className="px-2 py-1 bg-blue-50 text-blue-800 rounded-lg border border-blue-200" title="Thành thạo M tại thời điểm nộp">
                                  M: {sub.masteryScore}%
                                </span>
                                <span
                                  className={`px-2 py-1 rounded-lg border ${
                                    sub.riskScore >= 70
                                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                                      : sub.riskScore > 50
                                      ? 'bg-orange-50 text-orange-800 border-orange-200'
                                      : 'bg-stone-100 text-stone-700 border-stone-200'
                                  }`}
                                  title="Rủi ro R tại thời điểm nộp"
                                >
                                  R: {sub.riskScore}%
                                </span>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => fetchSubmissionDetail(sub.id)}
                              className="px-3.5 py-1.5 bg-orange-50 hover:bg-orange-500 text-orange-600 hover:text-white border border-orange-200 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
                            >
                              <FileCode className="w-3.5 h-3.5" />
                              <span>Xem Code</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {historyData.totalPages > 1 && (
                    <div className="flex items-center justify-between pt-3 text-xs text-stone-600 font-bold">
                      <span>
                        Trang {historyData.page} / {historyData.totalPages} ({historyData.total} bài nộp)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={historyPage <= 1}
                          onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1 bg-white border border-stone-200 rounded-lg disabled:opacity-40 cursor-pointer"
                        >
                          Trước
                        </button>
                        <button
                          type="button"
                          disabled={historyPage >= historyData.totalPages}
                          onClick={() => setHistoryPage((p) => p + 1)}
                          className="px-3 py-1 bg-white border border-stone-200 rounded-lg disabled:opacity-40 cursor-pointer"
                        >
                          Sau
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}

          {activeTab === 'alerts' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-800">
                    CÁC CẢNH BÁO VƯỢT NGƯỠNG TỪ BÀI NỘP
                  </h4>
                  <p className="text-[11px] text-stone-500 font-normal mt-0.5">
                    Hệ thống tự động phát hiện khi rủi ro R &gt; 50% hoặc thành thạo M &lt; 30%. Giảng viên có thể gửi ghi chú riêng cho học viên.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={fetchAlerts}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-none"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Làm mới</span>
                </button>
              </div>

              {alertsLoading ? (
                <div className="py-24 flex flex-col items-center justify-center space-y-2 bg-white rounded-3xl border border-stone-200">
                  <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
                  <p className="text-xs text-stone-500 font-bold">Đang tải danh sách cảnh báo...</p>
                </div>
              ) : alertsData && alertsData.alerts ? (
                <div className="space-y-3.5">
                  {alertsData.alerts.length === 0 ? (
                    <div className="p-12 text-center text-stone-400 text-xs italic bg-white rounded-2xl border border-stone-200">
                      Không có cảnh báo rủi ro nào cho học viên này
                    </div>
                  ) : (
                    alertsData.alerts.map((al: any) => {
                      const isHigh = al.alertLevel === 'HIGH';
                      return (
                        <div
                          key={al.id}
                          className={`rounded-2xl p-5 border text-left space-y-3 shadow-xs transition-all ${
                            isHigh ? 'bg-rose-50/40 border-rose-200' : 'bg-orange-50/40 border-orange-200'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-150 pb-2.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black uppercase font-mono ${
                                  isHigh ? 'bg-rose-600 text-white' : 'bg-orange-500 text-white'
                                }`}
                              >
                                {isHigh ? 'Rủi ro cao' : 'Rủi ro TB-Cao'}
                              </span>
                              <h5 className="font-bold text-stone-900 text-xs md:text-sm">
                                Kỹ năng: {al.skillTag}
                              </h5>
                              <span className="text-xs text-stone-500">
                                • Bài tập: <strong className="text-stone-700">{al.problemTitle}</strong>
                              </span>
                            </div>

                            <span className="text-[11px] text-stone-400 font-medium">
                              {new Date(al.createdAt).toLocaleString('vi-VN')}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-stone-600">Lý do kích hoạt:</span>
                            {al.reasons.map((r: any, rIdx: number) => (
                              <span
                                key={rIdx}
                                className="px-2 py-0.5 rounded-md bg-white border border-stone-300 text-[11px] font-bold text-stone-800 shadow-2xs"
                              >
                                {r.type === 'RISK' ? `Rủi ro: ${r.value}% (Ngưỡng: ${r.threshold}%)` : `Thành thạo: ${r.value}% (Dưới ngưỡng: ${r.threshold}%)`}
                              </span>
                            ))}
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <button
                              type="button"
                              onClick={() => fetchSubmissionDetail(al.submissionId)}
                              className="text-xs text-stone-600 font-bold hover:text-orange-600 flex items-center gap-1 cursor-pointer bg-transparent border-none"
                            >
                              <FileCode className="w-3.5 h-3.5" />
                              <span>Xem bài nộp liên quan</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedAlertNoteId(expandedAlertNoteId === al.id ? null : al.id)
                              }
                              className="px-3 py-1.5 bg-white hover:bg-orange-50 text-orange-600 border border-orange-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>{expandedAlertNoteId === al.id ? 'Đóng ô ghi chú' : 'Ghi chú cho học viên'}</span>
                            </button>
                          </div>

                          {al.teacherNotes && al.teacherNotes.length > 0 && (
                            <div className="p-3 bg-white border border-stone-200 rounded-xl space-y-2 text-xs">
                              <span className="font-bold text-stone-700 block">Ghi chú đã gửi:</span>
                              {al.teacherNotes.map((n: any, nIdx: number) => (
                                <div key={nIdx} className="p-2 bg-stone-50 rounded-lg border border-stone-150">
                                  <div className="flex items-center justify-between text-[10px] text-stone-400">
                                    <strong className="text-orange-600">{n.teacherName}</strong>
                                    <span>{new Date(n.createdAt).toLocaleString('vi-VN')}</span>
                                  </div>
                                  <p className="text-stone-800 mt-1">{n.text}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {expandedAlertNoteId === al.id && (
                            <div className="mt-2 p-4 bg-white border border-orange-200 rounded-2xl space-y-3 animate-fadeIn">
                              <h6 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                                <Send className="w-3.5 h-3.5 text-orange-600" />
                                <span>Gửi nhận xét / chỉ dẫn học tập tới tab "Thông báo" của học viên</span>
                              </h6>

                              {noteSuccess[al.id] && (
                                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-bold flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                  <span>{noteSuccess[al.id]}</span>
                                </div>
                              )}

                              <textarea
                                rows={3}
                                placeholder="Nhập lời nhắc, gợi ý kiến thức hoặc giao bài tập bổ trợ cho học viên..."
                                value={noteInputs[al.id]?.text || ''}
                                onChange={(e) =>
                                  setNoteInputs((prev) => ({
                                    ...prev,
                                    [al.id]: { text: e.target.value, submitting: false },
                                  }))
                                }
                                className="w-full p-3 bg-stone-50 border border-stone-200 rounded-xl text-xs outline-none focus:border-orange-500 focus:bg-white resize-y"
                              />

                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setExpandedAlertNoteId(null)}
                                  className="px-3 py-1.5 bg-stone-100 text-stone-600 rounded-xl text-xs font-bold cursor-pointer border-none"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={!noteInputs[al.id]?.text?.trim() || noteInputs[al.id]?.submitting}
                                  onClick={() => handleSendNote(al.id)}
                                  className="px-4 py-1.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer border-none shadow-sm"
                                >
                                  {noteInputs[al.id]?.submitting ? (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>Đang gửi...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Send className="w-3.5 h-3.5" />
                                      <span>Gửi thông báo</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ) : null}
            </div>
          )}

        </div>
      </div>

      {inspectingSkill && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-5 animate-fadeIn text-left">
            <div className="flex items-center justify-between border-b border-stone-150 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[10.5px] font-bold">
                  {inspectingSkill.categoryLabel || inspectingSkill.category || 'Kỹ năng'}
                </span>
                {inspectingSkill.riskScore > 50 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black">
                    ⚠ Nguy cơ cao
                  </span>
                )}
                <h3 className="text-base font-extrabold text-stone-900 ml-1">
                  Kỹ năng: {inspectingSkill.subtopic}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => {
                  setInspectingSkill(null);
                  setHoveredProgressionIdx(null);
                }}
                className="p-1.5 text-stone-400 hover:text-stone-700 rounded-xl border-none cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3.5">
              <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-2xl">
                <span className="text-[10.5px] font-bold text-blue-900 uppercase">Điểm thành thạo (M)</span>
                <p className="text-2xl font-black text-blue-700 font-mono mt-1">
                  {inspectingSkill.masteryScore}%
                </p>
                <span className="text-[10px] text-blue-600 font-medium">Đánh giá theo trọng số thời gian</span>
              </div>

              <div className="p-4 bg-emerald-50/50 border border-emerald-200 rounded-2xl">
                <span className="text-[10.5px] font-bold text-emerald-900 uppercase">Tỷ lệ nộp đúng (AC)</span>
                <p className="text-2xl font-black text-emerald-700 font-mono mt-1">
                  {inspectingSkill.accuracy}%
                </p>
                <span className="text-[10px] text-emerald-600 font-medium">
                  {inspectingSkill.correctSubmissions}/{inspectingSkill.totalSubmissions} lượt nộp đạt kết quả AC
                </span>
              </div>

              <div className="p-4 bg-orange-50/50 border border-orange-200 rounded-2xl">
                <span className="text-[10.5px] font-bold text-orange-900 uppercase">Mức độ rủi ro (R)</span>
                <p className="text-2xl font-black text-orange-700 font-mono mt-1">
                  {inspectingSkill.riskScore}%
                </p>
                {inspectingSkill.consecutiveFailures >= 2 && (
                  <span className="text-[10px] text-rose-700 font-bold block mt-0.5">
                    ⚠ {inspectingSkill.consecutiveFailures} bài sai liên tiếp
                  </span>
                )}
              </div>
            </div>

            <div className="border border-stone-200 rounded-2xl p-4 bg-stone-50/30 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-150 pb-2.5">
                <div>
                  <h5 className="text-xs font-black uppercase text-stone-900">
                    TIẾN TRÌNH KỸ NĂNG QUA CÁC LẦN NỘP
                  </h5>
                  <p className="text-[10.5px] text-stone-500">
                    Biến thiên điểm năng lực ({inspectingSkill.progression?.length || 0} lần nộp)
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-3 text-xs font-bold">
                    <span className="flex items-center gap-1 text-blue-600">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Thành thạo (M)
                    </span>
                    <span className="flex items-center gap-1 text-orange-600">
                      <span className="w-2.5 h-2.5 rounded-full bg-orange-600" /> Rủi ro (R)
                    </span>
                  </div>

                  <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-xl text-[10px]">
                    <button
                      type="button"
                      onClick={() => setSkillScopeFilter('all')}
                      className={`px-2 py-0.5 rounded font-bold border-none cursor-pointer ${
                        skillScopeFilter === 'all' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 bg-transparent'
                      }`}
                    >
                      Tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() => setSkillScopeFilter('recent10')}
                      className={`px-2 py-0.5 rounded font-bold border-none cursor-pointer ${
                        skillScopeFilter === 'recent10' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 bg-transparent'
                      }`}
                    >
                      10 gần nhất
                    </button>
                  </div>
                </div>
              </div>

              {(() => {
                let progression: Array<{ attempt: number; isAc: boolean; masteryScore: number; riskScore: number; createdAt: string; verdict?: string; score?: number }> =
                  inspectingSkill.progression || [];
                if (skillScopeFilter === 'recent10') {
                  progression = progression.slice(-10);
                }

                if (progression.length === 0) {
                  return <p className="text-center text-xs text-stone-400 py-6 italic">Chưa có lần nộp bài nào</p>;
                }

                const width = 780;
                const height = 200;
                const pX = 35;
                const pT = 20;
                const pB = 35;
                const cW = width - pX * 2;
                const cH = height - pT - pB;

                const getX = (idx: number) =>
                  progression.length <= 1 ? pX + cW / 2 : pX + (idx / (progression.length - 1)) * cW;
                const getY = (val: number) => pT + cH - (Math.max(0, Math.min(100, val)) / 100) * cH;

                const mPoints = progression.map((p, i) => `${getX(i)},${getY(p.masteryScore)}`).join(' ');
                const rPoints = progression.map((p, i) => `${getX(i)},${getY(p.riskScore)}`).join(' ');

                const hoveredItem = hoveredProgressionIdx !== null ? progression[hoveredProgressionIdx] : null;

                return (
                  <div className="relative pt-1">
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      className="w-full h-auto max-h-56 select-none overflow-visible"
                      onMouseLeave={() => setHoveredProgressionIdx(null)}
                    >
                      <defs>
                        <linearGradient id="progMasteryGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.18" />
                          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                        </linearGradient>
                        <linearGradient id="progRiskGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f97316" stopOpacity="0.18" />
                          <stop offset="100%" stopColor="#f97316" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {[0, 25, 50, 75, 100].map((sc) => {
                        const y = getY(sc);
                        return (
                          <g key={sc}>
                            <line
                              x1={pX}
                              y1={y}
                              x2={width - pX}
                              y2={y}
                              stroke="#e2e8f0"
                              strokeWidth="1"
                              strokeDasharray={sc === 0 ? undefined : '4 4'}
                            />
                            {(sc === 0 || sc === 50 || sc === 100) && (
                              <text
                                x={pX - 6}
                                y={y + 3.5}
                                textAnchor="end"
                                fontSize="9"
                                fontWeight="bold"
                                fill="#94a3b8"
                                className="font-mono select-none"
                              >
                                {sc}%
                              </text>
                            )}
                          </g>
                        );
                      })}

                      <line x1={pX} y1={pT} x2={pX} y2={pT + cH} stroke="#cbd5e1" strokeWidth="1" />
                      <line x1={pX} y1={pT + cH} x2={width - pX} y2={pT + cH} stroke="#cbd5e1" strokeWidth="1" />

                      {progression.length > 1 && (
                        <polygon
                          points={`${getX(0)},${pT + cH} ${mPoints} ${getX(progression.length - 1)},${pT + cH}`}
                          fill="url(#progMasteryGrad)"
                        />
                      )}

                      {progression.length > 1 && (
                        <polygon
                          points={`${getX(0)},${pT + cH} ${rPoints} ${getX(progression.length - 1)},${pT + cH}`}
                          fill="url(#progRiskGrad)"
                        />
                      )}

                      <path
                        d={`M ${mPoints}`}
                        fill="none"
                        stroke="#3b82f6"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d={`M ${rPoints}`}
                        fill="none"
                        stroke="#f97316"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />

                      {hoveredProgressionIdx !== null && (
                        <line
                          x1={getX(hoveredProgressionIdx)}
                          y1={pT}
                          x2={getX(hoveredProgressionIdx)}
                          y2={pT + cH}
                          stroke="#94a3b8"
                          strokeDasharray="3 3"
                          strokeWidth="1.5"
                        />
                      )}

                      {progression.map((_, i) => {
                        const x = getX(i);
                        const colWidth = cW / Math.max(1, progression.length - 1);
                        return (
                          <rect
                            key={`prog-hover-${i}`}
                            x={x - colWidth / 2}
                            y={pT}
                            width={colWidth}
                            height={cH + pB}
                            fill="transparent"
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredProgressionIdx(i)}
                          />
                        );
                      })}

                      {progression.map((p, i) => {
                        const x = getX(i);
                        const isHovered = hoveredProgressionIdx === i;
                        const step = progression.length <= 15 ? 1 : Math.ceil(progression.length / 12);
                        const showLabel = i === 0 || i === progression.length - 1 || i % step === 0;

                        return (
                          <g key={i} className="pointer-events-none">
                            <circle
                              cx={x}
                              cy={getY(p.masteryScore)}
                              r={isHovered ? 5.5 : 3.5}
                              fill="#2563eb"
                              stroke="#fff"
                              strokeWidth={isHovered ? 2.5 : 1.5}
                            />
                            <circle
                              cx={x}
                              cy={getY(p.riskScore)}
                              r={isHovered ? 5.5 : 3.5}
                              fill="#ea580c"
                              stroke="#fff"
                              strokeWidth={isHovered ? 2.5 : 1.5}
                            />

                            <circle
                              cx={x}
                              cy={pT + cH + 8}
                              r={isHovered ? 4.5 : 3}
                              fill={p.isAc ? '#10b981' : '#ef4444'}
                              stroke={isHovered ? '#fff' : undefined}
                              strokeWidth={isHovered ? 1.5 : undefined}
                            />

                            {showLabel && (
                              <text
                                x={x}
                                y={pT + cH + 22}
                                textAnchor="middle"
                                fontSize="9"
                                fontWeight={isHovered ? '800' : '600'}
                                fill={isHovered ? '#0f172a' : '#64748b'}
                                className="font-mono select-none"
                              >
                                #{p.attempt || i + 1}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>

                    {hoveredItem && hoveredProgressionIdx !== null && (() => {
                      const progXRatio = cW > 0 ? (getX(hoveredProgressionIdx) - pX) / cW : 0;
                      const isRightSide = progXRatio > 0.55;

                      return (
                        <div
                          className="absolute bg-stone-900/95 text-white text-xs px-3.5 py-2.5 rounded-xl shadow-xl backdrop-blur-xs pointer-events-none z-30 space-y-1.5 transition-all border border-stone-700/60 whitespace-nowrap min-w-[220px]"
                          style={{
                            left: `${progXRatio * 100}%`,
                            transform: isRightSide ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)',
                            top: '8px',
                          }}
                        >
                          <div className="font-extrabold text-stone-200 border-b border-stone-700/80 pb-1 flex items-center justify-between gap-3">
                            <span className="flex items-center gap-1.5 shrink-0">
                              <span className="font-mono text-orange-400 font-black">#{hoveredItem.attempt}</span>
                              <span className="text-stone-300 font-bold">• Lần nộp thứ {hoveredItem.attempt}</span>
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono shrink-0 ${
                                hoveredItem.isAc
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              }`}
                            >
                              {hoveredItem.verdict || (hoveredItem.isAc ? 'AC' : 'WA')} ({hoveredItem.score ?? (hoveredItem.isAc ? 100 : 0)}đ)
                            </span>
                          </div>

                          <div className="space-y-1 text-[11px]">
                            <div className="flex items-center justify-between gap-4">
                              <span className="flex items-center gap-1.5 text-blue-300">
                                <span className="w-2 h-2 rounded-full bg-blue-400" />
                                Thành thạo (M):
                              </span>
                              <strong className="font-mono text-blue-300 font-bold">{hoveredItem.masteryScore}%</strong>
                            </div>

                            <div className="flex items-center justify-between gap-4">
                              <span className="flex items-center gap-1.5 text-orange-300">
                                <span className="w-2 h-2 rounded-full bg-orange-400" />
                                Rủi ro (R):
                              </span>
                              <strong className="font-mono text-orange-300 font-bold">{hoveredItem.riskScore}%</strong>
                            </div>

                            {hoveredItem.createdAt && (
                              <div className="text-[10px] text-stone-400 pt-0.5 border-t border-stone-800">
                                {new Date(hoveredItem.createdAt).toLocaleString('vi-VN')}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setInspectingSkill(null);
                  setHoveredProgressionIdx(null);
                }}
                className="px-5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl text-xs cursor-pointer border-none"
              >
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedSubmissionId && (
        <div className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 md:p-6 animate-fadeIn">
          <div className="bg-stone-50 w-full max-w-4xl lg:max-w-5xl max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-scaleUp text-left border border-stone-200">
            <div className="p-4 sm:p-5 bg-white border-b border-stone-200 shrink-0 shadow-2xs">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 pr-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                      <Code2 className="w-4 h-4" />
                    </div>
                    <h4 className="text-base sm:text-lg font-black text-stone-900 truncate">
                      {submissionDetail?.submission?.problem?.title || 'Chi tiết bài nộp'}
                    </h4>
                    {submissionDetail?.submission?.language && (
                      <span className="px-2.5 py-0.5 rounded-md bg-stone-100 text-stone-700 font-mono text-xs font-bold border border-stone-200">
                        {submissionDetail.submission.language.toUpperCase()}
                      </span>
                    )}
                    {submissionDetail?.submission && (() => {
                      const vb = getVerdictBadge(submissionDetail.submission.verdict, submissionDetail.submission.score);
                      return (
                        <span className={`px-2.5 py-0.5 rounded-md text-xs border ${vb.badgeClass}`}>
                          {vb.short} • {vb.label}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap text-xs text-stone-500 font-medium mt-1.5">
                    <span>Học viên: <strong className="text-stone-800">{studentName}</strong> {sbd ? `(${sbd})` : ''}</span>
                    <span>•</span>
                    <span className="flex items-center gap-1 text-orange-600 font-bold" title="Thời gian làm bài">
                      <Clock className="w-3.5 h-3.5 text-orange-500" />
                      Làm trong: {formatDuration(submissionDetail?.submission?.durationSeconds)}
                    </span>
                    <span>•</span>
                    <span>Nộp lúc: {submissionDetail?.submission?.createdAt ? new Date(submissionDetail.submission.createdAt).toLocaleString('vi-VN') : 'N/A'}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedSubmissionId(null)}
                  className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-all border-none cursor-pointer shrink-0"
                  title="Đóng chi tiết (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex items-center gap-2 pt-4 border-t border-stone-150 mt-3 -mb-1">
                <button
                  type="button"
                  onClick={() => setSubmissionModalTab('results_code')}
                  className={`pb-2.5 px-3 sm:px-4 text-xs font-extrabold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
                    submissionModalTab === 'results_code'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <FileCode className="w-4 h-4" />
                  <span>1. Kết quả & Đáp án nộp</span>
                  {submissionDetail?.submission && (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-stone-100 text-stone-700 font-mono font-bold">
                      {submissionDetail.submission.score}/100đ
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSubmissionModalTab('ai_feedback')}
                  className={`pb-2.5 px-3 sm:px-4 text-xs font-extrabold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
                    submissionModalTab === 'ai_feedback'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>2. Nhận xét & Đánh giá từ AI</span>
                  {submissionDetail?.aiComment ? (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-amber-100 text-amber-800 font-bold border border-amber-200">
                      Có phân tích
                    </span>
                  ) : (
                    <span className="text-[10px] text-stone-400 font-normal">(Chưa có)</span>
                  )}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-stone-50/80">
              {detailLoading ? (
                <div className="py-28 flex flex-col items-center justify-center space-y-3 bg-white rounded-3xl border border-stone-200">
                  <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
                  <p className="text-xs text-stone-500 font-bold">Đang tải mã nguồn và kết quả chấm...</p>
                </div>
              ) : submissionDetail ? (() => {
                const parsedLogs = parseSubmissionDetailedLogs(
                  submissionDetail.submission?.detailedLogs,
                  submissionDetail.submission?.verdict,
                  submissionDetail.submission?.totalCases,
                  submissionDetail.submission?.passedCases
                );
                const vBadge = getVerdictBadge(
                  submissionDetail.submission?.verdict,
                  submissionDetail.submission?.score
                );
                const codeLines = (submissionDetail.submission?.code || '').split('\n');
                const filteredTestCases = parsedLogs.testCases.filter((tc) => {
                  if (testCaseFilter === 'ac') return tc.isAc;
                  if (testCaseFilter === 'failed') return !tc.isAc;
                  return true;
                });
                const parsedAi = parseAiComment(submissionDetail.aiComment);

                if (submissionModalTab === 'results_code') {
                  return (
                    <div className="space-y-5">
                      {submissionDetail.snapshot && (
                        <div className="p-3.5 bg-gradient-to-r from-orange-50 to-blue-50 border border-stone-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                          <div>
                            <span className="text-[10px] font-black text-stone-500 uppercase tracking-wide">
                              Điểm năng lực ghi nhận tại thời điểm nộp:
                            </span>
                            <p className="text-xs text-stone-800 font-bold mt-0.5">
                              Kỹ năng: {submissionDetail.submission.skillTag}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 text-xs font-mono font-black">
                            <span className="px-2.5 py-1 bg-blue-100 text-blue-900 rounded-lg border border-blue-200">
                              Thành thạo M: {submissionDetail.snapshot.masteryScore}%
                            </span>
                            <span
                              className={`px-2.5 py-1 rounded-lg border ${
                                submissionDetail.snapshot.riskScore >= 70
                                  ? 'bg-rose-100 text-rose-900 border-rose-300'
                                  : 'bg-orange-100 text-orange-900 border-orange-300'
                              }`}
                            >
                              Rủi ro R: {submissionDetail.snapshot.riskScore}%
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="p-3.5 bg-white rounded-2xl border border-stone-200 shadow-2xs text-left space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">Điểm số</span>
                          <p className="text-xl font-black font-mono text-stone-900">
                            {submissionDetail.submission.score}/100
                          </p>
                          <div className="w-full bg-stone-100 h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                submissionDetail.submission.score === 100
                                  ? 'bg-emerald-500'
                                  : submissionDetail.submission.score > 0
                                  ? 'bg-orange-500'
                                  : 'bg-rose-400'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(0, submissionDetail.submission.score))}%` }}
                            />
                          </div>
                        </div>

                        <div className="p-3.5 bg-white rounded-2xl border border-stone-200 shadow-2xs text-left space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">Kết quả</span>
                          <p className="text-xl font-black font-mono truncate" style={{ color: vBadge.color }}>
                            {vBadge.short}
                          </p>
                          <span className="text-[11px] font-bold text-stone-500 block truncate">
                            {vBadge.label}
                          </span>
                        </div>

                        <div className="p-3.5 bg-white rounded-2xl border border-stone-200 shadow-2xs text-left space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">Kết quả test case</span>
                          <p className="text-xl font-black font-mono text-stone-900">
                            {parsedLogs.passedCount}/{parsedLogs.totalCount}
                          </p>
                          <span className="text-[11px] font-bold text-stone-500 block">
                            {parsedLogs.totalCount > 0
                              ? `${Math.round((parsedLogs.passedCount / parsedLogs.totalCount) * 100)}% test đúng`
                              : 'Chưa có test'}
                          </span>
                        </div>

                        <div className="p-3.5 bg-white rounded-2xl border border-stone-200 shadow-2xs text-left space-y-1">
                          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">Thời gian chạy</span>
                          <p className="text-xl font-black font-mono text-stone-900">
                            {submissionDetail.submission.runtimeMs} ms
                          </p>
                          <div className="flex items-center gap-1 text-[10.5px] text-stone-500 font-medium truncate">
                            {parsedLogs.maxTimeStr && (
                              <span title="Test chạy lâu nhất">Max: <strong className="text-amber-700">{parsedLogs.maxTimeStr}</strong></span>
                            )}
                            {parsedLogs.maxMemoryStr && (
                              <span title="Bộ nhớ tiêu thụ lớn nhất">• <strong className="text-blue-700">{parsedLogs.maxMemoryStr}</strong></span>
                            )}
                            {!parsedLogs.maxTimeStr && !parsedLogs.maxMemoryStr && (
                              <span>Thời gian tổng</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {parsedLogs.compilerError && (
                        <div className="rounded-2xl bg-stone-100/90 border border-stone-200 p-4 font-mono text-xs shadow-2xs space-y-2.5">
                          <div className="flex items-center justify-between border-b border-stone-200 pb-2.5">
                            <div className="flex items-center gap-2 text-rose-700 font-bold">
                              <Terminal className="w-4 h-4 text-purple-600" />
                              <span>THÔNG BÁO TỪ TRÌNH BIÊN DỊCH (COMPILATION ERROR LOG)</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(parsedLogs.compilerError || '');
                                setCopiedErrorSuccess(true);
                                setTimeout(() => setCopiedErrorSuccess(false), 2000);
                              }}
                              className="px-2.5 py-1 bg-white hover:bg-stone-200 text-stone-700 rounded-lg text-[11px] font-sans font-bold flex items-center gap-1.5 cursor-pointer transition-all border border-stone-200 shadow-2xs"
                            >
                              {copiedErrorSuccess ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-stone-500" />
                              )}
                              <span>{copiedErrorSuccess ? 'Đã sao chép' : 'Sao chép lỗi'}</span>
                            </button>
                          </div>
                          <pre className="text-rose-800 bg-[#f8f9fa] border border-stone-200 rounded-xl p-3.5 whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed max-h-60 overflow-y-auto pr-2 select-text font-medium">
                            {parsedLogs.compilerError}
                          </pre>
                        </div>
                      )}

                      {parsedLogs.subtaskReports.length > 0 && (
                        <div className="p-3.5 bg-white border border-stone-200 rounded-2xl shadow-2xs space-y-2">
                          <span className="text-xs font-black text-stone-700 uppercase flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-orange-500" />
                            Kết quả theo Subtask:
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {parsedLogs.subtaskReports.map((st, i) => (
                              <span
                                key={i}
                                className="px-3 py-1 bg-stone-100 text-stone-800 rounded-xl text-xs font-bold border border-stone-200"
                              >
                                {st}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {parsedLogs.testCases.length > 0 && (
                        <div className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs space-y-3.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-150 pb-3">
                            <div className="flex items-center gap-2">
                              <Cpu className="w-4 h-4 text-orange-500" />
                              <h5 className="text-xs font-black text-stone-800 uppercase tracking-wide">
                                Chi tiết chạy từng Test Case ({parsedLogs.testCases.length})
                              </h5>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setTestCaseFilter('all')}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                                  testCaseFilter === 'all'
                                    ? 'bg-stone-800 text-white border-stone-800'
                                    : 'bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-200'
                                }`}
                              >
                                Tất cả ({parsedLogs.testCases.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setTestCaseFilter('ac')}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                                  testCaseFilter === 'ac'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                }`}
                              >
                                Đúng ({parsedLogs.passedCount})
                              </button>
                              <button
                                type="button"
                                onClick={() => setTestCaseFilter('failed')}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                                  testCaseFilter === 'failed'
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                }`}
                              >
                                Sai ({parsedLogs.testCases.length - parsedLogs.passedCount})
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                            {filteredTestCases.map((tc, idx) => (
                              <div
                                key={idx}
                                className={`p-3 rounded-xl border flex flex-col justify-between gap-2 text-xs transition-all ${
                                  tc.isAc
                                    ? 'bg-emerald-50/70 border-emerald-200 text-stone-800'
                                    : 'bg-rose-50/70 border-rose-200 text-stone-800'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2 min-w-0">
                                    {tc.isAc ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    ) : (
                                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                    )}
                                    <span className="font-extrabold text-stone-900 truncate">{tc.name}</span>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10.5px] border shrink-0 ${
                                      tc.isAc
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                        : 'bg-rose-100 text-rose-800 border-rose-300'
                                    }`}
                                  >
                                    {tc.verdict}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-stone-600 font-mono pt-1 border-t border-stone-200/60">
                                  <div className="flex items-center gap-2.5 flex-wrap">
                                    {tc.time && (
                                      <span
                                        className={`flex items-center gap-1 ${
                                          tc.time === parsedLogs.maxTimeStr ? 'text-amber-800 font-bold' : ''
                                        }`}
                                        title="Thời gian thực thi test"
                                      >
                                        <Clock className="w-3 h-3 text-stone-400" />
                                        {tc.time}
                                        {tc.time === parsedLogs.maxTimeStr && (
                                          <span className="text-[9px] px-1 bg-amber-100 text-amber-800 rounded font-sans font-bold">
                                            Lâu nhất
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {tc.memory && (
                                      <span
                                        className={`flex items-center gap-1 ${
                                          tc.memory === parsedLogs.maxMemoryStr ? 'text-blue-800 font-bold' : ''
                                        }`}
                                        title="Bộ nhớ RAM tiêu thụ"
                                      >
                                        <HardDrive className="w-3 h-3 text-stone-400" />
                                        {tc.memory}
                                        {tc.memory === parsedLogs.maxMemoryStr && (
                                          <span className="text-[9px] px-1 bg-blue-100 text-blue-800 rounded font-sans font-bold">
                                            RAM Max
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-bold text-stone-700 font-mono shrink-0">
                                    {tc.score}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-stone-700 uppercase flex items-center gap-1.5">
                            <FileCode className="w-4 h-4 text-orange-500" />
                            Đáp án nộp của học viên ({codeLines.length} dòng):
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(submissionDetail.submission?.code || '');
                              setCopiedCodeSuccess(true);
                              setTimeout(() => setCopiedCodeSuccess(false), 2000);
                            }}
                            className="px-3 py-1 bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
                          >
                            {copiedCodeSuccess ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-stone-500" />
                            )}
                            <span>{copiedCodeSuccess ? 'Đã sao chép!' : 'Sao chép Code'}</span>
                          </button>
                        </div>

                        <div className="border border-stone-200 rounded-2xl overflow-hidden bg-[#f8f9fa] shadow-2xs">
                          <div className="px-4 py-2.5 bg-stone-100 border-b border-stone-200 flex items-center justify-between text-xs font-mono text-stone-600">
                            <span className="font-bold text-stone-800 uppercase">
                              CODE {submissionDetail.submission?.language || 'CPP'}
                            </span>
                            <span className="font-medium text-stone-500">{codeLines.length} dòng</span>
                          </div>
                          <div className="p-4 overflow-x-auto max-h-96 font-mono text-xs leading-relaxed select-text flex bg-[#f8f9fa]">
                            <div className="select-none pr-3.5 text-right text-stone-400 border-r border-stone-200 shrink-0 font-mono font-bold text-xs">
                              {codeLines.map((_: string, i: number) => (
                                <div key={i}>{i + 1}</div>
                              ))}
                            </div>
                            <pre className="pl-4 text-stone-800 font-mono whitespace-pre tab-4 text-xs font-medium leading-relaxed">
                              <code>{submissionDetail.submission?.code || '// Không có mã nguồn'}</code>
                            </pre>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {parsedAi && (parsedAi.isStructured || parsedAi.rawText) ? (
                      parsedAi.isStructured ? (
                        <>
                          {parsedAi.overview && (
                            <div className="p-4 sm:p-5 bg-gradient-to-br from-amber-50 to-orange-50/60 border border-amber-200 rounded-2xl space-y-2.5 shadow-2xs">
                              <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs uppercase tracking-wide">
                                <Sparkles className="w-4 h-4 text-amber-600" />
                                <span>Tổng quan đánh giá kết quả bài làm:</span>
                              </div>
                              <div className="text-xs text-amber-950 leading-relaxed font-sans">
                                {renderCleanAiTokens(parsedAi.overview)}
                              </div>
                            </div>
                          )}

                          {parsedAi.whyFailed && (() => {
                            const isAllCorrect =
                              parsedAi.whyFailed.toLowerCase().includes('hoàn toàn chính xác') ||
                              parsedAi.whyFailed.toLowerCase().includes('không có lỗi');

                            return (
                              <div
                                className={`p-4 sm:p-5 rounded-2xl border space-y-2.5 shadow-2xs ${
                                  isAllCorrect
                                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                                    : 'bg-rose-50/80 border-rose-200 text-rose-950'
                                }`}
                              >
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                  <div className="flex items-center gap-2 font-extrabold text-xs uppercase tracking-wide">
                                    {isAllCorrect ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                    ) : (
                                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                                    )}
                                    <span>
                                      {isAllCorrect
                                        ? 'Xác thực đầu ra & Tính đúng đắn của giải thuật:'
                                        : 'Phân tích nguyên nhân lỗi sai & đối chiếu đầu ra:'}
                                    </span>
                                  </div>

                                  {parsedAi.errorLine && (
                                    <span className="px-2.5 py-0.5 rounded-md bg-white/80 border border-current text-xs font-mono font-bold">
                                      Vị trí cần chú ý: Dòng #{parsedAi.errorLine}
                                    </span>
                                  )}
                                </div>

                                <div className="text-xs leading-relaxed font-sans">
                                  {renderCleanAiTokens(parsedAi.whyFailed)}
                                </div>
                              </div>
                            );
                          })()}

                          {parsedAi.strengths.length > 0 && (
                            <div className="p-4 sm:p-5 bg-white border border-stone-200 rounded-2xl space-y-3 shadow-2xs">
                              <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-xs uppercase tracking-wide">
                                <ThumbsUp className="w-4 h-4 text-emerald-600" />
                                <span>Điểm sáng ghi nhận trong bài làm ({parsedAi.strengths.length}):</span>
                              </div>
                              <div className="space-y-2">
                                {parsedAi.strengths.map((str, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/60 border border-emerald-150 text-xs text-stone-800"
                                  >
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                    <div className="flex-1 leading-relaxed">
                                      {renderCleanAiTokens(str)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {parsedAi.howToFix && (
                            <div className="p-4 sm:p-5 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-2.5 shadow-2xs">
                              <div className="flex items-center gap-2 text-sky-900 font-extrabold text-xs uppercase tracking-wide">
                                <Lightbulb className="w-4 h-4 text-sky-600" />
                                <span>Chỉ dẫn phương pháp & Lý thuyết cốt lõi:</span>
                              </div>
                              <div className="text-xs text-sky-950 leading-relaxed font-sans">
                                {renderCleanAiTokens(parsedAi.howToFix)}
                              </div>
                            </div>
                          )}

                          {parsedAi.fixSnippet && parsedAi.fixSnippet.trim() && (
                            <div className="p-4 bg-white border border-stone-200 rounded-2xl space-y-2 shadow-2xs">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-black text-stone-800 uppercase flex items-center gap-1.5">
                                  <Code2 className="w-4 h-4 text-orange-500" />
                                  Đoạn mã gợi ý sửa đổi:
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(parsedAi.fixSnippet || '');
                                    setCopiedCodeSuccess(true);
                                    setTimeout(() => setCopiedCodeSuccess(false), 2000);
                                  }}
                                  className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-xs font-bold transition-all border border-stone-200 flex items-center gap-1 cursor-pointer"
                                >
                                  {copiedCodeSuccess ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5 text-stone-500" />
                                  )}
                                  <span>{copiedCodeSuccess ? 'Đã sao chép' : 'Sao chép gợi ý'}</span>
                                </button>
                              </div>
                              <pre className="p-3.5 bg-[#f8f9fa] text-stone-800 border border-stone-200 font-mono text-xs rounded-xl overflow-x-auto leading-relaxed select-text font-medium">
                                <code>{parsedAi.fixSnippet}</code>
                              </pre>
                            </div>
                          )}

                          {parsedAi.improvements.length > 0 && (
                            <div className="p-4 sm:p-5 bg-white border border-stone-200 rounded-2xl space-y-3 shadow-2xs">
                              <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-xs uppercase tracking-wide">
                                <Target className="w-4 h-4 text-indigo-600" />
                                <span>Khuyến nghị tối ưu & mở rộng tư duy ({parsedAi.improvements.length}):</span>
                              </div>
                              <div className="space-y-2">
                                {parsedAi.improvements.map((imp, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-start gap-2.5 p-3 rounded-xl bg-indigo-50/60 border border-indigo-150 text-xs text-stone-800"
                                  >
                                    <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                                    <div className="flex-1 leading-relaxed">
                                      {renderCleanAiTokens(imp)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="p-5 bg-white border border-stone-200 rounded-2xl space-y-3 shadow-2xs">
                          <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs uppercase tracking-wide border-b border-stone-150 pb-2.5">
                            <Sparkles className="w-4 h-4 text-amber-600" />
                            <span>Nhận xét và phân tích bài làm từ AI:</span>
                          </div>
                          <div className="text-xs text-stone-800 leading-relaxed">
                            {renderCleanAiTokens(parsedAi.rawText || '')}
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="py-24 text-center flex flex-col items-center justify-center space-y-3 bg-white rounded-3xl border border-stone-200">
                        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center">
                          <Sparkles className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <h5 className="text-sm font-bold text-stone-800">
                            Chưa có nhận xét AI cho bài nộp này
                          </h5>
                          <p className="text-xs text-stone-400 max-w-sm">
                            Bài nộp chưa ghi nhận phân tích từ trợ lý AI hoặc đang trong tiến trình đánh giá.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })() : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
