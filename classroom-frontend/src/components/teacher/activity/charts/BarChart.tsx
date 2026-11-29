import React, { useState } from 'react';

export interface SkillBarItem {
  skillTag: string;
  averageMastery: number;
  averageRisk: number;
  studentCount: number;
  totalSubmissions: number;
  correctSubmissions: number;
}

interface Props {
  masteredSkills: SkillBarItem[];
  riskSkills: SkillBarItem[];
  onSkillClick?: (skillTag: string) => void;
  className?: string;
}

export const BarChart: React.FC<Props> = ({
  masteredSkills,
  riskSkills,
  onSkillClick,
  className = '',
}) => {
  const [mode, setMode] = useState<'mastery' | 'risk'>('mastery');

  const items = mode === 'mastery' ? masteredSkills : riskSkills;
  const isMastery = mode === 'mastery';

  return (
    <div className={`bg-white border border-stone-200/90 rounded-2xl p-4 shadow-xs flex flex-col justify-between ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-150 pb-3">
        <div>
          <h4 className="text-xs font-black uppercase tracking-wider text-stone-900">
            {isMastery ? 'TOP 5 KỸ NĂNG VỮNG NHẤT LỚP' : 'TOP 5 KỸ NĂNG CẦN CỦNG CỐ NHẤT'}
          </h4>
          <p className="text-[11px] text-stone-500 font-normal mt-0.5">
            {isMastery
              ? 'Xếp theo điểm thành thạo trung bình của học viên'
              : 'Xếp theo điểm rủi ro cao cần ưu tiên hỗ trợ'}
          </p>
        </div>

        <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-xl">
          <button
            type="button"
            onClick={() => setMode('mastery')}
            className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer border-none ${
              isMastery
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-stone-500 hover:text-stone-800 bg-transparent'
            }`}
          >
            Thành thạo cao
          </button>
          <button
            type="button"
            onClick={() => setMode('risk')}
            className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer border-none ${
              !isMastery
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-stone-500 hover:text-stone-800 bg-transparent'
            }`}
          >
            Rủi ro cao
          </button>
        </div>
      </div>

      <div className="py-3 space-y-3.5">
        {items.length === 0 ? (
          <p className="text-center text-stone-400 text-xs py-8 italic">
            Chưa có bài nộp nào thuộc các kỹ năng để xếp hạng
          </p>
        ) : (
          items.map((it, idx) => {
            const scoreVal = isMastery ? it.averageMastery : it.averageRisk;
            const barBg = isMastery
              ? 'bg-gradient-to-r from-blue-500 to-indigo-500'
              : 'bg-gradient-to-r from-amber-500 to-rose-500';
            const badgeColor = isMastery
              ? 'bg-blue-50 text-blue-800 border-blue-200'
              : scoreVal >= 70
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-orange-50 text-orange-800 border-orange-200';

            const acRate = it.totalSubmissions > 0
              ? Math.round((it.correctSubmissions / it.totalSubmissions) * 100)
              : 0;

            return (
              <div
                key={it.skillTag}
                onClick={() => onSkillClick && onSkillClick(it.skillTag)}
                className="group cursor-pointer rounded-xl p-2 hover:bg-stone-50 transition-all text-left"
              >
                <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-stone-100 text-stone-600 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-stone-800 truncate group-hover:text-orange-600 transition-colors">
                      {it.skillTag}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10.5px] text-stone-400 font-medium">
                      {it.studentCount} HV • AC {acRate}%
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-black border ${badgeColor}`}
                    >
                      {isMastery ? `M: ${scoreVal}%` : `R: ${scoreVal}%`}
                    </span>
                  </div>
                </div>

                <div className="w-full h-2 rounded-full bg-stone-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barBg}`}
                    style={{ width: `${Math.max(4, Math.min(100, scoreVal))}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="pt-2 border-t border-stone-150 text-[11px] text-stone-400 text-right">
        Nhấn vào kỹ năng để lọc danh sách học viên
      </div>
    </div>
  );
};
