import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/context/AuthContext';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';
import StudentsPage from '@/pages/StudentsPage';
import AddStudentPage from '@/pages/AddStudentPage';
import FaceRegistrationPage from '@/pages/FaceRegistrationPage';
import LiveAttendancePage from '@/pages/LiveAttendancePage';
import AttendanceRecordsPage from '@/pages/AttendanceRecordsPage';
import StudentDetailsPage from '@/pages/StudentDetailsPage';
import SettingsPage from '@/pages/SettingsPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="students" element={<StudentsPage />} />
            <Route path="students/add" element={<AddStudentPage />} />
            <Route path="students/:id" element={<StudentDetailsPage />} />
            <Route path="face-registration" element={<FaceRegistrationPage />} />
            <Route path="live-attendance" element={<LiveAttendancePage />} />
            <Route path="attendance" element={<AttendanceRecordsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

