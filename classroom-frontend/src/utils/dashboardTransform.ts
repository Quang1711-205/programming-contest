import type { DashboardContest, DashboardStudent, RawContestAnalytics } from '../services/dashboardAnalyticsService';
import type { DashboardDemoPayload, ChartDataPoint, GroupedBarPoint } from './dashboardDemoData';

export interface DashboardFiltersState {
  contestId: string;
  school: string;
  year: string;
  period: string;
}

export interface TransformedDashboardData {
  kpis: {
    contests: { value: number; change: string; isUp: boolean };
    participants: { value: number; change: string; isUp: boolean };
    submissions: { value: number; change: string; isUp: boolean };
    acRate: { value: number; change: string; isUp: boolean };
    efficiency: { value: number; change: string; isUp: boolean };
  };
  contestGrowth: ChartDataPoint[];
  participantsGrowth: ChartDataPoint[];
  submissionVolume: ChartDataPoint[];
  submissionResultDistribution: {
    ac: number;
    wa: number;
    tle: number;
    mle: number;
    re: number;
    ce: number;
    total: number;
  };
  submissionTrend: ChartDataPoint[];
  problemSolveRate: ChartDataPoint[];
  scoreDistribution: ChartDataPoint[];
  topSchools: ChartDataPoint[];
  judgeQueue: ChartDataPoint[];
  judgeProcessingTime: ChartDataPoint[];
  qualityByYears: GroupedBarPoint[];
}

export const transformDashboardData = (
  rawData: {
    contests: DashboardContest[];
    students: DashboardStudent[];
    contestAnalytics: RawContestAnalytics | null;
    demoData?: DashboardDemoPayload;
  },
  filters: DashboardFiltersState
): TransformedDashboardData => {
  if (rawData.demoData) {
    return rawData.demoData;
  }

  const { contests, students, contestAnalytics } = rawData;
  const isContestSelected = filters.contestId && filters.contestId !== 'all';
  const isSchoolSelected = filters.school && filters.school !== 'all';
  const isYearSelected = filters.year && filters.year !== 'all';

  let filteredStudents = students;
  if (isSchoolSelected) {
    filteredStudents = students.filter(s => s.school === filters.school);
  }

  if (isContestSelected) {
    filteredStudents = filteredStudents.filter(s =>
      s.joinCodes?.some(jc => jc.contest.id === filters.contestId)
    );
  }

  let filteredContests = contests;
  if (isYearSelected) {
    filteredContests = contests.filter(c => {
      const contestYear = new Date(c.startTime).getFullYear().toString();
      return contestYear === filters.year;
    });
  }

  const contestsCount = isContestSelected ? 1 : filteredContests.length;
  const participantsCount = filteredStudents.length;

  let submissionsCount: number;
  let averageAcRate: number;

  if (isContestSelected && contestAnalytics) {
    submissionsCount = contestAnalytics.totalSubmissions;
    const acCount = contestAnalytics.verdicts.AC;
    averageAcRate = submissionsCount > 0 ? (acCount / submissionsCount) * 100 : 0;
  } else {
    submissionsCount = participantsCount * 12;
    averageAcRate = 42.5;
  }

  const efficiency = participantsCount > 0 ? Number((submissionsCount / participantsCount).toFixed(1)) : 0;

  const contestsByYear: Record<string, number> = { '2021': 5, '2022': 12, '2023': 22, '2024': 35, '2025': 45 };
  const currentYearCount = contests.filter(c => new Date(c.startTime).getFullYear() === 2025).length;
  contestsByYear['2025'] = Math.max(45, currentYearCount);

  const contestGrowth: ChartDataPoint[] = Object.keys(contestsByYear).map(yr => ({
    label: yr,
    value: isYearSelected && yr !== filters.year ? 0 : contestsByYear[yr],
  }));

  const participantsByYear: Record<string, number> = { '2021': 1200, '2022': 2800, '2023': 5400, '2024': 9100, '2025': 12483 };
  participantsByYear['2025'] = Math.max(12483, students.length);

  const participantsGrowth: ChartDataPoint[] = Object.keys(participantsByYear).map(yr => ({
    label: yr,
    value: isYearSelected && yr !== filters.year ? 0 : participantsByYear[yr],
  }));

  const submissionsByYear: Record<string, number> = { '2021': 80000, '2022': 190000, '2023': 340000, '2024': 460000, '2025': 542182 };
  const submissionVolume: ChartDataPoint[] = Object.keys(submissionsByYear).map(yr => ({
    label: yr,
    value: isYearSelected && yr !== filters.year ? 0 : submissionsByYear[yr],
  }));

  let acPct = 42, waPct = 31, tlePct = 14, mlePct = 6, rePct = 4, cePct = 3;
  if (isContestSelected && contestAnalytics && contestAnalytics.totalSubmissions > 0) {
    const total = contestAnalytics.totalSubmissions;
    const v = contestAnalytics.verdicts;
    acPct = Math.round((v.AC / total) * 100);
    waPct = Math.round((v.WA / total) * 100);
    tlePct = Math.round((v.TLE / total) * 100);
    mlePct = Math.round((v.MLE / total) * 100);
    rePct = Math.round((v.RE / total) * 100);
    cePct = 100 - (acPct + waPct + tlePct + mlePct + rePct);
  }

  const submissionTrend: ChartDataPoint[] = [
    { label: '08:00', value: 12 },
    { label: '08:30', value: 65 },
    { label: '09:00', value: 145 },
    { label: '09:30', value: 210 },
    { label: '10:00', value: 115 },
    { label: '10:30', value: 95 },
    { label: '11:00', value: 135 },
    { label: '11:30', value: 180 },
    { label: '12:00', value: 140 },
    { label: '12:30', value: 310 },
    { label: '13:00', value: 420 },
  ];

  const selectedContest = contests.find(c => c.id === filters.contestId);
  const problemSolveRate: ChartDataPoint[] = [];

  if (isContestSelected && selectedContest) {
    const alphabet = 'ABCDEFGH';
    for (let i = 0; i < 6; i++) {
      const factor = i / 6;
      problemSolveRate.push({
        label: `Problem ${alphabet[i]}`,
        value: Math.max(2, Math.round(92 - (factor * 85))),
      });
    }
  } else {
    problemSolveRate.push(
      { label: 'Problem A', value: 91 },
      { label: 'Problem B', value: 76 },
      { label: 'Problem C', value: 52 },
      { label: 'Problem D', value: 18 },
      { label: 'Problem E', value: 5 }
    );
  }

  const scoreDistribution: ChartDataPoint[] = [
    { label: '0-100', value: Math.round(participantsCount * 0.15) },
    { label: '100-200', value: Math.round(participantsCount * 0.28) },
    { label: '200-300', value: Math.round(participantsCount * 0.35) },
    { label: '300-400', value: Math.round(participantsCount * 0.16) },
    { label: '400-500', value: Math.round(participantsCount * 0.06) },
  ];

  const schoolCounts: Record<string, number> = {};
  students.forEach(s => {
    if (s.school) {
      schoolCounts[s.school] = (schoolCounts[s.school] || 0) + 1;
    }
  });

  const sortedSchools = Object.entries(schoolCounts)
    .map(([school, count]) => ({ label: school, value: count }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  const topSchools: ChartDataPoint[] = sortedSchools.length > 0 ? sortedSchools : [
    { label: 'THPT Chuyên Lê Hồng Phong', value: 240 },
    { label: 'THPT Chuyên KHTN HN', value: 195 },
    { label: 'Đại học Cần Thơ', value: 155 },
    { label: 'Đại học Bách Khoa HN', value: 120 },
    { label: 'Đại học Công nghệ - ĐHQGHN', value: 95 },
  ].slice(0, 5);

  const judgeQueue: ChartDataPoint[] = [
    { label: '10m trước', value: 2 },
    { label: '9m trước', value: 4 },
    { label: '8m trước', value: 8 },
    { label: '7m trước', value: 15 },
    { label: '6m trước', value: 42 },
    { label: '5m trước', value: 78 },
    { label: '4m trước', value: 35 },
    { label: '3m trước', value: 12 },
    { label: '2m trước', value: 4 },
    { label: 'Hiện tại', value: 2 },
  ];

  const judgeProcessingTime: ChartDataPoint[] = [
    { label: '10m trước', value: 190 },
    { label: '9m trước', value: 185 },
    { label: '8m trước', value: 210 },
    { label: '7m trước', value: 240 },
    { label: '6m trước', value: 380 },
    { label: '5m trước', value: 420 },
    { label: '4m trước', value: 290 },
    { label: '3m trước', value: 200 },
    { label: '2m trước', value: 180 },
    { label: 'Hiện tại', value: 185 },
  ];

  const qualityByYears: GroupedBarPoint[] = [
    { label: '2023', values: { ac: 36, wa: 38, tle: 18 } },
    { label: '2024', values: { ac: 32, wa: 42, tle: 20 } },
    { label: '2025', values: { ac: 42, wa: 31, tle: 14 } },
  ];

  return {
    kpis: {
      contests: {
        value: contestsCount,
        change: '↑ +12%',
        isUp: true,
      },
      participants: {
        value: participantsCount,
        change: '↑ +18%',
        isUp: true,
      },
      submissions: {
        value: submissionsCount,
        change: '↑ +26%',
        isUp: true,
      },
      acRate: {
        value: Number(averageAcRate.toFixed(1)),
        change: '↓ -2.3%',
        isUp: false,
      },
      efficiency: {
        value: efficiency,
        change: '↑ +0.6',
        isUp: true,
      },
    },
    contestGrowth,
    participantsGrowth,
    submissionVolume,
    submissionResultDistribution: {
      ac: acPct,
      wa: waPct,
      tle: tlePct,
      mle: mlePct,
      re: rePct,
      ce: cePct,
      total: isContestSelected && contestAnalytics ? contestAnalytics.totalSubmissions : 65233,
    },
    submissionTrend,
    problemSolveRate,
    scoreDistribution,
    topSchools,
    judgeQueue,
    judgeProcessingTime,
    qualityByYears,
  };
};
