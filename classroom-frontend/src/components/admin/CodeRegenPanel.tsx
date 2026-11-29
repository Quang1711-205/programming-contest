import React, { useState, useEffect } from 'react';
import { Key, Copy, Check, Search, RefreshCw, AlertTriangle, ShieldCheck, Mail } from 'lucide-react';
import api from '../../services/api';

interface Student {
  id: string;
  sbd: string;
  name: string;
  email: string;
  school: string;
  class: string;
}

interface JoinCodeRecord {
  id: string;
  code: string;
  status: 'UNUSED' | 'EXPIRED' | 'USED';
  expiresAt: string;
  student: Student;
}

interface Contest {
  id: string;
  title: string;
  status: string;
}

export const CodeRegenPanel: React.FC = () => {
  const [contests, setContests] = useState<Contest[]>([]);
  const [selectedContestId, setSelectedContestId] = useState<string>('');
  const [records, setRecords] = useState<JoinCodeRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [regenLoadingId, setRegenLoadingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | null;
    message: string;
  }>({ type: null, message: '' });

  useEffect(() => {
    fetchContests();
  }, []);

  useEffect(() => {
    if (selectedContestId) {
      fetchJoinCodes(selectedContestId);
    } else {
      setRecords([]);
    }
  }, [selectedContestId]);

  const fetchContests = async () => {
    try {
      const response = await api.get('/teacher/contests?limit=100');
      const list = response.data.data || response.data || [];
      setContests(list);
      if (list.length > 0) {
        setSelectedContestId(list[0].id);
      }
    } catch (err) {
      console.error('Lỗi khi tải cuộc thi:', err);
    }
  };

  const fetchJoinCodes = async (contestId: string) => {
    setLoading(true);
    setFeedback({ type: null, message: '' });
    try {
      const response = await api.get(`/admin/contests/${contestId}/join-codes`);
      setRecords(response.data.joinCodes || []);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Không thể tải danh sách mã dự thi của cuộc thi này.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = async (studentId: string, studentName: string) => {
    if (!selectedContestId) return;

    const confirmRegen = window.confirm(`Bạn có chắc chắn muốn TÁI CẤP MÃ dự thi cho thí sinh "${studentName}"? Mã cũ của thí sinh sẽ lập tức bị hủy bỏ hoàn toàn.`);
    if (!confirmRegen) return;

    setRegenLoadingId(studentId);
    setFeedback({ type: null, message: '' });

    try {
      const response = await api.post(`/admin/contests/${selectedContestId}/join-codes/regenerate`, {
        studentId,
      });

      const newCode = response.data.joinCode;

      setFeedback({
        type: 'success',
        message: `Đã tái cấp mã thành công cho thí sinh "${studentName}". Mã mới: ${newCode}`,
      });

      await fetchJoinCodes(selectedContestId);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Có lỗi xảy ra khi tái cấp mã dự thi.',
      });
    } finally {
      setRegenLoadingId(null);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(text);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const filteredRecords = records.filter((r) => {
    const term = searchTerm.toLowerCase();
    return (
      r.student.name.toLowerCase().includes(term) ||
      r.student.sbd.toLowerCase().includes(term) ||
      r.code.toLowerCase().includes(term) ||
      (r.student.class && r.student.class.toLowerCase().includes(term))
    );
  });

  return (
    <div className="light-glass-card p-6 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 admin-glow-cyan rounded-full pointer-events-none" />

      <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2 mb-2">
        <Key className="w-5 h-5 text-orange-500" />
        Quản Lý & Cấp Lại Mã Dự Thi (Join Codes)
      </h3>
      <p className="text-xs text-stone-500 mb-6">
        Tra cứu mã dự thi của thí sinh và xử lý tái cấp mã nhanh chóng trong trường hợp mất mã, lộ mã hoặc trục trặc phiên đăng nhập.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wider mb-2">
            Chọn cuộc thi
          </label>
          <select
            value={selectedContestId}
            onChange={(e) => setSelectedContestId(e.target.value)}
            className="w-full bg-white border border-stone-200 rounded-xl px-4 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-colors"
          >
            <option value="" disabled>-- Lựa chọn cuộc thi --</option>
            {contests.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wider mb-2">
            Tìm kiếm thí sinh
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Nhập tên, SBD, mã dự thi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white border border-stone-200 rounded-xl pl-9 pr-4 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-colors placeholder:text-stone-400"
            />
          </div>
        </div>
      </div>

      {feedback.type && (
        <div
          className={`mb-6 p-4 rounded-xl flex items-center gap-3 border ${feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
            }`}
        >
          {feedback.type === 'success' ? (
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span className="text-xs font-medium">{feedback.message}</span>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white/60">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-stone-200">
              <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider">SBD & Thí sinh</th>
              <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider">Email & Lớp</th>
              <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider">Mã Dự Thi (12 Ký Tự)</th>
              <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider text-center">Trạng Thái</th>
              <th className="admin-sticky-header px-4 py-3 text-stone-500 font-semibold uppercase tracking-wider text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200/60 text-stone-700">
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-4">
                    <div className="w-16 h-4 admin-skeleton-line mb-1" />
                    <div className="w-24 h-3 admin-skeleton-line" />
                  </td>
                  <td className="px-4 py-4">
                    <div className="w-36 h-3 admin-skeleton-line mb-1" />
                    <div className="w-28 h-3 admin-skeleton-line" />
                  </td>
                  <td className="px-4 py-4"><div className="w-28 h-7 admin-skeleton-line" /></td>
                  <td className="px-4 py-4 text-center"><div className="w-16 h-5 admin-skeleton-line mx-auto" /></td>
                  <td className="px-4 py-4 text-right"><div className="w-20 h-7 admin-skeleton-line ml-auto" /></td>
                </tr>
              ))
            ) : filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center py-8 text-stone-400">
                  Không tìm thấy mã dự thi nào cho tiêu chí đã chọn.
                </td>
              </tr>
            ) : (
              filteredRecords.map((record) => (
                <tr key={record.id} className="hover:bg-orange-500/5 transition-all">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-stone-900">{record.student.sbd}</div>
                    <div className="text-[11px] text-stone-500">{record.student.name}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 text-[11px] text-stone-600">
                      <Mail className="w-3 h-3 text-stone-400 shrink-0" />
                      {record.student.email}
                    </div>
                    <div className="text-[10px] text-stone-500 mt-0.5">
                      {record.student.school} • {record.student.class || 'N/A'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {record.status === 'UNUSED' ? (
                      <div className="flex items-center gap-2 font-mono text-sm tracking-widest text-orange-600 font-bold bg-white border border-stone-200 px-2.5 py-1 rounded-lg w-fit shadow-inner">
                        {record.code}
                        <button
                          type="button"
                          onClick={() => copyToClipboard(record.code)}
                          className="text-stone-400 hover:text-stone-700 transition-colors p-0.5 cursor-pointer"
                          title="Sao chép"
                        >
                          {copiedCode === record.code ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-stone-400" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-stone-400 line-through tracking-wider">
                        {record.code}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${record.status === 'UNUSED'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : record.status === 'USED'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : 'bg-red-50 text-red-800 border-red-200'
                        }`}
                    >
                      {record.status === 'UNUSED' ? 'Sẵn sàng' : record.status === 'USED' ? 'Đã vào phòng' : 'Đã hủy/Hết hạn'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleRegenerate(record.student.id, record.student.name)}
                      disabled={regenLoadingId === record.student.id}
                      className="px-3 py-1 bg-white hover:bg-stone-50 hover:text-orange-600 text-stone-750 border border-stone-200 hover:border-orange-500/30 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 ml-auto transition-all disabled:opacity-50 cursor-pointer shadow-sm"
                    >
                      {regenLoadingId === record.student.id ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-orange-500" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      Cấp Lại
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
