import React, { useState, useEffect, useMemo } from 'react';
import api from '../../../services/api';
import {
  BookOpen,
  Sparkles,
  Search,
  Filter,
  User,
  Clock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  MessageSquare,
  Send,
  Loader2,
  RefreshCw,
  Eye,
  FileCode,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Tag,
  ArrowLeft,
  X,
  Target,
  Cpu,
  ShieldCheck,
  Layers,
  Info,
  AlertTriangle,
  Lightbulb,
} from 'lucide-react';
import {
  parseStructuredTheory,
  renderFormattedPoint,
  FormattedCodeBlock,
} from '../../student/theory/TheoryNotebookDrawer';

interface GroupMemberMeta {
  student: {
    id: string;
    name: string;
    email: string | null;
  };
}

interface GroupProblem {
  id: string;
  title: string;
}

interface TheoryResponseFeedback {
  id: string;
  teacherId?: string;
  teacherName?: string;
  feedbackText: string;
  socraticFollowUp?: string;
  createdAt: string;
  responseId?: string;
}

interface TheoryItem {
  id: string;
  type: 'MCQ' | 'SOCRATIC';
  orderIndex: number;
  question: string;
  options?: string[] | null;
  purpose?: string | null;
  correctIndex?: number;
  explanation?: string;
  userResponse?: {
    id: string;
    selectedIndex?: number;
    isCorrect?: boolean;
    answerText?: string;
    status: string;
    updatedAt: string;
    feedbacks?: TheoryResponseFeedback[];
  } | null;
}

interface TheoryFeedback {
  id: string;
  teacherId: string;
  teacherName?: string;
  feedbackText: string;
  socraticFollowUp?: string;
  createdAt: string;
  responseId?: string;
}

interface TheoryNote {
  id: string;
  studentId: string;
  student: {
    id: string;
    name: string;
    email?: string;
    sbd?: string;
    class?: string;
  };
  groupId: string;
  problemId?: string | null;
  problem?: {
    id: string;
    title: string;
  } | null;
  version: number;
  isLatest: boolean;
  title: string;
  summary: string;
  errorSignatures: string[];
  theorySections: Array<{
    skill: string;
    problemOverview?: {
      summary: string;
      expectedOutput: string;
    } | string;
    errorDiagnosis: string;
    theory: string;
    yourMistake: {
      codeSnippet: string;
      explanation: string;
    };
    contrastExample: {
      problemContext: string;
      faultyCode?: string;
      correctedCode: string;
      comparisonExplanation?: string;
    };
    keyTakeaways?: string[];
  }>;
  items: TheoryItem[];
  feedbacks: TheoryFeedback[];
  pendingSocraticCount?: number;
  hasPendingReview?: boolean;
  mcqStats?: {
    total: number;
    answered: number;
    correct: number;
  };
  createdAt: string;
}

interface Props {
  groupId: string;
  groupMembers?: GroupMemberMeta[];
  groupProblems?: GroupProblem[];
}

export const GroupTheoryTab: React.FC<Props> = ({
  groupId,
  groupMembers = [],
  groupProblems = [],
}) => {
  const [allNotes, setAllNotes] = useState<TheoryNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');
  const [selectedProblemId, setSelectedProblemId] = useState<string>('all');
  const [filterPendingSocratic, setFilterPendingSocratic] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [selectedModalNote, setSelectedModalNote] = useState<TheoryNote | null>(null);
  const [modalTab, setModalTab] = useState<'theory' | 'practice'>('theory');

  const [expandedSocraticReplyItemId, setExpandedSocraticReplyItemId] = useState<string | null>(null);
  const [socraticInputs, setSocraticInputs] = useState<Record<string, { text: string; followUp: string; submitting: boolean }>>({});
  const [socraticSuccess, setSocraticSuccess] = useState<Record<string, string>>({});

  const fetchNotes = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/groups/${groupId}/teacher/theory-notes`);
      if (res.data?.success) {
        const fetchedNotes: TheoryNote[] = res.data.notes || [];
        setAllNotes(fetchedNotes);

        if (selectedModalNote) {
          const updated = fetchedNotes.find((n) => n.id === selectedModalNote.id);
          if (updated) setSelectedModalNote(updated);
        }
      }
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách sổ tay lý thuyết:', err);
      if (err.response?.status === 403) {
        setError('Tính năng Sổ tay lý thuyết hiện đang bị tắt bởi Quản trị viên (Admin).');
      } else {
        setError(err.response?.data?.message || 'Không thể tải sổ tay lý thuyết của nhóm.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (groupId) {
      fetchNotes();
    }
  }, [groupId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedModalNote) {
        setSelectedModalNote(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedModalNote]);

  const handleSocraticInputChange = (itemId: string, field: 'text' | 'followUp', val: string) => {
    setSocraticInputs((prev) => ({
      ...prev,
      [itemId]: {
        text: field === 'text' ? val : prev[itemId]?.text || '',
        followUp: field === 'followUp' ? val : prev[itemId]?.followUp || '',
        submitting: prev[itemId]?.submitting || false,
      },
    }));
  };

  const submitSocraticFeedback = async (noteId: string, itemId: string, responseId?: string) => {
    const input = socraticInputs[itemId];
    if (!input || !input.text.trim()) return;

    setSocraticInputs((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], submitting: true },
    }));

    try {
      const res = await api.post(`/groups/${groupId}/teacher/theory-notes/${noteId}/feedback`, {
        responseId,
        feedbackText: input.text.trim(),
        socraticFollowUp: input.followUp?.trim() || undefined,
      });

      if (res.data?.success) {
        setSocraticSuccess((prev) => ({
          ...prev,
          [itemId]: 'Đã gửi phản hồi thành công và thông báo tới học viên!',
        }));

        setSocraticInputs((prev) => ({
          ...prev,
          [itemId]: { text: '', followUp: '', submitting: false },
        }));

        const updatedRes = await api.get(`/groups/${groupId}/teacher/theory-notes`);
        if (updatedRes.data?.success) {
          const freshNotes: TheoryNote[] = updatedRes.data.notes || [];
          setAllNotes(freshNotes);
          const updatedNote = freshNotes.find((n) => n.id === noteId);
          if (updatedNote) {
            setSelectedModalNote(updatedNote);
          }
        }

        setTimeout(() => {
          setSocraticSuccess((prev) => {
            const next = { ...prev };
            delete next[itemId];
            return next;
          });
        }, 3500);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Gửi phản hồi thất bại.');
      setSocraticInputs((prev) => ({
        ...prev,
        [itemId]: { ...prev[itemId], submitting: false },
      }));
    }
  };

  const studentsWithData = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    allNotes.forEach((n) => {
      if (n.student?.id) {
        const existing = map.get(n.student.id);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(n.student.id, {
            id: n.student.id,
            name: n.student.name || 'Học viên',
            count: 1,
          });
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [allNotes]);

  const problemsWithData = useMemo(() => {
    const map = new Map<string, { id: string; title: string; count: number }>();
    allNotes.forEach((n) => {
      if (n.problemId) {
        const title =
          n.problem?.title ||
          groupProblems.find((p) => p.id === n.problemId)?.title ||
          'Bài tập';
        const existing = map.get(n.problemId);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(n.problemId, {
            id: n.problemId,
            title,
            count: 1,
          });
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title, 'vi'));
  }, [allNotes, groupProblems]);

  const filteredNotes = useMemo(() => {
    return allNotes.filter((n) => {
      if (selectedStudentId !== 'all' && n.student?.id !== selectedStudentId) {
        return false;
      }
      if (selectedProblemId !== 'all' && n.problemId !== selectedProblemId) {
        return false;
      }
      if (filterPendingSocratic) {
        const socraticItems = (n.items || []).filter((it) => it.type === 'SOCRATIC');
        const hasPending = socraticItems.some(
          (it) =>
            it.userResponse &&
            (it.userResponse.status === 'PENDING_REVIEW' || it.userResponse.status === 'SUBMITTED'),
        );
        if (!hasPending) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const studentName = (n.student?.name || '').toLowerCase();
        const probTitle = (
          n.problem?.title ||
          groupProblems.find((p) => p.id === n.problemId)?.title ||
          ''
        ).toLowerCase();
        const noteTitle = (n.title || '').toLowerCase();
        if (!studentName.includes(q) && !probTitle.includes(q) && !noteTitle.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allNotes, selectedStudentId, selectedProblemId, filterPendingSocratic, searchQuery, groupProblems]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedStudentId, selectedProblemId, filterPendingSocratic, searchQuery]);

  const totalPages = Math.ceil(filteredNotes.length / pageSize) || 1;
  const paginatedNotes = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredNotes.slice(startIndex, startIndex + pageSize);
  }, [filteredNotes, currentPage, pageSize]);

  return (
    <div className="space-y-3.5 text-left select-none animate-fadeIn font-sans">
      <div className="bg-white border border-stone-200/90 rounded-2xl p-3 sm:p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 px-3 py-1.5 rounded-xl text-stone-600 w-56 sm:w-64 shadow-2xs focus-within:border-orange-500 focus-within:bg-white transition-all">
            <Search className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <input
              type="text"
              placeholder="Tìm theo học viên, bài tập..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none outline-none text-xs text-stone-800 placeholder-stone-400 w-full font-medium"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs text-stone-600">
            <span className="text-stone-400 font-semibold text-[11px] uppercase tracking-wider">Học viên:</span>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="px-2.5 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 outline-none focus:border-orange-500 cursor-pointer shadow-2xs max-w-[200px]"
            >
              <option value="all">Tất cả học viên ({studentsWithData.length})</option>
              {studentsWithData.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-stone-600">
            <span className="text-stone-400 font-semibold text-[11px] uppercase tracking-wider">Bài tập:</span>
            <select
              value={selectedProblemId}
              onChange={(e) => setSelectedProblemId(e.target.value)}
              className="px-2.5 py-1.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-700 outline-none focus:border-orange-500 cursor-pointer shadow-2xs max-w-[220px]"
            >
              <option value="all">Tất cả bài tập ({problemsWithData.length})</option>
              {problemsWithData.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.count})
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-1.5 text-xs font-bold text-amber-800 cursor-pointer select-none bg-amber-50/70 border border-amber-200/80 px-2.5 py-1.5 rounded-xl hover:bg-amber-100/70 transition-colors shadow-2xs">
            <input
              type="checkbox"
              checked={filterPendingSocratic}
              onChange={(e) => setFilterPendingSocratic(e.target.checked)}
              className="accent-orange-500 cursor-pointer rounded"
            />
            <span>Chờ phản hồi Socratic</span>
          </label>
        </div>

        <div className="flex items-center gap-2.5">
          {(selectedStudentId !== 'all' || selectedProblemId !== 'all' || filterPendingSocratic || searchQuery) && (
            <button
              onClick={() => {
                setSelectedStudentId('all');
                setSelectedProblemId('all');
                setFilterPendingSocratic(false);
                setSearchQuery('');
              }}
              className="text-xs text-orange-600 font-bold hover:underline cursor-pointer bg-transparent border-none"
            >
              Đặt lại bộ lọc
            </button>
          )}

          <button
            onClick={fetchNotes}
            disabled={loading}
            className="px-3.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border border-stone-200 shadow-2xs disabled:opacity-50"
            title="Làm mới danh sách sổ tay"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-3 text-red-700 text-xs font-semibold">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3 bg-white rounded-2xl border border-stone-200">
          <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
          <p className="text-xs text-stone-500 font-bold">Đang tải sổ tay lý thuyết của các học viên...</p>
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3 bg-white rounded-2xl border border-dashed border-stone-200 text-center p-6">
          <BookOpen className="w-10 h-10 text-stone-300" />
          <h4 className="text-sm font-bold text-stone-700">Chưa có sổ tay lý thuyết nào phù hợp</h4>
          <p className="text-xs text-stone-400 max-w-md">
            Sổ tay lý thuyết sẽ tự động được tạo khi học viên gặp bài nộp sai và mở "Sổ tay lý thuyết".
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-3">
            {paginatedNotes.map((note) => {
              const items = note.items || [];
              const socraticItems = items.filter((it) => it.type === 'SOCRATIC');
              const pendingSocraticCount =
                note.pendingSocraticCount !== undefined
                  ? note.pendingSocraticCount
                  : socraticItems.filter(
                      (it) =>
                        it.userResponse &&
                        (it.userResponse.status === 'PENDING_REVIEW' ||
                          it.userResponse.status === 'SUBMITTED')
                    ).length;
              const feedbacks = note.feedbacks || [];
              const mcqStats = note.mcqStats;

              const createdDate = new Date(note.createdAt);
              const actualTimeDisplay = !isNaN(createdDate.getTime())
                ? `${createdDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} ${createdDate.toLocaleDateString('vi-VN')}`
                : note.createdAt;

              const problemTitle =
                note.problem?.title ||
                groupProblems.find((p) => p.id === note.problemId)?.title;

              return (
                <div
                  key={note.id}
                  onClick={() => {
                    setSelectedModalNote(note);
                    setModalTab('theory');
                  }}
                  className="bg-white border border-stone-200 hover:border-orange-300 rounded-2xl shadow-2xs hover:shadow-sm p-4 transition-all cursor-pointer text-left group"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-800 text-[10.5px] font-black uppercase font-mono">
                          v{note.version}
                        </span>
                        <h4 className="text-sm font-black text-stone-900 group-hover:text-orange-600 transition-colors">
                          {note.title}
                        </h4>
                        {problemTitle && (
                          <span className="text-xs text-stone-500 font-medium">
                            • Bài tập: <strong className="text-stone-800">{problemTitle}</strong>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-stone-500 font-medium">
                        <span className="flex items-center gap-1.5 font-bold text-stone-700">
                          <User className="w-3.5 h-3.5 text-stone-400" />
                          {note.student?.name} {note.student?.email ? `(${note.student.email})` : ''}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-[11px] text-stone-600 font-bold bg-stone-100 px-2 py-0.5 rounded-md">
                          <Clock className="w-3.5 h-3.5 text-stone-400" />
                          <span>Thời gian gửi: {actualTimeDisplay}</span>
                        </span>
                        {pendingSocraticCount > 0 && (
                          <span className="px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-[10.5px] font-bold flex items-center gap-1">
                            <MessageSquare className="w-3 h-3 text-amber-600" />
                            <span>{pendingSocraticCount} câu Socratic chờ phản hồi</span>
                          </span>
                        )}
                        {mcqStats && (
                          <span className="px-2 py-0.5 bg-stone-100 border border-stone-200 text-stone-700 rounded-lg text-[10.5px] font-bold">
                            Trắc nghiệm: {mcqStats.correct}/{mcqStats.total} đúng
                          </span>
                        )}
                        {feedbacks.length > 0 && (
                          <span className="px-2 py-0.5 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg text-[10.5px] font-bold">
                            {feedbacks.length} phản hồi từ GV
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedModalNote(note);
                          setModalTab('theory');
                        }}
                        className="px-3.5 py-1.5 bg-orange-50 text-orange-700 hover:bg-orange-500 hover:text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 border-none cursor-pointer group-hover:bg-orange-500 group-hover:text-white"
                      >
                        <span>Xem chi tiết sổ tay & phản hồi</span>
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredNotes.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 bg-white border border-stone-200/90 rounded-2xl text-xs text-stone-600 font-sans select-none shadow-xs mt-1">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  Hiển thị <strong className="text-stone-900 font-mono">{(currentPage - 1) * pageSize + 1}</strong> - <strong className="text-stone-900 font-mono">{Math.min(currentPage * pageSize, filteredNotes.length)}</strong> trong tổng số <strong className="text-stone-900 font-mono">{filteredNotes.length}</strong> sổ tay
                </span>
                <div className="flex items-center gap-1.5 text-xs text-stone-500">
                  <span>• Giới hạn:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1 bg-stone-50 border border-stone-200 rounded-lg text-xs font-bold text-stone-700 outline-none focus:border-orange-500 cursor-pointer shadow-2xs"
                  >
                    <option value={5}>5 / trang</option>
                    <option value={10}>10 / trang</option>
                    <option value={20}>20 / trang</option>
                    <option value={50}>50 / trang</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 disabled:hover:bg-stone-100 text-stone-700 rounded-xl font-bold transition-all cursor-pointer disabled:cursor-not-allowed border border-stone-200 text-xs flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Trang trước</span>
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                    .reduce<(number | string)[]>((acc, p, idx, arr) => {
                      if (idx > 0 && (p as number) - (arr[idx - 1] as number) > 1) {
                        acc.push('...');
                      }
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((item, idx) =>
                      typeof item === 'string' ? (
                        <span key={`ellipsis-${idx}`} className="px-1 text-stone-400 font-mono text-xs">
                          ...
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setCurrentPage(item)}
                          className={`w-7 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                            currentPage === item
                              ? 'bg-orange-500 text-white border-orange-500 shadow-2xs font-mono font-black'
                              : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-200'
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 disabled:opacity-40 disabled:hover:bg-stone-100 text-stone-700 rounded-xl font-bold transition-all cursor-pointer disabled:cursor-not-allowed border border-stone-200 text-xs flex items-center gap-1"
                >
                  <span>Trang tiếp</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {selectedModalNote && (
        <div className="fixed inset-0 z-50 bg-stone-100 flex flex-col overflow-hidden animate-fadeIn font-sans">
          <div className="bg-white border-b border-stone-200 px-6 py-3.5 flex items-center justify-between shadow-xs shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setSelectedModalNote(null)}
                className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-none shrink-0"
                title="Quay lại danh sách sổ tay"
              >
                <ArrowLeft className="w-4 h-4 text-stone-600" />
                <span>Quay lại danh sách</span>
              </button>

              <div className="h-6 w-px bg-stone-200 mx-1 hidden sm:block" />

              <div className="min-w-0 text-left">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-800 text-[10px] font-black uppercase font-mono">
                    v{selectedModalNote.version}
                  </span>
                  <h2 className="text-sm md:text-base font-extrabold text-stone-900 truncate max-w-xl">
                    {selectedModalNote.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-stone-500 font-medium mt-0.5 flex-wrap">
                  <span className="font-bold text-stone-800">
                    Học viên: {selectedModalNote.student?.name}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1 text-stone-600 font-semibold">
                    <Clock className="w-3 h-3 text-stone-400" />
                    Thời gian gửi:{' '}
                    {new Date(selectedModalNote.createdAt).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}{' '}
                    {new Date(selectedModalNote.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                  {selectedModalNote.problem && (
                    <>
                      <span>•</span>
                      <span>
                        Bài tập: <strong className="text-stone-800">{selectedModalNote.problem.title}</strong>
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setModalTab('theory')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                    modalTab === 'theory'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900 bg-transparent'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>1. Lý thuyết & Đối chiếu code</span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalTab('practice')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none flex items-center gap-1.5 ${
                    modalTab === 'practice'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900 bg-transparent'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>2. Kết quả Trắc nghiệm & Socratic</span>
                  {(() => {
                    const socraticItems = (selectedModalNote.items || []).filter((i) => i.type === 'SOCRATIC');
                    const pendingCount = socraticItems.filter(
                      (it) =>
                        it.userResponse &&
                        (it.userResponse.status === 'PENDING_REVIEW' || it.userResponse.status === 'SUBMITTED')
                    ).length;
                    return pendingCount > 0 ? (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-black">
                        {pendingCount}
                      </span>
                    ) : null;
                  })()}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSelectedModalNote(null)}
                className="p-2 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-all cursor-pointer border-none bg-transparent"
                title="Đóng chi tiết (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto bg-stone-100/70 p-6 md:p-8 text-left">
            <div className="max-w-5xl mx-auto space-y-6 pb-20">

              {modalTab === 'theory' && (
                <div className="space-y-6 animate-fadeIn">
                  <div className="p-5 bg-gradient-to-r from-orange-50 via-amber-50/60 to-white border border-orange-200 rounded-3xl space-y-3 shadow-xs text-left">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-orange-500" />
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-orange-700">
                        TỔNG HỢP KIẾN THỨC CẦN CỦNG CỐ CỦA HỌC VIÊN
                      </span>
                    </div>
                    <h3 className="text-base md:text-lg font-black text-stone-900 leading-snug">
                      {selectedModalNote.title}
                    </h3>
                    {selectedModalNote.summary && (
                      <p className="text-xs text-stone-700 leading-relaxed font-medium bg-white/70 p-3 rounded-xl border border-orange-100/80">
                        {selectedModalNote.summary}
                      </p>
                    )}
                    {selectedModalNote.errorSignatures && selectedModalNote.errorSignatures.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-bold text-stone-500 mr-1">Các lỗi ghi nhận:</span>
                        {selectedModalNote.errorSignatures.map((sig, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-lg font-mono text-[10.5px] font-bold bg-white text-orange-700 border border-orange-200 shadow-2xs"
                          >
                            {sig}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-5">
                    {(selectedModalNote.theorySections || []).map((sec, secIdx) => (
                      <div
                        key={secIdx}
                        className="bg-white border border-stone-200 rounded-3xl shadow-xs overflow-hidden text-left space-y-4 p-6"
                      >
                        <div className="flex items-center justify-between border-b border-stone-150 pb-3.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white font-black text-xs flex items-center justify-center shadow-xs">
                              {secIdx + 1}
                            </span>
                            <div>
                              <h4 className="font-black text-sm md:text-base text-stone-900">{sec.skill}</h4>
                              <span className="text-[10px] font-bold text-stone-400">
                                Chuyên đề học tập #{secIdx + 1}
                              </span>
                            </div>
                          </div>
                        </div>

                        {sec.problemOverview && (
                          <div className="p-4.5 bg-gradient-to-r from-amber-50/70 via-orange-50/40 to-white border border-amber-200/90 rounded-2xl space-y-3 text-left shadow-2xs">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                                  <Target className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[11px] font-black uppercase tracking-wider text-amber-950">
                                  Khái quát bài toán & Kết quả cần đạt được
                                </span>
                              </div>
                              <span className="text-[10px] font-bold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-md border border-amber-200">
                                Đề bài & Test case mẫu
                              </span>
                            </div>

                            <div className="space-y-2.5 pl-8">
                              {typeof sec.problemOverview === 'object' && sec.problemOverview.summary && (
                                <div className="space-y-1">
                                  <span className="text-[10.5px] font-extrabold text-stone-600 block uppercase tracking-wide">
                                    Mục tiêu bài toán cần giải quyết:
                                  </span>
                                  <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium">
                                    {renderFormattedPoint(sec.problemOverview.summary)}
                                  </p>
                                </div>
                              )}

                              {typeof sec.problemOverview === 'object' && sec.problemOverview.expectedOutput && (
                                <div className="space-y-1 pt-1.5 border-t border-amber-100">
                                  <span className="text-[10.5px] font-extrabold text-stone-600 block uppercase tracking-wide">
                                    Kết quả kỳ vọng (Dựa trên test case mẫu):
                                  </span>
                                  <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium">
                                    {renderFormattedPoint(sec.problemOverview.expectedOutput)}
                                  </p>
                                </div>
                              )}

                              {typeof sec.problemOverview === 'string' && (
                                <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium">
                                  {renderFormattedPoint(sec.problemOverview)}
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {sec.errorDiagnosis && (
                          <div className="p-4 bg-rose-50/80 border border-rose-200 rounded-2xl space-y-1.5">
                            <div className="flex items-center gap-1.5 text-rose-800 font-black text-[11px] uppercase tracking-wide">
                              <AlertTriangle className="w-4 h-4 text-rose-600" />
                              <span>Nhận diện lỗi sai của học viên:</span>
                            </div>
                            <p className="text-xs text-rose-950 leading-relaxed font-medium pl-5">
                              {sec.errorDiagnosis}
                            </p>
                          </div>
                        )}

                        {(() => {
                          const parsed = parseStructuredTheory(sec.theory);
                          return (
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5 text-stone-800 font-extrabold text-[11px] uppercase tracking-wide">
                                  <BookOpen className="w-4 h-4 text-orange-500" />
                                  <span>Lý thuyết trọng tâm & Nguyên tắc khắc phục:</span>
                                </div>
                                <span className="text-[10px] font-bold text-stone-500 bg-stone-100 px-2.5 py-0.5 rounded-full border border-stone-200/80">
                                  Kiến thức chuẩn hóa
                                </span>
                              </div>

                              <div className="space-y-3">
                                {parsed.mechanism && (
                                  <div className="p-4 bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-white border border-blue-200/80 rounded-2xl shadow-2xs space-y-2 text-left">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                                        <Cpu className="w-3.5 h-3.5" />
                                      </div>
                                      <span className="text-[11px] font-black uppercase tracking-wider text-blue-900">
                                        Bản chất cơ chế hoạt động
                                      </span>
                                    </div>
                                    <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium pl-8">
                                      {renderFormattedPoint(parsed.mechanism)}
                                    </p>
                                  </div>
                                )}

                                {parsed.standardRule && (
                                  <div className="p-4 bg-gradient-to-r from-emerald-50/70 via-teal-50/40 to-white border border-emerald-200/80 rounded-2xl shadow-2xs space-y-2 text-left">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                      </div>
                                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
                                        Quy tắc chuẩn & Lưu ý bắt buộc
                                      </span>
                                    </div>
                                    <p className="text-xs text-stone-850 leading-relaxed font-sans font-medium pl-8">
                                      {renderFormattedPoint(parsed.standardRule)}
                                    </p>
                                  </div>
                                )}

                                {parsed.steps.length > 0 && (
                                  <div className="p-4 bg-gradient-to-r from-amber-50/60 via-orange-50/30 to-white border border-amber-200/80 rounded-2xl shadow-2xs space-y-3 text-left">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                                        <Layers className="w-3.5 h-3.5" />
                                      </div>
                                      <span className="text-[11px] font-black uppercase tracking-wider text-orange-950">
                                        Quy trình các bước khắc phục
                                      </span>
                                    </div>

                                    <div className="space-y-2 pt-1">
                                      {parsed.steps.map((st, sIdx) => (
                                        <div
                                          key={sIdx}
                                          className="flex items-start gap-3 p-3 bg-white rounded-xl border border-stone-200 shadow-2xs hover:border-orange-300 transition-colors"
                                        >
                                          <div className="w-6 h-6 rounded-lg bg-orange-500 text-white font-black text-[11px] flex items-center justify-center shrink-0 shadow-xs">
                                            {st.stepNumber || sIdx + 1}
                                          </div>
                                          <div className="text-xs text-stone-850 leading-relaxed font-sans font-medium flex-1">
                                            <span className="font-bold text-stone-900 mr-1.5">
                                              Bước {st.stepNumber || sIdx + 1}:
                                            </span>
                                            {renderFormattedPoint(st.content)}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {parsed.otherPoints.length > 0 && (
                                  <div className="p-4 bg-stone-50/80 border border-stone-200 rounded-2xl shadow-2xs space-y-2 text-left">
                                    <div className="flex items-center gap-2">
                                      <div className="w-6 h-6 rounded-lg bg-stone-200 text-stone-700 flex items-center justify-center shrink-0">
                                        <Info className="w-3.5 h-3.5" />
                                      </div>
                                      <span className="text-[11px] font-black uppercase tracking-wider text-stone-800">
                                        Kiến thức bổ trợ
                                      </span>
                                    </div>
                                    <div className="space-y-2 pl-8">
                                      {parsed.otherPoints.map((pt, pIdx) => (
                                        <p key={pIdx} className="text-xs text-stone-850 leading-relaxed font-sans font-medium">
                                          {renderFormattedPoint(pt)}
                                        </p>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        <div className="space-y-2.5 pt-1">
                          <div className="flex items-center gap-1.5 text-stone-800 font-extrabold text-[11px] uppercase tracking-wide">
                            <Lightbulb className="w-4 h-4 text-amber-500" />
                            <span>Ví dụ minh họa đối chiếu (Chuẩn IDE, có số dòng thứ tự):</span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="p-4 bg-rose-50/30 rounded-2xl border border-rose-200 space-y-3 flex flex-col justify-between text-left">
                              <FormattedCodeBlock
                                code={sec.yourMistake?.codeSnippet || '// (Không có đoạn trích)'}
                                variant="error"
                                title="❌ Đoạn code học viên nộp lỗi"
                              />
                              {sec.yourMistake?.explanation && (
                                <p className="text-[11px] text-stone-700 font-sans leading-relaxed pt-2 border-t border-rose-150">
                                  <strong className="text-rose-800 font-bold">Tại sao sai:</strong>{' '}
                                  {sec.yourMistake.explanation}
                                </p>
                              )}
                            </div>

                            <div className="p-4 bg-emerald-50/30 rounded-2xl border border-emerald-200 space-y-3 flex flex-col justify-between text-left">
                              <FormattedCodeBlock
                                code={sec.contrastExample?.correctedCode || '// (Code chuẩn minh họa)'}
                                variant="correct"
                                title="✓ Ví dụ tương tự (Bài toán khác)"
                                subtitle={sec.contrastExample?.problemContext || undefined}
                              />
                              {sec.contrastExample?.comparisonExplanation && (
                                <p className="text-[11px] text-stone-700 font-sans leading-relaxed pt-2 border-t border-emerald-150">
                                  <strong className="text-emerald-800 font-bold">Bài học đối chiếu:</strong>{' '}
                                  {sec.contrastExample.comparisonExplanation}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        {sec.keyTakeaways && sec.keyTakeaways.length > 0 && (
                          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl text-xs space-y-2">
                            <strong className="text-[11px] font-black text-amber-900 flex items-center gap-1.5 uppercase tracking-wide">
                              📌 Ghi nhớ cốt lõi:
                            </strong>
                            <ul className="list-disc pl-5 space-y-1 text-amber-950 text-[11.5px] font-medium leading-relaxed">
                              {sec.keyTakeaways.map((take, tIdx) => (
                                <li key={tIdx}>{take}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {modalTab === 'practice' && (
                <div className="space-y-6 animate-fadeIn">
                  {(() => {
                    const mcqItems = (selectedModalNote.items || []).filter((i) => i.type === 'MCQ');
                    if (mcqItems.length === 0) return null;

                    const mcqAnswered = mcqItems.filter((i) => i.userResponse && i.userResponse.selectedIndex !== undefined).length;
                    const mcqCorrect = mcqItems.filter((i) => i.userResponse?.isCorrect).length;

                    return (
                      <div className="bg-white border border-stone-200 rounded-3xl p-6 shadow-xs space-y-4">
                        <div className="flex items-center justify-between border-b border-stone-150 pb-3">
                          <h4 className="text-sm font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>Kết quả Trắc nghiệm Củng cố MCQ ({mcqItems.length})</span>
                          </h4>
                          <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                            Đúng {mcqCorrect}/{mcqItems.length} câu
                          </span>
                        </div>

                        <div className="space-y-3.5">
                          {mcqItems.map((item, idx) => {
                            const resp = item.userResponse;
                            const isAnswered = Boolean(resp && resp.selectedIndex !== undefined);
                            const isCorrect = resp?.isCorrect;

                            return (
                              <div
                                key={item.id}
                                className="p-4 bg-stone-50/60 border border-stone-200 rounded-2xl space-y-2.5 text-left"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <p className="text-xs font-bold text-stone-900">
                                    Câu {idx + 1}: {item.question}
                                  </p>
                                  {isAnswered ? (
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                                        isCorrect
                                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                          : 'bg-rose-100 text-rose-800 border border-rose-200'
                                      }`}
                                    >
                                      {isCorrect ? '✓ Đúng' : '✕ Sai'}
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-500 text-[10.5px] font-bold">
                                      Chưa làm
                                    </span>
                                  )}
                                </div>

                                {item.options && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                                    {item.options.map((opt, optIdx) => {
                                      const isChosen = resp?.selectedIndex === optIdx;
                                      const isRightAnswer = item.correctIndex === optIdx;

                                      return (
                                        <div
                                          key={optIdx}
                                          className={`p-2.5 rounded-xl border text-xs font-medium ${
                                            isRightAnswer
                                              ? 'border-emerald-300 bg-emerald-50 text-emerald-950 font-bold'
                                              : isChosen && !isRightAnswer
                                              ? 'border-rose-300 bg-rose-50 text-rose-950 line-through'
                                              : 'border-stone-200 bg-white text-stone-600'
                                          }`}
                                        >
                                          <span className="font-mono mr-1.5 font-bold">
                                            {String.fromCharCode(65 + optIdx)}.
                                          </span>
                                          <span>{opt}</span>
                                          {isChosen && (
                                            <span className="ml-2 text-[10px] font-bold font-sans text-rose-700">
                                              (Học viên chọn)
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {item.explanation && (
                                  <div className="p-2.5 bg-white border border-stone-200 rounded-xl text-[11px] text-stone-600 font-medium">
                                    <strong className="text-stone-800">Giải thích:</strong> {item.explanation}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {(() => {
                    const socraticItems = (selectedModalNote.items || []).filter((i) => i.type === 'SOCRATIC');
                    if (socraticItems.length === 0) return null;

                    return (
                      <div className="bg-white border border-stone-200 rounded-3xl p-6 shadow-xs space-y-4">
                        <div className="border-b border-stone-150 pb-3">
                          <h4 className="text-sm font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                            <MessageSquare className="w-4 h-4 text-amber-600" />
                            <span>CÂU HỎI GỢI MỞ SOCRATIC & PHẢN HỒI GIẢNG VIÊN</span>
                          </h4>
                          <p className="text-xs text-stone-500 mt-0.5">
                            Mỗi câu hỏi tự luận có ô phản hồi riêng biệt khi bấm "Phản hồi". Giảng viên có thể nhận xét và gửi câu hỏi mở rộng tiếp theo.
                          </p>
                        </div>

                        <div className="space-y-4">
                          {socraticItems.map((item, idx) => {
                            const resp = item.userResponse;
                            const hasSubmitted = Boolean(resp?.answerText);

                            const respFeedbacks = resp?.feedbacks || [];
                            const noteMatchingFeedbacks = (selectedModalNote.feedbacks || []).filter(
                              (fb: any) => fb.responseId && resp?.id && fb.responseId === resp.id
                            );
                            const combinedMap = new Map<string, any>();
                            [...respFeedbacks, ...noteMatchingFeedbacks].forEach((fb) => {
                              if (fb?.id) combinedMap.set(fb.id, fb);
                            });
                            const thisQuestionFeedbacks: TheoryResponseFeedback[] = Array.from(combinedMap.values());
                            const hasTeacherFeedback = thisQuestionFeedbacks.length > 0 || resp?.status === 'REVIEWED';

                            return (
                              <div
                                key={item.id}
                                className="p-5 bg-amber-50/30 border border-amber-200/90 rounded-2xl space-y-3.5 text-left"
                              >
                                <div className="space-y-1">
                                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[10.5px] font-black uppercase font-mono">
                                        Socratic #{idx + 1}
                                      </span>
                                      <h5 className="text-xs md:text-sm font-bold text-stone-900">{item.question}</h5>
                                    </div>

                                    <div>
                                      {hasSubmitted ? (
                                        hasTeacherFeedback ? (
                                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full text-[10.5px] font-bold flex items-center gap-1 shrink-0">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                            Đã phản hồi
                                          </span>
                                        ) : (
                                          <span className="px-2.5 py-1 bg-amber-100 text-amber-900 border border-amber-300 rounded-full text-[10.5px] font-bold flex items-center gap-1 shrink-0">
                                            <Clock className="w-3 h-3 text-amber-700" />
                                            Chờ phản hồi
                                          </span>
                                        )
                                      ) : (
                                        <span className="px-2.5 py-1 bg-stone-100 text-stone-500 rounded-full text-[10.5px] font-bold shrink-0">
                                          Chưa trả lời
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {item.purpose && (
                                    <p className="text-[11px] text-stone-500 italic pl-1">
                                      Mục đích gợi mở: {item.purpose}
                                    </p>
                                  )}
                                </div>

                                <div className="p-3.5 bg-white border border-amber-200/80 rounded-xl space-y-1.5">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-bold text-stone-700">Câu trả lời của học viên:</span>
                                    {hasSubmitted && (
                                      <span className="text-[10.5px] text-stone-400 font-mono">
                                        Nộp lúc: {new Date(resp!.updatedAt).toLocaleString('vi-VN')}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-stone-850 whitespace-pre-wrap font-medium leading-relaxed bg-stone-50/70 p-3 rounded-lg border border-stone-150">
                                    {resp?.answerText || 'Học viên chưa gửi câu trả lời cho câu hỏi này.'}
                                  </p>
                                </div>

                                {thisQuestionFeedbacks.length > 0 && (
                                  <div className="p-3.5 bg-blue-50/50 border border-blue-200 rounded-xl space-y-2.5">
                                    <span className="text-[10.5px] font-bold text-blue-900 uppercase flex items-center gap-1">
                                      <MessageSquare className="w-3 h-3 text-blue-600" />
                                      Lịch sử phản hồi của giảng viên ({thisQuestionFeedbacks.length}):
                                    </span>
                                    <div className="space-y-2">
                                      {thisQuestionFeedbacks.map((fb) => (
                                        <div key={fb.id} className="p-3 bg-white border border-blue-150 rounded-lg text-xs space-y-1">
                                          <div className="flex items-center justify-between text-[10.5px] text-stone-400">
                                            <strong className="text-blue-800">{fb.teacherName || 'Giáo viên'}</strong>
                                            <span>{new Date(fb.createdAt).toLocaleString('vi-VN')}</span>
                                          </div>
                                          <p className="text-stone-800 leading-relaxed font-normal">{fb.feedbackText}</p>
                                          {fb.socraticFollowUp && (
                                            <div className="p-2 bg-amber-50 border border-amber-200 rounded-md text-amber-900 text-[11px] mt-1 font-medium">
                                              <strong>Câu hỏi gợi mở tiếp theo:</strong> {fb.socraticFollowUp}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div className="flex justify-end pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setExpandedSocraticReplyItemId(
                                        expandedSocraticReplyItemId === item.id ? null : item.id
                                      );
                                    }}
                                    className="px-3.5 py-1.5 bg-white hover:bg-orange-50 text-orange-600 hover:text-orange-700 border border-orange-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs active:scale-95"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5 text-orange-500" />
                                    <span>
                                      {expandedSocraticReplyItemId === item.id
                                        ? 'Đóng ô phản hồi'
                                        : 'Phản hồi câu này'}
                                    </span>
                                    <ChevronDown
                                      className={`w-3.5 h-3.5 transition-transform ${
                                        expandedSocraticReplyItemId === item.id ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </button>
                                </div>

                                {expandedSocraticReplyItemId === item.id && (
                                  <div className="mt-2 p-4 bg-orange-50/60 border border-orange-200 rounded-2xl space-y-3 animate-fadeIn">
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-bold text-orange-950 flex items-center gap-1.5">
                                        <Send className="w-3.5 h-3.5 text-orange-600" />
                                        <span>Nhập phản hồi riêng cho câu hỏi Socratic #{idx + 1}</span>
                                      </span>
                                    </div>

                                    {socraticSuccess[item.id] && (
                                      <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>{socraticSuccess[item.id]}</span>
                                      </div>
                                    )}

                                    <div className="space-y-2">
                                      <textarea
                                        rows={3}
                                        placeholder="Nhập nhận xét / định hướng suy nghĩ cho học viên về câu trả lời này..."
                                        value={socraticInputs[item.id]?.text || ''}
                                        onChange={(e) =>
                                          handleSocraticInputChange(item.id, 'text', e.target.value)
                                        }
                                        className="w-full p-3 bg-white border border-stone-200 rounded-xl text-xs outline-none focus:border-orange-500 focus:bg-white resize-y font-normal"
                                      />

                                      <input
                                        type="text"
                                        placeholder="Câu hỏi gợi mở tiếp theo (không bắt buộc)..."
                                        value={socraticInputs[item.id]?.followUp || ''}
                                        onChange={(e) =>
                                          handleSocraticInputChange(item.id, 'followUp', e.target.value)
                                        }
                                        className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs outline-none focus:border-orange-500 focus:bg-white font-normal"
                                      />

                                      <div className="flex items-center justify-end gap-2 pt-1">
                                        <button
                                          type="button"
                                          onClick={() => setExpandedSocraticReplyItemId(null)}
                                          className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold cursor-pointer border-none"
                                        >
                                          Hủy
                                        </button>
                                        <button
                                          type="button"
                                          disabled={
                                            !socraticInputs[item.id]?.text?.trim() ||
                                            socraticInputs[item.id]?.submitting
                                          }
                                          onClick={() =>
                                            submitSocraticFeedback(selectedModalNote.id, item.id, resp?.id)
                                          }
                                          className="px-4 py-1.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer border-none"
                                        >
                                          {socraticInputs[item.id]?.submitting ? (
                                            <>
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                              <span>Đang gửi...</span>
                                            </>
                                          ) : (
                                            <>
                                              <Send className="w-3.5 h-3.5" />
                                              <span>Gửi nhận xét</span>
                                            </>
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

            </div>
          </div>
        </div>
      )}
    </div>
  );
};
