import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/app/providers/AuthProvider';
import AppShell from '@/app/layouts/AppShell';
import type { TransactionFormKind } from '@/features/finance/TransactionForm';
import AuthScreen from '@/app/AuthScreen';
import ResetPasswordScreen from '@/app/ResetPasswordScreen';
import PreviewPage from '@/features/preview/PreviewPage';
import { supabase } from '@/services/supabase';
import { flushQueue, pruneForeignQueues } from '@/lib/offline';
import TodayPage from '@/features/dashboard/TodayPage';
import PlanPage from '@/features/tasks/PlanPage';
import MoneyPage from '@/features/finance/MoneyPage';
import JournalPage from '@/features/journal/JournalPage';
import MorePage from '@/app/MorePage';
import MyDayPage from '@/features/activities/MyDayPage';
import GrowthPage from '@/features/growth/GrowthPage';
import CalendarPage from '@/features/activities/CalendarPage';
import GoalsPage from '@/features/goals/GoalsPage';
import HabitsPage from '@/features/habits/HabitsPage';
import ReportsPage from '@/features/reports/ReportsPage';
import SettingsPage from '@/features/settings/SettingsPage';
import type { PageKey } from '@/app/router/navigation';

function Root() {
  const { session, user, loading } = useAuth();
  const [page, setPage] = useState<PageKey>('today');
  const [dataVersion, setDataVersion] = useState(0);
  const [fullTxRequest, setFullTxRequest] = useState<{ kind: TransactionFormKind; n: number } | null>(null);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (session) setPage('today');
  }, [session]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Sync anything queued offline (Quick-add) once signed in and whenever
  // connectivity returns; refresh the visible page if rows landed.
  useEffect(() => {
    pruneForeignQueues(user?.id);
    if (!session) return;
    let cancelled = false;
    const flush = async () => {
      try {
        const synced = await flushQueue(user?.id);
        if (synced > 0 && !cancelled) setDataVersion((v) => v + 1);
      } catch {
        // left queued for the next attempt
      }
    };
    void flush();
    window.addEventListener('online', flush);
    return () => {
      cancelled = true;
      window.removeEventListener('online', flush);
    };
  }, [session, user?.id]);

  // Public preview (no auth) — checked before the session gate so anyone
  // can view the project demo at /preview without signing in.
  const isPreviewPath =
    typeof window !== 'undefined' && window.location.pathname.replace(/\/$/, '') === '/preview';

  if (isPreviewPath) return <PreviewPage />;

  if (loading) return <Splash />;

  if (recovering) return <ResetPasswordScreen onDone={() => setRecovering(false)} />;

  if (!session) return <AuthScreen />;

  return (
    <AppShell
      page={page}
      onNavigate={setPage}
      onDataSaved={() => setDataVersion((v) => v + 1)}
      onOpenFullTransaction={(kind) => {
        setFullTxRequest({ kind, n: Date.now() });
        setPage('money');
      }}
    >
      <div key={dataVersion}>
        {page === 'today' && <TodayPage onNavigate={setPage} />}
        {page === 'plan' && <PlanPage />}
        {page === 'money' && <MoneyPage fullTxRequest={fullTxRequest} />}
        {page === 'journal' && <JournalPage />}
        {page === 'more' && <MorePage onNavigate={setPage} />}
        {page === 'myday' && <MyDayPage />}
        {page === 'growth' && <GrowthPage />}
        {page === 'calendar' && <CalendarPage />}
        {page === 'goals' && <GoalsPage />}
        {page === 'habits' && <HabitsPage />}
        {page === 'reports' && <ReportsPage />}
        {page === 'settings' && <SettingsPage />}
      </div>
    </AppShell>
  );
}

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <p className="font-display text-4xl uppercase leading-none tracking-tight text-charcoal-900">
          MyDay<span className="text-charcoal-400">.</span>
        </p>
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-sage-200 border-t-sage-600" />
        <p className="text-sm text-charcoal-400">Loading MyDay…</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Root />
    </AuthProvider>
  );
}
