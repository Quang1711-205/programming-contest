import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useContestStore } from '../../stores/contestStore';
import { 
  Play, Send, History, Terminal, ChevronDown, ChevronUp, 
  Clock, Activity, Loader2, Check, X
} from 'lucide-react';
import { StructuredFeedbackView } from './StructuredFeedbackView';

interface ConsoleTabsProps {
  problemId: string;
  code: string;
  language: string;
  readOnly: boolean;
  workspaceLayout?: 'split' | 'expand-editor' | 'expand-console';
}

export const ConsoleTabs: React.FC<ConsoleTabsProps> = ({
  problemId,
  code,
  language,
  readOnly,
  workspaceLayout,
}) => {
  const {
    isCompiling,
    isSubmitting,
    compileResult,
    submissions,
    submitCode,
    compileCode,
    fetchSubmissions,
  } = useContestStore();

  const [activeTab, setActiveTab] = useState<'console' | 'submissions'>('console');
  const [customInput, setCustomInput] = useState('');
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);
  const [pendingSubmissionId, setPendingSubmissionId] = useState<string | null>(null);
  const [toastConfig, setToastConfig] = useState<{
    show: boolean;
    state: 'entering' | 'visible' | 'exiting' | 'hidden';
    type: 'success' | 'error';
    text: string;
  }>({
    show: false,
    state: 'hidden',
    type: 'success',
    text: '',
  });
  const [submitResult, setSubmitResult] = useState<any | null>(null);
  const [outputView, setOutputView] = useState<'compile' | 'submission' | 'none'>('none');

  useEffect(() => {
    setPendingSubmissionId(null);
    setSubmitResult(null);
    setOutputView('none');
    fetchSubmissions();
  }, [problemId, fetchSubmissions]);

  const triggerCompletion = useCallback((pendingSub: any) => {
    if (!pendingSubmissionId) return;
    setPendingSubmissionId(null);
    setExpandedSubId(pendingSub.id);
    setSubmitResult(pendingSub);
    setOutputView('submission');

    const isAc = pendingSub.result?.success || pendingSub.result?.verdict === 'AC' || pendingSub.result?.score === 100;
    const verdictCode = pendingSub.result?.verdict || (pendingSub.result?.success ? 'AC' : 'FAILED');

    const toastType = isAc ? 'success' : 'error';
    const toastText = isAc 
      ? 'Kết quả chấm: AC' 
      : `Kết quả chấm: ${verdictCode}. Vui lòng kiểm tra lại !`;

    setToastConfig({
      show: true,
      state: 'entering',
      type: toastType,
      text: toastText,
    });

    setTimeout(() => {
      setToastConfig(prev => ({ ...prev, state: 'visible' }));
    }, 50);

    setTimeout(() => {
      setToastConfig(prev => ({ ...prev, state: 'exiting' }));
    }, 3000);

    setTimeout(() => {
      setToastConfig(prev => ({ ...prev, show: false, state: 'hidden' }));
    }, 3400);

    if (!isAc) {
      setActiveTab('console');
    }
  }, [pendingSubmissionId]);

  useEffect(() => {
    if (pendingSubmissionId) {
      const pendingSub = submissions.find(s => s.id === pendingSubmissionId);
      if (pendingSub && (pendingSub.status === 'COMPLETED' || pendingSub.status === 'FAILED')) {
        triggerCompletion(pendingSub);
      }
    }
  }, [submissions, pendingSubmissionId, triggerCompletion]);

  useEffect(() => {
    if (!pendingSubmissionId) return;

    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      try {
        const responseSubmissions = await fetchSubmissions();
        const currentSub = responseSubmissions.find(s => s.id === pendingSubmissionId);
        
        if (currentSub && (currentSub.status === 'COMPLETED' || currentSub.status === 'FAILED')) {
          triggerCompletion(currentSub);
        } else {
          timer = setTimeout(poll, 1500);
        }
      } catch (err) {
        console.error('Failed to poll submission status:', err);
        timer = setTimeout(poll, 2000);
      }
    };

    timer = setTimeout(poll, 1500);

    return () => clearTimeout(timer);
  }, [pendingSubmissionId, fetchSubmissions, triggerCompletion]);

  const handleRunTest = async () => {
    if (isCompiling || isSubmitting) return;
    try {
      setSubmitResult(null);
      setOutputView('compile');
      await compileCode(code, language, customInput);
      setActiveTab('console');
    } catch (err) {
      console.error('Test run failed:', err);
    }
  };

  const handleSubmit = async () => {
    if (isCompiling || isSubmitting || readOnly) return;
    try {
      setSubmitResult(null);
      setOutputView('none');
      const subId = await submitCode(problemId, code, language);
      await fetchSubmissions();
      setActiveTab('submissions');
      setExpandedSubId(null);
      setPendingSubmissionId(subId);
    } catch (err) {
      console.error('Submission failed:', err);
    }
  };

  const getVerdictStyle = (verdict: string) => {
    switch (verdict) {
      case 'AC':
        return 'text-emerald-700 bg-emerald-50 border-emerald-250';
      case 'WA':
      case 'TLE':
      case 'MLE':
      case 'OLE':
      case 'RE':
        return 'text-red-700 bg-red-55 border-red-200';
      case 'CE':
        return 'text-amber-700 bg-amber-50 border-amber-250';
      default:
        return 'text-stone-600 bg-stone-100 border-stone-200';
    }
  };

  const getVerdictLabel = (verdict: string) => {
    switch (verdict) {
      case 'AC': return 'ACCEPTED (Đạt)';
      case 'WA': return 'WRONG ANSWER (Sai kết quả)';
      case 'TLE': return 'TIME LIMIT EXCEEDED (Quá thời gian)';
      case 'MLE': return 'MEMORY LIMIT EXED (Quá bộ nhớ)';
      case 'OLE': return 'OUTPUT LIMIT EXCEEDED (Quá dữ liệu xuất)';
      case 'CE': return 'COMPILE ERROR (Lỗi biên dịch)';
      case 'RE': return 'RUNTIME ERROR (Lỗi thực thi)';
      case 'JUDGE_ERROR': return 'HỆ THỐNG CHẤM GẶP LỖI';
      default: return verdict;
    }
  };

  const toggleExpandSubmission = (subId: string) => {
    setExpandedSubId(expandedSubId === subId ? null : subId);
  };

  const activeSubmissions = submissions.filter(sub => sub.problemId === problemId);

  return (
    <div className="flex flex-col h-full bg-white/95 border border-stone-200 rounded-xl overflow-hidden shadow-md">
      <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/50 px-4 flex-shrink-0">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('console')}
            className={`py-3 px-4 text-xs font-semibold tracking-wider transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'console'
                ? 'border-orange-500 text-orange-600'
                : 'border-transparent text-stone-500 hover:text-stone-850'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            CHẠY THỬ (CONSOLE)
          </button>
          <button
            onClick={() => setActiveTab('submissions')}
            className={`py-3 px-4 text-xs font-semibold tracking-wider transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'submissions'
                ? 'border-orange-500 text-orange-600'
                : 'border-transparent text-stone-500 hover:text-stone-850'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            LỊCH SỬ NỘP BÀI ({activeSubmissions.length})
          </button>
        </div>

        <div className="flex gap-2 py-2">
          <button
            disabled={isCompiling || isSubmitting}
            onClick={handleRunTest}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 border border-stone-250 disabled:opacity-50 text-stone-700 rounded-lg text-xs font-semibold cursor-pointer transition-all active:scale-95 shadow-sm"
          >
            {isCompiling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-stone-600 text-stone-600" />
            )}
            Chạy thử (Ctrl+Shift+Enter)
          </button>
          <button
            disabled={isCompiling || isSubmitting || readOnly}
            onClick={handleSubmit}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white disabled:opacity-30 disabled:pointer-events-none rounded-lg text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-md shadow-orange-500/10"
          >
            {isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5 fill-white text-white" />
            )}
            Nộp bài (Ctrl+Enter)
          </button>
        </div>
      </div>

      {toastConfig.show && createPortal(
        <div 
          className="fixed left-1/2 z-[100] transition-all duration-500 ease-out"
          style={{
            transform: `translate(-50%, ${
              toastConfig.state === 'entering' || toastConfig.state === 'hidden' || toastConfig.state === 'exiting'
                ? '-120px'
                : '0'
            })`,
            opacity: 
              toastConfig.state === 'entering' || toastConfig.state === 'hidden' || toastConfig.state === 'exiting'
                ? 0
                : 1,
            top: '24px',
          }}
        >
          <div className={`px-6 py-3 rounded-2xl flex items-center gap-3 shadow-2xl select-none font-bold text-sm tracking-wide border ${
            toastConfig.type === 'success'
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : 'bg-rose-600 border-rose-500 text-white'
          }`}>
            <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              {toastConfig.type === 'success' ? (
                <Check className="w-3.5 h-3.5 text-white stroke-[3px]" />
              ) : (
                <X className="w-3.5 h-3.5 text-white stroke-[3px]" />
              )}
            </span>
            <span>{toastConfig.text}</span>
          </div>
        </div>,
        document.body
      )}

      <div className={`flex-grow min-h-0 bg-white/60 p-4 flex flex-col ${workspaceLayout === 'expand-editor' ? 'hidden' : ''}`}>
        {activeTab === 'console' ? (
          <div className="grid md:grid-cols-2 gap-4 flex-grow min-h-0">
            <div className="flex flex-col space-y-1.5 h-full min-h-0">
              <label className="text-[10px] text-stone-500 font-bold uppercase tracking-wider select-none font-sans">Dữ liệu vào (Input)</label>
              <textarea
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Nhập testcase input chạy thử tại đây..."
                className="w-full flex-grow min-h-0 p-3 rounded-xl border border-stone-250 bg-stone-50 text-stone-850 font-mono text-xs outline-none focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500/20 transition-all resize-none shadow-inner"
              />
            </div>

            <div className="flex flex-col space-y-1.5 h-full min-h-0">
              <label className="text-[10px] text-stone-500 font-bold uppercase tracking-wider select-none font-sans">Kết quả ra (Output)</label>
              <div className="flex-grow min-h-0 p-3 rounded-xl border font-mono text-xs overflow-auto shadow-inner leading-relaxed bg-stone-50 text-stone-800 border-stone-200">
                {isCompiling ? (
                  <div className="flex items-center gap-2 text-stone-500 py-4 justify-center font-sans">
                    <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                    Đang thực thi biên dịch trên sandbox...
                  </div>
                ) : isSubmitting ? (
                  <div className="flex flex-col items-center justify-center py-6 text-stone-550 font-sans">
                    <Loader2 className="w-6 h-6 animate-spin text-orange-500 mb-2" />
                    <p className="text-xs font-bold uppercase tracking-wider">Đang chấm bài thi...</p>
                    <p className="text-[10px] text-stone-500 mt-1">Hệ thống đang chạy các testcase bảo mật.</p>
                  </div>
                ) : outputView === 'submission' && submitResult ? (
                  <div className="space-y-3 font-sans">
                    <div className="flex items-center justify-between border-b border-stone-200/80 pb-2">
                      <span className={`text-xs px-2.5 py-0.5 border rounded-lg font-bold ${
                        submitResult.result?.success ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-red-750 bg-red-50 border-red-200'
                      }`}>
                        KẾT QUẢ CHẤM: {submitResult.result?.verdict || (submitResult.result?.success ? 'AC' : 'FAILED')}
                      </span>
                      <span className="text-[10px] text-stone-500 font-bold">
                        Điểm: {submitResult.result?.score}/100 ({submitResult.result?.passedCases || 0}/{submitResult.result?.totalCases || 0} testcases)
                      </span>
                    </div>
                    <StructuredFeedbackView submission={submitResult} />
                  </div>
                ) : outputView === 'compile' && compileResult ? (
                  <div className="space-y-3">
                    {compileResult.error === 'TIME_LIMIT_EXCEEDED' ? (
                      <div className="flex items-center justify-between border-b border-red-200/80 pb-2">
                        <span className="text-xs px-2 py-0.5 border rounded font-semibold text-red-700 border-red-200 bg-red-50 font-sans">
                          TIME LIMIT EXCEEDED (TLE)
                        </span>
                        {compileResult.time !== undefined && (
                          <span className="text-[10px] text-stone-500 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {compileResult.time}ms
                          </span>
                        )}
                      </div>
                    ) : compileResult.error === 'OUTPUT_LIMIT_EXCEEDED' ? (
                      <div className="flex items-center justify-between border-b border-red-200/80 pb-2">
                        <span className="text-xs px-2 py-0.5 border rounded font-semibold text-red-700 border-red-200 bg-red-50 font-sans">
                          OUTPUT LIMIT EXCEEDED (OLE)
                        </span>
                        {compileResult.time !== undefined && (
                          <span className="text-[10px] text-stone-500 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {compileResult.time}ms
                          </span>
                        )}
                      </div>
                    ) : !compileResult.success ? (
                      <div className="flex items-center justify-between border-b border-stone-200/80 pb-2">
                        <span className="text-xs px-2 py-0.5 border rounded font-semibold text-red-700 border-red-200 bg-red-50 font-sans">
                          EXECUTION ERROR
                        </span>
                        {compileResult.time_ms !== undefined && (
                          <span className="text-[10px] text-stone-500 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {compileResult.time_ms}ms
                          </span>
                        )}
                      </div>
                    ) : null}
                    
                    {compileResult.stdout && (
                      <div>
                        {!compileResult.success && (
                          <p className="text-[10px] text-orange-600 uppercase font-bold font-sans">Standard Output:</p>
                        )}
                        <pre className={`whitespace-pre-wrap text-stone-800 text-xs ${
                          compileResult.success 
                            ? 'p-0 bg-transparent border-0 outline-none font-mono shadow-none' 
                            : 'mt-1 bg-white p-2 rounded-lg border border-stone-150'
                        }`}>{compileResult.stdout}</pre>
                      </div>
                    )}
                    {compileResult.stderr && (
                      <div>
                        <p className="text-[10px] text-red-700 uppercase font-bold font-sans">Stderr/Trace Logs:</p>
                        <pre className="mt-1 whitespace-pre-wrap text-red-650 bg-red-55/40 p-2 rounded-lg border border-red-200 text-xs leading-relaxed font-mono">{compileResult.stderr}</pre>
                      </div>
                    )}
                    {!compileResult.stdout && !compileResult.stderr && (
                      <p className="text-stone-500 text-xs italic font-sans">Không thu được ký tự xuất bản (No stdout output).</p>
                    )}
                  </div>
                ) : (
                  <p className="text-stone-450 text-xs italic font-sans">Hãy viết code và bấm "Chạy thử" hoặc "Nộp bài" để xem output.</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          pendingSubmissionId ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[200px] p-6 text-center space-y-4 font-sans">
              <div className="relative flex items-center justify-center">
                <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                <div className="absolute inset-0 w-10 h-10 border-2 border-orange-500/10 rounded-full" />
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-stone-850 uppercase tracking-wide font-sans">
                  Hệ thống đang chấm bài của bạn
                </p>
                <p className="text-xs text-stone-500 max-w-sm leading-relaxed font-sans">
                  Đang biên dịch và chạy các testcases trong sandbox. Vui lòng đợi trong giây lát...
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto flex-grow min-h-0 pr-1">
              {activeSubmissions.map((sub) => {
                const isExpanded = expandedSubId === sub.id;
                const hasResult = (sub.status === 'COMPLETED' || sub.status === 'FAILED') && sub.result;

                return (
                  <div
                    key={sub.id}
                    className="bg-stone-50/50 border border-stone-200/80 rounded-xl overflow-hidden transition-colors"
                  >
                    <div
                      onClick={() => toggleExpandSubmission(sub.id)}
                      className="p-3 flex items-center justify-between cursor-pointer hover:bg-stone-100/50 transition-all select-none"
                    >
                      <div className="flex items-center gap-4 text-xs font-sans">
                        {sub.status === 'PENDING' || sub.status === 'PROCESSING' ? (
                          <span className="flex items-center gap-1.5 text-amber-600 font-bold uppercase animate-pulse font-sans">
                            <Activity className="w-4 h-4 animate-spin text-amber-500" />
                            Đang chấm bài...
                          </span>
                        ) : sub.result?.success ? (
                          <span className={`px-2.5 py-0.5 border rounded-lg font-bold font-sans ${getVerdictStyle('AC')}`}>
                            AC
                          </span>
                        ) : (
                          <span className={`px-2.5 py-0.5 border rounded-lg font-bold font-sans ${getVerdictStyle(sub.result?.verdict || '')}`}>
                            {sub.result?.verdict || 'FAILED'}
                          </span>
                        )}

                        <span className="text-stone-500 font-sans">
                          {new Date(sub.createdAt).toLocaleTimeString()}
                        </span>
                        <span className="text-stone-500 font-semibold uppercase font-sans">
                          Ngôn ngữ: {sub.language.toUpperCase()}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs font-sans">
                        {hasResult && (
                          <span className="text-stone-800 font-sans font-semibold">
                            Điểm: {sub.result?.score}/100 ({sub.result?.passedCases}/{sub.result?.totalCases} testcases)
                          </span>
                        )}
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-stone-500" /> : <ChevronDown className="w-4 h-4 text-stone-500" />}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-stone-200 bg-stone-50/30 p-4 space-y-3">
                        {hasResult ? (
                          <div className="space-y-3 text-xs font-sans">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                              <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-sm">
                                <p className="text-[10px] text-stone-500 uppercase font-sans">Trạng thái chấm</p>
                                <p className="font-bold text-stone-850 mt-1 font-sans">{getVerdictLabel(sub.result?.verdict || '')}</p>
                              </div>
                              <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-sm">
                                <p className="text-[10px] text-stone-500 uppercase font-sans">Điểm số</p>
                                <p className="font-bold text-stone-850 mt-1 font-sans">{sub.result?.score} điểm</p>
                              </div>
                              <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-sm">
                                <p className="text-[10px] text-stone-500 uppercase font-sans">Thời gian chạy</p>
                                <p className="font-bold text-stone-850 mt-1 font-sans">{sub.result?.runtimeMs} ms</p>
                              </div>
                              <div className="p-3 bg-white border border-stone-200 rounded-xl shadow-sm">
                                <p className="text-[10px] text-stone-500 uppercase font-sans">Số testcase đạt</p>
                                <p className="font-bold text-stone-850 mt-1 font-sans">{sub.result?.passedCases} / {sub.result?.totalCases}</p>
                              </div>
                            </div>

                            {sub.result && (
                              <div className="space-y-1.5">
                                <StructuredFeedbackView submission={sub} />
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-stone-500 text-xs italic font-sans">Mã nguồn đang nằm trong hàng đợi xử lý của backend...</p>
                        )}

                        <div className="space-y-1 mt-3">
                          <p className="text-[10px] text-stone-500 uppercase font-bold font-sans">Mã nguồn đã nộp:</p>
                          <pre className="p-3 bg-stone-50 border border-stone-200 rounded-xl text-stone-800 overflow-x-auto whitespace-pre text-[11px] font-mono font-medium leading-relaxed">
                            {sub.code}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {activeSubmissions.length === 0 && (
                <div className="text-center py-8 text-stone-500 text-xs italic font-sans">
                  Bạn chưa nộp bài giải nào cho bài tập này.
                </div>
              )}
            </div>
          )
        )}
      </div>

    </div>
  );
};
export default ConsoleTabs;
