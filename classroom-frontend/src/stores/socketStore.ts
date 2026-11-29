import { create } from 'zustand';
import { socketService } from '../services/socket';
import { useContestStore } from './contestStore';

interface SocketStoreState {
  isConnected: boolean;
  connectSocket: (contestId: string, role: 'STUDENT' | 'TEACHER' | 'ADMIN', studentId?: string) => void;
  disconnectSocket: () => void;
}

let syncInterval: ReturnType<typeof setInterval> | null = null;

export const useSocketStore = create<SocketStoreState>((set) => ({
  isConnected: false,

  connectSocket: (contestId, role, studentId) => {
    const token = role === 'STUDENT'
      ? (localStorage.getItem('session_token') || sessionStorage.getItem('lobby_token'))
      : localStorage.getItem('access_token');
    socketService.connect(token || undefined);
    set({ isConnected: socketService.isConnected() });

    if (syncInterval) clearInterval(syncInterval);
    syncInterval = setInterval(() => {
      set({ isConnected: socketService.isConnected() });
    }, 3000);

    if (role === 'STUDENT' && studentId) {
      socketService.emit('student_joined', { contestId, studentId });

      socketService.on('submission_updated', (data: any) => {
        console.log('Submission verdict processed:', data);
        const { submissions, fetchSubmissions, fetchScoreboard } = useContestStore.getState();
        
        const updatedSubmissions = submissions.map((sub) => {
          if (sub.id === data.submissionId) {
            return {
              ...sub,
              status: data.status,
              result: {
                success: data.success,
                verdict: data.verdict,
                score: data.score,
                passedCases: data.passedCases,
                totalCases: data.totalCases,
                runtimeMs: data.runtimeMs,
                detailedLogs: data.detailedLogs,
              },
            };
          }
          return sub;
        });

        useContestStore.setState({ submissions: updatedSubmissions });
        
        fetchSubmissions();
        fetchScoreboard();
      });
    }

    socketService.on('contest_extended', (data: any) => {
      console.log('Contest duration extended by teacher:', data);
      if (data.contestId === contestId) {
        useContestStore.getState().extendContest(data.newEndTime);
      }
    });

    socketService.on('contest_ended', (data: any) => {
      console.log('Contest closed by teacher:', data);
      if (data.contestId === contestId) {
        useContestStore.getState().lockWorkspace();
      }
    });

    socketService.on('scoreboard_updated', (data: any) => {
      console.log('Scoreboard updated:', data);
      let rankings: any[] = [];
      if (Array.isArray(data)) {
        rankings = data;
      } else if (data && Array.isArray(data.scoreboard)) {
        rankings = data.scoreboard;
      } else {
        console.warn('Unknown format for scoreboard_updated event:', data);
      }
      useContestStore.getState().updateScoreboard(rankings);
    });
  },

  disconnectSocket: () => {
    if (syncInterval) {
      clearInterval(syncInterval);
      syncInterval = null;
    }
    socketService.disconnect();
    set({ isConnected: false });
  },
}));
