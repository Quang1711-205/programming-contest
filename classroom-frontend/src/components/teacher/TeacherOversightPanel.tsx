import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, ShieldAlert, Award, TrendingUp, TrendingDown, AlertCircle, AlertTriangle,
  Info, Search, RefreshCw, CheckCircle2, ChevronRight, X, Sparkles,
  Clock, Check, Eye, MessageSquare, BookOpen, Code2,
  ChevronDown, ChevronUp, Copy, FileText, Lightbulb, Bot, Send, ShieldCheck, Flag, ArrowRight, ArrowLeft,
  ExternalLink, UserCheck, Calendar, Activity, Zap, BarChart2, LineChart, Target, ShieldOff, Sliders
} from 'lucide-react';
import teacherMonitorService, {
  type GroupLearnersLevelResponse,
  type LearnerLevelSummary,
  type TeacherAlertDto,
  type LearnerSkillDetailResponse,
  type AlertPriority,
  type AlertStatus,
  type AlertEventHistoryItem,
} from '../../services/teacherMonitorService';
import { SkillsRadarChart } from './SkillsRadarChart';
import { ClassAnalyticsOverview } from './ClassAnalyticsOverview';

interface TeacherOversightPanelProps {
  groupId: string;
  groupName?: string;
  onViewRawStream?: () => void;
}

export const TeacherOversightPanel: React.FC<TeacherOversightPanelProps> = ({
  groupId,
  groupName,
  onViewRawStream,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<GroupLearnersLevelResponse | null>(null);
  const [alerts, setAlerts] = useState<TeacherAlertDto[]>([]);
  const [alertsLoading, setAlertsLoading] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<'overview' | 'learners' | 'alerts'>('overview');

  const [learnerSearch, setLearnerSearch] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [interventionFilter, setInterventionFilter] = useState<string>('ALL');
  const [learnerSortField, setLearnerSortField] = useState<'name' | 'progressPct' | 'recentScore' | 'dktMasteryPercent' | 'lgbDropoutRisk'>('lgbDropoutRisk');
  const [learnerSortDir, setLearnerSortDir] = useState<'asc' | 'desc'>('desc');
  const [learnerPage, setLearnerPage] = useState<number>(1);
  const LEARNER_PAGE_SIZE = 10;

  const [alertStatusFilter, setAlertStatusFilter] = useState<string>('UNRESOLVED');
  const [alertPriorityFilter, setAlertPriorityFilter] = useState<string>('ALL');
  const [alertSearch, setAlertSearch] = useState<string>('');
  const [alertPage, setAlertPage] = useState<number>(1);
  const [alertTotalPages, setAlertTotalPages] = useState<number>(1);
  const [alertTotalItems, setAlertTotalItems] = useState<number>(0);
  const [selectedEventHistoryAlert, setSelectedEventHistoryAlert] = useState<TeacherAlertDto | null>(null);

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [studentDetail, setStudentDetail] = useState<LearnerSkillDetailResponse | null>(null);
  const [studentDetailLoading, setStudentDetailLoading] = useState<boolean>(false);
  const [drawerActiveTab, setDrawerActiveTab] = useState<'overview' | 'lessons' | 'submissions' | 'skills' | 'risk' | 'agent' | 'remedial' | 'notes'>('overview');
  const [selectedSubmissionCode, setSelectedSubmissionCode] = useState<any | null>(null);
  const [timelineSkillTag, setTimelineSkillTag] = useState<string>('Basic Code');
  const [hoveredDataPoint, setHoveredDataPoint] = useState<any | null>(null);
  const [expandedDecisionIds, setExpandedDecisionIds] = useState<Set<string>>(new Set());
  const [copiedDecisionId, setCopiedDecisionId] = useState<string | null>(null);
  const [selectedDecisionDetail, setSelectedDecisionDetail] = useState<{ decision: any; decisionNum: number } | null>(null);
  const [decisionPage, setDecisionPage] = useState<number>(1);
  const [decisionLimit, setDecisionLimit] = useState<number>(5);
  const [overviewAlertPage, setOverviewAlertPage] = useState<number>(1);
  const [overviewAlertLimit, setOverviewAlertLimit] = useState<number>(3);
  const [attentionPage, setAttentionPage] = useState<number>(1);
  const [attentionExpanded, setAttentionExpanded] = useState<boolean>(false);

  const toggleDecisionExpanded = (id: string) => {
    setExpandedDecisionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyDecisionCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedDecisionId(id);
    setTimeout(() => setCopiedDecisionId(null), 2000);
  };

  const renderInlineMarkdown = (text: string) => {
    if (!text) return null;
    const clean = text
      .replace(/`undefined reference to [`']?([a-zA-Z0-9_]+)[`']*[`']?/g, "`undefined reference to '$1'`")
      .replace(/`undefined reference to '([a-zA-Z0-9_]+)'`['`]+/g, "`undefined reference to '$1'`");
    const tokenRegex = /(\*\*.*?\*\*|`[^`\n]+`)/g;
    const parts = clean.split(tokenRegex);
    return (
      <>
        {parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
            return (
              <strong key={i} className="font-extrabold text-slate-900">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
            return (
              <code
                key={i}
                className="px-1.5 py-0.5 mx-0.5 font-mono text-[11px] font-bold bg-amber-100 text-amber-950 border border-amber-300/70 rounded shadow-2xs inline-block"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <span key={i}>{part}</span>;
        })}
      </>
    );
  };

  const renderPedagogicalHint = (rawContent: string) => {
    if (!rawContent) return null;

    const lines = rawContent.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return null;

    return (
      <div className="space-y-2.5">
        {lines.map((line, idx) => {
          const cleanLine = line.replace(/^([*\-•]|\d+\.)\s*/, '').trim();

          let icon = <Lightbulb className="w-4 h-4 text-amber-600" />;
          let badgeText = 'Chỉ dẫn sư phạm';
          let badgeColor = 'bg-amber-100 text-amber-800 border-amber-200';
          let cardBg = 'bg-amber-50/40 border-amber-200/80';

          const lower = cleanLine.toLowerCase();
          if (lower.startsWith('đánh giá') || lower.includes('lý do chưa đạt') || lower.includes('cần phải') || lower.includes('khắc phục')) {
            icon = <Lightbulb className="w-4 h-4 text-amber-600" />;
            badgeText = 'Đánh giá lý do & Hướng dẫn khắc phục';
            badgeColor = 'bg-amber-100 text-amber-900 border-amber-300';
            cardBg = 'bg-amber-50/50 border-amber-200/90';
          } else if (lower.includes('chi tiết câu lệnh') || lower.includes('mã nguồn') || lower.includes('học sinh đã viết') || lower.includes('dòng')) {
            icon = <Code2 className="w-4 h-4 text-emerald-600" />;
            badgeText = 'Mã nguồn học sinh đã viết';
            badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-200';
            cardBg = 'bg-emerald-50/40 border-emerald-200/80';
          } else if (lower.includes('đối chiếu') || lower.includes('đáp án mẫu') || lower.includes('kỳ vọng') || lower.includes('chuẩn')) {
            icon = <Target className="w-4 h-4 text-purple-600" />;
            badgeText = 'Đối chiếu với Đáp án mẫu';
            badgeColor = 'bg-purple-100 text-purple-800 border-purple-200';
            cardBg = 'bg-purple-50/40 border-purple-200/80';
          } else if (lower.includes('kết quả chấm bài') || lower.includes('trạng thái') || lower.includes('điểm')) {
            icon = <Award className="w-4 h-4 text-blue-600" />;
            badgeText = 'Kết quả nộp & Trạng thái';
            badgeColor = 'bg-blue-100 text-blue-800 border-blue-200';
            cardBg = 'bg-blue-50/40 border-blue-200/80';
          }

          return (
            <div
              key={idx}
              className={`p-3.5 rounded-xl border ${cardBg} flex items-start gap-3 transition-all shadow-2xs hover:shadow-xs`}
            >
              <div className="p-2 rounded-xl bg-white shadow-2xs shrink-0 mt-0.5 border border-slate-100">
                {icon}
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${badgeColor}`}>
                    {badgeText}
                  </span>
                </div>
                <div className="text-xs text-slate-800 leading-relaxed font-medium">
                  {renderInlineMarkdown(cleanLine)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderCompilerDiagnostics = (rawErrorLog: string | undefined, verdict?: string) => {
    let cleanLog = (rawErrorLog || '').split('=== AI_FEEDBACK ===')[0];
    cleanLog = cleanLog.split('{\n  "errorLine":')[0];
    cleanLog = cleanLog.split('{\n  "overview":')[0];
    cleanLog = cleanLog.trim();

    if (!cleanLog && !verdict) {
      return (
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-xs italic">
          Không có thông báo lỗi từ trình biên dịch cho lần nộp này.
        </div>
      );
    }

    const isMissingMain =
      cleanLog.includes("undefined reference to `main'") ||
      cleanLog.includes("undefined reference to 'main'") ||
      cleanLog.includes("undefined reference to `main`");
    const isSyntaxError =
      cleanLog.toLowerCase().includes('syntax error') ||
      cleanLog.toLowerCase().includes('expected') ||
      cleanLog.toLowerCase().includes('was not declared');
    const isWrongAnswer = verdict === 'WRONG_ANSWER' || verdict === 'WA';

    const sanitizedLines = cleanLog
      .split(/\r?\n/)
      .map((line) => line.replace(/`([^`\n]*?)'/g, "'$1'").replace(/`([^`\n]*?)`/g, "'$1'").trim())
      .filter(Boolean);

    return (
      <div className="space-y-3">
        <div className="p-4 bg-rose-50/80 border border-rose-200 rounded-2xl space-y-2.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200/70 pb-2">
            <div className="flex items-center gap-2 text-rose-900 font-bold text-xs">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-extrabold uppercase tracking-wide">
                Chẩn đoán Kỹ thuật & Nguyên nhân Thất bại
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {isMissingMain ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-200/80 text-rose-900 border border-rose-300">
                  Lỗi liên kết (Linker Error): Thiếu hàm main()
                </span>
              ) : isSyntaxError ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-200/80 text-rose-900 border border-rose-300">
                  Lỗi cú pháp (Syntax Error)
                </span>
              ) : isWrongAnswer ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-200/80 text-amber-900 border border-amber-300">
                  Sai kết quả kiểm thử (Wrong Answer)
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-200/80 text-rose-900 border border-rose-300">
                  {verdict || 'Lỗi biên dịch'}
                </span>
              )}
            </div>
          </div>

          <div className="text-xs text-rose-950 space-y-1.5 leading-relaxed">
            {isMissingMain ? (
              <>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-rose-900 shrink-0">• Hiện tượng:</span>
                  <span>Trình liên kết hệ thống (GNU Linker <code>ld</code>) không tìm thấy hàm điểm bắt đầu thực thi <code>main()</code> của chương trình C++.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-rose-900 shrink-0">• Nguyên nhân mã nguồn:</span>
                  <span>Học sinh nộp bài mới chỉ có dòng chú thích (comment) hoặc chưa định nghĩa hàm <code>int main() &#123; ... &#125;</code>, dẫn đến trình biên dịch dừng ở giai đoạn tạo tệp thực thi.</span>
                </div>
                <div className="flex items-start gap-2 text-rose-800 font-medium">
                  <span className="font-bold shrink-0">• Hướng xử lý:</span>
                  <span>Cần hướng dẫn học sinh viết cấu trúc chương trình hoàn chỉnh với thư viện chuẩn <code>#include &lt;iostream&gt;</code> và hàm <code>int main()</code>.</span>
                </div>
              </>
            ) : isWrongAnswer ? (
              <>
                <div className="flex items-start gap-2">
                  <span className="font-bold text-amber-900 shrink-0">• Hiện tượng:</span>
                  <span>Chương trình biên dịch thành công nhưng kết quả in ra không trùng khớp với đáp án chuẩn của bài toán.</span>
                </div>
                <div className="flex items-start gap-2 text-amber-800 font-medium">
                  <span className="font-bold shrink-0">• Hướng xử lý:</span>
                  <span>Rà soát lại điều kiện lặp, khởi tạo giá trị biến và định dạng in theo yêu cầu đề bài.</span>
                </div>
              </>
            ) : (
              <div className="flex items-start gap-2">
                <span className="font-bold text-rose-900 shrink-0">• Hiện tượng:</span>
                <span>Trình biên dịch phát hiện sai sót trong cấu trúc câu lệnh hoặc khai báo biến.</span>
              </div>
            )}
          </div>
        </div>

        {sanitizedLines.length > 0 && (
          <div className="p-3.5 bg-slate-900 text-slate-100 rounded-2xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[10.5px] font-mono border-b border-slate-800 pb-1.5">
              <span className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-blue-400" />
                Thông báo gốc từ trình biên dịch (Đã chuẩn hóa & Loại bỏ payload hệ thống):
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                {sanitizedLines.length} dòng thông báo
              </span>
            </div>

            <div className="space-y-1 font-mono text-[11px] leading-relaxed">
              {sanitizedLines.map((line, idx) => {
                const isHighlight = line.includes('undefined reference') || line.includes('error:');
                return (
                  <div
                    key={idx}
                    className={`px-2.5 py-1 rounded-lg flex items-start gap-2.5 ${
                      isHighlight
                        ? 'bg-rose-950/80 text-rose-300 border border-rose-800/80 font-bold'
                        : 'text-slate-300 bg-slate-800/40'
                    }`}
                  >
                    <span className="text-slate-500 text-[10px] select-none w-5 text-right shrink-0">
                      {idx + 1}
                    </span>
                    <span className="break-all">{line}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const uniqueSkillsSummary = useMemo(() => {
    if (!studentDetail) return [];

    if (studentDetail.skills && studentDetail.skills.length > 0) {
      return studentDetail.skills.map((s: any) => {
        const rawM = typeof s.latestMastery === 'number' ? s.latestMastery : (s.masteryPercent ?? 50);
        const rawR = typeof s.latestRisk === 'number' ? s.latestRisk : (s.riskPercent ?? 20);
        const m = Math.round(rawM * 10) / 10;
        const r = Math.round(rawR <= 1 ? rawR * 100 : rawR);
        const isPassing = m >= 70;
        const isBorderline = m >= 50;

        return {
          skillTag: (s.skillTag || s.loTitle || s.loId || 'Basic Code').trim(),
          loId: s.loId,
          loTitle: s.loTitle,
          latestMastery: m,
          latestRisk: r,
          trend: s.trend || (s.consecutiveFailures === 0 ? 'RISING' : s.consecutiveFailures >= 2 ? 'FALLING' : 'STABLE'),
          level: s.level || (r >= 50 ? 4 : !isBorderline ? 3 : !isPassing ? 2 : 1),
          levelLabel:
            s.levelLabel ||
            (r >= 50
              ? 'CẦN_CAN_THIỆP'
              : isPassing
                ? 'THÀNH_THẠO'
                : isBorderline
                  ? 'KHÁ'
                  : 'TRUNG_BÌNH'),
          attemptCount: s.attemptCount || s.totalAttempts || 0,
          totalAttempts: s.totalAttempts || s.attemptCount || 0,
          correctAttempts: s.correctAttempts || 0,
          consecutiveFailures: s.consecutiveFailures ?? 0,
          lastAssessedAt: s.lastAssessedAt || new Date().toISOString(),
          latestVerdict: s.latestVerdict || 'ACCEPTED',
          history: Array.isArray(s.history) ? s.history : [],
        };
      });
    }

    const map = new Map<string, {
      skillTag: string;
      latestMastery: number;
      latestRisk: number;
      trend: string;
      level: number;
      levelLabel: string;
      attemptCount: number;
      consecutiveFailures: number;
      lastAssessedAt: string;
      latestVerdict?: string;
      history: Array<{
        id: string;
        createdAt: string;
        mastery: number;
        risk: number;
        verdict?: string;
        score?: number;
      }>;
    }>();

    const rawAssessments = [...(studentDetail.assessments || [])].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    rawAssessments.forEach((ass) => {
      const tag = (ass.skillTag || 'Basic Code').trim();
      if (!map.has(tag)) {
        map.set(tag, {
          skillTag: tag,
          latestMastery: 50,
          latestRisk: 20,
          trend: 'STABLE',
          level: ass.level || 2,
          levelLabel: ass.levelLabel || 'KHÁ',
          attemptCount: 0,
          consecutiveFailures: 0,
          lastAssessedAt: ass.createdAt,
          latestVerdict: ass.verdict,
          history: [],
        });
      }

      const item = map.get(tag)!;
      item.attemptCount++;
      const m = typeof ass.dktMasteryPercent === 'number' ? ass.dktMasteryPercent : 50;
      const rRaw = typeof ass.lgbDropoutRisk === 'number' ? ass.lgbDropoutRisk : 0.2;
      const r = Math.round(rRaw <= 1 ? rRaw * 100 : rRaw);

      item.latestMastery = Math.round(m * 10) / 10;
      item.latestRisk = r;
      item.trend = ass.trend || item.trend;
      item.level = ass.level || item.level;
      item.levelLabel = ass.levelLabel || item.levelLabel;
      item.lastAssessedAt = ass.createdAt;
      item.latestVerdict = ass.verdict || item.latestVerdict;

      if (ass.signals?.observed?.consecutiveFailures) {
        item.consecutiveFailures = ass.signals.observed.consecutiveFailures;
      }

      item.history.push({
        id: ass.id,
        createdAt: ass.createdAt,
        mastery: item.latestMastery,
        risk: item.latestRisk,
        verdict: ass.verdict,
        score: ass.currentScore || ass.assessmentScore,
      });
    });

    if (studentDetail.telemetry?.weakestSkillTitle) {
      const weakTag = studentDetail.telemetry.weakestSkillTitle.trim();
      const rawTelRisk = studentDetail.telemetry.dropoutRisk;
      const telRisk = Math.round(rawTelRisk <= 1 ? rawTelRisk * 100 : rawTelRisk);
      if (map.has(weakTag)) {
        const item = map.get(weakTag)!;
        item.latestRisk = telRisk;
        if (studentDetail.telemetry.masteryPercent) {
          item.latestMastery = Math.round(studentDetail.telemetry.masteryPercent * 10) / 10;
        }
      } else {
        map.set(weakTag, {
          skillTag: weakTag,
          latestMastery: studentDetail.telemetry.masteryPercent || 29.7,
          latestRisk: telRisk,
          trend: 'FALLING',
          level: telRisk >= 70 ? 4 : telRisk >= 40 ? 3 : 2,
          levelLabel: telRisk >= 70 ? 'CẦN_CAN_THIỆP' : telRisk >= 40 ? 'THEO_DÕI' : 'BÌNH_THƯỜNG',
          attemptCount: 16,
          consecutiveFailures: 1,
          lastAssessedAt: studentDetail.telemetry.updatedAt || new Date().toISOString(),
          latestVerdict: 'COMPILATION_ERROR',
          history: [],
        });
      }
    }

    return Array.from(map.values());
  }, [studentDetail]);

  useEffect(() => {
    if (uniqueSkillsSummary.length > 0) {
      const exists = uniqueSkillsSummary.some((s) => s.skillTag === timelineSkillTag);
      if (!exists) {
        setTimelineSkillTag(uniqueSkillsSummary[0].skillTag);
      }
    }
  }, [uniqueSkillsSummary, timelineSkillTag]);

  const avgMastery = useMemo(() => {
    if (uniqueSkillsSummary.length > 0) {
      return (
        Math.round(
          (uniqueSkillsSummary.reduce((acc, s) => acc + s.latestMastery, 0) / uniqueSkillsSummary.length) * 10,
        ) / 10
      );
    }
    return studentDetail?.telemetry?.masteryPercent ?? 50;
  }, [uniqueSkillsSummary, studentDetail]);

  const avgRisk = useMemo(() => {
    if (uniqueSkillsSummary.length > 0) {
      return Math.round(
        uniqueSkillsSummary.reduce((acc, s) => acc + s.latestRisk, 0) / uniqueSkillsSummary.length,
      );
    }
    const rRaw = studentDetail?.telemetry?.dropoutRisk ?? 20;
    return Math.round(rRaw <= 1 ? rRaw * 100 : rRaw);
  }, [uniqueSkillsSummary, studentDetail]);

  const weakestSkill = useMemo(() => {
    if (uniqueSkillsSummary.length === 0) return null;
    return [...uniqueSkillsSummary].sort(
      (a, b) => b.latestRisk - a.latestRisk || a.latestMastery - b.latestMastery,
    )[0];
  }, [uniqueSkillsSummary]);

  const strongestSkill = useMemo(() => {
    if (uniqueSkillsSummary.length === 0) return null;
    return [...uniqueSkillsSummary].sort((a, b) => b.latestMastery - a.latestMastery)[0];
  }, [uniqueSkillsSummary]);

  const [actionAlert, setActionAlert] = useState<TeacherAlertDto | null>(null);
  const [actionType, setActionType] = useState<'ACKNOWLEDGE' | 'MONITORING' | 'RESOLVE' | 'DISMISS' | 'NOTE' | null>(null);
  const [actionNotes, setActionNotes] = useState<string>('');
  const [actionSummary, setActionSummary] = useState<string>('');
  const [actionReason, setActionReason] = useState<string>('');
  const [actionSubmitting, setActionSubmitting] = useState<boolean>(false);

  const [reviewingDecisionId, setReviewingDecisionId] = useState<string | null>(null);
  const [reviewTeacherNotes, setReviewTeacherNotes] = useState<string>('');
  const [reviewApproved, setReviewApproved] = useState<boolean>(true);
  const [reviewSubmitting, setReviewSubmitting] = useState<boolean>(false);

  const [drawerNewNote, setDrawerNewNote] = useState<string>('');
  const [savingDrawerNote, setSavingDrawerNote] = useState<boolean>(false);

  const fetchLearnersOverview = async () => {
    if (!groupId) return;
    setLoading(true);
    try {
      const res = await teacherMonitorService.getGroupLearnersLevel(groupId);
      setData(res);
    } catch (err: any) {
      console.error('Failed to fetch group learners level:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchGroupAlerts = async () => {
    if (!groupId) return;
    setAlertsLoading(true);
    try {
      const res = await teacherMonitorService.getGroupAlerts(groupId, {
        status: alertStatusFilter === 'ALL' ? undefined : alertStatusFilter,
        priority: alertPriorityFilter === 'ALL' ? undefined : alertPriorityFilter,
        page: alertPage,
        limit: 15,
      });
      setAlerts(res.alerts || []);
      setAlertTotalItems(res.totalItems || 0);
      setAlertTotalPages(res.totalPages || 1);
    } catch (err: any) {
      console.error('Failed to fetch group alerts:', err);
    } finally {
      setAlertsLoading(false);
    }
  };

  useEffect(() => {
    fetchLearnersOverview();
    fetchGroupAlerts();
  }, [groupId]);

  useEffect(() => {
    fetchGroupAlerts();
  }, [alertStatusFilter, alertPriorityFilter, alertPage, groupId]);

  const handleOpenStudentDetail = async (studentId: string) => {
    setSelectedStudentId(studentId);
    setStudentDetail(null);
    setStudentDetailLoading(true);
    setDrawerActiveTab('overview');
    setSelectedSubmissionCode(null);
    try {
      const res = await teacherMonitorService.getLearnerSkillDetail(groupId, studentId);
      setStudentDetail(res);
    } catch (err: any) {
      console.error('Failed to fetch student skill detail:', err);
    } finally {
      setStudentDetailLoading(false);
    }
  };

  const handleExecuteAlertAction = async () => {
    if (!actionAlert) return;
    setActionSubmitting(true);
    try {
      if (actionType === 'ACKNOWLEDGE') {
        await teacherMonitorService.acknowledgeAlert(actionAlert.id, actionNotes.trim() || undefined);
      } else if (actionType === 'MONITORING') {
        await teacherMonitorService.markMonitoringAlert(actionAlert.id, actionNotes.trim() || undefined);
      } else if (actionType === 'RESOLVE') {
        if (!actionSummary.trim()) {
          alert('Vui lòng nhập tóm tắt biện pháp đã xử lý.');
          setActionSubmitting(false);
          return;
        }
        await teacherMonitorService.resolveAlert(actionAlert.id, actionSummary.trim(), actionNotes.trim() || undefined);
      } else if (actionType === 'DISMISS') {
        await teacherMonitorService.dismissAlert(
          actionAlert.id,
          actionReason.trim() || 'Giảng viên xác định không cần can thiệp',
          actionNotes.trim() || undefined,
        );
      } else if (actionType === 'NOTE') {
        if (!actionNotes.trim()) {
          alert('Vui lòng nhập nội dung ghi chú.');
          setActionSubmitting(false);
          return;
        }
        await teacherMonitorService.addTeacherNote(actionAlert.id, actionNotes.trim());
      }

      setActionAlert(null);
      setActionType(null);
      setActionNotes('');
      setActionSummary('');
      setActionReason('');
      fetchGroupAlerts();
      fetchLearnersOverview();
      if (selectedStudentId) {
        handleOpenStudentDetail(selectedStudentId);
      }
    } catch (err: any) {
      console.error('Lỗi khi thực hiện thao tác cảnh báo:', err);
      alert(err.response?.data?.message || 'Không thể thực hiện thao tác.');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleReviewDecision = async (decisionId: string) => {
    setReviewSubmitting(true);
    try {
      await teacherMonitorService.reviewPedagogicalDecision(decisionId, {
        approved: reviewApproved,
        teacherNotes: reviewTeacherNotes.trim() || undefined,
      });
      setReviewingDecisionId(null);
      setReviewTeacherNotes('');
      if (selectedStudentId) {
        await handleOpenStudentDetail(selectedStudentId);
      }
      fetchLearnersOverview();
    } catch (err: any) {
      console.error('Failed to review decision:', err);
      alert(err.response?.data?.message || 'Không thể lưu phê duyệt quyết định.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleSaveDrawerNote = async () => {
    if (!studentDetail?.alerts?.length || !drawerNewNote.trim()) return;
    const latestAlert = studentDetail.alerts[0];
    setSavingDrawerNote(true);
    try {
      await teacherMonitorService.addTeacherNote(latestAlert.id, drawerNewNote.trim());
      setDrawerNewNote('');
      if (selectedStudentId) {
        await handleOpenStudentDetail(selectedStudentId);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Không thể lưu ghi chú.');
    } finally {
      setSavingDrawerNote(false);
    }
  };

  const filteredLearners = useMemo(() => {
    if (!data?.learners) return [];
    let list = data.learners.filter((lr) => {
      if (learnerSearch.trim()) {
        const q = learnerSearch.toLowerCase();
        const matchName = lr.name?.toLowerCase().includes(q);
        const matchSbd = lr.sbd?.toLowerCase().includes(q);
        const matchClass = lr.class?.toLowerCase().includes(q);
        const matchSkill = lr.primarySkillTag?.toLowerCase().includes(q);
        if (!matchName && !matchSbd && !matchClass && !matchSkill) return false;
      }
      if (['1', '2', '3', '4'].includes(levelFilter)) {
        if (lr.primaryLevel !== Number(levelFilter)) return false;
      }
      if (interventionFilter !== 'ALL' && lr.interventionState !== interventionFilter) return false;
      return true;
    });

    list.sort((a, b) => {
      let va = a[learnerSortField] as any;
      let vb = b[learnerSortField] as any;
      if (typeof va === 'string') {
        return learnerSortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return learnerSortDir === 'asc' ? (va || 0) - (vb || 0) : (vb || 0) - (va || 0);
    });

    return list;
  }, [data?.learners, learnerSearch, levelFilter, interventionFilter, learnerSortField, learnerSortDir]);

  const paginatedLearners = useMemo(() => {
    const start = (learnerPage - 1) * LEARNER_PAGE_SIZE;
    return filteredLearners.slice(start, start + LEARNER_PAGE_SIZE);
  }, [filteredLearners, learnerPage]);

  const learnerTotalPages = Math.max(1, Math.ceil(filteredLearners.length / LEARNER_PAGE_SIZE));

  const getLevelConfig = (lvl: number) => {
    switch (lvl) {
      case 1:
        return { label: 'Mức 1: Giỏi / Tốt', short: 'Mức 1', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 2:
        return { label: 'Mức 2: Khá', short: 'Mức 2', bg: 'bg-blue-50 text-blue-700 border-blue-200' };
      case 3:
        return { label: 'Mức 3: Trung bình', short: 'Mức 3', bg: 'bg-amber-50 text-amber-800 border-amber-200' };
      case 4:
        return { label: 'Mức 4: Yếu / Kém', short: 'Mức 4', bg: 'bg-rose-50 text-rose-700 border-rose-200' };
      default:
        return { label: 'Chưa phân loại', short: 'Chưa xếp', bg: 'bg-slate-100 text-slate-600 border-slate-200' };
    }
  };

  const getPriorityBadge = (priority: AlertPriority) => {
    switch (priority) {
      case 'CRITICAL':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-700 border border-rose-300">CRITICAL</span>;
      case 'HIGH':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">HIGH</span>;
      case 'MEDIUM':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">MEDIUM</span>;
      case 'LOW':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">LOW</span>;
    }
  };

  const getStatusBadge = (status: AlertStatus) => {
    switch (status) {
      case 'OPEN':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200">Mới phát hiện</span>;
      case 'MONITORING':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">Đang theo dõi</span>;
      case 'WAITING_TEACHER':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200">Chờ giảng viên</span>;
      case 'ACKNOWLEDGED':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200">Đã tiếp nhận</span>;
      case 'IN_PROGRESS':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-purple-50 text-purple-700 border border-purple-200">Đang xử lý</span>;
      case 'RESOLVED':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">Đã giải quyết</span>;
      case 'DISMISSED':
        return <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">Đã đóng / Bỏ qua</span>;
    }
  };

  const getInterventionBadge = (state: string) => {
    switch (state) {
      case 'NEEDS_INTERVENTION':
        return <span className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap inline-block">Cần can thiệp</span>;
      case 'MONITORING':
        return <span className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap inline-block">Đang theo dõi</span>;
      case 'IN_PROGRESS':
        return <span className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap inline-block">Đang xử lý</span>;
      default:
        return <span className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap inline-block">Bình thường</span>;
    }
  };

  const metrics = data?.metrics || {
    totalLearners: data?.totalLearners || 0,
    normalLearners: 0,
    monitoringLearners: 0,
    interventionLearners: 0,
    unresolvedAlertsCount: 0,
    completionRatePct: 0,
    attentionTodayCount: 0,
  };

  const attentionList = data?.attentionToday || [];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50/50 text-slate-800 font-sans space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs shrink-0 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                {groupName ? `Không Gian Quản Lý Lớp Học` : 'Không Gian Quản Lý Lớp Học'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
              <button
                onClick={() => setActiveTab('overview')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === 'overview' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>Tổng quan & Biểu đồ đối sánh</span>
              </button>
              <button
                onClick={() => setActiveTab('learners')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${activeTab === 'learners' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Danh sách người học ({metrics.totalLearners})
              </button>
              <button
                onClick={() => setActiveTab('alerts')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === 'alerts' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <span>Cảnh báo & Can thiệp</span>
                {metrics.unresolvedAlertsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-600 text-white font-black">
                    {metrics.unresolvedAlertsCount}
                  </span>
                )}
              </button>
              {onViewRawStream && (
                <button
                  onClick={onViewRawStream}
                  className="px-3 py-1.5 rounded-lg font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Dòng sự kiện (Raw Stream)</span>
                </button>
              )}
            </div>

            <button
              onClick={() => {
                fetchLearnersOverview();
                fetchGroupAlerts();
              }}
              disabled={loading || alertsLoading}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading || alertsLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Cập nhật</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div
            onClick={() => setActiveTab('learners')}
            className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl cursor-pointer hover:border-blue-300 transition-all"
          >
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Tổng người học</span>
            <div className="text-xl font-black text-slate-900 font-mono mt-1">{metrics.totalLearners}</div>
            <span className="text-[10px] text-slate-400 font-medium">Trong lớp học</span>
          </div>

          <div
            onClick={() => { setInterventionFilter('NORMAL'); setActiveTab('learners'); }}
            className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-xl cursor-pointer hover:border-emerald-300 transition-all"
          >
            <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">Học bình thường</span>
            <div className="text-xl font-black text-emerald-700 font-mono mt-1">{metrics.normalLearners}</div>
            <span className="text-[10px] text-emerald-600 font-medium">Mức 1 & Mức 2</span>
          </div>

          <div
            onClick={() => { setInterventionFilter('MONITORING'); setActiveTab('learners'); }}
            className="p-3 bg-amber-50/50 border border-amber-200 rounded-xl cursor-pointer hover:border-amber-300 transition-all"
          >
            <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">Cần theo dõi</span>
            <div className="text-xl font-black text-amber-700 font-mono mt-1">{metrics.monitoringLearners}</div>
            <span className="text-[10px] text-amber-600 font-medium">Mức 3 / Watchlist</span>
          </div>

          <div
            onClick={() => { setInterventionFilter('NEEDS_INTERVENTION'); setActiveTab('learners'); }}
            className="p-3 bg-rose-50/50 border border-rose-200 rounded-xl cursor-pointer hover:border-rose-300 transition-all"
          >
            <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider block">Cần can thiệp</span>
            <div className="text-xl font-black text-rose-700 font-mono mt-1">{metrics.interventionLearners}</div>
            <span className="text-[10px] text-rose-600 font-medium">Mức 4 / Rủi ro cao</span>
          </div>

          <div
            onClick={() => { setAlertStatusFilter('UNRESOLVED'); setActiveTab('alerts'); }}
            className="p-3 bg-blue-50/50 border border-blue-200 rounded-xl cursor-pointer hover:border-blue-300 transition-all"
          >
            <span className="text-[10px] font-bold text-blue-800 uppercase tracking-wider block">Cảnh báo mở</span>
            <div className="text-xl font-black text-blue-700 font-mono mt-1">{metrics.unresolvedAlertsCount}</div>
            <span className="text-[10px] text-blue-600 font-medium">Đã gộp trùng lặp</span>
          </div>

          <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Tiến độ bình quân</span>
            <div className="text-xl font-black text-slate-900 font-mono mt-1">{metrics.completionRatePct}%</div>
            <div className="w-full bg-slate-200 h-1 rounded-full overflow-hidden mt-1.5">
              <div className="bg-blue-600 h-full rounded-full" style={{ width: `${metrics.completionRatePct}%` }} />
            </div>
          </div>
        </div>

        {attentionList.length > 0 && (() => {
          const totalAtt = attentionList.length;
          const pageSize = 4;
          const totalAttPages = Math.ceil(totalAtt / pageSize) || 1;
          const currentAttPage = Math.min(Math.max(1, attentionPage), totalAttPages);
          const attOffset = (currentAttPage - 1) * pageSize;
          const displayedList = attentionExpanded
            ? attentionList
            : attentionList.slice(attOffset, attOffset + pageSize);

          return (
            <div className="bg-gradient-to-r from-amber-50/80 via-amber-50/50 to-orange-50/60 border border-amber-200/90 rounded-2xl p-4 shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-amber-900 uppercase tracking-wider">
                        Cần chú ý hôm nay
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold border border-rose-200">
                        {totalAtt} trường hợp cần can thiệp
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Học sinh gặp bế tắc liên tiếp, rủi ro bỏ học cao (LightGBM ≥ 60%) hoặc can thiệp AI chưa có tiến triển
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  {totalAtt > pageSize && !attentionExpanded && (
                    <div className="flex items-center gap-1 bg-white/90 border border-amber-200 rounded-xl px-2 py-1 text-xs">
                      <span className="text-[11px] font-bold text-amber-900 mr-1">
                        Trang {currentAttPage}/{totalAttPages}
                      </span>
                      <button
                        onClick={() => setAttentionPage((p) => Math.max(1, p - 1))}
                        disabled={currentAttPage <= 1}
                        className="w-5 h-5 rounded flex items-center justify-center hover:bg-amber-100 text-amber-900 disabled:opacity-30 disabled:cursor-not-allowed font-bold"
                        title="Trang trước"
                      >
                        ‹
                      </button>
                      <button
                        onClick={() => setAttentionPage((p) => Math.min(totalAttPages, p + 1))}
                        disabled={currentAttPage >= totalAttPages}
                        className="w-5 h-5 rounded flex items-center justify-center hover:bg-amber-100 text-amber-900 disabled:opacity-30 disabled:cursor-not-allowed font-bold"
                        title="Trang sau"
                      >
                        ›
                      </button>
                    </div>
                  )}

                  {totalAtt > pageSize && (
                    <button
                      onClick={() => setAttentionExpanded((prev) => !prev)}
                      className="px-2.5 py-1 bg-white hover:bg-amber-100/80 border border-amber-300 rounded-xl text-xs font-bold text-amber-900 flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
                    >
                      <span>{attentionExpanded ? 'Thu gọn' : `Xem tất cả (${totalAtt})`}</span>
                      {attentionExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-amber-700" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-amber-700" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 ${
                attentionExpanded ? 'max-h-[280px] overflow-y-auto pr-1' : ''
              }`}>
                {displayedList.map((att) => (
                  <div
                    key={att.studentId}
                    onClick={() => handleOpenStudentDetail(att.studentId)}
                    className="p-3 bg-white hover:bg-amber-50/80 border border-amber-200/90 hover:border-amber-400 rounded-xl shadow-2xs hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-500 to-rose-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {att.name?.charAt(0) || 'U'}
                        </div>
                        <div className="min-w-0">
                          <div className="font-extrabold text-xs text-slate-900 truncate group-hover:text-blue-700 transition-colors" title={att.name}>
                            {att.name}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            SBD: {att.sbd || '---'}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md text-[10.5px] font-black bg-rose-50 text-rose-700 border border-rose-200 shrink-0 font-mono">
                        {att.lgbDropoutRisk}% Rủi ro
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10.5px] pt-1.5 border-t border-slate-100">
                      <span className="text-slate-500 truncate max-w-[130px]" title={att.weakSkill || 'Kỹ năng yếu'}>
                        🎯 {att.weakSkill || 'Cần can thiệp'}
                      </span>
                      <span className="text-blue-600 font-bold group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 shrink-0">
                        Chi tiết <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {activeTab === 'overview' && (
        <ClassAnalyticsOverview
          learners={data?.learners || []}
          metrics={metrics}
          levelDistribution={data?.levelDistribution || { level1: 0, level2: 0, level3: 0, level4: 0, unclassified: 0 }}
          alerts={alerts}
          submissionStats={data?.submissionStats}
          onSelectStudent={handleOpenStudentDetail}
          onSwitchToLearnersTab={() => setActiveTab('learners')}
        />
      )}

      {(activeTab === 'overview' || activeTab === 'learners') && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs flex-1 flex flex-col min-h-0 overflow-hidden">
          {activeTab === 'overview' && (
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                  Bảng Dữ Liệu Chi Tiết Từng Học Viên
                </h4>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                  {filteredLearners.length} học sinh
                </span>
              </div>
              <button
                onClick={() => setActiveTab('learners')}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
              >
                <span>Xem chế độ bảng đầy đủ</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="p-3 border-b border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-sm">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={learnerSearch}
                  onChange={(e) => { setLearnerSearch(e.target.value); setLearnerPage(1); }}
                  placeholder="Tìm theo tên học sinh, SBD, lớp, kỹ năng..."
                  className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 transition-all"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
                <span className="text-[10px] font-bold text-slate-400 px-1.5 uppercase">Mức:</span>
                {(['ALL', '1', '2', '3', '4'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => { setLevelFilter(lvl); setLearnerPage(1); }}
                    className={`px-2 py-0.5 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${levelFilter === lvl ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                  >
                    {lvl === 'ALL' ? 'Tất cả' : `M${lvl}`}
                  </button>
                ))}
              </div>

              <select
                value={interventionFilter}
                onChange={(e) => { setInterventionFilter(e.target.value); setLearnerPage(1); }}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none cursor-pointer"
              >
                <option value="ALL">Tất cả tình trạng can thiệp</option>
                <option value="NORMAL">Bình thường</option>
                <option value="MONITORING">Đang theo dõi</option>
                <option value="IN_PROGRESS">Đang xử lý</option>
                <option value="NEEDS_INTERVENTION">Cần can thiệp</option>
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-400">
                <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                <span className="text-xs font-bold">Đang tải danh sách người học...</span>
              </div>
            ) : filteredLearners.length === 0 ? (
              <div className="py-20 text-center text-slate-400 space-y-2">
                <Users className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs font-semibold">Không tìm thấy người học phù hợp với bộ lọc hiện tại.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider sticky top-0 z-10 select-none">
                    <th className="py-3.5 pl-4 pr-3 min-w-[200px] w-[22%]">Người học</th>
                    <th className="py-3.5 px-3 min-w-[130px] w-[14%]">Tiến độ học tập</th>
                    <th className="py-3.5 px-2 min-w-[90px] w-[10%] text-center">Điểm gần nhất</th>
                    <th className="py-3.5 px-3 min-w-[170px] w-[18%]">Kỹ năng trọng tâm / Cần củng cố</th>
                    <th className="py-3.5 px-3 min-w-[125px] w-[12%] text-center">DKT Mastery</th>
                    <th className="py-3.5 px-3 min-w-[125px] w-[12%] text-center">Rủi ro LightGBM</th>
                    <th className="py-3.5 px-3 min-w-[130px] w-[12%] text-center">Tình trạng can thiệp</th>
                    <th className="py-3.5 pl-3 pr-4 min-w-[110px] w-[10%] text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {paginatedLearners.map((lr) => {
                    const cfg = getLevelConfig(lr.primaryLevel);
                    return (
                      <tr
                        key={lr.studentId}
                        onClick={() => handleOpenStudentDetail(lr.studentId)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                      >
                        <td className="py-3.5 pl-4 pr-3 align-middle">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                              {lr.name?.charAt(0) || 'U'}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 text-xs truncate">
                                {lr.name}
                              </p>
                              <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400 font-medium mt-0.5">
                                <span className="font-mono">SBD: {lr.sbd || '---'}</span>
                                {lr.class && <span>• Lớp: {lr.class}</span>}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-middle">
                          <div className="w-full max-w-[120px] space-y-1">
                            <div className="flex justify-between items-center text-[10.5px] font-semibold text-slate-600">
                              <span>Tiến độ</span>
                              <span className="font-bold text-slate-900">{lr.progressPct}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-600 rounded-full" style={{ width: `${lr.progressPct}%` }} />
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-2 text-center align-middle">
                          <span className="font-bold text-xs text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 whitespace-nowrap inline-block">
                            {lr.recentScore}/100
                          </span>
                        </td>

                        <td className="py-3.5 px-3 align-middle">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200 whitespace-nowrap inline-block">
                              {lr.primarySkillTag}
                            </span>
                            {lr.consecutiveFails > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap inline-block">
                                {lr.consecutiveFails} lỗi lặp
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-center align-middle">
                          <div className="inline-flex flex-col items-center">
                            <span className="text-[10px] text-slate-400 font-bold uppercase truncate max-w-[120px] leading-tight">
                              {lr.primarySkillTag}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-md font-bold text-[11px] mt-1 whitespace-nowrap inline-block ${
                              lr.dktMasteryPercent >= 70
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : lr.dktMasteryPercent >= 50
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}>
                              {lr.dktMasteryPercent}%
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-center align-middle">
                          <div className="inline-flex flex-col items-center">
                            <span className="text-[10px] text-slate-400 font-bold uppercase truncate max-w-[120px] leading-tight">
                              {lr.primarySkillTag}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-md font-bold text-[11px] mt-1 whitespace-nowrap inline-block ${
                              lr.lgbDropoutRisk >= 70
                                ? 'bg-rose-100 text-rose-800 border border-rose-300 font-black'
                                : lr.lgbDropoutRisk >= 40
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}>
                              {lr.lgbDropoutRisk}%
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-center align-middle">
                          {getInterventionBadge(lr.interventionState)}
                        </td>

                        <td className="py-3.5 pl-3 pr-4 text-right align-middle">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenStudentDetail(lr.studentId);
                            }}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-blue-600 hover:text-white border border-slate-200 hover:border-blue-600 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs whitespace-nowrap"
                          >
                            <span>Xem hồ sơ</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="p-3 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500 shrink-0">
            <span>
              Hiển thị <strong>{filteredLearners.length > 0 ? (learnerPage - 1) * LEARNER_PAGE_SIZE + 1 : 0}</strong> - <strong>{Math.min(learnerPage * LEARNER_PAGE_SIZE, filteredLearners.length)}</strong> / <strong>{filteredLearners.length}</strong> học sinh
            </span>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setLearnerPage((p) => Math.max(1, p - 1))}
                disabled={learnerPage <= 1}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:bg-slate-50"
              >
                Trước
              </button>
              <span className="px-2 font-mono font-bold">{learnerPage} / {learnerTotalPages}</span>
              <button
                onClick={() => setLearnerPage((p) => Math.min(learnerTotalPages, p + 1))}
                disabled={learnerPage >= learnerTotalPages}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:bg-slate-50"
              >
                Sau
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'alerts' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="p-3 border-b border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-[10.5px] font-bold text-slate-400 uppercase">Trạng thái:</span>
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 text-xs">
                {[
                  { key: 'UNRESOLVED', label: 'Chưa đóng' },
                  { key: 'OPEN', label: 'Mới phát hiện' },
                  { key: 'MONITORING', label: 'Đang theo dõi' },
                  { key: 'ACKNOWLEDGED', label: 'Đã tiếp nhận' },
                  { key: 'RESOLVED', label: 'Đã giải quyết' },
                  { key: 'ALL', label: 'Tất cả' },
                ].map((st) => (
                  <button
                    key={st.key}
                    onClick={() => { setAlertStatusFilter(st.key); setAlertPage(1); }}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${alertStatusFilter === st.key ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10.5px] font-bold text-slate-400 uppercase">Mức ưu tiên:</span>
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 text-xs">
                {(['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((pr) => (
                  <button
                    key={pr}
                    onClick={() => { setAlertPriorityFilter(pr); setAlertPage(1); }}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${alertPriorityFilter === pr ? 'bg-slate-800 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                  >
                    {pr === 'ALL' ? 'Tất cả' : pr}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {alertsLoading ? (
              <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-400">
                <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
                <span className="text-xs font-bold">Đang tải danh sách cảnh báo sư phạm...</span>
              </div>
            ) : alerts.length === 0 ? (
              <div className="py-20 text-center text-slate-400 space-y-2">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
                <p className="text-xs font-bold text-slate-700">Không có cảnh báo nào phù hợp với bộ lọc hiện tại.</p>
                <p className="text-[11px] text-slate-400">Tất cả các trường hợp lỗi liên tiếp đã được gộp hoặc xử lý xong.</p>
              </div>
            ) : (
              alerts.map((al) => {
                const recurrence = al.recurrenceCount || al.evidence?.recurrenceCount || 1;
                const events = al.eventHistory || al.evidence?.eventHistory || [];

                return (
                  <div
                    key={al.id}
                    className={`bg-white border rounded-2xl p-4 transition-all shadow-xs hover:shadow-md space-y-3 ${al.priority === 'CRITICAL'
                      ? 'border-rose-300 ring-1 ring-rose-200'
                      : al.priority === 'HIGH'
                        ? 'border-amber-300 ring-1 ring-amber-100'
                        : 'border-slate-200'
                      }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        {getPriorityBadge(al.priority)}
                        {getStatusBadge(al.status)}

                        {recurrence > 1 && (
                          <span className="px-2 py-0.5 rounded-md text-[10.5px] font-black bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1">
                            <Activity className="w-3 h-3" />
                            <span>Tái diễn {recurrence} lần</span>
                          </span>
                        )}

                        <span className="text-xs font-extrabold text-slate-900">
                          {al.student?.name || 'Học sinh'} (SBD: {al.student?.sbd || '---'})
                        </span>

                        {al.skillTag && (
                          <span className="text-[10px] font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold">
                            {al.skillTag}
                          </span>
                        )}
                      </div>

                      <div className="text-[10.5px] font-mono text-slate-400 flex items-center gap-2">
                        <span>Lần đầu: {new Date(al.firstDetectedAt || al.createdAt).toLocaleTimeString('vi-VN')}</span>
                        <span>•</span>
                        <span>Cập nhật: {new Date(al.lastDetectedAt || al.updatedAt || al.createdAt).toLocaleTimeString('vi-VN')}</span>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">{al.title}</h4>
                      {al.triggeredRules?.rule && (
                        <p className="text-xs text-slate-600 mt-1 font-medium">
                          Quy tắc kích hoạt: <strong>{al.triggeredRules.rule}</strong>
                        </p>
                      )}
                    </div>

                    {al.evidence && (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-4 text-[11px] font-mono">
                          {typeof al.evidence.consecutiveFailures === 'number' && (
                            <span>Lỗi liên tiếp: <strong className="text-rose-600 font-black">{al.evidence.consecutiveFailures} lần</strong></span>
                          )}
                          {typeof al.evidence.dktMasteryPercent === 'number' && (
                            <span>DKT Mastery: <strong className="text-blue-600 font-black">{al.evidence.dktMasteryPercent}%</strong></span>
                          )}
                          {typeof al.evidence.dropoutRisk === 'number' && (
                            <span>Rủi ro bỏ học: <strong className="text-rose-600 font-black">{Math.round(al.evidence.dropoutRisk * 100)}%</strong></span>
                          )}
                        </div>

                        {events.length > 0 && (
                          <button
                            onClick={() => setSelectedEventHistoryAlert(al)}
                            className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Clock className="w-3 h-3" />
                            <span>Xem lịch sử {events.length} sự kiện</span>
                          </button>
                        )}
                      </div>
                    )}

                    {al.teacherNotes && (
                      <div className="p-2.5 bg-blue-50/60 border border-blue-200 rounded-xl text-xs space-y-0.5">
                        <span className="text-[10px] font-black uppercase text-blue-900">Ghi chú của Giảng viên:</span>
                        <p className="text-xs text-blue-950 whitespace-pre-line font-medium">{al.teacherNotes}</p>
                      </div>
                    )}

                    {al.resolutionSummary && (
                      <div className="p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-xl text-xs space-y-0.5">
                        <span className="text-[10px] font-black uppercase text-emerald-900">Biện pháp xử lý:</span>
                        <p className="text-xs text-emerald-950 font-medium">{al.resolutionSummary}</p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <button
                        onClick={() => handleOpenStudentDetail(al.studentId)}
                        className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer bg-transparent border-none"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Xem Vết Quyết Định AI & Hồ sơ người học</span>
                      </button>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {al.status === 'OPEN' && (
                          <button
                            onClick={() => {
                              setActionAlert(al);
                              setActionType('ACKNOWLEDGE');
                              setActionNotes('');
                            }}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Tiếp nhận</span>
                          </button>
                        )}

                        {al.status !== 'MONITORING' && al.status !== 'RESOLVED' && al.status !== 'DISMISSED' && (
                          <button
                            onClick={() => {
                              setActionAlert(al);
                              setActionType('MONITORING');
                              setActionNotes('');
                            }}
                            className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Đang theo dõi</span>
                          </button>
                        )}

                        <button
                          onClick={() => {
                            setActionAlert(al);
                            setActionType('NOTE');
                            setActionNotes('');
                          }}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Ghi chú</span>
                        </button>

                        {al.status !== 'RESOLVED' && (
                          <button
                            onClick={() => {
                              setActionAlert(al);
                              setActionType('RESOLVE');
                              setActionSummary('');
                              setActionNotes('');
                            }}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Giải quyết</span>
                          </button>
                        )}

                        {al.status !== 'DISMISSED' && al.status !== 'RESOLVED' && (
                          <button
                            onClick={() => {
                              setActionAlert(al);
                              setActionType('DISMISS');
                              setActionReason('');
                              setActionNotes('');
                            }}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                          >
                            <span>Bỏ qua</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-3 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500 shrink-0">
            <span>
              Tổng số <strong>{alertTotalItems}</strong> trường hợp cảnh báo
            </span>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setAlertPage((p) => Math.max(1, p - 1))}
                disabled={alertPage <= 1}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:bg-slate-50"
              >
                Trước
              </button>
              <span className="px-2 font-mono font-bold">{alertPage} / {alertTotalPages}</span>
              <button
                onClick={() => setAlertPage((p) => Math.min(alertTotalPages, p + 1))}
                disabled={alertPage >= alertTotalPages}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:bg-slate-50"
              >
                Sau
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedStudentId && (
        <div className="fixed inset-0 z-50 bg-slate-100 flex flex-col min-h-0 w-full h-full overflow-hidden animate-in fade-in duration-150">
          <div className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between shrink-0 shadow-xs z-20">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSelectedStudentId(null)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 border border-slate-200 transition-all cursor-pointer shadow-2xs"
                title="Quay lại danh sách hoạt động lớp học"
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Quay lại</span>
              </button>

              <div className="h-6 w-[1px] bg-slate-200 hidden sm:block" />

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-bold text-base flex items-center justify-center shadow-xs">
                  {studentDetail?.student?.name?.charAt(0) || 'U'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-400">Hoạt động lớp học /</span>
                    <h2 className="font-extrabold text-base text-slate-900 tracking-tight flex items-center gap-2">
                      <span>{studentDetail?.student?.name || 'Hồ sơ người học'}</span>
                      {studentDetail?.student?.class && (
                        <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                          Lớp: {studentDetail.student.class}
                        </span>
                      )}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 font-mono mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>SBD: <strong className="text-slate-700">{studentDetail?.student?.sbd || '---'}</strong></span>
                    <span>•</span>
                    <span>Email: <span className="text-slate-600">{studentDetail?.student?.email || '---'}</span></span>
                    {groupName && (
                      <>
                        <span>•</span>
                        <span>Môn: <strong className="text-blue-700">{groupName}</strong></span>
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {studentDetail && (
                <div className="hidden lg:flex items-center gap-2 mr-2">
                  <div className="px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center gap-2">
                    <Award className="w-3.5 h-3.5 text-blue-600" />
                    <div className="text-left">
                      <span className="text-[10px] text-blue-600 uppercase font-bold block leading-none">DKT Mastery (TB)</span>
                      <span className="text-xs font-mono font-black text-blue-900 leading-tight">
                        {avgMastery}%
                      </span>
                    </div>
                  </div>

                  <div className="px-3 py-1.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                    <div className="text-left">
                      <span className="text-[10px] text-rose-600 uppercase font-bold block leading-none">Rủi ro LGB (TB)</span>
                      <span className="text-xs font-mono font-black text-rose-900 leading-tight">
                        {avgRisk}%
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={() => selectedStudentId && handleOpenStudentDetail(selectedStudentId)}
                disabled={studentDetailLoading}
                className="p-2 hover:bg-slate-100 rounded-xl text-slate-500 hover:text-blue-600 transition-colors border border-slate-200 cursor-pointer"
                title="Tải lại hồ sơ"
              >
                <RefreshCw className={`w-4 h-4 ${studentDetailLoading ? 'animate-spin text-blue-600' : ''}`} />
              </button>

              <button
                onClick={() => setSelectedStudentId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-all cursor-pointer shadow-2xs"
                title="Đóng trang hồ sơ"
              >
                <X className="w-4 h-4" />
                <span>Đóng</span>
              </button>
            </div>
          </div>

          <div className="bg-white border-b border-slate-200 px-6 flex items-center gap-1 overflow-x-auto shrink-0 shadow-2xs z-10 text-xs">
            {[
              { key: 'overview', label: '1. Tổng quan & Chỉ số AI', count: null },
              { key: 'lessons', label: '2. Tiến độ bài học & Video', count: studentDetail?.lessonProgresses?.length || 0 },
              { key: 'submissions', label: '3. Lịch sử làm bài', count: studentDetail?.submissions?.length || 0 },
              { key: 'skills', label: '4. Phân tích DKT Mastery', count: studentDetail?.assessments?.length || 0 },
              { key: 'risk', label: '5. Rủi ro LightGBM', count: null },
              { key: 'agent', label: '6. Vết Can thiệp AI', count: studentDetail?.decisions?.length || 0 },
              { key: 'remedial', label: '7. Bài tập Bổ trợ', count: studentDetail?.remedialSessions?.length || 0 },
              { key: 'notes', label: '8. Nhật ký & Kiểm toán', count: studentDetail?.auditLogs?.length || 0 },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setDrawerActiveTab(tab.key as any)}
                className={`py-3.5 px-4 font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${drawerActiveTab === tab.key
                  ? 'border-blue-600 text-blue-700 bg-blue-50/40'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && tab.count > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${drawerActiveTab === tab.key
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600'
                    }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-6 md:p-8 bg-slate-50/60">
            <div className="max-w-7xl mx-auto space-y-6">
              {studentDetailLoading ? (
                <div className="py-24 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <RefreshCw className="w-7 h-7 animate-spin text-blue-600" />
                  <span className="text-xs font-bold">Đang tải toàn diện hồ sơ người học...</span>
                </div>
              ) : !studentDetail ? (
                <div className="text-center py-24 text-slate-400 text-xs bg-white border border-slate-200 rounded-2xl">
                  Không tìm thấy thông tin người học.
                </div>
              ) : (
                <>
                  {drawerActiveTab === 'overview' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="p-4 bg-blue-50/80 border border-blue-200 rounded-2xl shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-blue-800 uppercase block tracking-wider">Độ thành thạo DKT</span>
                            <Award className="w-4 h-4 text-blue-600" />
                          </div>
                          <div className="text-2xl font-mono font-black text-blue-900 mt-2">
                            {avgMastery}%
                          </div>
                          <span className="text-[11px] text-blue-600 mt-1 block">
                            Trung bình trên {uniqueSkillsSummary.length || 4} kỹ năng của người học
                          </span>
                        </div>

                        <div className="p-4 bg-rose-50/80 border border-rose-200 rounded-2xl shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-rose-800 uppercase block tracking-wider">Rủi ro bỏ học (LGB)</span>
                            <ShieldAlert className="w-4 h-4 text-rose-600" />
                          </div>
                          <div className="text-2xl font-mono font-black text-rose-900 mt-2">
                            {avgRisk}%
                          </div>
                          <span className="text-[11px] text-rose-600 mt-1 block">
                            Mức độ rủi ro trung bình mô hình LightGBM
                          </span>
                        </div>

                        <div className="p-4 bg-emerald-50/80 border border-emerald-200 rounded-2xl shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-emerald-800 uppercase block tracking-wider">Tiến độ Video bài học</span>
                            <BookOpen className="w-4 h-4 text-emerald-600" />
                          </div>
                          <div className="text-2xl font-mono font-black text-emerald-900 mt-2">
                            {studentDetail.lessonProgresses?.filter((l) => l.hasVideo && (l.isVideoCompleted || l.videoProgressPct >= 80)).length || 0} / {studentDetail.lessonProgresses?.length || 0}
                          </div>
                          <span className="text-[11px] text-emerald-600 mt-1 block">Bài đã hoàn thành video</span>
                        </div>

                        <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-amber-800 uppercase block tracking-wider">Lượt nộp bài code</span>
                            <Code2 className="w-4 h-4 text-amber-600" />
                          </div>
                          <div className="text-2xl font-mono font-black text-amber-900 mt-2">
                            {studentDetail.submissions?.length || 0} lượt
                          </div>
                          <span className="text-[11px] text-amber-600 mt-1 block">Tổng lượt nộp trên hệ thống chấm bài</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-5 space-y-4">
                          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
                            <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-blue-600" />
                              <span>Đánh giá năng lực trọng tâm</span>
                            </h4>

                            <div className="space-y-3">
                              <div className="p-4 bg-gradient-to-br from-rose-50/90 to-rose-50/40 border border-rose-200/80 rounded-2xl shadow-2xs space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="inline-flex items-center gap-1.5 text-rose-700 font-extrabold uppercase text-[10.5px] tracking-wider">
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                    <span>Kỹ năng cần hỗ trợ / củng cố</span>
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                    Cần can thiệp
                                  </span>
                                </div>

                                <div>
                                  <span className="font-black text-slate-900 text-base block tracking-tight">
                                    {weakestSkill?.skillTag || studentDetail.telemetry?.weakestSkillTitle || 'Basic Code'}
                                  </span>
                                </div>

                                <div className="pt-2 border-t border-rose-100 grid grid-cols-2 gap-2 text-xs">
                                  <div className="bg-white/90 p-2.5 rounded-xl border border-rose-100">
                                    <span className="text-[10px] text-slate-500 font-medium block">Điểm thành thạo DKT</span>
                                    <span className="text-sm font-mono font-black text-rose-900">
                                      {weakestSkill?.latestMastery ?? studentDetail.telemetry?.weakestSkillMastery ?? 29.7}%
                                    </span>
                                  </div>
                                  <div className="bg-white/90 p-2.5 rounded-xl border border-rose-100">
                                    <span className="text-[10px] text-slate-500 font-medium block">Mức độ rủi ro LightGBM</span>
                                    <span className="text-sm font-mono font-black text-rose-600">
                                      {weakestSkill?.latestRisk ?? studentDetail.telemetry?.weakestSkillRisk ?? 55}%
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="p-4 bg-gradient-to-br from-emerald-50/90 to-emerald-50/40 border border-emerald-200/80 rounded-2xl shadow-2xs space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-extrabold uppercase text-[10.5px] tracking-wider">
                                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Kỹ năng thế mạnh</span>
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    Đạt chuẩn (&ge;70%)
                                  </span>
                                </div>

                                <div>
                                  <span className="font-black text-slate-900 text-base block tracking-tight">
                                    {strongestSkill?.skillTag || studentDetail.telemetry?.strongestSkillTitle || 'Decision'}
                                  </span>
                                </div>

                                <div className="pt-2 border-t border-emerald-100 grid grid-cols-2 gap-2 text-xs">
                                  <div className="bg-white/90 p-2.5 rounded-xl border border-emerald-100">
                                    <span className="text-[10px] text-slate-500 font-medium block">Điểm thành thạo DKT</span>
                                    <span className="text-sm font-mono font-black text-emerald-900">
                                      {strongestSkill?.latestMastery ?? studentDetail.telemetry?.strongestSkillMastery ?? 75.9}%
                                    </span>
                                  </div>
                                  <div className="bg-white/90 p-2.5 rounded-xl border border-emerald-100">
                                    <span className="text-[10px] text-slate-500 font-medium block">Mức độ rủi ro LightGBM</span>
                                    <span className="text-sm font-mono font-black text-emerald-600">
                                      {strongestSkill?.latestRisk ?? studentDetail.telemetry?.strongestSkillRisk ?? 4.3}%
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div
                          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4 flex flex-col justify-between"
                          style={{ fontFamily: "'Inter', sans-serif" }}
                        >
                          <div className="space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                              <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-amber-500" />
                                <span>Cảnh báo bất thường gần đây của học sinh</span>
                              </h4>
                              {studentDetail.alerts && studentDetail.alerts.length > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  {studentDetail.alerts.length} cảnh báo
                                </span>
                              )}
                            </div>

                            {(!studentDetail.alerts || studentDetail.alerts.length === 0) ? (
                              <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-medium">
                                Không có cảnh báo bất thường nào đang kích hoạt.
                              </div>
                            ) : (() => {
                              const allStudentAlerts = studentDetail.alerts;
                              const totalStudentAlerts = allStudentAlerts.length;
                              const totalOverviewAlertPages = Math.ceil(totalStudentAlerts / overviewAlertLimit) || 1;
                              const currentOverviewAlertPage = Math.min(Math.max(1, overviewAlertPage), totalOverviewAlertPages);
                              const overviewAlertOffset = (currentOverviewAlertPage - 1) * overviewAlertLimit;
                              const pagedStudentAlerts = allStudentAlerts.slice(overviewAlertOffset, overviewAlertOffset + overviewAlertLimit);

                              return (
                                <div className="space-y-4">
                                  <div className="space-y-2.5">
                                    {pagedStudentAlerts.map((alt) => (
                                      <div key={alt.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 shadow-2xs">
                                        <div className="flex items-center justify-between">
                                          <div className="flex items-center gap-2 flex-wrap">
                                            {getPriorityBadge(alt.priority)}
                                            {getStatusBadge(alt.status)}
                                            <span className="font-bold text-xs text-slate-900">{alt.title}</span>
                                          </div>
                                          <span className="text-[10.5px] font-semibold text-slate-400">
                                            {new Date(alt.createdAt).toLocaleDateString('vi-VN')}
                                          </span>
                                        </div>
                                        {alt.evidence && (
                                          <p className="text-[11px] text-slate-600 bg-white p-2.5 rounded-lg border border-slate-100 flex flex-wrap gap-x-3 gap-y-1">
                                            <span>Lỗi lặp: <strong className="text-rose-600 font-bold">{alt.evidence.consecutiveFailures || 0}</strong> lần</span>
                                            <span>•</span>
                                            <span>DKT: <strong className="text-blue-600 font-bold">{Math.round(alt.evidence.masteryPercent || alt.evidence.dktMasteryPercent || 0)}%</strong></span>
                                            <span>•</span>
                                            <span>Rủi ro: <strong className="text-amber-600 font-bold">{Math.round((alt.evidence.dropoutRisk ?? 0) <= 1 ? (alt.evidence.dropoutRisk ?? 0) * 100 : (alt.evidence.dropoutRisk ?? 0))}%</strong></span>
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>

                                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs">
                                    <div className="flex flex-wrap items-center gap-2 text-slate-600 text-[11px]">
                                      <span>
                                        Hiển thị <strong className="text-slate-900 font-bold">{overviewAlertOffset + 1}</strong> - <strong className="text-slate-900 font-bold">{Math.min(overviewAlertOffset + overviewAlertLimit, totalStudentAlerts)}</strong> / <strong className="text-slate-900 font-bold">{totalStudentAlerts}</strong> (Offset: <span className="font-bold text-slate-800">{overviewAlertOffset}</span>)
                                      </span>
                                      <span className="text-slate-300 hidden sm:inline">•</span>
                                      <div className="flex items-center gap-1 font-semibold">
                                        <span className="text-slate-500">Mỗi trang:</span>
                                        <select
                                          value={overviewAlertLimit}
                                          onChange={(e) => {
                                            setOverviewAlertLimit(Number(e.target.value));
                                            setOverviewAlertPage(1);
                                          }}
                                          className="bg-white border border-slate-200 text-slate-800 text-[11px] rounded-lg px-2 py-0.5 font-bold focus:outline-hidden focus:ring-1 focus:ring-blue-500 cursor-pointer"
                                        >
                                          <option value={3}>3 cảnh báo</option>
                                          <option value={5}>5 cảnh báo</option>
                                          <option value={10}>10 cảnh báo</option>
                                        </select>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1">
                                      <button
                                        onClick={() => setOverviewAlertPage(1)}
                                        disabled={currentOverviewAlertPage <= 1}
                                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-bold cursor-pointer transition-all"
                                        title="Trang đầu"
                                      >
                                        «
                                      </button>
                                      <button
                                        onClick={() => setOverviewAlertPage((p) => Math.max(1, p - 1))}
                                        disabled={currentOverviewAlertPage <= 1}
                                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-bold cursor-pointer transition-all flex items-center gap-0.5"
                                      >
                                        ‹ Trước
                                      </button>

                                      <div className="flex items-center gap-1">
                                        {Array.from({ length: totalOverviewAlertPages }, (_, i) => i + 1).map((p) => (
                                          <button
                                            key={p}
                                            onClick={() => setOverviewAlertPage(p)}
                                            className={`min-w-6 h-6 rounded-md font-bold text-[11px] transition-all cursor-pointer ${
                                              currentOverviewAlertPage === p
                                                ? 'bg-blue-600 text-white shadow-2xs font-extrabold'
                                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                            }`}
                                          >
                                            {p}
                                          </button>
                                        ))}
                                      </div>

                                      <button
                                        onClick={() => setOverviewAlertPage((p) => Math.min(totalOverviewAlertPages, p + 1))}
                                        disabled={currentOverviewAlertPage >= totalOverviewAlertPages}
                                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-bold cursor-pointer transition-all flex items-center gap-0.5"
                                      >
                                        Sau ›
                                      </button>
                                      <button
                                        onClick={() => setOverviewAlertPage(totalOverviewAlertPages)}
                                        disabled={currentOverviewAlertPage >= totalOverviewAlertPages}
                                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-bold cursor-pointer transition-all"
                                        title="Trang cuối"
                                      >
                                        »
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {drawerActiveTab === 'lessons' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider">
                            Tiến độ bài học & Video học phần
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Theo dõi thời gian xem video, trạng thái hoàn thành và bài tập thực hành theo từng bài học
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-3 py-1 bg-emerald-50 text-emerald-700 font-bold rounded-xl text-xs border border-emerald-200">
                            {studentDetail.lessonProgresses?.filter((l) => l.hasVideo && (l.isVideoCompleted || l.videoProgressPct >= 80)).length || 0} / {studentDetail.lessonProgresses?.length || 0} bài đã học video
                          </span>
                        </div>
                      </div>

                      {(!studentDetail.lessonProgresses || studentDetail.lessonProgresses.length === 0) ? (
                        <div className="p-12 text-center text-slate-400 text-xs bg-white border border-slate-200 rounded-2xl">
                          Chưa có dữ liệu tiến độ bài học trong học phần này.
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider">
                                <th className="p-3.5 pl-4">Bài học & Chuyên đề</th>
                                <th className="p-3.5">Thời gian xem video</th>
                                <th className="p-3.5 text-center">Trạng thái Video</th>
                                <th className="p-3.5 text-center">Bài tập thực hành</th>
                                <th className="p-3.5 pr-4 text-right">Xem gần nhất</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-sans">
                              {studentDetail.lessonProgresses.map((les) => {
                                const hasVid = les.hasVideo !== false && Boolean(les.videoUrl && les.videoUrl.trim());
                                const durSec = les.durationSeconds || 0;
                                const watchedSecTotal = les.watchedSeconds || 0;
                                const isOverHour = durSec >= 3600;

                                const formatTime = (sec: number) => {
                                  const h = Math.floor(sec / 3600);
                                  const m = Math.floor((sec % 3600) / 60);
                                  const s = Math.floor(sec % 60);
                                  if (isOverHour || h > 0) {
                                    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
                                  }
                                  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
                                };

                                const stdTotal = les.standardTotalProblems ?? les.totalProblems ?? 0;
                                const stdSolved = les.standardSolvedProblems ?? les.solvedProblems ?? 0;
                                const remTotal = les.remedialTotalProblems ?? 0;
                                const remSolved = les.remedialSolvedProblems ?? 0;

                                return (
                                  <tr key={les.lessonId} className="hover:bg-slate-50/80 transition-colors">
                                    <td className="p-3.5 pl-4">
                                      <p className="font-bold text-slate-900">{les.lessonTitle}</p>
                                      <span className="text-[10px] text-slate-400 font-medium">
                                        Chuyên đề: {les.topicTitle}
                                      </span>
                                    </td>
                                    <td className="p-3.5">
                                      {!hasVid ? (
                                        <span className="text-[11px] font-medium text-slate-400 italic">
                                          Không có video
                                        </span>
                                      ) : durSec > 0 ? (
                                        <div className="w-52 space-y-1">
                                          <div className="flex justify-between items-center text-[10px] font-mono text-slate-600">
                                            <span>
                                              {formatTime(watchedSecTotal)} / {formatTime(durSec)}
                                            </span>
                                            <span className="font-bold">{les.videoProgressPct}%</span>
                                          </div>
                                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                            <div
                                              className={`h-full rounded-full transition-all ${
                                                les.isVideoCompleted || les.videoProgressPct >= 80
                                                  ? 'bg-emerald-500'
                                                  : les.videoProgressPct > 0
                                                    ? 'bg-blue-600'
                                                    : 'bg-slate-300'
                                              }`}
                                              style={{ width: `${Math.min(100, les.videoProgressPct)}%` }}
                                            />
                                          </div>
                                        </div>
                                      ) : (
                                        <span className="text-[11px] font-medium text-slate-400">
                                          Chưa xem video
                                        </span>
                                      )}
                                    </td>
                                    <td className="p-3.5 text-center">
                                      {!hasVid ? (
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                          Không có video
                                        </span>
                                      ) : les.videoStatus === 'EXEMPTED' ? (
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                          Miễn xem (Placement)
                                        </span>
                                      ) : les.isVideoCompleted || les.videoProgressPct >= 80 ? (
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                          ✓ Đã hoàn thành
                                        </span>
                                      ) : les.videoProgressPct > 0 ? (
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                          Đang xem ({les.videoProgressPct}%)
                                        </span>
                                      ) : (
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                          Chưa xem
                                        </span>
                                      )}
                                    </td>
                                    <td className="p-3.5 text-center">
                                      <div className="inline-flex flex-col items-center gap-1.5 min-w-[130px]">
                                        {stdTotal > 0 ? (
                                          <div className="flex flex-col items-center gap-0.5">
                                            <div className="flex items-center gap-1 font-mono text-xs">
                                              <span className="text-[10px] font-medium text-slate-500">Chính khóa:</span>
                                              <span className="font-bold text-slate-900">{stdSolved} / {stdTotal} bài</span>
                                            </div>
                                            {stdSolved >= stdTotal ? (
                                              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                ✓ Đạt 100%
                                              </span>
                                            ) : stdSolved > 0 ? (
                                              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                                Đang làm
                                              </span>
                                            ) : (
                                              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                                Chưa làm
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="text-[10px] text-slate-400 italic">Không có bài tập chính</span>
                                        )}

                                        {remTotal > 0 && (
                                          <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-700 text-[10px] font-mono">
                                            <span className="font-semibold text-[9.5px]">Bổ trợ AI:</span>
                                            <span className="font-bold">{remSolved} / {remTotal}</span>
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                    <td className="p-3.5 pr-4 text-right font-mono text-[10.5px] text-slate-500">
                                      {les.lastWatchedAt
                                        ? new Date(les.lastWatchedAt).toLocaleString('vi-VN', {
                                          day: '2-digit',
                                          month: '2-digit',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })
                                        : '---'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {drawerActiveTab === 'submissions' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider">
                            Lịch sử 30 lượt nộp bài gần nhất
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Kiểm tra mã nguồn, ngôn ngữ lập trình, thời gian chạy và kết quả testcase
                          </p>
                        </div>
                        <span className="px-2.5 py-1 bg-blue-50 text-blue-700 font-bold rounded-lg text-xs border border-blue-200 font-mono">
                          {studentDetail.submissions?.length || 0} lượt nộp bài
                        </span>
                      </div>

                      {studentDetail.submissions?.length === 0 ? (
                        <div className="p-12 text-center text-slate-400 text-xs bg-white border border-slate-200 rounded-2xl">
                          Chưa có lượt nộp bài nào.
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider">
                                <th className="p-3.5 pl-4">Kết quả phán quyết</th>
                                <th className="p-3.5">Bài tập</th>
                                <th className="p-3.5 text-center">Buổi học</th>
                                <th className="p-3.5 text-center">Ngôn ngữ</th>
                                <th className="p-3.5 text-center">Thời gian chạy</th>
                                <th className="p-3.5 text-center">Testcase đạt</th>
                                <th className="p-3.5">Thời gian nộp</th>
                                <th className="p-3.5 pr-4 text-right">Mã nguồn</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-sans">
                              {studentDetail.submissions.map((sub) => (
                                <tr key={sub.id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="p-3.5 pl-4">
                                    <span className={`px-2.5 py-1 rounded font-mono font-black text-[10.5px] ${sub.verdict === 'ACCEPTED' || sub.verdict === 'AC'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : sub.verdict === 'COMPILATION_ERROR' || sub.verdict === 'CE'
                                        ? 'bg-purple-100 text-purple-800'
                                        : 'bg-rose-100 text-rose-800'
                                      }`}>
                                      {sub.verdict} ({sub.score}/100)
                                    </span>
                                  </td>
                                  <td className="p-3.5 font-extrabold text-slate-900">
                                    {sub.problemTitle}
                                  </td>
                                  <td className="p-3.5 text-center font-mono text-slate-600">
                                    Buổi {sub.session}
                                  </td>
                                  <td className="p-3.5 text-center font-mono text-slate-600">
                                    <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px] font-bold text-slate-700">
                                      {sub.language}
                                    </span>
                                  </td>
                                  <td className="p-3.5 text-center font-mono text-slate-600">
                                    {sub.runtimeMs}ms
                                  </td>
                                  <td className="p-3.5 text-center font-mono font-bold text-slate-800">
                                    {sub.passedCases}/{sub.totalCases}
                                  </td>
                                  <td className="p-3.5 text-slate-500 font-mono text-[11px]">
                                    {new Date(sub.createdAt).toLocaleString('vi-VN')}
                                  </td>
                                  <td className="p-3.5 pr-4 text-right">
                                    <button
                                      onClick={() => setSelectedSubmissionCode(sub)}
                                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 rounded-lg font-bold text-[11px] transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                    >
                                      <Code2 className="w-3.5 h-3.5" />
                                      <span>Xem mã</span>
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {drawerActiveTab === 'skills' && (
                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                        <div>
                          <h4 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                            <Award className="w-4 h-4 text-blue-600" />
                            <span>Trạng Thái Thành Thạo Kỹ Năng (Deep Knowledge Tracing)</span>
                          </h4>
                          <p className="text-[11.5px] text-slate-500 mt-0.5">
                            Ước lượng xác suất làm chủ (DKT Mastery) được tính toán riêng biệt cho từng kỹ năng. Biểu đồ đường thể hiện quá trình tiến bộ/dao động qua các lần nộp bài.
                          </p>
                        </div>
                        <span className="px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-xl text-xs border border-blue-200 self-start sm:self-auto font-mono">
                          {uniqueSkillsSummary.length} kỹ năng độc nhất
                        </span>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                              <BarChart2 className="w-4 h-4 text-blue-600" />
                              <span>Biểu đồ So Sánh Năng Lực Thành Thạo Giữa Các Kỹ Năng</span>
                            </h5>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Đường nét đứt xanh lá là ngưỡng chuẩn làm chủ kiến thức (≥ 70% DKT Mastery).
                            </p>
                          </div>
                          <div className="flex items-center gap-3 text-[10.5px] font-mono">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Đạt chuẩn (≥70%)</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Khá (50-69%)</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Cần củng cố (&lt;50%)</span>
                          </div>
                        </div>

                        <div className="space-y-3 pt-2">
                          {uniqueSkillsSummary.map((sk) => {
                            const isSelected = timelineSkillTag === sk.skillTag;
                            const isPassing = sk.latestMastery >= 70;
                            const isBorderline = sk.latestMastery >= 50;

                            return (
                              <div
                                key={sk.skillTag}
                                onClick={() => setTimelineSkillTag(sk.skillTag)}
                                className={`p-3 rounded-xl border transition-all cursor-pointer ${isSelected
                                  ? 'bg-blue-50/50 border-blue-300 ring-2 ring-blue-100'
                                  : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                                  }`}
                              >
                                <div className="flex items-center justify-between text-xs mb-1.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-extrabold text-slate-900">{sk.skillTag}</span>
                                    {sk.trend === 'RISING' ? (
                                      <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                        <TrendingUp className="w-3 h-3" /> Đang tiến bộ
                                      </span>
                                    ) : sk.trend === 'FALLING' ? (
                                      <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                                        <TrendingDown className="w-3 h-3" /> Đang giảm
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                                        Ổn định
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <span className="text-[11px] font-mono text-slate-500">
                                      Rủi ro riêng: <strong className={sk.latestRisk >= 70 ? 'text-rose-600' : 'text-slate-700'}>{sk.latestRisk}%</strong>
                                    </span>
                                    <span className={`px-2.5 py-0.5 rounded font-mono font-black text-xs ${isPassing
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : isBorderline
                                        ? 'bg-blue-100 text-blue-800'
                                        : 'bg-rose-100 text-rose-800'
                                      }`}>
                                      Mastery: {sk.latestMastery}%
                                    </span>
                                  </div>
                                </div>

                                <div className="relative h-2.5 w-full bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className="absolute top-0 bottom-0 w-0.5 bg-emerald-700 z-10"
                                    style={{ left: '70%' }}
                                    title="Ngưỡng đạt chuẩn 70%"
                                  />
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ${isPassing
                                      ? 'bg-emerald-500'
                                      : isBorderline
                                        ? 'bg-blue-600'
                                        : 'bg-rose-500'
                                      }`}
                                    style={{ width: `${Math.min(100, Math.max(2, sk.latestMastery))}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                        <SkillsRadarChart
                          skills={uniqueSkillsSummary}
                          title="Biểu Đồ Radar Đa Chiều Năng Lực & Rủi Ro"
                          subtitle="Đối sánh tương quan DKT Mastery và Rủi ro LightGBM từng kỹ năng"
                          initialMode="both"
                          className="h-full flex flex-col justify-between"
                        />

                        {(() => {
                          const activeSkill = uniqueSkillsSummary.find((s) => s.skillTag === timelineSkillTag) || uniqueSkillsSummary[0];
                          const fallbackM = activeSkill?.latestMastery || 50;
                          const fallbackR = activeSkill?.latestRisk || 20;
                          const historyPoints = (activeSkill?.history && activeSkill.history.length > 0)
                            ? activeSkill.history
                            : [
                              { id: '1', createdAt: '2026-10-11T10:00:00Z', mastery: Math.max(5, Math.round(fallbackM - 20)), risk: fallbackR, verdict: 'WRONG_ANSWER' },
                              { id: '2', createdAt: '2026-10-12T10:00:00Z', mastery: Math.max(5, Math.round(fallbackM - 15)), risk: fallbackR, verdict: 'WRONG_ANSWER' },
                              { id: '3', createdAt: '2026-10-13T10:00:00Z', mastery: Math.max(5, Math.round(fallbackM - 8)), risk: fallbackR, verdict: 'ACCEPTED' },
                              { id: '4', createdAt: '2026-10-14T10:00:00Z', mastery: Math.max(5, Math.round(fallbackM - 4)), risk: fallbackR, verdict: 'ACCEPTED' },
                              { id: '5', createdAt: '2026-10-14T17:00:00Z', mastery: fallbackM, risk: fallbackR, verdict: activeSkill?.latestVerdict || 'ACCEPTED' },
                            ];

                          const count = historyPoints.length;
                          const svgWidth = 560;
                          const svgHeight = 260;
                          const padX = 40;
                          const padY = 25;
                          const chartW = svgWidth - 2 * padX;
                          const chartH = svgHeight - 2 * padY;

                          const coords = historyPoints.map((pt: any, idx: number) => {
                            const x = padX + (idx / Math.max(1, count - 1)) * chartW;
                            const y = padY + ((100 - pt.mastery) / 100) * chartH;
                            return { x, y, pt, idx };
                          });

                          const linePath = coords.map((c: any, i: number) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
                          const areaPath = `${linePath} L ${coords[coords.length - 1]?.x || chartW} ${padY + chartH} L ${padX} ${padY + chartH} Z`;
                          const y70 = padY + ((100 - 70) / 100) * chartH;

                          return (
                            <div
                              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4 h-full flex flex-col justify-between"
                              style={{ fontFamily: "'Inter', sans-serif" }}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                                <div>
                                  <h5 className="font-extrabold text-xs text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                                    <LineChart className="w-4 h-4 text-indigo-600" />
                                    <span>Biểu Đồ Tiến Trình Học Tập ({activeSkill?.skillTag})</span>
                                  </h5>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Biến thiên điểm làm chủ qua {count} lần nộp. Xanh: Đạt (AC), Đỏ: Lỗi (CE/WA).
                                  </p>
                                </div>

                                <div className="relative flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                                  <label className="text-[11px] font-bold text-slate-500 whitespace-nowrap hidden sm:inline">Kỹ năng:</label>
                                  <div className="relative">
                                    <select
                                      value={timelineSkillTag}
                                      onChange={(e) => setTimelineSkillTag(e.target.value)}
                                      className="appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold text-[11px] rounded-xl pl-3 pr-8 py-1.5 transition-all shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                                      style={{ fontFamily: "'Inter', sans-serif" }}
                                    >
                                      {uniqueSkillsSummary.map((sk) => (
                                        <option key={sk.skillTag} value={sk.skillTag}>
                                          {sk.skillTag} (M: {sk.latestMastery}%)
                                        </option>
                                      ))}
                                    </select>
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  </div>
                                </div>
                              </div>

                              <div className="w-full relative flex-1 flex items-center justify-center min-h-[220px]">
                                <svg
                                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                                  className="w-full h-auto select-none overflow-visible max-h-[300px]"
                                  style={{ fontFamily: "'Inter', sans-serif" }}
                                >
                                  <defs>
                                    <linearGradient id="dktAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                      <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
                                      <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                                    </linearGradient>
                                  </defs>

                                  {[0, 25, 50, 75, 100].map((val) => {
                                    const y = padY + ((100 - val) / 100) * chartH;
                                    return (
                                      <g key={val}>
                                        <line x1={padX} y1={y} x2={svgWidth - padX} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                                        <text
                                          x={padX - 8}
                                          y={y + 3.5}
                                          textAnchor="end"
                                          fontSize="9.5"
                                          fill="#94a3b8"
                                          fontWeight="600"
                                          style={{ fontFamily: "'Inter', sans-serif" }}
                                        >
                                          {val}%
                                        </text>
                                      </g>
                                    );
                                  })}

                                  <line x1={padX} y1={y70} x2={svgWidth - padX} y2={y70} stroke="#10b981" strokeWidth="1.5" strokeDasharray="5 3" />
                                  <text
                                    x={svgWidth - padX - 4}
                                    y={y70 - 6}
                                    textAnchor="end"
                                    fontSize="10"
                                    fill="#059669"
                                    fontWeight="700"
                                    style={{ fontFamily: "'Inter', sans-serif" }}
                                  >
                                    Ngưỡng chuẩn (70%)
                                  </text>

                                  <path d={areaPath} fill="url(#dktAreaGrad)" />

                                  <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                                  {hoveredDataPoint && (
                                    <line
                                      x1={hoveredDataPoint.x}
                                      y1={padY}
                                      x2={hoveredDataPoint.x}
                                      y2={padY + chartH}
                                      stroke="#3b82f6"
                                      strokeWidth="1.5"
                                      strokeDasharray="3 3"
                                      opacity="0.75"
                                    />
                                  )}

                                  {coords.map((c: any) => {
                                    const isAccepted = c.pt.verdict === 'ACCEPTED' || c.pt.verdict === 'AC';
                                    const isHovered = hoveredDataPoint?.idx === c.idx;

                                    return (
                                      <g key={c.idx} className="cursor-pointer">
                                        <circle
                                          cx={c.x}
                                          cy={c.y}
                                          r={isHovered ? 7 : 4.5}
                                          fill={isAccepted ? '#10b981' : '#f43f5e'}
                                          stroke="#ffffff"
                                          strokeWidth={isHovered ? 3 : 2}
                                          className="transition-all duration-150 pointer-events-none"
                                        />
                                        <circle
                                          cx={c.x}
                                          cy={c.y}
                                          r={18}
                                          fill="transparent"
                                          className="cursor-pointer"
                                          onMouseEnter={() => setHoveredDataPoint(c)}
                                          onMouseLeave={() => setHoveredDataPoint(null)}
                                        />
                                      </g>
                                    );
                                  })}
                                </svg>

                                {hoveredDataPoint && (
                                  <div
                                    className="absolute bg-slate-900/95 backdrop-blur-xs text-white text-[11px] p-2.5 rounded-xl shadow-xl pointer-events-none z-20 space-y-1 border border-slate-700 -translate-x-1/2 -translate-y-full"
                                    style={{
                                      fontFamily: "'Inter', sans-serif",
                                      left: `${(hoveredDataPoint.x / svgWidth) * 100}%`,
                                      top: `${(hoveredDataPoint.y / svgHeight) * 100 - 6}%`,
                                    }}
                                  >
                                    <div className="font-bold text-white flex items-center gap-1.5 border-b border-slate-700 pb-1">
                                      <span>Lần nộp #{hoveredDataPoint.idx + 1}</span>
                                      <span className={hoveredDataPoint.pt.verdict === 'ACCEPTED' || hoveredDataPoint.pt.verdict === 'AC' ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                                        ({hoveredDataPoint.pt.verdict || 'EVAL'})
                                      </span>
                                    </div>
                                    <div className="text-slate-300">
                                      DKT Mastery: <strong className="text-blue-300 font-bold">{hoveredDataPoint.pt.mastery}%</strong> • Rủi ro: <strong className="text-rose-300 font-bold">{hoveredDataPoint.pt.risk}%</strong>
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      {new Date(hoveredDataPoint.pt.createdAt).toLocaleString('vi-VN')}
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                                <div className="flex items-center gap-3 font-semibold">
                                  <span className="flex items-center gap-1 text-emerald-700">
                                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Bài nộp đạt (AC)
                                  </span>
                                  <span className="flex items-center gap-1 text-rose-700">
                                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Bài nộp lỗi (CE/WA)
                                  </span>
                                </div>
                                <span className="text-[10.5px] text-slate-400 italic">
                                  Rê chuột vào điểm dữ liệu để xem chi tiết
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      <div className="space-y-3">
                        <h5 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider">
                          Danh Sách Toàn Diện Kỹ Năng Độc Nhất Của Người Học ({uniqueSkillsSummary.length} kỹ năng)
                        </h5>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                          {uniqueSkillsSummary.map((sk) => {
                            const isPassing = sk.latestMastery >= 70;
                            const isBorderline = sk.latestMastery >= 50;

                            return (
                              <div
                                key={sk.skillTag}
                                className="p-4 bg-white border border-slate-200 rounded-2xl space-y-3 shadow-2xs hover:border-blue-300 transition-all"
                              >
                                <div className="flex items-center justify-between">
                                  <h6 className="font-extrabold text-sm text-slate-900 truncate" title={sk.skillTag}>
                                    {sk.skillTag}
                                  </h6>
                                  {sk.trend === 'RISING' ? (
                                    <span className="p-1 rounded bg-emerald-50 text-emerald-700" title="Đang tiến bộ">
                                      <TrendingUp className="w-3.5 h-3.5" />
                                    </span>
                                  ) : sk.trend === 'FALLING' ? (
                                    <span className="p-1 rounded bg-rose-50 text-rose-700" title="Đang suy giảm">
                                      <TrendingDown className="w-3.5 h-3.5" />
                                    </span>
                                  ) : (
                                    <span className="p-1 rounded bg-slate-100 text-slate-500" title="Ổn định">
                                      •
                                    </span>
                                  )}
                                </div>

                                <div className="space-y-1.5">
                                  <div className="flex justify-between items-center text-xs">
                                    <span className="text-slate-500 text-[11px]">Độ thành thạo DKT:</span>
                                    <span className={`font-mono font-black ${isPassing ? 'text-emerald-700' : isBorderline ? 'text-blue-700' : 'text-rose-700'
                                      }`}>
                                      {sk.latestMastery}%
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${isPassing ? 'bg-emerald-500' : isBorderline ? 'bg-blue-600' : 'bg-rose-500'
                                        }`}
                                      style={{ width: `${sk.latestMastery}%` }}
                                    />
                                  </div>
                                </div>

                                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono text-slate-500">
                                  <span>Rủi ro LightGBM:</span>
                                  <span className={`font-bold ${sk.latestRisk >= 70 ? 'text-rose-600' : 'text-slate-700'}`}>
                                    {sk.latestRisk}%
                                  </span>
                                </div>

                                <div className="text-[10.5px] text-slate-400 font-mono">
                                  <span>{sk.attemptCount} lượt nộp • </span>
                                  <span>{new Date(sk.lastAssessedAt).toLocaleDateString('vi-VN')}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {drawerActiveTab === 'risk' && (
                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                        <div>
                          <h4 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                            <ShieldAlert className="w-4 h-4 text-rose-600" />
                            <span>Dự Báo Nguy Cơ Bỏ Học LightGBM Theo Từng Kỹ Năng</span>
                          </h4>
                          <p className="text-[11.5px] text-slate-500 mt-0.5">
                            Mô hình Machine Learning phân rã xác suất rủi ro bế tắc trên từng khái niệm lập trình cụ thể, giúp định vị chính xác nguyên nhân gốc rễ thay vì một chỉ số chung.
                          </p>
                        </div>
                        <span className="px-3 py-1 bg-rose-50 text-rose-700 font-bold rounded-xl text-xs border border-rose-200 self-start sm:self-auto font-mono">
                          Phân rã {uniqueSkillsSummary.length} kỹ năng
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="p-4 bg-rose-50/80 border border-rose-200 rounded-2xl shadow-2xs">
                          <span className="text-[11px] font-bold text-rose-800 uppercase tracking-wider block">Kỹ năng nguy cơ cao nhất</span>
                          <div className="text-xl font-extrabold text-rose-900 mt-1 truncate">
                            {studentDetail.telemetry?.weakestSkillTitle || uniqueSkillsSummary.find((s) => s.latestRisk >= 70)?.skillTag || 'Basic Code'}
                          </div>
                          <span className="text-xs text-rose-700 font-mono font-black mt-1 block">
                            Rủi ro bỏ học: {uniqueSkillsSummary.length > 0 ? Math.max(...uniqueSkillsSummary.map((s) => s.latestRisk)) : 55}%
                          </span>
                        </div>

                        <div className="p-4 bg-emerald-50/80 border border-emerald-200 rounded-2xl shadow-2xs">
                          <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">Kỹ năng an toàn nhất</span>
                          <div className="text-xl font-extrabold text-emerald-900 mt-1 truncate">
                            {studentDetail.telemetry?.strongestSkillTitle || uniqueSkillsSummary.find((s) => s.latestRisk < 30)?.skillTag || 'Input and Output'}
                          </div>
                          <span className="text-xs text-emerald-700 font-mono font-black mt-1 block">
                            Rủi ro rất thấp: {uniqueSkillsSummary.length > 0 ? Math.min(...uniqueSkillsSummary.map((s) => s.latestRisk)) : 12}%
                          </span>
                        </div>

                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl shadow-2xs">
                          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Ngưỡng cảnh báo tự động</span>
                          <div className="text-2xl font-mono font-black text-slate-900 mt-1">
                            &ge; 70%
                          </div>
                          <span className="text-[11px] text-slate-500 mt-1 block">
                            Tự động kích hoạt luồng can thiệp AI đa mức
                          </span>
                        </div>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                              <Target className="w-4 h-4 text-rose-600" />
                              <span>Biểu Đồ So Sánh Mức Độ Rủi Ro Giữa Các Kỹ Năng</span>
                            </h5>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Đường đứt nét đỏ biểu thị ngưỡng nguy cấp (70%). Kỹ năng vượt ngưỡng đỏ cần được ưu tiên hỗ trợ sư phạm tức thì.
                            </p>
                          </div>
                          <div className="flex items-center gap-3 text-[10.5px] font-mono">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> Nguy cấp (&ge;70%)</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Cần theo dõi (40-69%)</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> An toàn (&lt;40%)</span>
                          </div>
                        </div>

                        <div className="space-y-3 pt-2">
                          {uniqueSkillsSummary.map((sk) => {
                            const isCritical = sk.latestRisk >= 70;
                            const isWarning = sk.latestRisk >= 40;

                            return (
                              <div key={sk.skillTag} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                                <div className="flex items-center justify-between text-xs">
                                  <div className="flex items-center gap-2">
                                    <span className="font-extrabold text-slate-900">{sk.skillTag}</span>
                                    {isCritical ? (
                                      <span className="px-2 py-0.2 rounded font-bold text-[10px] bg-rose-100 text-rose-800 border border-rose-300">
                                        Cần can thiệp khẩn cấp
                                      </span>
                                    ) : isWarning ? (
                                      <span className="px-2 py-0.2 rounded font-bold text-[10px] bg-amber-100 text-amber-800 border border-amber-300">
                                        Theo dõi sư phạm
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.2 rounded font-bold text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-300">
                                        An toàn / Tốt
                                      </span>
                                    )}
                                  </div>
                                  <span className={`font-mono font-black text-sm ${isCritical ? 'text-rose-600' : isWarning ? 'text-amber-600' : 'text-emerald-700'
                                    }`}>
                                    {sk.latestRisk}%
                                  </span>
                                </div>

                                <div className="relative h-2.5 w-full bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className="absolute top-0 bottom-0 w-0.5 bg-rose-600 z-10"
                                    style={{ left: '70%' }}
                                    title="Ngưỡng nguy cấp 70%"
                                  />
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ${isCritical ? 'bg-rose-600' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'
                                      }`}
                                    style={{ width: `${Math.min(100, Math.max(2, sk.latestRisk))}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <SkillsRadarChart
                        skills={uniqueSkillsSummary}
                        title="Biểu Đồ Radar Mức Độ Rủi Ro Bỏ Học LightGBM & Thành Thạo DKT"
                        subtitle="Mô hình radar mạng nhện đa chiều giúp nhận diện ngay kỹ năng có nguy cơ bế tắc vượt ngưỡng"
                        initialMode="risk"
                      />

                      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                        <div className="p-4 bg-slate-50 border-b border-slate-200">
                          <h5 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider">
                            Bảng Phân Tích Rủi Ro & Đề Xuất Can Thiệp Sư Phạm Theo Từng Kỹ Năng
                          </h5>
                        </div>

                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50/50 border-b border-slate-200 text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider">
                              <th className="p-3 pl-4">Kỹ năng</th>
                              <th className="p-3 text-center">Rủi ro LightGBM</th>
                              <th className="p-3 text-center">Mức cảnh báo</th>
                              <th className="p-3">Nguyên nhân / Yếu tố gây rủi ro</th>
                              <th className="p-3 pr-4">Hành động Can thiệp AI Đề xuất</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-sans">
                            {uniqueSkillsSummary.map((sk) => {
                              const isCritical = sk.latestRisk >= 70;
                              const isWarning = sk.latestRisk >= 40;

                              return (
                                <tr key={sk.skillTag} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="p-3 pl-4 font-extrabold text-slate-900">
                                    {sk.skillTag}
                                  </td>
                                  <td className="p-3 text-center">
                                    <span className={`px-2.5 py-1 rounded font-mono font-black text-xs ${isCritical
                                      ? 'bg-rose-100 text-rose-800'
                                      : isWarning
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-emerald-100 text-emerald-800'
                                      }`}>
                                      {sk.latestRisk}%
                                    </span>
                                  </td>
                                  <td className="p-3 text-center">
                                    {isCritical ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                        Mức 4: Khẩn cấp
                                      </span>
                                    ) : isWarning ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                        Mức 3: Theo dõi
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        Mức 1: Bình thường
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-3 text-slate-600 text-[11px]">
                                    {isCritical || sk.latestRisk >= 50
                                      ? `Bế tắc học tập (${sk.consecutiveFailures > 0 ? sk.consecutiveFailures : 1} lỗi lặp), tỷ lệ bài làm chưa đạt cao trên cú pháp cơ bản.`
                                      : isWarning
                                        ? 'Thỉnh thoảng gặp bế tắc logic kiểm tra điều kiện hoặc vòng lặp.'
                                        : 'Làm chủ tốt, không phát hiện bế tắc học tập, thời gian giải bài tối ưu.'}
                                  </td>
                                  <td className="p-3 pr-4">
                                    {isCritical ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200">
                                        <Sparkles className="w-3.5 h-3.5" />
                                        <span>Giao bài bổ trợ vi mô & Hướng dẫn từng bước (Level 4)</span>
                                      </span>
                                    ) : isWarning ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200">
                                        <span>Cung cấp gợi ý khung thuật toán (Level 2/3)</span>
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-slate-500">
                                        Duy trì lộ trình học tập tự chủ
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {drawerActiveTab === 'agent' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider">
                            Vết Quyết định Can thiệp Sư phạm (Pedagogical Decision Trace)
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Chi tiết hành động hỗ trợ thích ứng tự động từ Agent đối với người học qua từng bài nộp & can thiệp
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {studentDetail.allToolsDisabled ? (
                            <span className="px-2.5 py-1 bg-amber-100 text-amber-800 font-bold rounded-xl text-xs border border-amber-300 flex items-center gap-1.5">
                              <ShieldOff className="w-3.5 h-3.5 text-amber-600" /> Đã tắt 5/5 công cụ AI
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 font-bold rounded-xl text-xs border border-emerald-200 flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Công cụ AI đang bật
                            </span>
                          )}
                          <span className="px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-xl text-xs border border-blue-200">
                            {studentDetail.decisions?.length || 0} vết can thiệp sư phạm
                          </span>
                        </div>
                      </div>

                      {studentDetail.allToolsDisabled && (
                        <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-2xl flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2.5 text-amber-900">
                            <Sliders className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              <strong>Chế độ kiểm tra độc lập:</strong> Giảng viên đã TẮT toàn bộ 5 công cụ hỗ trợ người học trong "Quản lý công cụ". Tab này ghi nhận chẩn đoán và rủi ro; học sinh không nhận gợi ý, bài tập bổ trợ hay chatbot AI.
                            </span>
                          </div>
                          <span className="px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg bg-amber-200/80 text-amber-800 shrink-0">
                            Tools Disabled
                          </span>
                        </div>
                      )}

                      {(!studentDetail.decisions || studentDetail.decisions.length === 0) ? (
                        <div className="p-12 text-center text-slate-400 text-xs bg-white border border-slate-200 rounded-2xl">
                          Chưa có vết quyết định can thiệp sư phạm nào cho người học này.
                        </div>
                      ) : (() => {
                        const allDecisions = studentDetail.decisions;
                        const totalDecisions = allDecisions.length;
                        const totalDecisionPages = Math.ceil(totalDecisions / decisionLimit) || 1;
                        const currentDecisionPage = Math.min(Math.max(1, decisionPage), totalDecisionPages);
                        const decisionOffset = (currentDecisionPage - 1) * decisionLimit;
                        const pagedDecisions = allDecisions.slice(decisionOffset, decisionOffset + decisionLimit);

                        return (
                          <div className="space-y-4">
                            <div className="space-y-3">
                              {pagedDecisions.map((dec, idx) => {
                                const decisionNum = totalDecisions - (decisionOffset + idx);
                                const dktMastery = dec.dktMasteryPercent ?? (studentDetail.telemetry?.masteryPercent || 50);
                                const lgbRisk = dec.lgbDropoutRisk ?? (studentDetail.telemetry?.dropoutRisk || 20);
                                const levelNum = dec.level ?? 4;
                                const isHighRisk = lgbRisk >= 60 || dktMastery <= 40 || levelNum >= 4;

                                return (
                                  <div
                                    key={dec.id}
                                    onClick={() => setSelectedDecisionDetail({ decision: dec, decisionNum })}
                                    className={`p-4 bg-white border rounded-2xl space-y-3 text-xs shadow-2xs hover:shadow-md transition-all cursor-pointer group ${
                                      isHighRisk
                                        ? 'border-rose-200/90 hover:border-rose-400 bg-gradient-to-br from-white to-rose-50/20'
                                        : 'border-slate-200 hover:border-blue-400'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="px-2.5 py-0.5 bg-slate-900 text-white font-mono font-black text-xs rounded-xl shadow-2xs">
                                          #{decisionNum}
                                        </span>
                                        <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                                          Kỹ năng: {dec.skillTag}
                                        </span>

                                        {levelNum === 4 ? (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                                            <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                                            Mức 4: Can Thiệp Khẩn Cấp (Yếu)
                                          </span>
                                        ) : levelNum === 3 ? (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                                            <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                                            Mức 3: Cần Giàn Giáo Hỗ Trợ
                                          </span>
                                        ) : levelNum === 2 ? (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                                            <Info className="w-3 h-3 text-blue-600 shrink-0" />
                                            Mức 2: Củng Cố & Mở Rộng
                                          </span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                            Mức 1: Thành Thạo
                                          </span>
                                        )}

                                        {dec.status === 'RESOLVED_IMPROVED' ? (
                                          <span className="px-2 py-0.5 rounded-lg text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                            <Check className="w-3 h-3" /> Đã khắc phục & Tiến bộ
                                          </span>
                                        ) : dec.status === 'INEFFECTIVE' ? (
                                          <span className="px-2 py-0.5 rounded-lg text-[9.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                                            <AlertCircle className="w-3 h-3" /> Chưa đạt hiệu quả
                                          </span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-lg text-[9.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" /> Đang hoạt động
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 bg-slate-50 px-2.5 py-0.5 rounded-lg border border-slate-200">
                                        <Clock className="w-3 h-3 text-slate-400" />
                                        <span>
                                          {new Date(dec.createdAt).toLocaleTimeString('vi-VN', {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                            second: '2-digit',
                                          })}{' '}
                                          {new Date(dec.createdAt).toLocaleDateString('vi-VN', {
                                            day: '2-digit',
                                            month: '2-digit',
                                            year: 'numeric',
                                          })}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-slate-50/70 rounded-xl border border-slate-200/70">
                                      <div className="space-y-1">
                                        <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs truncate">
                                          <BookOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                          <span className="text-slate-500 font-medium">Bài:</span>
                                          <span className="text-slate-900 truncate">{dec.lessonTitle}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs truncate">
                                          <Code2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                          <span className="text-slate-500 font-medium">Bài tập:</span>
                                          <span className="text-slate-900 truncate">{dec.problemTitle}</span>
                                        </div>
                                      </div>

                                      <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                          {dec.submission?.verdict === 'ACCEPTED' || dec.submission?.verdict === 'AC' ? (
                                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                              ACCEPTED (Đạt)
                                            </span>
                                          ) : dec.submission?.verdict === 'COMPILATION_ERROR' || dec.submission?.verdict === 'CE' ? (
                                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                              COMPILATION_ERROR
                                            </span>
                                          ) : dec.submission?.verdict === 'WRONG_ANSWER' || dec.submission?.verdict === 'WA' ? (
                                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                              WRONG_ANSWER
                                            </span>
                                          ) : (
                                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-300">
                                              {dec.submission?.verdict || 'FAIL'}
                                            </span>
                                          )}
                                          <span className="font-mono font-bold text-slate-800 text-xs">
                                            {dec.submission?.score ?? 0}/100 đ
                                          </span>
                                        </div>
                                        <div className="text-[10.5px] text-slate-500 font-mono">
                                          <span>Tần suất lỗi: </span>
                                          <span className="font-bold text-rose-600">
                                            {dec.submission?.consecutiveFailures || 1} lần lỗi liên tiếp
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between sm:justify-start sm:gap-4">
                                        <div className="space-y-0.5">
                                          <span className="text-[9.5px] text-slate-400 font-bold uppercase tracking-wider block">
                                            DKT Thành thạo
                                          </span>
                                          <span className="font-mono font-black text-sm text-blue-700">
                                            {dktMastery}%
                                          </span>
                                        </div>
                                        <div className="h-6 w-px bg-slate-200 hidden sm:block" />
                                        <div className="space-y-0.5">
                                          <span className="text-[9.5px] text-slate-400 font-bold uppercase tracking-wider block">
                                            Rủi ro LightGBM
                                          </span>
                                          <span className={`font-mono font-black text-sm ${lgbRisk >= 60 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                            {lgbRisk}% {lgbRisk >= 60 && '⚠️'}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                                          Công cụ can thiệp:
                                        </span>
                                        {dec.allToolsDisabled ? (
                                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                                            <ShieldOff className="w-3 h-3 text-amber-600" /> Đã tắt 5/5 công cụ
                                          </span>
                                        ) : (!dec.toolsUsed || dec.toolsUsed.filter((t) => t.toolKey !== 'create_teacher_alert').length === 0) ? (
                                          <span className="text-[10px] font-medium text-slate-400 italic">
                                            Không kích hoạt công cụ
                                          </span>
                                        ) : (
                                          <>
                                            {dec.hintDelivered && dec.toolsUsed?.some((t) => t.toolKey === 'deliver_hint') && (
                                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                                                <Lightbulb className="w-3 h-3 text-amber-600" /> Gợi ý sư phạm
                                              </span>
                                            )}
                                            {dec.remedialAssigned && dec.toolsUsed?.some((t) => t.toolKey === 'assign_exercise') && (
                                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-800 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-lg">
                                                <BookOpen className="w-3 h-3 text-purple-600" /> Bài tập bổ trợ
                                              </span>
                                            )}
                                            {dec.toolsUsed?.some((t) => t.toolKey === 'generate_comprehensive_dossier') && (
                                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-lg">
                                                <FileText className="w-3 h-3 text-blue-600" /> Báo cáo hồ sơ
                                              </span>
                                            )}
                                            {dec.toolsUsed?.some((t) => t.toolKey === 'chatbot') && (
                                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-lg">
                                                <Bot className="w-3 h-3 text-indigo-600" /> Chatbot AI
                                              </span>
                                            )}
                                          </>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1 text-xs font-bold text-blue-600 group-hover:text-blue-700 bg-blue-50/80 group-hover:bg-blue-100 border border-blue-200 px-3 py-1.5 rounded-xl transition-all shadow-2xs">
                                        <span>Xem chi tiết form can thiệp sư phạm</span>
                                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                              <div className="flex flex-wrap items-center gap-3 text-slate-600">
                                <span>
                                  Hiển thị <strong className="font-mono text-slate-900">{totalDecisions === 0 ? 0 : decisionOffset + 1}</strong> - <strong className="font-mono text-slate-900">{Math.min(decisionOffset + decisionLimit, totalDecisions)}</strong> trên tổng số <strong className="font-mono text-slate-900">{totalDecisions}</strong> vết can thiệp (Offset: <span className="font-mono font-bold text-slate-800">{decisionOffset}</span>)
                                </span>
                                <span className="text-slate-300 hidden sm:inline">•</span>
                                <div className="flex items-center gap-1.5 font-bold">
                                  <span className="text-slate-500">Giới hạn (Limit):</span>
                                  <select
                                    value={decisionLimit}
                                    onChange={(e) => {
                                      setDecisionLimit(Number(e.target.value));
                                      setDecisionPage(1);
                                    }}
                                    className="bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-2 py-1 font-mono font-bold focus:outline-hidden focus:ring-1 focus:ring-blue-500 cursor-pointer"
                                  >
                                    <option value={5}>5 / trang</option>
                                    <option value={10}>10 / trang</option>
                                    <option value={20}>20 / trang</option>
                                    <option value={50}>50 / trang</option>
                                  </select>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 font-mono">
                                <button
                                  onClick={() => setDecisionPage(1)}
                                  disabled={currentDecisionPage <= 1}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all font-bold cursor-pointer"
                                  title="Trang đầu"
                                >
                                  «
                                </button>
                                <button
                                  onClick={() => setDecisionPage((p) => Math.max(1, p - 1))}
                                  disabled={currentDecisionPage <= 1}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all font-bold cursor-pointer flex items-center gap-1"
                                >
                                  ‹ Trước
                                </button>

                                <div className="flex items-center gap-1">
                                  {Array.from({ length: totalDecisionPages }, (_, i) => i + 1)
                                    .filter((p) => {
                                      if (totalDecisionPages <= 7) return true;
                                      if (p === 1 || p === totalDecisionPages) return true;
                                      return Math.abs(p - currentDecisionPage) <= 1;
                                    })
                                    .map((p, pIdx, arr) => {
                                      const prev = arr[pIdx - 1];
                                      return (
                                        <React.Fragment key={p}>
                                          {prev && p - prev > 1 && (
                                            <span className="px-1 text-slate-400">...</span>
                                          )}
                                          <button
                                            onClick={() => setDecisionPage(p)}
                                            className={`min-w-8 h-8 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                                              currentDecisionPage === p
                                                ? 'bg-blue-600 text-white shadow-2xs font-black'
                                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                            }`}
                                          >
                                            {p}
                                          </button>
                                        </React.Fragment>
                                      );
                                    })}
                                </div>

                                <button
                                  onClick={() => setDecisionPage((p) => Math.min(totalDecisionPages, p + 1))}
                                  disabled={currentDecisionPage >= totalDecisionPages}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all font-bold cursor-pointer flex items-center gap-1"
                                >
                                  Sau ›
                                </button>
                                <button
                                  onClick={() => setDecisionPage(totalDecisionPages)}
                                  disabled={currentDecisionPage >= totalDecisionPages}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all font-bold cursor-pointer"
                                  title="Trang cuối"
                                >
                                  »
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {drawerActiveTab === 'remedial' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider">
                            Bài tập bổ trợ & Thử thách AI đã giao
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Các bài tập củng cố được đề xuất dựa trên điểm yếu kỹ năng của người học
                          </p>
                        </div>
                      </div>

                      {studentDetail.remedialSessions?.length === 0 ? (
                        <div className="p-12 text-center text-slate-400 text-xs bg-white border border-slate-200 rounded-2xl">
                          Chưa giao bài tập bổ trợ nào.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {studentDetail.remedialSessions.map((rem) => (
                            <div key={rem.id} className="p-4 bg-white border border-slate-200 rounded-2xl flex items-center justify-between text-xs shadow-2xs">
                              <div>
                                <h5 className="font-bold text-slate-900 text-sm">{rem.problemTitle}</h5>
                                <p className="text-[11px] text-slate-400 font-mono mt-1">
                                  Thử {rem.attemptCount} lần • {Math.round(rem.durationSeconds / 60)} phút làm bài
                                </p>
                              </div>
                              <span className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold ${rem.isSolved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                }`}>
                                {rem.isSolved ? 'Đã giải quyết (AC)' : 'Đang thực hiện'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {drawerActiveTab === 'notes' && (
                    <div className="space-y-6">
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3">
                        <h4 className="text-xs font-black uppercase text-slate-900 tracking-wider">
                          Thêm nhật ký & Ghi chú chuyên môn
                        </h4>

                        <textarea
                          value={drawerNewNote}
                          onChange={(e) => setDrawerNewNote(e.target.value)}
                          placeholder="Thêm ghi chú sư phạm, nhận định chuyên môn hoặc kế hoạch bồi dưỡng..."
                          rows={3}
                          className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-sans"
                        />
                        <div className="flex justify-end">
                          <button
                            onClick={handleSaveDrawerNote}
                            disabled={savingDrawerNote || !drawerNewNote.trim()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-2xs"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Lưu ghi chú</span>
                          </button>
                        </div>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3">
                        <span className="text-xs font-black uppercase text-slate-900 tracking-wider block">
                          Lịch sử kiểm toán hồ sơ (Audit Trail)
                        </span>
                        {studentDetail.auditLogs?.length === 0 ? (
                          <p className="text-xs text-slate-400 py-4 text-center">Chưa có bản ghi kiểm toán nào.</p>
                        ) : (
                          <div className="space-y-2">
                            {studentDetail.auditLogs?.map((log) => (
                              <div key={log.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-bold text-slate-800">{log.action}</span>
                                  <span className="font-mono text-slate-400">{new Date(log.createdAt).toLocaleString('vi-VN')}</span>
                                </div>
                                <p className="text-[11.5px] text-slate-600">{log.details}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedDecisionDetail && (() => {
        const dec = selectedDecisionDetail.decision;
        const decisionNum = selectedDecisionDetail.decisionNum;
        const dktMastery = dec.dktMasteryPercent ?? (studentDetail?.telemetry?.masteryPercent || 50);
        const lgbRisk = dec.lgbDropoutRisk ?? (studentDetail?.telemetry?.dropoutRisk || 20);
        const levelNum = dec.level ?? 4;
        const isHighRisk = lgbRisk >= 60 || dktMastery <= 40 || levelNum >= 4;

        return (
          <div className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-6xl w-full shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-blue-50/30 to-indigo-50/20 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-base text-slate-900 tracking-tight">
                        HỒ SƠ CHI TIẾT VẾT CAN THIỆP SƯ PHẠM AI #{decisionNum}
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200 font-mono">
                        {dec.skillTag}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>Người học: <strong>{studentDetail?.student?.name || 'Học viên'}</strong> {studentDetail?.student?.sbd ? `(SBD: ${studentDetail.student.sbd})` : ''}</span>
                      <span>•</span>
                      <span className="font-mono text-slate-600">
                        {new Date(dec.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}{' '}
                        {new Date(dec.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedDecisionDetail(null)}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5 text-xs">
                <div className="space-y-2">
                  <h5 className="text-[11px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                    <span>1. Ngữ cảnh Học tập & Kết quả Bài nộp Kích hoạt Can thiệp</span>
                  </h5>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Bài học lý thuyết</span>
                      <span className="font-bold text-slate-900 text-xs block mt-0.5">{dec.lessonTitle || 'Không xác định'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Bài tập thực hành</span>
                      <span className="font-bold text-slate-900 text-xs block mt-0.5">{dec.problemTitle || 'Không xác định'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Kết quả chấm bài & Điểm</span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {dec.submission?.verdict === 'ACCEPTED' || dec.submission?.verdict === 'AC' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            ACCEPTED (Đạt)
                          </span>
                        ) : dec.submission?.verdict === 'COMPILATION_ERROR' || dec.submission?.verdict === 'CE' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-100 text-rose-800 border border-rose-300">
                            COMPILATION_ERROR
                          </span>
                        ) : dec.submission?.verdict === 'WRONG_ANSWER' || dec.submission?.verdict === 'WA' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            WRONG_ANSWER
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-300">
                            {dec.submission?.verdict || 'FAIL'}
                          </span>
                        )}
                        <span className="font-mono font-extrabold text-slate-900">
                          {dec.submission?.score ?? 0}/100 đ
                        </span>
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Tần suất & Động cơ</span>
                      <span className="text-rose-600 font-bold text-xs block mt-0.5 font-mono">
                        {dec.submission?.consecutiveFailures || 1} lần nộp lỗi liên tiếp
                      </span>
                      <span className="text-[10px] text-slate-400 block font-mono">
                        Động cơ: {dec.decidedBy || 'AI_AGENT'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h5 className="text-[11px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-indigo-600" />
                    <span>2. Chỉ số Đánh giá Năng lực (AI Twin Telemetry & Prediction)</span>
                  </h5>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 bg-blue-50/60 border border-blue-200/80 rounded-2xl space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-blue-700 font-bold uppercase tracking-wider">
                          Độ thành thạo DKT
                        </span>
                        <span className="font-mono font-black text-sm text-blue-700">{dktMastery}%</span>
                      </div>
                      <div className="w-full bg-blue-200/70 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-blue-600 h-full rounded-full transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, dktMastery))}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-blue-600 font-medium">
                        {dktMastery >= 70 ? 'Mức thành thạo tốt' : dktMastery >= 50 ? 'Mức trung bình' : 'Dưới ngưỡng yêu cầu (yếu)'}
                      </p>
                    </div>

                    <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
                      lgbRisk >= 60 ? 'bg-rose-50/70 border-rose-200' : 'bg-emerald-50/70 border-emerald-200'
                    }`}>
                      <div className="flex items-center justify-between">
                        <span className={`text-[10px] font-bold uppercase tracking-wider ${
                          lgbRisk >= 60 ? 'text-rose-700' : 'text-emerald-700'
                        }`}>
                          Rủi ro tụt hậu LightGBM
                        </span>
                        <span className={`font-mono font-black text-sm ${
                          lgbRisk >= 60 ? 'text-rose-600' : 'text-emerald-700'
                        }`}>
                          {lgbRisk}% {lgbRisk >= 60 && '⚠️ (Rất cao)'}
                        </span>
                      </div>
                      <div className={`w-full h-2 rounded-full overflow-hidden ${
                        lgbRisk >= 60 ? 'bg-rose-200/70' : 'bg-emerald-200/70'
                      }`}>
                        <div
                          className={`h-full rounded-full transition-all ${lgbRisk >= 60 ? 'bg-rose-600' : 'bg-emerald-600'}`}
                          style={{ width: `${Math.min(100, Math.max(0, lgbRisk))}%` }}
                        />
                      </div>
                      <p className={`text-[10px] font-medium ${lgbRisk >= 60 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {lgbRisk >= 60 ? 'Nguy cơ bế tắc học tập cao' : 'Nguy cơ tụt hậu trong giới hạn an toàn'}
                      </p>
                    </div>

                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                          Cấp độ & Tín hiệu AI
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800">
                          Mức {levelNum}/4
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-slate-800">
                          {levelNum === 4
                            ? 'Mức 4: Can Thiệp Khẩn Cấp (Yếu)'
                            : levelNum === 3
                            ? 'Mức 3: Cần Giàn Giáo Hỗ Trợ'
                            : levelNum === 2
                            ? 'Mức 2: Củng Cố & Mở Rộng'
                            : 'Mức 1: Thành Thạo'}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          Hồ sơ tín hiệu: <strong className="text-slate-700">{dec.signalProfile || 'REPEATED_FAILURES'}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {isHighRisk && (
                  <div className="p-4 bg-rose-50/80 border border-rose-200 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-rose-800 font-black text-xs uppercase tracking-wide">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 animate-pulse" />
                        <span>Chính sách Cảnh báo Tự động gửi Giảng viên (Teacher Alert Policy)</span>
                      </div>
                      <span className="px-2.5 py-0.5 bg-rose-600 text-white font-mono font-bold rounded-lg text-[10px]">
                        ƯU TIÊN: {dec.teacherAlertNotice?.priority || (lgbRisk >= 75 ? 'CRITICAL' : 'HIGH')}
                      </span>
                    </div>
                    <p className="text-xs text-rose-900 font-medium leading-relaxed">
                      {dec.teacherAlertNotice?.reason ||
                        `Người học có ${dec.submission?.consecutiveFailures || 1} lần nộp lỗi liên tiếp trên kỹ năng "${dec.skillTag}". Điểm thành thạo DKT rất thấp (${dktMastery}%) và mô hình LightGBM dự báo nguy cơ tụt hậu cao (${lgbRisk}%).`}
                    </p>
                    <div className="p-3 bg-white/95 rounded-xl border border-rose-200/80 text-xs text-rose-900 font-medium flex items-start gap-2.5 shadow-2xs">
                      <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-slate-900">Khuyến nghị Giảng viên:</strong>{' '}
                        <span>
                          {dec.teacherAlertNotice?.recommendation ||
                            'Chủ động can thiệp trực tiếp 1-1, kiểm tra các lỗi cú pháp trong mã nguồn nộp và hướng dẫn giải bài tập bổ trợ đã được chèn.'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h5 className="text-[11px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>3. Chi tiết Công cụ AI & Nội dung Can thiệp Sư phạm</span>
                    </h5>
                    {dec.allToolsDisabled && (
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <ShieldOff className="w-3 h-3 text-amber-600" /> Đã tắt 5/5 công cụ AI
                      </span>
                    )}
                  </div>

                  {(!dec.toolsUsed || dec.toolsUsed.filter((t: any) => t.toolKey !== 'create_teacher_alert').length === 0) ? (
                    <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-2xl flex items-start gap-3">
                      <div className="p-2.5 bg-slate-200/80 rounded-xl text-slate-600 shrink-0 mt-0.5">
                        <ShieldOff className="w-5 h-5" />
                      </div>
                      <div className="space-y-1 text-xs text-slate-600">
                        <p className="font-bold text-slate-800 text-sm">
                          Không có công cụ AI nào can thiệp cho người học trong lần nộp này
                        </p>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          {dec.allToolsDisabled
                            ? 'Giảng viên đã TẮT toàn bộ các công cụ AI trong tab "Quản lý công cụ" (Gợi ý, Bài tập bổ trợ, Chatbot, Hồ sơ chẩn đoán). Người học thực hiện bài thi/bài tập hoàn toàn độc lập và không nhận can thiệp từ AI.'
                            : 'Các công cụ gợi ý sư phạm và bài tập bổ trợ không kích hoạt do không thuộc phạm vi can thiệp hoặc đã bị tắt bởi Giảng viên.'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {dec.hintDelivered && dec.toolsUsed?.some((t: any) => t.toolKey === 'deliver_hint') && (
                        <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-3 shadow-2xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 pb-2.5">
                            <div className="flex items-center gap-2 text-amber-950 font-bold text-xs">
                              <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" />
                              <span className="text-sm font-extrabold text-amber-950">Gợi Ý & Nhận Xét Sư Phạm Sau Lần Nộp</span>
                              <span className="text-[10px] font-mono px-2 py-0.5 bg-amber-200/70 text-amber-900 rounded-lg">Tool: deliver_hint</span>
                            </div>
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Đã gửi phân tích & chỉ dẫn đến người học
                            </span>
                          </div>

                          <div className="p-1">
                            {renderPedagogicalHint(dec.hintDelivered)}
                          </div>
                        </div>
                      )}

                      {dec.remedialAssigned && dec.toolsUsed?.some((t: any) => t.toolKey === 'assign_exercise') && (
                        <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-2xl space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-purple-950 font-bold text-xs">
                              <BookOpen className="w-4 h-4 text-purple-600 shrink-0" />
                              <span className="text-sm font-extrabold">Bài Tập Bổ Trợ Cá Nhân Hóa</span>
                              <span className="text-[10px] font-mono px-2 py-0.5 bg-purple-200/70 text-purple-900 rounded-lg">Remedial Problem Bank</span>
                            </div>
                            <span className="text-[10px] font-bold text-purple-700 bg-purple-100 border border-purple-300 px-2.5 py-0.5 rounded-full">
                              Đã chèn vào bài học
                            </span>
                          </div>
                          <div className="p-3 bg-white/95 rounded-xl border border-purple-200/80 text-xs text-purple-950 space-y-1">
                            <div>Tên bài tập: <strong className="text-purple-900">{dec.remedialAssigned.title}</strong></div>
                            <div className="flex items-center gap-3 text-[11px] text-purple-700">
                              <span>Trạng thái: <strong>{dec.remedialAssigned.status}</strong></span>
                              <span>• Công cụ: <em>Adaptive Problem Recommendation</em></span>
                            </div>
                          </div>
                        </div>
                      )}

                      {dec.toolsUsed?.some((t: any) => t.toolKey === 'generate_comprehensive_dossier') && (
                        <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-1.5">
                          <div className="flex items-center gap-2 text-blue-950 font-bold text-xs">
                            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                            <span className="text-sm font-extrabold">Hồ Sơ Bằng Chứng & Báo Cáo Chẩn Đoán Toàn Bộ Lần Nộp</span>
                          </div>
                          <p className="text-xs text-blue-900/90 leading-relaxed">
                            Đã nén và tổng hợp toàn diện nguyên nhân lỗi lặp lại qua chuỗi lần nộp bài của người học để làm căn cứ can thiệp sư phạm.
                          </p>
                        </div>
                      )}

                      {dec.toolsUsed?.some((t: any) => t.toolKey === 'chatbot') && (
                        <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-1.5">
                          <div className="flex items-center gap-2 text-indigo-950 font-bold text-xs">
                            <Bot className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span className="text-sm font-extrabold">Trợ Lý AI Chatbot Đồng Hành (Floating Chatbot)</span>
                          </div>
                          <p className="text-xs text-indigo-900/90 leading-relaxed">
                            Người học đã hỏi đáp trực tiếp và nhận phản hồi Socratic định hướng tư duy từ Chatbot.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {(dec.diagnosis || dec.goal || dec.rationale) && (
                  <div className="space-y-2">
                    <h5 className="text-[11px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-blue-600" />
                      <span>4. Chẩn đoán Sư phạm, Mục tiêu Can thiệp & Lý do của AI Agent</span>
                    </h5>
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
                      {dec.diagnosis && (
                        <div className="flex items-start gap-2 text-slate-800">
                          <span className="font-bold shrink-0">🩺 Chẩn đoán AI:</span>
                          <span className="leading-relaxed">{dec.diagnosis}</span>
                        </div>
                      )}
                      {dec.goal && (
                        <div className="flex items-start gap-2 text-slate-700">
                          <span className="font-bold shrink-0">🎯 Mục tiêu can thiệp:</span>
                          <span className="leading-relaxed">{dec.goal}</span>
                        </div>
                      )}
                      {dec.rationale && (
                        <div className="flex items-start gap-2 text-slate-600 italic">
                          <span className="font-bold shrink-0 not-italic">💡 Lý do sư phạm:</span>
                          <span className="leading-relaxed">{dec.rationale}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h5 className="text-[11px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>5. Mã Nguồn Nộp Bài & Log Lỗi Biên Dịch/Chấm Bài</span>
                  </h5>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-bold text-slate-700 font-mono uppercase">
                          Mã nguồn học sinh nộp (C/C++):
                        </span>
                        {dec.submission?.code && (
                          <button
                            onClick={() => handleCopyDecisionCode(dec.submission?.code || '', dec.id)}
                            className="flex items-center gap-1 text-[10.5px] font-bold text-blue-600 hover:text-blue-700 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer border border-blue-200"
                          >
                            {copiedDecisionId === dec.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700 font-bold">Đã sao chép</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Sao chép mã</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <pre className="p-4 bg-slate-900 text-slate-100 rounded-2xl font-mono text-xs overflow-x-auto max-h-64 leading-relaxed border border-slate-800">
                        {dec.submission?.code || '// Không có mã nguồn lưu trữ cho lần nộp này'}
                      </pre>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-rose-800 uppercase tracking-wider flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-rose-600" />
                          <span>Chẩn đoán Lỗi Kỹ thuật & Báo cáo Trình biên dịch (Compiler Diagnostics)</span>
                        </span>
                      </div>
                      {renderCompilerDiagnostics(dec.submission?.errorLog, dec.submission?.verdict)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
                <span className="text-[11px] text-slate-500 font-medium">
                  Hồ sơ can thiệp được AI ghi nhận tự động theo chuẩn kiểm toán sư phạm
                </span>
                <button
                  onClick={() => setSelectedDecisionDetail(null)}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                >
                  Đóng hồ sơ can thiệp
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {selectedSubmissionCode && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <Code2 className="w-4 h-4 text-blue-600" />
                <span>Mã nguồn: {selectedSubmissionCode.problemTitle}</span>
              </h4>
              <button onClick={() => setSelectedSubmissionCode(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl font-mono text-xs overflow-auto max-h-96">
              {selectedSubmissionCode.code || '// Không có mã nguồn được lưu'}
            </pre>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedSubmissionCode(null)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedEventHistoryAlert && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-purple-600" />
                  <span>Dòng thời gian sự kiện gộp ({selectedEventHistoryAlert.recurrenceCount} lần)</span>
                </h4>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">{selectedEventHistoryAlert.title}</p>
              </div>
              <button onClick={() => setSelectedEventHistoryAlert(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {(selectedEventHistoryAlert.eventHistory || []).map((ev, i) => (
                <div key={ev.eventId || i} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-0.5">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-bold text-slate-900">Sự kiện #{i + 1}: {ev.alertType || 'Lỗi học tập'}</span>
                    <span className="font-mono text-slate-400">{new Date(ev.timestamp).toLocaleTimeString('vi-VN')}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">{ev.triggeredRule || ev.details || 'Lặp lại lỗi tương tự'}</p>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedEventHistoryAlert(null)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {actionAlert && actionType && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h4 className="font-extrabold text-sm text-slate-900">
                {actionType === 'ACKNOWLEDGE' && 'Tiếp nhận cảnh báo'}
                {actionType === 'MONITORING' && 'Chuyển sang chế độ theo dõi chuyên sâu'}
                {actionType === 'RESOLVE' && 'Giải quyết & Đóng cảnh báo'}
                {actionType === 'DISMISS' && 'Đóng cảnh báo (Xác định không cần can thiệp)'}
                {actionType === 'NOTE' && 'Thêm ghi chú chuyên môn'}
              </h4>
              <button onClick={() => { setActionAlert(null); setActionType(null); }} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <div className="space-y-3">
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <p className="font-bold text-slate-800">{actionAlert.title}</p>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                  Học sinh: {actionAlert.student?.name} • Mức ưu tiên: {actionAlert.priority}
                </p>
              </div>

              {actionType === 'RESOLVE' && (
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Tóm tắt biện pháp đã xử lý <span className="text-rose-600">*</span>:
                  </label>
                  <textarea
                    value={actionSummary}
                    onChange={(e) => setActionSummary(e.target.value)}
                    placeholder="Ví dụ: Đã giải thích trực tiếp cho sinh viên về cấu trúc vòng lặp; sinh viên đã nộp lại thành công."
                    rows={3}
                    className="w-full p-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-sans"
                  />
                </div>
              )}

              {actionType === 'DISMISS' && (
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Lý do đóng cảnh báo:
                  </label>
                  <input
                    type="text"
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Ví dụ: Sinh viên đang thử nghiệm nhiều giải thuật; không phải bế tắc."
                    className="w-full p-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-sans"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {actionType === 'NOTE' ? 'Nội dung ghi chú chuyên môn' : 'Ghi chú thêm của giảng viên (Tùy chọn)'}:
                </label>
                <textarea
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder="Nhập ghi chú lưu hồ sơ kiểm toán..."
                  rows={2}
                  className="w-full p-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-sans"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => { setActionAlert(null); setActionType(null); }}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={handleExecuteAlertAction}
                disabled={actionSubmitting}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 shadow-xs"
              >
                {actionSubmitting ? 'Đang lưu...' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherOversightPanel;
