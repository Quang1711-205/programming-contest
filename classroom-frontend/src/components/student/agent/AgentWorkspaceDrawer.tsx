import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../../services/api';
import {
  BrainCircuit,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  BookOpen,
  Layers,
  ArrowLeft,
  History,
  Target,
  ShieldAlert,
  Clock,
  Code2,
  Database,
  ArrowRight,
  X,
} from 'lucide-react';
import type {
  AgentWorkspaceResponseDto,
  LearningEventDto,
  ActivityLifecycleStatus,
} from './types/agentWorkspace.types';
import { LearningInteractionWorkspace } from './interactions/LearningInteractionWorkspace';
import { LearningActivityHistory } from './history/LearningActivityHistory';
import { AgentExecutiveDashboard } from './dashboard/AgentExecutiveDashboard';

interface AgentWorkspaceDrawerProps {
  groupId?: string;
  problemId: string;
  problemTitle?: string;
  skillTag?: string;
  isOpen?: boolean;
  onClose?: () => void;
  submissionCount?: number;
  latestVerdict?: string;
}

type StudioTab = 'workspace' | 'memory_strategy' | 'history';

export const AgentWorkspaceDrawer: React.FC<AgentWorkspaceDrawerProps> = ({
  groupId,
  problemId,
  problemTitle,
  skillTag,
  isOpen = true,
  onClose,
  submissionCount = 1,
  latestVerdict,
}) => {
  const [workspaceData, setWorkspaceData] = useState<AgentWorkspaceResponseDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<StudioTab>('workspace');
  const [focusedActionId, setFocusedActionId] = useState<string | null>(null);
  const [dismissedWeakSkillTag, setDismissedWeakSkillTag] = useState<string | null>(null);

  const fetchWorkspace = useCallback(
    async (keepSelectedEvent = false) => {
      if (!groupId) return;
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (problemId) params.append('problemId', problemId);
        if (skillTag) params.append('skillTag', skillTag);
        const queryStr = params.toString() ? `?${params.toString()}` : '';

        const res = await api.get(`/student/groups/${groupId}/agent/workspace${queryStr}`);
        const payload: AgentWorkspaceResponseDto = res.data?.data || res.data || null;

        if (payload && Array.isArray(payload.eventHistory)) {
          setWorkspaceData(payload);

          if (!keepSelectedEvent || !selectedEventId) {
            const firstId = payload.currentEvent?.id || payload.eventHistory[0]?.id || '';
            setSelectedEventId(firstId);
          }

          const latestEvent = payload.currentEvent || payload.eventHistory[0];
          if (latestEvent?.activities) {
            latestEvent.activities.forEach((act) => {
              if (act.id && !act.id.startsWith('decision_') && act.status === 'pending') {
                api.post(`/student/agent/interventions/${act.id}/viewed`).catch(() => { });
              }
            });
          }
        } else {
          setWorkspaceData(null);
        }
      } catch (err) {
        console.error('Failed to load student agent workspace v4', err);
      } finally {
        setLoading(false);
      }
    },
    [groupId, problemId, skillTag, selectedEventId],
  );

  useEffect(() => {
    setWorkspaceData(null);
    setSelectedEventId('');
    setFocusedActionId(null);
    setActiveTab('workspace');
  }, [problemId]);

  useEffect(() => {
    if (isOpen && groupId) {
      fetchWorkspace(false);
      setActiveTab('workspace');
    }
  }, [isOpen, groupId, problemId, submissionCount]);

  const events = useMemo(() => workspaceData?.eventHistory || [], [workspaceData]);

  const activeEvent: LearningEventDto | null = useMemo(() => {
    if (!events.length) return workspaceData?.currentEvent || null;
    if (selectedEventId) {
      const found = events.find((e) => e.id === selectedEventId);
      if (found) return found;
    }
    return workspaceData?.currentEvent || events[0] || null;
  }, [events, selectedEventId, workspaceData]);

  const latestEventId = workspaceData?.currentEvent?.id || events[0]?.id || '';
  const isViewingHistoricalSnapshot = Boolean(
    activeEvent && latestEventId && activeEvent.id !== latestEventId,
  );

  const displayedMemory = useMemo(() => {
    if (isViewingHistoricalSnapshot && activeEvent?.memorySnapshot) {
      return activeEvent.memorySnapshot;
    }
    return workspaceData?.livingMemory || activeEvent?.memorySnapshot || null;
  }, [isViewingHistoricalSnapshot, activeEvent, workspaceData]);

  const activities = useMemo(() => {
    const raw = activeEvent?.activities || [];
    const ACTION_ORDER: Record<string, number> = { A1: 1, A2: 2, A3: 3, A4: 4, A5: 5, A6: 6 };
    return [...raw].sort(
      (a, b) => (ACTION_ORDER[a.actionId] ?? 99) - (ACTION_ORDER[b.actionId] ?? 99),
    );
  }, [activeEvent]);

  const handleUpdateLifecycle = async (
    activityId: string,
    payload: {
      lifecycleStatus?: ActivityLifecycleStatus;
      currentStepIndex?: number;
      draftResponse?: any;
      challengeAnswer?: string;
    },
  ) => {
    await api.patch(`/student/agent/interventions/${activityId}/lifecycle`, payload);
    setWorkspaceData((prev) => {
      if (!prev) return prev;
      const updateEvents = prev.eventHistory.map((ev) => ({
        ...ev,
        activities: ev.activities.map((act) =>
          act.id === activityId
            ? {
              ...act,
              status: payload.lifecycleStatus ?? act.status,
              currentStepIndex: payload.currentStepIndex ?? act.currentStepIndex,
            }
            : act,
        ),
      }));
      const updatedCurrent = prev.currentEvent
        ? {
          ...prev.currentEvent,
          activities: prev.currentEvent.activities.map((act) =>
            act.id === activityId
              ? {
                ...act,
                status: payload.lifecycleStatus ?? act.status,
                currentStepIndex: payload.currentStepIndex ?? act.currentStepIndex,
              }
              : act,
          ),
        }
        : null;
      return {
        ...prev,
        currentEvent: updatedCurrent,
        eventHistory: updateEvents,
      };
    });
    if (payload.challengeAnswer) {
      fetchWorkspace(true);
    }
  };

  const handleSubmitSocratic = async (
    activityId: string,
    questionKey: string,
    questionText: string,
    answerText: string,
  ) => {
    await api.post(`/student/agent/interventions/${activityId}/socratic-answer`, {
      questionKey,
      question: questionText,
      answer: answerText,
      planSummary: activeEvent?.diagnosis?.planSummary || activeEvent?.diagnosis?.rationale,
    });
    await fetchWorkspace(true);
  };

  const handleSubmitQuiz = async (
    activityId: string,
    answers: Array<{ questionId: string; answerIndex: number }>,
  ) => {
    await api.post(`/student/agent/interventions/${activityId}/answer`, {
      answers,
    });
    await fetchWorkspace(true);
  };

  const handleSelectEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setFocusedActionId(null);
    setActiveTab('workspace');
  };

  const completedCount = activities.filter(
    (a) => a.status === 'completed' || a.status === 'answered',
  ).length;
  const deferredDecisions = (activeEvent?.decisions || []).filter((d) => d.status === 'deferred');
  const isAcVerdict =
    activeEvent?.verdict === 'AC' || activeEvent?.verdict === 'ACCEPTED';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-stone-100/95 backdrop-blur-md flex flex-col font-sans overflow-hidden animate-in fade-in duration-200 text-stone-900">
      <header className="px-4 lg:px-6 py-2.5 bg-white border-b border-stone-200 flex items-center justify-between gap-3 shrink-0 shadow-2xs z-20 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 hover:text-stone-900 rounded-xl transition-all flex items-center gap-1.5 text-xs font-extrabold cursor-pointer border-none active:scale-95 shrink-0"
              title="Quay lại bài làm"
            >
              <ArrowLeft className="w-4 h-4 text-stone-600" />
              <span className="hidden sm:inline">Quay lại bài làm</span>
            </button>
          )}

          <div className="h-6 w-px bg-stone-200 hidden sm:block" />

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-black text-stone-900 uppercase tracking-tight m-0 truncate">
                  Không Gian Học Tập & Hướng Dẫn Sư Phạm
                </h2>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-stone-500 font-semibold mt-0.5 flex-wrap">
                {(problemTitle || activeEvent?.problemTitle) && (
                  <span className="inline-flex items-center gap-1 text-stone-700">
                    <BookOpen className="w-3.5 h-3.5 text-stone-400" />
                    <strong>{problemTitle || activeEvent?.problemTitle}</strong>
                  </span>
                )}
                {(activeEvent?.skillTag ||
                  displayedMemory?.skillMastery?.skillTag ||
                  skillTag) && (
                    <>
                      <span className="text-stone-300">·</span>
                      <span className="inline-flex items-center gap-1 text-violet-700">
                        <Layers className="w-3.5 h-3.5 text-violet-500" />
                        {activeEvent?.skillTag ||
                          displayedMemory?.skillMastery?.skillTag ||
                          skillTag}
                      </span>
                    </>
                  )}

                {displayedMemory && (
                  <>
                    <span className="text-stone-300">|</span>
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10.5px] font-extrabold flex items-center gap-1">
                      <span>Thành thạo:</span>
                      <span className="font-mono">{displayedMemory.skillMastery.masteryAfter}%</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border flex items-center gap-1 ${displayedMemory.skillMastery.riskAfter >= 50
                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                    >
                      {displayedMemory.skillMastery.riskAfter >= 50 && (
                        <AlertTriangle className="w-3 h-3 text-rose-600" />
                      )}
                      <span>Rủi ro:</span>
                      <span className="font-mono">{displayedMemory.skillMastery.riskAfter}%</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center p-1 bg-stone-100 rounded-2xl border border-stone-200/90 shadow-inner shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('workspace')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all border-none cursor-pointer flex items-center gap-1.5 ${activeTab === 'workspace'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-stone-600 hover:text-stone-900 bg-transparent'
              }`}
          >
            <span>1. Không gian Học & Tương tác</span>
            {activities.length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${activeTab === 'workspace'
                  ? 'bg-white/20 text-white'
                  : 'bg-stone-200 text-stone-700'
                  }`}
              >
                {completedCount}/{activities.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('memory_strategy')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all border-none cursor-pointer flex items-center gap-1.5 ${activeTab === 'memory_strategy'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-stone-600 hover:text-stone-900 bg-transparent'
              }`}
          >
            <span>2. Hồ sơ Năng lực & Chiến lược AI</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all border-none cursor-pointer flex items-center gap-1.5 ${activeTab === 'history'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-stone-600 hover:text-stone-900 bg-transparent'
              }`}
          >
            <span>3. Nhật ký Sự kiện ({events.length})</span>
          </button>
        </div>
      </header>

      {isViewingHistoricalSnapshot && activeEvent && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="flex items-center gap-2 text-xs text-amber-950 font-bold">
            <History className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Bạn đang xem lại <strong>Sự kiện #{activeEvent.eventIndex}</strong> trong lịch sử nộp bài. Bạn vẫn có thể tiếp tục trả lời các câu hỏi hoặc Quiz chưa hoàn thành của sự kiện này.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleSelectEvent(latestEventId)}
            className="px-3 py-1 rounded-xl bg-amber-900 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer border-none transition"
          >
            Quay về bài nộp mới nhất
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="max-w-[1440px] mx-auto w-full pb-12">
          {loading && !workspaceData ? (
            <div className="py-20 flex flex-col items-center justify-center text-center bg-white rounded-3xl border border-stone-200 shadow-xs">
              <Loader2 className="w-9 h-9 text-indigo-600 animate-spin mb-3" />
              <p className="text-sm font-black text-stone-800 m-0">
                Hệ thống đang chuẩn bị Không gian Học tập cho bạn...
              </p>
              <p className="text-xs text-stone-500 mt-1">
                Đang phân tích kết quả bài nộp và cá nhân hóa lộ trình hướng dẫn
              </p>
            </div>
          ) : !displayedMemory && !activeEvent ? (
            <div className="py-16 px-6 text-center bg-white rounded-3xl border border-stone-200 shadow-xs">
              <BrainCircuit className="w-10 h-10 text-stone-400 mx-auto mb-3" />
              <h3 className="text-sm font-black text-stone-800 m-0">
                Chưa có sự kiện nộp bài nào cho bài toán này
              </h3>
              <p className="text-xs text-stone-500 mt-1.5 max-w-lg mx-auto leading-relaxed">
                Hãy nhấn <strong>Nộp bài (Submit)</strong> ở màn hình viết code để Hệ thống chẩn đoán bài làm và mở không gian hướng dẫn từng bước dành riêng cho bạn.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'workspace' && activeEvent && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-0">
                    <div className="bg-white rounded-3xl border border-stone-200/90 p-5 shadow-xs space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isAcVerdict
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                              }`}
                          >
                            {isAcVerdict ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <ShieldAlert className="w-4 h-4" />
                            )}
                          </span>
                          <div>
                            <span className="text-[10.5px] font-black uppercase tracking-wider text-stone-400 block">
                              Chẩn đoán Sự kiện #{activeEvent.eventIndex}
                            </span>
                            <h3 className="text-xs sm:text-sm font-black text-stone-900 m-0">
                              Kết quả: {activeEvent.verdict} ({activeEvent.passedCases}/
                              {activeEvent.totalCases} tests)
                            </h3>
                          </div>
                        </div>

                        {(activeEvent.comparativeAnalysis?.errorSignature || activeEvent.diagnosis.primaryIssueKey) && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-mono text-[10.5px] font-bold">
                            {activeEvent.comparativeAnalysis?.errorSignature || activeEvent.diagnosis.primaryIssueKey}
                          </span>
                        )}
                      </div>

                      {activeEvent.comparativeAnalysis && (
                        <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-2 rounded-2xl bg-stone-50 border border-stone-200/80 text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded-md font-black ${isAcVerdict
                              ? 'bg-emerald-100 text-emerald-800'
                              : activeEvent.comparativeAnalysis.isRepeatedError
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-blue-100 text-blue-800'
                              }`}
                          >
                            {isAcVerdict
                              ? 'ĐÃ VƯỢT QUA BỘ TEST (AC)'
                              : activeEvent.comparativeAnalysis.isRepeatedError
                                ? `LỖI LẶP LẠI LẦN #${activeEvent.comparativeAnalysis.occurrenceIndex}`
                                : 'LỖI MỚI LẦN ĐẦU'}
                          </span>
                          <span className="text-stone-600 font-bold">
                            ΔM: {activeEvent.comparativeAnalysis.masteryDelta >= 0 ? '+' : ''}
                            {activeEvent.comparativeAnalysis.masteryDelta}% · ΔR:{' '}
                            {activeEvent.comparativeAnalysis.riskDelta >= 0 ? '+' : ''}
                            {activeEvent.comparativeAnalysis.riskDelta}%
                          </span>
                        </div>
                      )}

                      <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200/80 text-xs text-stone-800 leading-relaxed font-medium space-y-1.5">
                        <div>
                          {activeEvent.diagnosis.summary ||
                            activeEvent.comparativeAnalysis?.codeAnalysis?.primaryErrorDetail ||
                            'Đã ghi nhận trạng thái sự kiện nộp bài.'}
                        </div>
                        {activeEvent.comparativeAnalysis?.previousEventIndex &&
                          activeEvent.comparativeAnalysis?.previousInterventionSummary && (
                            <div className="pt-1.5 border-t border-stone-200/70 text-[11px] text-slate-700">
                              <strong>Đối chiếu phiên liền trước (#{activeEvent.comparativeAnalysis.previousEventIndex}):</strong>{' '}
                              {activeEvent.comparativeAnalysis.previousInterventionSummary}
                            </div>
                          )}
                        {activeEvent.comparativeAnalysis?.codeAnalysis?.secondaryPotentialRisks?.[0] && !isAcVerdict && (
                          <div className="pt-1.5 border-t border-stone-200/70 text-[11px] text-amber-900">
                            <strong>Lưu ý nguy cơ tiềm ẩn:</strong>{' '}
                            {activeEvent.comparativeAnalysis.codeAnalysis.secondaryPotentialRisks[0]}
                          </div>
                        )}
                      </div>

                      {(activeEvent.diagnosis.codeLocationSnippet || activeEvent.submittedCode) && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-stone-600">
                            <span className="flex items-center gap-1.5">
                              <Code2 className="w-3.5 h-3.5 text-stone-500" />
                              <span>Mã nguồn ghi nhận ở lần nộp #{activeEvent.eventIndex}:</span>
                            </span>
                            {activeEvent.comparativeAnalysis?.codeAnalysis?.lineRangeLabel && (
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-mono text-[10px]">
                                {activeEvent.comparativeAnalysis.codeAnalysis.lineRangeLabel}
                              </span>
                            )}
                          </div>
                          <div className="rounded-xl overflow-hidden border border-stone-200/90 bg-stone-100/90 shadow-2xs">
                            <pre className="p-3 text-stone-800 font-mono text-[11.5px] overflow-x-auto max-h-44 leading-relaxed m-0 font-medium bg-stone-50/70 select-text">
                              <code>
                                {(activeEvent.diagnosis.codeLocationSnippet || activeEvent.submittedCode || '').replace(/\\n/g, '\n')}
                              </code>
                            </pre>
                          </div>
                        </div>
                      )}

                      {activeEvent.diagnosis.goal && (
                        <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex items-start gap-2.5">
                          <Target className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          <div className="text-xs text-emerald-950 leading-relaxed">
                            <span className="font-black uppercase tracking-wide block text-[10.5px] text-emerald-800">
                              Mục tiêu bước tiếp theo:
                            </span>
                            <span className="font-bold">{activeEvent.diagnosis.goal}</span>
                          </div>
                        </div>
                      )}

                      {workspaceData?.skillNavigation &&
                        workspaceData.skillNavigation.recommendedProblems.length > 0 && (
                          <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10.5px] font-black uppercase tracking-wider text-indigo-900">
                                {isAcVerdict
                                  ? 'Đã AC ➔ Luyện tiếp để nâng Thành thạo ≥ 70%:'
                                  : 'Bài tập tương đồng cùng nền tảng tư duy:'}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-black">
                                {workspaceData.skillNavigation.recommendedProblems[0].similarityScore}% tương đồng
                              </span>
                            </div>
                            <div className="text-xs font-black text-stone-900">
                              {workspaceData.skillNavigation.recommendedProblems[0].title}
                            </div>
                            <p className="text-[11px] text-stone-600 leading-snug m-0">
                              {workspaceData.skillNavigation.recommendedProblems[0].relationshipLabel} ·{' '}
                              {workspaceData.skillNavigation.recommendedProblems[0].expectedMasteryGain}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                const nextId = workspaceData.skillNavigation?.recommendedProblems?.[0]?.id;
                                if (nextId) {
                                  window.location.href = groupId
                                    ? `/practice/${nextId}?fromGroup=true&groupId=${groupId}`
                                    : `/practice/${nextId}`;
                                }
                              }}
                              className="w-full py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 border-none cursor-pointer transition"
                            >
                              <span>Chuyển sang luyện bài tương đồng này</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                    </div>

                    <div className="bg-white rounded-3xl border border-stone-200/90 p-5 shadow-xs space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-indigo-600" />
                          Lộ trình hỗ trợ đang mở ({activities.length})
                        </span>
                        {focusedActionId && (
                          <button
                            type="button"
                            onClick={() => setFocusedActionId(null)}
                            className="text-[11px] font-bold text-indigo-600 hover:underline bg-transparent border-none cursor-pointer"
                          >
                            Hiện tất cả
                          </button>
                        )}
                      </div>

                      <div className="space-y-2">
                        {activities.map((act) => {
                          const isDone =
                            act.status === 'completed' || act.status === 'answered';
                          const isFocused = focusedActionId === act.actionId;
                          return (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() =>
                                setFocusedActionId(isFocused ? null : act.actionId)
                              }
                              className={`w-full text-left p-3 rounded-2xl border transition flex items-center justify-between gap-2.5 cursor-pointer ${isFocused
                                ? 'bg-indigo-50/90 border-indigo-400 shadow-2xs'
                                : isDone
                                  ? 'bg-emerald-50/40 border-emerald-200 hover:bg-emerald-50/70'
                                  : 'bg-stone-50/70 border-stone-200/90 hover:bg-stone-100/80'
                                }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-7 h-7 rounded-xl font-mono text-xs font-black flex items-center justify-center shrink-0 ${isDone
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-indigo-600 text-white'
                                    }`}
                                >
                                  {act.actionId}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-stone-900 truncate">
                                    {act.title}
                                  </div>
                                  <div className="text-[11px] text-stone-500 truncate">
                                    {act.progressSummary}
                                  </div>
                                </div>
                              </div>

                              {isDone ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <ArrowRight className="w-4 h-4 text-stone-400 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {deferredDecisions.length > 0 && (
                        <div className="pt-3 border-t border-stone-100 space-y-1.5">
                          <span className="text-[10.5px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Bước tiếp theo sẽ mở khi cần ({deferredDecisions.length}):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {deferredDecisions.map((d) => (
                              <span
                                key={d.actionId}
                                className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-bold"
                                title={d.reason}
                              >
                                {d.actionId}: {d.title}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setActiveTab('memory_strategy')}
                        className="w-full mt-1 py-2 px-3 rounded-xl bg-stone-100 hover:bg-indigo-50 text-stone-700 hover:text-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 transition border-none cursor-pointer"
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>Xem Hồ sơ Năng lực & Ma trận A1–A6 chi tiết →</span>
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-8">
                    <LearningInteractionWorkspace
                      event={activeEvent}
                      focusedActionId={focusedActionId}
                      onSelectActionFilter={setFocusedActionId}
                      onUpdateLifecycle={handleUpdateLifecycle}
                      onSubmitSocratic={handleSubmitSocratic}
                      onSubmitQuiz={handleSubmitQuiz}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'memory_strategy' && (
                <div className="space-y-5">
                  {displayedMemory && (
                    <AgentExecutiveDashboard
                      analyticsDashboard={workspaceData?.analyticsDashboard}
                      skillNavigation={workspaceData?.skillNavigation}
                      livingMemory={displayedMemory}
                      selectedEvent={activeEvent}
                      events={events}
                      groupId={groupId}
                      problemTitle={problemTitle}
                      latestVerdict={latestVerdict}
                      onSelectEvent={(evId) => {
                        setSelectedEventId(evId);
                        setFocusedActionId(null);
                      }}
                      onOpenTab1Activity={(actionId) => {
                        if (actionId) setFocusedActionId(actionId);
                        setActiveTab('workspace');
                      }}
                    />
                  )}
                </div>
              )}

              {activeTab === 'history' && (
                <LearningActivityHistory
                  events={events}
                  selectedEventId={activeEvent?.id || latestEventId}
                  onSelectEvent={handleSelectEvent}
                />
              )}
            </>
          )}
        </div>
      </div>

      {workspaceData?.skillNavigation?.weakSkillReminders &&
        workspaceData.skillNavigation.weakSkillReminders.length > 0 &&
        workspaceData.skillNavigation.weakSkillReminders[0].skillTag !== dismissedWeakSkillTag && (
          <div className="fixed bottom-5 left-5 z-[130] w-[340px] sm:w-[380px] bg-white rounded-2xl border border-amber-300 shadow-2xl p-4 text-stone-900 animate-in slide-in-from-bottom-5 duration-300">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-black uppercase tracking-wider text-amber-900">
                  Thông báo nhắc nhở
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDismissedWeakSkillTag(
                    workspaceData.skillNavigation?.weakSkillReminders?.[0]?.skillTag || 'dismissed',
                  )
                }
                className="text-stone-400 hover:text-stone-600 p-1 rounded-lg hover:bg-stone-100 cursor-pointer border-none bg-transparent transition"
                title="Đóng nhắc nhở"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-2.5 space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                <div className="flex items-baseline gap-1 text-[11.5px]">
                  <span className="text-stone-500 font-bold shrink-0">Cần củng cố:</span>
                  <span className="font-black text-amber-950 truncate">
                    {workspaceData.skillNavigation.weakSkillReminders[0].skillTag}
                  </span>
                </div>

                <div className="text-[11px] text-stone-600 font-medium">
                  Độ thành thạo thấp (<strong className="text-rose-700 font-mono font-bold">{workspaceData.skillNavigation.weakSkillReminders[0].masteryScore}%</strong>), rủi ro lặp lại lỗi (<strong className="text-rose-700 font-mono font-bold">{workspaceData.skillNavigation.weakSkillReminders[0].riskScore}%</strong>)
                </div>

                <div className="flex items-baseline gap-1 text-[11.5px] pt-1 border-t border-amber-200/50">
                  <span className="text-stone-500 font-bold shrink-0">Bài luyện tập:</span>
                  <span className="font-extrabold text-indigo-700 truncate">
                    {workspaceData.skillNavigation.weakSkillReminders[0].recommendedProblemTitle}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-end gap-2 pt-1 border-t border-stone-100">
              <button
                type="button"
                onClick={() =>
                  setDismissedWeakSkillTag(
                    workspaceData.skillNavigation?.weakSkillReminders?.[0]?.skillTag || 'dismissed',
                  )
                }
                className="px-2.5 py-1.5 rounded-xl text-stone-500 hover:text-stone-800 text-[11px] font-bold bg-stone-100 hover:bg-stone-200 cursor-pointer border-none transition"
              >
                Để sau
              </button>
              <button
                type="button"
                onClick={() => {
                  const recId =
                    workspaceData.skillNavigation?.weakSkillReminders?.[0]?.recommendedProblemId;
                  if (recId) {
                    window.location.href = groupId
                      ? `/practice/${recId}?fromGroup=true&groupId=${groupId}`
                      : `/practice/${recId}`;
                  }
                }}
                className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer border-none transition flex items-center gap-1 shadow-sm"
              >
                <span>Luyện bài này</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
    </div>
  );
};

export default AgentWorkspaceDrawer;
