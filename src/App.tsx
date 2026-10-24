import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AuthGuard } from './guards/auth.guard';
import Login from './components/login/Login';
import Admin from './components/admin/Admin';
import StudentDashboard from './components/student-dashboard/StudentDashboard';
import Exam from './components/exam/Exam';
import Landing from './pages/Landing';
import FreePractice from './components/free-practice/FreePractice';
import './App.css';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/practica-gratis" element={<FreePractice />} />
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
            path="/exam/:id"
            element={
              <AuthGuard role="student">
                <Exam />
              </AuthGuard>
            }
          />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
