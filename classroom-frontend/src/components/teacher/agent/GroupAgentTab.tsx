import React, { useState, useEffect, useMemo } from 'react';
import api from '../../../services/api';
import {
  ShieldCheck,
  Save,
  RefreshCw,
  CheckCircle2,
  BookOpen,
  HelpCircle,
  Clock,
  Sliders,
  Eye,
  Check,
  X,
  Loader2,
  FileText,
  Lock,
  Database,
  Ban,
  Activity,
  Users,
  Zap,
  Compass,
  Code2,
  Search,
  ThumbsUp,
  ThumbsDown,
  Cpu,
  Layers,
  TrendingUp,
  KeyRound,
  Brain,
  Stethoscope,
  Calendar,
} from 'lucide-react';
import { DonutChart } from '../activity/charts/DonutChart';

interface GroupAgentTabProps {
  groupId: string;
  groupName?: string;
  groups?: any[];
  selectedGroupId?: string;
  onSelectGroup?: (groupId: string) => void;
  onRefreshGroups?: () => void;
  groupsLoading?: boolean;
}

interface PedagogicalConfigFlags {
  A1?: boolean;
  A2?: boolean;
  A3?: boolean;
  A4?: boolean;
  A5?: boolean;
  A6?: boolean;
  allowA6?: boolean;
  a1DetailLevel?: 'CONCISE' | 'DETAILED_LINE_HINT';
  a2TriggerTiming?: 'AFTER_FIRST_CODE' | 'IMMEDIATE';
  a3QuestionCount?: number;
  a4RiskThreshold?: number;
  a5MinConsecutiveFails?: number;
  a6MasteryThreshold?: number;
  fastSubmitAnomalySec?: number;
  blankCodePolicy?: 'SOCRATIC_STARTER_ONLY' | 'INCLUDE_BASIC_SYNTAX';
  memoryWindowScope?: 'ALL_GROUP_HISTORY' | 'RECENT_15_SUBMISSIONS';
  diffAnalysisMode?: 'CODE_AND_PACE' | 'CODE_ONLY';
  contextLockLevel?: 'STRICT_CURRENT_SKILL' | 'ALLOW_PREREQUISITE_LINK';
  exampleStyle?: 'ANNOTATED_SIMILAR_CODE' | 'CONCEPTUAL_WALKTHROUGH';
  rateLimitMode?: 'UNLIMITED' | 'LIMITED';
  maxRequestsPerMinute?: number;
  dailyQuotaPerStudent?: number;
}

const DEFAULT_PEDAGOGICAL_FLAGS: PedagogicalConfigFlags = {
  A1: false,
  A2: false,
  A3: false,
  A4: false,
  A5: false,
  A6: false,
  allowA6: true,
  a1DetailLevel: 'DETAILED_LINE_HINT',
  a2TriggerTiming: 'AFTER_FIRST_CODE',
  a3QuestionCount: 2,
  a4RiskThreshold: 50,
  a5MinConsecutiveFails: 3,
  a6MasteryThreshold: 45,
  fastSubmitAnomalySec: 15,
  blankCodePolicy: 'SOCRATIC_STARTER_ONLY',
  memoryWindowScope: 'ALL_GROUP_HISTORY',
  diffAnalysisMode: 'CODE_AND_PACE',
  contextLockLevel: 'STRICT_CURRENT_SKILL',
  exampleStyle: 'ANNOTATED_SIMILAR_CODE',
  rateLimitMode: 'UNLIMITED',
  maxRequestsPerMinute: 0,
  dailyQuotaPerStudent: 0,
};

const ACTION_PEDAGOGICAL_INFO: Record<
  string,
  { title: string; subtitle: string; badgeColor: string }
> = {
  A1: {
    title: 'Gợi ý định hướng vị trí lỗi',
    subtitle: 'Khoanh vùng dòng code nghi vấn và gợi ý hướng tự kiểm tra',
    badgeColor: 'bg-sky-100 text-sky-800 border-sky-300',
  },
  A2: {
    title: 'Lý thuyết cốt lõi & Giải phẫu cú pháp',
    subtitle: 'Tóm tắt khái niệm trọng tâm và quy tắc cú pháp chuẩn liên quan đến lỗi',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  A3: {
    title: 'Câu hỏi gợi mở Socratic (Tuần tự từng bước)',
    subtitle: 'Đặt câu hỏi dẫn dắt tư duy để học viên tự phát hiện nguyên nhân và giải thích',
    badgeColor: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  A4: {
    title: 'Quiz phản tư kiểm tra bản chất',
    subtitle: 'Câu hỏi trắc nghiệm ngắn kiểm chứng mức độ hiểu quy tắc và giảm rủi ro tái phạm',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
  },
  A5: {
    title: 'Ví dụ giải mẫu bài toán tương tự',
    subtitle: 'Minh họa từng bước qua một bài toán tương tự (không lộ code đáp án bài hiện tại)',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  },
  A6: {
    title: 'Thử thách tối ưu hóa & Mở rộng nâng cao',
    subtitle: 'Mở câu hỏi nâng cao về độ phức tạp thuật toán và biên dữ liệu lớn khi học viên đạt AC vững',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
  },
};

const formatPedagogicalToolName = (rawToolName: string): { label: string; category: string } => {
  switch (rawToolName) {
    case 'get_learner_living_memory':
    case 'get_skill_state':
    case 'get_past_interventions':
      return {
        label: 'Truy xuất Hồ sơ Năng lực & Bộ nhớ Dài hạn (Living Memory 3 Trụ cột)',
        category: 'Bộ nhớ Năng lực',
      };
    case 'get_problem_and_skill_context':
    case 'get_theory_reference':
      return {
        label: 'Đối chiếu Yêu cầu Đề bài, Ràng buộc & Chuẩn Kiến thức Kỹ năng',
        category: 'Ngữ cảnh Đề bài & Lý thuyết',
      };
    case 'inspect_code_diff_and_behavior':
    case 'get_attempt_history':
    case 'get_error_patterns':
      return {
        label: 'Phân tích Biến đổi Mã nguồn (Diff) & Nhịp độ Thời gian Làm bài',
        category: 'Hành vi & Mã nguồn',
      };
    case 'get_exercise_hints':
      return {
        label: 'Tra cứu Ngân hàng Gợi ý Sư phạm & Ví dụ Tương tự',
        category: 'Ngân hàng Hỗ trợ',
      };
    case 'submit_pedagogical_plan':
      return {
        label: 'Tổng hợp Chẩn đoán & Lập Ma trận Quyết định Sư phạm (A1–A6)',
        category: 'Chốt Kế hoạch',
      };
    default:
      return {
        label: 'Phân tích dữ liệu học tập chuyên sâu',
        category: 'Suy luận AI',
      };
  }
};

const cleanActionTitle = (actionId: string, rawTitle?: string): string => {
  const defaultTitle = ACTION_PEDAGOGICAL_INFO[actionId]?.title || actionId;
  const title = rawTitle || defaultTitle;
  return title
    .replace(/\s*\(Tuần tự.*?\)/gi, '')
    .replace(/\s*\(Tùy chọn.*?\)/gi, '')
    .replace(/\s*\(Mở rộng.*?\)/gi, '')
    .trim();
};

const formatDiagnosticText = (text: string) => {
  if (!text) return <span className="text-stone-400 italic">Không có ghi chú chi tiết.</span>;
  const clean = text.replace(/Guardrail/gi, 'Hệ thống');
  const parts = clean.split(/(\([A-Za-z0-9_.*,; \t-]+\)|`[^`]+`)/g);

  return (
    <div className="text-xs leading-relaxed text-stone-800 font-normal space-y-1">
      <p className="m-0">
        {parts.map((part, idx) => {
          if (!part) return null;
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={idx}
                className="px-1.5 py-0.5 mx-0.5 rounded bg-stone-100 border border-stone-200 text-stone-900 font-mono text-[11px] font-semibold"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          if (part.startsWith('(') && part.endsWith(')')) {
            const inner = part.slice(1, -1).trim();
            if (/^A[1-6]$/.test(inner)) {
              return (
                <span
                  key={idx}
                  className="inline-flex items-center px-1.5 py-0.2 mx-0.5 rounded-md bg-violet-100 text-violet-800 font-mono font-bold text-[10.5px]"
                >
                  {inner}
                </span>
              );
            }
            if (
              inner.includes('ERROR') ||
              inner.includes('import') ||
              inner.includes('void') ||
              inner.includes('int') ||
              inner.includes('Scanner') ||
              inner.includes('Java') ||
              inner.includes('C++')
            ) {
              return (
                <span
                  key={idx}
                  className="inline-block px-1.5 py-0.2 mx-0.5 rounded bg-stone-100 text-stone-800 font-mono text-[10.5px] border border-stone-200"
                >
                  {part}
                </span>
              );
            }
          }
          return <span key={idx}>{part}</span>;
        })}
      </p>
    </div>
  );
};

export const GroupAgentTab: React.FC<GroupAgentTabProps> = ({
  groupId,
  groups,
  selectedGroupId,
  onSelectGroup,
  onRefreshGroups,
  groupsLoading,
}) => {
  const [activeSubView, setActiveSubView] = useState<
    'policy' | 'queue' | 'audit' | 'stats'
  >('policy');

  const [topGroupSearch, setTopGroupSearch] = useState('');
  const [tokenTimeRange, setTokenTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('all');
  const [hoveredTokenIdx, setHoveredTokenIdx] = useState<number | null>(null);

  const [masteryTimeRange, setMasteryTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('all');
  const [hoveredMasteryIdx, setHoveredMasteryIdx] = useState<number | null>(null);

  const [policyLoading, setPolicyLoading] = useState(false);
  const [policySaving, setPolicySaving] = useState(false);
  const [policy, setPolicy] = useState({
    enabled: true,
    operatingMode: 'AUTO' as 'AUTO' | 'REQUIRE_APPROVAL' | 'PROPOSAL_ONLY',
    allowA1: true,
    allowA2: true,
    allowA3: true,
    allowA4: true,
    allowA5: true,
    allowA6: true,
    requireApproval: false,
    actionApprovalFlagsJson: JSON.stringify(DEFAULT_PEDAGOGICAL_FLAGS),
    maxActionsPerEvent: 2,
    revealSolution: false,
    strictAntiLeak: true,
    allowToolSkills: true,
    allowToolHistory: true,
    allowToolLessons: true,
    allowToolHints: true,
    maxToolTurns: 3,
    tone: 'ENCOURAGING',
    triggerOn: 'ALL_ATTEMPTS',
    cooldownSec: 30,
    teacherNote: '',
  });

  const [learnersMemory, setLearnersMemory] = useState<any[]>([]);
  const [learnersLoading, setLearnersLoading] = useState(false);

  const [stats, setStats] = useState<any>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [keyMatrixSearch, setKeyMatrixSearch] = useState('');
  const [keyMatrixFilter, setKeyMatrixFilter] = useState<'all' | 'ready' | 'cooldown'>('all');

  const filteredTopGroups = useMemo(() => {
    if (!groups) return [];
    if (!topGroupSearch.trim()) return groups;
    const q = topGroupSearch.toLowerCase().trim();
    return groups.filter(
      (g) => (g.name || '').toLowerCase().includes(q) || (g.code || '').toLowerCase().includes(q),
    );
  }, [groups, topGroupSearch]);

  const [decisions, setDecisions] = useState<any[]>([]);
  const [decisionsLoading, setDecisionsLoading] = useState(false);
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalDecisions, setTotalDecisions] = useState(0);

  const [auditSearch, setAuditSearch] = useState('');
  const [auditStudentFilter, setAuditStudentFilter] = useState('ALL');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [auditSourceFilter, setAuditSourceFilter] = useState<'ALL' | 'LLM' | 'FALLBACK'>('ALL');
  const [auditLevelFilter, setAuditLevelFilter] = useState('ALL');
  const [auditReviewFilter, setAuditReviewFilter] = useState<'ALL' | 'ACCURATE' | 'NEEDS_TUNING' | 'UNREVIEWED'>('ALL');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewSavingId, setReviewSavingId] = useState<string | null>(null);

  const [, setAlertMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const pedagogicalFlags: PedagogicalConfigFlags = useMemo(() => {
    try {
      const parsed = JSON.parse(policy.actionApprovalFlagsJson || '{}');
      return { ...DEFAULT_PEDAGOGICAL_FLAGS, ...parsed };
    } catch {
      return DEFAULT_PEDAGOGICAL_FLAGS;
    }
  }, [policy.actionApprovalFlagsJson]);

  const updatePedagogicalFlag = <K extends keyof PedagogicalConfigFlags>(
    key: K,
    value: PedagogicalConfigFlags[K],
  ) => {
    const nextFlags = {
      ...pedagogicalFlags,
      [key]: value,
    };
    setPolicy((prev) => ({
      ...prev,
      actionApprovalFlagsJson: JSON.stringify(nextFlags),
    }));
  };

  const fetchPolicy = async () => {
    try {
      setPolicyLoading(true);
      const res = await api.get(`/groups/${groupId}/agent/policy`);
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        let mergedFlags = DEFAULT_PEDAGOGICAL_FLAGS;
        if (d.actionApprovalFlagsJson) {
          try {
            mergedFlags = {
              ...DEFAULT_PEDAGOGICAL_FLAGS,
              ...JSON.parse(d.actionApprovalFlagsJson),
            };
          } catch (_) { }
        }
        setPolicy({
          enabled: d.enabled ?? true,
          operatingMode: d.operatingMode || (d.requireApproval ? 'REQUIRE_APPROVAL' : 'AUTO'),
          allowA1: d.allowA1 ?? true,
          allowA2: d.allowA2 ?? true,
          allowA3: d.allowA3 ?? true,
          allowA4: d.allowA4 ?? true,
          allowA5: d.allowA5 ?? true,
          allowA6: d.allowA6 ?? mergedFlags.allowA6 ?? true,
          requireApproval: d.requireApproval ?? false,
          actionApprovalFlagsJson: JSON.stringify(mergedFlags),
          maxActionsPerEvent: d.maxActionsPerEvent ?? 2,
          revealSolution: d.revealSolution ?? false,
          strictAntiLeak: d.strictAntiLeak ?? true,
          allowToolSkills: d.allowToolSkills ?? true,
          allowToolHistory: d.allowToolHistory ?? true,
          allowToolLessons: d.allowToolLessons ?? true,
          allowToolHints: d.allowToolHints ?? true,
          maxToolTurns: d.maxToolTurns ?? 3,
          tone: d.tone || 'ENCOURAGING',
          triggerOn: d.triggerOn || 'ALL_ATTEMPTS',
          cooldownSec: d.cooldownSec ?? 30,
          teacherNote: d.teacherNote || '',
        });
      }
    } catch (err: any) {
      console.error('Failed to load group agent policy', err);
    } finally {
      setPolicyLoading(false);
    }
  };

  const fetchLearnersMemory = async () => {
    try {
      setLearnersLoading(true);
      const res = await api.get(`/groups/${groupId}/agent/learners-memory`);
      if (res.data?.success && Array.isArray(res.data.data)) {
        setLearnersMemory(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load learners memory', err);
    } finally {
      setLearnersLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      setStatsLoading(true);
      const res = await api.get(`/groups/${groupId}/agent/stats`);
      if (res.data?.success && res.data.data) {
        setStats(res.data.data);
      }
    } catch (err: any) {
      console.error('Failed to load agent stats', err);
    } finally {
      setStatsLoading(false);
    }
  };

  const fetchDecisions = async (pageNum = 1) => {
    try {
      setDecisionsLoading(true);
      const res = await api.get(`/groups/${groupId}/agent/decisions?page=${pageNum}&limit=50`);
      if (res.data?.success && res.data.data) {
        setDecisions(res.data.data.items || []);
        setTotalDecisions(res.data.data.total || 0);
        setPage(pageNum);
      }
    } catch (err: any) {
      console.error('Failed to load agent decisions', err);
    } finally {
      setDecisionsLoading(false);
    }
  };

  const handleReviewDecision = async (
    decisionId: string,
    verdict: 'ACCURATE' | 'NEEDS_TUNING',
    customNote?: string,
  ) => {
    try {
      setReviewSavingId(decisionId);
      const note = customNote !== undefined ? customNote : reviewNotes[decisionId] || '';
      const res = await api.patch(`/groups/${groupId}/agent/decisions/${decisionId}/review`, {
        verdict,
        note,
      });
      if (res.data?.success) {
        const updatedReview = res.data.data?.teacherReview || {
          verdict,
          note,
          reviewedAt: new Date().toISOString(),
        };
        setDecisions((prev) =>
          prev.map((d) => (d.id === decisionId ? { ...d, teacherReview: updatedReview } : d)),
        );
        fetchStats();
        setAlertMsg({
          type: 'success',
          text:
            verdict === 'ACCURATE'
              ? 'Đã ghi nhận kiểm định Quản trị AI: Quyết định chuẩn xác!'
              : 'Đã ghi nhận kiểm định Quản trị AI: Cần tinh chỉnh chiến lược!',
        });
        setTimeout(() => setAlertMsg(null), 3000);
      }
    } catch (err: any) {
      setAlertMsg({
        type: 'error',
        text: err?.response?.data?.message || 'Không thể lưu đánh giá kiểm định quyết định.',
      });
    } finally {
      setReviewSavingId(null);
    }
  };

  useEffect(() => {
    if (groupId) {
      fetchPolicy();
      fetchLearnersMemory();
      fetchStats();
      fetchDecisions(1);
    }
  }, [groupId]);

  const handleSavePolicy = async () => {
    try {
      setPolicySaving(true);
      const flagsWithA6 = {
        ...pedagogicalFlags,
        allowA6: policy.allowA6,
      };
      const payload = {
        ...policy,
        actionApprovalFlagsJson: JSON.stringify(flagsWithA6),
      };
      const res = await api.put(`/groups/${groupId}/agent/policy`, payload);
      if (res.data?.success) {
        setAlertMsg({
          type: 'success',
          text: 'Đã lưu cấu hình chiến lược & chính sách điều phối AI Agent Sư phạm thành công!',
        });
        setTimeout(() => setAlertMsg(null), 4000);
      }
    } catch (err: any) {
      setAlertMsg({
        type: 'error',
        text: err?.response?.data?.message || 'Lỗi khi lưu cấu hình chính sách.',
      });
    } finally {
      setPolicySaving(false);
    }
  };

  const handleToggleAgentEnabled = async (nextEnabled: boolean) => {
    const updatedPolicy = { ...policy, enabled: nextEnabled };
    setPolicy(updatedPolicy);
    try {
      setPolicySaving(true);
      const flagsWithA6 = {
        ...pedagogicalFlags,
        allowA6: updatedPolicy.allowA6,
      };
      const payload = {
        ...updatedPolicy,
        actionApprovalFlagsJson: JSON.stringify(flagsWithA6),
      };
      const res = await api.put(`/groups/${groupId}/agent/policy`, payload);
      if (res.data?.success) {
        setAlertMsg({
          type: 'success',
          text: nextEnabled
            ? 'Đã KÍCH HOẠT mô hình AI Agent cho nhóm học tập.'
            : 'Đã TẮT mô hình AI Agent. Backend đã ngắt toàn bộ suy luận LLM khi học viên nộp bài.',
        });
        setTimeout(() => setAlertMsg(null), 4000);
      }
    } catch (err: any) {
      setAlertMsg({
        type: 'error',
        text: err?.response?.data?.message || 'Không thể cập nhật trạng thái AI Agent.',
      });
    } finally {
      setPolicySaving(false);
    }
  };

  const handleApproval = async (
    interventionId: string,
    action: 'APPROVE' | 'REJECT' | 'REVOKE',
    editedContent?: any,
  ) => {
    try {
      const res = await api.patch(
        `/groups/${groupId}/agent/interventions/${interventionId}/approval`,
        {
          action,
          editedContent,
        },
      );
      if (res.data?.success) {
        fetchDecisions(page);
        fetchStats();
      }
    } catch (err: any) {
      alert('Không thể cập nhật phê duyệt: ' + (err?.response?.data?.message || err.message));
    }
  };

  const pendingInterventions: any[] = [];
  decisions.forEach((dec) => {
    (dec.interventions || []).forEach((inv: any) => {
      if (inv.status === 'PENDING_APPROVAL' || inv.status === 'PROPOSED') {
        pendingInterventions.push({
          ...inv,
          studentName: dec.studentName,
          studentSbd: dec.studentSbd,
          skillTag: dec.skillTag,
          diagnosis: dec.diagnosis,
          decisionId: dec.id,
        });
      }
    });
  });

  const renderFormattedInterventionContent = (actionCode: string, content: any) => {
    if (!content || typeof content !== 'object') {
      return <span className="text-stone-500 italic">Không có nội dung chi tiết.</span>;
    }
    if (actionCode === 'A1') {
      return (
        <div className="space-y-1">
          <div className="font-bold text-sky-900">Gợi ý định hướng gửi tới học viên:</div>
          <p className="text-stone-800 m-0 leading-relaxed">
            {content.message || content.hint || content.feedback}
          </p>
        </div>
      );
    }
    if (actionCode === 'A2') {
      return (
        <div className="space-y-1.5">
          <div className="font-bold text-emerald-900">
            Chủ đề lý thuyết: {content.title || content.conceptTitle || 'Kiến thức cốt lõi'}
          </div>
          <p className="text-stone-800 m-0 leading-relaxed">
            {content.explanation || content.coreConcept}
          </p>
        </div>
      );
    }
    if (actionCode === 'A3') {
      const questions: string[] = Array.isArray(content.questions)
        ? content.questions
        : content.question
          ? [content.question]
          : [];
      return (
        <div className="space-y-1.5">
          <div className="font-bold text-amber-900">
            Chuỗi câu hỏi gợi mở Socratic ({questions.length} câu):
          </div>
          <ol className="list-decimal pl-5 m-0 space-y-1 text-stone-800">
            {questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ol>
        </div>
      );
    }
    if (actionCode === 'A4') {
      const items: any[] = Array.isArray(content.items) ? content.items : [];
      return (
        <div className="space-y-1.5">
          <div className="font-bold text-purple-900">
            Bộ câu hỏi trắc nghiệm phản tư ({items.length} câu):
          </div>
          <ul className="list-disc pl-5 m-0 space-y-1 text-stone-800">
            {items.map((it, i) => (
              <li key={i}>{it.question}</li>
            ))}
          </ul>
        </div>
      );
    }
    if (actionCode === 'A5') {
      return (
        <div className="space-y-1.5">
          <div className="font-bold text-indigo-900">
            Ví dụ bài tương tự: {content.similarProblemTitle || 'Bài tập tương tự'}
          </div>
          <p className="text-stone-800 m-0 leading-relaxed">{content.walkthroughExplanation}</p>
        </div>
      );
    }
    if (actionCode === 'A6') {
      return (
        <div className="space-y-1.5">
          <div className="font-bold text-rose-900">
            {content.challengeTitle || 'Thử thách tối ưu hóa & Mở rộng'}
          </div>
          <p className="text-stone-800 m-0 leading-relaxed">
            {content.scenarioDescription} — <strong>Câu hỏi:</strong> {content.complexityQuestion}
          </p>
        </div>
      );
    }
    return <p className="text-stone-700 m-0">{content.message || content.summary || 'Đã tạo nội dung hỗ trợ.'}</p>;
  };

  return (
    <div className="space-y-6 text-left font-sans animate-fadeIn">
      <div className="bg-white p-3.5 rounded-2xl border border-stone-200/90 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex items-center p-1 bg-stone-100/90 rounded-2xl border border-stone-200/60 gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveSubView('policy')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer border-none ${activeSubView === 'policy'
                ? 'bg-white text-violet-700 shadow-2xs font-black'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
                }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>1. Chiến lược & Điều phối</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubView('queue')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer border-none relative ${activeSubView === 'queue'
                ? 'bg-white text-violet-700 shadow-2xs font-black'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
                }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>2. Hàng đợi Phê duyệt</span>
              {pendingInterventions.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-400 text-amber-950">
                  {pendingInterventions.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSubView('audit')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer border-none ${activeSubView === 'audit'
                ? 'bg-white text-violet-700 shadow-2xs font-black'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
                }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>3. Nhật ký Suy luận ({totalDecisions})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubView('stats')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer border-none ${activeSubView === 'stats'
                ? 'bg-white text-violet-700 shadow-2xs font-black'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
                }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>4. Hiệu quả & Thống kê (A1–A6)</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onRefreshGroups) onRefreshGroups();
                fetchPolicy();
                fetchLearnersMemory();
                fetchStats();
                fetchDecisions(page);
              }}
              disabled={policyLoading || statsLoading || decisionsLoading || learnersLoading || groupsLoading}
              className="px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Làm mới dữ liệu"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${policyLoading || groupsLoading ? 'animate-spin text-indigo-600' : ''}`} />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={handleSavePolicy}
              disabled={policySaving}
              className="px-3.5 py-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-sm shadow-violet-500/20 cursor-pointer active:scale-95 disabled:opacity-50 border-none shrink-0"
            >
              {policySaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Lưu cấu hình</span>
            </button>
          </div>
        </div>

        {groups && groups.length > 0 && onSelectGroup && (
          <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-stone-500 flex items-center gap-1.5 shrink-0">
                <Users className="w-3.5 h-3.5 text-violet-600" />
                <span>Nhóm quản trị:</span>
              </span>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={topGroupSearch}
                  onChange={(e) => setTopGroupSearch(e.target.value)}
                  placeholder="Lọc nhóm..."
                  className="pl-7 pr-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs w-28 sm:w-36 focus:outline-none focus:bg-white focus:border-violet-400"
                />
              </div>

              <select
                value={selectedGroupId || groupId}
                onChange={(e) => onSelectGroup(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-violet-200 bg-violet-50/70 text-xs font-bold text-violet-950 focus:outline-none cursor-pointer max-w-[260px] truncate"
              >
                {filteredTopGroups.map((g: any) => (
                  <option key={g.id} value={g.id}>
                    {g.name} (Mã: {g.code}) {g._count?.members ? `· ${g._count.members} HV` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
              <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider shrink-0 mr-1">
                Chuyển nhanh:
              </span>
              {filteredTopGroups.map((g: any) => {
                const isSelected = (selectedGroupId || groupId) === g.id;
                const decCount = g._count?.decisions ?? 0;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGroup(g.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold transition shrink-0 cursor-pointer border ${isSelected
                      ? 'bg-violet-600 text-white border-violet-600 shadow-2xs'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                  >
                    <span>{g.name}</span>
                    <span
                      className={`px-1 py-0.2 rounded text-[10px] font-mono ${isSelected ? 'bg-violet-700 text-violet-100' : 'bg-stone-200 text-stone-600'
                        }`}
                    >
                      {g._count?.members ?? 0} HV
                    </span>
                    {decCount > 0 && (
                      <span
                        className={`px-1 py-0.2 rounded text-[10px] font-extrabold ${isSelected
                          ? 'bg-emerald-400/20 text-emerald-100'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                      >
                        {decCount} AI
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {activeSubView === 'policy' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3 flex-wrap gap-3">
              <div>
                <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                  <span className="w-6 h-6 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center text-xs font-black">
                    A
                  </span>
                  <span>Chế độ Vận hành & Định hướng Phong cách Sư phạm</span>
                </h3>
                <p className="text-xs text-stone-500 mt-0.5 m-0">
                  Thiết lập cơ chế phản hồi tự động, phong cách hướng dẫn và chỉ đạo chuyên môn riêng của Giảng viên cho nhóm.
                </p>
              </div>

              <label className="flex items-center gap-3 cursor-pointer select-none">
                <span className="text-xs font-extrabold text-stone-700">Kích hoạt AI Agent:</span>
                <input
                  type="checkbox"
                  checked={policy.enabled}
                  onChange={(e) => handleToggleAgentEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-violet-600 relative" />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  id: 'AUTO',
                  title: '1. Tự động đồng hành tức thì',
                  desc: 'Hệ thống tự động phân tích và mở Không gian Học tập cho học viên ngay sau mỗi lần nộp bài.',
                  icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
                },
                {
                  id: 'REQUIRE_APPROVAL',
                  title: '2. Giảng viên kiểm duyệt trước',
                  desc: 'Mọi kế hoạch hỗ trợ được đưa vào Hàng đợi Phê duyệt để Giảng viên xem xét trước khi gửi tới học viên.',
                  icon: <ShieldCheck className="w-4 h-4 text-amber-600" />,
                },
                {
                  id: 'PROPOSAL_ONLY',
                  title: '3. Chỉ phân tích & Báo cáo cho Giảng viên',
                  desc: 'Hệ thống vẫn cập nhật Living Memory và chẩn đoán cho Giảng viên theo dõi, nhưng không hiển thị gợi ý cho học viên.',
                  icon: <Eye className="w-4 h-4 text-blue-600" />,
                },
              ].map((mode) => {
                const isSelected = policy.operatingMode === mode.id;
                return (
                  <div
                    key={mode.id}
                    onClick={() =>
                      setPolicy({
                        ...policy,
                        operatingMode: mode.id as any,
                        requireApproval: mode.id === 'REQUIRE_APPROVAL',
                      })
                    }
                    className={`p-4 rounded-2xl border transition cursor-pointer space-y-1.5 ${isSelected
                      ? 'border-violet-600 bg-violet-50/50 ring-2 ring-violet-500/20'
                      : 'border-stone-200 hover:border-stone-300'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-xs font-black text-stone-900 flex items-center gap-1.5">
                        {mode.icon}
                        <span>{mode.title}</span>
                      </strong>
                      <input
                        type="radio"
                        name="operatingMode"
                        checked={isSelected}
                        onChange={() => { }}
                        className="cursor-pointer accent-violet-600"
                      />
                    </div>
                    <p className="text-[11px] text-stone-500 leading-relaxed m-0">{mode.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-stone-800 block">
                  Khi nào kích hoạt AI Agent:
                </label>
                <select
                  value={policy.triggerOn}
                  onChange={(e) => setPolicy({ ...policy, triggerOn: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-800 bg-stone-50 focus:bg-white"
                >
                  <option value="ALL_ATTEMPTS">
                    Mọi lần nộp bài (Kể cả AC để xác minh thực chất & mở thử thách A6)
                  </option>
                  <option value="FAILED_ONLY">
                    Chỉ khi bài nộp chưa đạt AC (Lỗi biên dịch / Sai test / Quá thời gian)
                  </option>
                  <option value="HIGH_RISK_ONLY">
                    Chỉ khi học viên có chỉ số Rủi ro kỹ năng cao (R ≥ ngưỡng quy định)
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-stone-800 block">
                  Phong cách hướng dẫn chủ đạo:
                </label>
                <select
                  value={policy.tone}
                  onChange={(e) => setPolicy({ ...policy, tone: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-800 bg-stone-50 focus:bg-white"
                >
                  <option value="ENCOURAGING">
                    Đồng hành từng bước — Khích lệ, giải thích tường minh (Khuyên dùng)
                  </option>
                  <option value="SOCRATIC_STRICT">
                    Gợi mở Socratic nghiêm ngặt — Ưu tiên đặt câu hỏi để học viên tự suy nghĩ
                  </option>
                  <option value="COMPETITIVE_COACH">
                    Huấn luyện viên Thuật toán — Nhấn mạnh tối ưu độ phức tạp & test biên
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-stone-800 block">
                  Thời gian nghỉ tối thiểu giữa 2 lần can thiệp:
                </label>
                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="range"
                    min="0"
                    max="180"
                    step="10"
                    value={policy.cooldownSec}
                    onChange={(e) =>
                      setPolicy({ ...policy, cooldownSec: parseInt(e.target.value, 10) })
                    }
                    className="flex-1 cursor-pointer accent-violet-600"
                  />
                  <span className="w-16 text-center px-2 py-1 bg-stone-100 rounded-lg text-xs font-mono font-bold text-stone-700">
                    {policy.cooldownSec} giây
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-extrabold text-stone-800 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-violet-600" />
                <span>Chỉ đạo chuyên môn riêng của Giảng viên cho nhóm học tập này (Tùy chọn):</span>
              </label>
              <textarea
                rows={2}
                value={policy.teacherNote}
                onChange={(e) => setPolicy({ ...policy, teacherNote: e.target.value })}
                placeholder="Ví dụ: Nhóm đang ôn tập C++ cơ bản, hãy nhắc học viên chú ý kiểu dữ liệu số thực double/float và không sử dụng các thư viện nâng cao..."
                className="w-full p-3 rounded-2xl border border-stone-200 text-xs text-stone-800 bg-stone-50/70 focus:bg-white focus:border-violet-400 outline-none resize-y"
              />
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-4">
            <div className="border-b border-stone-100 pb-3">
              <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-black">
                  B
                </span>
                <span>Điều phối 6 Hành động Sư phạm (A1–A6) & Điều kiện Mở khóa</span>
              </h3>
              <p className="text-xs text-stone-500 mt-0.5 m-0">
                Không chỉ cho phép Bật/Tắt, Giảng viên có thể tùy chỉnh <strong>ngưỡng kích hoạt và mức độ can thiệp</strong> cho từng phương pháp sư phạm.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div
                className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-3 ${policy.allowA1
                  ? 'bg-sky-50/40 border-sky-200'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center font-black text-xs shrink-0">
                        A1
                      </span>
                      <div>
                        <strong className="text-xs font-extrabold text-stone-900 block">
                          {ACTION_PEDAGOGICAL_INFO.A1.title}
                        </strong>
                        <span className="text-[11px] text-stone-500 leading-snug block">
                          {ACTION_PEDAGOGICAL_INFO.A1.subtitle}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={policy.allowA1}
                      onChange={(e) => setPolicy({ ...policy, allowA1: e.target.checked })}
                      className="w-4 h-4 accent-sky-600 cursor-pointer shrink-0 mt-1"
                    />
                  </div>

                  {policy.allowA1 && (
                    <div className="pt-2 border-t border-sky-200/60 space-y-1.5">
                      <label className="text-[11px] font-bold text-stone-700 block">
                        Mức độ chi tiết của gợi ý:
                      </label>
                      <select
                        value={pedagogicalFlags.a1DetailLevel}
                        onChange={(e) =>
                          updatePedagogicalFlag('a1DetailLevel', e.target.value as any)
                        }
                        className="w-full p-2 rounded-xl border border-sky-200 bg-white text-xs font-bold text-stone-800"
                      >
                        <option value="DETAILED_LINE_HINT">
                          Chỉ rõ vùng dòng code nghi vấn + Định hướng kiểm tra
                        </option>
                        <option value="CONCISE">
                          Gợi ý khái quát ý tưởng (Để học viên tự dò dòng lỗi)
                        </option>
                      </select>
                    </div>
                  )}
                </div>

                {policy.allowA1 && policy.operatingMode === 'AUTO' && (
                  <label className="flex items-center gap-2 pt-2 border-t border-sky-200/60 text-[11px] text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!pedagogicalFlags.A1}
                      onChange={(e) => updatePedagogicalFlag('A1', e.target.checked)}
                      className="accent-sky-600"
                    />
                    <span>Yêu cầu Giảng viên duyệt riêng trước khi gửi A1</span>
                  </label>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-3 ${policy.allowA2
                  ? 'bg-emerald-50/40 border-emerald-200'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-xs shrink-0">
                        A2
                      </span>
                      <div>
                        <strong className="text-xs font-extrabold text-stone-900 block">
                          {ACTION_PEDAGOGICAL_INFO.A2.title}
                        </strong>
                        <span className="text-[11px] text-stone-500 leading-snug block">
                          {ACTION_PEDAGOGICAL_INFO.A2.subtitle}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={policy.allowA2}
                      onChange={(e) => setPolicy({ ...policy, allowA2: e.target.checked })}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0 mt-1"
                    />
                  </div>

                  {policy.allowA2 && (
                    <div className="pt-2 border-t border-emerald-200/60 space-y-1.5">
                      <label className="text-[11px] font-bold text-stone-700 block">
                        Thời điểm mở thẻ Lý thuyết cốt lõi:
                      </label>
                      <select
                        value={pedagogicalFlags.a2TriggerTiming}
                        onChange={(e) =>
                          updatePedagogicalFlag('a2TriggerTiming', e.target.value as any)
                        }
                        className="w-full p-2 rounded-xl border border-emerald-200 bg-white text-xs font-bold text-stone-800"
                      >
                        <option value="AFTER_FIRST_CODE">
                          Chờ học viên viết bản code đầu tiên (Tạm hoãn nếu nộp trống)
                        </option>
                        <option value="IMMEDIATE">
                          Mở ngay từ lần gặp lỗi đầu tiên
                        </option>
                      </select>
                    </div>
                  )}
                </div>

                {policy.allowA2 && policy.operatingMode === 'AUTO' && (
                  <label className="flex items-center gap-2 pt-2 border-t border-emerald-200/60 text-[11px] text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!pedagogicalFlags.A2}
                      onChange={(e) => updatePedagogicalFlag('A2', e.target.checked)}
                      className="accent-emerald-600"
                    />
                    <span>Yêu cầu Giảng viên duyệt riêng trước khi gửi A2</span>
                  </label>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-3 ${policy.allowA3
                  ? 'bg-amber-50/40 border-amber-200'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center font-black text-xs shrink-0">
                        A3
                      </span>
                      <div>
                        <strong className="text-xs font-extrabold text-stone-900 block">
                          {ACTION_PEDAGOGICAL_INFO.A3.title}
                        </strong>
                        <span className="text-[11px] text-stone-500 leading-snug block">
                          {ACTION_PEDAGOGICAL_INFO.A3.subtitle}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={policy.allowA3}
                      onChange={(e) => setPolicy({ ...policy, allowA3: e.target.checked })}
                      className="w-4 h-4 accent-amber-600 cursor-pointer shrink-0 mt-1"
                    />
                  </div>

                  {policy.allowA3 && (
                    <div className="pt-2 border-t border-amber-200/60 space-y-1.5">
                      <label className="text-[11px] font-bold text-stone-700 block">
                        Số câu hỏi gợi mở tuần tự mỗi lượt:
                      </label>
                      <select
                        value={pedagogicalFlags.a3QuestionCount}
                        onChange={(e) =>
                          updatePedagogicalFlag('a3QuestionCount', parseInt(e.target.value, 10))
                        }
                        className="w-full p-2 rounded-xl border border-amber-200 bg-white text-xs font-bold text-stone-800"
                      >
                        <option value={1}>1 câu hỏi trọng tâm duy nhất</option>
                        <option value={2}>2 câu hỏi dẫn dắt tuần tự (Khuyên dùng)</option>
                        <option value={3}>3 câu hỏi phân tích sâu từng bước</option>
                      </select>
                    </div>
                  )}
                </div>

                {policy.allowA3 && policy.operatingMode === 'AUTO' && (
                  <label className="flex items-center gap-2 pt-2 border-t border-amber-200/60 text-[11px] text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!pedagogicalFlags.A3}
                      onChange={(e) => updatePedagogicalFlag('A3', e.target.checked)}
                      className="accent-amber-600"
                    />
                    <span>Yêu cầu Giảng viên duyệt riêng trước khi gửi A3</span>
                  </label>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-3 ${policy.allowA4
                  ? 'bg-purple-50/40 border-purple-200'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center font-black text-xs shrink-0">
                        A4
                      </span>
                      <div>
                        <strong className="text-xs font-extrabold text-stone-900 block">
                          {ACTION_PEDAGOGICAL_INFO.A4.title}
                        </strong>
                        <span className="text-[11px] text-stone-500 leading-snug block">
                          {ACTION_PEDAGOGICAL_INFO.A4.subtitle}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={policy.allowA4}
                      onChange={(e) => setPolicy({ ...policy, allowA4: e.target.checked })}
                      className="w-4 h-4 accent-purple-600 cursor-pointer shrink-0 mt-1"
                    />
                  </div>

                  {policy.allowA4 && (
                    <div className="pt-2 border-t border-purple-200/60 space-y-1.5">
                      <label className="text-[11px] font-bold text-stone-700 block">
                        Ngưỡng Rủi ro (R) kích hoạt Quiz củng cố:
                      </label>
                      <select
                        value={pedagogicalFlags.a4RiskThreshold}
                        onChange={(e) =>
                          updatePedagogicalFlag('a4RiskThreshold', parseInt(e.target.value, 10))
                        }
                        className="w-full p-2 rounded-xl border border-purple-200 bg-white text-xs font-bold text-stone-800"
                      >
                        <option value={40}>Khi Rủi ro tái phạm R ≥ 40% (Củng cố sớm)</option>
                        <option value={50}>Khi Rủi ro tái phạm R ≥ 50% (Tiêu chuẩn)</option>
                        <option value={65}>Chỉ khi Rủi ro cao R ≥ 65%</option>
                      </select>
                    </div>
                  )}
                </div>

                {policy.allowA4 && policy.operatingMode === 'AUTO' && (
                  <label className="flex items-center gap-2 pt-2 border-t border-purple-200/60 text-[11px] text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!pedagogicalFlags.A4}
                      onChange={(e) => updatePedagogicalFlag('A4', e.target.checked)}
                      className="accent-purple-600"
                    />
                    <span>Yêu cầu Giảng viên duyệt riêng trước khi gửi A4</span>
                  </label>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-3 ${policy.allowA5
                  ? 'bg-indigo-50/40 border-indigo-200'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs shrink-0">
                        A5
                      </span>
                      <div>
                        <strong className="text-xs font-extrabold text-stone-900 block">
                          {ACTION_PEDAGOGICAL_INFO.A5.title}
                        </strong>
                        <span className="text-[11px] text-stone-500 leading-snug block">
                          {ACTION_PEDAGOGICAL_INFO.A5.subtitle}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={policy.allowA5}
                      onChange={(e) => setPolicy({ ...policy, allowA5: e.target.checked })}
                      className="w-4 h-4 accent-indigo-600 cursor-pointer shrink-0 mt-1"
                    />
                  </div>

                  {policy.allowA5 && (
                    <div className="pt-2 border-t border-indigo-200/60 space-y-1.5">
                      <label className="text-[11px] font-bold text-stone-700 block">
                        Điều kiện mở Ví dụ giải mẫu tương tự:
                      </label>
                      <select
                        value={pedagogicalFlags.a5MinConsecutiveFails}
                        onChange={(e) =>
                          updatePedagogicalFlag(
                            'a5MinConsecutiveFails',
                            parseInt(e.target.value, 10),
                          )
                        }
                        className="w-full p-2 rounded-xl border border-indigo-200 bg-white text-xs font-bold text-stone-800"
                      >
                        <option value={2}>Sau ≥ 2 lần nộp lỗi liên tiếp (Hỗ trợ sớm)</option>
                        <option value={3}>
                          Sau ≥ 3 lần nộp lỗi liên tiếp và đã có mã nguồn (Chuẩn)
                        </option>
                        <option value={4}>Chỉ khi bế tắc sâu (≥ 4 lần lỗi liên tiếp)</option>
                      </select>
                    </div>
                  )}
                </div>

                {policy.allowA5 && policy.operatingMode === 'AUTO' && (
                  <label className="flex items-center gap-2 pt-2 border-t border-indigo-200/60 text-[11px] text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!pedagogicalFlags.A5}
                      onChange={(e) => updatePedagogicalFlag('A5', e.target.checked)}
                      className="accent-indigo-600"
                    />
                    <span>Yêu cầu Giảng viên duyệt riêng trước khi gửi A5</span>
                  </label>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border transition flex flex-col justify-between space-y-3 ${policy.allowA6
                  ? 'bg-rose-50/40 border-rose-200'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black text-xs shrink-0">
                        A6
                      </span>
                      <div>
                        <strong className="text-xs font-extrabold text-stone-900 block">
                          {ACTION_PEDAGOGICAL_INFO.A6.title}
                        </strong>
                        <span className="text-[11px] text-stone-500 leading-snug block">
                          {ACTION_PEDAGOGICAL_INFO.A6.subtitle}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={policy.allowA6}
                      onChange={(e) => setPolicy({ ...policy, allowA6: e.target.checked })}
                      className="w-4 h-4 accent-rose-600 cursor-pointer shrink-0 mt-1"
                    />
                  </div>

                  {policy.allowA6 && (
                    <div className="pt-2 border-t border-rose-200/60 space-y-1.5">
                      <label className="text-[11px] font-bold text-stone-700 block">
                        Ngưỡng Thành thạo (M) mở Thử thách khi đạt AC:
                      </label>
                      <select
                        value={pedagogicalFlags.a6MasteryThreshold}
                        onChange={(e) =>
                          updatePedagogicalFlag(
                            'a6MasteryThreshold',
                            parseInt(e.target.value, 10),
                          )
                        }
                        className="w-full p-2 rounded-xl border border-rose-200 bg-white text-xs font-bold text-stone-800"
                      >
                        <option value={45}>Khi đạt AC và Thành thạo M ≥ 45%, R &lt; 50% (Chuẩn)</option>
                        <option value={65}>Khi đạt AC vững với Thành thạo M ≥ 65%</option>
                        <option value={80}>Chỉ dành cho học viên xuất sắc (M ≥ 80%)</option>
                      </select>
                    </div>
                  )}
                </div>

                {policy.allowA6 && policy.operatingMode === 'AUTO' && (
                  <label className="flex items-center gap-2 pt-2 border-t border-rose-200/60 text-[11px] text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!pedagogicalFlags.A6}
                      onChange={(e) => updatePedagogicalFlag('A6', e.target.checked)}
                      className="accent-rose-600"
                    />
                    <span>Yêu cầu Giảng viên duyệt riêng trước khi gửi A6</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-5">
            <div className="border-b border-stone-100 pb-3">
              <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center text-xs font-black">
                  C
                </span>
                <span>Kiểm soát Xung đột Sư phạm & Xác minh Năng lực Thực chất</span>
              </h3>
              <p className="text-xs text-stone-500 mt-0.5 m-0">
                Cấu hình cách AI Agent xử lý các tình huống đặc biệt: nộp bài trống, làm đúng quá nhanh bất thường hoặc quá tải thông tin.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/90 space-y-2">
                <label className="text-xs font-extrabold text-stone-800 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  <span>Xác minh khi nộp đúng (AC) quá nhanh:</span>
                </label>
                <select
                  value={pedagogicalFlags.fastSubmitAnomalySec}
                  onChange={(e) =>
                    updatePedagogicalFlag('fastSubmitAnomalySec', parseInt(e.target.value, 10))
                  }
                  className="w-full p-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-800"
                >
                  <option value={15}>Dưới 15 giây → Mở câu hỏi A3 xác minh hiểu bài</option>
                  <option value={30}>Dưới 30 giây → Mở câu hỏi A3 xác minh hiểu bài</option>
                  <option value={0}>Không kiểm tra bất thường thời gian</option>
                </select>
                <span className="text-[10.5px] text-stone-500 block leading-snug">
                  Đảm bảo đạo đức sư phạm: Không kết luận gian lận, chỉ đặt câu hỏi kiểm chứng tư duy.
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/90 space-y-2">
                <label className="text-xs font-extrabold text-stone-800 flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Khi học viên nộp mã nguồn trống:</span>
                </label>
                <select
                  value={pedagogicalFlags.blankCodePolicy}
                  onChange={(e) =>
                    updatePedagogicalFlag('blankCodePolicy', e.target.value as any)
                  }
                  className="w-full p-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-800"
                >
                  <option value="SOCRATIC_STARTER_ONLY">
                    Chỉ gợi mở khung chương trình (A1 + A3), không tung bài mẫu
                  </option>
                  <option value="INCLUDE_BASIC_SYNTAX">
                    Cho phép kèm thêm thẻ cú pháp cơ bản (A1 + A2 + A3)
                  </option>
                </select>
                <span className="text-[10.5px] text-stone-500 block leading-snug">
                  Ngăn học viên bấm nộp bài trống liên tục để lấy lời giải mẫu A5.
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/90 space-y-2">
                <label className="text-xs font-extrabold text-stone-800 block">
                  Số hoạt động Active tối đa mỗi lượt:
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPolicy({ ...policy, maxActionsPerEvent: num })}
                      className={`flex-1 py-2 rounded-xl text-xs font-black transition cursor-pointer border ${policy.maxActionsPerEvent === num
                        ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                        : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-200'
                        }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
                <span className="text-[10.5px] text-stone-500 block leading-snug">
                  Các hành động còn lại sẽ được chuyển sang trạng thái <em>Chờ bước sau</em> để tránh quá tải.
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200 space-y-1.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-rose-900">
                    <Lock className="w-4 h-4 text-rose-600" />
                    <span>Chống lộ lời giải trực tiếp</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-200 text-rose-800">
                    LUÔN BẬT
                  </span>
                </div>
                <p className="text-[11px] text-rose-800 leading-relaxed font-medium m-0">
                  Hệ thống tự động kiểm duyệt và thu gọn mọi đoạn code hoàn chỉnh &gt; 5 dòng của bài toán hiện tại để bảo vệ tính tự học.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3 flex-wrap gap-3">
              <div>
                <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                  <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-black">
                    D
                  </span>
                  <span>Nguồn Tri thức & Mô-đun Phân tích Sư phạm của AI Agent</span>
                </h3>
                <p className="text-xs text-stone-500 mt-0.5 m-0">
                  Cấu hình các nguồn dữ liệu mà AI Agent được phép truy xuất trong quá trình suy luận đa lượt để cá nhân hóa hướng dẫn cho học viên.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-stone-600">Độ sâu suy luận tối đa:</span>
                {[1, 2, 3, 4].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPolicy({ ...policy, maxToolTurns: num })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer transition ${policy.maxToolTurns === num
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                  >
                    {num} bước
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                className={`p-4 rounded-2xl border transition space-y-3 ${policy.allowToolSkills
                  ? 'bg-stone-50/70 border-stone-200/90'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Database className="w-4 h-4" />
                    </div>
                    <div>
                      <strong className="text-xs font-extrabold text-stone-900 block">
                        1. Hồ sơ Năng lực Dài hạn 3 Trụ cột (Living Memory)
                      </strong>
                      <span className="text-[11px] text-stone-500 leading-snug block mt-0.5">
                        Cho phép AI Agent đọc điểm Thành thạo (M), Rủi ro tái phạm (R), kết quả các hoạt động trước đó và Phong cách học tập tích lũy của học viên.
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={policy.allowToolSkills}
                    onChange={(e) => setPolicy({ ...policy, allowToolSkills: e.target.checked })}
                    className="w-4 h-4 accent-violet-600 cursor-pointer shrink-0 mt-1"
                  />
                </div>

                {policy.allowToolSkills && (
                  <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-stone-600">Phạm vi tổng hợp bộ nhớ:</span>
                    <select
                      value={pedagogicalFlags.memoryWindowScope}
                      onChange={(e) =>
                        updatePedagogicalFlag('memoryWindowScope', e.target.value as any)
                      }
                      className="p-1.5 rounded-lg border border-stone-200 bg-white text-xs font-bold text-stone-800"
                    >
                      <option value="ALL_GROUP_HISTORY">
                        Toàn bộ lịch sử bài nộp trong nhóm
                      </option>
                      <option value="RECENT_15_SUBMISSIONS">
                        Tập trung 15 bài nộp gần nhất
                      </option>
                    </select>
                  </div>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border transition space-y-3 ${policy.allowToolHistory
                  ? 'bg-stone-50/70 border-stone-200/90'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <strong className="text-xs font-extrabold text-stone-900 block">
                        2. Phân tích Biến đổi Mã nguồn & Nhịp độ Làm bài
                      </strong>
                      <span className="text-[11px] text-stone-500 leading-snug block mt-0.5">
                        So sánh những dòng code vừa sửa so với lần nộp liền trước, thống kê lỗi lặp lại và đối chiếu thời gian làm bài với mức trung bình lịch sử.
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={policy.allowToolHistory}
                    onChange={(e) => setPolicy({ ...policy, allowToolHistory: e.target.checked })}
                    className="w-4 h-4 accent-violet-600 cursor-pointer shrink-0 mt-1"
                  />
                </div>

                {policy.allowToolHistory && (
                  <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-stone-600">Chế độ theo dõi hành vi:</span>
                    <select
                      value={pedagogicalFlags.diffAnalysisMode}
                      onChange={(e) =>
                        updatePedagogicalFlag('diffAnalysisMode', e.target.value as any)
                      }
                      className="p-1.5 rounded-lg border border-stone-200 bg-white text-xs font-bold text-stone-800"
                    >
                      <option value="CODE_AND_PACE">
                        Kết hợp thay đổi mã nguồn + Nhịp độ thời gian
                      </option>
                      <option value="CODE_ONLY">Chỉ phân tích sự thay đổi mã nguồn</option>
                    </select>
                  </div>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border transition space-y-3 ${policy.allowToolLessons
                  ? 'bg-stone-50/70 border-stone-200/90'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div>
                      <strong className="text-xs font-extrabold text-stone-900 block">
                        3. Ngữ cảnh Đề bài & Chuẩn Kiến thức Kỹ năng
                      </strong>
                      <span className="text-[11px] text-stone-500 leading-snug block mt-0.5">
                        Đọc chi tiết yêu cầu đề bài, giới hạn đầu vào/đầu ra và tài liệu lý thuyết chuẩn của kỹ năng để khóa chặt nội dung tư vấn vào bài tập hiện tại.
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={policy.allowToolLessons}
                    onChange={(e) => setPolicy({ ...policy, allowToolLessons: e.target.checked })}
                    className="w-4 h-4 accent-violet-600 cursor-pointer shrink-0 mt-1"
                  />
                </div>

                {policy.allowToolLessons && (
                  <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-stone-600">Phạm vi kiến thức liên kết:</span>
                    <select
                      value={pedagogicalFlags.contextLockLevel}
                      onChange={(e) =>
                        updatePedagogicalFlag('contextLockLevel', e.target.value as any)
                      }
                      className="p-1.5 rounded-lg border border-stone-200 bg-white text-xs font-bold text-stone-800"
                    >
                      <option value="STRICT_CURRENT_SKILL">
                        Khóa chặt 100% vào kỹ năng của bài tập hiện tại
                      </option>
                      <option value="ALLOW_PREREQUISITE_LINK">
                        Cho phép nhắc lại kiến thức tiên quyết liên quan
                      </option>
                    </select>
                  </div>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border transition space-y-3 ${policy.allowToolHints
                  ? 'bg-stone-50/70 border-stone-200/90'
                  : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                      <HelpCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <strong className="text-xs font-extrabold text-stone-900 block">
                        4. Ngân hàng Gợi ý Sư phạm & Mẫu Bài toán Tương tự
                      </strong>
                      <span className="text-[11px] text-stone-500 leading-snug block mt-0.5">
                        Truy xuất gợi ý từng bước của giảng viên và sinh bài toán tương tự có cấu trúc tương đương để minh họa mà không lộ đáp án.
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={policy.allowToolHints}
                    onChange={(e) => setPolicy({ ...policy, allowToolHints: e.target.checked })}
                    className="w-4 h-4 accent-violet-600 cursor-pointer shrink-0 mt-1"
                  />
                </div>

                {policy.allowToolHints && (
                  <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-stone-600">Hình thức minh họa bài tương tự:</span>
                    <select
                      value={pedagogicalFlags.exampleStyle}
                      onChange={(e) =>
                        updatePedagogicalFlag('exampleStyle', e.target.value as any)
                      }
                      className="p-1.5 rounded-lg border border-stone-200 bg-white text-xs font-bold text-stone-800"
                    >
                      <option value="ANNOTATED_SIMILAR_CODE">
                        Bài tương tự kèm giải thích từng dòng code
                      </option>
                      <option value="CONCEPTUAL_WALKTHROUGH">
                        Chỉ giải thích ý tưởng và mã giả (Pseudocode)
                      </option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3 flex-wrap gap-3">
              <div>
                <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                  <span className="w-6 h-6 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center text-xs font-black">
                    E
                  </span>
                  <span>Quản trị Lưu lượng & Định mức Truy cập LLM Agent (Rate Limit & Quota)</span>
                </h3>
                <p className="text-xs text-stone-500 mt-0.5 m-0">
                  Cho phép Quản trị viên chủ động chuyển đổi giữa chế độ <strong>Free / Không giới hạn</strong> (tối ưu trải nghiệm học tập) hoặc <strong>Kiểm soát số lượt Request / phút & Quota / ngày</strong> cho từng học viên.
                </p>
              </div>

              <span
                className={`px-3 py-1 rounded-full text-xs font-black flex items-center gap-1.5 ${
                  (pedagogicalFlags.rateLimitMode || 'UNLIMITED') === 'UNLIMITED'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-sky-100 text-sky-800 border border-sky-300'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {(pedagogicalFlags.rateLimitMode || 'UNLIMITED') === 'UNLIMITED'
                    ? 'Đang bật: FREE / KHÔNG GIỚI HẠN'
                    : 'Đang bật: KIỂM SOÁT ĐỊNH MỨC'}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                onClick={() => {
                  const nextFlags = {
                    ...pedagogicalFlags,
                    rateLimitMode: 'UNLIMITED' as const,
                  };
                  setPolicy((prev) => ({
                    ...prev,
                    actionApprovalFlagsJson: JSON.stringify(nextFlags),
                  }));
                }}
                className={`p-4 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                  (pedagogicalFlags.rateLimitMode || 'UNLIMITED') === 'UNLIMITED'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-xs font-black text-stone-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>1. Chế độ Free / Không giới hạn (Khuyên dùng cho trải nghiệm tối đa)</span>
                  </strong>
                  <input
                    type="radio"
                    name="rateLimitMode"
                    checked={(pedagogicalFlags.rateLimitMode || 'UNLIMITED') === 'UNLIMITED'}
                    onChange={() => {}}
                    className="cursor-pointer accent-emerald-600"
                  />
                </div>
                <p className="text-[11px] text-stone-600 leading-relaxed m-0">
                  Học viên được sử dụng AI Agent và tương tác với LLM tự do không giới hạn số lần gọi mỗi phút hay mỗi ngày. Hệ thống tự động xoay vòng dàn API Keys để đảm bảo tốc độ phản hồi tốt nhất.
                </p>
              </div>

              <div
                onClick={() => {
                  const nextFlags = {
                    ...pedagogicalFlags,
                    rateLimitMode: 'LIMITED' as const,
                    maxRequestsPerMinute:
                      pedagogicalFlags.maxRequestsPerMinute && pedagogicalFlags.maxRequestsPerMinute > 0
                        ? pedagogicalFlags.maxRequestsPerMinute
                        : 30,
                    dailyQuotaPerStudent:
                      pedagogicalFlags.dailyQuotaPerStudent && pedagogicalFlags.dailyQuotaPerStudent > 0
                        ? pedagogicalFlags.dailyQuotaPerStudent
                        : 200,
                  };
                  setPolicy((prev) => ({
                    ...prev,
                    actionApprovalFlagsJson: JSON.stringify(nextFlags),
                  }));
                }}
                className={`p-4 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                  pedagogicalFlags.rateLimitMode === 'LIMITED'
                    ? 'border-sky-600 bg-sky-50/50 ring-2 ring-sky-500/20'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-xs font-black text-stone-900 flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 text-sky-600" />
                    <span>2. Kiểm soát Tần suất (Request/phút) & Hạn mức (Quota/ngày)</span>
                  </strong>
                  <input
                    type="radio"
                    name="rateLimitMode"
                    checked={pedagogicalFlags.rateLimitMode === 'LIMITED'}
                    onChange={() => {}}
                    className="cursor-pointer accent-sky-600"
                  />
                </div>
                <p className="text-[11px] text-stone-600 leading-relaxed m-0">
                  Thiết lập ngưỡng số lần gọi tối đa mỗi phút và hạn mức tổng số lượt yêu cầu mỗi ngày trên từng tài khoản học viên để phân bổ tài nguyên đồng đều.
                </p>
              </div>
            </div>

            {pedagogicalFlags.rateLimitMode === 'LIMITED' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-stone-100">
                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/90 space-y-2">
                  <label className="text-xs font-extrabold text-stone-800 block">
                    Giới hạn tần suất (Số request / phút / học viên):
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={pedagogicalFlags.maxRequestsPerMinute ?? 30}
                      onChange={(e) =>
                        updatePedagogicalFlag(
                          'maxRequestsPerMinute',
                          Math.max(0, parseInt(e.target.value || '0', 10)),
                        )
                      }
                      className="w-28 p-2 rounded-xl border border-stone-200 bg-white text-xs font-black text-stone-900"
                    />
                    <span className="text-xs font-bold text-stone-600">yêu cầu / phút</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    {[
                      { label: 'Không giới hạn (0)', val: 0 },
                      { label: '15 / phút', val: 15 },
                      { label: '30 / phút', val: 30 },
                      { label: '60 / phút', val: 60 },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => updatePedagogicalFlag('maxRequestsPerMinute', preset.val)}
                        className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer transition ${
                          (pedagogicalFlags.maxRequestsPerMinute ?? 0) === preset.val
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/90 space-y-2">
                  <label className="text-xs font-extrabold text-stone-800 block">
                    Hạn mức Quota trong ngày (Số lượt / ngày / học viên):
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={pedagogicalFlags.dailyQuotaPerStudent ?? 200}
                      onChange={(e) =>
                        updatePedagogicalFlag(
                          'dailyQuotaPerStudent',
                          Math.max(0, parseInt(e.target.value || '0', 10)),
                        )
                      }
                      className="w-28 p-2 rounded-xl border border-stone-200 bg-white text-xs font-black text-stone-900"
                    />
                    <span className="text-xs font-bold text-stone-600">lượt / ngày</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    {[
                      { label: 'Không giới hạn (0)', val: 0 },
                      { label: '50 / ngày', val: 50 },
                      { label: '200 / ngày', val: 200 },
                      { label: '500 / ngày', val: 500 },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => updatePedagogicalFlag('dailyQuotaPerStudent', preset.val)}
                        className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer transition ${
                          (pedagogicalFlags.dailyQuotaPerStudent ?? 0) === preset.val
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-1.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900">
                      <Cpu className="w-4 h-4 text-emerald-600" />
                      <span>Độ dài Prompt & Ngữ cảnh LLM</span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-200 text-emerald-900">
                      KHÔNG GIỚI HẠN
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-900 leading-relaxed font-medium m-0">
                    Hệ thống chỉ kiểm soát số lượt gọi (request) nếu Quản trị viên bật giới hạn, tuyệt đối <strong>không cắt bớt hay giới hạn độ dài Prompt</strong> để bảo toàn 100% chất lượng suy luận của AI Agent.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeSubView === 'queue' && (
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide m-0">
                Hàng đợi Phê duyệt Can thiệp Sư phạm ({pendingInterventions.length})
              </h3>
              <p className="text-xs text-stone-500 mt-0.5 m-0">
                Các hoạt động hỗ trợ đang chờ Giảng viên xem xét và phê duyệt trước khi hiển thị trong Không gian Học tập của học viên.
              </p>
            </div>
            <button
              onClick={() => fetchDecisions(page)}
              className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 rounded-xl text-xs font-bold text-stone-700 transition flex items-center gap-1.5 cursor-pointer border-none"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cập nhật hàng đợi</span>
            </button>
          </div>

          {pendingInterventions.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <h4 className="text-xs font-black text-stone-800 m-0">
                Không có can thiệp nào đang chờ duyệt
              </h4>
              <p className="text-[11px] text-stone-400 m-0">
                Tất cả các can thiệp đã được xử lý hoặc hệ thống đang vận hành ở chế độ Tự động đồng hành.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingInterventions.map((item) => {
                const info = ACTION_PEDAGOGICAL_INFO[item.actionCode] || {
                  title: `Hành động ${item.actionCode}`,
                  badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
                };
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl border border-amber-200 bg-amber-50/30 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-xs font-black border ${info.badgeColor}`}
                        >
                          {item.actionCode} · {info.title}
                        </span>
                        <strong className="text-xs font-extrabold text-stone-900">
                          Học viên: {item.studentName || item.studentSbd || 'Học viên'}
                        </strong>
                        <span className="text-[11px] text-stone-500">
                          · Kỹ năng: <strong>{item.skillTag}</strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleApproval(item.id, 'APPROVE')}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition flex items-center gap-1 cursor-pointer border-none shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Duyệt & Gửi cho học viên</span>
                        </button>

                        <button
                          onClick={() => handleApproval(item.id, 'REJECT')}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black transition flex items-center gap-1 cursor-pointer border-none shadow-xs"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 bg-white rounded-xl border border-stone-200 text-xs">
                      {renderFormattedInterventionContent(item.actionCode, item.content)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSubView === 'audit' && (
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3 flex-wrap gap-3">
            <div>
              <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide m-0">
                Trình Truy vết Hộp trắng & Kiểm định Quyết định AI Agent ({totalDecisions})
              </h3>
              <p className="text-xs text-stone-500 mt-0.5 m-0">
                Truy vết toàn bộ chu trình 5 bước của AI Agent (Tín hiệu → Tra cứu Tool → Ma trận A1–A6 → Phản hồi học viên → Hậu kiểm & Kiểm định của Admin).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(auditSearch ||
                auditStudentFilter !== 'ALL' ||
                auditActionFilter !== 'ALL' ||
                auditSourceFilter !== 'ALL' ||
                auditLevelFilter !== 'ALL' ||
                auditReviewFilter !== 'ALL') && (
                  <button
                    onClick={() => {
                      setAuditSearch('');
                      setAuditStudentFilter('ALL');
                      setAuditActionFilter('ALL');
                      setAuditSourceFilter('ALL');
                      setAuditLevelFilter('ALL');
                      setAuditReviewFilter('ALL');
                    }}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 rounded-xl text-xs font-bold text-rose-700 transition cursor-pointer border border-rose-200"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              <button
                onClick={() => fetchDecisions(page)}
                className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 rounded-xl text-xs font-bold text-stone-700 transition flex items-center gap-1.5 cursor-pointer border-none"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tải lại nhật ký</span>
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Tìm tên, kỹ năng, chẩn đoán..."
                className="w-full pl-8 pr-2.5 py-2 rounded-xl border border-stone-200 bg-white text-xs text-stone-800 outline-none focus:border-violet-500"
              />
            </div>

            <select
              value={auditStudentFilter}
              onChange={(e) => setAuditStudentFilter(e.target.value)}
              className="p-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700"
            >
              <option value="ALL">👤 Tất cả học viên</option>
              {learnersMemory.map((lr) => (
                <option key={lr.studentId} value={lr.studentId}>
                  {lr.studentName} {lr.studentSbd ? `(${lr.studentSbd})` : ''}
                </option>
              ))}
            </select>

            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="p-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700"
            >
              <option value="ALL">⚡ Tất cả hành động (A1–A6)</option>
              <option value="A1">A1 · Gợi ý vị trí lỗi</option>
              <option value="A2">A2 · Lý thuyết cốt lõi</option>
              <option value="A3">A3 · Câu hỏi Socratic</option>
              <option value="A4">A4 · Quiz phản tư</option>
              <option value="A5">A5 · Ví dụ bài tương tự</option>
              <option value="A6">A6 · Thử thách nâng cao</option>
            </select>

            <select
              value={auditSourceFilter}
              onChange={(e) => setAuditSourceFilter(e.target.value as any)}
              className="p-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700"
            >
              <option value="ALL">🧠 Mọi nguồn suy luận</option>
              <option value="LLM">LLM Suy luận thực tế (Gemini)</option>
              <option value="FALLBACK">Luật dự phòng (Fallback Rule)</option>
            </select>

            <select
              value={auditLevelFilter}
              onChange={(e) => setAuditLevelFilter(e.target.value)}
              className="p-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700"
            >
              <option value="ALL">📊 Mọi cấp chiến lược (L0–L4)</option>
              <option value="0">L0 · Quan sát & Mở rộng</option>
              <option value="1">L1 · Gợi ý nhẹ</option>
              <option value="2">L2 · Socratic & Lý thuyết</option>
              <option value="3">L3 · Hỗ trợ sâu & Bài mẫu</option>
              <option value="4">L4 · Can thiệp khẩn cấp</option>
            </select>

            <select
              value={auditReviewFilter}
              onChange={(e) => setAuditReviewFilter(e.target.value as any)}
              className="p-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-stone-700"
            >
              <option value="ALL">🛡️ Mọi trạng thái kiểm định</option>
              <option value="ACCURATE">👍 Đã kiểm định: Chuẩn xác</option>
              <option value="NEEDS_TUNING">👎 Cần tinh chỉnh chiến lược</option>
              <option value="UNREVIEWED">⏳ Chưa kiểm định</option>
            </select>
          </div>

          {decisionsLoading ? (
            <div className="p-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-violet-600 mx-auto" />
            </div>
          ) : decisions.length === 0 ? (
            <div className="p-12 text-center text-xs text-stone-400">
              Chưa có quyết định sư phạm nào được ghi nhận trong nhóm.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {decisions
                  .filter((dec) => {
                    if (auditStudentFilter !== 'ALL' && dec.studentId !== auditStudentFilter) {
                      return false;
                    }
                    if (auditActionFilter !== 'ALL') {
                      const hasAct = (dec.interventions || []).some(
                        (i: any) => i.actionCode === auditActionFilter,
                      );
                      if (!hasAct) return false;
                    }
                    if (auditSourceFilter === 'LLM' && dec.decidedBy !== 'GROUP_AGENT_LLM') {
                      return false;
                    }
                    if (auditSourceFilter === 'FALLBACK' && dec.decidedBy === 'GROUP_AGENT_LLM') {
                      return false;
                    }
                    const sLv = String(dec.strategyLevel ?? dec.level ?? 1);
                    if (auditLevelFilter !== 'ALL' && sLv !== auditLevelFilter) {
                      return false;
                    }
                    const revVerdict = dec.teacherReview?.verdict;
                    if (auditReviewFilter === 'ACCURATE' && revVerdict !== 'ACCURATE') return false;
                    if (auditReviewFilter === 'NEEDS_TUNING' && revVerdict !== 'NEEDS_TUNING')
                      return false;
                    if (auditReviewFilter === 'UNREVIEWED' && revVerdict) return false;

                    if (auditSearch.trim()) {
                      const q = auditSearch.toLowerCase().trim();
                      const hay = `${dec.studentName || ''} ${dec.studentSbd || ''} ${dec.skillTag || ''} ${dec.diagnosis || ''}`.toLowerCase();
                      if (!hay.includes(q)) return false;
                    }
                    return true;
                  })
                  .map((dec) => {
                    const isSelected = expandedTraceId === dec.id;
                    const ev = dec.evidence || {};
                    const verdict = ev.verdict || 'SUBMISSION';
                    const isLlm = dec.decidedBy === 'GROUP_AGENT_LLM';
                    const stratLv = dec.strategyLevel ?? dec.level ?? 1;
                    const outcome = dec.outcome;
                    const review = dec.teacherReview;
                    const tok = dec.tokenUsage || {
                      inputTokens: 0,
                      outputTokens: 0,
                      totalTokens: 0,
                    };

                    return (
                      <div
                        key={dec.id}
                        onClick={() => setExpandedTraceId(dec.id)}
                        className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between gap-3 h-full select-none ${isSelected
                          ? 'bg-violet-50/40 border-violet-400 ring-2 ring-violet-500/15 shadow-xs'
                          : 'bg-stone-50/50 border-stone-200 hover:bg-white hover:border-violet-300 hover:shadow-xs'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span
                              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-black border shrink-0 ${verdict === 'AC' || verdict === 'ACCEPTED'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-rose-100 text-rose-800 border-rose-300'
                                }`}
                            >
                              {verdict}{' '}
                              {ev.passedCases !== undefined
                                ? `(${ev.passedCases}/${ev.totalCases})`
                                : ''}
                            </span>

                            <span className="px-2 py-0.5 rounded-lg bg-stone-200/80 text-stone-800 font-mono text-[10.5px] font-black shrink-0">
                              L{stratLv}
                            </span>

                            <div className="flex items-center gap-1">
                              {(dec.interventions || []).map((inv: any) => (
                                <span
                                  key={inv.id}
                                  className="px-2 py-0.5 rounded-lg bg-violet-100 text-violet-800 font-mono text-[10.5px] font-black"
                                >
                                  {inv.actionCode}
                                </span>
                              ))}
                            </div>
                          </div>

                          <span className="text-[11px] font-mono text-stone-400 shrink-0">
                            {new Date(dec.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 truncate">
                            <strong className="text-xs sm:text-sm font-black text-stone-900">
                              {dec.studentName || dec.studentSbd || 'Học viên'}
                            </strong>
                            <span className="text-xs text-stone-500 ml-2">
                              · Kỹ năng: <strong className="text-stone-700">{dec.skillTag}</strong>
                            </span>
                          </div>
                          {tok.totalTokens > 0 && (
                            <span
                              className="px-2 py-0.5 rounded-md bg-stone-100 border border-stone-200 text-[10px] font-mono font-bold text-stone-600 shrink-0"
                              title={`Input: ${tok.inputTokens} tokens + Output: ${tok.outputTokens} tokens`}
                            >
                              {tok.totalTokens.toLocaleString()} tok
                            </span>
                          )}
                        </div>

                        <div className="px-3 py-2 rounded-xl bg-white border border-stone-200/80 text-xs text-stone-600 truncate">
                          <span className="text-stone-400 font-semibold mr-1">Chẩn đoán:</span>
                          <span className="text-stone-800 font-medium">
                            {dec.diagnosis || dec.planSummary || 'Đã phân tích trạng thái bài nộp.'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/60">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-black border shrink-0 ${isLlm
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                            >
                              {isLlm
                                ? `🧠 ${dec.llmModel || 'gemini-3-flash'}`
                                : `⚡ Luật dự phòng`}
                            </span>

                            {outcome && (
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black border shrink-0 ${outcome.status === 'IMPROVED'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : outcome.status === 'REGRESSED'
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : 'bg-stone-100 text-stone-600 border-stone-200'
                                  }`}
                              >
                                {outcome.status === 'IMPROVED'
                                  ? `📈 ΔM ${outcome.masteryDelta >= 0 ? '+' : ''}${outcome.masteryDelta}%`
                                  : outcome.status === 'REGRESSED'
                                    ? `📉 ΔR +${outcome.riskDelta}%`
                                    : '⏳ Theo dõi'}
                              </span>
                            )}

                            {review && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${review.verdict === 'ACCURATE'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-amber-500 text-white border-amber-500'
                                  }`}
                              >
                                {review.verdict === 'ACCURATE' ? '✓ Chuẩn xác' : '⚠ Tinh chỉnh'}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedTraceId(dec.id);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-black transition cursor-pointer border-none flex items-center gap-1 shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Mở Form Chi tiết</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {(() => {
                const dec = decisions.find((d) => d.id === expandedTraceId);
                if (!dec) return null;
                const ev = dec.evidence || {};
                const verdict = ev.verdict || 'SUBMISSION';
                const decisionsMatrix: any[] = Array.isArray(ev.decisionsMatrix)
                  ? ev.decisionsMatrix
                  : [];
                const isLlm = dec.decidedBy === 'GROUP_AGENT_LLM';
                const stratLv = dec.strategyLevel ?? dec.level ?? 1;
                const outcome = dec.outcome;
                const review = dec.teacherReview;
                const tok = dec.tokenUsage || {
                  inputTokens: 0,
                  outputTokens: 0,
                  totalTokens: 0,
                };

                return (
                  <div
                    onClick={() => setExpandedTraceId(null)}
                    className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="bg-white rounded-3xl border border-stone-200 shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
                    >
                      <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-950 text-white flex items-center justify-between gap-4 shrink-0">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-black border ${verdict === 'AC' || verdict === 'ACCEPTED'
                                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                                : 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                                }`}
                            >
                              {verdict}{' '}
                              {ev.passedCases !== undefined
                                ? `(${ev.passedCases}/${ev.totalCases})`
                                : ''}
                            </span>
                            <h3 className="text-base font-black m-0 text-white">
                              Hồ sơ Quyết định AI Agent · Học viên:{' '}
                              {dec.studentName || dec.studentSbd || 'Học viên'}
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-lg bg-white/15 text-indigo-100 font-mono text-xs font-bold shrink-0">
                              Chiến lược L{stratLv}
                            </span>
                          </div>
                          <div className="text-xs text-indigo-200 flex items-center gap-3 flex-wrap">
                            <span>
                              Kỹ năng: <strong>{dec.skillTag}</strong>
                            </span>
                            <span>·</span>
                            <span>
                              Thời gian:{' '}
                              <strong>{new Date(dec.createdAt).toLocaleString('vi-VN')}</strong>
                            </span>
                            <span>·</span>
                            <span>
                              Token tiêu thụ:{' '}
                              <strong className="font-mono text-emerald-300">
                                Tổng {tok.totalTokens.toLocaleString()} = Input{' '}
                                {tok.inputTokens.toLocaleString()} + Output{' '}
                                {tok.outputTokens.toLocaleString()}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpandedTraceId(null)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer border border-white/15 shrink-0"
                          title="Đóng Form Quyết định"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
                        <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200/90 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                          <div className="p-3 rounded-xl bg-white border border-stone-200/80 flex flex-col justify-between gap-1 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black text-stone-400 uppercase tracking-wider">
                                Bước 1 · Tín hiệu
                              </span>
                              <span className="w-4 h-4 rounded-full bg-stone-100 text-stone-600 text-[10px] font-mono font-bold flex items-center justify-center">
                                1
                              </span>
                            </div>
                            <div>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-black inline-block ${verdict === 'AC' || verdict === 'ACCEPTED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                                  }`}
                              >
                                {verdict}
                              </span>
                            </div>
                            <span className="text-[10.5px] text-stone-500 font-medium">
                              M={outcome?.masteryAfter ?? ev.masteryPercent ?? 50}% · R={outcome?.riskAfter ?? ev.riskScore ?? 45}%
                            </span>
                          </div>

                          <div className="p-3 rounded-xl bg-white border border-stone-200/80 flex flex-col justify-between gap-1 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black text-stone-400 uppercase tracking-wider">
                                Bước 2 · Truy xuất
                              </span>
                              <span className="w-4 h-4 rounded-full bg-violet-100 text-violet-700 text-[10px] font-mono font-bold flex items-center justify-center">
                                2
                              </span>
                            </div>
                            <strong className="text-xs font-black text-violet-900 block truncate">
                              {Array.isArray(dec.toolTrace) ? dec.toolTrace.length : 0} công cụ đã gọi
                            </strong>
                            <span className="text-[10.5px] text-stone-500 font-mono truncate" title={isLlm ? dec.llmModel : 'Luật Sư phạm'}>
                              {isLlm ? (dec.llmModel || 'Gemini 3') : 'Luật Hệ thống'}
                            </span>
                          </div>

                          <div className="p-3 rounded-xl bg-white border border-stone-200/80 flex flex-col justify-between gap-1 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black text-stone-400 uppercase tracking-wider">
                                Bước 3 · Ma trận
                              </span>
                              <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-mono font-bold flex items-center justify-center">
                                3
                              </span>
                            </div>
                            <strong className="text-xs font-black text-indigo-900 block">
                              Chiến lược L{stratLv}
                            </strong>
                            <div className="flex items-center gap-1 flex-wrap">
                              {(dec.interventions || []).length > 0 ? (
                                (dec.interventions || []).map((i: any) => (
                                  <span
                                    key={i.id || i.actionCode}
                                    className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 font-mono font-bold text-[10px]"
                                  >
                                    {i.actionCode}
                                  </span>
                                ))
                              ) : (
                                <span className="text-[10.5px] text-stone-400 italic">Quan sát</span>
                              )}
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-white border border-stone-200/80 flex flex-col justify-between gap-1 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black text-stone-400 uppercase tracking-wider">
                                Bước 4 · Tương tác
                              </span>
                              <span className="w-4 h-4 rounded-full bg-sky-100 text-sky-700 text-[10px] font-mono font-bold flex items-center justify-center">
                                4
                              </span>
                            </div>
                            <strong className="text-xs font-black text-sky-900 block">
                              {(dec.interventions || []).filter(
                                (i: any) =>
                                  i.status === 'VIEWED' ||
                                  i.status === 'ANSWERED' ||
                                  i.status === 'EFFECTIVE' ||
                                  i.viewedAt,
                              ).length}
                              /{(dec.interventions || []).length} tương tác
                            </strong>
                            <span className="text-[10.5px] text-stone-500">
                              Đã phản hồi:{' '}
                              <strong className="text-stone-700">
                                {(dec.interventions || []).filter(
                                  (i: any) =>
                                    i.status === 'ANSWERED' ||
                                    i.status === 'EFFECTIVE' ||
                                    i.response,
                                ).length}
                              </strong>
                            </span>
                          </div>

                          <div className="p-3 rounded-xl bg-white border border-stone-200/80 flex flex-col justify-between gap-1 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black text-stone-400 uppercase tracking-wider">
                                Bước 5 · Hậu kiểm
                              </span>
                              <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-mono font-bold flex items-center justify-center">
                                5
                              </span>
                            </div>
                            <strong className="text-xs font-black text-emerald-900 block truncate">
                              {outcome?.status === 'IMPROVED'
                                ? 'Đã cải thiện năng lực'
                                : 'Đang theo dõi bài kế'}
                            </strong>
                            <span className="text-[10.5px] text-stone-500 truncate">
                              {review
                                ? review.verdict === 'ACCURATE'
                                  ? 'Admin: Chuẩn xác'
                                  : 'Admin: Cần tinh chỉnh'
                                : 'Chưa có đánh giá'}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          <div className="p-4 bg-sky-50/70 rounded-2xl border border-sky-200 space-y-2 flex flex-col justify-between shadow-2xs">
                            <div className="flex items-center justify-between gap-2 border-b border-sky-200/70 pb-2">
                              <div className="flex items-center gap-1.5 text-sky-950 font-black uppercase text-[11px] tracking-wide">
                                <Stethoscope className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                                <span>Chẩn đoán bài nộp của Hệ thống:</span>
                              </div>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-300 shrink-0 whitespace-nowrap">
                                Phân tích lỗi
                              </span>
                            </div>
                            <div className="p-3 rounded-xl bg-white border border-sky-100">
                              {formatDiagnosticText(dec.diagnosis || 'Không có ghi chú chẩn đoán.')}
                            </div>
                          </div>

                          <div className="p-4 bg-violet-50/70 rounded-2xl border border-violet-200 space-y-2 flex flex-col justify-between shadow-2xs">
                            <div className="flex items-center justify-between gap-2 border-b border-violet-200/70 pb-2">
                              <div className="flex items-center gap-1.5 text-violet-950 font-black uppercase text-[11px] tracking-wide">
                                <Brain className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                                <span>Căn cứ lựa chọn lộ trình sư phạm:</span>
                              </div>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800 border border-violet-300 shrink-0 whitespace-nowrap">
                                Chiến lược L{stratLv}
                              </span>
                            </div>
                            <div className="p-3 rounded-xl bg-white border border-violet-100">
                              {formatDiagnosticText(dec.rationale || 'Không có ghi chú căn cứ.')}
                            </div>
                          </div>
                        </div>

                        {decisionsMatrix.length > 0 && (
                          <div className="space-y-2.5">
                            <strong className="text-xs font-black text-stone-800 uppercase tracking-wide block">
                              Ma trận Quyết định 6 Hành động Sư phạm (A1–A6) tại sự kiện này:
                            </strong>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              {decisionsMatrix.map((dm: any) => {
                                const st =
                                  dm.status === 'active'
                                    ? {
                                      label: 'Đang áp dụng',
                                      cls: 'bg-emerald-50/80 border-emerald-300 text-emerald-950 shadow-2xs',
                                      badge: 'bg-emerald-600 text-white',
                                    }
                                    : dm.status === 'deferred'
                                      ? {
                                        label: 'Chờ bước sau',
                                        cls: 'bg-amber-50/70 border-amber-300 text-amber-950 shadow-2xs',
                                        badge: 'bg-amber-200 text-amber-950',
                                      }
                                      : {
                                        label: 'Không chọn',
                                        cls: 'bg-stone-50/70 border-stone-200 text-stone-600',
                                        badge: 'bg-stone-200 text-stone-700',
                                      };
                                return (
                                  <div
                                    key={dm.actionId}
                                    className={`p-3.5 rounded-2xl border space-y-2 flex flex-col justify-between ${st.cls}`}
                                  >
                                    <div className="flex items-center justify-between gap-2 border-b pb-1.5 border-stone-200/60">
                                      <span className="font-extrabold text-xs text-stone-900 truncate">
                                        {dm.actionId} · {cleanActionTitle(dm.actionId, dm.title)}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 whitespace-nowrap ${st.badge}`}
                                      >
                                        {st.label}
                                      </span>
                                    </div>
                                    <p className="text-[11px] m-0 leading-relaxed text-stone-700 pt-0.5">
                                      {dm.reason}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="space-y-2">
                          <strong className="text-xs font-black text-stone-800 uppercase tracking-wide flex items-center gap-1.5">
                            <Compass className="w-3.5 h-3.5 text-violet-600" />
                            <span>Các bước thu thập bằng chứng & suy luận của AI Agent:</span>
                          </strong>
                          {Array.isArray(dec.toolTrace) && dec.toolTrace.length > 0 ? (
                            <div className="space-y-2">
                              {dec.toolTrace.map((tr: any, tIdx: number) => {
                                const friendly = formatPedagogicalToolName(tr.tool);
                                return (
                                  <div
                                    key={tIdx}
                                    className="p-3 bg-stone-50 border border-stone-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <span className="px-2 py-0.5 rounded-lg bg-violet-100 text-violet-800 font-extrabold text-[11px] shrink-0">
                                        Bước {tr.step || tIdx + 1}
                                      </span>
                                      <div>
                                        <div className="font-extrabold text-stone-900 text-xs">
                                          {friendly.label}
                                        </div>
                                        <div className="text-[11px] text-stone-500">
                                          {tr.resultSummary}
                                        </div>
                                      </div>
                                    </div>
                                    <span className="px-2.5 py-0.5 rounded-full bg-stone-200/80 text-stone-700 text-[10.5px] font-bold shrink-0">
                                      {friendly.category}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-stone-500 italic block">
                              Xử lý trực tiếp từ trạng thái bài nộp và bộ nhớ Living Memory đã đồng
                              bộ.
                            </span>
                          )}
                        </div>

                        <div className="space-y-2">
                          <strong className="text-xs font-black text-stone-800 uppercase tracking-wide block">
                            Nội dung hoạt động học tập đã tạo cho học viên:
                          </strong>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {(dec.interventions || []).map((inv: any) => {
                              const info = ACTION_PEDAGOGICAL_INFO[inv.actionCode];
                              return (
                                <div
                                  key={inv.id}
                                  className="p-3.5 rounded-2xl border border-stone-200 bg-stone-50/60 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-black text-stone-900">
                                      {inv.actionCode} · {info?.title || 'Hoạt động hỗ trợ'}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${inv.status === 'ANSWERED' || inv.status === 'EFFECTIVE'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : inv.status === 'VIEWED' || inv.status === 'DELIVERED'
                                          ? 'bg-sky-100 text-sky-800'
                                          : inv.status === 'PENDING_APPROVAL'
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-stone-200 text-stone-700'
                                        }`}
                                    >
                                      {inv.status === 'ANSWERED'
                                        ? 'Đã trả lời'
                                        : inv.status === 'VIEWED'
                                          ? 'Đã xem'
                                          : inv.status === 'DELIVERED'
                                            ? 'Đã gửi'
                                            : inv.status === 'PENDING_APPROVAL'
                                              ? 'Chờ duyệt'
                                              : inv.status}
                                    </span>
                                  </div>
                                  <div className="p-2.5 rounded-xl bg-white border border-stone-200/80">
                                    {renderFormattedInterventionContent(
                                      inv.actionCode,
                                      inv.content,
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <strong className="text-xs font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 text-violet-600" />
                                <span>Kiểm định Quản trị AI (Admin Human-in-the-loop Audit):</span>
                              </strong>
                              <span className="text-[11px] text-stone-500">
                                Đánh giá xem quyết định chọn hành động và chẩn đoán của AI Agent tại
                                sự kiện này có sát với thực tế bài làm không.
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={reviewSavingId === dec.id}
                                onClick={() => handleReviewDecision(dec.id, 'ACCURATE')}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer border ${review?.verdict === 'ACCURATE'
                                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                  : 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-300'
                                  }`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                <span>Quyết định Chuẩn xác</span>
                              </button>

                              <button
                                type="button"
                                disabled={reviewSavingId === dec.id}
                                onClick={() => handleReviewDecision(dec.id, 'NEEDS_TUNING')}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer border ${review?.verdict === 'NEEDS_TUNING'
                                  ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                                  : 'bg-white hover:bg-amber-50 text-amber-800 border-amber-300'
                                  }`}
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                                <span>Cần tinh chỉnh chiến lược</span>
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="text"
                              value={
                                reviewNotes[dec.id] !== undefined
                                  ? reviewNotes[dec.id]
                                  : review?.note || ''
                              }
                              onChange={(e) =>
                                setReviewNotes((prev) => ({
                                  ...prev,
                                  [dec.id]: e.target.value,
                                }))
                              }
                              placeholder="Ghi chú kiểm định của Admin (ví dụ: Nên ưu tiên mở A3 thay vì A5 ở bước này)..."
                              className="flex-1 px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs text-stone-800 outline-none focus:border-violet-500"
                            />
                            {reviewNotes[dec.id] !== undefined && (
                              <button
                                type="button"
                                disabled={reviewSavingId === dec.id}
                                onClick={() =>
                                  handleReviewDecision(
                                    dec.id,
                                    review?.verdict || 'ACCURATE',
                                    reviewNotes[dec.id],
                                  )
                                }
                                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black cursor-pointer border-none shrink-0"
                              >
                                Lưu ghi chú
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="px-6 py-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-3 shrink-0">
                        <span className="text-xs text-stone-500 font-mono">
                          Mã sự kiện: {dec.id.slice(0, 12)}...
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedTraceId(null)}
                          className="px-4 py-2 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-800 text-xs font-bold transition cursor-pointer border-none"
                        >
                          Đóng Form Quyết định
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      )}

      {activeSubView === 'stats' && (
        <div className="space-y-6">
          {(() => {
            const tok = stats?.tokenAnalytics || {
              totalInputTokens: 0,
              totalOutputTokens: 0,
              totalTokens: 0,
              avgTokensPerDecision: 0,
              avgInputTokensPerDecision: 0,
              avgOutputTokensPerDecision: 0,
              inputSharePercent: 0,
              outputSharePercent: 0,
              byModel: [],
            };
            const rawSeries: any[] = Array.isArray(stats?.timeSeries) ? stats.timeSeries : [];
            const now = Date.now();
            const series: any[] = (() => {
              if (tokenTimeRange === 'all') return rawSeries;
              const days = tokenTimeRange === '7d' ? 7 : tokenTimeRange === '30d' ? 30 : 90;
              const cutoff = now - days * 24 * 60 * 60 * 1000;
              const filtered = rawSeries.filter((s) => {
                const t = s.timestamp ? new Date(s.timestamp).getTime() : 0;
                return t >= cutoff;
              });
              if (filtered.length === 0 && rawSeries.length > 0) {
                const take = tokenTimeRange === '7d' ? 7 : tokenTimeRange === '30d' ? 14 : 30;
                return rawSeries.slice(-take);
              }
              return filtered;
            })();

            const maxTokInSeries = Math.max(
              1000,
              ...series.map((s) => Number(s.totalTokens) || 0),
            );

            const svgW = 760;
            const svgH = 220;
            const padL = 40;
            const padR = 12;
            const padT = 20;
            const padB = 34;
            const plotW = svgW - padL - padR;
            const plotH = svgH - padT - padB;

            const getX = (idx: number, len: number) =>
              len <= 1 ? padL + plotW / 2 : padL + (idx / (len - 1)) * plotW;
            const getY = (val: number) =>
              padT + plotH - Math.min(1, Math.max(0, val / maxTokInSeries)) * plotH;

            const totalPoints = series.map((s, i) => ({
              x: getX(i, series.length),
              y: getY(s.totalTokens || 0),
              val: s.totalTokens || 0,
              label: s.label,
              dateStr: s.dateStr || (s.label ? s.label.split(' ')[0] : ''),
              raw: s,
            }));
            const inputPoints = series.map((s, i) => ({
              x: getX(i, series.length),
              y: getY(s.inputTokens || 0),
              val: s.inputTokens || 0,
            }));
            const outputPoints = series.map((s, i) => ({
              x: getX(i, series.length),
              y: getY(s.outputTokens || 0),
              val: s.outputTokens || 0,
            }));

            const tokenTickIndices: number[] = [];
            if (series.length > 0) {
              if (series.length <= 6) {
                series.forEach((_, i) => tokenTickIndices.push(i));
              } else {
                const maxTicks = 6;
                const step = (series.length - 1) / (maxTicks - 1);
                for (let k = 0; k < maxTicks; k++) {
                  tokenTickIndices.push(Math.round(k * step));
                }
              }
            }

            const buildPath = (pts: Array<{ x: number; y: number }>) =>
              pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

            const buildArea = (pts: Array<{ x: number; y: number }>) => {
              if (pts.length === 0) return '';
              const line = buildPath(pts);
              const firstX = pts[0].x.toFixed(1);
              const lastX = pts[pts.length - 1].x.toFixed(1);
              const baseY = (padT + plotH).toFixed(1);
              return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
            };

            return (
              <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3.5">
                  <div>
                    <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                      <Cpu className="w-4 h-4 text-indigo-600" />
                      <span>
                        Giám sát Tiêu thụ Token LLM
                      </span>
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5 m-0">
                      Đo lường chính xác lượng Token đầu vào (Ngữ cảnh Code, Living Memory, Tool Results) và Token đầu ra (Kế hoạch suy luận & Nội dung A1–A6).
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-mono font-black">
                    Công thức: {tok.totalTokens.toLocaleString()} = {tok.inputTokens ? tok.inputTokens.toLocaleString() : tok.totalInputTokens.toLocaleString()} (In) + {tok.totalOutputTokens.toLocaleString()} (Out)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-col justify-between">
                    <span className="text-[10.5px] font-black uppercase text-indigo-800">
                      Tổng Token Tiêu thụ (Total Tokens)
                    </span>
                    <strong className="text-2xl font-black font-mono text-indigo-950 my-1">
                      {tok.totalTokens.toLocaleString()}
                    </strong>
                    <span className="text-[11px] text-indigo-800 font-medium">
                      = Input ({tok.inputSharePercent}%) + Output ({tok.outputSharePercent}%)
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 flex flex-col justify-between">
                    <span className="text-[10.5px] font-black uppercase text-sky-800">
                      Input Tokens (Prompt & Ngữ cảnh)
                    </span>
                    <strong className="text-2xl font-black font-mono text-sky-950 my-1">
                      {tok.totalInputTokens.toLocaleString()}
                    </strong>
                    <span className="text-[11px] text-sky-800 font-medium">
                      Chiếm <strong>{tok.inputSharePercent}%</strong> · TB {tok.avgInputTokensPerDecision.toLocaleString()} tok/lượt
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col justify-between">
                    <span className="text-[10.5px] font-black uppercase text-amber-900">
                      Output Tokens (Suy luận & A1–A6)
                    </span>
                    <strong className="text-2xl font-black font-mono text-amber-950 my-1">
                      {tok.totalOutputTokens.toLocaleString()}
                    </strong>
                    <span className="text-[11px] text-amber-900 font-medium">
                      Chiếm <strong>{tok.outputSharePercent}%</strong> · TB {tok.avgOutputTokensPerDecision.toLocaleString()} tok/lượt
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col justify-between">
                    <span className="text-[10.5px] font-black uppercase text-emerald-800">
                      Trung bình Token / Quyết định
                    </span>
                    <strong className="text-2xl font-black font-mono text-emerald-950 my-1">
                      {tok.avgTokensPerDecision.toLocaleString()} tok
                    </strong>
                    <span className="text-[11px] text-emerald-800 font-medium">
                      Trên tổng số {stats?.reasoningHealth?.llmCount ?? stats?.reasoningHealth?.totalDecisions ?? 0} lượt gọi LLM
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  <div className="lg:col-span-8 p-4 rounded-2xl bg-stone-50/70 border border-stone-200/90 flex flex-col justify-between">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-stone-800 uppercase tracking-wide">
                          Xu hướng Tiêu thụ Token theo Chu kỳ Thời gian
                        </span>
                        <div className="inline-flex items-center bg-stone-200/80 p-0.5 rounded-lg text-[10px] font-bold">
                          {[
                            { id: '7d', label: '7 ngày' },
                            { id: '30d', label: '30 ngày' },
                            { id: '90d', label: '90 ngày' },
                            { id: 'all', label: 'Tất cả' },
                          ].map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setTokenTimeRange(t.id as any);
                                setHoveredTokenIdx(null);
                              }}
                              className={`px-2 py-0.5 rounded-md transition cursor-pointer border-none ${tokenTimeRange === t.id
                                ? 'bg-white text-indigo-700 font-black shadow-2xs'
                                : 'text-stone-600 hover:text-stone-900 bg-transparent'
                                }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-bold">
                        <span className="flex items-center gap-1 text-indigo-700">
                          <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block" />
                          Total Tokens
                        </span>
                        <span className="flex items-center gap-1 text-sky-700">
                          <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
                          Input Tokens
                        </span>
                        <span className="flex items-center gap-1 text-amber-700">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                          Output Tokens
                        </span>
                      </div>
                    </div>

                    {series.length === 0 ? (
                      <div className="h-48 flex items-center justify-center text-xs text-stone-400">
                        Chưa có dữ liệu chuỗi thời gian tiêu thụ Token trong khoảng thời gian này.
                      </div>
                    ) : (
                      <div className="w-full relative">
                        <svg
                          viewBox={`0 0 ${svgW} ${svgH}`}
                          preserveAspectRatio="none"
                          className="w-full h-56 select-none overflow-visible cursor-crosshair"
                          onMouseMove={(e) => {
                            if (series.length === 0) return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const clientX = e.clientX - rect.left;
                            const relX = (clientX / rect.width) * svgW;
                            let closestIdx = 0;
                            let minDist = Infinity;
                            totalPoints.forEach((pt, idx) => {
                              const dist = Math.abs(pt.x - relX);
                              if (dist < minDist) {
                                minDist = dist;
                                closestIdx = idx;
                              }
                            });
                            setHoveredTokenIdx(closestIdx);
                          }}
                          onMouseLeave={() => setHoveredTokenIdx(null)}
                        >
                          <defs>
                            <linearGradient id="totalTokenAreaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.24" />
                              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
                            </linearGradient>
                          </defs>

                          {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                            const y = padT + plotH - ratio * plotH;
                            const val = Math.round(ratio * maxTokInSeries);
                            return (
                              <g key={idx}>
                                <line
                                  x1={padL}
                                  y1={y}
                                  x2={svgW - padR}
                                  y2={y}
                                  stroke="#e7e5e4"
                                  strokeDasharray={ratio === 0 ? undefined : '4 4'}
                                  strokeWidth="1"
                                />
                                <text
                                  x={padL - 8}
                                  y={y + 4}
                                  textAnchor="end"
                                  className="fill-stone-400 font-mono text-[10px]"
                                >
                                  {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                                </text>
                              </g>
                            );
                          })}

                          <path d={buildArea(totalPoints)} fill="url(#totalTokenAreaGrad)" />

                          <path
                            d={buildPath(totalPoints)}
                            fill="none"
                            stroke="#4f46e5"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d={buildPath(inputPoints)}
                            fill="none"
                            stroke="#0ea5e9"
                            strokeWidth="2"
                            strokeDasharray="5 3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d={buildPath(outputPoints)}
                            fill="none"
                            stroke="#f59e0b"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />

                          {totalPoints.map((pt, i) => {
                            const isHovered = hoveredTokenIdx === i;
                            const isTick = tokenTickIndices.includes(i);
                            return (
                              <g key={i}>
                                <circle
                                  cx={pt.x}
                                  cy={pt.y}
                                  r={isHovered ? '6' : '3.5'}
                                  className={`transition-all duration-150 ${isHovered
                                    ? 'fill-indigo-600 stroke-white'
                                    : 'fill-white stroke-indigo-600'
                                    }`}
                                  strokeWidth={isHovered ? '2.5' : '2'}
                                />
                                <circle
                                  cx={inputPoints[i].x}
                                  cy={inputPoints[i].y}
                                  r={isHovered ? '4.5' : '2.5'}
                                  className="fill-sky-500"
                                />
                                <circle
                                  cx={outputPoints[i].x}
                                  cy={outputPoints[i].y}
                                  r={isHovered ? '4.5' : '2.5'}
                                  className="fill-amber-500"
                                />
                                {isTick && (
                                  <text
                                    x={pt.x}
                                    y={svgH - 10}
                                    textAnchor="middle"
                                    className={`font-mono text-[9.5px] ${isHovered
                                      ? 'fill-indigo-700 font-bold'
                                      : 'fill-stone-500'
                                      }`}
                                  >
                                    {pt.dateStr}
                                  </text>
                                )}
                              </g>
                            );
                          })}

                          {hoveredTokenIdx !== null && totalPoints[hoveredTokenIdx] && (
                            <g className="pointer-events-none">
                              <line
                                x1={totalPoints[hoveredTokenIdx].x}
                                y1={padT}
                                x2={totalPoints[hoveredTokenIdx].x}
                                y2={padT + plotH}
                                stroke="#6366f1"
                                strokeWidth="1.5"
                                strokeDasharray="3 3"
                                opacity="0.8"
                              />
                            </g>
                          )}
                        </svg>

                        {hoveredTokenIdx !== null && totalPoints[hoveredTokenIdx] && (() => {
                          const pt = totalPoints[hoveredTokenIdx];
                          const s = pt.raw;
                          const inVal = inputPoints[hoveredTokenIdx]?.val || 0;
                          const outVal = outputPoints[hoveredTokenIdx]?.val || 0;
                          const leftPct = (pt.x / svgW) * 100;
                          return (
                            <div
                              className="pointer-events-none absolute z-30 transition-all duration-75"
                              style={{
                                left: `${leftPct}%`,
                                top: `${(pt.y / svgH) * 100}%`,
                                transform: `translate(${leftPct > 75 ? '-95%' : leftPct < 25 ? '-5%' : '-50%'}, -118%)`,
                              }}
                            >
                              <div className="bg-stone-900/95 backdrop-blur-md text-white p-3 rounded-2xl shadow-2xl border border-stone-700/80 min-w-[210px] space-y-1.5 text-xs">
                                <div className="flex items-center justify-between gap-2 border-b border-stone-700/80 pb-1.5">
                                  <span className="font-mono font-bold text-stone-300 text-[11px] flex items-center gap-1.5">
                                    <Calendar className="w-3 h-3 text-indigo-400" />
                                    {s.label || s.dateStr}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono text-[10px] font-bold">
                                    {s.decisionsCount ?? s.decisions ?? 1} quyết định
                                  </span>
                                </div>
                                <div className="space-y-1 font-mono text-[11px]">
                                  <div className="flex items-center justify-between text-indigo-300">
                                    <span className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full bg-indigo-400" />
                                      Total Tokens:
                                    </span>
                                    <strong className="font-black">{(pt.val || 0).toLocaleString()}</strong>
                                  </div>
                                  <div className="flex items-center justify-between text-sky-300">
                                    <span className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full bg-sky-400" />
                                      Input Tokens:
                                    </span>
                                    <span>{inVal.toLocaleString()}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-amber-300">
                                    <span className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                                      Output Tokens:
                                    </span>
                                    <span>{outVal.toLocaleString()}</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-4 p-4 rounded-2xl bg-stone-50/70 border border-stone-200/90 flex flex-col justify-between space-y-3">
                    <div>
                      <span className="text-xs font-black text-stone-800 uppercase tracking-wide block">
                        Chi tiết Tiêu thụ Token theo Model
                      </span>
                      <span className="text-[11px] text-stone-500">
                        Đối chiếu lượng Input & Output Token trên từng nguồn xử lý.
                      </span>
                    </div>

                    <div className="space-y-2.5 flex-1 flex flex-col justify-center">
                      {(tok.byModel || []).map((m: any, idx: number) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-white border border-stone-200/80 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="font-mono font-black text-stone-900 truncate">
                              {m.model}
                            </strong>
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono text-[10px] font-black shrink-0">
                              {m.decisions} lượt ({m.sharePercent}%)
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-stone-100 font-mono text-[10.5px]">
                            <div>
                              <span className="text-stone-400 block text-[9.5px]">Input</span>
                              <strong className="text-sky-700">
                                {m.inputTokens.toLocaleString()}
                              </strong>
                            </div>
                            <div>
                              <span className="text-stone-400 block text-[9.5px]">Output</span>
                              <strong className="text-amber-700">
                                {m.outputTokens.toLocaleString()}
                              </strong>
                            </div>
                            <div>
                              <span className="text-stone-400 block text-[9.5px]">Total</span>
                              <strong className="text-indigo-900">
                                {m.totalTokens.toLocaleString()}
                              </strong>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-xs flex flex-col justify-between">
              <DonutChart
                title="1. Tỷ lệ Suy luận"
                subtitle="Đo lường tỷ lệ AI suy luận trực tiếp bằng Gemini LLM so với Luật dự phòng khi quá hạn"
                centerLabel="Quyết định"
                centerUnit="lượt"
                data={
                  (stats?.reasoningHealth?.modelBreakdown || []).length > 0
                    ? stats.reasoningHealth.modelBreakdown.map((m: any, i: number) => ({
                      name: m.model,
                      value: m.count,
                      percent: m.percent,
                      color: m.model.includes('FALLBACK')
                        ? '#f59e0b'
                        : ['#6366f1', '#10b981', '#0ea5e9', '#8b5cf6'][i % 4],
                    }))
                    : [
                      {
                        name: 'Gemini LLM Reasoning',
                        value: stats?.reasoningHealth?.llmCount || 1,
                        color: '#6366f1',
                      },
                    ]
                }
              />
            </div>

            <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-xs flex flex-col justify-between">
              <DonutChart
                title="2. Phân bổ Thang Chiến lược Sư phạm"
                subtitle="Kiểm soát mức độ can thiệp từ gợi mở nhẹ tới hỗ trợ sâu"
                centerLabel="Chiến lược"
                centerUnit="lượt"
                data={(stats?.strategyDistribution || [])
                  .filter((s: any) => s.count > 0)
                  .map((s: any) => ({
                    name: s.label,
                    value: s.count,
                    percent: s.percent,
                    color:
                      s.level === 0
                        ? '#10b981'
                        : s.level === 1
                          ? '#0ea5e9'
                          : s.level === 2
                            ? '#8b5cf6'
                            : s.level === 3
                              ? '#f59e0b'
                              : '#ef4444',
                  }))}
              />
            </div>

            <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-xs flex flex-col justify-between">
              <DonutChart
                title="3. Tỷ trọng Kích hoạt 6 Hành động"
                subtitle="Tần suất AI Agent lựa chọn từng công cụ sư phạm để đồng hành cùng học viên"
                centerLabel="Hoạt động"
                centerUnit="lượt"
                data={['A1', 'A2', 'A3', 'A4', 'A5', 'A6']
                  .map((code, idx) => ({
                    name: `${code} · ${ACTION_PEDAGOGICAL_INFO[code]?.title.split('&')[0].trim()}`,
                    value: stats?.statsByAction?.[code]?.total || 0,
                    color: ['#0284c7', '#10b981', '#f59e0b', '#8b5cf6', '#6366f1', '#e11d48'][
                      idx
                    ],
                  }))
                  .filter((d) => d.value > 0)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-stone-200 shadow-xs flex flex-col justify-start space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                    <Layers className="w-4 h-4 text-violet-600" />
                    <span>
                      Hiệu quả Chuyển đổi theo Hành động Sư phạm
                    </span>
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5 m-0">
                    Đối chiếu trực quan số lượt AI kích hoạt, số lượt học viên mở xem và số lượt chuyển hóa hiệu quả trên từng hành động A1–A6.
                  </p>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-bold">
                  <span className="flex items-center gap-1 text-indigo-700">
                    <span className="w-3 h-3 rounded-xs bg-indigo-600 inline-block" />
                    Kích hoạt
                  </span>
                  <span className="flex items-center gap-1 text-sky-700">
                    <span className="w-3 h-3 rounded-xs bg-sky-500 inline-block" />
                    Đã mở xem
                  </span>
                  <span className="flex items-center gap-1 text-emerald-700">
                    <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" />
                    Hiệu quả (+ΔM)
                  </span>
                </div>
              </div>

              {(() => {
                const codes = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
                const maxVal = Math.max(
                  5,
                  ...codes.map((c) => Number(stats?.statsByAction?.[c]?.total) || 0),
                );

                return (
                  <div className="space-y-4 flex-1 flex flex-col justify-between">
                    <div className="pt-6 pb-2 px-3 rounded-2xl bg-stone-50/70 border border-stone-200/80 flex-1 flex flex-col justify-between">
                      <div className="h-80 sm:h-84 flex items-end justify-around gap-3 border-b border-stone-300 px-2 relative">
                        {[0.25, 0.5, 0.75, 1].map((r, i) => (
                          <div
                            key={i}
                            className="absolute left-0 right-0 border-t border-dashed border-stone-200 pointer-events-none flex items-center"
                            style={{ bottom: `${r * 100}%` }}
                          >
                            <span className="text-[9px] font-mono text-stone-400 bg-stone-50/90 pr-1 -mt-2">
                              {Math.round(r * maxVal)}
                            </span>
                          </div>
                        ))}

                        {codes.map((code) => {
                          const st = stats?.statsByAction?.[code] || {
                            total: 0,
                            viewed: 0,
                            answered: 0,
                            effective: 0,
                          };
                          const hTotal = Math.round((st.total / maxVal) * 100);
                          const hViewed = Math.round((st.viewed / maxVal) * 100);
                          const hEff = Math.round((st.effective / maxVal) * 100);

                          return (
                            <div
                              key={code}
                              className="flex-1 flex flex-col items-center h-full justify-end z-10 group"
                            >
                              <div className="w-full max-w-[78px] h-full flex items-end justify-center gap-1.5 px-1">
                                <div className="relative group/col flex-1 h-full flex flex-col justify-end items-center cursor-pointer">
                                  <div className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-40 opacity-0 group-hover/col:opacity-100 transition-all duration-150 whitespace-nowrap bg-stone-900/95 backdrop-blur-md text-white p-2.5 rounded-xl shadow-2xl border border-stone-700/80 min-w-[155px]">
                                    <div className="text-[10.5px] font-extrabold text-indigo-300 border-b border-stone-700/80 pb-1 mb-1">
                                      {code} · {ACTION_PEDAGOGICAL_INFO[code]?.title.split('&')[0].trim()}
                                    </div>
                                    <div className="flex items-center justify-between gap-3 text-[11px] font-mono">
                                      <span className="text-stone-300 flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-indigo-400 inline-block" />
                                        Kích hoạt:
                                      </span>
                                      <strong className="text-white font-bold">{st.total} lượt</strong>
                                    </div>
                                    <div className="text-[9.5px] text-stone-400 mt-0.5">
                                      Tần suất AI phân phối hành động
                                    </div>
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-stone-900" />
                                  </div>

                                  <span className="text-[9.5px] font-mono font-bold text-indigo-800 mb-0.5 group-hover/col:scale-110 transition-transform">
                                    {st.total}
                                  </span>
                                  <div
                                    className="w-full bg-indigo-600 rounded-t-md transition-all duration-200 group-hover/col:bg-indigo-500 group-hover/col:brightness-110 shadow-2xs"
                                    style={{ height: `${Math.max(st.total > 0 ? 6 : 2, hTotal)}%` }}
                                  />
                                </div>

                                <div className="relative group/col flex-1 h-full flex flex-col justify-end items-center cursor-pointer">
                                  <div className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-40 opacity-0 group-hover/col:opacity-100 transition-all duration-150 whitespace-nowrap bg-stone-900/95 backdrop-blur-md text-white p-2.5 rounded-xl shadow-2xl border border-stone-700/80 min-w-[155px]">
                                    <div className="text-[10.5px] font-extrabold text-sky-300 border-b border-stone-700/80 pb-1 mb-1">
                                      {code} · {ACTION_PEDAGOGICAL_INFO[code]?.title.split('&')[0].trim()}
                                    </div>
                                    <div className="flex items-center justify-between gap-3 text-[11px] font-mono">
                                      <span className="text-stone-300 flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
                                        Đã mở xem:
                                      </span>
                                      <strong className="text-white font-bold">{st.viewed} lượt</strong>
                                    </div>
                                    <div className="text-[9.5px] text-sky-300 mt-0.5">
                                      Tỷ lệ tiếp nhận: {st.total > 0 ? Math.round((st.viewed / st.total) * 100) : 0}%
                                    </div>
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-stone-900" />
                                  </div>

                                  <span className="text-[9.5px] font-mono font-bold text-sky-700 mb-0.5 group-hover/col:scale-110 transition-transform">
                                    {st.viewed}
                                  </span>
                                  <div
                                    className="w-full bg-sky-500 rounded-t-md transition-all duration-200 group-hover/col:bg-sky-400 group-hover/col:brightness-110 shadow-2xs"
                                    style={{
                                      height: `${Math.max(st.viewed > 0 ? 6 : 2, hViewed)}%`,
                                    }}
                                  />
                                </div>

                                <div className="relative group/col flex-1 h-full flex flex-col justify-end items-center cursor-pointer">
                                  <div className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-40 opacity-0 group-hover/col:opacity-100 transition-all duration-150 whitespace-nowrap bg-stone-900/95 backdrop-blur-md text-white p-2.5 rounded-xl shadow-2xl border border-stone-700/80 min-w-[165px]">
                                    <div className="text-[10.5px] font-extrabold text-emerald-300 border-b border-stone-700/80 pb-1 mb-1">
                                      {code} · {ACTION_PEDAGOGICAL_INFO[code]?.title.split('&')[0].trim()}
                                    </div>
                                    <div className="flex items-center justify-between gap-3 text-[11px] font-mono">
                                      <span className="text-stone-300 flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                                        Hiệu quả (+ΔM):
                                      </span>
                                      <strong className="text-white font-bold">{st.effective} lượt</strong>
                                    </div>
                                    <div className="text-[9.5px] text-emerald-300 mt-0.5">
                                      Tỷ lệ chuyển hóa: {st.viewed > 0 ? Math.round((st.effective / st.viewed) * 100) : 0}% sau xem
                                    </div>
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-stone-900" />
                                  </div>

                                  <span className="text-[9.5px] font-mono font-bold text-emerald-700 mb-0.5 group-hover/col:scale-110 transition-transform">
                                    {st.effective}
                                  </span>
                                  <div
                                    className="w-full bg-emerald-500 rounded-t-md transition-all duration-200 group-hover/col:bg-emerald-400 group-hover/col:brightness-110 shadow-2xs"
                                    style={{
                                      height: `${Math.max(st.effective > 0 ? 6 : 2, hEff)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-around gap-3 pt-2.5 px-2">
                        {codes.map((code) => (
                          <div key={code} className="flex-1 text-center">
                            <strong className="text-xs font-black text-stone-900 block">
                              {code}
                            </strong>
                            <span className="text-[10px] text-stone-500 line-clamp-1">
                              {ACTION_PEDAGOGICAL_INFO[code]?.title.split('&')[0].trim()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="p-3 rounded-2xl bg-indigo-50/60 border border-indigo-200">
                        <span className="text-[10px] font-black text-indigo-800 uppercase block">
                          1. Tổng Kích hoạt
                        </span>
                        <strong className="text-base font-black font-mono text-indigo-950">
                          {stats?.conversionFunnel?.totalTriggered ?? 0} lượt (100%)
                        </strong>
                      </div>
                      <div className="p-3 rounded-2xl bg-sky-50/60 border border-sky-200">
                        <span className="text-[10px] font-black text-sky-800 uppercase block">
                          2. Đã Mở xem
                        </span>
                        <strong className="text-base font-black font-mono text-sky-950">
                          {stats?.conversionFunnel?.totalViewed ?? 0} lượt
                        </strong>
                      </div>
                      <div className="p-3 rounded-2xl bg-violet-50/60 border border-violet-200">
                        <span className="text-[10px] font-black text-violet-800 uppercase block">
                          3. Đã Phản hồi
                        </span>
                        <strong className="text-base font-black font-mono text-violet-950">
                          {stats?.conversionFunnel?.totalAnswered ?? 0} lượt
                        </strong>
                      </div>
                      <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200">
                        <span className="text-[10px] font-black text-emerald-800 uppercase block">
                          4. Cải thiện (+ΔM)
                        </span>
                        <strong className="text-base font-black font-mono text-emerald-950">
                          {stats?.conversionFunnel?.totalEffective ?? 0} lượt
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-stone-200 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                      <TrendingUp className="w-4 h-4 text-emerald-600" />
                      <span>Diễn biến Thành thạo (M%) & Rủi ro (R%)</span>
                    </h3>
                    <div className="inline-flex items-center bg-stone-200/80 p-0.5 rounded-lg text-[10px] font-bold">
                      {[
                        { id: '7d', label: '7 ngày' },
                        { id: '30d', label: '30 ngày' },
                        { id: '90d', label: '90 ngày' },
                        { id: 'all', label: 'Tất cả' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setMasteryTimeRange(t.id as any);
                            setHoveredMasteryIdx(null);
                          }}
                          className={`px-2 py-0.5 rounded-md transition cursor-pointer border-none ${masteryTimeRange === t.id
                            ? 'bg-white text-emerald-700 font-black shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900 bg-transparent'
                            }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 text-[11px] font-bold">
                    <span className="flex items-center gap-1 text-emerald-700">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                      Mastery M%
                    </span>
                    <span className="flex items-center gap-1 text-rose-700">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
                      Risk R%
                    </span>
                  </div>
                </div>
                <p className="text-xs text-stone-500 mt-0.5 m-0">
                  Theo dõi quỹ đạo cải thiện năng lực (M tăng, R giảm) của nhóm học viên qua các chu kỳ can thiệp.
                </p>
              </div>

              {(() => {
                const rawSeries: any[] = Array.isArray(stats?.timeSeries) ? stats.timeSeries : [];
                const now = Date.now();
                const series: any[] = (() => {
                  if (masteryTimeRange === 'all') return rawSeries;
                  const days = masteryTimeRange === '7d' ? 7 : masteryTimeRange === '30d' ? 30 : 90;
                  const cutoff = now - days * 24 * 60 * 60 * 1000;
                  const filtered = rawSeries.filter((s) => {
                    const t = s.timestamp ? new Date(s.timestamp).getTime() : 0;
                    return t >= cutoff;
                  });
                  if (filtered.length === 0 && rawSeries.length > 0) {
                    const take = masteryTimeRange === '7d' ? 7 : masteryTimeRange === '30d' ? 14 : 30;
                    return rawSeries.slice(-take);
                  }
                  return filtered;
                })();

                const svgW = 500;
                const svgH = 175;
                const padL = 34;
                const padR = 12;
                const padT = 16;
                const padB = 28;
                const plotW = svgW - padL - padR;
                const plotH = svgH - padT - padB;

                const getX = (idx: number, len: number) =>
                  len <= 1 ? padL + plotW / 2 : padL + (idx / (len - 1)) * plotW;
                const getY = (pct: number) =>
                  padT + plotH - (Math.min(100, Math.max(0, pct)) / 100) * plotH;

                const mPts = series.map((s, i) => ({
                  x: getX(i, series.length),
                  y: getY(s.avgMastery ?? 50),
                  val: s.avgMastery ?? 50,
                  label: s.label,
                  dateStr: s.dateStr || (s.label ? s.label.split(' ')[0] : ''),
                  raw: s,
                }));
                const rPts = series.map((s, i) => ({
                  x: getX(i, series.length),
                  y: getY(s.avgRisk ?? 45),
                  val: s.avgRisk ?? 45,
                }));

                const masteryTickIndices: number[] = [];
                if (series.length > 0) {
                  if (series.length <= 5) {
                    series.forEach((_, i) => masteryTickIndices.push(i));
                  } else {
                    const maxTicks = 5;
                    const step = (series.length - 1) / (maxTicks - 1);
                    for (let k = 0; k < maxTicks; k++) {
                      masteryTickIndices.push(Math.round(k * step));
                    }
                  }
                }

                const toPath = (pts: Array<{ x: number; y: number }>) =>
                  pts
                    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                    .join(' ');

                return (
                  <div className="p-3.5 rounded-2xl bg-stone-50/70 border border-stone-200/80 relative">
                    {series.length === 0 ? (
                      <div className="h-40 flex items-center justify-center text-xs text-stone-400">
                        Chưa có dữ liệu chuỗi thời gian năng lực trong khoảng này.
                      </div>
                    ) : (
                      <div className="w-full relative">
                        <svg
                          viewBox={`0 0 ${svgW} ${svgH}`}
                          preserveAspectRatio="none"
                          className="w-full h-44 select-none overflow-visible cursor-crosshair"
                          onMouseMove={(e) => {
                            if (series.length === 0) return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const clientX = e.clientX - rect.left;
                            const relX = (clientX / rect.width) * svgW;
                            let closestIdx = 0;
                            let minDist = Infinity;
                            mPts.forEach((pt, idx) => {
                              const dist = Math.abs(pt.x - relX);
                              if (dist < minDist) {
                                minDist = dist;
                                closestIdx = idx;
                              }
                            });
                            setHoveredMasteryIdx(closestIdx);
                          }}
                          onMouseLeave={() => setHoveredMasteryIdx(null)}
                        >
                          {[0, 25, 50, 75, 100].map((pct) => {
                            const y = getY(pct);
                            return (
                              <g key={pct}>
                                <line
                                  x1={padL}
                                  y1={y}
                                  x2={svgW - padR}
                                  y2={y}
                                  stroke="#e7e5e4"
                                  strokeDasharray={pct === 0 ? undefined : '3 3'}
                                  strokeWidth="1"
                                />
                                <text
                                  x={padL - 6}
                                  y={y + 3}
                                  textAnchor="end"
                                  className="fill-stone-400 font-mono text-[9.5px]"
                                >
                                  {pct}%
                                </text>
                              </g>
                            );
                          })}

                          <path
                            d={toPath(rPts)}
                            fill="none"
                            stroke="#f43f5e"
                            strokeWidth="2.2"
                            strokeDasharray="4 2"
                            strokeLinecap="round"
                          />
                          <path
                            d={toPath(mPts)}
                            fill="none"
                            stroke="#10b981"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                          />

                          {mPts.map((pt, i) => {
                            const isHovered = hoveredMasteryIdx === i;
                            const isTick = masteryTickIndices.includes(i);
                            return (
                              <g key={i}>
                                <circle
                                  cx={rPts[i].x}
                                  cy={rPts[i].y}
                                  r={isHovered ? '5' : '3'}
                                  className="fill-rose-500"
                                />
                                <circle
                                  cx={pt.x}
                                  cy={pt.y}
                                  r={isHovered ? '5.5' : '3.5'}
                                  className={`transition-all ${isHovered
                                    ? 'fill-emerald-600 stroke-white'
                                    : 'fill-white stroke-emerald-600'
                                    }`}
                                  strokeWidth={isHovered ? '2.5' : '2'}
                                />
                                {isTick && (
                                  <text
                                    x={pt.x}
                                    y={svgH - 8}
                                    textAnchor="middle"
                                    className={`font-mono text-[8.5px] ${isHovered
                                      ? 'fill-emerald-700 font-bold'
                                      : 'fill-stone-500'
                                      }`}
                                  >
                                    {pt.dateStr}
                                  </text>
                                )}
                              </g>
                            );
                          })}

                          {hoveredMasteryIdx !== null && mPts[hoveredMasteryIdx] && (
                            <g className="pointer-events-none">
                              <line
                                x1={mPts[hoveredMasteryIdx].x}
                                y1={padT}
                                x2={mPts[hoveredMasteryIdx].x}
                                y2={padT + plotH}
                                stroke="#10b981"
                                strokeWidth="1.5"
                                strokeDasharray="3 3"
                                opacity="0.8"
                              />
                            </g>
                          )}
                        </svg>

                        {hoveredMasteryIdx !== null && mPts[hoveredMasteryIdx] && (() => {
                          const mPt = mPts[hoveredMasteryIdx];
                          const rPt = rPts[hoveredMasteryIdx];
                          const s = mPt.raw;
                          const leftPct = (mPt.x / svgW) * 100;
                          const delta = (mPt.val - rPt.val).toFixed(1);
                          return (
                            <div
                              className="pointer-events-none absolute z-30 transition-all duration-75"
                              style={{
                                left: `${leftPct}%`,
                                top: `${(Math.min(mPt.y, rPt.y) / svgH) * 100}%`,
                                transform: `translate(${leftPct > 70 ? '-95%' : leftPct < 30 ? '-5%' : '-50%'}, -110%)`,
                              }}
                            >
                              <div className="bg-stone-900/95 backdrop-blur-md text-white p-2.5 rounded-xl shadow-2xl border border-stone-700/80 min-w-[180px] space-y-1.5 text-xs">
                                <div className="flex items-center justify-between gap-2 border-b border-stone-700/80 pb-1">
                                  <span className="font-mono font-bold text-stone-300 text-[10.5px] flex items-center gap-1.5">
                                    <Calendar className="w-3 h-3 text-emerald-400" />
                                    {s.label || s.dateStr}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[9.5px] font-bold">
                                      {s.decisionsCount ?? s.decisions ?? 1} lượt
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.2 rounded font-mono text-[9.5px] font-bold ${Number(delta) >= 0
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : 'bg-rose-500/20 text-rose-300'
                                        }`}
                                    >
                                      Δ {Number(delta) >= 0 ? `+${delta}` : delta}%
                                    </span>
                                  </div>
                                </div>
                                <div className="space-y-1 font-mono text-[11px]">
                                  <div className="flex items-center justify-between text-emerald-300">
                                    <span className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                                      Thành thạo (M):
                                    </span>
                                    <strong className="font-bold">{mPt.val}%</strong>
                                  </div>
                                  <div className="flex items-center justify-between text-rose-300">
                                    <span className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full bg-rose-400" />
                                      Rủi ro (R):
                                    </span>
                                    <strong className="font-bold">{rPt.val}%</strong>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex flex-col justify-between">
                  <span className="text-[10px] font-black uppercase text-emerald-800">
                    Sự kiện Cải thiện Năng lực
                  </span>
                  <strong className="text-xl font-black text-emerald-950 my-0.5">
                    {stats?.pedagogicalImpact?.improvedEventsCount ?? 0} sự kiện
                  </strong>
                  <span className="text-[11px] text-emerald-800">
                    Biến thiên TB:{' '}
                    <strong>
                      ΔM {stats?.pedagogicalImpact?.avgDeltaMastery >= 0 ? '+' : ''}
                      {stats?.pedagogicalImpact?.avgDeltaMastery ?? 0}%
                    </strong>
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-50/60 border border-sky-200 flex flex-col justify-between">
                  <span className="text-[10px] font-black uppercase text-sky-800">
                    Điểm Quiz Phản tư (A4) TB
                  </span>
                  <strong className="text-xl font-black text-sky-950 my-0.5">
                    {stats?.avgQuizScore !== null && stats?.avgQuizScore !== undefined
                      ? `${stats.avgQuizScore}/100`
                      : 'Chưa có'}
                  </strong>
                  <span className="text-[11px] text-sky-800">Hiểu bản chất sau gợi ý</span>
                </div>

                <div className="p-3.5 rounded-2xl bg-violet-50/60 border border-violet-200 flex flex-col justify-between">
                  <span className="text-[10px] font-black uppercase text-violet-800">
                    Tỷ lệ Tự chủ Gemini LLM
                  </span>
                  <strong className="text-xl font-black text-violet-950 my-0.5">
                    {stats?.reasoningHealth?.llmRatePercent ?? 100}%
                  </strong>
                  <span className="text-[11px] text-violet-800">
                    {stats?.reasoningHealth?.llmCount ?? 0} lượt LLM ·{' '}
                    {stats?.reasoningHealth?.fallbackCount ?? 0} fallback
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 flex flex-col justify-between">
                  <span className="text-[10px] font-black uppercase text-amber-900">
                    Kiểm định Chuẩn xác (Admin)
                  </span>
                  <strong className="text-xl font-black text-amber-950 my-0.5">
                    {(stats?.reasoningHealth?.reviewedCount ?? 0) > 0
                      ? `${Math.round(((stats.reasoningHealth.accurateReviewCount || 0) / stats.reasoningHealth.reviewedCount) * 100)}%`
                      : '100%'}
                  </strong>
                  <span className="text-[11px] text-amber-900">
                    Đã chấm {stats?.reasoningHealth?.reviewedCount ?? 0} quyết định
                  </span>
                </div>
              </div>
            </div>
          </div>

          {stats?.keyPoolHealth?.keys && (() => {
            const allKeys: any[] = stats.keyPoolHealth.keys || [];
            const filteredKeys = allKeys.filter((k: any) => {
              if (keyMatrixSearch.trim()) {
                const q = keyMatrixSearch.toLowerCase().trim();
                const matchIndex = String(k.index).includes(q);
                const matchMasked = (k.masked || '').toLowerCase().includes(q);
                if (!matchIndex && !matchMasked) return false;
              }
              if (keyMatrixFilter === 'ready') {
                const hasIssue =
                  k.keyCooldownSec > 0 ||
                  (k.models || []).some((m: any) => !m.available && !m.unsupported404);
                return !hasIssue;
              }
              if (keyMatrixFilter === 'cooldown') {
                const hasIssue =
                  k.keyCooldownSec > 0 ||
                  (k.models || []).some(
                    (m: any) => (!m.available && !m.unsupported404) || m.cooldownSec > 0,
                  );
                return hasIssue;
              }
              return true;
            });

            const readyCount = allKeys.filter(
              (k: any) =>
                k.keyCooldownSec === 0 &&
                (k.models || []).every((m: any) => m.available || m.unsupported404),
            ).length;
            const cooldownCount = allKeys.filter(
              (k: any) =>
                k.keyCooldownSec > 0 ||
                (k.models || []).some(
                  (m: any) => (!m.available && !m.unsupported404) || m.cooldownSec > 0,
                ),
            ).length;

            return (
              <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3 flex-wrap gap-3">
                  <div>
                    <h3 className="text-sm font-black text-stone-900 uppercase tracking-wide flex items-center gap-2 m-0">
                      <KeyRound className="w-4 h-4 text-emerald-600" />
                      <span>
                        Ma trận Sức khỏe Hạ tầng API Key × Model (Smart Circuit Breaker v2)
                      </span>
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5 m-0">
                      Giám sát trực tiếp từng cặp (Key × Model) dành riêng cho AI Agent. Fast-Skip 0ms tự động sang model/key khỏe mạnh tiếp theo khi chạm quota.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold flex-wrap">
                    <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {stats.keyPoolHealth.availablePairs}/{stats.keyPoolHealth.totalPairs} Cặp (Key × Model) Sẵn sàng
                    </span>
                    <span className="px-3 py-1 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                      Reset Quota Ngày sau ~{stats.keyPoolHealth.nextDailyResetHours}h (00:00 PT)
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setKeyMatrixFilter('all')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${keyMatrixFilter === 'all'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                    >
                      Tất cả ({allKeys.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setKeyMatrixFilter('ready')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${keyMatrixFilter === 'ready'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                        }`}
                    >
                      ● Sẵn sàng ({readyCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setKeyMatrixFilter('cooldown')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${keyMatrixFilter === 'cooldown'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        }`}
                    >
                      ⏳ Cooldown ({cooldownCount})
                    </button>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Tìm theo STT hoặc Key..."
                      value={keyMatrixSearch}
                      onChange={(e) => setKeyMatrixSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-stone-50 border border-stone-200 focus:outline-none focus:border-violet-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="max-h-72 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-stone-100/95 backdrop-blur-xs border-b border-stone-200 text-stone-700 font-extrabold uppercase text-[10px] tracking-wider z-10">
                        <tr>
                          <th className="py-2.5 px-3.5 w-1/4">API Key</th>
                          <th className="py-2.5 px-3 w-1/4">gemini-3.5-flash-lite</th>
                          <th className="py-2.5 px-3 w-1/4">gemini-3-flash</th>
                          <th className="py-2.5 px-3 w-1/4">gemini-3.1-flash-lite</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 bg-white">
                        {filteredKeys.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-stone-400 text-xs">
                              Không tìm thấy API Key nào khớp với bộ lọc.
                            </td>
                          </tr>
                        ) : (
                          filteredKeys.map((k: any) => {
                            const m35 = (k.models || []).find((m: any) => m.model.includes('3.5'));
                            const m30 = (k.models || []).find(
                              (m: any) =>
                                m.model === 'gemini-3-flash-preview' ||
                                (m.model.includes('gemini-3-flash') &&
                                  !m.model.includes('3.5') &&
                                  !m.model.includes('3.1')),
                            );
                            const m31 = (k.models || []).find((m: any) => m.model.includes('3.1'));

                            const renderModelCell = (m: any) => {
                              if (!m) return <span className="text-stone-300">—</span>;
                              if (m.unsupported404) {
                                return (
                                  <span className="text-stone-400 text-[11px] font-medium">
                                    Không hỗ trợ
                                  </span>
                                );
                              }
                              if (m.available && k.keyCooldownSec === 0) {
                                return (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    Sẵn sàng
                                  </span>
                                );
                              }
                              return (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  <Clock className="w-3 h-3 text-amber-600" />
                                  Nghỉ {Math.ceil(m.cooldownSec / 60)}p ({m.scope || '429'})
                                </span>
                              );
                            };

                            return (
                              <tr key={k.index} className="hover:bg-stone-50/80 transition">
                                <td className="py-2 px-3.5">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-md bg-stone-100 text-stone-700 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                                      #{k.index}
                                    </span>
                                    <span className="font-mono font-bold text-stone-800 text-[11px]">
                                      {k.masked}
                                    </span>
                                    {k.keyCooldownSec > 0 ? (
                                      <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-rose-100 text-rose-800 shrink-0">
                                        Khóa {k.keyCooldownSec}s
                                      </span>
                                    ) : (
                                      <span
                                        className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                                        title="Key đang hoạt động"
                                      />
                                    )}
                                  </div>
                                </td>
                                <td className="py-2 px-3">{renderModelCell(m35)}</td>
                                <td className="py-2 px-3">{renderModelCell(m30)}</td>
                                <td className="py-2 px-3">{renderModelCell(m31)}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};

export default GroupAgentTab;
