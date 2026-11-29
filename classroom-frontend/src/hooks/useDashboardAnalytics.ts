import { useState, useEffect, useRef } from 'react';
import { dashboardAnalyticsService } from '../services/dashboardAnalyticsService';
import type { DashboardContest } from '../services/dashboardAnalyticsService';

export interface UseDashboardAnalyticsReturn {
  dashboardOverview: any | null;
  isLoading: boolean;
  contests: DashboardContest[];
  refresh: () => void;
}

export const useDashboardAnalytics = (startDate?: string, endDate?: string): UseDashboardAnalyticsReturn => {
  const [contests, setContests] = useState<DashboardContest[]>([]);
  const [dashboardOverview, setDashboardOverview] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const cacheRef = useRef<Map<string, {
    dashboardOverview: any | null;
    timestamp: number;
  }>>(new Map());

  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchMetadata = async () => {
    try {
      const contestsData = await dashboardAnalyticsService.getContests();
      if (isMountedRef.current) {
        setContests(contestsData);
      }
    } catch (err) {
      console.warn('Lỗi khi tải metadata cho dashboard:', err);
    }
  };

  useEffect(() => {
    fetchMetadata();
  }, []);

  useEffect(() => {
    const fetchAnalytics = async () => {
      const cacheKey = `dashboard-overview-${startDate || 'default'}-${endDate || 'default'}`;

      setIsLoading(true);
      try {
        const overviewRes = await dashboardAnalyticsService.getDashboardOverview(startDate, endDate);

        if (isMountedRef.current) {
          setDashboardOverview(overviewRes);
          cacheRef.current.set(cacheKey, {
            dashboardOverview: overviewRes,
            timestamp: Date.now(),
          });
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Lỗi khi tải dữ liệu dashboard:', err);
        if (isMountedRef.current) {
          setDashboardOverview(null);
          setIsLoading(false);
        }
      }
    };

    fetchAnalytics();
  }, [startDate, endDate]);

  const refresh = () => {
    cacheRef.current.clear();
    setIsLoading(true);
    fetchMetadata();
    dashboardAnalyticsService.getDashboardOverview(startDate, endDate).then(res => {
      if (isMountedRef.current) {
        setDashboardOverview(res);
        const cacheKey = `dashboard-overview-${startDate || 'default'}-${endDate || 'default'}`;
        cacheRef.current.set(cacheKey, {
          dashboardOverview: res,
          timestamp: Date.now(),
        });
        setIsLoading(false);
      }
    }).catch(() => {
      if (isMountedRef.current) setIsLoading(false);
    });
  };

  return {
    dashboardOverview,
    isLoading,
    contests,
    refresh,
  };
};
