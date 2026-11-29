import { useState } from 'react';

export interface UseDashboardFiltersReturn {
  filters: {
    contestId: string;
    school: string;
    year: string;
    period: string;
  };
  setContestId: (id: string) => void;
  setSchool: (school: string) => void;
  setYear: (year: string) => void;
  setPeriod: (period: string) => void;
  disableYearFilter: boolean;
  resetFilters: () => void;
}

export const useDashboardFilters = (): UseDashboardFiltersReturn => {
  const [contestId, setContestId] = useState<string>('all');
  const [school, setSchool] = useState<string>('all');
  const [year, setYear] = useState<string>('all');
  const [period, setPeriod] = useState<string>('all');

  const disableYearFilter = contestId !== 'all';

  const resetFilters = () => {
    setContestId('all');
    setSchool('all');
    setYear('all');
    setPeriod('all');
  };

  return {
    filters: {
      contestId,
      school,
      year,
      period,
    },
    setContestId,
    setSchool,
    setYear,
    setPeriod,
    disableYearFilter,
    resetFilters,
  };
};
