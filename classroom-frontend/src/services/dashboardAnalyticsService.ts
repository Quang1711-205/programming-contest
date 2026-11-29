import api from './api';

export interface RawContest {
  id: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
  scoringMode: 'ICPC' | 'IOI';
}

export interface RawStudent {
  id: string;
  sbd: string;
  name: string;
  email: string;
  phone?: string | null;
  school: string;
  class: string;
  createdAt?: string | null;
  joinCodes?: Array<{
    id: string;
    code: string;
    status: 'UNUSED' | 'USED' | 'EXPIRED';
    expiresAt: string;
    contest: {
      id: string;
      title: string;
    };
  }>;
}

export interface RawContestAnalytics {
  success: boolean;
  contestId: string;
  totalSubmissions: number;
  verdicts: {
    AC: number;
    WA: number;
    TLE: number;
    RE: number;
    CE: number;
    MLE: number;
    PENDING: number;
    OTHER: number;
  };
}

export const dashboardAnalyticsService = {
  async getContests(): Promise<RawContest[]> {
    const response = await api.get('/teacher/contests?limit=100');
    return response.data?.data || response.data || [];
  },

  async getStudents(): Promise<RawStudent[]> {
    const response = await api.get('/admin/students', {
      params: {
        limit: 10000,
      },
    });
    return response.data?.data || response.data || [];
  },

  async getContestAnalytics(contestId: string): Promise<RawContestAnalytics> {
    const response = await api.get(`/admin/analytics/contests/${contestId}`);
    return response.data;
  },

  async getContestSummary(contestId: string): Promise<any> {
    const response = await api.get(`/admin/analytics/contests/${contestId}/summary`);
    return response.data;
  },

  async getContestCharts(contestId: string): Promise<any> {
    const response = await api.get(`/admin/analytics/contests/${contestId}/charts`);
    return response.data;
  },

  async getDashboardOverview(startDate?: string, endDate?: string): Promise<any> {
    const response = await api.get('/admin/analytics/dashboard', {
      params: { startDate, endDate },
    });
    return response.data;
  },

  async getScoreDistribution(contestId?: string, startDate?: string, endDate?: string): Promise<any> {
    const response = await api.get('/admin/analytics/score-distribution', {
      params: { contestId, startDate, endDate },
    });
    return response.data;
  },
};
export type { RawContest as DashboardContest, RawStudent as DashboardStudent };
