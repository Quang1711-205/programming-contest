import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../../services/api';
import {
  Sparkles,
  MessageSquare,
  BookOpen,
  HelpCircle,
  AlertCircle,
  RefreshCw,
  Send,
  Clock,
  Award,
  ChevronDown,
  ChevronUp,
  BrainCircuit,
  Filter,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';

interface StudentAgentTabProps {
  groupId: string;
  groupTitle?: string;
}

interface InterventionItem {
  id: string;
  decisionId?: string;
  actionCode: string;
  status: string;
  content: any;
  contentJson?: any;
  quizScore?: number | null;
  quizSubmittedAt?: string | null;
  skillTag?: string;
  diagnosis?: string;
  rationale?: string;
  goal?: string;
  reassessCriteria?: string;
  evidence?: any;
  level?: any;
  decisionStatus?: string;
  createdAt: string;
  problem?: { id: string; title: string; difficulty?: string };
}

interface SessionGroup {
  sessionId: string;
  createdAt: string;
  skillTag?: string;
  diagnosis?: string;
  rationale?: string;
  goal?: string;
  reassessCriteria?: string;
  evidence?: any;
  problem?: any;
  status?: string;
  items: InterventionItem[];
}

export const StudentAgentTab: React.FC<StudentAgentTabProps> = ({ groupId }) => {
  const [interventions, setInterventions] = useState<InterventionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('ALL');

  const [quizStates, setQuizStates] = useState<Record<string, {
    answers: Record<string, number>;
    submitting: boolean;
    result?: { quizScore: number; feedback: any[] };
    error?: string;
  }>>({});

  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({});
  const [expandedA2, setExpandedA2] = useState<Record<string, boolean>>({});

  const fetchInterventions = useCallback(async () => {
    if (!groupId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/student/groups/${groupId}/agent/interventions`);
      const rawList = res.data?.data || res.data || [];
      const list: InterventionItem[] = Array.isArray(rawList) ? rawList : [];

      setInterventions(list);

      const initialExpanded: Record<string, boolean> = {};
      list.slice(0, 5).forEach((item) => {
        const key = item.decisionId || item.id;
        initialExpanded[key] = true;
      });
      setExpandedSessions((prev) => ({ ...initialExpanded, ...prev }));

      list.forEach((item) => {
        if (item.status === 'DELIVERED') {
          api.post(`/student/agent/interventions/${item.id}/viewed`).catch(() => {});
        }
      });
    } catch (err: any) {
      console.error('Lỗi khi tải can thiệp AI Agent:', err);
      setError(err?.response?.data?.message || err?.message || 'Không thể tải dữ liệu định hướng sư phạm');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchInterventions();
  }, [fetchInterventions]);

  const toggleSession = (id: string) => {
    setExpandedSessions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleA2 = (id: string) => {
    setExpandedA2((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelectOption = (interventionId: string, questionId: string, optionIndex: number) => {
    setQuizStates((prev) => {
      const current = prev[interventionId] || { answers: {}, submitting: false };
      return {
        ...prev,
        [interventionId]: {
          ...current,
          answers: { ...current.answers, [questionId]: optionIndex },
          error: undefined,
        },
      };
    });
  };

  const handleSubmitQuiz = async (interventionId: string) => {
    const state = quizStates[interventionId] || { answers: {}, submitting: false };
    const currentItem = interventions.find((i) => i.id === interventionId);
    const content = currentItem?.content || currentItem?.contentJson || {};
    const questions: any[] = content?.questions || [];

    if (Object.keys(state.answers).length < questions.length) {
      setQuizStates((prev) => ({
        ...prev,
        [interventionId]: {
          ...prev[interventionId],
          error: 'Vui lòng hoàn thành tất cả các câu hỏi trước khi nộp bài!',
        },
      }));
      return;
    }

    try {
      setQuizStates((prev) => ({
        ...prev,
        [interventionId]: { ...prev[interventionId], submitting: true, error: undefined },
      }));

      const payloadAnswers = Object.entries(state.answers).map(([qId, ansIdx]) => ({
        questionId: qId,
        answerIndex: ansIdx,
      }));

      const res = await api.post(`/student/agent/interventions/${interventionId}/answer`, {
        answers: payloadAnswers,
      });

      const responseData = res.data?.data || res.data || {};
      const score = typeof responseData.quizScore === 'number' ? responseData.quizScore : 100;

      setQuizStates((prev) => ({
        ...prev,
        [interventionId]: {
          ...prev[interventionId],
          submitting: false,
          result: {
            quizScore: score,
            feedback: responseData.feedback || responseData.results || [],
          },
        },
      }));

      setInterventions((prev) =>
        prev.map((item) =>
          item.id === interventionId
            ? {
                ...item,
                status: 'ANSWERED',
                quizScore: score,
                quizSubmittedAt: new Date().toISOString(),
              }
            : item
        )
      );
    } catch (err: any) {
      console.error('Lỗi khi nộp quiz:', err);
      setQuizStates((prev) => ({
        ...prev,
        [interventionId]: {
          ...prev[interventionId],
          submitting: false,
          error: err?.response?.data?.message || 'Có lỗi xảy ra khi chấm điểm quiz',
        },
      }));
    }
  };

  const isActionA1 = (code: string) => code === 'A1' || code === 'A1_FEEDBACK';
  const isActionA2 = (code: string) => code === 'A2' || code === 'A2_THEORY';
  const isActionA3 = (code: string) => code === 'A3' || code === 'A3_HINT';
  const isActionA4 = (code: string) => code === 'A4' || code === 'A4_QUIZ';

  const sessions: SessionGroup[] = useMemo(() => {
    if (!interventions || interventions.length === 0) return [];

    const map = new Map<string, SessionGroup>();

    interventions.forEach((item) => {
      const key = item.decisionId || item.id;
      if (!map.has(key)) {
        map.set(key, {
          sessionId: key,
          createdAt: item.createdAt,
          skillTag: item.skillTag,
          diagnosis: item.diagnosis,
          rationale: item.rationale,
          goal: item.goal,
          reassessCriteria: item.reassessCriteria,
          evidence: item.evidence,
          problem: item.problem,
          status: item.decisionStatus || item.status,
          items: [],
        });
      }
      const group = map.get(key)!;
      group.items.push(item);
      if (item.diagnosis && !group.diagnosis) group.diagnosis = item.diagnosis;
      if (item.rationale && !group.rationale) group.rationale = item.rationale;
      if (item.goal && !group.goal) group.goal = item.goal;
      if (item.reassessCriteria && !group.reassessCriteria) group.reassessCriteria = item.reassessCriteria;
      if (item.evidence && !group.evidence) group.evidence = item.evidence;
      if (item.problem && !group.problem) group.problem = item.problem;
    });

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [interventions]);

  const filteredSessions = useMemo(() => {
    if (filterType === 'ALL') return sessions;
    return sessions.filter((s) => {
      if (filterType === 'A1') return s.items.some((i) => isActionA1(i.actionCode));
      if (filterType === 'A2') return s.items.some((i) => isActionA2(i.actionCode));
      if (filterType === 'A3') return s.items.some((i) => isActionA3(i.actionCode));
      if (filterType === 'A4') return s.items.some((i) => isActionA4(i.actionCode));
      return true;
    });
  }, [sessions, filterType]);

  return (
    <div className="space-y-4 font-sans text-left">
      <div className="p-5 rounded-3xl bg-gradient-to-r from-violet-900 via-indigo-900 to-slate-900 text-white shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-violet-600/30 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
            <BrainCircuit className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight">AI Agent Định hướng Sư phạm</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500/20 text-violet-200 border border-violet-400/30">
                Closed-Loop Agent
              </span>
            </div>
            <p className="text-xs text-violet-200/80 mt-1 max-w-xl leading-relaxed">
              Chu trình can thiệp sư phạm 5 bước: Quan sát mã lỗi ➔ Đánh giá nguyên nhân ➔ Quyết định can thiệp ➔
              Đồng hành từng bước (A1–A4) ➔ Đánh giá lại hiệu quả ở lần nộp tiếp theo.
            </p>
          </div>
        </div>

        <button
          onClick={fetchInterventions}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white rounded-2xl border border-stone-200 shadow-sm">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-stone-400" />
          <span className="text-xs font-bold text-stone-600">Lọc theo phạm vi:</span>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL', label: 'Tất cả các phiên' },
              { id: 'A3', label: 'A3: Gợi mở Socratic' },
              { id: 'A2', label: 'A2: Ôn tập lý thuyết' },
              { id: 'A4', label: 'A4: Quiz củng cố' },
              { id: 'A1', label: 'A1: Nhận xét chẩn đoán' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterType(f.id)}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold transition border cursor-pointer ${
                  filterType === f.id
                    ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                    : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs font-bold text-stone-500">
          Tổng cộng: <span className="text-stone-900">{filteredSessions.length}</span> phiên hỗ trợ
        </div>
      </div>

      {loading && interventions.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-stone-200">
          <RefreshCw className="w-7 h-7 text-violet-500 animate-spin mx-auto mb-3" />
          <p className="text-sm font-bold text-stone-700">Đang tải các phiên hỗ trợ từ AI Agent...</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-center">
          <AlertCircle className="w-6 h-6 mx-auto mb-2 text-red-500" />
          <p className="text-xs font-bold">{error}</p>
          <button
            onClick={fetchInterventions}
            className="mt-3 px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-stone-200 space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7" />
          </div>
          <h4 className="text-sm font-extrabold text-stone-800">Chưa có phiên hỗ trợ nào từ AI Agent</h4>
          <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
            Khi bạn nộp bài tập trong nhóm, nếu gặp khó khăn biên dịch hoặc cần gợi ý thuật toán, AI Agent
            sẽ tự động thiết lập một phiên hỗ trợ có mục tiêu, lộ trình can thiệp và đánh giá lại tại đây!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSessions.map((session, sIdx) => {
            const isExpanded = expandedSessions[session.sessionId] !== false;
            const a3 = session.items.find((i) => isActionA3(i.actionCode));
            const a2 = session.items.find((i) => isActionA2(i.actionCode));
            const a4 = session.items.find((i) => isActionA4(i.actionCode));
            const a1 = session.items.find((i) => isActionA1(i.actionCode));

            const consecutiveFailures = session.evidence?.consecutiveFailures || 1;
            const verdict = session.evidence?.verdict || 'COMPILATION_ERROR';

            return (
              <div
                key={session.sessionId}
                className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden transition hover:border-violet-300"
              >
                <div
                  onClick={() => toggleSession(session.sessionId)}
                  className="p-4 bg-stone-50/70 hover:bg-stone-50 cursor-pointer flex flex-wrap items-center justify-between gap-3 border-b border-stone-150 select-none"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-xl text-xs font-extrabold bg-violet-600 text-white shadow-sm flex items-center gap-1.5">
                      <BrainCircuit className="w-3.5 h-3.5" />
                      <span>Phiên #{filteredSessions.length - sIdx}</span>
                    </span>

                    {session.skillTag && (
                      <span className="text-xs font-bold text-violet-700 bg-violet-50 border border-violet-200 px-2.5 py-0.5 rounded-lg">
                        Kỹ năng: {session.skillTag}
                      </span>
                    )}

                    {session.problem && (
                      <span className="text-xs font-bold text-stone-700 bg-stone-100 border border-stone-200 px-2.5 py-0.5 rounded-lg">
                        Bài: {session.problem.title}
                      </span>
                    )}

                    <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      {session.items.length} can thiệp (
                      {session.items.map((i) => i.actionCode).join(', ')})
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-stone-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(session.createdAt).toLocaleString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        day: '2-digit',
                        month: '2-digit',
                      })}
                    </span>
                    <button className="text-stone-400 hover:text-stone-600 p-1">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-5 space-y-4">
                    <div className="p-3 bg-stone-50 rounded-2xl border border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-stone-500">
                      <span className="flex items-center gap-1.5 text-stone-700">
                        <span className="w-4 h-4 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center text-[10px]">
                          1
                        </span>
                        Quan sát
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-stone-300" />
                      <span className="flex items-center gap-1.5 text-stone-700">
                        <span className="w-4 h-4 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center text-[10px]">
                          2
                        </span>
                        Đánh giá
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-stone-300" />
                      <span className="flex items-center gap-1.5 text-stone-700">
                        <span className="w-4 h-4 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center text-[10px]">
                          3
                        </span>
                        Quyết định
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-stone-300" />
                      <span className="flex items-center gap-1.5 text-violet-700 bg-violet-100 px-2 py-0.5 rounded-lg">
                        <span className="w-4 h-4 rounded-full bg-violet-600 text-white flex items-center justify-center text-[10px]">
                          4
                        </span>
                        Can thiệp
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-stone-300" />
                      <span className="flex items-center gap-1.5 text-stone-600">
                        <span className="w-4 h-4 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center text-[10px]">
                          5
                        </span>
                        Đánh giá lại
                      </span>
                    </div>

                    <div className="p-4 bg-white rounded-2xl border border-stone-200 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-stone-800">
                        <span className="w-5 h-5 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-[10px]">
                          1
                        </span>
                        <span>Agent đã phát hiện (Quan sát & Chẩn đoán)</span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200">
                          {consecutiveFailures} lần lỗi liên tiếp
                        </span>
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          Chưa vượt qua kiểm thử
                        </span>
                        <span className="px-2.5 py-1 rounded-lg text-xs font-mono text-stone-600 bg-stone-100 border border-stone-200">
                          {verdict}
                        </span>
                      </div>

                      {session.diagnosis && (
                        <p className="text-xs text-stone-800 leading-relaxed bg-stone-50 p-3 rounded-xl border border-stone-200 font-medium">
                          <strong className="text-stone-900 block mb-0.5">Chẩn đoán lỗi:</strong>
                          {session.diagnosis}
                        </p>
                      )}
                    </div>

                    <div className="p-4 bg-white rounded-2xl border border-stone-200 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-stone-800">
                        <span className="w-5 h-5 rounded-full bg-violet-100 text-violet-700 flex items-center justify-center text-[10px]">
                          2
                        </span>
                        <span>Quyết định can thiệp (Mục tiêu & Lộ trình hành động Sư phạm)</span>
                      </div>

                      {(session.goal || session.rationale) && (
                        <div className="p-3 bg-violet-50/70 border border-violet-200 rounded-xl space-y-1 text-xs">
                          {session.goal && (
                            <div className="text-violet-950 font-bold">
                              <span className="text-violet-700">Mục tiêu: </span>
                              {session.goal}
                            </div>
                          )}
                          {session.rationale && (
                            <div className="text-violet-900">
                              <span className="font-bold text-violet-700">Lý do lựa chọn: </span>
                              {session.rationale}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-3 pt-1">
                        {a3 && (
                          <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
                              <HelpCircle className="w-4 h-4 text-amber-600" />
                              <span>Bước 1 — Gợi mở tư duy (Socratic Hint)</span>
                            </div>

                            <p className="text-xs text-stone-800 font-medium leading-relaxed">
                              {a3.content?.hintText ||
                                a3.content?.question ||
                                'Theo em, chương trình C++ cần có tối thiểu hàm nào để trình biên dịch biết điểm bắt đầu thực thi?'}
                            </p>

                            {Array.isArray(a3.content?.guidingQuestions) && (
                              <ul className="space-y-1 text-xs text-stone-700 pl-4 list-disc font-medium">
                                {a3.content.guidingQuestions.map((q: string, qIdx: number) => (
                                  <li key={qIdx}>{q}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {a2 && (
                          <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl overflow-hidden text-xs">
                            <button
                              onClick={() => toggleA2(a2.id)}
                              className="w-full p-3 flex items-center justify-between font-extrabold text-emerald-950 cursor-pointer bg-emerald-100/60 hover:bg-emerald-100 transition border-none text-left"
                            >
                              <div className="flex items-center gap-2">
                                <BookOpen className="w-4 h-4 text-emerald-700" />
                                <span>
                                  Bước 2 — {a2.content?.conceptTitle || 'Xem lại vai trò của hàm main()'}
                                </span>
                              </div>
                              {expandedA2[a2.id] !== false ? (
                                <ChevronUp className="w-4 h-4 text-emerald-800" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-emerald-800" />
                              )}
                            </button>

                            {expandedA2[a2.id] !== false && (
                              <div className="p-4 space-y-2.5 text-stone-700 bg-white">
                                <p className="leading-relaxed text-xs font-medium">
                                  {a2.content?.summary || a2.content?.explanation}
                                </p>

                                {a2.content?.codeSnippet && (
                                  <pre className="p-3 bg-stone-900 text-emerald-300 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed m-0 shadow-inner">
                                    <code>{a2.content.codeSnippet}</code>
                                  </pre>
                                )}

                                {a2.content?.commonMistakes && (
                                  <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900">
                                    <strong>Lưu ý: </strong>
                                    {a2.content.commonMistakes}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {a4 && (
                          <div className="p-4 bg-purple-50/50 border border-purple-200 rounded-xl space-y-3">
                            <div className="flex items-center justify-between text-purple-900 font-extrabold text-xs">
                              <div className="flex items-center gap-2">
                                <Award className="w-4 h-4 text-purple-600" />
                                <span>Bước 3 — {a4.content?.quizTitle || 'Quiz kiểm tra hiểu biết'}</span>
                              </div>
                              {(a4.status === 'ANSWERED' || quizStates[a4.id]?.result) && (
                                <span className="px-2.5 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold">
                                  Đạt {quizStates[a4.id]?.result?.quizScore ?? a4.quizScore ?? 100}/100đ
                                </span>
                              )}
                            </div>

                            {(a4.content?.questions || []).map((q: any, qIdx: number) => {
                              const qId = q.id || `q_${qIdx}`;
                              const selectedOpt = quizStates[a4.id]?.answers?.[qId];

                              return (
                                <div key={qId} className="p-3 bg-white rounded-xl border border-stone-200 space-y-2">
                                  <div className="text-xs font-bold text-stone-900">
                                    {qIdx + 1}. {q.questionText}
                                  </div>
                                  <div className="space-y-1.5">
                                    {(q.options || []).map((optText: string, optIdx: number) => {
                                      const isSelected = selectedOpt === optIdx;
                                      return (
                                        <button
                                          key={optIdx}
                                          disabled={a4.status === 'ANSWERED' || !!quizStates[a4.id]?.result}
                                          onClick={() => handleSelectOption(a4.id, qId, optIdx)}
                                          className={`w-full p-2 rounded-lg border text-xs text-left transition cursor-pointer flex items-center justify-between ${
                                            isSelected
                                              ? 'bg-purple-100 border-purple-500 text-purple-900 font-bold'
                                              : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                                          }`}
                                        >
                                          <span>
                                            <strong className="mr-2 text-stone-500">
                                              {String.fromCharCode(65 + optIdx)}.
                                            </strong>
                                            {optText}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}

                            {a4.status !== 'ANSWERED' && !quizStates[a4.id]?.result && (
                              <button
                                onClick={() => handleSubmitQuiz(a4.id)}
                                disabled={quizStates[a4.id]?.submitting}
                                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>
                                  {quizStates[a4.id]?.submitting ? 'Đang chấm điểm...' : 'Nộp bài trắc nghiệm'}
                                </span>
                              </button>
                            )}
                          </div>
                        )}

                        {a1 && !a4 && (
                          <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1.5 text-xs">
                            <div className="flex items-center gap-2 text-blue-900 font-extrabold">
                              <MessageSquare className="w-4 h-4 text-blue-600" />
                              <span>A1: Nhận xét chi tiết mã nguồn</span>
                            </div>
                            {a1.content?.feedback && (
                              <p className="text-stone-700 leading-relaxed font-normal">
                                {a1.content?.feedback}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200 space-y-2 text-xs">
                      <div className="flex items-center gap-2 font-extrabold text-stone-800">
                        <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-[10px]">
                          3
                        </span>
                        <span>Bước tiếp theo & Chu trình đánh giá lại</span>
                      </div>

                      <p className="text-stone-600 leading-relaxed font-normal">
                        Agent không gửi mọi loại hỗ trợ cùng lúc mà chờ phản hồi hoặc kết quả nộp bài tiếp theo của bạn
                        để đánh giá hiệu quả can thiệp.
                      </p>

                      <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-700 uppercase tracking-wide">
                          <RotateCcw className="w-3.5 h-3.5 text-violet-600" />
                          <span>Tiêu chí đánh giá lại:</span>
                        </div>
                        <p className="text-stone-700 leading-relaxed font-normal">
                          {session.reassessCriteria ||
                            'Dùng kết quả nộp bài tiếp theo để xác định hiệu quả: Nếu bạn sửa được lỗi biên dịch, Agent sẽ ghi nhận tiến bộ và ngừng lặp lại giải thích này.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default StudentAgentTab;
