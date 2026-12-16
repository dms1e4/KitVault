import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';
import { AuthPortal, SplashScreen } from '@/components/auth/AuthPortal';
import { ToastProvider } from '@/components/ui/Toast';
import { AppShell } from '@/components/layout/AppShell';
import { PageSkeleton } from '@/components/ui/Feedback';
import { queryClient } from '@/lib/query-client';
import { t } from '@/i18n/it';

const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const CollectionPage = lazy(() => import('@/pages/CollectionPage'));
const ShirtDetailPage = lazy(() => import('@/pages/ShirtDetailPage'));
const ShirtCreatePage = lazy(() => import('@/pages/ShirtFormPage'));
const ShirtEditPage = lazy(() => import('@/pages/ShirtFormPage').then((module) => ({ default: module.ShirtEditPage })));
const TeamsPage = lazy(() => import('@/pages/TeamsPage'));
const LocationsPage = lazy(() => import('@/pages/LocationsPage'));
const LocationDetailPage = lazy(() => import('@/pages/LocationDetailPage'));
const StatsPage = lazy(() => import('@/pages/StatsPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const PrintLabelsPage = lazy(() => import('@/pages/PrintLabelsPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('KitVault UI error', error, info);
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-canvas px-5">
          <div className="max-w-md rounded-2xl border border-line bg-card p-8 text-center shadow-soft">
            <h1 className="font-display text-xl font-semibold text-ink">{t('error.boundaryTitle')}</h1>
            <p className="mt-2 text-sm leading-6 text-muted">{t('error.boundaryText')}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-medium text-accent-ink"
            >
              {t('common.retry')}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function LoadingFallback() {
  return (
    <div className="kv-container py-8">
      <PageSkeleton />
    </div>
  );
}

function AppRoutes() {
  const { me, loading } = useAuth();

  if (loading) return <SplashScreen />;
  if (!me) return <AuthPortal />;

  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="collezione" element={<CollectionPage />} />
          <Route path="collezione/:id" element={<ShirtDetailPage />} />
          <Route path="aggiungi" element={<ShirtCreatePage />} />
          <Route path="modifica/:id" element={<ShirtEditPage />} />
          <Route path="preferiti" element={<CollectionPage mode="favorites" />} />
          <Route path="da-vendere" element={<CollectionPage mode="sale" />} />
          <Route path="squadre" element={<TeamsPage />} />
          <Route path="posizioni" element={<LocationsPage />} />
          <Route path="posizioni/:id" element={<LocationDetailPage />} />
          <Route path="statistiche" element={<StatsPage />} />
          <Route path="cestino" element={<CollectionPage mode="trash" />} />
          <Route path="cestino/:id" element={<ShirtDetailPage trash />} />
          <Route path="impostazioni" element={<SettingsPage />} />
          <Route path="stampa-etichette" element={<PrintLabelsPage />} />
          <Route path="login" element={<Navigate to="/" replace />} />
          <Route path="setup" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <ThemeProvider>
            <ToastProvider>
              <AuthProvider>
                <AppRoutes />
              </AuthProvider>
            </ToastProvider>
          </ThemeProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
