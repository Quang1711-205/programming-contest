import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { subjectService, type Subject } from '../../services/subjectService';
import { AiInsertManagementModal } from '../../components/teacher/AiInsertManagementModal';
import {
  LayoutDashboard, BookOpen, FileText, CheckSquare, Zap, Sparkles,
  Users, Bell, BarChart2, Settings, Download, Calendar, TrendingUp,
  Star, ArrowRight, AlertCircle, AlertTriangle, Info, Clock, ChevronDown,
  Bot, HelpCircle, User, Check, Sliders
} from 'lucide-react';

export const SubjectDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout } = useAuthStore();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [dashboardAnalytics, setDashboardAnalytics] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedFilterPreset, setSelectedFilterPreset] = useState<'all' | 'month' | '7d' | '14d' | '30d' | 'custom'>('all');
  const [filterDisplayText, setFilterDisplayText] = useState<string>('Tất cả thời gian');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState<boolean>(false);
  const [isCustomDateModalOpen, setIsCustomDateModalOpen] = useState<boolean>(false);
  const [isAiInsertModalOpen, setIsAiInsertModalOpen] = useState<boolean>(false);
  const [customStartInput, setCustomStartInput] = useState<string>('2025-05-01');
  const [customEndInput, setCustomEndInput] = useState<string>('2025-05-31');
  const [filterToastMessage, setFilterToastMessage] = useState<string | null>(null);

  const handleApplyFilter = async (
    presetKey: 'all' | 'month' | '7d' | '14d' | '30d' | 'custom',
    customStart?: string,
    customEnd?: string,
  ) => {
    if (!selectedSubject?.id) return;
    setLoading(true);
    setIsFilterDropdownOpen(false);

    let params: { startDate?: string; endDate?: string; preset?: string } = {};
    let displayText = 'Tất cả thời gian';

    if (presetKey === 'all') {
      params = { preset: 'all' };
      displayText = 'Tất cả thời gian';
    } else if (presetKey === '7d') {
      params = { preset: '7d' };
      const now = new Date();
      const past = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
      displayText = `${past.getDate().toString().padStart(2, '0')}/${(past.getMonth() + 1).toString().padStart(2, '0')} - ${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;
    } else if (presetKey === '14d') {
      params = { preset: '14d' };
      const now = new Date();
      const past = new Date(now.getTime() - 14 * 24 * 3600 * 1000);
      displayText = `${past.getDate().toString().padStart(2, '0')}/${(past.getMonth() + 1).toString().padStart(2, '0')} - ${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;
    } else if (presetKey === '30d') {
      params = { preset: '30d' };
      const now = new Date();
      const past = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
      displayText = `${past.getDate().toString().padStart(2, '0')}/${(past.getMonth() + 1).toString().padStart(2, '0')} - ${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;
    } else if (presetKey === 'month') {
      params = { preset: 'month' };
      displayText = 'Tháng 5/2025 (01/05 - 31/05)';
    } else if (presetKey === 'custom' && customStart && customEnd) {
      params = { startDate: customStart, endDate: customEnd, preset: 'custom' };
      const dStart = new Date(customStart);
      const dEnd = new Date(customEnd);
      displayText = `${dStart.getDate().toString().padStart(2, '0')}/${(dStart.getMonth() + 1).toString().padStart(2, '0')}/${dStart.getFullYear()} - ${dEnd.getDate().toString().padStart(2, '0')}/${(dEnd.getMonth() + 1).toString().padStart(2, '0')}/${dEnd.getFullYear()}`;
    }

    try {
      const data = await subjectService.getTeacherSubjectDashboardAnalytics(selectedSubject.id, params);
      setDashboardAnalytics(data);
      setSelectedFilterPreset(presetKey);
      setFilterDisplayText(displayText);
      setFilterToastMessage(`Đã cập nhật dữ liệu bộ lọc: ${displayText}`);
      setTimeout(() => setFilterToastMessage(null), 4000);
    } catch (err) {
      console.error('Filter analytics error:', err);
    } finally {
      setLoading(false);
      setIsCustomDateModalOpen(false);
    }
  };

  useEffect(() => {
    const fetchSubjectsData = async () => {
      try {
        const list = await subjectService.getSubjects();
        setSubjects(list);

        const paramSubjId = searchParams.get('subjectId');
        let matched = list.find((s) => s.id === paramSubjId);
        if (!matched && list.length > 0) {
          matched = list.find((s) => s.isDefault) || list[0];
        }
        if (matched) {
          setSelectedSubject(matched);
        }
      } catch (err) {
        console.error('Failed to fetch subjects list:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchSubjectsData();
  }, []);

  useEffect(() => {
    if (!selectedSubject) return;

    const fetchAnalytics = async () => {
      try {
        const res = await subjectService.getTeacherSubjectDashboardAnalytics(selectedSubject.id);
        setDashboardAnalytics(res);
      } catch (err) {
        console.error('Failed to load dashboard analytics:', err);
      }
    };

    fetchAnalytics();
  }, [selectedSubject?.id]);

  const handleSelectSubject = (subjId: string) => {
    const matched = subjects.find((s) => s.id === subjId);
    if (matched) {
      setSelectedSubject(matched);
      setSearchParams({ subjectId: matched.id });
    }
  };

  const handleExportCsv = () => {
    if (!dashboardAnalytics) return;
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      ['Học phần,Tỷ lệ hoàn thành (%),Pre-check (%),Điểm TB', `${selectedSubject?.name || 'Subject'},${dashboardAnalytics.kpis?.completionRatePct || 0},${dashboardAnalytics.kpis?.precheckRatePct || 0},${dashboardAnalytics.kpis?.averageScore || 0}`].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `dashboard_baocao_${selectedSubject?.code || 'WEB_FE'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex h-screen bg-stone-100/90 text-stone-800 font-sans overflow-hidden">
      <aside className="w-60 bg-white border-r border-stone-200 flex flex-col justify-between shrink-0 z-20">
        <div className="p-4 space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black shadow-md shadow-blue-500/20">
              <Zap className="w-5 h-5 fill-white" />
            </div>
            <span className="font-black text-lg text-stone-900 tracking-tight">ARENA TEACHER</span>
          </div>

          <nav className="space-y-1">
            <button
              onClick={() => navigate('/teacher/dashboard')}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 bg-blue-50 text-blue-700 border border-blue-100 shadow-2xs cursor-pointer transition-all"
            >
              <LayoutDashboard className="w-4 h-4 text-blue-600" />
              <span>Tổng quan</span>
            </button>

            <button
              onClick={() => navigate('/teacher/subjects')}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <BookOpen className="w-4 h-4 text-stone-400" />
              <span>Học phần của tôi</span>
            </button>

            <button
              onClick={() => navigate('/teacher/problems')}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <FileText className="w-4 h-4 text-stone-400" />
              <span>Bài học</span>
            </button>

            <button
              onClick={() => navigate('/teacher/icpc')}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <CheckSquare className="w-4 h-4 text-stone-400" />
              <span>Bài tập & Chấm bài</span>
            </button>

            <button
              onClick={() => navigate('/teacher/olympic')}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <Zap className="w-4 h-4 text-stone-400" />
              <span>Thử thách (Pre-check)</span>
            </button>

            <button
              onClick={() => navigate('/teacher/groups')}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4 text-stone-400" />
              <span>AI Insert (Cá nhân hóa)</span>
            </button>

            <button
              onClick={() => navigate('/teacher/subjects')}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <Users className="w-4 h-4 text-stone-400" />
              <span>Sinh viên</span>
            </button>

            <button
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <Bell className="w-4 h-4 text-stone-400" />
              <span>Thông báo</span>
            </button>

            <button
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <BarChart2 className="w-4 h-4 text-stone-400" />
              <span>Báo cáo</span>
            </button>

            <button
              onClick={() => navigate('/teacher/subjects?tab=settings')}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 text-stone-600 hover:bg-stone-100/80 hover:text-stone-900 cursor-pointer transition-all"
            >
              <Settings className="w-4 h-4 text-stone-400" />
              <span>Cấu hình</span>
            </button>
          </nav>
        </div>

        <div className="p-3 space-y-2 border-t border-stone-100 bg-stone-50/50">
          <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-2xl space-y-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold text-blue-900">
              <span>AI Trợ lý giảng viên</span>
              <Bot className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <p className="text-[10px] text-blue-700 leading-tight">Hỏi AI để phân tích lớp học, phát hiện vấn đề hoặc gợi ý cải thiện.</p>
            <button className="text-[10px] font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer pt-0.5">
              <span>Mở AI Trợ lý</span>
              <Sparkles className="w-3 h-3 text-blue-500" />
            </button>
          </div>

          <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-2xl space-y-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold text-indigo-900">
              <span>Cá nhân hóa hoạt động</span>
            </div>
            <p className="text-[10px] text-indigo-700 leading-tight">Hệ thống AI đang hoạt động để hỗ trợ sinh viên tốt hơn.</p>
            <button className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer pt-0.5">
              Xem chi tiết
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 bg-white border-b border-stone-200 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs font-bold text-stone-500">
            <span className="hover:text-stone-800 cursor-pointer" onClick={() => navigate('/teacher/dashboard')}>Dashboard</span>
            <span>&gt;</span>
            <div className="relative inline-block">
              <select
                value={selectedSubject?.id || ''}
                onChange={(e) => handleSelectSubject(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-lg bg-stone-100 border border-stone-200 text-stone-900 text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code || 'WEB_FE'})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button className="p-2 text-stone-400 hover:text-stone-600 hover:bg-stone-100 rounded-full cursor-pointer transition-colors relative">
              <Bell className="w-4 h-4" />
              <span className="w-2 h-2 rounded-full bg-red-500 absolute top-1.5 right-1.5" />
            </button>
            <button className="p-2 text-stone-400 hover:text-stone-600 hover:bg-stone-100 rounded-full cursor-pointer transition-colors">
              <HelpCircle className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 pl-2 border-l border-stone-200">
              <div className="w-8 h-8 rounded-full bg-orange-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {(user?.name || 'V').charAt(0).toUpperCase()}
              </div>
              <div className="text-left hidden sm:block">
                <span className="text-xs font-bold text-stone-900 block leading-none">{user?.name || 'Văn Quang Nguyễn'}</span>
                <span className="text-[10px] text-stone-400 font-medium">Giảng viên</span>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-200 pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-black text-stone-900 leading-tight">
                  {selectedSubject?.name || 'Lập trình Web Frontend'}
                </h1>
                <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono text-xs font-bold uppercase tracking-wide">
                  {selectedSubject?.code || 'WEB_FE'}
                </span>
              </div>

              <div className="flex items-center gap-4 text-xs text-stone-500 font-medium mt-1.5 flex-wrap">
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-stone-400" />
                  <span>Số sinh viên: <strong>{dashboardAnalytics?.subject?.studentsCount ?? 128}</strong></span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="relative">
                <button
                  onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
                  className="px-3.5 py-2 bg-white hover:bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-bold text-stone-700 flex items-center gap-2 transition-all cursor-pointer shadow-2xs"
                  title="Bấm để chọn khoảng thời gian bộ lọc"
                >
                  <Calendar className="w-4 h-4 text-blue-600" />
                  <span>{filterDisplayText}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
                </button>

                {isFilterDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-stone-200 rounded-2xl shadow-2xl z-50 p-2.5 space-y-1">
                    <div className="px-2 py-1 text-[10px] font-black uppercase text-stone-400 tracking-wider">Chọn khoảng thời gian bộ lọc</div>

                    <button
                      onClick={() => handleApplyFilter('all')}
                      className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === 'all' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                    >
                      <span>🌐 Tất cả (Từ trước tới nay)</span>
                      {selectedFilterPreset === 'all' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>

                    <button
                      onClick={() => handleApplyFilter('month')}
                      className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === 'month' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                    >
                      <span>Tháng 5/2025 (01/05 - 31/05)</span>
                      {selectedFilterPreset === 'month' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>

                    <button
                      onClick={() => handleApplyFilter('7d')}
                      className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === '7d' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                    >
                      <span>7 ngày qua</span>
                      {selectedFilterPreset === '7d' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>

                    <button
                      onClick={() => handleApplyFilter('14d')}
                      className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === '14d' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                    >
                      <span>14 ngày qua</span>
                      {selectedFilterPreset === '14d' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>

                    <button
                      onClick={() => handleApplyFilter('30d')}
                      className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === '30d' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                    >
                      <span>30 ngày qua</span>
                      {selectedFilterPreset === '30d' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </button>

                    <div className="border-t border-stone-100 pt-1">
                      <button
                        onClick={() => {
                          setIsFilterDropdownOpen(false);
                          setIsCustomDateModalOpen(true);
                        }}
                        className={`w-full text-left px-2.5 py-2 text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${selectedFilterPreset === 'custom' ? 'bg-blue-50 text-blue-700' : 'hover:bg-stone-50 text-stone-700'}`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-stone-500" />
                          <span>Tùy chọn khoảng ngày...</span>
                        </span>
                        {selectedFilterPreset === 'custom' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={handleExportCsv}
                className="px-4 py-2 bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 text-blue-600" />
                <span>Xuất báo cáo</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="p-4 bg-white border border-stone-200 rounded-2xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
              <div className="space-y-1">
                <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-wider block">TỶ LỆ HOÀN THÀNH</span>
                <div className="text-2xl font-black text-stone-900 font-mono">
                  {dashboardAnalytics?.kpis?.completionRatePct ?? 68.4}%
                </div>
                <span className="text-[10px] text-stone-500 font-medium block">
                  {dashboardAnalytics?.kpis?.completedStudentsCount ?? 87} / {dashboardAnalytics?.kpis?.totalStudentsCount ?? 128} sinh viên
                </span>
                <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 pt-0.5">
                  <TrendingUp className="w-3 h-3" /> ↑ {dashboardAnalytics?.kpis?.completionTrendPct ?? 12.6}% so với tháng trước
                </span>
              </div>
              <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 36 36">
                  <circle cx="18" cy="18" r="14" stroke="#f1f5f9" strokeWidth="4" fill="none" />
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    stroke="#2563eb"
                    strokeWidth="4"
                    fill="none"
                    strokeDasharray={`${((dashboardAnalytics?.kpis?.completionRatePct ?? 68.4) / 100) * 88} 88`}
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            <div className="p-4 bg-white border border-stone-200 rounded-2xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
              <div className="space-y-1">
                <span className="text-[10px] font-extrabold text-purple-600 uppercase tracking-wider block">THỬ THÁCH (PRE-CHECK)</span>
                <div className="text-2xl font-black text-stone-900 font-mono">
                  {dashboardAnalytics?.kpis?.precheckRatePct ?? 42.1}%
                </div>
                <span className="text-[10px] text-stone-500 font-medium block">
                  {dashboardAnalytics?.kpis?.precheckStudentsCount ?? 54} / {dashboardAnalytics?.kpis?.totalStudentsCount ?? 128} sinh viên tham gia
                </span>
                <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 pt-0.5">
                  <TrendingUp className="w-3 h-3" /> ↑ {dashboardAnalytics?.kpis?.precheckTrendPct ?? 8.3}% so với tháng trước
                </span>
              </div>
              <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 36 36">
                  <circle cx="18" cy="18" r="14" stroke="#f1f5f9" strokeWidth="4" fill="none" />
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    stroke="#8b5cf6"
                    strokeWidth="4"
                    fill="none"
                    strokeDasharray={`${((dashboardAnalytics?.kpis?.precheckRatePct ?? 42.1) / 100) * 88} 88`}
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            <div className="p-4 bg-white border border-stone-200 rounded-2xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
              <div className="space-y-1">
                <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-wider block">TỶ LỆ VƯỢT QUA THỬ THÁCH</span>
                <div className="text-2xl font-black text-stone-900 font-mono">
                  {dashboardAnalytics?.kpis?.precheckPassRatePct ?? 61.1}%
                </div>
                <span className="text-[10px] text-stone-500 font-medium block">
                  {dashboardAnalytics?.kpis?.precheckPassedCount ?? 33} / {dashboardAnalytics?.kpis?.precheckStudentsCount ?? 54} sinh viên
                </span>
                <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 pt-0.5">
                  <TrendingUp className="w-3 h-3" /> ↑ {dashboardAnalytics?.kpis?.precheckPassTrendPct ?? 15.2}% so với tháng trước
                </span>
              </div>
              <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 36 36">
                  <circle cx="18" cy="18" r="14" stroke="#f1f5f9" strokeWidth="4" fill="none" />
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    stroke="#10b981"
                    strokeWidth="4"
                    fill="none"
                    strokeDasharray={`${((dashboardAnalytics?.kpis?.precheckPassRatePct ?? 61.1) / 100) * 88} 88`}
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            <div className="p-4 bg-white border border-stone-200 rounded-2xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
              <div className="space-y-1">
                <span className="text-[10px] font-extrabold text-orange-600 uppercase tracking-wider block">AI INSERT ĐANG HOẠT ĐỘNG</span>
                <div className="text-2xl font-black text-stone-900 font-mono">
                  {dashboardAnalytics?.kpis?.aiInsertStudentsCount ?? 38} <span className="text-xs font-normal text-stone-500">sinh viên</span>
                </div>
                <span className="text-[10px] text-stone-400 font-medium block">(cần ôn tập thêm)</span>
              </div>
              <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 36 36">
                  <circle cx="18" cy="18" r="14" stroke="#f1f5f9" strokeWidth="4" fill="none" />
                  <circle cx="18" cy="18" r="14" stroke="#f97316" strokeWidth="4" fill="none" strokeDasharray="50 88" strokeLinecap="round" />
                </svg>
                <Sparkles className="w-4 h-4 text-purple-500 absolute" />
              </div>
            </div>

            <div className="p-4 bg-white border border-stone-200 rounded-2xl flex items-center justify-between shadow-2xs hover:shadow-md transition-all">
              <div className="space-y-1">
                <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-wider block">ĐIỂM TRUNG BÌNH</span>
                <div className="text-2xl font-black text-stone-900 font-mono">
                  {dashboardAnalytics?.kpis?.averageScore ?? 7.8} <span className="text-xs font-normal text-stone-400">/ 10</span>
                </div>
                <span className="text-[10px] text-stone-400 font-medium block">(Tổng hợp mọi hoạt động)</span>
                <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5 pt-0.5">
                  <TrendingUp className="w-3 h-3" /> ↑ {dashboardAnalytics?.kpis?.scoreTrend ?? 0.6} điểm so với tháng trước
                </span>
              </div>
              <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center shrink-0 border border-amber-200 shadow-2xs">
                <Star className="w-6 h-6 fill-amber-400 text-amber-400" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between shadow-2xs">
              <div>
                <h3 className="text-xs font-extrabold text-stone-900">Tiến độ theo từng học phần</h3>
                <div className="overflow-x-auto mt-2">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-stone-150 text-[10px] font-extrabold text-stone-400 uppercase tracking-wider">
                        <th className="pb-2">CHƯƠNG / BÀI HỌC</th>
                        <th className="pb-2">HOÀN THÀNH</th>
                        <th className="pb-2">PRE-CHECK</th>
                        <th className="pb-2 text-center">AI INSERT</th>
                        <th className="pb-2 text-right">ĐIỂM TB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 font-medium">
                      {(dashboardAnalytics?.topicsProgress || [
                        { topicName: 'HTML & CSS cơ bản', completionPct: 92, precheckPct: 65, aiInsertCount: 12, averageScore: 8.6 },
                        { topicName: 'CSS Nâng cao', completionPct: 75, precheckPct: 48, aiInsertCount: 18, averageScore: 7.9 },
                        { topicName: 'JavaScript cơ bản', completionPct: 61, precheckPct: 38, aiInsertCount: 25, averageScore: 7.2 },
                        { topicName: 'DOM & Events', completionPct: 58, precheckPct: 36, aiInsertCount: 28, averageScore: 7.0 },
                        { topicName: 'Fetch API & Async JS', completionPct: 45, precheckPct: 28, aiInsertCount: 30, averageScore: 6.6 },
                      ]).map((t: any, idx: number) => (
                        <tr key={t.topicId || idx} className="hover:bg-stone-50 transition-colors">
                          <td className="py-2.5 font-bold text-stone-800 line-clamp-1 pr-2">
                            {t.topicName?.startsWith('Chương') ? t.topicName : `Chương ${idx + 1}: ${t.topicName}`}
                          </td>
                          <td className="py-2.5 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-bold text-stone-700 w-7">{t.completionPct}%</span>
                              <div className="w-12 h-1.5 rounded-full bg-stone-100 overflow-hidden">
                                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${t.completionPct}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-bold text-stone-700 w-7">{t.precheckPct}%</span>
                              <div className="w-12 h-1.5 rounded-full bg-stone-100 overflow-hidden">
                                <div className="h-full bg-purple-500 rounded-full" style={{ width: `${t.precheckPct}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 text-center font-mono font-bold text-orange-600">{t.aiInsertCount}</td>
                          <td className="py-2.5 text-right font-mono font-bold text-stone-900">{t.averageScore}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <button
                onClick={() => navigate(`/teacher/subjects?subjectId=${selectedSubject?.id}`)}
                className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1 pt-1 cursor-pointer"
              >
                <span>Xem chi tiết từng bài học</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-4 flex flex-col justify-start shadow-2xs">
              <h3 className="text-xs font-extrabold text-stone-900 mb-2">Phân bố kết quả Pre-check</h3>

              {(() => {
                const dist = dashboardAnalytics?.precheckDistribution;
                const totalP = dist?.totalParticipated ?? 54;
                const pPct = dist?.passed?.pct ?? 61.1;
                const aPct = dist?.average?.pct ?? 27.8;
                const lPct = dist?.low?.pct ?? 11.1;

                const circ = 238.76;
                const pDash = (pPct / 100) * circ;
                const aDash = (aPct / 100) * circ;
                const lDash = (lPct / 100) * circ;

                return (
                  <div className="flex-1 flex items-center justify-start gap-4 xl:gap-6 my-auto py-1">
                    <div className="relative w-32 h-32 xl:w-36 xl:h-36 shrink-0 flex items-center justify-center transition-all">
                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                        <circle cx="50" cy="50" r="38" stroke="#f1f5f9" strokeWidth="14" fill="none" />
                        <circle cx="50" cy="50" r="38" stroke="#10b981" strokeWidth="14" fill="none" strokeDasharray={`${pDash} ${circ}`} strokeDashoffset={0} strokeLinecap="butt" />
                        <circle cx="50" cy="50" r="38" stroke="#f97316" strokeWidth="14" fill="none" strokeDasharray={`${aDash} ${circ}`} strokeDashoffset={-pDash} strokeLinecap="butt" />
                        <circle cx="50" cy="50" r="38" stroke="#ef4444" strokeWidth="14" fill="none" strokeDasharray={`${lDash} ${circ}`} strokeDashoffset={-(pDash + aDash)} strokeLinecap="butt" />
                      </svg>

                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-xl xl:text-2xl font-black text-stone-900 font-mono leading-none">{totalP}</span>
                        <span className="text-[10px] text-stone-400 font-bold mt-1">Lượt làm</span>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs flex-1 min-w-0">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 shadow-2xs" />
                          <span className="font-extrabold text-stone-800 text-xs">Vượt qua (&gt;=90%)</span>
                        </div>
                        <span className="text-stone-500 font-mono text-[11px] pl-4 block whitespace-nowrap">
                          {dist?.passed?.count ?? 33} ({pPct}%)
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0 shadow-2xs" />
                          <span className="font-extrabold text-stone-800 text-xs">Không đạt (50-89%)</span>
                        </div>
                        <span className="text-stone-500 font-mono text-[11px] pl-4 block whitespace-nowrap">
                          {dist?.average?.count ?? 15} ({aPct}%)
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0 shadow-2xs" />
                          <span className="font-extrabold text-stone-800 text-xs">Thấp (&lt;50%)</span>
                        </div>
                        <span className="text-stone-500 font-mono text-[11px] pl-4 block whitespace-nowrap">
                          {dist?.low?.count ?? 6} ({lPct}%)
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="lg:col-span-3 bg-white border border-stone-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between shadow-2xs">
              <div>
                <h3 className="text-xs font-extrabold text-stone-900">Hoạt động AI Insert</h3>

                <div className="space-y-2.5 mt-3">
                  <div className="p-3 bg-rose-50/60 border border-rose-100 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-rose-500 text-white flex items-center justify-center font-bold shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-stone-800 block">Quiz lý thuyết</span>
                        <span className="text-[10px] text-stone-500 font-medium">
                          Cho {dashboardAnalytics?.aiInsertActivities?.studentCount ?? 0} sinh viên
                        </span>
                      </div>
                    </div>
                    <span className="text-base font-black text-stone-900 font-mono shrink-0 ml-1 text-right">
                      {dashboardAnalytics?.aiInsertActivities?.totalQuizQuestions ?? (dashboardAnalytics?.aiInsertActivities?.quizCount ? dashboardAnalytics.aiInsertActivities.quizCount * 7 : 0)} câu
                      <span className="text-[10px] font-normal text-stone-500 block">({dashboardAnalytics?.aiInsertActivities?.quizCount ?? 0} đề bài)</span>
                    </span>
                  </div>

                  <div className="p-3 bg-amber-50/60 border border-amber-100 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold shrink-0">
                        <CheckSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-stone-800 block">Bài thực hành</span>
                        <span className="text-[10px] text-stone-500 font-medium">
                          Cho {dashboardAnalytics?.aiInsertActivities?.studentCount ?? 0} sinh viên
                        </span>
                      </div>
                    </div>
                    <span className="text-base font-black text-stone-900 font-mono">
                      {dashboardAnalytics?.aiInsertActivities?.practiceCount ?? 0} bài
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setIsAiInsertModalOpen(true)}
                className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1 pt-1 cursor-pointer"
              >
                <span>Xem danh sách AI Insert</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="xl:col-span-5 bg-white border border-stone-200 rounded-xl p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-stone-900">Xu hướng học tập theo thời gian</h3>
              </div>

              <div className="flex items-center justify-start gap-3.5 text-[10px] font-semibold text-stone-500 flex-wrap">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-1 rounded-full bg-blue-600 inline-flex items-center justify-center shrink-0">
                    <span className="w-0.5 h-0.5 rounded-full bg-white" />
                  </span>
                  <span>Hoàn thành bài học (%)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-1 rounded-full bg-purple-600 inline-flex items-center justify-center shrink-0">
                    <span className="w-0.5 h-0.5 rounded-full bg-white" />
                  </span>
                  <span>Tham gia Pre-check (%)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-1 rounded-full bg-emerald-500 inline-flex items-center justify-center shrink-0">
                    <span className="w-0.5 h-0.5 rounded-full bg-white" />
                  </span>
                  <span>Điểm trung bình</span>
                </span>
              </div>

              <div className="w-full overflow-x-auto py-2">
                {(() => {
                  const trends = dashboardAnalytics?.timeSeriesTrend || [];
                  if (trends.length === 0) {
                    return (
                      <div className="p-8 text-center text-xs font-bold text-stone-400">
                        Không có dữ liệu xu hướng trong khoảng thời gian này
                      </div>
                    );
                  }

                  const svgW = 470;
                  const svgH = 260;
                  const padLeft = 54;
                  const padRight = 40;
                  const padTop = 20;
                  const padBottom = 36;

                  const chartW = svgW - padLeft - padRight;
                  const chartH = svgH - padTop - padBottom;
                  const step = trends.length > 1 ? chartW / (trends.length - 1) : 0;

                  const bluePoints = trends.map((t: any, i: number) => ({
                    x: padLeft + i * step,
                    y: (padTop + chartH) - (t.lessonCompletionPct / 100) * chartH,
                  }));

                  const purplePoints = trends.map((t: any, i: number) => ({
                    x: padLeft + i * step,
                    y: (padTop + chartH) - (t.precheckPct / 100) * chartH,
                  }));

                  const greenPoints = trends.map((t: any, i: number) => ({
                    x: padLeft + i * step,
                    y: (padTop + chartH) - ((t.averageScore * 10) / 100) * chartH,
                  }));

                  const bPath = bluePoints.map((p: any, i: number) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                  const pPath = purplePoints.map((p: any, i: number) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                  const gPath = greenPoints.map((p: any, i: number) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

                  const gridLevels = [
                    { pct: '100%', score: '10', y: padTop },
                    { pct: '75%', score: '7.5', y: padTop + chartH * 0.25 },
                    { pct: '50%', score: '5', y: padTop + chartH * 0.5 },
                    { pct: '25%', score: '2.5', y: padTop + chartH * 0.75 },
                    { pct: '0%', score: '0', y: padTop + chartH },
                  ];

                  return (
                    <svg className="w-full h-64" viewBox={`0 0 ${svgW} ${svgH}`}>
                      <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + chartH} stroke="#cbd5e1" strokeWidth="1.25" />
                      <line x1={svgW - padRight} y1={padTop} x2={svgW - padRight} y2={padTop + chartH} stroke="#cbd5e1" strokeWidth="1.25" />

                      {trends.map((_: any, i: number) => (
                        <line
                          key={`vgrid-${i}`}
                          x1={padLeft + i * step}
                          y1={padTop}
                          x2={padLeft + i * step}
                          y2={padTop + chartH}
                          stroke="#f1f5f9"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                      ))}

                      {gridLevels.map((lvl, idx) => (
                        <g key={idx}>
                          <line
                            x1={padLeft}
                            y1={lvl.y}
                            x2={svgW - padRight}
                            y2={lvl.y}
                            stroke={idx === 4 ? '#94a3b8' : '#e2e8f0'}
                            strokeWidth={idx === 4 ? '1.75' : '1.25'}
                          />
                          <text x={padLeft - 8} y={lvl.y + 4} textAnchor="end" fontSize="12.5" fill="#475569" fontWeight="600" fontFamily="sans-serif">
                            {lvl.pct}
                          </text>
                          <text x={svgW - padRight + 8} y={lvl.y + 4} textAnchor="start" fontSize="12.5" fill="#475569" fontWeight="600" fontFamily="sans-serif">
                            {lvl.score}
                          </text>
                        </g>
                      ))}

                      <path d={bPath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      <path d={gPath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      <path d={pPath} fill="none" stroke="#8b5cf6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                      {bluePoints.map((p: any, i: number) => (
                        <circle key={`b-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#ffffff" stroke="#2563eb" strokeWidth="2.5" />
                      ))}

                      {purplePoints.map((p: any, i: number) => (
                        <circle key={`p-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#ffffff" stroke="#8b5cf6" strokeWidth="2.5" />
                      ))}

                      {greenPoints.map((p: any, i: number) => (
                        <circle key={`g-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#ffffff" stroke="#10b981" strokeWidth="2.5" />
                      ))}

                      {trends.map((t: any, i: number) => (
                        <text key={`x-${i}`} x={padLeft + i * step} y={svgH - 6} textAnchor="middle" fontSize="12.5" fill="#475569" fontWeight="600" fontFamily="sans-serif">
                          {t.dateLabel}
                        </text>
                      ))}
                    </svg>
                  );
                })()}
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-stone-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between shadow-2xs">
              <div>
                <h3 className="text-xs font-extrabold text-stone-900">Top sinh viên tích cực</h3>

                <div className="space-y-2 mt-2">
                  {(dashboardAnalytics?.topStudents || []).length > 0 ? (
                    (dashboardAnalytics?.topStudents || []).map((std: any) => (
                      <div key={std.rank} className="flex items-center justify-between text-xs p-1.5 hover:bg-stone-50 rounded-xl transition-colors">
                        <div className="flex items-center gap-2.5">
                          <span className="w-4 font-mono font-bold text-stone-400 text-center">{std.rank}</span>
                          <div className="w-6 h-6 rounded-full bg-orange-100 text-orange-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {std.avatarLetter || std.name.charAt(0)}
                          </div>
                          <span className="font-bold text-stone-800 line-clamp-1">{std.name}</span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">{std.statusBadge}</span>
                          <span className="font-mono font-black text-stone-900">{std.score}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center text-xs text-stone-400 italic font-medium">Chưa có dữ liệu xếp hạng sinh viên.</div>
                  )}
                </div>
              </div>

              <button className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1 pt-1 cursor-pointer">
                <span>Xem bảng xếp hạng</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="lg:col-span-3 bg-white border border-stone-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between shadow-2xs">
              <div>
                <h3 className="text-xs font-extrabold text-stone-900">Các vấn đề cần lưu ý</h3>

                <div className="space-y-2 mt-2">
                  {(dashboardAnalytics?.attentionIssues || []).length > 0 ? (
                    (dashboardAnalytics?.attentionIssues || []).map((issue: any, idx: number) => {
                      const isDanger = issue.type === 'DANGER';
                      const isWarning = issue.type === 'WARNING';
                      const bgStyle = isDanger
                        ? 'bg-rose-50 border-rose-150 text-rose-800'
                        : isWarning
                          ? 'bg-amber-50 border-amber-150 text-amber-900'
                          : 'bg-blue-50 border-blue-150 text-blue-900';

                      return (
                        <div key={idx} className={`p-2.5 border rounded-xl space-y-0.5 ${bgStyle}`}>
                          <div className="flex items-center gap-1.5 text-xs font-extrabold">
                            {isDanger ? (
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            ) : isWarning ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            ) : (
                              <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            )}
                            <span>{issue.title}</span>
                          </div>
                          <p className="text-[10px] opacity-90 pl-5">{issue.subtitle}</p>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-4 text-center text-xs font-bold text-emerald-700 bg-emerald-50/60 rounded-xl border border-emerald-200">
                      Không có vấn đề nào cần lưu ý 🎉
                    </div>
                  )}
                </div>
              </div>

              <button className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1 pt-1 cursor-pointer">
                <span>Xem chi tiết báo cáo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </main>
      </div>

      {isCustomDateModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-stone-200 rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>Tùy chọn bộ lọc khoảng ngày</span>
              </h3>
              <button onClick={() => setIsCustomDateModalOpen(false)} className="text-stone-400 hover:text-stone-600 text-xs font-bold cursor-pointer">✕</button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-stone-600 block mb-1">Từ ngày (Start Date):</label>
                <input
                  type="date"
                  value={customStartInput}
                  onChange={(e) => setCustomStartInput(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-bold text-stone-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-stone-600 block mb-1">Đến ngày (End Date):</label>
                <input
                  type="date"
                  value={customEndInput}
                  onChange={(e) => setCustomEndInput(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-bold text-stone-800 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setIsCustomDateModalOpen(false)}
                className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={() => handleApplyFilter('custom', customStartInput, customEndInput)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Áp dụng bộ lọc</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <AiInsertManagementModal
        isOpen={isAiInsertModalOpen}
        onClose={() => setIsAiInsertModalOpen(false)}
        subjectId={selectedSubject?.id || ''}
        subjectName={selectedSubject?.name}
        subjectCode={selectedSubject?.code}
        onDataChanged={() => handleApplyFilter(selectedFilterPreset)}
      />

      {filterToastMessage && (
        <div className="fixed bottom-6 right-6 bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-2.5 text-xs font-bold border border-stone-700 animate-bounce">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{filterToastMessage}</span>
        </div>
      )}
    </div>
  );
};
