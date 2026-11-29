import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, XCircle, AlertTriangle, Clock, HardDrive, Sparkles, ThumbsUp, AlertCircle, Compass, ChevronRight, Loader2 } from 'lucide-react';
import { StructuredFeedbackView } from './StructuredFeedbackView';
import { GameTutorOverlay } from './GameTutorOverlay';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../../services/api';

interface SubmissionResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  submission: any;
  isGroupContext?: boolean;
  groupId?: string;
  problem?: any;
  onOpenAiHint?: () => void;
  studentCode?: string;
  onHighlightLineInEditor?: (line: number) => void;
  defaultGameTutorMode?: boolean;
  onToggleGameTutorMode?: (isTutor: boolean) => void;
  onOpenScaffolding?: () => void;
  onOpenGroupAgent?: () => void;
  toolConfigs?: {
    scaffoldingAgent?: boolean;
    pedagogicalFeedback?: boolean;
    submissionFeedback?: boolean;
    remedialProblems?: boolean;
    diagnosticDossier?: boolean;
    aiChatbot?: boolean;
  };
}

export const SubmissionResultModal: React.FC<SubmissionResultModalProps> = ({
  isOpen,
  onClose,
  submission,
  isGroupContext,
  groupId,
  problem,
  onOpenAiHint,
  studentCode = '',
  onHighlightLineInEditor,
  defaultGameTutorMode = true,
  onToggleGameTutorMode,
  onOpenScaffolding,
  onOpenGroupAgent,
  toolConfigs,
}) => {
  const isFeedbackEnabled = (toolConfigs?.pedagogicalFeedback !== undefined ? toolConfigs.pedagogicalFeedback : toolConfigs?.submissionFeedback) !== false;
  const navigate = useNavigate();
  const location = useLocation();
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [unmetPrereqs, setUnmetPrereqs] = useState<any[]>([]);
  const [matchedTopicName, setMatchedTopicName] = useState('');
  const [learningInsights, setLearningInsights] = useState<any[]>([]);
  const [isGameTutorMode, setIsGameTutorMode] = useState(defaultGameTutorMode);

  const searchParams = new URLSearchParams(location.search);
  const isFromGroup = Boolean(
    isGroupContext ||
    searchParams.get('fromGroup') === 'true' ||
    searchParams.get('groupId') ||
    location.state?.fromGroup === true
  );

  const handleSetGameTutorMode = (tutor: boolean) => {
    setIsGameTutorMode(tutor);
    if (onToggleGameTutorMode) {
      onToggleGameTutorMode(tutor);
    }
  };

  useEffect(() => {
    if (isOpen) {
      handleSetGameTutorMode(defaultGameTutorMode);
    }
  }, [isOpen, defaultGameTutorMode]);

  useEffect(() => {
    if (isOpen && submission) {
      setLoadingRecs(true);
      api.get(`/problems/recommendations?t=${Date.now()}`)
        .then((res) => {
          if (res.data && res.data.recommendations) {
            setRecommendations(res.data.recommendations.slice(0, 3));
          }
          if (res.data && res.data.insights) {
            setLearningInsights(res.data.insights);
          }
          if (res.data && res.data.topics) {
            const userTopics = res.data.topics || [];
            const category = (submission.problem?.category || submission.category || '').toLowerCase();
            const title = (submission.problem?.title || submission.title || '').toLowerCase();
            let matchedTopic: any = null;

            for (const t of userTopics) {
              const name = t.name.toLowerCase();
              if (category.includes(name) || name.includes(category) || title.includes(name)) {
                matchedTopic = t;
                break;
              }
            }

            if (!matchedTopic) {
              if (title.includes('mảng') || title.includes('dãy') || title.includes('array')) matchedTopic = userTopics.find((t: any) => t.id === 'arrays');
              else if (title.includes('toán') || title.includes('số học') || title.includes('prime')) matchedTopic = userTopics.find((t: any) => t.id === 'math');
              else if (title.includes('sắp xếp') || title.includes('sort')) matchedTopic = userTopics.find((t: any) => t.id === 'sorting');
              else if (title.includes('đệ quy') || title.includes('quy hoạch động') || title.includes('dp')) matchedTopic = userTopics.find((t: any) => t.id === 'dp');
              else if (title.includes('nhị phân') || title.includes('binary')) matchedTopic = userTopics.find((t: any) => t.id === 'binary_search');
              else matchedTopic = userTopics.find((t: any) => t.id === 'arrays');
            }

            if (matchedTopic) {
              setMatchedTopicName(matchedTopic.name);
              const unmet = [];
              if (matchedTopic.prerequisites) {
                for (const pre of matchedTopic.prerequisites) {
                  const preRec = userTopics.find((t: any) => t.id === pre.topicId);
                  if (preRec) {
                    const effectiveMastery = preRec.mastery * preRec.confidence;
                    if (effectiveMastery < pre.minMastery) {
                      unmet.push({
                        topicId: pre.topicId,
                        name: preRec.name,
                        currentMastery: Math.round(effectiveMastery * 100),
                        requiredMastery: Math.round(pre.minMastery * 100),
                      });
                    }
                  }
                }
              }
              setUnmetPrereqs(unmet);
            }
          }
        })
        .catch((err) => {
          console.error('Failed to load recommended problems in modal:', err);
        })
        .finally(() => {
          setLoadingRecs(false);
        });
    }
  }, [isOpen, submission]);

  if (!isOpen || !submission) return null;

  const result = submission.result;
  const score = result?.score !== undefined ? result.score : 0;
  const rawVerdict = result?.verdict || 'PENDING';

  let cleanSubmission = submission;
  let aiFeedback: { overview?: string; strengths?: string[]; improvements?: string[] } | null = null;

  if (result?.detailedLogs) {
    const parts = result.detailedLogs.split('=== AI_FEEDBACK ===');
    const cleanLogs = parts[0].trim();
    const aiFeedbackPart = parts[1]?.trim();

    if (aiFeedbackPart) {
      try {
        let cleaned = aiFeedbackPart;
        if (cleaned.startsWith('```')) {
          cleaned = cleaned.replace(/^```(json)?\n?/, '');
          cleaned = cleaned.replace(/\n?```$/, '');
        }
        aiFeedback = JSON.parse(cleaned);
      } catch (err) {
        console.error('Failed to parse AI feedback JSON:', err);
        aiFeedback = { overview: aiFeedbackPart };
      }
    }

    cleanSubmission = {
      ...submission,
      result: {
        ...submission.result,
        detailedLogs: cleanLogs
      }
    };
  }

  const getNormalizedVerdict = (v: string, success: boolean, scoreValue: number): string => {
    if (success || scoreValue === 100) return 'AC';
    if (!v) return 'PENDING';
    const upper = v.toUpperCase().trim();
    if (upper === 'AC' || upper === 'ACCEPTED' || upper.includes('CHẤP NHẬN') || upper.includes('ĐÚNG')) return 'AC';
    if (upper === 'WA' || upper === 'WRONG ANSWER' || upper === 'WRONG_ANSWER' || upper.includes('SAI')) return 'WA';
    if (upper === 'TLE' || upper === 'TIME LIMIT EXCEEDED' || upper === 'TIME_LIMIT_EXCEEDED' || upper.includes('QUÁ THỜI GIAN')) return 'TLE';
    if (upper === 'MLE' || upper === 'MEMORY LIMIT EXCEEDED' || upper === 'MEMORY_LIMIT_EXCEEDED' || upper.includes('QUÁ BỘ NHỚ')) return 'MLE';
    if (upper === 'CE' || upper === 'COMPILE ERROR' || upper === 'COMPILATION ERROR' || upper === 'COMPILE_ERROR' || upper.includes('BIÊN DỊCH')) return 'CE';
    if (upper === 'RE' || upper === 'RUNTIME ERROR' || upper === 'RUNTIME_ERROR' || upper.includes('THỰC THI')) return 'RE';
    return upper;
  };

  const verdict = getNormalizedVerdict(rawVerdict, !!result?.success, score);

  const getVerdictConfig = (v: string) => {
    switch (v) {
      case 'AC':
        return {
          title: 'ACCEPTED (Chấp nhận)',
          textClass: 'text-emerald-700',
          scoreTextClass: 'text-emerald-600',
          icon: <CheckCircle2 className="w-14 h-14 text-emerald-500 animate-bounce" />,
        };
      case 'WA':
        return {
          title: 'WRONG ANSWER (Kết quả sai)',
          textClass: 'text-red-700',
          scoreTextClass: 'text-red-600',
          icon: <XCircle className="w-14 h-14 text-red-500 animate-shake" />,
        };
      case 'TLE':
        return {
          title: 'TIME LIMIT EXCEEDED (Quá thời gian)',
          textClass: 'text-amber-700',
          scoreTextClass: 'text-amber-600',
          icon: <Clock className="w-14 h-14 text-amber-500 animate-pulse" />,
        };
      case 'MLE':
        return {
          title: 'MEMORY LIMIT EXCEEDED (Quá bộ nhớ)',
          textClass: 'text-purple-700',
          scoreTextClass: 'text-purple-600',
          icon: <HardDrive className="w-14 h-14 text-purple-500" />,
        };
      case 'CE':
        return {
          title: 'COMPILE ERROR (Lỗi biên dịch)',
          textClass: 'text-orange-700',
          scoreTextClass: 'text-orange-600',
          icon: <AlertTriangle className="w-14 h-14 text-orange-500" />,
        };
      case 'RE':
        return {
          title: 'RUNTIME ERROR (Lỗi thời gian chạy)',
          textClass: 'text-red-700',
          scoreTextClass: 'text-red-600',
          icon: <AlertTriangle className="w-14 h-14 text-red-500" />,
        };
      default:
        return {
          title: 'HỆ THỐNG GẶP LỖI',
          textClass: 'text-stone-700',
          scoreTextClass: 'text-stone-600',
          icon: <AlertTriangle className="w-14 h-14 text-stone-400" />,
        };
    }
  };

  const config = getVerdictConfig(verdict);

  const lang = (submission.language || '').toLowerCase();
  const problemType = (submission.problem?.problemType || '').toUpperCase();
  const isAiGraded =
    problemType === 'WEB_FRONTEND' ||
    ['html', 'css', 'web_fe', 'html_css_js', 'frontend'].includes(lang);

  if (isGameTutorMode && isFeedbackEnabled) {
    return (
      <GameTutorOverlay
        isOpen={isOpen}
        onClose={onClose}
        submission={submission}
        studentCode={studentCode}
        language={submission.language}
        problemTitle={submission.problem?.title || submission.title}
        onSwitchToFullModal={() => handleSetGameTutorMode(false)}
        onHighlightLineInEditor={onHighlightLineInEditor}
        onOpenScaffolding={toolConfigs?.scaffoldingAgent !== false ? onOpenScaffolding : undefined}
        onOpenGroupAgent={onOpenGroupAgent}
        isGroupContext={isFromGroup}
        groupId={groupId || searchParams.get('groupId') || undefined}
        problem={problem || submission.problem}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          75% { transform: translateX(4px); }
        }
        .animate-shake {
          animation: shake 0.3s ease-in-out 2;
        }
      `}</style>
      
      <div 
        className="w-full max-w-2xl border border-stone-200 rounded-2xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in zoom-in-95 duration-200 text-left student-theme"
        style={{
          background: 'linear-gradient(160deg, #f7f3eb 0%, #faedf5 35%, #e8f0fe 70%, #e9f7ee 100%)'
        }}
      >
        <div className="relative p-6 border-b border-stone-200/50 flex flex-col items-center text-center space-y-4 bg-white/40 backdrop-blur-md">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 hover:bg-stone-200/50 rounded-lg text-stone-450 hover:text-stone-700 transition-colors border-none cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative flex items-center justify-center">
            {config.icon}
          </div>

          <div className="space-y-1">
            <h2 className={`text-lg font-black tracking-wide uppercase ${config.textClass}`}>
              {config.title}
            </h2>
            <p className="text-xs text-stone-500 font-semibold font-mono uppercase">
              Ngôn ngữ: {submission.language?.toUpperCase()} • {new Date(submission.createdAt).toLocaleTimeString()}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-baseline gap-1 bg-white/80 border border-stone-200/80 px-5 py-2 rounded-2xl shadow-sm">
              <span className={`text-2xl font-black ${config.scoreTextClass}`}>{score}</span>
              <span className="text-xs font-bold text-stone-400">/ 100 điểm</span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white/50 backdrop-blur-sm">
          {result ? (
            <StructuredFeedbackView submission={cleanSubmission} />
          ) : (
            <div className="flex items-center justify-center py-10 text-stone-500 font-semibold">
              Đang lấy thông tin chi tiết chấm bài...
            </div>
          )}

          {!isAiGraded && aiFeedback && isFeedbackEnabled && (
            <div className="border border-purple-200/85 rounded-2xl bg-gradient-to-br from-purple-50/50 via-white/80 to-orange-50/40 shadow-sm overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="px-4 py-3 bg-gradient-to-r from-purple-600 to-orange-500 flex items-center gap-2 text-white">
                <Sparkles className="w-4.5 h-4.5 animate-pulse text-yellow-300 fill-yellow-300" />
                <span className="font-extrabold text-[11px] uppercase tracking-wider">AI Mentor Nhận xét & Phân tích</span>
              </div>

              <div className="p-4.5 space-y-4">
                {aiFeedback.overview && (
                  <div className="bg-purple-50/40 border border-purple-100 p-3 rounded-xl">
                    <p className="text-stone-800 text-[11.5px] leading-relaxed font-semibold italic text-left">
                      "{aiFeedback.overview}"
                    </p>
                  </div>
                )}

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2 text-left">
                    <div className="flex items-center gap-1.5 text-emerald-700 font-extrabold text-[10.5px] uppercase tracking-wider">
                      <ThumbsUp className="w-3.5 h-3.5 fill-emerald-100" />
                      <span>Điểm mạnh</span>
                    </div>
                    {aiFeedback.strengths && aiFeedback.strengths.length > 0 ? (
                      <ul className="space-y-1.5">
                        {aiFeedback.strengths.map((str, idx) => (
                          <li key={idx} className="flex items-start gap-1.5 text-[11px] text-stone-700 leading-relaxed font-medium">
                            <span className="text-emerald-500 text-xs shrink-0 mt-0.5">✓</span>
                            <span>{str}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-stone-400 italic">Không có ghi nhận cụ thể.</p>
                    )}
                  </div>

                  <div className="space-y-2 text-left">
                    <div className="flex items-center gap-1.5 text-amber-700 font-extrabold text-[10.5px] uppercase tracking-wider">
                      <AlertCircle className="w-3.5 h-3.5 fill-amber-100" />
                      <span>Cần cải thiện</span>
                    </div>
                    {aiFeedback.improvements && aiFeedback.improvements.length > 0 ? (
                      <ul className="space-y-1.5">
                        {aiFeedback.improvements.map((imp, idx) => (
                          <li key={idx} className="flex items-start gap-1.5 text-[11px] text-stone-700 leading-relaxed font-medium">
                            <span className="text-amber-500 text-xs shrink-0 mt-0.5">⚠</span>
                            <span>{imp}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-stone-400 italic">Không có đề xuất cải thiện nào.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {isFeedbackEnabled && score < 100 && learningInsights.length > 0 && (
            <div className="space-y-3">
              {learningInsights.map((insight: any, index: number) => {
                if (insight.type === 'struggling' || insight.type === 'foundation_gap') {
                  return (
                    <div 
                      key={`modal-insight-${index}`}
                      className="border border-orange-200 bg-gradient-to-br from-orange-50/40 via-white to-red-50/20 p-4 rounded-2xl shadow-sm text-left flex items-start gap-3 animate-in fade-in duration-300"
                    >
                      <div className="w-8 h-8 rounded-lg bg-orange-100/80 border border-orange-200 flex items-center justify-center text-orange-650 shrink-0 mt-0.5 animate-pulse">
                        <AlertCircle className="w-4.5 h-4.5" />
                      </div>
                      <div className="space-y-1 flex-1">
                        <h4 className="font-extrabold text-[12px] text-orange-950 uppercase tracking-wider flex items-center gap-1.5">
                          <span>{insight.title}</span>
                          <span className="text-[8.5px] font-bold text-orange-600 bg-orange-100 px-1.5 py-0.5 rounded-full uppercase">Cảnh báo</span>
                        </h4>
                        <p className="text-[11.5px] text-stone-750 font-semibold leading-relaxed">
                          {insight.message}
                        </p>
                      </div>
                    </div>
                  );
                }
                return null;
              })}
            </div>
          )}

          {!isFromGroup && score < 100 && unmetPrereqs.length > 0 && (
            <div className="border border-amber-250 bg-amber-50/60 rounded-2xl shadow-sm overflow-hidden text-left p-4.5 space-y-2 animate-in fade-in duration-300">
              <div className="flex items-center gap-1.5 text-amber-700 font-extrabold text-[10px] uppercase tracking-wider">
                <AlertTriangle className="w-4.5 h-4.5 text-amber-500 animate-bounce" />
                <span>Cảnh báo tiên quyết học tập</span>
              </div>
              <p className="text-[11.5px] text-amber-950 font-semibold leading-relaxed">
                Bạn đã thử sức bài toán thuộc chủ đề <strong className="text-orange-600">"{matchedTopicName}"</strong> nhưng chưa đạt điểm số tối đa. Hệ thống nhận định bạn cần bổ sung nền tảng kiến thức ở các chủ đề tiên quyết sau:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-[11px] text-amber-900 font-medium">
                {unmetPrereqs.map((pre, idx) => (
                  <li key={idx}>
                    <strong>{pre.name}</strong> (Mức thành thạo hiệu dụng hiện tại của bạn: <span className="text-red-655 font-bold">{pre.currentMastery}%</span> / Yêu cầu: <span className="text-emerald-700 font-bold">{pre.requiredMastery}%</span>)
                  </li>
                ))}
              </ul>
              <p className="text-[10.5px] text-amber-800 font-bold leading-normal mt-1.5">
                👉 Lời khuyên: Hãy ôn tập và hoàn thành các bài tập tiên quyết (gợi ý bên dưới) trước khi giải lại bài toán này.
              </p>
            </div>
          )}

          {toolConfigs?.remedialProblems !== false && !isFromGroup && (
            <div className="border border-stone-200/80 rounded-2xl bg-white/70 shadow-sm overflow-hidden p-4.5 space-y-3.5 text-left">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-stone-800 font-extrabold text-[11px] uppercase tracking-wider">
                  <Compass className="w-4 h-4 text-orange-500 animate-pulse" />
                  <span>Đề xuất lộ trình học thích ứng</span>
                </div>
                <span className="text-[9px] font-bold text-stone-400 bg-stone-100 px-2 py-0.5 rounded-full uppercase">Cá nhân hóa</span>
              </div>

              {loadingRecs ? (
                <div className="flex flex-col items-center justify-center py-6 space-y-2">
                  <Loader2 className="w-5 h-5 animate-spin text-orange-500" />
                  <span className="text-[10px] text-stone-500 font-medium font-sans">Đang gợi ý bài tập tối ưu...</span>
                </div>
              ) : recommendations.length > 0 ? (
                <div className="space-y-2.5">
                  {recommendations.map((prob) => (
                    <div 
                      key={prob.id}
                      className="group relative flex items-center justify-between gap-3 p-3 bg-white hover:bg-orange-50/20 border border-stone-200/70 hover:border-orange-200 rounded-xl transition-all duration-300 hover:-translate-y-0.5 hover:shadow-sm"
                    >
                      <div className="space-y-1 select-none flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-[12px] text-stone-855 group-hover:text-orange-600 transition-colors">
                            {prob.title}
                          </span>
                          <span className="text-[9px] font-bold px-2 py-0.5 bg-stone-100 text-stone-600 rounded-md">
                            {prob.category}
                          </span>
                        </div>
                        <p className="text-[10px] text-stone-500 leading-normal font-medium max-w-[85%]">
                          {prob.reason || 'Dựa trên phân tích kỹ năng và hành vi của bạn.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-[10.5px] font-extrabold text-orange-500 bg-orange-50 px-2.5 py-1 rounded-lg">
                          {prob.points} điểm
                        </span>
                        <button
                          onClick={() => {
                            onClose();
                            navigate(`/subject-practice/${prob.id}`);
                          }}
                          className="px-3 py-1.5 bg-stone-900 hover:bg-orange-500 text-white rounded-lg text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition-all duration-200 group-hover:scale-105 active:scale-95 border-none"
                        >
                          Làm ngay
                          <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 bg-stone-50 border border-stone-150 rounded-xl text-center">
                  <p className="text-[11px] text-stone-550 font-medium">Hệ thống đang tích lũy thêm dữ liệu luyện tập để tạo đề xuất thích ứng phù hợp cho bạn.</p>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5 border-t border-stone-200/60 pt-4">
            <p className="text-[10px] text-stone-500 uppercase font-bold tracking-wider">Mã nguồn đã nộp:</p>
            <pre className="p-3 bg-white/60 border border-stone-200 rounded-xl text-stone-850 overflow-x-auto whitespace-pre font-mono text-[11px] leading-relaxed max-h-44">
              {submission.code}
            </pre>
          </div>
        </div>

        <div className="p-4 border-t border-stone-200/50 bg-white/60 backdrop-blur-md flex justify-end gap-3 select-none flex-shrink-0">
          {isFeedbackEnabled && onOpenAiHint && (
            <button
              onClick={() => {
                onOpenAiHint();
                onClose();
              }}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 shadow-md border-none"
            >
              <Sparkles className="w-3.5 h-3.5 text-yellow-300 animate-pulse" />
              <span>🤖 Nhờ AI Gợi Ý (AI Hint)</span>
            </button>
          )}

          {isFeedbackEnabled && (
            <button
              type="button"
              onClick={() => handleSetGameTutorMode(true)}
              className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold text-xs cursor-pointer shadow-md shadow-orange-500/20 transition-all active:scale-95 border-none"
            >
              Hướng dẫn chi tiết
            </button>
          )}

          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold text-xs cursor-pointer shadow-md shadow-orange-500/20 transition-all active:scale-95 border-none"
          >
            ĐÓNG CỬA SỔ
          </button>
        </div>
      </div>
    </div>
  );
};

