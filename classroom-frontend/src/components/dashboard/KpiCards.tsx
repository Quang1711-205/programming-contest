import React from 'react';
import { Trophy, Users, Code, CheckCircle2, Award } from 'lucide-react';

interface KpiItem {
  value: number | string;
  change: string;
  isUp: boolean;
}

interface KpiCardsProps {
  isLoading: boolean;
  kpis: {
    contests: KpiItem;
    participants: KpiItem;
    submissions: KpiItem;
    acRate: KpiItem;
    efficiency: KpiItem;
  };
}

export const KpiCards: React.FC<KpiCardsProps> = ({ isLoading, kpis }) => {
  const formatNumber = (num: number | string) => {
    if (typeof num === 'string') return num;
    return num.toLocaleString();
  };

  const renderCard = (
    title: string,
    value: number | string,
    change: string,
    isUp: boolean,
    icon: React.ReactNode,
    iconBgColor: string,
    iconColor: string,
    helperText: string
  ) => {
    if (isLoading) {
      return (
        <div className="light-glass-card p-5 relative overflow-hidden bg-white/70 shadow-sm flex flex-col justify-between min-h-[110px]">
          <div className="flex justify-between items-start">
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">{title}</span>
              <div className="h-7 w-24 admin-skeleton-line" />
            </div>
            <div className={`w-9 h-9 rounded-lg ${iconBgColor} flex items-center justify-center ${iconColor} opacity-50`}>
              {icon}
            </div>
          </div>
          <div className="h-3 w-32 admin-skeleton-line mt-2" />
        </div>
      );
    }

    return (
      <div className="light-glass-card p-5 relative overflow-hidden bg-white/70 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
        <div className="flex justify-between items-start">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">{title}</span>
            <span className="text-2xl font-black text-stone-900 leading-none">{formatNumber(value)}</span>
          </div>
          <div className={`w-9 h-9 rounded-lg ${iconBgColor} flex items-center justify-center ${iconColor}`}>
            {icon}
          </div>
        </div>
        <div className="flex items-center gap-1.5 mt-2 text-[10px] font-semibold text-stone-500">
          <span className={isUp ? 'text-emerald-600' : 'text-red-500'}>{change}</span>
          <span className="text-stone-400">|</span>
          <span className="truncate">{helperText}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {renderCard(
        'Tổng cuộc thi',
        kpis.contests.value,
        kpis.contests.change,
        kpis.contests.isUp,
        <Trophy className="w-5 h-5" />,
        'bg-orange-100 border border-orange-200/50',
        'text-orange-600',
        'So với năm trước'
      )}
      {renderCard(
        'Tổng thí sinh',
        kpis.participants.value,
        kpis.participants.change,
        kpis.participants.isUp,
        <Users className="w-5 h-5" />,
        'bg-blue-100 border border-blue-200/50',
        'text-blue-600',
        'Người tham gia đấu trường'
      )}
      {renderCard(
        'Tổng bài nộp',
        kpis.submissions.value,
        kpis.submissions.change,
        kpis.submissions.isUp,
        <Code className="w-5 h-5" />,
        'bg-indigo-100 border border-indigo-200/50',
        'text-indigo-600',
        'Submissions đã xử lý'
      )}
      {renderCard(
        'Tỷ lệ AC trung bình',
        `${kpis.acRate.value}%`,
        kpis.acRate.change,
        kpis.acRate.isUp,
        <CheckCircle2 className="w-5 h-5" />,
        'bg-emerald-100 border border-emerald-200/50',
        'text-emerald-600',
        'Hiệu số chấp nhận'
      )}
      {renderCard(
        'Hiệu suất trung bình',
        `${kpis.efficiency.value} bài`,
        kpis.efficiency.change,
        kpis.efficiency.isUp,
        <Award className="w-5 h-5" />,
        'bg-amber-100 border border-amber-200/50',
        'text-amber-600',
        'Bài nộp / Thí sinh'
      )}
    </div>
  );
};
export default KpiCards;
