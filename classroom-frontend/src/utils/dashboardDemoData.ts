export interface ChartDataPoint {
  label: string;
  value: number;
}

export interface GroupedBarPoint {
  label: string;
  values: {
    ac: number;
    wa: number;
    tle: number;
  };
}

export interface DashboardDemoPayload {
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

const getSeedString = (filters: {
  contestId?: string;
  school?: string;
  year?: string;
  period?: string;
}) => {
  return `${filters.contestId || "all"}-${filters.school || "all"}-${filters.year || "all"}-${filters.period || "all"}`;
};

const seedRandom = (str: string) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return () => {
    const x = Math.sin(hash++) * 10000;
    return x - Math.floor(x);
  };
};

export const getDashboardDemoData = (filters: {
  contestId?: string;
  school?: string;
  year?: string;
  period?: string;
}): DashboardDemoPayload => {
  const seed = getSeedString(filters);
  const rand = seedRandom(seed);

  const randomInRange = (min: number, max: number) => {
    return Math.floor(rand() * (max - min + 1)) + min;
  };

  const isContestSelected = filters.contestId && filters.contestId !== "all";
  const isYearSelected = filters.year && filters.year !== "all";

  const baseContestsCount = isContestSelected ? 1 : isYearSelected ? randomInRange(8, 15) : 45;
  const baseParticipantsCount = isContestSelected
    ? randomInRange(250, 600)
    : isYearSelected
    ? randomInRange(2000, 4500)
    : 12483;
  const baseSubmissionsCount = isContestSelected
    ? randomInRange(1200, 3500)
    : isYearSelected
    ? randomInRange(80000, 150000)
    : 542182;
  const baseAcRate = isContestSelected ? 35.5 + rand() * 10 : 41.8;
  const baseEfficiency = isContestSelected ? 3.5 + rand() * 2 : 2.7;

  const contestGrowth: ChartDataPoint[] = [
    { label: "2021", value: isYearSelected ? 0 : 15 },
    { label: "2022", value: isYearSelected ? 0 : 24 },
    { label: "2023", value: isYearSelected ? 0 : 32 },
    { label: "2024", value: isYearSelected ? 0 : 40 },
    { label: "2025", value: isYearSelected ? 0 : 45 },
  ];

  const participantsGrowth: ChartDataPoint[] = [
    { label: "2021", value: 3400 },
    { label: "2022", value: 6200 },
    { label: "2023", value: 8100 },
    { label: "2024", value: 10400 },
    { label: "2025", value: 12483 },
  ];

  const submissionVolume: ChartDataPoint[] = [
    { label: "2021", value: 120000 },
    { label: "2022", value: 250000 },
    { label: "2023", value: 380000 },
    { label: "2024", value: 470000 },
    { label: "2025", value: 542182 },
  ];

  if (isYearSelected) {
    const yr = filters.year;

    contestGrowth.forEach((g, i) => { if (g.label !== yr) contestGrowth[i].value = 0; });
    participantsGrowth.forEach((g, i) => { if (g.label !== yr) participantsGrowth[i].value = 0; });
    submissionVolume.forEach((g, i) => { if (g.label !== yr) submissionVolume[i].value = 0; });
  }

  const acPct = Math.round(baseAcRate);
  const waPct = Math.round(rand() * 10 + 22);
  const tlePct = Math.round(rand() * 5 + 10);
  const mlePct = Math.round(rand() * 4 + 4);
  const rePct = Math.round(rand() * 3 + 2);
  const cePct = 100 - (acPct + waPct + tlePct + mlePct + rePct);

  const submissionTrend: ChartDataPoint[] = [
    { label: "08:00", value: randomInRange(15, 30) },
    { label: "08:30", value: randomInRange(80, 150) },
    { label: "09:00", value: randomInRange(250, 400) },
    { label: "09:30", value: randomInRange(320, 500) },
    { label: "10:00", value: randomInRange(180, 260) },
    { label: "10:30", value: randomInRange(120, 200) },
    { label: "11:00", value: randomInRange(140, 230) },
    { label: "11:50", value: randomInRange(220, 310) },
    { label: "12:00", value: randomInRange(160, 240) },
    { label: "12:30", value: randomInRange(350, 550) },
    { label: "13:00", value: randomInRange(400, 680) },
  ];

  const problemCount = isContestSelected ? randomInRange(6, 12) : 5;
  const problemSolveRate: ChartDataPoint[] = [];
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < problemCount; i++) {
    const factor = (i / problemCount);
    const solveRate = Math.max(1, Math.round(95 - (factor * 90) - (rand() * 10)));
    problemSolveRate.push({
      label: `Problem ${alphabet[i] || (i + 1)}`,
      value: solveRate,
    });
  }

  const scoreDistribution: ChartDataPoint[] = [
    { label: "0-100", value: randomInRange(100, 250) },
    { label: "100-200", value: randomInRange(300, 500) },
    { label: "200-300", value: randomInRange(450, 700) },
    { label: "300-400", value: randomInRange(200, 400) },
    { label: "400-500", value: randomInRange(50, 150) },
  ];

  const topSchools: ChartDataPoint[] = [
    { label: "THPT Chuyên Lê Hồng Phong", value: randomInRange(120, 200) },
    { label: "THPT Chuyên KHTN HN", value: randomInRange(100, 180) },
    { label: "Đại học Cần Thơ", value: randomInRange(90, 150) },
    { label: "Đại học Bách Khoa HN", value: randomInRange(80, 130) },
    { label: "Đại học Công nghệ - ĐHQGHN", value: randomInRange(70, 110) },
    { label: "THPT Chuyên Quang Trung", value: randomInRange(50, 90) },
    { label: "Đại học FPT", value: randomInRange(40, 80) }
  ];

  const judgeQueue: ChartDataPoint[] = [
    { label: "10m trước", value: randomInRange(1, 10) },
    { label: "9m trước", value: randomInRange(5, 18) },
    { label: "8m trước", value: randomInRange(10, 32) },
    { label: "7m trước", value: randomInRange(45, 60) },
    { label: "6m trước", value: randomInRange(85, 112) },
    { label: "5m trước", value: randomInRange(30, 55) },
    { label: "4m trước", value: randomInRange(12, 25) },
    { label: "3m trước", value: randomInRange(4, 15) },
    { label: "2m trước", value: randomInRange(0, 8) },
    { label: "Hiện tại", value: randomInRange(2, 9) },
  ];

  const judgeProcessingTime: ChartDataPoint[] = [
    { label: "10m trước", value: randomInRange(180, 240) },
    { label: "9m trước", value: randomInRange(200, 260) },
    { label: "8m trước", value: randomInRange(250, 350) },
    { label: "7m trước", value: randomInRange(320, 480) },
    { label: "6m trước", value: randomInRange(450, 650) },
    { label: "5m trước", value: randomInRange(280, 390) },
    { label: "4m trước", value: randomInRange(210, 280) },
    { label: "3m trước", value: randomInRange(190, 230) },
    { label: "2m trước", value: randomInRange(170, 210) },
    { label: "Hiện tại", value: randomInRange(180, 220) },
  ];

  const qualityByYears: GroupedBarPoint[] = [
    { label: "2023", values: { ac: 36, wa: 38, tle: 18 } },
    { label: "2024", values: { ac: 32, wa: 42, tle: 20 } },
    { label: "2025", values: { ac: 42, wa: 31, tle: 14 } },
  ];

  return {
    kpis: {
      contests: {
        value: baseContestsCount,
        change: "↑ +12%",
        isUp: true,
      },
      participants: {
        value: baseParticipantsCount,
        change: "↑ +18%",
        isUp: true,
      },
      submissions: {
        value: baseSubmissionsCount,
        change: "↑ +26%",
        isUp: true,
      },
      acRate: {
        value: Number(baseAcRate.toFixed(1)),
        change: "↓ -2.3%",
        isUp: false,
      },
      efficiency: {
        value: Number(baseEfficiency.toFixed(1)),
        change: "↑ +0.6",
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
      total: isContestSelected ? baseSubmissionsCount : 65233,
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
