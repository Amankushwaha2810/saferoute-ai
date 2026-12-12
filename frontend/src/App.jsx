import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/layout/Navbar';
import ProtectedRoute from './components/layout/ProtectedRoute';
import ToastContainer from './components/common/ToastContainer';
import SOSModal from './components/emergency/SOSModal';
import { GuardianProvider } from './guardian/GuardianContext';
import GuardianSetupModal from './guardian/GuardianSetupModal';
import GuardianAlertOverlay from './guardian/GuardianAlertOverlay';
import { FakeCallProvider } from './fakecall/FakeCallContext';
import FakeCallTriggerModal from './fakecall/FakeCallTriggerModal';
import FakeCallScreen from './fakecall/FakeCallScreen';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import ExploreMapPage from './pages/ExploreMapPage';
import ReportsPage from './pages/ReportsPage';
import EmergencyPage from './pages/EmergencyPage';
import AnalyticsPage from './pages/AnalyticsPage';
import ProfilePage from './pages/ProfilePage';
import AdminPage from './pages/AdminPage';

function AppShell() {
  const [sosOpen, setSosOpen] = useState(false);

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      <Navbar onTriggerSOS={() => setSosOpen(true)} />
      <main>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/explore" element={<ExploreMapPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/emergency" element={<EmergencyPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AdminPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <SOSModal isOpen={sosOpen} onClose={() => setSosOpen(false)} />
      <GuardianSetupModal />
      <GuardianAlertOverlay />
      <FakeCallTriggerModal />
      <FakeCallScreen />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <GuardianProvider>
            <FakeCallProvider>
              <AppShell />
            </FakeCallProvider>
          </GuardianProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
