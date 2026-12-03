import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import AppLayout from './components/AppLayout';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import DashboardPage from './pages/DashboardPage';
import RecordsPage from './pages/RecordsPage';
import UploadPage from './pages/UploadPage';
import AssistantPage from './pages/AssistantPage';
import TimelinePage from './pages/TimelinePage';
import DoctorVisitPage from './pages/DoctorVisitPage';
import EmergencyPage from './pages/EmergencyPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import { Heart } from 'lucide-react';

// ─── Global auth loading screen ───────────────────────────────────────────────
function AuthLoadingScreen() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-700 to-navy-900 flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-14 h-14 bg-teal-600 rounded-2xl flex items-center justify-center shadow-lg">
          <Heart className="w-7 h-7 text-white" />
        </div>
        <div className="w-6 h-6 border-2 border-teal-300/30 border-t-teal-300 rounded-full animate-spin" />
        <p className="text-navy-200 text-sm">Loading LifeKey AI…</p>
      </div>
    </div>
  );
}

// ─── Route guard ─────────────────────────────────────────────────────────────
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, authLoading } = useApp();
  if (authLoading) return <AuthLoadingScreen />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <AppLayout>{children}</AppLayout>;
}

function AppRoutes() {
  const { isAuthenticated, authLoading } = useApp();

  // Block public routes from rendering while session is being resolved
  if (authLoading) return <AuthLoadingScreen />;

  return (
    <Routes>
      {/* Public */}
      <Route path="/login"  element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/signup" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <SignupPage />} />

      {/* Protected */}
      <Route path="/dashboard"   element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/records"     element={<ProtectedRoute><RecordsPage /></ProtectedRoute>} />
      <Route path="/upload"      element={<ProtectedRoute><UploadPage /></ProtectedRoute>} />
      <Route path="/assistant"   element={<ProtectedRoute><AssistantPage /></ProtectedRoute>} />
      <Route path="/timeline"    element={<ProtectedRoute><TimelinePage /></ProtectedRoute>} />
      <Route path="/doctor-visit" element={<ProtectedRoute><DoctorVisitPage /></ProtectedRoute>} />
      <Route path="/emergency"   element={<ProtectedRoute><EmergencyPage /></ProtectedRoute>} />
      <Route path="/profile"     element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="/settings"    element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

      {/* Default */}
      <Route path="/"  element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <HomePage />} />
      <Route path="*"  element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppRoutes />
      </AppProvider>
    </BrowserRouter>
  );
}
