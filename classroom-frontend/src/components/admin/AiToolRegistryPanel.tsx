import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  Sparkles,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Save,
  Loader2,
  RotateCcw,
  BookOpen,
  MessageSquare,
  AlertTriangle,
} from 'lucide-react';

interface AiToolItem {
  id: string;
  toolKey: string;
  name: string;
  description: string | null;
  isActive: boolean;
  config: {
    maxRegenerate?: number;
    resetPolicy?: 'HOURLY' | 'EVERY_N_HOURS' | 'DAILY_MIDNIGHT';
    resetIntervalHours?: number;
    timezone?: string;
    [key: string]: any;
  };
  updatedBy: string | null;
  updatedAt: string;
}

export const AiToolRegistryPanel: React.FC = () => {
  const [tools, setTools] = useState<AiToolItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const extractErrorMessage = (err: any, fallback: string): string => {
    const msg = err.response?.data?.message;
    if (Array.isArray(msg)) {
      return msg.join(', ');
    }
    return typeof msg === 'string' && msg.trim() ? msg : fallback;
  };

  const fetchTools = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get('/ai-tools');
      if (res.data?.tools) {
        setTools(res.data.tools);
      }
    } catch (err: any) {
      setErrorMsg(extractErrorMessage(err, 'Không thể tải danh sách công cụ AI'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTools();
  }, []);

  const handleToggleActive = async (tool: AiToolItem) => {
    const nextState = !tool.isActive;
    setSavingKey(tool.toolKey);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await api.patch(`/ai-tools/${tool.toolKey}`, {
        isActive: nextState,
      });
      if (res.data?.success) {
        setTools((prev) =>
          prev.map((t) => (t.toolKey === tool.toolKey ? { ...t, isActive: nextState } : t)),
        );
        setSuccessMsg(
          `Đã ${nextState ? 'BẬT' : 'TẮT'} công cụ "${tool.name}". Bộ nhớ đệm Redis đã được giải phóng ngay lập tức.`,
        );
        setTimeout(() => setSuccessMsg(null), 4000);
      }
    } catch (err: any) {
      setErrorMsg(extractErrorMessage(err, 'Có lỗi khi cập nhật trạng thái công cụ'));
    } finally {
      setSavingKey(null);
    }
  };

  const handleUpdateConfig = async (toolKey: string, newConfig: any) => {
    setSavingKey(toolKey);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await api.patch(`/ai-tools/${toolKey}`, {
        config: newConfig,
      });
      if (res.data?.success) {
        setTools((prev) =>
          prev.map((t) => (t.toolKey === toolKey ? { ...t, config: newConfig } : t)),
        );
        setSuccessMsg(`Đã lưu cấu hình mới cho công cụ "${toolKey}" thành công.`);
        setTimeout(() => setSuccessMsg(null), 4000);
      }
    } catch (err: any) {
      setErrorMsg(extractErrorMessage(err, 'Có lỗi khi cập nhật cấu hình công cụ'));
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/20 shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-xl font-extrabold text-stone-900 dark:text-white tracking-tight">
                Quản lý & Giám sát Công cụ AI Agent (Admin Only)
              </h3>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/30">
                <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                CENTRAL REGISTRY
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
              Bật/tắt dứt điểm các tính năng Gemini, cấu hình số lượt & thời gian reset (Múi giờ Việt Nam UTC+7). Khi tắt, chi phí API = 0 và không chạy ngầm.
            </p>
          </div>
        </div>

        <button
          onClick={fetchTools}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2.5 bg-orange-50 hover:bg-orange-100 dark:bg-orange-500/10 dark:hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/30 rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Đang tải...' : 'Làm mới trạng thái'}</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="p-16 flex flex-col items-center justify-center gap-3 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl">
          <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
          <span className="text-xs font-bold text-stone-500">Đang nạp bảng công cụ AI...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {tools.map((tool) => (
            <div
              key={tool.toolKey}
              className={`bg-white dark:bg-stone-900 border rounded-3xl p-6 shadow-sm transition-all ${
                tool.isActive
                  ? 'border-emerald-300 dark:border-emerald-800 ring-1 ring-emerald-400/20'
                  : 'border-stone-200 dark:border-stone-800 opacity-90'
              }`}
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-stone-150 dark:border-stone-800">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      tool.isActive
                        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-stone-100 text-stone-400 dark:bg-stone-800 dark:text-stone-500 border border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    {tool.toolKey === 'GROUP_THEORY_NOTEBOOK' ? (
                      <BookOpen className="w-5 h-5" />
                    ) : (
                      <MessageSquare className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h4 className="text-base font-extrabold text-stone-900 dark:text-white">
                        {tool.name}
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-700">
                        {tool.toolKey}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-3xl">
                      {tool.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-auto">
                  <button
                    type="button"
                    disabled={savingKey === tool.toolKey}
                    onClick={() => handleToggleActive(tool)}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer shadow-sm active:scale-95 ${
                      tool.isActive
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20'
                        : 'bg-stone-200 hover:bg-stone-300 text-stone-700 dark:bg-stone-800 dark:hover:bg-stone-700 dark:text-stone-200'
                    }`}
                  >
                    {savingKey === tool.toolKey ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : tool.isActive ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4 text-stone-400" />
                    )}
                    <span>{tool.isActive ? 'ĐANG BẬT (ACTIVE)' : 'ĐÃ TẮT (INACTIVE)'}</span>
                  </button>
                </div>
              </div>

              {tool.toolKey === 'GROUP_THEORY_NOTEBOOK' && (
                <div className="pt-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-extrabold text-stone-800 dark:text-stone-200 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-orange-500" />
                      Cấu hình Lượt bấm "Tạo lại" & Chu kỳ làm mới (Múi giờ Việt Nam UTC+7)
                    </h5>
                    <span className="text-[11px] font-bold text-stone-500">
                      Múi giờ: <code className="text-orange-600 font-mono">Asia/Ho_Chi_Minh</code>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700 space-y-2">
                      <label className="text-[11px] font-extrabold text-stone-700 dark:text-stone-300 uppercase tracking-wide">
                        Lượt tạo lại tối đa
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={-1}
                          max={100}
                          value={tool.config.maxRegenerate ?? 5}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            const updated = {
                              ...tool.config,
                              maxRegenerate: isNaN(val) ? 5 : val,
                            };
                            setTools((prev) =>
                              prev.map((t) => (t.toolKey === tool.toolKey ? { ...t, config: updated } : t)),
                            );
                          }}
                          className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 rounded-xl text-sm font-bold text-stone-900 dark:text-white"
                        />
                        <span className="text-xs font-bold text-stone-500 shrink-0">lượt</span>
                      </div>
                      <p className="text-[10px] text-stone-500">
                        Nhập <strong className="text-orange-600 font-mono">-1</strong> để không giới hạn lượt. Mặc định là 5 lượt.
                      </p>
                    </div>

                    <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700 space-y-2">
                      <label className="text-[11px] font-extrabold text-stone-700 dark:text-stone-300 uppercase tracking-wide">
                        Chu kỳ làm mới (Reset)
                      </label>
                      <select
                        value={tool.config.resetPolicy || 'HOURLY'}
                        onChange={(e) => {
                          const updated = {
                            ...tool.config,
                            resetPolicy: e.target.value as any,
                          };
                          setTools((prev) =>
                            prev.map((t) => (t.toolKey === tool.toolKey ? { ...t, config: updated } : t)),
                          );
                        }}
                        className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-600 rounded-xl text-xs font-bold text-stone-900 dark:text-white"
                      >
                        <option value="HOURLY">Mỗi 1 giờ (Đầu giờ mới)</option>
                        <option value="EVERY_N_HOURS">Mỗi 5 giờ (00h, 05h, 10h, 15h, 20h)</option>
                        <option value="DAILY_MIDNIGHT">00:00 Nửa đêm mỗi ngày</option>
                      </select>
                      <p className="text-[10px] text-stone-500">
                        Thời điểm hệ thống tự động hoàn lại lượt "Tạo lại" cho học sinh.
                      </p>
                    </div>

                    <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700 flex flex-col justify-between">
                      <div>
                        <span className="text-[11px] font-extrabold text-stone-700 dark:text-stone-300 uppercase tracking-wide block">
                          Áp dụng cấu hình
                        </span>
                        <p className="text-[10px] text-stone-500 mt-1">
                          Lưu lại các thông số giới hạn vào database.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={savingKey === tool.toolKey}
                        onClick={() => handleUpdateConfig(tool.toolKey, tool.config)}
                        className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
                      >
                        {savingKey === tool.toolKey ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>Lưu cấu hình</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {tool.toolKey === 'POST_SUBMISSION_AI_FEEDBACK' && (
                <div className="pt-4 text-xs text-stone-500 dark:text-stone-400 bg-stone-50/80 dark:bg-stone-800/50 p-4 rounded-2xl border border-stone-150 dark:border-stone-700/60 mt-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-stone-700 dark:text-stone-300 font-bold">
                    <ShieldCheck className="w-4 h-4 text-orange-500" />
                    Nguyên tắc kiểm soát an toàn:
                  </div>
                  <p>
                    Khi công cụ này ở trạng thái <strong>ĐÃ TẮT</strong>, máy chủ chấm bài sẽ <strong>bỏ qua hoàn toàn cuộc gọi Gemini</strong> và <strong>không tạo văn bản giả lập (fallback)</strong>. Học sinh chỉ nhận được kết quả chấm sandbox thuần túy (số test đúng, thời gian chạy, điểm số) kèm điểm thành thạo & điểm rủi ro.
                  </p>
                </div>
              )}

              {tool.toolKey === 'PRACTICE_ALLOW_COPY_PASTE' && (
                <div className="pt-4 text-xs text-stone-500 dark:text-stone-400 bg-stone-50/80 dark:bg-stone-800/50 p-4 rounded-2xl border border-stone-150 dark:border-stone-700/60 mt-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-stone-700 dark:text-stone-300 font-bold">
                    <ShieldCheck className="w-4 h-4 text-orange-500" />
                    Phạm vi áp dụng độc lập:
                  </div>
                  <p>
                    Cấu hình này <strong>chỉ áp dụng riêng</strong> khi học sinh làm bài từ tab <strong>"Danh sách bài"</strong> (<code>/?tab=problems</code>). Chế độ khóa Copy/Paste chống gian lận trong <strong>Các kỳ thi</strong> và <strong>Tổ chức / Nhóm</strong> vẫn luôn được giữ cố định (luôn cấm).
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
