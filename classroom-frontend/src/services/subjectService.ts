import api from './api';

export interface LessonAttachmentFile {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  size: number;
}

export interface Lesson {
  id: string;
  topicId: string;
  title: string;
  content?: string;
  orderIndex: number;
  videoUrl?: string;
  attachmentFileId?: string;
  attachmentFilesJson?: string;
  attachmentFile?: LessonAttachmentFile;
  learningObjectivesJson?: string;
  problems?: any[];
  topic?: SubjectTopic;
  createdAt: string;
}

export interface SubjectTopic {
  id: string;
  subjectId: string;
  name: string;
  description?: string;
  orderIndex: number;
  examPassScore?: number;
  examDurationMinutes?: number;
  examProblemIdsJson?: string;
  examQuestionsJson?: string;
  lessons?: Lesson[];
  createdAt: string;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  description?: string;
  icon?: string;
  isDefault: boolean;
  topics: SubjectTopic[];
  _count?: {
    problems: number;
  };
  createdAt: string;
}

export interface LessonProgress {
  id?: string;
  studentId: string;
  lessonId: string;
  watchedSeconds: number;
  durationSeconds: number;
  maxPositionSeconds: number;
  lastPositionSeconds: number;
  isCompleted: boolean;
  completedAt?: string | null;
  lastWatchedAt?: string | null;
}

export interface StudentSubjectProgressResponse {
  lessonProgresses: LessonProgress[];
  totalVideoSeconds: number;
  totalExerciseSeconds: number;
  totalLearningSeconds: number;
  lastLearnedAt: string | null;
}

export interface TeacherLessonProgressItem {
  student: {
    id: string;
    name: string;
    sbd?: string;
    username?: string;
    email?: string;
  };
  progress: LessonProgress;
}

export const subjectService = {
  getSubjects: async (): Promise<Subject[]> => {
    const res = await api.get('/subjects');
    return res.data;
  },

  getSubjectById: async (id: string): Promise<Subject> => {
    const res = await api.get(`/subjects/${id}`);
    return res.data;
  },

  getSubject: async (id: string): Promise<Subject> => {
    const res = await api.get(`/subjects/${id}`);
    return res.data;
  },

  createSubject: async (data: { name: string; code: string; description?: string; icon?: string; isDefault?: boolean }): Promise<Subject> => {
    const res = await api.post('/subjects', data);
    return res.data;
  },

  updateSubject: async (id: string, data: Partial<Subject>): Promise<Subject> => {
    const res = await api.put(`/subjects/${id}`, data);
    return res.data;
  },

  deleteSubject: async (id: string): Promise<void> => {
    await api.delete(`/subjects/${id}`);
  },

  createTopic: async (subjectId: string, data: {
    name: string;
    description?: string;
    orderIndex?: number;
    examPassScore?: number;
    examDurationMinutes?: number;
    examQuestionsJson?: string;
    examProblemIdsJson?: string;
  }): Promise<SubjectTopic> => {
    const res = await api.post(`/subjects/${subjectId}/topics`, data);
    return res.data;
  },

  updateTopic: async (topicId: string, data: Partial<SubjectTopic>): Promise<SubjectTopic> => {
    const res = await api.put(`/subjects/topics/${topicId}`, data);
    return res.data;
  },

  deleteTopic: async (topicId: string): Promise<void> => {
    await api.delete(`/subjects/topics/${topicId}`);
  },

  getTopicLessons: async (topicId: string): Promise<Lesson[]> => {
    const res = await api.get(`/subjects/topics/${topicId}/lessons`);
    return res.data;
  },

  getLessonById: async (id: string): Promise<Lesson> => {
    const res = await api.get(`/subjects/lessons/${id}`);
    return res.data;
  },

  createLesson: async (topicId: string, data: {
    title: string;
    content?: string;
    orderIndex?: number;
    videoUrl?: string;
    attachmentFileId?: string;
    lessonType?: string;
    learningObjectivesJson?: string;
    prerequisitesJson?: string;
    problemIds?: string[];
  }): Promise<Lesson> => {
    const res = await api.post(`/subjects/topics/${topicId}/lessons`, data);
    return res.data;
  },

  updateLesson: async (id: string, data: {
    title?: string;
    content?: string;
    orderIndex?: number;
    videoUrl?: string;
    attachmentFileId?: string;
    attachmentFilesJson?: string;
    lessonType?: string;
    learningObjectivesJson?: string;
    prerequisitesJson?: string;
    problemIds?: string[];
  }): Promise<Lesson> => {
    const res = await api.put(`/subjects/lessons/${id}`, data);
    return res.data;
  },

  deleteLesson: async (id: string): Promise<void> => {
    await api.delete(`/subjects/lessons/${id}`);
  },

  getSubjectProblems: async (subjectId: string): Promise<any[]> => {
    const res = await api.get('/problems', { params: { subjectId, includeLessonProblems: 'true' } });
    return res.data;
  },

  updateLessonProgress: async (
    lessonId: string,
    data: {
      watchedSeconds?: number;
      durationSeconds?: number;
      maxPositionSeconds?: number;
      lastPositionSeconds?: number;
    },
  ): Promise<LessonProgress> => {
    const res = await api.post(`/subjects/lessons/${lessonId}/progress`, data);
    return res.data;
  },

  getLessonProgress: async (lessonId: string): Promise<LessonProgress> => {
    const res = await api.get(`/subjects/lessons/${lessonId}/progress`);
    return res.data;
  },

  getSubjectProgress: async (subjectId: string): Promise<StudentSubjectProgressResponse | LessonProgress[]> => {
    const res = await api.get(`/subjects/${subjectId}/progress`);
    return res.data;
  },

  getTeacherLessonProgress: async (lessonId: string): Promise<TeacherLessonProgressItem[]> => {
    const res = await api.get(`/subjects/teacher/lessons/${lessonId}/progress`);
    return res.data;
  },

  getTeacherSubjectProgress: async (subjectId: string): Promise<{ lessons: any[]; students: any[]; progresses: LessonProgress[] }> => {
    const res = await api.get(`/subjects/teacher/${subjectId}/progress`);
    return res.data;
  },

  startProblemSession: async (problemId: string, lessonId?: string): Promise<{ success: boolean; session: any }> => {
    const res = await api.post(`/problems/${problemId}/session/start`, { lessonId });
    return res.data;
  },

  sendProblemSessionHeartbeat: async (problemId: string, sessionId: string, durationSeconds: number): Promise<{ success: boolean; session: any }> => {
    const res = await api.post(`/problems/${problemId}/session/heartbeat`, { sessionId, durationSeconds });
    return res.data;
  },

  endProblemSession: async (problemId: string, sessionId: string): Promise<{ success: boolean; session: any }> => {
    const res = await api.post(`/problems/${problemId}/session/end`, { sessionId });
    return res.data;
  },

  getTeacherProblemSessions: async (params?: { subjectId?: string; lessonId?: string; problemId?: string }): Promise<{ success: boolean; sessions: any[] }> => {
    const res = await api.get('/problems/teacher-sessions', { params });
    return res.data;
  },

  getStudentProblemSubmissions: async (problemId: string, studentId?: string): Promise<any[]> => {
    const res = await api.get(`/problems/${problemId}/submissions`, {
      params: { studentId },
    });
    return res.data;
  },

  getTeacherSubjectDashboardAnalytics: async (
    subjectId: string,
    params?: { startDate?: string; endDate?: string; preset?: string },
  ): Promise<any> => {
    const res = await api.get(`/subjects/teacher/${subjectId}/dashboard-analytics`, { params });
    return res.data;
  },

  getTeacherSubjectAiInsertList: async (subjectId: string): Promise<{ subjectId: string; subjectName: string; subjectCode?: string; quizzes: any[]; exercises: any[] }> => {
    const res = await api.get(`/subjects/teacher/${subjectId}/ai-insert-list`);
    return res.data;
  },

  updateTeacherAiInsertQuiz: async (quizId: string, data: { questions?: any[]; isCompleted?: boolean; score?: number }): Promise<any> => {
    const res = await api.put(`/subjects/teacher/ai-insert/quiz/${quizId}`, data);
    return res.data;
  },

  updateTeacherAiInsertExercise: async (exerciseId: string, data: any): Promise<any> => {
    const res = await api.put(`/subjects/teacher/ai-insert/exercise/${exerciseId}`, data);
    return res.data;
  },

  deleteTeacherAiInsertQuiz: async (quizId: string): Promise<any> => {
    const res = await api.delete(`/subjects/teacher/ai-insert/quiz/${quizId}`);
    return res.data;
  },

  deleteTeacherAiInsertExercise: async (exerciseId: string): Promise<any> => {
    const res = await api.delete(`/subjects/teacher/ai-insert/exercise/${exerciseId}`);
    return res.data;
  },

  getStudentSubjectDashboardAnalytics: async (subjectId: string): Promise<any> => {
    const res = await api.get(`/subjects/${subjectId}/student-dashboard-analytics`);
    return res.data;
  },

  getRemedialProblems: async (subjectId: string): Promise<any[]> => {
    const res = await api.get(`/subjects/teacher/${subjectId}/remedial-problems`);
    return res.data;
  },

  createRemedialProblem: async (subjectId: string, data: any): Promise<any> => {
    const res = await api.post(`/subjects/teacher/${subjectId}/remedial-problems`, data);
    return res.data;
  },

  updateRemedialProblem: async (problemId: string, data: any): Promise<any> => {
    const res = await api.put(`/subjects/teacher/remedial-problems/${problemId}`, data);
    return res.data;
  },

  deleteRemedialProblem: async (problemId: string): Promise<any> => {
    const res = await api.delete(`/subjects/teacher/remedial-problems/${problemId}`);
    return res.data;
  },
};

