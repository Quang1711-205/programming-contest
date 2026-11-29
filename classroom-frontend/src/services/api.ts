import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const sessionToken = localStorage.getItem('session_token');
    if (sessionToken) {
      config.headers.Authorization = `Bearer ${sessionToken}`;
      return config;
    }

    const lobbyToken = sessionStorage.getItem('lobby_token');
    if (lobbyToken) {
      config.headers.Authorization = `Bearer ${lobbyToken}`;
      return config;
    }

    const accessToken = localStorage.getItem('access_token');
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
      return config;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('access_token');
      localStorage.removeItem('session_token');
      localStorage.removeItem('user');
      localStorage.removeItem('student_user');
      localStorage.removeItem('student_persist');
      localStorage.removeItem('contest_persist');
      sessionStorage.removeItem('lobby_token');
      sessionStorage.removeItem('student');
      sessionStorage.removeItem('contest');
      
      const currentPath = window.location.pathname;
      if (
        currentPath !== '/' &&
        currentPath !== '/login' &&
        !currentPath.startsWith('/practice/') &&
        !currentPath.startsWith('/subject-practice/') &&
        !currentPath.startsWith('/results/') &&
        currentPath !== '/leaderboard'
      ) {
        window.location.href = '/';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
