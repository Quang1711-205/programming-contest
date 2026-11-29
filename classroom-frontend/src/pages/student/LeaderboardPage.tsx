import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { HeaderNav } from '../../components/shared/HeaderNav';
import api from '../../services/api';
import '../../styles/student-theme.css';
import { 
  Trophy, Crown, Medal, Search, ChevronLeft, ChevronRight, 
  User, Clock, LogOut, Award, Flame, RefreshCw
} from 'lucide-react';

interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  sbd: string | null;
  solvedCount: number;
  totalAttempts: number;
  avgRuntimeMs: number;
  lastSolvedAt: string | null;
}

export const LeaderboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { student, isAuthenticated, role, logout } = useAuthStore();

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [searchQuery, setSearchQuery] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    fetchLeaderboard();
  }, []);

  const fetchLeaderboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/problems/leaderboard');
      if (res.data && res.data.success) {
        setLeaderboard(res.data.leaderboard || []);
      } else {
        setError('Không thể tải bảng xếp hạng.');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.message || 'Có lỗi xảy ra khi tải dữ liệu xếp hạng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  const filteredLeaderboard = leaderboard.filter(entry => {
    const hasData = entry.totalAttempts > 0 || entry.solvedCount > 0;
    const matchesSearch = entry.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.sbd && entry.sbd.toLowerCase().includes(searchQuery.toLowerCase()));
    return hasData && matchesSearch;
  });

  const top1 = filteredLeaderboard[0] || null;
  const top2 = filteredLeaderboard[1] || null;
  const top3 = filteredLeaderboard[2] || null;

  const paginatedEntries = filteredLeaderboard.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  
  const totalPages = Math.ceil(filteredLeaderboard.length / itemsPerPage) || 1;

  return (
    <div className="student-theme min-h-screen bg-stone-50 text-stone-850 font-sans flex flex-col justify-between relative">
      <div className="absolute top-0 left-1/4 w-[35rem] h-[35rem] bg-orange-500/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[35rem] h-[35rem] bg-amber-500/5 rounded-full blur-[140px] pointer-events-none" />

      <HeaderNav activeTab="leaderboard" />

      <main className="flex-grow max-w-6xl w-full mx-auto p-6 z-10 space-y-8">
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-200 pb-5">
          <div className="space-y-1.5">
            <h2 className="text-xl font-black text-stone-900 tracking-wider">
              Bảng xếp hạng luyện tập
            </h2>
            <p className="text-xs text-stone-500 font-medium">
              Vinh danh những học sinh kiên trì luyện tập, giải nhiều bài nhất trên Đấu trường Arena.
            </p>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-60 select-none">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-400" />
              <input
                type="text"
                placeholder="Tìm học sinh..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-2 rounded-xl border border-stone-250 bg-stone-50/50 outline-none focus:border-orange-500 focus:bg-white transition-all text-xs font-medium"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-450 hover:text-stone-600 text-[10px] font-bold border-none bg-transparent cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <button 
              onClick={fetchLeaderboard}
              className="px-3.5 py-2 bg-white hover:bg-stone-100 border border-stone-250 text-stone-600 hover:text-stone-950 font-bold text-xs rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap"
              disabled={loading}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-orange-500' : ''}`} />
              Làm mới dữ liệu
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-4">
            <div className="w-10 h-10 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
            <p className="text-xs text-stone-400 font-bold animate-pulse">Đang thu thập và phân tích kết quả xếp hạng...</p>
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 p-6 rounded-2xl text-center text-xs text-red-655 font-bold">
            {error}
          </div>
        ) : (
          <>
            {!searchQuery && currentPage === 1 && filteredLeaderboard.length > 0 && (
              <div className="flex items-end justify-center gap-6 max-w-2xl mx-auto pt-8 pb-6 select-none">
                {top2 ? (
                  <div className="w-40 flex flex-col items-center animate-in slide-in-from-bottom-6 duration-700 delay-100">
                    <div className="relative mb-3 flex flex-col items-center">
                      <div className="w-14 h-14 rounded-full bg-slate-50 border-2 border-slate-200 flex items-center justify-center text-slate-500 shadow-md">
                        <User className="w-7 h-7" />
                      </div>
                      <div className="absolute -top-3 bg-slate-200 text-slate-800 text-[10px] font-black rounded-full px-2 py-0.5 shadow flex items-center gap-1 border border-slate-200">
                        <Medal className="w-3 h-3 text-slate-600 fill-slate-200" />
                        #2
                      </div>
                    </div>
                    <div className="text-center mb-2 min-w-0 w-full px-1">
                      <p className="text-xs font-extrabold text-stone-850 truncate">{top2.name}</p>
                      <p className="text-[10px] text-stone-400 font-semibold uppercase font-mono">ID: {top2.sbd || '-'}</p>
                    </div>
                    <div className="w-full h-24 bg-gradient-to-t from-slate-200/60 to-slate-100/40 border border-slate-200 rounded-t-2xl flex flex-col items-center justify-center p-3 shadow-sm">
                      <span className="text-base font-black text-slate-700 font-mono">{top2.solvedCount}</span>
                      <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider mt-0.5">BÀI AC</span>
                      <span className="text-[9px] text-slate-400 font-mono mt-1.5">{top2.avgRuntimeMs} ms/bài</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-40" />
                )}

                {top1 ? (
                  <div className="w-44 flex flex-col items-center animate-in slide-in-from-bottom-8 duration-700 z-10">
                    <div className="relative mb-4 flex flex-col items-center">
                      <div className="w-16 h-16 rounded-full bg-amber-50 border-2 border-amber-400 flex items-center justify-center text-orange-600 shadow-lg relative">
                        <User className="w-8 h-8" />
                        <Crown className="absolute -top-5.5 text-amber-500 fill-amber-400 w-6.5 h-6.5 drop-shadow-md" />
                      </div>
                      <div className="absolute -top-1 bg-amber-400 text-amber-950 text-[10px] font-black rounded-full px-2.5 py-0.5 shadow-md flex items-center gap-1 border border-amber-300">
                        <Trophy className="w-3 h-3 text-amber-950 fill-amber-300" />
                        #1
                      </div>
                    </div>
                    <div className="text-center mb-2 min-w-0 w-full px-1">
                      <p className="text-xs font-black text-orange-950 truncate">{top1.name}</p>
                      <p className="text-[10px] text-stone-400 font-bold uppercase font-mono">ID: {top1.sbd || '-'}</p>
                    </div>
                    <div className="w-full h-32 bg-gradient-to-t from-amber-200/60 to-amber-100/40 border border-amber-300 rounded-t-2xl flex flex-col items-center justify-center p-3 shadow-md">
                      <div className="flex items-center gap-0.5">
                        <span className="text-xl font-black text-amber-700 font-mono">{top1.solvedCount}</span>
                        <Flame className="w-4 h-4 text-orange-500 fill-orange-500" />
                      </div>
                      <span className="text-[9px] text-amber-800 font-extrabold uppercase tracking-wider mt-0.5">BÀI AC</span>
                      <span className="text-[9px] text-amber-600 font-mono mt-2">{top1.avgRuntimeMs} ms/bài</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-44" />
                )}

                {top3 ? (
                  <div className="w-40 flex flex-col items-center animate-in slide-in-from-bottom-6 duration-700 delay-200">
                    <div className="relative mb-3 flex flex-col items-center">
                      <div className="w-14 h-14 rounded-full bg-orange-50/50 border-2 border-amber-600/30 flex items-center justify-center text-amber-700 shadow-md">
                        <User className="w-7 h-7" />
                      </div>
                      <div className="absolute -top-3 bg-amber-700 text-amber-100 text-[10px] font-black rounded-full px-2 py-0.5 shadow flex items-center gap-1 border border-amber-600/50">
                        <Medal className="w-3 h-3 text-amber-100 fill-amber-500" />
                        #3
                      </div>
                    </div>
                    <div className="text-center mb-2 min-w-0 w-full px-1">
                      <p className="text-xs font-extrabold text-stone-850 truncate">{top3.name}</p>
                      <p className="text-[10px] text-stone-400 font-semibold uppercase font-mono">ID: {top3.sbd || '-'}</p>
                    </div>
                    <div className="w-full h-22 bg-gradient-to-t from-amber-600/10 to-amber-600/5 border border-amber-600/15 rounded-t-2xl flex flex-col items-center justify-center p-3 shadow-sm">
                      <span className="text-base font-black text-amber-850 font-mono">{top3.solvedCount}</span>
                      <span className="text-[9px] text-amber-800 font-bold uppercase tracking-wider mt-0.5">BÀI AC</span>
                      <span className="text-[9px] text-amber-600/80 font-mono mt-1">{top3.avgRuntimeMs} ms/bài</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-40" />
                )}

              </div>
            )}

            <div className="bg-white border border-stone-200/80 rounded-2xl shadow-md overflow-hidden flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse font-sans">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/50 text-stone-600 font-bold uppercase tracking-wider select-none font-sans">
                      <th className="px-5 py-3.5 font-sans w-20 text-center">Hạng</th>
                      <th className="px-6 py-3.5 font-sans">Học sinh (ID)</th>
                      <th className="px-4 py-3.5 font-sans w-32 text-center">Đã giải (AC)</th>
                      <th className="px-4 py-3.5 font-sans w-48 text-center">Thời gian chạy trung bình</th>
                      <th className="px-4 py-3.5 font-sans w-32 text-center">Lượt nộp</th>
                      <th className="px-6 py-3.5 font-sans w-40 text-center">Hoạt động cuối</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-150 text-stone-850 font-sans">
                    {filteredLeaderboard.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-16 text-xs text-stone-400 font-semibold italic">
                          Không tìm thấy học sinh phù hợp với bộ lọc hiện tại.
                        </td>
                      </tr>
                    ) : (
                      paginatedEntries.map((entry) => {
                        const isSelf = isAuthenticated && student && entry.id === student.id;
                        
                        let rankCell = (
                          <span className="w-6 h-6 rounded-full bg-stone-100 border border-stone-250 flex items-center justify-center font-mono font-bold text-stone-600 mx-auto">
                            {entry.rank}
                          </span>
                        );

                        if (entry.rank === 1) {
                          rankCell = (
                            <div className="w-6 h-6 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700 mx-auto shadow-sm relative group" title="Hạng 1">
                              <Crown className="w-3.5 h-3.5 fill-amber-300" />
                            </div>
                          );
                        } else if (entry.rank === 2) {
                          rankCell = (
                            <div className="w-6 h-6 rounded-full bg-slate-150 border border-slate-350 flex items-center justify-center text-slate-600 mx-auto shadow-sm" title="Hạng 2">
                              <Medal className="w-3.5 h-3.5 fill-slate-200" />
                            </div>
                          );
                        } else if (entry.rank === 3) {
                          rankCell = (
                            <div className="w-6 h-6 rounded-full bg-amber-50/70 border border-amber-700/30 flex items-center justify-center text-amber-850 mx-auto shadow-sm" title="Hạng 3">
                              <Medal className="w-3.5 h-3.5 fill-amber-450/40" />
                            </div>
                          );
                        }

                        const accuracyRate = entry.totalAttempts > 0 
                          ? ((entry.solvedCount / entry.totalAttempts) * 100).toFixed(0)
                          : '0';

                        return (
                          <tr 
                            key={entry.id} 
                            className={`transition-colors select-none font-sans ${
                              isSelf 
                                ? 'bg-orange-50/20 hover:bg-orange-50/30 font-semibold border-l-4 border-l-orange-500' 
                                : 'hover:bg-stone-50/50'
                            }`}
                          >
                            <td className="px-5 py-4 text-center">
                              {rankCell}
                            </td>
                            
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2.5">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${
                                  isSelf 
                                    ? 'bg-orange-100 border-orange-300 text-orange-600' 
                                    : 'bg-stone-100 border-stone-200 text-stone-500'
                                }`}>
                                  <User className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-stone-900 truncate block max-w-[160px] sm:max-w-none">
                                      {entry.name}
                                    </span>
                                    {isSelf && (
                                      <span className="bg-orange-500 text-white text-[8px] font-black uppercase px-1.5 py-0.5 rounded tracking-wide font-sans shadow-sm shrink-0">
                                        BẠN
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] text-stone-400 font-bold block uppercase font-mono mt-0.5">
                                    ID: {entry.sbd || 'CHƯA CÓ'}
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-4 text-center">
                              <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full border border-emerald-250 bg-emerald-50 text-emerald-700 inline-flex items-center gap-1 shadow-sm font-sans tracking-wide">
                                <Award className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                                {entry.solvedCount} bài AC
                              </span>
                            </td>

                            <td className="px-4 py-4 text-center font-mono font-bold text-stone-700">
                              {entry.avgRuntimeMs > 0 ? (
                                <span className="flex items-center justify-center gap-1 text-xs">
                                  <Clock className="w-3.5 h-3.5 text-stone-400" />
                                  {entry.avgRuntimeMs} ms/bài
                                </span>
                              ) : (
                                <span className="text-stone-300">-</span>
                              )}
                            </td>

                            <td className="px-4 py-4 text-center">
                              <div className="flex flex-col items-center gap-1">
                                <span className="font-mono text-stone-800 font-bold">
                                  {entry.totalAttempts} lần
                                </span>
                                <span className="text-[9.5px] text-stone-400 font-bold">
                                  Độ chính xác: {accuracyRate}%
                                </span>
                              </div>
                            </td>

                            <td className="px-6 py-4 text-center text-stone-600 text-[11px] font-medium">
                              {entry.lastSolvedAt ? (
                                <div className="flex flex-col items-center">
                                  <span className="font-semibold text-stone-750">
                                    {new Date(entry.lastSolvedAt).toLocaleDateString('vi-VN')}
                                  </span>
                                  <span className="text-[9.5px] text-stone-400 font-mono mt-0.5">
                                    {new Date(entry.lastSolvedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-stone-350 italic font-normal">Chưa giải bài nào</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="p-4 border-t border-stone-150 bg-stone-50/50 flex justify-between items-center text-xs font-semibold text-stone-600 select-none">
                  <span>Trang {currentPage} / {totalPages}</span>
                  <div className="flex gap-2">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      className="p-1.5 bg-white border border-stone-200 hover:bg-stone-50 rounded-lg cursor-pointer transition-all disabled:opacity-40 flex items-center justify-center"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      className="p-1.5 bg-white border border-stone-200 hover:bg-stone-50 rounded-lg cursor-pointer transition-all disabled:opacity-40 flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      <footer className="w-full py-4 text-center border-t border-stone-200 text-xs text-stone-500 flex-shrink-0 bg-white/20 select-none mt-10">
        <p>Hệ thống thi lập trình chống gian lận Arena • Bảng xếp hạng Luyện tập Học sinh</p>
      </footer>
    </div>
  );
};
export default LeaderboardPage;
