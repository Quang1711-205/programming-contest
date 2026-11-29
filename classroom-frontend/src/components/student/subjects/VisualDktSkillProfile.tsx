import React, { useEffect, useState, useMemo } from 'react';
import {
  BrainCircuit,
  AlertTriangle,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  Award,
  ArrowRight,
  ShieldAlert,
  ChevronRight,
  Info
} from 'lucide-react';
import { personalizationService } from '../../../services/personalizationService';
import type { DktSkillMastery, StudentTelemetryPredictionDto } from '../../../services/personalizationService';
import { FloatingAiInsightToast } from './FloatingAiInsightToast';
import { SkillXaiDetailModal } from './SkillXaiDetailModal';

interface VisualDktSkillProfileProps {
  subjectId: string;
  subjectName?: string;
  onOpenChallengeTest?: () => void;
  isFullView?: boolean;
}

export const VisualDktSkillProfile: React.FC<VisualDktSkillProfileProps> = ({
  subjectId,
  subjectName,
  onOpenChallengeTest,
  isFullView = true,
}) => {
  const [skills, setSkills] = useState<DktSkillMastery[]>([]);
  const [allSkills, setAllSkills] = useState<DktSkillMastery[]>([]);
  const [telemetry, setTelemetry] = useState<StudentTelemetryPredictionDto | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedSkillForXai, setSelectedSkillForXai] = useState<DktSkillMastery | null>(null);
  const [isXaiModalOpen, setIsXaiModalOpen] = useState(false);

  const [hoveredRadarSkill, setHoveredRadarSkill] = useState<{
    skill: DktSkillMastery & { accuracy: number; mastery: number; riskPercent: number };
    x: number;
    y: number;
  } | null>(null);

  const formatDec = (val?: number | null) => (val !== undefined && val !== null ? Math.round(val * 10) / 10 : 0);

  const fetchMasteryData = async () => {
    if (!subjectId) return;
    setLoading(true);
    try {
      const res = await personalizationService.getStudentMasteryMap(subjectId);
      const rawScores = res.scores || [];

      const evaluatedSkills: DktSkillMastery[] = rawScores.map((s: any) => ({
        loId: s.loId,
        loTitle: s.loTitle || s.loId,
        masteryPercent: s.masteryPercent ?? 0,
        totalAttempts: s.totalAttempts ?? 0,
        correctAttempts: s.correctAttempts ?? 0,
        consecutiveFailures: s.consecutiveFailures ?? 0,
        riskPercent: s.riskPercent,
        lastAssessedAt: s.lastAssessedAt,
        hasData: Boolean(s.totalAttempts && s.totalAttempts > 0),
      }));

      const filtered = evaluatedSkills.filter((s) => s.hasData);
      setAllSkills(evaluatedSkills);
      setSkills(filtered);

      const telRes = await personalizationService.getTelemetryPrediction(subjectId);
      if (telRes) {
        setTelemetry(telRes);
      }
    } catch (err) {
      console.error('Failed to fetch student DKT mastery map:', err);
      setSkills([]);
      setAllSkills([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMasteryData();
  }, [subjectId]);

  const handleOpenXaiModal = (skill: DktSkillMastery) => {
    setSelectedSkillForXai(skill);
    setIsXaiModalOpen(true);
  };

  const computeLightGbmRisk = (masteryPct: number, consecutiveFailures: number) => {
    const fMastery = Math.min(1.0, Math.max(0.0, masteryPct / 100));
    const t1 = consecutiveFailures >= 3 ? 1.8 : consecutiveFailures >= 2 ? 0.9 : consecutiveFailures === 1 ? 0.3 : -0.5;
    const t2 = fMastery < 0.40 ? 1.3 : fMastery >= 0.70 ? -1.1 : -0.1;
    const t3 = consecutiveFailures >= 2 ? 0.5 : -0.4;
    const rawLogit = -1.90 + t1 + t2 + t3;
    const dropoutProb = 1.0 / (1.0 + Math.exp(-rawLogit));
    return Math.round(dropoutProb * 1000) / 10.0;
  };

  const enrichedSkills = useMemo(() => {
    return skills.map((s) => {
      const accuracy = s.totalAttempts > 0 ? formatDec((s.correctAttempts / s.totalAttempts) * 100) : 0;
      const mastery = formatDec(s.masteryPercent);
      const riskPercent =
        s.riskPercent !== undefined && s.riskPercent !== null
          ? formatDec(s.riskPercent)
          : computeLightGbmRisk(mastery, s.consecutiveFailures || 0);

      return {
        ...s,
        accuracy,
        mastery,
        riskPercent,
      };
    });
  }, [skills]);

  const sortedByRisk = useMemo(() => {
    return [...enrichedSkills].sort((a, b) => b.riskPercent - a.riskPercent);
  }, [enrichedSkills]);

  const weakestSkill = sortedByRisk[0] || null;

  const sortedByMastery = useMemo(() => {
    return [...enrichedSkills].sort((a, b) => b.mastery - a.mastery);
  }, [enrichedSkills]);

  const strongestSkill = sortedByMastery[0] || null;

  if (loading) {
    if (!isFullView) return null;
    return (
      <div className="w-full py-16 flex flex-col items-center justify-center space-y-2.5 bg-white rounded-2xl border border-stone-200/80 shadow-2xs">
        <div className="w-9 h-9 border-3 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
        <p className="text-xs text-stone-600 font-extrabold animate-pulse">
          Đang truy vấn dữ liệu CSDL Năng lực DKT & LightGBM...
        </p>
      </div>
    );
  }

  if (!isFullView) {
    if (skills.length === 0) return null;
    return (
      <FloatingAiInsightToast
        subjectId={subjectId}
        weakestSkill={weakestSkill}
        strongestSkill={strongestSkill}
        onOpenChallengeTest={onOpenChallengeTest}
      />
    );
  }

  const totalEvaluatedSkills = enrichedSkills.length;
  const totalCourseSkills = allSkills.length;

  const avgMastery =
    totalEvaluatedSkills > 0
      ? formatDec(enrichedSkills.reduce((acc, s) => acc + s.mastery, 0) / totalEvaluatedSkills)
      : 0;

  const totalAttemptsSum = enrichedSkills.reduce((sum, s) => sum + s.totalAttempts, 0);
  const correctAttemptsSum = enrichedSkills.reduce((sum, s) => sum + s.correctAttempts, 0);
  const overallAccuracy =
    totalAttemptsSum > 0 ? formatDec((correctAttemptsSum / totalAttemptsSum) * 100) : 0;

  const avgRisk =
    totalEvaluatedSkills > 0
      ? formatDec(enrichedSkills.reduce((acc, s) => acc + s.riskPercent, 0) / totalEvaluatedSkills)
      : 0;

  return (
    <div className="space-y-4 sm:space-y-5 animate-fadeIn font-sans text-left pb-2 w-full">
      {selectedSkillForXai && (
        <SkillXaiDetailModal
          isOpen={isXaiModalOpen}
          onClose={() => setIsXaiModalOpen(false)}
          skill={selectedSkillForXai}
          subjectId={subjectId}
          onOpenRemedialTopic={() => {
            if (onOpenChallengeTest) onOpenChallengeTest();
          }}
        />
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-3.5">
        
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5">
          <span className="text-[10.5px] font-bold text-stone-400 uppercase tracking-wide block">
            ĐỘ THÀNH THẠO TRUNG BÌNH
          </span>
          <div className="flex items-center justify-between gap-2">
            <span className="text-2xl sm:text-2.5xl font-black text-blue-600 font-sans">
              {avgMastery}%
            </span>
            <div className="relative w-8 h-8 shrink-0">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-stone-100 stroke-current"
                  strokeWidth="3.5"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="text-blue-500 stroke-current transition-all duration-700"
                  strokeDasharray={`${avgMastery}, 100`}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
            </div>
          </div>
          <p className="text-xs text-stone-500 font-semibold truncate">
            {totalEvaluatedSkills}/{totalCourseSkills || totalEvaluatedSkills} kỹ năng có dữ liệu
          </p>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5">
          <span className="text-[10.5px] font-bold text-stone-400 uppercase tracking-wide block">
            TỶ LỆ AC TỔNG
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl sm:text-2.5xl font-black text-emerald-600 font-sans">
              {overallAccuracy}%
            </span>
          </div>
          <p className="text-xs text-emerald-600 font-semibold truncate flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>{correctAttemptsSum}/{totalAttemptsSum} bài nộp đạt</span>
          </p>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-orange-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5">
          <span className="text-[10.5px] font-bold text-orange-700 uppercase tracking-wide flex items-center justify-between">
            <span>RỦI RO TRUNG BÌNH</span>
            <ShieldAlert className="w-3.5 h-3.5 text-orange-600" />
          </span>
          <div>
            <span className="text-2xl sm:text-2.5xl font-black text-orange-600 font-sans">
              {avgRisk}%
            </span>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold inline-block w-fit border ${
            avgRisk >= 18.5
              ? 'bg-orange-50 text-orange-800 border-orange-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}>
            {avgRisk >= 18.5 ? '⚠️ Cần Can Thiệp' : '✅ An Toàn'}
          </span>
        </div>

        <div
          onClick={() => strongestSkill && handleOpenXaiModal(strongestSkill)}
          className="p-3.5 sm:p-4 rounded-2xl bg-white border border-blue-200/90 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5 cursor-pointer group"
        >
          <span className="text-[10.5px] font-bold text-blue-700 uppercase tracking-wide flex items-center justify-between">
            <span>MẠNH NHẤT</span>
            <Award className="w-3.5 h-3.5 text-blue-600" />
          </span>
          <div>
            <h4 className="text-xs font-bold text-stone-900 truncate group-hover:text-blue-600 transition-colors" title={strongestSkill?.loTitle}>
              {strongestSkill ? strongestSkill.loTitle : 'Chưa có dữ liệu'}
            </h4>
            <span className="text-lg sm:text-xl font-black text-blue-600 font-sans">
              {strongestSkill ? `${strongestSkill.mastery}%` : '0%'}
            </span>
          </div>
          <span className="text-xs text-blue-700 font-bold flex items-center gap-1 group-hover:underline">
            <span>Xem phân tích</span>
            <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>

        <div
          onClick={() => weakestSkill && handleOpenXaiModal(weakestSkill)}
          className="p-3.5 sm:p-4 rounded-2xl bg-white border border-orange-200/90 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-1.5 cursor-pointer group"
        >
          <span className="text-[10.5px] font-bold text-orange-700 uppercase tracking-wide flex items-center justify-between">
            <span>CẦN CỦNG CỐ</span>
            <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />
          </span>
          <div>
            <h4 className="text-xs font-bold text-stone-900 truncate group-hover:text-orange-600 transition-colors" title={weakestSkill?.loTitle}>
              {weakestSkill ? weakestSkill.loTitle : 'Chưa có dữ liệu'}
            </h4>
            <div className="flex items-center gap-1.5">
              <span className="text-lg sm:text-xl font-black text-orange-600 font-sans">
                {weakestSkill ? `${weakestSkill.mastery}%` : '0%'}
              </span>
              {weakestSkill && (
                <span className="text-[10px] font-bold text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200">
                  Rủi ro: {weakestSkill.riskPercent}%
                </span>
              )}
            </div>
          </div>
          <span className="text-xs text-orange-700 font-bold flex items-center gap-1 group-hover:underline">
            <span>Xem chẩn đoán XAI</span>
            <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">

        <div className="lg:col-span-1 bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-4.5 pb-2 sm:pb-2 shadow-2xs space-y-1.5 flex flex-col justify-between text-left relative">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-2.5">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                <BrainCircuit className="w-4 h-4 stroke-[2.5]" />
              </span>
              <div>
                <h3 className="text-[12px] sm:text-[14px] font-extrabold text-stone-900 tracking-wide uppercase">
                  BIỂU ĐỒ NĂNG LỰC TỪNG SKILL
                </h3>
                <p className="text-[10px] text-stone-500 font-medium">
                  Phân tích song song mức độ thành thạo và mức độ rủi ro theo từng skill
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 bg-stone-50 px-2.5 py-1.5 rounded-xl border border-stone-200/80 text-[10px] font-bold shrink-0">
              <span className="flex items-center gap-1 text-blue-700">
                <span className="w-2 h-2 rounded-sm bg-blue-600 border border-blue-700 inline-block" />
                Mức độ thành thạo
              </span>
              <span className="flex items-center gap-1 text-orange-700">
                <span className="w-2 h-2 rounded-sm bg-orange-500 border border-orange-600 inline-block" />
                Mức độ rủi ro
              </span>
            </div>
          </div>

          <div className="w-full flex-1 flex items-center justify-center pt-1 pb-0 my-0">
            {(() => {
              if (enrichedSkills.length === 0) {
                return (
                  <div className="py-12 text-center text-stone-400 text-xs font-bold space-y-2">
                    <Info className="w-6 h-6 mx-auto text-stone-300" />
                    <p>Chưa có dữ liệu bài nộp để dựng biểu đồ Radar.</p>
                  </div>
                );
              }

              const chartSkills = enrichedSkills;
              const numSkills = chartSkills.length;
              const cx = 250;
              const cy = 195;
              const maxRadius = 142;

              const getCoordinates = (index: number, valuePct: number) => {
                const angle = -Math.PI / 2 + (2 * Math.PI * index) / numSkills;
                const r = (Math.max(5, Math.min(100, valuePct)) / 100) * maxRadius;
                return {
                  x: cx + r * Math.cos(angle),
                  y: cy + r * Math.sin(angle),
                  angle,
                };
              };

              const levels = [20, 40, 60, 80, 100];

              const polygonPointsMastery = chartSkills
                .map((s, i) => {
                  const { x, y } = getCoordinates(i, s.mastery);
                  return `${x},${y}`;
                })
                .join(' ');

              const polygonPointsRisk = chartSkills
                .map((s, i) => {
                  const { x, y } = getCoordinates(i, s.riskPercent);
                  return `${x},${y}`;
                })
                .join(' ');

              return (
                <div className="w-full max-w-[500px] mx-auto relative pt-1">
                  <svg
                    viewBox="0 0 500 385"
                    className="w-full h-auto drop-shadow-2xs overflow-visible select-none"
                  >
                    <defs>
                      <radialGradient id="radarMasteryGrad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#2563EB" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.10" />
                      </radialGradient>
                      <radialGradient id="radarRiskGrad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#F97316" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#FB923C" stopOpacity="0.10" />
                      </radialGradient>
                    </defs>

                    {levels.map((level) => {
                      const levelPoints = chartSkills
                        .map((_, i) => {
                          const { x, y } = getCoordinates(i, level);
                          return `${x},${y}`;
                        })
                        .join(' ');

                      return (
                        <g key={level}>
                          <polygon
                            points={levelPoints}
                            fill="none"
                            stroke="#E5E7EB"
                            strokeDasharray={level === 100 ? '0' : '3 3'}
                            strokeWidth={level === 100 ? '1.2' : '0.9'}
                          />
                          <text
                            x={cx + 4}
                            y={cy - (level / 100) * maxRadius + 3}
                            className="text-[8.5px] fill-stone-300 font-sans font-bold pointer-events-none"
                          >
                            {level}%
                          </text>
                        </g>
                      );
                    })}

                    {chartSkills.map((s, i) => {
                      const { x: outerX, y: outerY, angle } = getCoordinates(i, 100);
                      const labelRadius = maxRadius + 26;
                      const labelX = cx + labelRadius * Math.cos(angle);
                      const labelY = cy + labelRadius * Math.sin(angle);

                      return (
                        <g key={i}>
                          <line
                            x1={cx}
                            y1={cy}
                            x2={outerX}
                            y2={outerY}
                            stroke="#E5E7EB"
                            strokeWidth="1.2"
                          />
                          <foreignObject
                            x={labelX - 60}
                            y={labelY - 12}
                            width="120"
                            height="24"
                            className="overflow-visible"
                          >
                            <div
                              onClick={() => handleOpenXaiModal(s)}
                              onMouseEnter={() => setHoveredRadarSkill({ skill: s, x: labelX, y: labelY })}
                              onMouseLeave={() => setHoveredRadarSkill(null)}
                              className="px-2 py-0.5 rounded-lg text-[11.5px] font-bold text-center transition-all cursor-pointer text-stone-800 hover:text-blue-600 hover:scale-105 active:scale-95 truncate"
                              title={`Kỹ năng: ${s.loTitle} | Thành thạo: ${s.mastery}% | Rủi ro: ${s.riskPercent}% (Click để xem XAI)`}
                            >
                              <span className="truncate">{s.loTitle}</span>
                            </div>
                          </foreignObject>
                        </g>
                      );
                    })}

                    <polygon
                      points={polygonPointsMastery}
                      fill="url(#radarMasteryGrad)"
                      stroke="#2563EB"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                      className="transition-all duration-700"
                    />

                    <polygon
                      points={polygonPointsRisk}
                      fill="url(#radarRiskGrad)"
                      stroke="#F97316"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                      className="transition-all duration-700"
                    />

                    {chartSkills.map((s, i) => {
                      const coords = getCoordinates(i, s.mastery);
                      return (
                        <g
                          key={`mastery_${i}`}
                          onClick={() => handleOpenXaiModal(s)}
                          onMouseEnter={() => setHoveredRadarSkill({ skill: s, x: coords.x, y: coords.y })}
                          onMouseLeave={() => setHoveredRadarSkill(null)}
                          className="group cursor-pointer"
                        >
                          <circle
                            cx={coords.x}
                            cy={coords.y}
                            r="4.5"
                            fill="#FFFFFF"
                            stroke="#2563EB"
                            strokeWidth="2"
                            className="transition-all group-hover:r-6 group-hover:fill-blue-600 group-hover:stroke-white shadow-xs"
                          />
                        </g>
                      );
                    })}

                    {chartSkills.map((s, i) => {
                      const coords = getCoordinates(i, s.riskPercent);
                      return (
                        <g
                          key={`risk_${i}`}
                          onClick={() => handleOpenXaiModal(s)}
                          onMouseEnter={() => setHoveredRadarSkill({ skill: s, x: coords.x, y: coords.y })}
                          onMouseLeave={() => setHoveredRadarSkill(null)}
                          className="group cursor-pointer"
                        >
                          <circle
                            cx={coords.x}
                            cy={coords.y}
                            r="4.5"
                            fill="#FFFFFF"
                            stroke="#F97316"
                            strokeWidth="2"
                            className="transition-all group-hover:r-6 group-hover:fill-orange-600 group-hover:stroke-white shadow-xs"
                          />
                        </g>
                      );
                    })}

                    {hoveredRadarSkill && (
                      <g className="pointer-events-none transition-all duration-200 z-50">
                        <foreignObject
                          x={Math.max(10, Math.min(310, hoveredRadarSkill.x - 90))}
                          y={Math.max(5, hoveredRadarSkill.y - 108)}
                          width="180"
                          height="90"
                          className="overflow-visible"
                        >
                          <div className="p-2.5 bg-stone-900/95 text-white rounded-xl shadow-2xl border border-stone-700/80 backdrop-blur-md space-y-1 text-xs font-sans">
                            <div className="font-black text-white text-[11.5px] border-b border-stone-700/80 pb-1 truncate">
                              Kỹ năng: {hoveredRadarSkill.skill.loTitle}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-blue-400 font-bold flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
                                Mức độ thành thạo:
                              </span>
                              <span className="font-extrabold text-blue-300">{hoveredRadarSkill.skill.mastery}%</span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-orange-400 font-bold flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-orange-500 inline-block" />
                                Mức độ rủi ro:
                              </span>
                              <span className="font-extrabold text-orange-300">{hoveredRadarSkill.skill.riskPercent}%</span>
                            </div>
                          </div>
                        </foreignObject>
                      </g>
                    )}
                  </svg>
                </div>
              );
            })()}
          </div>

          <div className="w-full flex items-center justify-between pt-1 border-t border-stone-100 flex-wrap gap-2 text-[10px]">
            <span className="text-[10px] text-stone-500 font-medium flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-500" />
              <span>Rê chuột vào điểm node để xem số liệu • Nhấp để xem chẩn đoán XAI.</span>
            </span>

            {weakestSkill && (
              <button
                type="button"
                onClick={() => handleOpenXaiModal(weakestSkill)}
                className="px-2.5 py-1 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 active:scale-95"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />
                <span>Chẩn đoán nguy cơ ({weakestSkill.loTitle})</span>
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-1 bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-4.5 pb-2 sm:pb-2 shadow-2xs space-y-2 flex flex-col justify-start text-left">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
                <TrendingUp className="w-4 h-4 stroke-[2.5]" />
              </span>
              <h3 className="text-[12px] sm:text-[14px] font-extrabold text-stone-900 tracking-wide uppercase">
                SO SÁNH CÁC CHỈ SỐ NĂNG LỰC
              </h3>
            </div>

            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-800 border border-blue-200">
              3 Chỉ số
            </span>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto max-h-[350px] pr-1">
            {enrichedSkills.map((skill) => {
              return (
                <div
                  key={skill.loId}
                  onClick={() => handleOpenXaiModal(skill)}
                  className="p-2.5 sm:p-3 bg-stone-50/80 hover:bg-blue-50/30 border border-stone-200/80 hover:border-blue-300 rounded-xl transition-all cursor-pointer group space-y-2 text-xs shadow-2xs"
                >
                  <div className="flex justify-between items-center font-bold text-stone-900">
                    <span className="truncate max-w-[170px] text-xs font-black text-stone-900 group-hover:text-blue-600 transition-colors" title={skill.loTitle}>
                      {skill.loTitle}
                    </span>
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-800 font-bold">
                        DKT: {skill.mastery}%
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-800 font-bold">
                        AC: {skill.accuracy}%
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-orange-100/80 text-orange-800 font-bold">
                        Rủi ro: {skill.riskPercent}%
                      </span>
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[11px] text-stone-600 font-semibold">
                      <span>1. Điểm thành thạo DKT</span>
                      <span className="font-bold text-blue-600">{skill.mastery}%</span>
                    </div>
                    <div className="w-full bg-stone-200/70 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-blue-600 to-indigo-500 h-full rounded-full transition-all duration-700"
                        style={{ width: `${Math.min(100, Math.max(5, skill.mastery))}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[11px] text-stone-600 font-semibold">
                      <span>2. Tỷ lệ nộp bài đúng (AC)</span>
                      <span className="font-bold text-emerald-600">{skill.accuracy}%</span>
                    </div>
                    <div className="w-full bg-stone-200/70 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full transition-all duration-700"
                        style={{ width: `${Math.min(100, Math.max(5, skill.accuracy))}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[11px] text-stone-600 font-semibold">
                      <span>3. Mức độ rủi ro (Dự đoán)</span>
                      <span className="font-bold text-orange-600">{skill.riskPercent}%</span>
                    </div>
                    <div className="w-full bg-stone-200/70 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-orange-500 to-amber-500 h-full rounded-full transition-all duration-700"
                        style={{ width: `${Math.min(100, Math.max(5, skill.riskPercent))}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between text-[10.5px] text-stone-500 font-medium border-t border-stone-200/60">
                    <span>
                      {skill.totalAttempts} lượt nộp ({skill.correctAttempts} bài đạt)
                      {skill.consecutiveFailures ? (
                        <span className="text-orange-600 ml-1 font-bold">
                          • ⚠️ {skill.consecutiveFailures} lần làm sai liên tiếp
                        </span>
                      ) : null}
                    </span>
                    <span className="text-blue-600 font-bold flex items-center gap-1 group-hover:underline shrink-0">
                      <span>Xem chẩn đoán XAI</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-1 border-t border-stone-100 text-[9.5px] text-stone-500 font-medium">
            💡 Dữ liệu được đồng bộ trực tiếp từ CSDL `studentMasteryScore` và lượt nộp bài thực tế.
          </div>
        </div>

      </div>
    </div>
  );
};
