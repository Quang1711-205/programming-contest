import React, { useEffect, useState } from 'react';
import { subjectService, type Subject, type LessonProgress } from '../../services/subjectService';
import { X, Search, CheckCircle2, Clock, Lock, Users, Video, BookOpen, RefreshCw, Code, Play, AlertTriangle, Zap } from 'lucide-react';

interface StudentProgressModalProps {
  subject: Subject;
  initialLessonId?: string | null;
  onClose: () => void;
}

export const StudentProgressModal: React.FC<StudentProgressModalProps> = ({
  subject,
  initialLessonId,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'SESSIONS'>('OVERVIEW');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<{ lessons: any[]; students: any[]; progresses: LessonProgress[] } | null>(null);

  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [problemSessions, setProblemSessions] = useState<any[]>([]);

  const [selectedLessonId, setSelectedLessonId] = useState<string>(initialLessonId || 'ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithProgress, setOnlyWithProgress] = useState(true);

  const fetchProgressData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await subjectService.getTeacherSubjectProgress(subject.id);
      setData(res);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Không thể tải dữ liệu tiến độ học viên.');
    } finally {
      setLoading(false);
    }
  };

  const fetchProblemSessions = async () => {
    setSessionsLoading(true);
    try {
      const res = await subjectService.getTeacherProblemSessions({ subjectId: subject.id });
      if (res.success) {
        setProblemSessions(res.sessions || []);
      }
    } catch (err) {
      console.error('Failed to fetch problem sessions:', err);
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    fetchProgressData();
    fetchProblemSessions();
  }, [subject.id]);

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const formatDurationText = (seconds: number) => {
    if (!seconds || seconds <= 0) return '0 giây';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    if (m > 0) {
      return `${m} phút ${s} giây`;
    }
    return `${s} giây`;
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'Chưa có';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch (e) {
      return dateStr;
    }
  };

  if (!data && loading) {
    return (
      <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-sm w-full text-center space-y-4 shadow-2xl">
          <RefreshCw className="w-8 h-8 text-orange-500 animate-spin mx-auto" />
          <p className="text-xs font-bold text-stone-700">Đang tải dữ liệu tiến độ học viên...</p>
        </div>
      </div>
    );
  }

  const lessons = data?.lessons || [];
  const students = data?.students || [];
  const progresses = data?.progresses || [];

  const progressMap = new Map<string, LessonProgress>();
  progresses.forEach((p) => {
    progressMap.set(`${p.studentId}_${p.lessonId}`, p);
  });

  const filteredLessons = selectedLessonId === 'ALL'
    ? lessons
    : lessons.filter((l) => l.id === selectedLessonId);

  const filteredStudents = students.filter((std) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match = (
        std.name?.toLowerCase().includes(q) ||
        std.sbd?.toLowerCase().includes(q) ||
        std.username?.toLowerCase().includes(q) ||
        std.email?.toLowerCase().includes(q)
      );
      if (!match) return false;
    }

    if (onlyWithProgress) {
      const hasAnyProgress = lessons.some((les) => {
        const p: any = progressMap.get(`${std.id}_${les.id}`);
        return p && (p.watchedSeconds > 0 || p.lastPositionSeconds > 0 || p.isCompleted || (p.solvedProblems && p.solvedProblems > 0));
      });
      if (!hasAnyProgress) return false;
    }

    return true;
  });

  const filteredSessions = problemSessions.filter((sess) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      sess.student?.name?.toLowerCase().includes(q) ||
      sess.student?.sbd?.toLowerCase().includes(q) ||
      sess.problem?.title?.toLowerCase().includes(q)
    );
  });

  let completedSlots = 0;
  let inProgressSlots = 0;

  students.forEach((std) => {
    lessons.forEach((les) => {
      const p: any = progressMap.get(`${std.id}_${les.id}`);
      const duration = p?.durationSeconds || 0;
      const maxPos = p?.maxPositionSeconds || 0;
      const effDur = duration > 0 ? duration : 1;
      const videoPercent = Math.min(100, Math.round((maxPos / effDur) * 100));

      const totalProbs = les.problems?.length || p?.totalProblems || 0;
      const solvedProbs = p?.solvedProblems || 0;
      const isExerciseComp = totalProbs === 0 || solvedProbs >= totalProbs;

      const hasInteracted = Boolean(
        p && (
          (p.watchedSeconds && p.watchedSeconds > 0) ||
          (p.lastPositionSeconds && p.lastPositionSeconds > 0) ||
          p.lastWatchedAt ||
          solvedProbs > 0
        )
      );

      const isVideoComp = !les.videoUrl || videoPercent >= 80;
      const isLessonComp = hasInteracted && Boolean(p?.isCompleted || (isVideoComp && isExerciseComp));

      if (isLessonComp) {
        completedSlots++;
      } else if (hasInteracted) {
        inProgressSlots++;
      }
    });
  });

  return (
    <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white border border-stone-200 rounded-3xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-stone-900">
                Thống Kê Tiến Độ & Thời Gian Làm Bài — {subject.name} ({subject.code})
              </h2>
              <p className="text-xs text-stone-500 font-medium">
                Theo dõi thời gian xem video bài giảng và thời gian thực chiến làm bài tập của từng sinh viên.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-3 bg-white border-b border-stone-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('OVERVIEW')}
              className={`px-4 py-2 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
                activeTab === 'OVERVIEW'
                  ? 'border-orange-600 text-orange-700 bg-orange-50/60'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Tiến Độ Học Phần & Bài Học</span>
            </button>

            <button
              onClick={() => setActiveTab('SESSIONS')}
              className={`px-4 py-2 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
                activeTab === 'SESSIONS'
                  ? 'border-orange-600 text-orange-700 bg-orange-50/60'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <Code className="w-4 h-4" />
              <span>Nhật Ký Thời Gian Làm Bài Tập ({problemSessions.length})</span>
            </button>
          </div>

          <button
            onClick={() => {
              fetchProgressData();
              fetchProblemSessions();
            }}
            className="px-3 py-1 bg-white hover:bg-stone-50 border border-stone-200 rounded-xl text-stone-700 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-2xs mb-1"
          >
            <RefreshCw className="w-3.5 h-3.5 text-stone-500" />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="px-6 py-2.5 bg-stone-100/60 border-b border-stone-200/80 flex items-center justify-between gap-4 text-xs font-bold text-stone-700 shrink-0">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-blue-600" />
              <span>Tổng học viên: <strong>{students.length}</strong></span>
            </span>

            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Đã xong bài: <strong className="text-emerald-700">{completedSlots}</strong></span>
            </span>

            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Đang học: <strong className="text-amber-700">{inProgressSlots}</strong></span>
            </span>

            <span className="flex items-center gap-1.5">
              <Code className="w-4 h-4 text-purple-600" />
              <span>Phiên làm bài: <strong className="text-purple-700">{problemSessions.length}</strong></span>
            </span>
          </div>
        </div>

        <div className="p-6 pb-3 flex flex-col sm:flex-row items-center justify-between gap-4 shrink-0 bg-white">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Tìm tên, SBD, bài tập..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-stone-200 rounded-xl text-xs outline-none focus:border-orange-500 bg-stone-50 shadow-2xs font-medium"
              />
            </div>

            {activeTab === 'OVERVIEW' && (
              <>
                <select
                  value={selectedLessonId}
                  onChange={(e) => setSelectedLessonId(e.target.value)}
                  className="px-3 py-2 border border-stone-200 rounded-xl text-xs outline-none focus:border-orange-500 bg-stone-50 font-bold text-stone-700 shadow-2xs"
                >
                  <option value="ALL">-- Tất cả bài học ({lessons.length}) --</option>
                  {lessons.map((les) => (
                    <option key={les.id} value={les.id}>
                      {les.topic?.name ? `[${les.topic.name}] ` : ''}{les.title}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-2 text-xs font-bold text-stone-700 bg-stone-50 border border-stone-200 px-3 py-2 rounded-xl cursor-pointer shadow-2xs hover:bg-stone-100 transition-colors">
                  <input
                    type="checkbox"
                    checked={onlyWithProgress}
                    onChange={(e) => setOnlyWithProgress(e.target.checked)}
                    className="rounded text-orange-600 focus:ring-orange-500 w-3.5 h-3.5"
                  />
                  <span>Chỉ hiện học viên có tiến trình thực tế</span>
                </label>
              </>
            )}
          </div>
        </div>

        {activeTab === 'OVERVIEW' && (
          <div className="flex-1 overflow-y-auto px-6 pb-6">
            {error ? (
              <div className="p-8 text-center text-rose-600 font-bold text-xs bg-rose-50 rounded-2xl border border-rose-200">
                {error}
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="p-12 text-center text-stone-400 italic text-xs bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                Không tìm thấy học viên nào khớp với tìm kiếm.
              </div>
            ) : (
              <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-100/80 text-stone-700 font-extrabold border-b border-stone-200">
                      <th className="py-3 px-4">Học viên / SBD</th>
                      <th className="py-3 px-4">Bài học</th>
                      <th className="py-3 px-4 text-center">Video bài giảng</th>
                      <th className="py-3 px-4 text-center">Bài tập thực hành</th>
                      <th className="py-3 px-4 text-center">Trạng thái bài học</th>
                      <th className="py-3 px-4 text-right">Lần học gần nhất</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/80 bg-white font-medium">
                    {filteredStudents.flatMap((std) =>
                      filteredLessons
                        .filter((les) => {
                          if (!onlyWithProgress) return true;
                          const prog: any = progressMap.get(`${std.id}_${les.id}`);
                          const duration = prog?.durationSeconds || 0;
                          const maxPos = prog?.maxPositionSeconds || 0;
                          const curPos = prog?.lastPositionSeconds || 0;
                          const solvedProbs = prog?.solvedProblems || 0;
                          const hasInteracted = Boolean(
                            prog && (
                              (prog.watchedSeconds && prog.watchedSeconds > 0) ||
                              (prog.lastPositionSeconds && prog.lastPositionSeconds > 0) ||
                              maxPos > 0 || curPos > 0 || duration > 0 ||
                              prog.lastWatchedAt ||
                              solvedProbs > 0
                            )
                          );
                          return hasInteracted;
                        })
                        .map((les) => {
                          const prog: any = progressMap.get(`${std.id}_${les.id}`);
                          const duration = prog?.durationSeconds || 0;
                          const maxPos = prog?.maxPositionSeconds || 0;
                          const curPos = prog?.lastPositionSeconds || 0;
                          const effDur = duration > 0 ? duration : 1;
                          const videoPercent = Math.min(100, Math.round((maxPos / effDur) * 100));

                          const totalProbs = les.problems?.length || prog?.totalProblems || 0;
                          const solvedProbs = prog?.solvedProblems || 0;
                          const isExerciseComp = totalProbs === 0 || solvedProbs >= totalProbs;

                          const hasInteracted = Boolean(
                            prog && (
                              (prog.watchedSeconds && prog.watchedSeconds > 0) ||
                              (prog.lastPositionSeconds && prog.lastPositionSeconds > 0) ||
                              maxPos > 0 || curPos > 0 || duration > 0 ||
                              prog.lastWatchedAt ||
                              solvedProbs > 0
                            )
                          );

                          const isVideoComp = !les.videoUrl || videoPercent >= 80;
                          const isLessonComp = hasInteracted && Boolean(prog?.isCompleted || (isVideoComp && isExerciseComp));

                          return (
                            <tr key={`${std.id}_${les.id}`} className="hover:bg-stone-50/80 transition-colors">
                              <td className="py-3 px-4 font-bold text-stone-900">
                                <div className="flex flex-col">
                                  <span>{std.name}</span>
                                  <span className="text-[10px] font-mono text-stone-400 font-semibold">
                                    {std.sbd || std.username || std.email}
                                  </span>
                                </div>
                              </td>

                              <td className="py-3 px-4 text-stone-800">
                                <div className="flex items-center gap-1.5 max-w-xs truncate" title={les.title}>
                                  <Video className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                  <span className="truncate">{les.title}</span>
                                </div>
                              </td>

                              <td className="py-3 px-4 text-center">
                                <div className="flex flex-col items-center gap-1">
                                  <div className="flex items-center gap-1.5">
                                    <div className="w-14 h-2 bg-stone-200 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          isVideoComp ? 'bg-emerald-500' : videoPercent > 0 ? 'bg-amber-500' : 'bg-stone-300'
                                        }`}
                                        style={{ width: `${Math.max(2, videoPercent)}%` }}
                                      />
                                    </div>
                                    <span className="font-mono font-bold text-[11px] text-stone-700">{videoPercent}%</span>
                                  </div>
                                  <span className="text-[10px] font-mono text-stone-400">
                                    {formatTime(curPos)} / {formatTime(duration)}
                                  </span>
                                </div>
                              </td>

                              <td className="py-3 px-4 text-center">
                                {totalProbs > 0 ? (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      isExerciseComp
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                                    }`}
                                  >
                                    {solvedProbs} / {totalProbs} bài ({Math.round((solvedProbs / totalProbs) * 100)}%)
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-stone-400 italic">Không có bài tập</span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-center">
                                {!hasInteracted ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-500 border border-stone-200">
                                    <span>Chưa học</span>
                                  </span>
                                ) : isLessonComp ? (
                                  prog?.completedVia === 'CHALLENGE' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-gradient-to-r from-amber-500 to-orange-600 text-white border border-amber-300 shadow-2xs">
                                      <Zap className="w-3.5 h-3.5 text-amber-200" />
                                      <span>✓ Vượt Thử thách</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>✓ Đã xong (Chuẩn)</span>
                                    </span>
                                  )
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                    <Clock className="w-3 h-3 text-amber-600" />
                                    <span>
                                      {!isVideoComp
                                        ? 'Cần xem video (≥80%)'
                                        : `Cần làm bài tập (${solvedProbs}/${totalProbs})`}
                                    </span>
                                  </span>
                                )}
                              </td>

                            <td className="py-3 px-4 text-right font-mono text-[10px] text-stone-500">
                              {formatDate(prog?.lastWatchedAt)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'SESSIONS' && (
          <div className="flex-1 overflow-y-auto px-6 pb-6">
            {sessionsLoading ? (
              <div className="p-12 text-center text-stone-500 font-bold text-xs space-y-2">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-orange-500" />
                <p>Đang tải lịch sử phiên làm bài tập...</p>
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="p-12 text-center text-stone-400 italic text-xs bg-stone-50 rounded-2xl border border-dashed border-stone-200">
                Chưa có dữ liệu làm bài tập nào của học viên.
              </div>
            ) : (
              <div className="border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-100/80 text-stone-700 font-extrabold border-b border-stone-200">
                      <th className="py-3 px-4">Học viên</th>
                      <th className="py-3 px-4">Đề bài tập</th>
                      <th className="py-3 px-4 text-center">Bắt đầu — Kết thúc</th>
                      <th className="py-3 px-4 text-center">Thời gian làm bài</th>
                      <th className="py-3 px-4 text-center">Lượt thử</th>
                      <th className="py-3 px-4 text-center">Kết quả</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/80 bg-white font-medium">
                    {filteredSessions.map((sess) => {
                      const isAC = sess.isSolved || sess.verdict === 'ACCEPTED' || sess.verdict === 'AC';
                      const isDoing = !sess.endTime && !sess.isSolved;

                      return (
                        <tr key={sess.id} className="hover:bg-stone-50/80 transition-colors">
                          <td className="py-3 px-4 font-bold text-stone-900">
                            <div className="flex flex-col">
                              <span>{sess.student?.name || 'Học viên'}</span>
                              <span className="text-[10px] font-mono text-stone-400 font-semibold">
                                {sess.student?.sbd || sess.student?.username || sess.student?.email}
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-4 font-bold text-stone-800">
                            <div className="flex items-center gap-1.5">
                              <Code className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                              <span>{sess.problem?.title || 'Bài tập'}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-center font-mono text-[10px] text-stone-600">
                            <div>{formatDate(sess.startTime)}</div>
                            <div className="text-stone-400">
                              {sess.endTime ? formatDate(sess.endTime) : '🔥 Đang mở làm bài'}
                            </div>
                          </td>

                          <td className="py-3 px-4 text-center font-mono font-bold text-stone-800">
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-stone-100 border border-stone-200 text-[11px]">
                              <Clock className="w-3 h-3 text-orange-500" />
                              <span>{formatDurationText(sess.durationSeconds)}</span>
                            </span>
                          </td>

                          <td className="py-3 px-4 text-center font-bold text-stone-700">
                            <span className="px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-[10px]">
                              {sess.attemptCount || 1} lần thử
                            </span>
                          </td>

                          <td className="py-3 px-4 text-center">
                            {isAC ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>AC ({sess.score || 100}đ)</span>
                              </span>
                            ) : isDoing ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 animate-pulse">
                                <span>Đang thực hiện...</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>{sess.verdict || 'Chưa đạt'} ({sess.score || 0}đ)</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
