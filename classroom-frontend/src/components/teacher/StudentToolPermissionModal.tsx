import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Users,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Sliders,
  Sparkles,
  AlertTriangle,
  Loader2,
  Check,
  Shield,
  HelpCircle,
  Eye,
  EyeOff,
  UserCheck,
  UserX,
} from 'lucide-react';
import api from '../../services/api';

export interface StudentToolPermissionItem {
  id: string;
  name: string;
  sbd: string | null;
  username: string | null;
  email: string | null;
  school: string | null;
  class: string | null;
  overrides: {
    scaffoldingAgent: boolean | null;
    pedagogicalFeedback: boolean | null;
    remedialProblems: boolean | null;
    diagnosticDossier: boolean | null;
    aiChatbot: boolean | null;
  };
  effectiveConfig: {
    scaffoldingAgent: boolean;
    pedagogicalFeedback: boolean;
    remedialProblems: boolean;
    diagnosticDossier: boolean;
    aiChatbot: boolean;
  };
  updatedAt: string | null;
  updatedBy: string | null;
}

interface StudentToolPermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  subject: {
    id: string;
    name: string;
    code: string;
  };
  tool: {
    key: 'scaffoldingAgent' | 'pedagogicalFeedback' | 'remedialProblems' | 'diagnosticDossier' | 'aiChatbot';
    title: string;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
    iconColor: string;
    badgeColor: string;
    fullDesc: string;
  } | null;
  globalConfigEnabled: boolean;
  onOverrideUpdated?: () => void;
}

export const StudentToolPermissionModal: React.FC<StudentToolPermissionModalProps> = ({
  isOpen,
  onClose,
  subject,
  tool,
  globalConfigEnabled,
  onOverrideUpdated,
}) => {
  const [students, setStudents] = useState<StudentToolPermissionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [batchUpdating, setBatchUpdating] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'all' | 'enabled' | 'disabled' | 'custom'>('all');
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const fetchStudentPermissions = async () => {
    if (!subject.id) return;
    setLoading(true);
    setErrorToast(null);
    try {
      const res = await api.get(`/subjects/${subject.id}/tool-permissions/students`);
      if (res.data?.students) {
        setStudents(res.data.students);
      }
    } catch (err: any) {
      console.error('Failed to load student tool permissions:', err);
      setErrorToast(err.response?.data?.message || 'Không thể tải danh sách học viên trong môn học.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && subject.id) {
      fetchStudentPermissions();
    }
  }, [isOpen, subject.id]);

  const handleUpdateStudentOverride = async (studentId: string, value: boolean | null) => {
    if (!tool || !subject.id) return;
    setSavingStudentId(studentId);
    setErrorToast(null);
    try {
      await api.put(`/subjects/${subject.id}/tool-permissions/students/${studentId}`, {
        [tool.key]: value,
      });

      setStudents((prev) =>
        prev.map((std) => {
          if (std.id !== studentId) return std;
          const updatedOverrides = {
            ...std.overrides,
            [tool.key]: value,
          };
          const effective = value !== null ? value : globalConfigEnabled;
          const updatedEffective = {
            ...std.effectiveConfig,
            [tool.key]: effective,
          };
          return {
            ...std,
            overrides: updatedOverrides,
            effectiveConfig: updatedEffective,
          };
        })
      );

      setSuccessToast(
        value === true
          ? 'Đã BẬT riêng công cụ cho học viên.'
          : value === false
          ? 'Đã TẮT riêng công cụ đối với học viên.'
          : 'Đã hoàn nguyên về cài đặt mặc định của môn học.'
      );
      setTimeout(() => setSuccessToast(null), 2500);

      if (onOverrideUpdated) {
        onOverrideUpdated();
      }
    } catch (err: any) {
      console.error('Failed to update student override:', err);
      setErrorToast(err.response?.data?.message || 'Lỗi khi cập nhật quyền học viên.');
      setTimeout(() => setErrorToast(null), 3000);
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleBatchUpdate = async (value: boolean | null) => {
    if (!tool || !subject.id || filteredStudents.length === 0) return;
    setBatchUpdating(true);
    setErrorToast(null);
    const targetIds = filteredStudents.map((s) => s.id);
    try {
      await api.post(`/subjects/${subject.id}/tool-permissions/batch`, {
        toolKey: tool.key,
        studentIds: targetIds,
        value,
      });

      setStudents((prev) =>
        prev.map((std) => {
          if (!targetIds.includes(std.id)) return std;
          const updatedOverrides = {
            ...std.overrides,
            [tool.key]: value,
          };
          const effective = value !== null ? value : globalConfigEnabled;
          const updatedEffective = {
            ...std.effectiveConfig,
            [tool.key]: effective,
          };
          return {
            ...std,
            overrides: updatedOverrides,
            effectiveConfig: updatedEffective,
          };
        })
      );

      setSuccessToast(
        value === true
          ? `Đã BẬT công cụ cho ${targetIds.length} học viên.`
          : value === false
          ? `Đã TẮT công cụ cho ${targetIds.length} học viên.`
          : `Đã hoàn nguyên ${targetIds.length} học viên về cài đặt chung của môn học.`
      );
      setTimeout(() => setSuccessToast(null), 3000);

      if (onOverrideUpdated) {
        onOverrideUpdated();
      }
    } catch (err: any) {
      console.error('Failed batch update:', err);
      setErrorToast(err.response?.data?.message || 'Lỗi khi cập nhật phân quyền hàng loạt.');
    } finally {
      setBatchUpdating(false);
    }
  };

  const filteredStudents = useMemo(() => {
    if (!tool) return [];
    return students.filter((std) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const name = (std.name || '').toLowerCase();
        const sbd = (std.sbd || '').toLowerCase();
        const email = (std.email || '').toLowerCase();
        const cls = (std.class || '').toLowerCase();
        if (!name.includes(q) && !sbd.includes(q) && !email.includes(q) && !cls.includes(q)) {
          return false;
        }
      }

      const isEffectiveOn = std.effectiveConfig[tool.key];
      const hasCustomOverride = std.overrides[tool.key] !== null;

      if (filterMode === 'enabled' && !isEffectiveOn) return false;
      if (filterMode === 'disabled' && isEffectiveOn) return false;
      if (filterMode === 'custom' && !hasCustomOverride) return false;

      return true;
    });
  }, [students, tool, searchQuery, filterMode, globalConfigEnabled]);

  const stats = useMemo(() => {
    if (!tool) return { total: 0, effectiveOn: 0, effectiveOff: 0, customOverrides: 0 };
    let onCount = 0;
    let customCount = 0;
    for (const std of students) {
      if (std.effectiveConfig[tool.key]) onCount++;
      if (std.overrides[tool.key] !== null) customCount++;
    }
    return {
      total: students.length,
      effectiveOn: onCount,
      effectiveOff: students.length - onCount,
      customOverrides: customCount,
    };
  }, [students, tool]);

  if (!isOpen || !tool) return null;

  const ToolIcon = tool.icon;

  return (
    <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 z-50 animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden">
        <div className="px-6 py-4.5 border-b border-stone-200 bg-gradient-to-r from-stone-50/80 via-white to-stone-50/80 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border shadow-2xs ${tool.iconColor}`}>
              <ToolIcon className="w-5 h-5" />
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-black border uppercase ${tool.badgeColor}`}>
                  {tool.badge}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-mono text-[11px] font-bold border border-stone-200">
                  {subject.code}
                </span>
                <div
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border flex items-center gap-1 ${
                    globalConfigEnabled
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-rose-50 text-rose-800 border-rose-300'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${globalConfigEnabled ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                  <span>Cài đặt chung của môn: {globalConfigEnabled ? 'ĐANG BẬT' : 'ĐÃ TẮT'}</span>
                </div>
              </div>

              <h3 className="font-black text-base sm:text-lg text-stone-900 truncate">
                Phân Quyền Người Học: {tool.title}
              </h3>
              <p className="text-xs text-stone-500 truncate max-w-2xl">
                Cấu hình bật/tắt riêng cho từng thành viên trong học phần <strong>{subject.name}</strong>. Cài đặt riêng sẽ ưu tiên hơn cài đặt chung.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer border-none"
            title="Đóng cửa sổ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {successToast && (
          <div className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-800 font-bold flex items-center gap-2 animate-fadeIn shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successToast}</span>
          </div>
        )}

        {errorToast && (
          <div className="px-6 py-2.5 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 font-bold flex items-center gap-2 animate-fadeIn shrink-0">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorToast}</span>
          </div>
        )}

        <div className="px-6 py-3.5 bg-stone-50/60 border-b border-stone-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm sinh viên, SBD, email, lớp..."
                className="w-full pl-8.5 pr-8 py-1.5 bg-white border border-stone-200 rounded-xl text-xs font-medium text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="hidden md:flex items-center gap-1 text-[11px] font-bold bg-white p-0.5 border border-stone-200 rounded-xl shrink-0">
              <button
                onClick={() => setFilterMode('all')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  filterMode === 'all' ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                Tất cả ({stats.total})
              </button>
              <button
                onClick={() => setFilterMode('enabled')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  filterMode === 'enabled' ? 'bg-emerald-600 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                Đang Bật ({stats.effectiveOn})
              </button>
              <button
                onClick={() => setFilterMode('disabled')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  filterMode === 'disabled' ? 'bg-rose-600 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                Đã Tắt ({stats.effectiveOff})
              </button>
              <button
                onClick={() => setFilterMode('custom')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  filterMode === 'custom' ? 'bg-indigo-600 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                Có quyền riêng ({stats.customOverrides})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
            <button
              onClick={() => handleBatchUpdate(true)}
              disabled={batchUpdating || loading || filteredStudents.length === 0}
              className="px-2.5 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs active:scale-95 disabled:opacity-50"
              title="Bật công cụ này cho tất cả học viên trong danh sách hiển thị"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Bật danh sách ({filteredStudents.length})</span>
            </button>

            <button
              onClick={() => handleBatchUpdate(false)}
              disabled={batchUpdating || loading || filteredStudents.length === 0}
              className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-800 border border-rose-200 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs active:scale-95 disabled:opacity-50"
              title="Tắt công cụ này cho tất cả học viên trong danh sách hiển thị"
            >
              <UserX className="w-3.5 h-3.5 text-rose-600" />
              <span>Tắt danh sách ({filteredStudents.length})</span>
            </button>

            <button
              onClick={() => handleBatchUpdate(null)}
              disabled={batchUpdating || loading || filteredStudents.length === 0}
              className="px-2.5 py-1.5 bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs active:scale-95 disabled:opacity-50"
              title="Xóa cấu hình riêng để học viên kế thừa theo cài đặt chung của môn học"
            >
              <RotateCcw className="w-3 h-3 text-stone-500" />
              <span className="hidden sm:inline">Theo môn</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 divide-y divide-stone-100">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
              <p className="text-xs text-stone-500 font-bold">Đang tải danh sách thành viên trong môn học...</p>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="text-center py-14 space-y-2">
              <Users className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-xs font-bold text-stone-600">Không tìm thấy học viên nào phù hợp bộ lọc.</p>
              <p className="text-[11px] text-stone-400">Hãy thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredStudents.map((std, idx) => {
                const overrideVal = std.overrides[tool.key];
                const effectiveVal = std.effectiveConfig[tool.key];
                const isCustom = overrideVal !== null;
                const isSavingThis = savingStudentId === std.id || batchUpdating;

                return (
                  <div
                    key={std.id}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isCustom
                        ? overrideVal
                          ? 'bg-emerald-50/40 border-emerald-200 shadow-2xs'
                          : 'bg-rose-50/40 border-rose-200 shadow-2xs'
                        : 'bg-white border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-7 text-center font-mono text-[11px] font-bold text-stone-400 shrink-0">
                        #{idx + 1}
                      </div>

                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-stone-100 to-stone-200 border border-stone-300 text-stone-700 font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                        {(std.name || 'H').charAt(0).toUpperCase()}
                      </div>

                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-xs sm:text-sm text-stone-900 truncate">
                            {std.name}
                          </span>

                          {std.sbd && (
                            <span className="px-1.5 py-0.2 bg-stone-100 text-stone-700 font-mono text-[10px] font-bold rounded border border-stone-200">
                              {std.sbd}
                            </span>
                          )}

                          {std.class && (
                            <span className="px-1.5 py-0.2 bg-blue-50 text-blue-700 font-sans text-[10px] font-bold rounded border border-blue-200">
                              {std.class}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-stone-500 font-medium truncate">
                          {std.email && <span className="truncate">{std.email}</span>}
                          {std.school && <span className="truncate text-stone-400">• {std.school}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                      <div className="text-right">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border inline-flex items-center gap-1 ${
                            isCustom
                              ? overrideVal
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : 'bg-rose-100 text-rose-900 border-rose-300'
                              : globalConfigEnabled
                              ? 'bg-stone-100 text-stone-700 border-stone-200'
                              : 'bg-stone-100 text-stone-500 border-stone-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              effectiveVal ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          <span>
                            {isCustom
                              ? overrideVal
                                ? 'BẬT RIÊNG'
                                : 'TẮT RIÊNG'
                              : `THEO MÔN (${globalConfigEnabled ? 'BẬT' : 'TẮT'})`}
                          </span>
                        </span>
                      </div>

                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStudentOverride(std.id, null)}
                          disabled={isSavingThis}
                          className="px-2 py-1 text-[10px] text-stone-500 hover:text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-lg font-bold transition-all cursor-pointer border border-stone-200 active:scale-95"
                          title="Hoàn nguyên để học sinh này theo cài đặt chung của môn học"
                        >
                          Theo môn
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleUpdateStudentOverride(std.id, !effectiveVal)}
                        disabled={isSavingThis}
                        className={`relative inline-flex h-6 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-1 disabled:opacity-50 ${
                          effectiveVal ? 'bg-emerald-500' : 'bg-stone-300'
                        }`}
                        role="switch"
                        aria-checked={effectiveVal}
                        title={effectiveVal ? 'Nhấn để TẮT riêng cho học viên này' : 'Nhấn để BẬT riêng cho học viên này'}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                            effectiveVal ? 'translate-x-6' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <Shield className="w-4 h-4 text-orange-500" />
            <span>
              Áp dụng tức thời cho học sinh mỗi khi vào workspace làm bài tập thuộc môn này.
            </span>
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md active:scale-95 border-none"
          >
            Hoàn tất & Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default StudentToolPermissionModal;
