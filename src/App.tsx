import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AuthGuard } from './guards/auth.guard';
import AnalyticsManager from './components/analytics/AnalyticsManager';
import './App.css';

const Login = lazy(() => import('./components/login/Login'));
const Admin = lazy(() => import('./components/admin/Admin'));
const StudentDashboard = lazy(() => import('./components/student-dashboard/StudentDashboard'));
const Exam = lazy(() => import('./components/exam/Exam'));
const Landing = lazy(() => import('./pages/Landing'));
const FreePractice = lazy(() => import('./components/free-practice/FreePractice'));
const DailyChallenge = lazy(() => import('./components/daily-challenge/DailyChallenge'));

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AnalyticsManager />
        <Suspense fallback={<div className="route-loading" role="status">Cargando…</div>}><Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/practica-gratis" element={<DailyChallenge />} />
          <Route path="/muestra-gratis" element={<FreePractice />} />
          <Route
            path="/admin"
            element={
              <AuthGuard role="teacher">
                <Admin />
              </AuthGuard>
            }
          />
          <Route
            path="/student"
            element={
              <AuthGuard role="student">
                <StudentDashboard />
              </AuthGuard>
            }
          />
          <Route
            path="/exam"
            element={
              <AuthGuard role="student">
                <Exam />
              </AuthGuard>
            }
          />
          <Route
            path="/exam/:id"
            element={
              <AuthGuard role="student">
                <Exam />
              </AuthGuard>
            }
          />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes></Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
