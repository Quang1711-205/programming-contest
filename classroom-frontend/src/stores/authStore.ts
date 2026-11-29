import { create } from 'zustand';
import api from '../services/api';
import { socketService } from '../services/socket';

interface User {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'TEACHER';
  canAccessCourses?: boolean;
}

interface Student {
  id: string;
  sbd: string;
  name: string;
  email: string;
  phone?: string;
  school: string;
  class: string;
  canAccessCourses?: boolean;
  avatar?: { id: string; url: string } | null;
  cccd?: { id: string; url: string } | null;
}

interface Contest {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
  scoringMode: 'ICPC' | 'IOI';
  description?: string | null;
  isVirtual?: boolean;
}

interface AuthState {
  user: User | null;
  student: Student | null;
  currentContest: Contest | null;
  isAuthenticated: boolean;
  role: 'ADMIN' | 'TEACHER' | 'STUDENT' | null;
  
  login: (email: string, password: string) => Promise<any>;
  joinContest: (code: string) => Promise<{ student: Student; contest: Contest }>;
  startContest: () => Promise<string>;
  logout: () => void;
  initializeFromStorage: () => void;
  studentRegister: (username: string, password: string) => Promise<any>;
  studentLogin: (username: string, password: string) => Promise<Student>;
  joinOlympicContest: (contestId: string, password?: string) => Promise<{ student: Student; contest: Contest }>;
  startVirtualContest: (contestId: string, password?: string, isNew?: boolean) => Promise<string>;
  leaveContest: () => void;
  register: (name: string, email: string, password: string) => Promise<any>;
  verifyOtp: (email: string, otp: string) => Promise<any>;
  googleLogin: (idToken: string) => Promise<any>;
}

const getInitialAuthState = () => {
  const accessToken = localStorage.getItem('access_token');
  const userStr = localStorage.getItem('user');
  if (accessToken && userStr) {
    try {
      const userData = JSON.parse(userStr);
      return {
        user: userData,
        student: null,
        currentContest: null,
        isAuthenticated: true,
        role: userData.role as 'ADMIN' | 'TEACHER',
      };
    } catch (e) {
      console.error('Failed to parse user storage:', e);
    }
  }

  const studentUserStr = localStorage.getItem('student_user');
  if (accessToken && studentUserStr) {
    try {
      const studentData = JSON.parse(studentUserStr);
      return {
        user: null,
        student: studentData,
        currentContest: null,
        isAuthenticated: true,
        role: 'STUDENT' as const,
      };
    } catch (e) {
      console.error('Failed to parse student_user storage:', e);
    }
  }

  const sessionToken = localStorage.getItem('session_token');
  const persistStudent = localStorage.getItem('student_persist');
  const persistContest = localStorage.getItem('contest_persist');
  if (sessionToken && persistStudent && persistContest) {
    try {
      return {
        user: null,
        student: JSON.parse(persistStudent) as Student,
        currentContest: JSON.parse(persistContest) as Contest,
        isAuthenticated: true,
        role: 'STUDENT' as const,
      };
    } catch (e) {
      console.error('Failed to parse student persist storage:', e);
    }
  }

  const lobbyToken = sessionStorage.getItem('lobby_token');
  const lobbyStudent = sessionStorage.getItem('student');
  const lobbyContest = sessionStorage.getItem('contest');
  if (lobbyToken && lobbyStudent && lobbyContest) {
    try {
      return {
        user: null,
        student: JSON.parse(lobbyStudent) as Student,
        currentContest: JSON.parse(lobbyContest) as Contest,
        isAuthenticated: true,
        role: 'STUDENT' as const,
      };
    } catch (e) {
      console.error('Failed to parse student lobby storage:', e);
    }
  }

  return {
    user: null,
    student: null,
    currentContest: null,
    isAuthenticated: false,
    role: null,
  };
};

const initialAuthState = getInitialAuthState();

export const useAuthStore = create<AuthState>((set, get) => ({
  ...initialAuthState,

  login: async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const { accessToken: access_token, refreshToken: refresh_token, role, user: userData, student: studentData } = response.data;
      
      localStorage.setItem('access_token', access_token);
      if (refresh_token) localStorage.setItem('refresh_token', refresh_token);
      
      if (role === 'STUDENT') {
        localStorage.setItem('student_user', JSON.stringify(studentData));
        set({
          user: null,
          student: studentData,
          currentContest: null,
          isAuthenticated: true,
          role: 'STUDENT',
        });
        return studentData;
      } else {
        localStorage.setItem('user', JSON.stringify(userData));
        set({
          user: userData,
          student: null,
          currentContest: null,
          isAuthenticated: true,
          role: role,
        });
        return userData;
      }
    } catch (error) {
      get().logout();
      throw error;
    }
  },

  joinContest: async (code) => {
    try {
      localStorage.removeItem('session_token');
      localStorage.removeItem('student_persist');
      localStorage.removeItem('contest_persist');

      const response = await api.post('/arena/join', { code });

      const { lobby_token, student: studentData, contest: contestData } = response.data;
      
      sessionStorage.setItem('lobby_token', lobby_token);
      sessionStorage.setItem('student', JSON.stringify(studentData));
      sessionStorage.setItem('contest', JSON.stringify(contestData));

      set({
        user: null,
        student: studentData,
        currentContest: contestData,
        isAuthenticated: true,
        role: 'STUDENT',
      });

      return { student: studentData, contest: contestData };
    } catch (error) {
      get().logout();
      throw error;
    }
  },

  startContest: async () => {
    try {
      const response = await api.post('/arena/start');
      const { session_token } = response.data;
      
      localStorage.setItem('session_token', session_token);
      
      const studentStr = sessionStorage.getItem('student');
      const contestStr = sessionStorage.getItem('contest');
      
      let updatedContest = null;
      if (contestStr) {
        try {
          const contestObj = JSON.parse(contestStr);
          contestObj.status = 'ACTIVE';
          updatedContest = contestObj;
          localStorage.setItem('contest_persist', JSON.stringify(contestObj));
          sessionStorage.setItem('contest', JSON.stringify(contestObj));
        } catch (e) {
          console.error('Failed to parse and update contest status:', e);
        }
      }

      if (studentStr) localStorage.setItem('student_persist', studentStr);

      socketService.disconnect();
      socketService.connect(session_token);

      set((state) => ({
        currentContest: updatedContest || (state.currentContest ? { ...state.currentContest, status: 'ACTIVE' } : null)
      }));

      return session_token;
    } catch (error) {
      throw error;
    }
  },

  logout: () => {
    socketService.disconnect();

    localStorage.removeItem('access_token');
    localStorage.removeItem('session_token');
    localStorage.removeItem('user');
    localStorage.removeItem('student_user');
    localStorage.removeItem('student_persist');
    localStorage.removeItem('contest_persist');
    sessionStorage.removeItem('lobby_token');
    sessionStorage.removeItem('student');
    sessionStorage.removeItem('contest');

    try {
      const keys = Object.keys(localStorage);
      keys.forEach((key) => {
        if (
          key.startsWith('chapter_exam_') ||
          key.startsWith('chapter_exam_attempts_') ||
          key.startsWith('lesson_completed_') ||
          key.startsWith('lesson_opened_')
        ) {
          localStorage.removeItem(key);
        }
      });
      localStorage.removeItem('active_user_id');
    } catch (e) {}

    set({
      user: null,
      student: null,
      currentContest: null,
      isAuthenticated: false,
      role: null,
    });
  },

  leaveContest: () => {
    socketService.disconnect();

    localStorage.removeItem('session_token');
    localStorage.removeItem('student_persist');
    localStorage.removeItem('contest_persist');
    sessionStorage.removeItem('lobby_token');
    sessionStorage.removeItem('student');
    sessionStorage.removeItem('contest');

    const accessToken = localStorage.getItem('access_token');
    const studentUserStr = localStorage.getItem('student_user');
    
    if (accessToken && studentUserStr) {
      try {
        const studentData = JSON.parse(studentUserStr);
        set({
          user: null,
          student: studentData,
          currentContest: null,
          isAuthenticated: true,
          role: 'STUDENT',
        });
        return;
      } catch (e) {
        console.error('Failed to parse student_user storage:', e);
      }
    }

    get().logout();
  },

  initializeFromStorage: () => {
    const accessToken = localStorage.getItem('access_token');
    const userStr = localStorage.getItem('user');
    if (accessToken && userStr) {
      const userData = JSON.parse(userStr);
      set({
        user: userData,
        student: null,
        currentContest: null,
        isAuthenticated: true,
        role: userData.role,
      });
      return;
    }

    const studentUserStr = localStorage.getItem('student_user');
    if (accessToken && studentUserStr) {
      const studentData = JSON.parse(studentUserStr);
      set({
        user: null,
        student: studentData,
        currentContest: null,
        isAuthenticated: true,
        role: 'STUDENT',
      });
      return;
    }

    const sessionToken = localStorage.getItem('session_token');
    const persistStudent = localStorage.getItem('student_persist');
    const persistContest = localStorage.getItem('contest_persist');
    if (sessionToken && persistStudent && persistContest) {
      set({
        user: null,
        student: JSON.parse(persistStudent),
        currentContest: JSON.parse(persistContest),
        isAuthenticated: true,
        role: 'STUDENT',
      });
      return;
    }

    const lobbyToken = sessionStorage.getItem('lobby_token');
    const lobbyStudent = sessionStorage.getItem('student');
    const lobbyContest = sessionStorage.getItem('contest');
    if (lobbyToken && lobbyStudent && lobbyContest) {
      set({
        user: null,
        student: JSON.parse(lobbyStudent),
        currentContest: JSON.parse(lobbyContest),
        isAuthenticated: true,
        role: 'STUDENT',
      });
    }
  },

  studentRegister: async (username, password) => {
    try {
      const response = await api.post('/auth/student/register', { username, password });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  studentLogin: async (username, password) => {
    try {
      const response = await api.post('/auth/student/login', { username, password });
      const { accessToken: access_token, student: studentData } = response.data;

      localStorage.setItem('access_token', access_token);
      localStorage.setItem('student_user', JSON.stringify(studentData));

      set({
        user: null,
        student: studentData,
        currentContest: null,
        isAuthenticated: true,
        role: 'STUDENT',
      });

      return studentData;
    } catch (error) {
      get().logout();
      throw error;
    }
  },

  joinOlympicContest: async (contestId, password) => {
    try {
      localStorage.removeItem('session_token');
      localStorage.removeItem('student_persist');
      localStorage.removeItem('contest_persist');

      const response = await api.post('/arena/olympic/join', { contestId, password });
      const { lobby_token, student: studentData, contest: contestData } = response.data;

      sessionStorage.setItem('lobby_token', lobby_token);
      sessionStorage.setItem('student', JSON.stringify(studentData));
      sessionStorage.setItem('contest', JSON.stringify(contestData));

      set({
        user: null,
        student: studentData,
        currentContest: contestData,
        isAuthenticated: true,
        role: 'STUDENT',
      });

      return { student: studentData, contest: contestData };
    } catch (error) {
      throw error;
    }
  },

  startVirtualContest: async (contestId, password, isNew = true) => {
    try {
      const response = await api.post('/arena/virtual/start', { contestId, password, isNew });
      const { session_token, student, contest, redirectUrl } = response.data;

      if (redirectUrl) {
        return response.data;
      }

      localStorage.setItem('session_token', session_token);
      localStorage.setItem('student_persist', JSON.stringify(student));
      localStorage.setItem('contest_persist', JSON.stringify(contest));
      sessionStorage.setItem('student', JSON.stringify(student));
      sessionStorage.setItem('contest', JSON.stringify(contest));

      socketService.disconnect();
      socketService.connect(session_token);

      set({
        student,
        currentContest: contest,
      });

      return session_token;
    } catch (error) {
      throw error;
    }
  },

  register: async (name, email, password) => {
    try {
      const response = await api.post('/auth/register', { name, email, password });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  verifyOtp: async (email, otp) => {
    try {
      const response = await api.post('/auth/verify-otp', { email, otp });
      const { accessToken: access_token, refreshToken: refresh_token, student: studentData } = response.data;

      localStorage.setItem('access_token', access_token);
      if (refresh_token) localStorage.setItem('refresh_token', refresh_token);
      localStorage.setItem('student_user', JSON.stringify(studentData));

      set({
        user: null,
        student: studentData,
        currentContest: null,
        isAuthenticated: true,
        role: 'STUDENT',
      });

      return response.data;
    } catch (error) {
      throw error;
    }
  },

  googleLogin: async (idToken) => {
    try {
      const response = await api.post('/auth/google', { idToken });
      
      if (response.data.status === 'verification_required') {
        return response.data;
      }

      const { accessToken: access_token, refreshToken: refresh_token, role, user: userData, student: studentData } = response.data;

      localStorage.setItem('access_token', access_token);
      if (refresh_token) localStorage.setItem('refresh_token', refresh_token);

      if (role === 'STUDENT') {
        localStorage.setItem('student_user', JSON.stringify(studentData));
        set({
          user: null,
          student: studentData,
          currentContest: null,
          isAuthenticated: true,
          role: 'STUDENT',
        });
      } else {
        localStorage.setItem('user', JSON.stringify(userData));
        set({
          user: userData,
          student: null,
          currentContest: null,
          isAuthenticated: true,
          role: role,
        });
      }

      return response.data;
    } catch (error) {
      throw error;
    }
  },
}));
