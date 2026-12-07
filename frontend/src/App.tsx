import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ToastProvider } from '@/components/ui/Toast';
import { AuthPage } from '@/pages/AuthPage';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { AdminCommandCenter } from '@/pages/admin/AdminCommandCenter';
import { AdminEventsPage } from '@/pages/admin/AdminEventsPage';
import { AdminIncidentsPage } from '@/pages/admin/AdminIncidentsPage';
import { AdminTeamPage } from '@/pages/admin/AdminTeamPage';
import { AdminNetworkPage } from '@/pages/admin/AdminNetworkPage';
import { ResponderDashboard } from '@/pages/responder/ResponderDashboard';
import { ResponderEventsPage } from '@/pages/responder/ResponderEventsPage';
import { ResponderHistoryPage } from '@/pages/responder/ResponderHistoryPage';

function FullScreenLoader() {
  return (
    <div className="min-h-screen bg-[#0B1020] flex items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function RoleHomeRedirect() {
  const { user, activeMembership, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (!activeMembership) return <Navigate to="/onboarding" replace />;
  return <Navigate to={activeMembership.role === 'ADMIN' ? '/admin' : '/responder'} replace />;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, activeMembership, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (!activeMembership) return <Navigate to="/onboarding" replace />;
  if (activeMembership.role !== 'ADMIN') return <Navigate to="/responder" replace />;
  return <>{children}</>;
}

function ResponderRoute({ children }: { children: React.ReactNode }) {
  const { user, activeMembership, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (!activeMembership) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/auth" element={<AuthPage />} />
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute>
                  <OnboardingPage />
                </ProtectedRoute>
              }
            />
            <Route path="/" element={<RoleHomeRedirect />} />

            {/* Admin / Control Room Routes */}
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <AdminCommandCenter />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/events"
              element={
                <AdminRoute>
                  <AdminEventsPage />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/incidents"
              element={
                <AdminRoute>
                  <AdminIncidentsPage />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/team"
              element={
                <AdminRoute>
                  <AdminTeamPage />
                </AdminRoute>
              }
            />
            <Route
              path="/admin/network"
              element={
                <AdminRoute>
                  <AdminNetworkPage />
                </AdminRoute>
              }
            />

            {/* Responder / Field Operations Routes */}
            <Route
              path="/responder"
              element={
                <ResponderRoute>
                  <ResponderDashboard />
                </ResponderRoute>
              }
            />
            <Route
              path="/responder/events"
              element={
                <ResponderRoute>
                  <ResponderEventsPage />
                </ResponderRoute>
              }
            />
            <Route
              path="/responder/history"
              element={
                <ResponderRoute>
                  <ResponderHistoryPage />
                </ResponderRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
