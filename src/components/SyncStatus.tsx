import { useEffect, useState } from 'react';
import { useUIStore } from '../store/ui';
import { syncNow } from '../lib/sync';
import { formatRelative } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';

const META: Record<
  ReturnType<typeof useUIStore.getState>['syncPhase'],
  { dot: string; label: string }
> = {
  idle: { dot: 'bg-emerald-400', label: 'Synced' },
  syncing: { dot: 'bg-sky-400 animate-pulse', label: 'Syncing…' },
  offline: { dot: 'bg-slate-500', label: 'Offline' },
  error: { dot: 'bg-red-400', label: 'Sync error' },
};

/** Unobtrusive pill: status dot + label + last-synced time + Sync now. */
export function SyncStatus() {
  const phase = useUIStore((s) => s.syncPhase);
  const lastSyncedAt = useUIStore((s) => s.lastSyncedAt);
  const syncError = useUIStore((s) => s.syncError);

  // Re-render every 30s so "3m ago" stays fresh.
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  if (!isSupabaseConfigured) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <span className="w-2 h-2 rounded-full bg-slate-600" />
        Local only
      </div>
    );
  }

  const meta = META[phase];

  return (
    <button
      onClick={() => void syncNow()}
      disabled={phase === 'syncing'}
      title={syncError ?? 'Tap to sync now'}
      className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200
        disabled:opacity-70 transition"
    >
      <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
      <span className="font-medium text-slate-300">{meta.label}</span>
      {phase !== 'syncing' && (
        <span className="text-slate-500">· {formatRelative(lastSyncedAt)}</span>
      )}
      {phase !== 'syncing' && (
        <span className="ml-1 underline decoration-slate-600 underline-offset-2">
          Sync now
        </span>
      )}
    </button>
  );
}
