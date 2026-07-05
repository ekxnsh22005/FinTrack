import { useEffect } from 'react';
import { useUIStore } from './store/ui';
import { useAuth } from './hooks/useAuth';
import { seedIfNeeded } from './lib/db';
import { startAutoSync, syncNow, resetSyncState } from './lib/sync';
import { supabase } from './lib/supabase';
import { SyncStatus } from './components/SyncStatus';
import { BottomNav } from './components/BottomNav';
import { Auth } from './components/Auth';
import { Log } from './screens/Log';
import { Accounts } from './screens/Accounts';
import { Owed } from './screens/Owed';
import { Insights } from './screens/Insights';

const TITLES: Record<string, string> = {
  log: 'Log',
  accounts: 'Accounts',
  owed: 'Owed to me',
  insights: 'Insights',
};

export default function App() {
  const tab = useUIStore((s) => s.tab);
  const { session, loading, configured } = useAuth();

  // Seed default accounts once, locally, regardless of auth.
  useEffect(() => {
    void seedIfNeeded();
  }, []);

  // Start automatic sync when signed in (or when sync isn't configured we
  // simply never start it — the app stays fully local).
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!configured || !userId) return;
    const stop = startAutoSync();
    void syncNow();
    return stop;
  }, [configured, userId]);

  if (configured && loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Loading…
      </div>
    );
  }

  // Auth gate only applies when Supabase is configured. Without it, run local.
  if (configured && !session) {
    return <Auth />;
  }

  async function signOut() {
    await supabase.auth.signOut();
    await resetSyncState();
  }

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col">
      <header
        className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur border-b border-slate-800
          px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2"
      >
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">{TITLES[tab]}</h1>
          {configured && session && (
            <button
              onClick={signOut}
              className="text-xs text-slate-500 hover:text-slate-300"
            >
              Sign out
            </button>
          )}
        </div>
        <div className="mt-1">
          <SyncStatus />
        </div>
      </header>

      <main className="flex-1 px-4 py-4 pb-28">
        {tab === 'log' && <Log />}
        {tab === 'accounts' && <Accounts />}
        {tab === 'owed' && <Owed />}
        {tab === 'insights' && <Insights />}
      </main>

      <BottomNav />
    </div>
  );
}
