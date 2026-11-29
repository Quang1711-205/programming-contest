import React, { useRef, useEffect } from 'react';
import {
  Globe,
  Terminal,
  History,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export type WebConsoleTab = 'preview' | 'console' | 'history';

interface WebPreviewConsolePanelProps {
  activeTab: WebConsoleTab;
  onSelectTab: (tab: WebConsoleTab) => void;
  combinedHtml: string;
  previewVersion?: number;
  consoleLogs: Array<{ type: 'log' | 'warn' | 'error'; message: string; timestamp: string }>;
  onClearConsole: () => void;
  submissions: any[];
  onOpenNewTab: () => void;
  onViewSubmissionDetail: (submission: any) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const WebPreviewConsolePanel: React.FC<WebPreviewConsolePanelProps> = ({
  activeTab,
  onSelectTab,
  combinedHtml,
  previewVersion = 0,
  consoleLogs,
  onClearConsole,
  submissions,
  onOpenNewTab,
  onViewSubmissionDetail,
  isCollapsed,
  onToggleCollapse,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (iframeRef.current && activeTab === 'preview' && !isCollapsed) {
      const iframe = iframeRef.current;
      iframe.srcdoc = combinedHtml;

      try {
        const doc = iframe.contentWindow?.document || iframe.contentDocument;
        if (doc) {
          doc.open();
          doc.write(combinedHtml || '<!DOCTYPE html><html><body></body></html>');
          doc.close();
        }
      } catch (err) {
        console.error('Failed to write iframe preview content:', err);
      }
    }
  }, [combinedHtml, previewVersion, activeTab, isCollapsed]);

  if (isCollapsed) {
    return (
      <aside className="h-full bg-white border border-stone-200 rounded-2xl flex flex-col items-center py-4 px-2 select-none shadow-xs transition-all duration-300 w-12 shrink-0 justify-between">
        <button
          onClick={onToggleCollapse}
          className="p-2 hover:bg-emerald-50 rounded-xl text-stone-600 hover:text-emerald-600 transition-colors border-none bg-transparent cursor-pointer"
          title="Mở rộng bảng Live Preview & Console"
        >
          <ChevronLeft className="w-5 h-5 text-emerald-600" />
        </button>

        <div className="flex flex-col items-center gap-6 text-stone-400">
          <Globe className="w-5 h-5 text-emerald-500" />
          <span className="text-[10px] font-black uppercase tracking-widest text-stone-500 [writing-mode:vertical-lr] rotate-180">
            KẾT QUẢ PREVIEW & CONSOLE
          </span>
        </div>

        <button
          onClick={onToggleCollapse}
          className="w-8 h-8 rounded-xl bg-stone-100 hover:bg-emerald-100 text-stone-700 hover:text-emerald-700 font-bold text-xs flex items-center justify-center border-none cursor-pointer"
          title="Mở rộng kết quả Preview"
        >
          <Globe className="w-4 h-4 text-emerald-600" />
        </button>
      </aside>
    );
  }

  return (
    <div className="h-full min-h-0 flex-1 flex flex-col bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs transition-all duration-300 min-w-0">
      <div className="px-4 py-2 bg-stone-50/90 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1 bg-stone-200/60 p-1 rounded-xl">
          <button
            onClick={() => {
              if (isCollapsed) onToggleCollapse();
              onSelectTab('preview');
            }}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all border-none cursor-pointer ${
              activeTab === 'preview'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-emerald-600" />
            <span>Giao diện Live Preview</span>
          </button>

          <button
            onClick={() => {
              if (isCollapsed) onToggleCollapse();
              onSelectTab('console');
            }}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all border-none cursor-pointer ${
              activeTab === 'console'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-stone-700" />
            <span>Console Logs ({consoleLogs.length})</span>
          </button>

          <button
            onClick={() => {
              if (isCollapsed) onToggleCollapse();
              onSelectTab('history');
            }}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all border-none cursor-pointer ${
              activeTab === 'history'
                ? 'bg-white text-amber-700 shadow-xs'
                : 'text-stone-600 hover:text-stone-900 bg-transparent'
            }`}
          >
            <History className="w-3.5 h-3.5 text-amber-600" />
            <span>Lịch sử nộp ({submissions.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!isCollapsed && activeTab === 'preview' && (
            <button
              onClick={onOpenNewTab}
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-all cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Mở Tab riêng</span>
            </button>
          )}

          {!isCollapsed && activeTab === 'console' && (
            <button
              onClick={onClearConsole}
              className="p-1 hover:bg-stone-200 text-stone-500 hover:text-red-600 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
              title="Xóa Console logs"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={onToggleCollapse}
            className="p-1.5 hover:bg-stone-200/80 rounded-lg text-stone-600 hover:text-stone-900 transition-colors border-none bg-transparent cursor-pointer flex items-center gap-1 text-xs font-bold"
            title="Thu gọn bảng Live Preview & Console"
          >
            <ChevronRight className="w-4 h-4 text-stone-500" />
            <span className="text-[11px] text-stone-500 font-medium hidden sm:inline">Thu gọn</span>
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="flex-1 min-h-0 relative bg-stone-50">
          <div className={`w-full h-full ${activeTab === 'preview' ? 'block' : 'hidden'}`}>
            <iframe
              ref={iframeRef}
              key={previewVersion}
              title="Web Live Preview"
              className="w-full h-full border-none bg-white"
              srcDoc={combinedHtml}
              sandbox="allow-scripts allow-modals allow-forms allow-same-origin"
            />
          </div>

          {activeTab === 'console' && (
            <div className="w-full h-full overflow-y-auto p-3 font-mono text-xs bg-stone-900 text-stone-100 space-y-1.5">
              {consoleLogs.length === 0 ? (
                <p className="text-stone-500 italic text-[11px] pt-4 text-center">
                  Chưa có log từ JavaScript `console.log()`. Hãy thực thi code JS để xem thông điệp tại đây.
                </p>
              ) : (
                consoleLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start gap-2 border-b border-stone-800 pb-1 ${
                      log.type === 'error'
                        ? 'text-red-400'
                        : log.type === 'warn'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    <span className="text-stone-500 text-[10px] select-none">[{log.timestamp}]</span>
                    <span className="font-bold text-[10px] uppercase select-none">[{log.type}]</span>
                    <span className="whitespace-pre-wrap">{log.message}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="w-full h-full overflow-y-auto p-4 bg-white">
              {submissions.length === 0 ? (
                <div className="text-center py-8 text-xs text-stone-400 font-medium italic">
                  Chưa có lượt nộp bài nào cho bài tập này.
                </div>
              ) : (
                <div className="space-y-2">
                  {submissions.map((sub) => {
                    const isAc = sub.verdict === 'ACCEPTED' || sub.status === 'COMPLETED';
                    const dateStr = new Date(sub.createdAt).toLocaleString('vi-VN');

                    return (
                      <div
                        key={sub.id}
                        onClick={() => onViewSubmissionDetail(sub)}
                        className="p-3 bg-stone-50 hover:bg-sky-50 border border-stone-200 rounded-xl flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          {isAc ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <XCircle className="w-4 h-4 text-red-500" />
                          )}
                          <div>
                            <span className="text-xs font-bold text-stone-900 block">
                              {isAc ? 'ACCEPTED (Đã hoàn thành)' : `CHƯA ĐẠT (${sub.verdict || 'FAILED'})`}
                            </span>
                            <span className="text-[10px] text-stone-400 flex items-center gap-1 font-mono">
                              <Clock className="w-3 h-3" /> {dateStr}
                            </span>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-xs font-mono font-black text-amber-600">
                            {sub.result?.score || (isAc ? 100 : 0)} / 100 điểm
                          </span>
                          <span className="text-[10px] text-sky-600 font-bold block hover:underline">
                            Xem nhận xét AI →
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
