import React, { useState } from 'react';

export interface HeatmapCell {
  skillTag: string;
  mastery: number;
  risk: number;
  count: number;
  status: string;
}

export interface HeatmapRow {
  student: {
    id: string;
    name: string;
    sbd?: string;
  };
  cells: HeatmapCell[];
}

interface Props {
  skills: string[];
  rows: HeatmapRow[];
  onSelectStudent?: (studentId: string) => void;
  className?: string;
}

export const StudentSkillHeatmap: React.FC<Props> = ({
  skills,
  rows,
  onSelectStudent,
  className = '',
}) => {
  const [hoveredCell, setHoveredCell] = useState<{
    studentName: string;
    skillTag: string;
    mastery: number;
    risk: number;
    count: number;
    status: string;
  } | null>(null);

  if (!skills || skills.length === 0 || !rows || rows.length === 0) {
    return (
      <div className="p-8 text-center text-stone-400 text-xs italic bg-white rounded-2xl border border-stone-200">
        Chưa có dữ liệu ma trận học viên và kỹ năng
      </div>
    );
  }

  const getCellBg = (cell: HeatmapCell) => {
    if (cell.count === 0 || cell.status === 'UNATTEMPTED') {
      return 'bg-stone-100 text-stone-400 border-stone-200';
    }
    if (cell.count < 3 || cell.status === 'INSUFFICIENT_DATA') {
      return 'bg-slate-100 text-slate-700 border-slate-200';
    }
    if (cell.risk >= 70 || cell.mastery < 20) {
      return 'bg-rose-100 text-rose-900 border-rose-300 font-bold';
    }
    if (cell.risk > 50 || cell.mastery < 30) {
      return 'bg-orange-100 text-orange-950 border-orange-300 font-bold';
    }
    if (cell.risk > 30) {
      return 'bg-amber-100 text-amber-900 border-amber-300 font-semibold';
    }
    return 'bg-emerald-100 text-emerald-900 border-emerald-300 font-semibold';
  };

  return (
    <div className={`bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-3.5 text-left ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-150 pb-3">
        <div>
          <h4 className="text-xs font-black uppercase tracking-wider text-stone-900">
            BẢN ĐỒ NHIỆT NĂNG LỰC: HỌC VIÊN × KỸ NĂNG (HEATMAP)
          </h4>
          <p className="text-[11px] text-stone-500 font-normal mt-0.5">
            Phát hiện ngay học viên đang gặp rủi ro cao ở từng kỹ năng cụ thể
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
          <span className="flex items-center gap-1 text-emerald-800">
            <span className="w-2.5 h-2.5 rounded bg-emerald-300 border border-emerald-400" />
            Thành thạo (≤30%)
          </span>
          <span className="flex items-center gap-1 text-amber-800">
            <span className="w-2.5 h-2.5 rounded bg-amber-300 border border-amber-400" />
            Rủi ro vừa (30-50%)
          </span>
          <span className="flex items-center gap-1 text-orange-800">
            <span className="w-2.5 h-2.5 rounded bg-orange-300 border border-orange-400" />
            Rủi ro TB-Cao (&gt;50%)
          </span>
          <span className="flex items-center gap-1 text-rose-800">
            <span className="w-2.5 h-2.5 rounded bg-rose-400 border border-rose-500" />
            Rủi ro cao (≥70%)
          </span>
          <span className="flex items-center gap-1 text-slate-500">
            <span className="w-2.5 h-2.5 rounded bg-slate-200 border border-slate-300" />
            Chưa đủ dữ liệu
          </span>
        </div>
      </div>

      <div className="relative overflow-x-auto border border-stone-200 rounded-xl">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-stone-50 border-b border-stone-200 text-stone-700">
              <th className="sticky left-0 bg-stone-50 z-10 px-3 py-2 text-left font-black w-48 border-r border-stone-200 shadow-2xs">
                Học viên
              </th>
              {skills.map((skill, idx) => (
                <th
                  key={idx}
                  className="px-2.5 py-2 text-center font-bold min-w-32 max-w-44 truncate text-[11px] border-r border-stone-200"
                  title={skill}
                >
                  {skill}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={row.student.id}
                className="border-b border-stone-150 hover:bg-stone-50/50 transition-colors"
              >
                <td
                  className="sticky left-0 bg-white z-10 px-3 py-2.5 border-r border-stone-200 shadow-2xs cursor-pointer group"
                  onClick={() => onSelectStudent && onSelectStudent(row.student.id)}
                >
                  <p className="font-bold text-stone-900 group-hover:text-orange-600 transition-colors truncate">
                    {row.student.name}
                  </p>
                  {row.student.sbd && (
                    <span className="text-[10px] text-stone-400 font-mono">
                      SBD: {row.student.sbd}
                    </span>
                  )}
                </td>

                {row.cells.map((cell, cIdx) => {
                  const bgClass = getCellBg(cell);
                  return (
                    <td
                      key={cIdx}
                      className="p-1 border-r border-stone-200 text-center"
                      onMouseEnter={() =>
                        setHoveredCell({
                          studentName: row.student.name,
                          skillTag: cell.skillTag,
                          mastery: cell.mastery,
                          risk: cell.risk,
                          count: cell.count,
                          status: cell.status,
                        })
                      }
                      onMouseLeave={() => setHoveredCell(null)}
                      onClick={() => onSelectStudent && onSelectStudent(row.student.id)}
                    >
                      <div
                        className={`py-1.5 px-2 rounded-lg border text-[10.5px] cursor-pointer transition-all hover:scale-105 shadow-2xs ${bgClass}`}
                      >
                        {cell.count === 0 ? (
                          <span className="text-[9.5px] text-stone-400">-</span>
                        ) : (
                          <div className="flex flex-col items-center">
                            <span className="font-mono text-[10px]">
                              R: {cell.risk}%
                            </span>
                            <span className="text-[9px] opacity-75 font-mono">
                              M: {cell.mastery}%
                            </span>
                          </div>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hoveredCell && (
        <div className="text-[11px] bg-stone-900/90 text-white p-2.5 rounded-xl shadow-lg flex items-center justify-between gap-4 animate-fadeIn">
          <div>
            <span className="text-orange-400 font-bold">{hoveredCell.studentName}</span>
            <span className="text-stone-400 mx-1.5">•</span>
            <span className="font-bold">{hoveredCell.skillTag}</span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10.5px]">
            <span className="text-blue-300">Thành thạo (M): {hoveredCell.mastery}%</span>
            <span className="text-orange-300">Rủi ro (R): {hoveredCell.risk}%</span>
            <span className="text-stone-300">({hoveredCell.count} bài nộp)</span>
          </div>
        </div>
      )}
    </div>
  );
};
