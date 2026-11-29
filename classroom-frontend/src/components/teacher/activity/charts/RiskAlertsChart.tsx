import React from 'react';
import {
  AlertTriangle,
  ExternalLink,
  ShieldAlert,
  ChevronRight,
  TrendingDown,
  User,
  Info,
} from 'lucide-react';

export interface AlertItem {
  id: string;
  studentId: string;
  student?: {
    name?: string;
    sbd?: string;
  };
  message: string;
  riskScore: number;
  masteryScore: number;
  alertType: string;
  createdAt?: string;
  skillTag?: string;
}

interface Props {
  alerts: AlertItem[];
  onOpenDetails: () => void;
  onOpenStudentProfile: (student: { id: string; name: string; sbd?: string }) => void;
  onDismissAlert?: (alertId: string) => void;
}

export const RiskAlertsChart: React.FC<Props> = ({
  alerts,
  onOpenDetails,
  onOpenStudentProfile,
}) => {
  const previewAlerts = React.useMemo(() => {
    if (!alerts || alerts.length === 0) return [];
    return [...alerts].sort((a, b) => b.riskScore - a.riskScore).slice(0, 5);
  }, [alerts]);

  if (!alerts || alerts.length === 0) return null;

  const criticalAlerts = alerts.filter((a) => a.riskScore >= 80);
  const highAlerts = alerts.filter((a) => a.riskScore >= 70 && a.riskScore < 80);
  const warningAlerts = alerts.filter((a) => a.riskScore < 70);

  const total = alerts.length;
  const criticalPercent = Math.round((criticalAlerts.length / total) * 100);
  const highPercent = Math.round((highAlerts.length / total) * 100);
  const warningPercent = Math.max(0, 100 - criticalPercent - highPercent);

  const extractSkillFromMessage = (msg: string) => {
    const match = msg.match(/kỹ năng\s+(.*?)(?:\s+có\s+rủi\s+ro|\.|$)/i);
    if (match && match[1]) {
      return match[1].trim();
    }
    return 'Củng cố kiến thức tổng hợp';
  };

  return (
    <div className="bg-white border border-rose-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 font-sans select-none text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rose-150 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-rose-500/10 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <AlertTriangle className="w-4 h-4 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-black text-rose-950 uppercase tracking-wider">
                CẢNH BÁO NGUY CƠ HỌC TẬP & CẤP ĐỘ QUẢN LÝ
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                {total} cảnh báo vượt ngưỡng
              </span>
            </div>

          </div>
        </div>

        <button
          type="button"
          onClick={onOpenDetails}
          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow-2xs active:scale-95 self-start sm:self-auto"
          title="Xem danh sách chi tiết tất cả các cảnh báo nguy cơ"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Xem chi tiết danh sách ({total})</span>
          <ChevronRight className="w-3 h-3 text-rose-500" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-red-50/70 border border-red-200/90 rounded-xl p-3 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-600 inline-block animate-ping" />
              <span className="text-[10px] font-black uppercase text-red-800 tracking-wider">
                Cấp 1 • Khẩn cấp (R ≥ 80%)
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-red-900">{criticalAlerts.length}</span>
              <span className="text-[11px] font-bold text-red-600">trường hợp</span>
            </div>
          </div>
          <div className="w-8 h-8 rounded-xl bg-red-100 border border-red-200 text-red-700 flex items-center justify-center font-black text-xs shrink-0">
            {criticalPercent}%
          </div>
        </div>

        <div className="bg-orange-50/70 border border-orange-200/90 rounded-xl p-3 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-orange-500 inline-block" />
              <span className="text-[10px] font-black uppercase text-orange-800 tracking-wider">
                Cấp 2 • Nguy cơ cao (70-79%)
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-orange-900">{highAlerts.length}</span>
              <span className="text-[11px] font-bold text-orange-600">trường hợp</span>
            </div>

          </div>
          <div className="w-8 h-8 rounded-xl bg-orange-100 border border-orange-200 text-orange-700 flex items-center justify-center font-black text-xs shrink-0">
            {highPercent}%
          </div>
        </div>

        <div className="bg-amber-50/70 border border-amber-200/90 rounded-xl p-3 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
              <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider">
                Cấp 3 • Cần theo dõi (50-69%)
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-amber-900">{warningAlerts.length}</span>
              <span className="text-[11px] font-bold text-amber-600">trường hợp</span>
            </div>

          </div>
          <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center font-black text-xs shrink-0">
            {warningPercent}%
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10.5px] font-bold text-stone-500">
          <span>Tỷ lệ phân cấp rủi ro can thiệp ({total} trường hợp)</span>
          <div className="flex items-center gap-3 text-[10px]">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-red-600 inline-block" /> Khẩn cấp ({criticalPercent}%)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-orange-500 inline-block" /> Nguy cơ cao ({highPercent}%)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> Theo dõi ({warningPercent}%)
            </span>
          </div>
        </div>

        <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden flex shadow-2xs">
          {criticalAlerts.length > 0 && (
            <div
              className="h-full bg-red-600 transition-all duration-500 hover:opacity-90"
              style={{ width: `${criticalPercent}%` }}
              title={`Khẩn cấp: ${criticalAlerts.length} học sinh (${criticalPercent}%)`}
            />
          )}
          {highAlerts.length > 0 && (
            <div
              className="h-full bg-orange-500 transition-all duration-500 hover:opacity-90"
              style={{ width: `${highPercent}%` }}
              title={`Nguy cơ cao: ${highAlerts.length} học sinh (${highPercent}%)`}
            />
          )}
          {warningAlerts.length > 0 && (
            <div
              className="h-full bg-amber-500 transition-all duration-500 hover:opacity-90"
              style={{ width: `${warningPercent}%` }}
              title={`Cần theo dõi: ${warningAlerts.length} học sinh (${warningPercent}%)`}
            />
          )}
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-[11px] font-bold text-stone-600">
          <span>Biểu đồ đo lường mức độ rủi ro (R) từng học sinh vượt ngưỡng</span>
          <div className="flex items-center gap-2 text-[10px] text-stone-400">
            <span>Ngưỡng cảnh báo: <strong className="text-amber-600 font-bold">50%</strong></span>
            <span>•</span>
            <span>Ngưỡng can thiệp: <strong className="text-red-600 font-bold">70%</strong></span>
          </div>
        </div>

        <div className="space-y-2">
          {previewAlerts.map((alert) => {
            const isCritical = alert.riskScore >= 80;
            const isHigh = alert.riskScore >= 70 && alert.riskScore < 80;
            const skillName = alert.skillTag || extractSkillFromMessage(alert.message);

            const badgeConfig = isCritical
              ? {
                label: 'Khẩn cấp',
                bg: 'bg-red-100',
                text: 'text-red-800',
                border: 'border-red-200',
                barGradient: 'from-red-600 to-rose-500',
                dot: 'bg-red-600',
              }
              : isHigh
                ? {
                  label: 'Nguy cơ cao',
                  bg: 'bg-orange-100',
                  text: 'text-orange-800',
                  border: 'border-orange-200',
                  barGradient: 'from-orange-500 to-amber-500',
                  dot: 'bg-orange-500',
                }
                : {
                  label: 'Cần theo dõi',
                  bg: 'bg-amber-100',
                  text: 'text-amber-800',
                  border: 'border-amber-200',
                  barGradient: 'from-amber-400 to-yellow-500',
                  dot: 'bg-amber-500',
                };

            return (
              <div
                key={alert.id}
                className="bg-stone-50/70 hover:bg-stone-100/80 border border-stone-200/80 rounded-xl p-2.5 transition-all flex flex-col md:flex-row md:items-center justify-between gap-2.5"
              >
                <div className="md:w-5/12 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${badgeConfig.dot} shrink-0`} />
                    <span className="text-xs font-black text-stone-900 truncate">
                      {alert.student?.name || 'Học sinh'}
                    </span>
                    {alert.student?.sbd && (
                      <span className="text-[9.5px] font-mono px-1.5 py-0.2 rounded bg-stone-200/70 text-stone-600 font-bold">
                        {alert.student.sbd}
                      </span>
                    )}
                    <span className={`px-1.5 py-0.2 rounded-md text-[9.5px] font-bold border ${badgeConfig.bg} ${badgeConfig.text} ${badgeConfig.border}`}>
                      {badgeConfig.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 truncate" title={skillName}>
                    Kỹ năng: <strong className="text-stone-700">{skillName}</strong>
                  </p>
                </div>

                <div className="md:w-5/12 flex items-center gap-3">
                  <div className="flex-1 space-y-1">
                    <div className="relative w-full h-2.5 bg-stone-200/80 rounded-full overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-red-400 z-10"
                        style={{ left: '70%' }}
                        title="Ngưỡng can thiệp 70%"
                      />
                      <div
                        className={`h-full bg-gradient-to-r ${badgeConfig.barGradient} rounded-full transition-all duration-500`}
                        style={{ width: `${Math.min(100, Math.max(0, alert.riskScore))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-stone-400">
                      <span>0%</span>
                      <span className="text-red-500 font-bold">70% can thiệp</span>
                      <span>100%</span>
                    </div>
                  </div>

                  <div className="text-right shrink-0 w-16">
                    <div className={`text-xs font-black font-mono ${isCritical ? 'text-red-600' : isHigh ? 'text-orange-600' : 'text-amber-600'}`}>
                      R: {Math.round(alert.riskScore)}%
                    </div>
                    <div className="text-[10px] font-medium font-mono text-stone-400">
                      M: {Math.round(alert.masteryScore)}%
                    </div>
                  </div>
                </div>

                <div className="md:w-2/12 flex items-center justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenStudentProfile({
                        id: alert.studentId,
                        name: alert.student?.name || 'Học sinh',
                        sbd: alert.student?.sbd,
                      })
                    }
                    className="px-2.5 py-1 bg-white hover:bg-stone-50 text-stone-700 hover:text-stone-900 rounded-lg text-[11px] font-bold border border-stone-200 transition-all cursor-pointer shadow-2xs active:scale-95 flex items-center gap-1"
                  >
                    <User className="w-3 h-3 text-stone-400" />
                    <span>Hồ sơ</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {alerts.length > 5 && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={onOpenDetails}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-rose-700 hover:text-rose-900 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-all cursor-pointer shadow-2xs active:scale-95"
            >
              <span>Xem thêm {alerts.length - 5} cảnh báo khác trong danh sách chi tiết</span>
              <ChevronRight className="w-3.5 h-3.5 text-rose-500" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
