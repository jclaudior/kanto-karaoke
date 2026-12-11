import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BrandLogo } from './components/BrandLogo';
import { GroupLayout } from './components/GroupLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { EquipmentScanPage } from './pages/EquipmentScanPage';
import { GamesPage } from './pages/GamesPage';
import { GroupDashboardPage } from './pages/GroupDashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { ImpostorPage } from './pages/ImpostorPage';
import { ImpostorPrintPage } from './pages/ImpostorPrintPage';
import { ParticipantsPage } from './pages/ParticipantsPage';
import { PasswordPage } from './pages/PasswordPage';
import { ProfilePage } from './pages/ProfilePage';
import { QueuePage } from './pages/QueuePage';
import { SearchPage } from './pages/SearchPage';
import { TvPage } from './pages/TvPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0B10] flex items-center justify-center">
        <BrandLogo size="md" />
      </div>
    );
  }

  if (!user) {
    const invite = new URLSearchParams(location.search).get('invite');
    if (invite) {
      return <Navigate to={`/login?invite=${encodeURIComponent(invite)}`} replace />;
    }
    const nextPath = `${location.pathname}${location.search}`;
    if (location.pathname.startsWith('/equipamento/')) {
      return <Navigate to={`/login?next=${encodeURIComponent(nextPath)}`} replace />;
    }
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0B10] flex items-center justify-center">
        <BrandLogo size="md" />
      </div>
    );
  }

  if (user) {
    const params = new URLSearchParams(location.search);
    const invite = params.get('invite');
    const next = params.get('next');
    if (next && next.startsWith('/')) {
      return <Navigate to={next} replace />;
    }
    return <Navigate to={invite ? `/?invite=${encodeURIComponent(invite)}` : '/'} replace />;
  }

  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <AuthPage initialMode="login" />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnlyRoute>
            <AuthPage initialMode="register" />
          </PublicOnlyRoute>
        }
      />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <HomePage />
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

      {/* Permanent Equipment QR Code Landing Route (Impostor) */}
      <Route
        path="/equipamento/:code"
        element={
          <ProtectedRoute>
            <EquipmentScanPage />
          </ProtectedRoute>
        }
      />

      {/* Dedicated TV Experience (no admin menus) */}
      <Route
        path="/tv/:groupId"
        element={
          <ProtectedRoute>
            <TvPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/groups/:groupId/tv"
        element={
          <ProtectedRoute>
            <TvPage />
          </ProtectedRoute>
        }
      />

      {/* Collaborative Group App */}
      <Route
        path="/groups/:groupId"
        element={
          <ProtectedRoute>
            <GroupLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<GroupDashboardPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="queue" element={<QueuePage />} />
        <Route path="games" element={<GamesPage />} />
        <Route path="games/password" element={<PasswordPage />} />
        <Route path="games/impostor" element={<ImpostorPage />} />
        <Route path="games/impostor/print" element={<ImpostorPrintPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="participants" element={<ParticipantsPage />} />
        <Route path="admin" element={<AdminPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
