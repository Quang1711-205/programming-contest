import { create } from 'zustand';
import api from '../services/api';
import { useAuthStore } from './authStore';

export interface Problem {
  id: string;
  contestId: string;
  title: string;
  description: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  orderIndex: number;
  category?: string | null;
  points?: number;
  testCases?: Array<{
    id: string;
    input: string;
    expectedOutput: string;
    isSample: boolean;
  }>;
}

export interface Submission {
  id: string;
  problemId: string;
  code: string;
  language: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  isVirtual?: boolean;
  session?: {
    startedAt?: string;
    joinedAt?: string;
    isVirtual?: boolean;
  };
  createdAt: string;
  result?: {
    success: boolean;
    verdict: string;
    score: number;
    passedCases: number;
    totalCases: number;
    runtimeMs: number;
    detailedLogs?: string;
  };
}

export interface ScoreboardEntry {
  studentId: string;
  sbd: string;
  name: string;
  startedAt?: string;
  solvedCount?: number;
  totalPenalty?: number;
  totalBestScore?: number;
  lastAchievedAt?: string;
  problems: Array<{
    id: string;
    isSolved?: boolean;
    penaltyMinutes?: number;
    bestScore?: number;
    lastScore?: number;
    attemptCount: number;
    solvedAt?: string | null;
  }>;
}

interface ContestState {
  currentContest: any | null;
  problems: Problem[];
  activeProblem: Problem | null;
  drafts: Record<string, { code: string; language: string }>;
  timeRemaining: number;
  isLocked: boolean;
  submissions: Submission[];
  scoreboard: ScoreboardEntry[];
  isSubmitting: boolean;
  isCompiling: boolean;
  compileResult: any | null;

  setContest: (contest: any) => void;
  fetchProblems: () => Promise<Problem[]>;
  selectProblem: (id: string) => void;
  updateDraft: (problemId: string, code: string, language: string) => void;
  initializeDrafts: () => void;
  setTimeRemaining: (seconds: number) => void;
  tick: () => void;
  extendContest: (newEndTime: string) => void;
  lockWorkspace: () => void;
  fetchSubmissions: () => Promise<Submission[]>;
  submitCode: (problemId: string, code: string, language: string) => Promise<string>;
  compileCode: (code: string, language: string, input: string) => Promise<any>;
  fetchScoreboard: () => Promise<ScoreboardEntry[]>;
  updateScoreboard: (rankings: ScoreboardEntry[]) => void;
}

export const useContestStore = create<ContestState>((set, get) => ({
  currentContest: null,
  problems: [],
  activeProblem: null,
  drafts: {},
  timeRemaining: 0,
  isLocked: false,
  submissions: [],
  scoreboard: [],
  isSubmitting: false,
  isCompiling: false,
  compileResult: null,

  setContest: (contest) => {
    set({ currentContest: contest });
    if (contest?.endTime) {
      const remaining = Math.max(0, Math.floor((new Date(contest.endTime).getTime() - Date.now()) / 1000));
      set({ timeRemaining: remaining, isLocked: remaining <= 0 });
    }
  },

  fetchProblems: async () => {
    const contest = get().currentContest;
    if (!contest) return [];
    try {
      const response = await api.get(`/arena/contests/${contest.id}/problems`);
      const problemsData = response.data;
      set({ 
        problems: problemsData,
        activeProblem: get().activeProblem || problemsData[0] || null 
      });
      return problemsData;
    } catch (error) {
      console.error('Failed to fetch contest problems:', error);
      throw error;
    }
  },

  selectProblem: (id) => {
    const problem = get().problems.find(p => p.id === id) || null;
    set({ activeProblem: problem });
  },

  updateDraft: (problemId, code, language) => {
    const newDrafts = {
      ...get().drafts,
      [problemId]: { code, language }
    };
    set({ drafts: newDrafts });
    localStorage.setItem(`drafts_${problemId}`, JSON.stringify({ code, language }));
  },

  initializeDrafts: () => {
    const { problems } = get();
    const loadedDrafts: Record<string, { code: string; language: string }> = {};
    
    problems.forEach((p) => {
      const saved = localStorage.getItem(`drafts_${p.id}`);
      if (saved) {
        try {
          loadedDrafts[p.id] = JSON.parse(saved);
        } catch {
        }
      } else {
        loadedDrafts[p.id] = { code: '// Viết code của bạn ở đây...\n', language: 'cpp' };
      }
    });

    set({ drafts: loadedDrafts });
  },

  setTimeRemaining: (seconds) => {
    set({ timeRemaining: seconds, isLocked: seconds <= 0 });
  },

  tick: () => {
    const current = get().timeRemaining;
    if (current <= 1) {
      set({ timeRemaining: 0, isLocked: true });
    } else {
      set({ timeRemaining: current - 1 });
    }
  },

  extendContest: (newEndTime) => {
    const contest = get().currentContest;
    if (contest) {
      const updatedContest = { ...contest, endTime: newEndTime };
      set({ currentContest: updatedContest });
      localStorage.setItem('contest_persist', JSON.stringify(updatedContest));
      sessionStorage.setItem('contest', JSON.stringify(updatedContest));
      
      const remaining = Math.max(0, Math.floor((new Date(newEndTime).getTime() - Date.now()) / 1000));
      set({ timeRemaining: remaining, isLocked: remaining <= 0 });
    }
  },

  lockWorkspace: () => {
    set({ isLocked: true });
  },

  fetchSubmissions: async () => {
    const contest = get().currentContest;
    if (!contest) return [];
    try {
      const response = await api.get(`/arena/contests/${contest.id}/my-submissions`);
      set({ submissions: response.data });
      return response.data;
    } catch (error) {
      console.error('Failed to fetch personal submissions list:', error);
      throw error;
    }
  },

  submitCode: async (problemId, code, language) => {
    set({ isSubmitting: true });
    try {
      const response = await api.post('/arena/submit', {
        problemId,
        code,
        language
      });
      set({ isSubmitting: false });
      return response.data.submissionId;
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  compileCode: async (code, language, input) => {
    set({ isCompiling: true, compileResult: null });
    try {
      const response = await api.post('/arena/compile', {
        code,
        language,
        input
      });
      set({ isCompiling: false, compileResult: response.data });
      return response.data;
    } catch (error) {
      set({ isCompiling: false, compileResult: { success: false, stderr: 'Lỗi hệ thống khi biên dịch thử.' } });
      throw error;
    }
  },

  fetchScoreboard: async () => {
    const contest = get().currentContest;
    if (!contest) return [];
    try {
      const response = await api.get(`/arena/contests/${contest.id}/scoreboard`, {
        params: { isVirtual: contest.isVirtual ? 'true' : 'false' },
      });
      
      console.log('fetchScoreboard raw response:', response.data);

      let scoreboardData: any[] = [];
      if (Array.isArray(response.data)) {
        scoreboardData = response.data;
      } else if (response.data && Array.isArray(response.data.scoreboard)) {
        scoreboardData = response.data.scoreboard;
      } else {
        console.warn('Unknown scoreboard data format, fallback to empty array:', response.data);
      }

      set({ scoreboard: scoreboardData });

      if (response.data && response.data.contest) {
        const contestData = contest.isVirtual
          ? { ...response.data.contest, status: 'ACTIVE', endTime: contest.endTime, isVirtual: true }
          : response.data.contest;

        set({ currentContest: contestData });
        useAuthStore.setState({ currentContest: contestData });
        localStorage.setItem('contest_persist', JSON.stringify(contestData));
        sessionStorage.setItem('contest', JSON.stringify(contestData));
      }

      return scoreboardData;
    } catch (error) {
      console.error('Failed to fetch contest scoreboard:', error);
      throw error;
    }
  },

  updateScoreboard: (rankings) => {
    set({ scoreboard: rankings });
  }
}));
