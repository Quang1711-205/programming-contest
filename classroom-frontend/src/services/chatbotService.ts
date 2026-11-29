import api from './api';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatbotResponse {
  reply: string;
  rollingSummary: string;
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const studentUserStr = localStorage.getItem('student_user');
    if (studentUserStr) {
      const student = JSON.parse(studentUserStr);
      if (student?.id) {
        headers['x-student-id'] = student.id;
      }
    }
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      if (user?.id) {
        headers['x-student-id'] = headers['x-student-id'] || user.id;
      }
    }
    const token = localStorage.getItem('access_token') || localStorage.getItem('auth_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  } catch (e) {}
  return headers;
}

export const chatbotService = {
  async sendMessageStream(
    message: string,
    history: ChatMessage[],
    rollingSummary: string | undefined,
    onToken: (token: string) => void,
    onMeta: (meta: { rollingSummary: string }) => void,
    onComplete: () => void,
    onError: (err: any) => void,
  ): Promise<void> {
    try {
      const response = await fetch('/api/chatbot/stream', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ message, history, rollingSummary }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Không thể tạo luồng streaming kết nối AI.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const dataStr = trimmed.slice(6);
            try {
              const data = JSON.parse(dataStr);
              if (data.type === 'meta' && data.rollingSummary) {
                onMeta({ rollingSummary: data.rollingSummary });
              } else if (data.type === 'token' && data.token) {
                onToken(data.token);
              } else if (data.type === 'error') {
                onError(data.message);
              }
            } catch (e) {
            }
          }
        }
      }

      onComplete();
    } catch (error) {
      onError(error);
    }
  },

  async sendMessageStreamWithContext(
    message: string,
    history: ChatMessage[],
    rollingSummary: string | undefined,
    exerciseContext: {
      problemTitle?: string;
      problemDescription?: string;
      subjectName?: string;
      subjectCode?: string;
      domain?: string;
      studentCode?: string;
      aiFeedback?: string;
      errorDetails?: string;
      quizContext?: any;
    },
    onToken: (token: string) => void,
    onMeta: (meta: { rollingSummary: string }) => void,
    onComplete: () => void,
    onError: (err: any) => void,
  ): Promise<void> {
    try {
      const response = await fetch('/api/chatbot/stream-with-context', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ message, history, rollingSummary, exerciseContext }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Không thể tạo luồng streaming kết nối AI Hint.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const dataStr = trimmed.slice(6);
            try {
              const data = JSON.parse(dataStr);
              if (data.type === 'meta' && data.rollingSummary) {
                onMeta({ rollingSummary: data.rollingSummary });
              } else if (data.type === 'token' && data.token) {
                onToken(data.token);
              } else if (data.type === 'error') {
                onError(data.message);
              }
            } catch (e) {}
          }
        }
      }

      onComplete();
    } catch (error) {
      onError(error);
    }
  },

  async sendMessage(
    message: string,
    history: ChatMessage[],
    rollingSummary?: string,
  ): Promise<ChatbotResponse> {
    const { data } = await api.post<ChatbotResponse>(
      '/chatbot/message',
      { message, history, rollingSummary },
      { headers: getAuthHeaders() }
    );
    return data;
  },

  async getQuotaStatus(): Promise<{ userKey: string; totalTokens: number; limit: number; isBlocked: boolean; remainingMinutes: number }> {
    try {
      const { data } = await api.get('/chatbot/quota-status', {
        headers: getAuthHeaders(),
      });
      return data;
    } catch (e) {
      return { userKey: '', totalTokens: 0, limit: 20000, isBlocked: false, remainingMinutes: 0 };
    }
  },
};
