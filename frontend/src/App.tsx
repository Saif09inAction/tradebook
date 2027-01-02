import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/pages/LoginPage';
import { LandingPage } from '@/pages/LandingPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { TradeJournalPage } from '@/pages/TradeJournalPage';
import { AddTradePage } from '@/pages/AddTradePage';
import { DailyJournalPage } from '@/pages/DailyJournalPage';
import { CalendarPage } from '@/pages/CalendarPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { TradingPsychologyPage } from '@/pages/TradingPsychologyPage';
import { MistakeTrackerPage } from '@/pages/MistakeTrackerPage';
import { WatchlistPage } from '@/pages/WatchlistPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { InsightsPage } from '@/pages/InsightsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { MasterDashboardPage } from '@/pages/MasterDashboardPage';
import { BrokersPage } from '@/pages/BrokersPage';

const FullScreenLoader: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#07080a]">
    <div className="flex flex-col items-center gap-3">
      <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
      <span className="text-xs text-zinc-400">Loading Trade Book...</span>
    </div>
  </div>
);

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Something went wrong.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#07080a] p-6">
          <div className="max-w-md w-full rounded-xl border border-red-500/30 bg-[#0f1116] p-6 text-center space-y-3">
            <h2 className="text-base font-semibold text-white">Display Error</h2>
            <p className="text-xs text-zinc-400">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) return <FullScreenLoader />;

  if (!user) {
    return <Navigate to="/" replace />;
  }
  // Owner operates strictly in the Master Control Center
  if (user.role === 'owner') {
    return <Navigate to="/master" replace />;
  }

  return <>{children}</>;
};

const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to={user.role === 'owner' ? '/master' : '/'} replace />;
  return <>{children}</>;
};

const OwnerOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'owner') return <Navigate to="/" replace />;
  return <>{children}</>;
};

const HomeRoute: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <LandingPage />;
  if (user.role === 'owner') return <Navigate to="/master" replace />;
  return (
    <AppShell />
  );
};

export const App: React.FC = () => (
  <AppErrorBoundary>
    <AuthProvider>
      <BrowserRouter>
      <Routes>
        <Route path="/welcome" element={<LandingPage />} />
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <LoginPage />
            </PublicOnlyRoute>
          }
        />

        <Route element={<HomeRoute />}>
          <Route index element={<DashboardPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route path="/journal" element={<TradeJournalPage />} />
          <Route path="/daily-journal" element={<DailyJournalPage />} />
          <Route path="/add-trade" element={<AddTradePage />} />
          <Route path="/edit-trade/:id" element={<AddTradePage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/psychology" element={<TradingPsychologyPage />} />
          <Route path="/mistakes" element={<MistakeTrackerPage />} />
          <Route path="/watchlist" element={<WatchlistPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/brokers" element={<BrokersPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        <Route
          path="/master"
          element={
            <OwnerOnlyRoute>
              <AppShell />
            </OwnerOnlyRoute>
          }
        >
          <Route index element={<MasterDashboardPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </AuthProvider>
  </AppErrorBoundary>
);

export default App;
