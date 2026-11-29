import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthGuard } from './components/shared/AuthGuard';

import { LandingPage } from './pages/student/LandingPage';
import { JoinLobbyPage } from './pages/student/JoinLobbyPage';
import { StudentWorkspace } from './pages/student/StudentWorkspace';
import { ContestResultsPage } from './pages/student/ContestResultsPage';
import { ProfilePage } from './pages/student/ProfilePage';
import { LeaderboardPage } from './pages/student/LeaderboardPage';
import { RoadmapPage } from './pages/student/RoadmapPage';
import { LoginPage } from './pages/shared/LoginPage';
import { TeacherDashboard } from './pages/teacher/TeacherDashboard';
import { LiveMonitorPage } from './pages/teacher/LiveMonitorPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { DuplicateSessionPage } from './pages/shared/DuplicateSessionPage';
import { NotFoundPage } from './pages/shared/NotFoundPage';
import { StudentGroupsPage } from './pages/student/StudentGroupsPage';
import { TeacherGroupsPage } from './pages/teacher/TeacherGroupsPage';
import { SubjectManagementPage } from './pages/teacher/SubjectManagementPage';
import { StudentSubjectsPage } from './pages/student/StudentSubjectsPage';
import { SqlWorkspace } from './pages/student/SqlWorkspace';
import { WebFrontendWorkspace } from './pages/student/WebFrontendWorkspace';
import { StudentOnboardingAssessmentPage } from './pages/student/StudentOnboardingAssessmentPage';

import { SubjectPracticeWorkspace } from './pages/student/SubjectPracticeWorkspace';
import { AdaptiveLessonPage } from './pages/student/AdaptiveLessonPage';
import { SubmissionsDiagnosticDossierPage } from './pages/student/SubmissionsDiagnosticDossierPage';

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/courses" element={<StudentSubjectsPage />} />
        <Route
          path="/student/onboarding-assessment"
          element={
            <AuthGuard allowedRoles={['STUDENT']}>
              <StudentOnboardingAssessmentPage />
            </AuthGuard>
          }
        />
        <Route path="/courses/web/:subjectId/:problemId" element={<WebFrontendWorkspace />} />
        <Route path="/courses/sql/:subjectId/:problemId" element={<SqlWorkspace />} />
        <Route path="/courses/:subjectId/:problemId" element={<SqlWorkspace />} />
        <Route path="/practice/web/:problemId" element={<WebFrontendWorkspace />} />
        <Route path="/subject-practice/:problemId" element={<SubjectPracticeWorkspace />} />
        <Route path="/practice/:problemId" element={<SubjectPracticeWorkspace />} />
        <Route
          path="/practice/:problemId/adaptive-lesson"
          element={
            <AuthGuard allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
              <AdaptiveLessonPage />
            </AuthGuard>
          }
        />
        <Route
          path="/subject-practice/:problemId/adaptive-lesson"
          element={
            <AuthGuard allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
              <AdaptiveLessonPage />
            </AuthGuard>
          }
        />
        <Route
          path="/adaptive-lesson/:problemId"
          element={
            <AuthGuard allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
              <AdaptiveLessonPage />
            </AuthGuard>
          }
        />
        <Route
          path="/practice/:problemId/submissions-dossier"
          element={
            <AuthGuard allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
              <SubmissionsDiagnosticDossierPage />
            </AuthGuard>
          }
        />
        <Route
          path="/subject-practice/:problemId/submissions-dossier"
          element={
            <AuthGuard allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
              <SubmissionsDiagnosticDossierPage />
            </AuthGuard>
          }
        />
        <Route
          path="/submissions-dossier/:problemId"
          element={
            <AuthGuard allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
              <SubmissionsDiagnosticDossierPage />
            </AuthGuard>
          }
        />

        <Route
          path="/lobby"
          element={
            <AuthGuard allowedRoles={['STUDENT']}>
              <JoinLobbyPage />
            </AuthGuard>
          }
        />
        <Route
          path="/arena"
          element={
            <AuthGuard allowedRoles={['STUDENT']}>
              <StudentWorkspace />
            </AuthGuard>
          }
        />
        <Route
          path="/roadmap"
          element={
            <AuthGuard allowedRoles={['STUDENT']}>
              <RoadmapPage />
            </AuthGuard>
          }
        />
        <Route
          path="/results/:contestId"
          element={<ContestResultsPage />}
        />
        <Route
          path="/result/:contestId"
          element={<ContestResultsPage />}
        />
        <Route
          path="/profile"
          element={
            <AuthGuard allowedRoles={['STUDENT']}>
              <ProfilePage />
            </AuthGuard>
          }
        />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route
          path="/groups"
          element={
            <AuthGuard allowedRoles={['STUDENT']}>
              <StudentGroupsPage />
            </AuthGuard>
          }
        />
        <Route
          path="/groups/:groupId"
          element={
            <AuthGuard allowedRoles={['STUDENT']}>
              <StudentGroupsPage />
            </AuthGuard>
          }
        />
        <Route
          path="/teacher/groups"
          element={
            <AuthGuard allowedRoles={['TEACHER', 'ADMIN']}>
              <TeacherGroupsPage />
            </AuthGuard>
          }
        />

        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/teacher"
          element={
            <AuthGuard allowedRoles={['TEACHER', 'ADMIN']}>
              <Navigate to="/teacher/icpc" replace />
            </AuthGuard>
          }
        />
        <Route
          path="/teacher/icpc"
          element={
            <AuthGuard allowedRoles={['TEACHER', 'ADMIN']}>
              <TeacherDashboard menu="icpc" />
            </AuthGuard>
          }
        />
        <Route
          path="/teacher/olympic"
          element={
            <AuthGuard allowedRoles={['TEACHER', 'ADMIN']}>
              <TeacherDashboard menu="olympic" />
            </AuthGuard>
          }
        />
        <Route
          path="/teacher/problems"
          element={
            <AuthGuard allowedRoles={['TEACHER', 'ADMIN']}>
              <TeacherDashboard menu="problems" />
            </AuthGuard>
          }
        />
        <Route
          path="/teacher/subjects"
          element={
            <AuthGuard allowedRoles={['TEACHER', 'ADMIN']}>
              <SubjectManagementPage />
            </AuthGuard>
          }
        />
        <Route
          path="/teacher/monitor/:contestId"
          element={
            <AuthGuard allowedRoles={['TEACHER', 'ADMIN']}>
              <LiveMonitorPage />
            </AuthGuard>
          }
        />

        <Route
          path="/admin"
          element={
            <AuthGuard allowedRoles={['ADMIN']}>
              <AdminDashboard />
            </AuthGuard>
          }
        />
        <Route
          path="/admin/analytics/contest/:contestId"
          element={
            <AuthGuard allowedRoles={['ADMIN']}>
              <AdminDashboard />
            </AuthGuard>
          }
        />

        <Route path="/duplicate-session" element={<DuplicateSessionPage />} />

        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
