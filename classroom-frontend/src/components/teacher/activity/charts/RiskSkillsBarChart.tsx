import React, { useState, useMemo, useEffect } from 'react';
import {
  AlertTriangle,
  Search,
  User,
  X,
} from 'lucide-react';

export interface ClassSkillItem {
  skillTag: string;
  averageMastery: number;
  averageRisk: number;
  studentCount: number;
  totalSubmissions: number;
  correctSubmissions: number;
  highRiskStudents: number;
}

export interface HeatmapStudentRow {
  student: {
    id: string;
    name: string;
    sbd?: string;
  };
  cells: Array<{
    skillTag: string;
    mastery: number;
    risk: number;
    count: number;
    status: string;
  }>;
}

interface Props {
  skills: ClassSkillItem[];
  heatmapRows?: HeatmapStudentRow[];
  alerts?: any[];
  onOpenDetails?: () => void;
  onOpenAllSkills?: () => void;
  onOpenStudentProfile?: (student: { id: string; name: string; sbd?: string }) => void;
  className?: string;
}

export const RiskSkillsBarChart: React.FC<Props> = ({
  skills = [],
  heatmapRows = [],
  alerts = [],
  onOpenAllSkills,
  onOpenStudentProfile,
  className = '',
}) => {
  const topRiskSkills = useMemo(() => {
    return [...skills]
      .filter((s) => s.studentCount > 0 || s.totalSubmissions > 0)
      .sort((a, b) => b.averageRisk - a.averageRisk)
      .slice(0, 6);
  }, [skills]);

  const [selectedSkillModal, setSelectedSkillModal] = useState<ClassSkillItem | null>(null);

  const [studentSearch, setStudentSearch] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSkillModal(null);
      }
    };
    if (selectedSkillModal) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedSkillModal]);

  const rankedStudentsForModalSkill = useMemo(() => {
    if (!selectedSkillModal || !heatmapRows || heatmapRows.length === 0) return [];
    const targetTag = selectedSkillModal.skillTag;
    const list: Array<{
      id: string;
      name: string;
      sbd?: string;
      risk: number;
      mastery: number;
      count: number;
      status: string;
      alertReason?: string;
    }> = [];

    heatmapRows.forEach((row) => {
      const cell = row.cells.find((c) => c.skillTag === targetTag);
      if (cell && (cell.count > 0 || cell.status !== 'UNATTEMPTED')) {
        const studentAlert = alerts.find(
          (a) => a.studentId === row.student.id && a.skillTag === targetTag
        );

        list.push({
          id: row.student.id,
          name: row.student.name,
          sbd: row.student.sbd,
          risk: cell.risk,
          mastery: cell.mastery,
          count: cell.count,
          status: cell.status,
          alertReason: studentAlert?.message || studentAlert?.reasonsJson,
        });
      }
    });

    return list.sort((a, b) => {
      if (b.risk !== a.risk) return b.risk - a.risk;
      return a.mastery - b.mastery;
    });
  }, [selectedSkillModal, heatmapRows, alerts]);

  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return rankedStudentsForModalSkill;
    const q = studentSearch.toLowerCase().trim();
    return rankedStudentsForModalSkill.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.sbd && s.sbd.toLowerCase().includes(q))
    );
  }, [rankedStudentsForModalSkill, studentSearch]);

  const svgWidth = 900;
  const svgHeight = 250;
  const paddingTop = 28;
  const paddingBottom = 30;
  const paddingLeft = 52;
  const paddingRight = 24;

  const chartW = svgWidth - paddingLeft - paddingRight;
  const chartH = svgHeight - paddingTop - paddingBottom;

  const yTicks = [0, 20, 40, 60, 80, 100];
  const getYPos = (val: number) => paddingTop + chartH - (val / 100) * chartH;

  const y70 = getYPos(70);

  const numBars = Math.max(1, topRiskSkills.length);
  const slotW = chartW / numBars;
  const singleBarW = Math.min(34, slotW * 0.3);
  const barGap = 6;
  const pairW = singleBarW * 2 + barGap;

  const getBarGradient = (risk: number) => {
    if (risk >= 70) return 'url(#bar-grad-crit)';
    if (risk >= 50) return 'url(#bar-grad-high)';
    return 'url(#bar-grad-med)';
  };

  const truncateText = (text: string, maxLen = 18) => {
    if (!text) return '';
    return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
  };

  const skillsWithDataCount = useMemo(
    () => skills.filter((s) => s.studentCount > 0 || s.totalSubmissions > 0).length,
    [skills]
  );

  return (
    <div className={`bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 font-sans select-none text-left ${className}`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-stone-150 pb-3.5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0 shadow-2xs mt-0.5">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs sm:text-sm font-black text-stone-900 uppercase tracking-wider">
                Phân tích rủi ro & năng lực theo từng kỹ năng
              </h3>
            </div>
            <p className="text-[11px] text-stone-500 font-medium mt-0.5">
              So sánh trực tiếp Điểm rủi ro TB và Độ thành thạo TB của cả lớp trên từng kỹ năng trọng tâm.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-3 text-[11px] font-bold bg-stone-50 px-3 py-1.5 rounded-xl border border-stone-200/80">
            <span className="flex items-center gap-1.5 text-rose-700">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
              Rủi ro TB (R%)
            </span>
            <span className="flex items-center gap-1.5 text-blue-700">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" />
              Thành thạo TB (M%)
            </span>
          </div>

          {onOpenAllSkills && skillsWithDataCount > 0 && (
            <button
              type="button"
              onClick={onOpenAllSkills}
              className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-700 rounded-xl text-xs font-black transition-all cursor-pointer shadow-2xs active:scale-95"
            >
              Xem tất cả ({skillsWithDataCount} kỹ năng) →
            </button>
          )}
        </div>
      </div>

      {topRiskSkills.length === 0 ? (
        <div className="p-8 text-center text-stone-400 text-xs italic bg-stone-50/50 rounded-2xl border border-dashed border-stone-200">
          Chưa có dữ liệu bài nộp nào để tổng hợp điểm rủi ro và thành thạo theo kỹ năng.
        </div>
      ) : (
        <div className="relative bg-stone-50/30 rounded-2xl border border-stone-150 p-2 sm:p-4 overflow-hidden">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto overflow-visible"
            style={{ maxHeight: '290px' }}
          >
            <defs>
              <linearGradient id="bar-grad-crit" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f43f5e" />
                <stop offset="100%" stopColor="#be123c" />
              </linearGradient>

              <linearGradient id="bar-grad-high" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f97316" />
                <stop offset="100%" stopColor="#c2410c" />
              </linearGradient>

              <linearGradient id="bar-grad-med" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fb923c" />
                <stop offset="100%" stopColor="#ea580c" />
              </linearGradient>

              <linearGradient id="bar-grad-mastery" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#1d4ed8" />
              </linearGradient>
            </defs>

            {yTicks.map((val) => {
              const y = getYPos(val);
              return (
                <g key={`y-tick-${val}`}>
                  <line
                    x1={paddingLeft}
                    x2={paddingLeft + chartW}
                    y1={y}
                    y2={y}
                    stroke="#e7e5e4"
                    strokeDasharray={val === 0 ? 'none' : '3 3'}
                    strokeWidth={val === 0 ? 1.5 : 1}
                  />
                  <text
                    x={paddingLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="text-[11px] font-mono font-bold fill-stone-400 select-none"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}

            <line
              x1={paddingLeft}
              x2={paddingLeft}
              y1={paddingTop - 6}
              y2={paddingTop + chartH}
              stroke="#a8a29e"
              strokeWidth="1.5"
            />
            <text
              x={paddingLeft - 8}
              y={paddingTop - 12}
              textAnchor="end"
              className="text-[10px] font-black uppercase fill-stone-500 tracking-wider"
            >
              Điểm TB (%)
            </text>

            <line
              x1={paddingLeft}
              x2={paddingLeft + chartW}
              y1={y70}
              y2={y70}
              stroke="#f43f5e"
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
            <text
              x={paddingLeft + chartW}
              y={y70 - 6}
              textAnchor="end"
              className="text-[10px] font-black fill-rose-600 tracking-wide select-none"
            >
              ⚠ Ngưỡng rủi ro khẩn cấp (70%)
            </text>

            <line
              x1={paddingLeft}
              x2={paddingLeft + chartW}
              y1={paddingTop + chartH}
              y2={paddingTop + chartH}
              stroke="#a8a29e"
              strokeWidth="1.5"
            />

            {topRiskSkills.map((item, idx) => {
              const riskVal = Math.max(0, Math.min(100, Math.round(item.averageRisk || 0)));
              const masteryVal = Math.max(0, Math.min(100, Math.round(item.averageMastery || 0)));

              const riskBarH = Math.max(4, (riskVal / 100) * chartH);
              const masteryBarH = Math.max(4, (masteryVal / 100) * chartH);

              const pairStartX = paddingLeft + idx * slotW + (slotW - pairW) / 2;
              const riskBarX = pairStartX;
              const masteryBarX = pairStartX + singleBarW + barGap;

              const riskBarY = paddingTop + chartH - riskBarH;
              const masteryBarY = paddingTop + chartH - masteryBarH;
              const riskGrad = getBarGradient(riskVal);

              return (
                <g
                  key={item.skillTag}
                  className="cursor-pointer group"
                  onClick={() => {
                    setSelectedSkillModal(item);
                    setStudentSearch('');
                  }}
                >
                  <rect
                    x={pairStartX - 8}
                    y={paddingTop}
                    width={pairW + 16}
                    height={chartH}
                    rx="10"
                    fill="transparent"
                    className="group-hover:fill-stone-200/40 transition-colors"
                  />

                  <rect
                    x={riskBarX}
                    y={riskBarY}
                    width={singleBarW}
                    height={riskBarH}
                    rx="6"
                    ry="6"
                    fill={riskGrad}
                  />
                  <text
                    x={riskBarX + singleBarW / 2}
                    y={riskBarY - 6}
                    textAnchor="middle"
                    className={`text-[10.5px] font-mono font-black select-none ${riskVal >= 70 ? 'fill-rose-700' : 'fill-orange-700'
                      }`}
                  >
                    {riskVal}%
                  </text>

                  <rect
                    x={masteryBarX}
                    y={masteryBarY}
                    width={singleBarW}
                    height={masteryBarH}
                    rx="6"
                    ry="6"
                    fill="url(#bar-grad-mastery)"
                  />
                  <text
                    x={masteryBarX + singleBarW / 2}
                    y={masteryBarY - 6}
                    textAnchor="middle"
                    className="text-[10.5px] font-mono font-black fill-blue-700 select-none"
                  >
                    {masteryVal}%
                  </text>

                  <text
                    x={pairStartX + pairW / 2}
                    y={paddingTop + chartH + 19}
                    textAnchor="middle"
                    className="text-[11px] font-bold fill-stone-700 group-hover:fill-orange-600 select-none transition-colors"
                  >
                    {truncateText(item.skillTag, 18)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {selectedSkillModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-stone-900/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setSelectedSkillModal(null)}
        >
          <div
            className="bg-white rounded-3xl border border-stone-200 shadow-2xl w-[880px] max-w-[95vw] h-[550px] max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 bg-gradient-to-r from-rose-50/90 via-stone-50 to-white border-b border-stone-200 flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-2xl bg-rose-600 text-white font-black text-sm flex items-center justify-center shadow-xs shrink-0 mt-0.5">
                  #
                </span>
                <div>
                  <h4 className="font-black text-sm sm:text-base text-stone-900 tracking-wide">
                    {selectedSkillModal.skillTag}
                  </h4>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 font-medium mt-1">
                    <span>
                      Điểm rủi ro TB:{' '}
                      <strong
                        className={`font-black ${selectedSkillModal.averageRisk >= 70
                          ? 'text-rose-700'
                          : selectedSkillModal.averageRisk >= 50
                            ? 'text-amber-700'
                            : 'text-sky-700'
                          }`}
                      >
                        {selectedSkillModal.averageRisk}%
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Tổng học sinh đã làm:{' '}
                      <strong className="text-stone-800 font-bold">
                        {rankedStudentsForModalSkill.length}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Khẩn cấp (≥70%):{' '}
                      <strong className="text-rose-600 font-black">
                        {rankedStudentsForModalSkill.filter((s) => s.risk >= 70).length}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedSkillModal(null)}
                className="w-8 h-8 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-500 hover:text-stone-800 flex items-center justify-center transition-all cursor-pointer shrink-0"
                title="Đóng hộp thoại"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 bg-stone-50/60 border-b border-stone-150 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="relative w-full sm:w-80">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm theo tên học sinh hoặc SBD..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="w-full pl-8.5 pr-3 py-1.5 bg-white border border-stone-200 rounded-xl text-xs font-bold text-stone-800 placeholder-stone-400 focus:outline-none focus:border-rose-400 transition-all shadow-2xs"
                  autoFocus
                />
              </div>
              <div className="text-[11px] font-semibold text-stone-500">
                Hiển thị <strong className="text-stone-800">{filteredStudents.length}</strong> / {rankedStudentsForModalSkill.length} thành viên
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-4 select-text">
              {filteredStudents.length === 0 ? (
                <div className="h-full flex items-center justify-center py-12 text-center text-xs text-stone-400 italic">
                  {studentSearch
                    ? 'Không tìm thấy học sinh nào phù hợp với từ khóa tìm kiếm.'
                    : 'Chưa có thành viên nào nộp bài ở kỹ năng này.'}
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-white">
                    <tr className="border-b border-stone-200 text-stone-400 text-[10px] font-black uppercase tracking-wider bg-white">
                      <th className="py-2.5 px-3 w-14 text-center">Hạng</th>
                      <th className="py-2.5 px-3">Học sinh</th>
                      <th className="py-2.5 px-3 w-36">Điểm Rủi ro (R)</th>
                      <th className="py-2.5 px-3 w-32">Thành thạo (M)</th>
                      <th className="py-2.5 px-3 w-28 text-center">Lượt làm</th>
                      <th className="py-2.5 px-3 w-32 text-center">Phân cấp</th>
                      <th className="py-2.5 px-3 w-28 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredStudents.map((st, idx) => {
                      const isCritical = st.risk >= 70;
                      const isHigh = st.risk >= 50 && st.risk < 70;

                      let tierBadge = (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-50 text-sky-700 border border-sky-200">
                          An toàn
                        </span>
                      );
                      if (isCritical) {
                        tierBadge = (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                            Cấp 1 • Khẩn cấp
                          </span>
                        );
                      } else if (isHigh) {
                        tierBadge = (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200">
                            Cấp 2 • Nguy cơ
                          </span>
                        );
                      }

                      return (
                        <tr
                          key={st.id}
                          className="hover:bg-rose-50/30 transition-colors group"
                        >
                          <td className="py-3 px-3 text-center">
                            {idx === 0 ? (
                              <span className="w-6 h-6 rounded-lg bg-red-600 text-white font-black text-[11px] inline-flex items-center justify-center shadow-xs">
                                1
                              </span>
                            ) : idx === 1 ? (
                              <span className="w-6 h-6 rounded-lg bg-orange-500 text-white font-black text-[11px] inline-flex items-center justify-center shadow-xs">
                                2
                              </span>
                            ) : idx === 2 ? (
                              <span className="w-6 h-6 rounded-lg bg-amber-500 text-white font-black text-[11px] inline-flex items-center justify-center shadow-xs">
                                3
                              </span>
                            ) : (
                              <span className="text-stone-500 font-mono font-bold text-xs">
                                #{idx + 1}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <div className="min-w-0">
                              <span className="font-black text-stone-900 block truncate group-hover:text-rose-700 transition-colors">
                                {st.name}
                              </span>
                              <span className="text-[10px] text-stone-400 font-mono block">
                                SBD: {st.sbd || 'SV'}
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <strong
                                  className={`font-mono text-xs font-black ${isCritical
                                    ? 'text-rose-700'
                                    : isHigh
                                      ? 'text-amber-700'
                                      : 'text-sky-700'
                                    }`}
                                >
                                  {st.risk}%
                                </strong>
                                {isCritical && (
                                  <span className="text-[10px] text-rose-600 font-bold">
                                    Vượt ngưỡng
                                  </span>
                                )}
                              </div>
                              <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${isCritical
                                    ? 'bg-gradient-to-r from-rose-500 to-red-600'
                                    : isHigh
                                      ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                                      : 'bg-gradient-to-r from-sky-400 to-blue-500'
                                    }`}
                                  style={{ width: `${Math.min(100, st.risk)}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <strong className="font-mono text-xs font-black text-emerald-700">
                                  {st.mastery}%
                                </strong>
                              </div>
                              <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full transition-all"
                                  style={{ width: `${Math.min(100, st.mastery)}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center">
                            <span className="px-2 py-0.5 rounded-lg bg-stone-100 text-stone-700 font-mono font-bold text-[11px]">
                              {st.count} lượt
                            </span>
                          </td>

                          <td className="py-3 px-3 text-center">{tierBadge}</td>

                          <td className="py-3 px-3 text-right">
                            {onOpenStudentProfile && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSkillModal(null);
                                  onOpenStudentProfile({
                                    id: st.id,
                                    name: st.name,
                                    sbd: st.sbd,
                                  });
                                }}
                                className="px-2.5 py-1 bg-white hover:bg-stone-100 border border-stone-200 text-stone-700 rounded-lg text-[11px] font-bold transition-all cursor-pointer shadow-2xs inline-flex items-center gap-1 active:scale-95"
                                title="Xem hồ sơ học tập chi tiết"
                              >
                                <User className="w-3 h-3 text-stone-500" />
                                <span>Hồ sơ</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="p-3 sm:p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedSkillModal(null)}
                className="px-4 py-2 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
