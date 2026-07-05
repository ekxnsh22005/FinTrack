import { db, getMeta, setMeta } from './db';
import { supabase, isSupabaseConfigured } from './supabase';
import type { SyncableRow, SyncTableName } from '../types';
import { useUIStore } from '../store/ui';

/**
 * ─────────────────────────────────────────────────────────────────────────
 *  Hand-rolled last-write-wins sync between Dexie (local truth) and Supabase.
 * ─────────────────────────────────────────────────────────────────────────
 *
 *  Model
 *  -----
 *  • Every synced row has `updated_at` (ISO string) and `deleted` (bool).
 *  • Local writes set updated_at = now and mark the row `_dirty = 1` (outbox).
 *  • Deletions are soft — the tombstone row (deleted:true) syncs like any edit,
 *    so the delete propagates to every device.
 *
 *  A sync cycle = PULL then PUSH, per table:
 *
 *  PULL  – fetch server rows changed since our per-table high-water mark
 *          (`meta['pull:<table>']`). For each, LAST-WRITE-WINS by `updated_at`:
 *          write remote → local only if remote is newer-or-equal to local.
 *          When remote wins we clear the local `_dirty` flag (server is now
 *          authoritative for that row).
 *
 *  PUSH  – upsert every still-`_dirty` row (keyed on `id`). On success we clear
 *          `_dirty`, but only if the row hasn't been edited again mid-flight
 *          (its updated_at still matches what we pushed).
 *
 *  Pulling before pushing minimises clobbering: if the server had a newer
 *  version it wins locally first, so we only push rows that are genuinely
 *  newer than the server. The server-side upsert is unconditional, so the
 *  literal last writer to reach Postgres wins — which is exactly LWW.
 *
 *  Triggers (wired up in startAutoSync): app launch, regaining connectivity,
 *  window focus/visibility, a periodic interval, and the manual "Sync now".
 */

const TABLES: SyncTableName[] = ['accounts', 'transactions'];
const EPOCH = '1970-01-01T00:00:00.000Z';
const PERIODIC_MS = 60_000; // background sweep every 60s
const DEBOUNCE_MS = 1_500; // coalesce bursts of mutations

// Generic Dexie table handle (both tables share the SyncableRow shape + _dirty).
type Row = SyncableRow & Record<string, unknown> & { _dirty: 0 | 1 };
function table(name: SyncTableName) {
  return db[name] as unknown as import('dexie').Table<Row, string>;
}

// --- status plumbing --------------------------------------------------------

function setPhase(phase: ReturnType<typeof useUIStore.getState>['syncPhase']) {
  useUIStore.getState().setSyncPhase(phase);
}

async function loadLastSynced(): Promise<void> {
  const ts = await getMeta('lastSyncedAt');
  if (ts) useUIStore.getState().setLastSyncedAt(ts);
}

// --- auth helper ------------------------------------------------------------

async function currentUserId(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

// --- per-table primitives ---------------------------------------------------

async function pullTable(name: SyncTableName): Promise<void> {
  const since = (await getMeta(`pull:${name}`)) ?? EPOCH;

  // gte (not gt) so rows exactly on the boundary are never skipped; re-applying
  // an identical row is idempotent under LWW.
  const { data, error } = await supabase
    .from(name)
    .select('*')
    .gte('updated_at', since)
    .order('updated_at', { ascending: true });

  if (error) throw error;
  const remoteRows = (data ?? []) as Row[];
  if (remoteRows.length === 0) return;

  const t = table(name);
  let highWater = since;

  await db.transaction('rw', t, async () => {
    for (const remote of remoteRows) {
      if (remote.updated_at > highWater) highWater = remote.updated_at;
      const local = await t.get(remote.id);
      // LWW: apply remote only when it is newer-or-equal to what we hold.
      if (!local || remote.updated_at >= local.updated_at) {
        await t.put({ ...remote, _dirty: 0 });
      }
    }
  });

  await setMeta(`pull:${name}`, highWater);
}

async function pushTable(name: SyncTableName, userId: string): Promise<void> {
  const t = table(name);
  const dirty = await t.where('_dirty').equals(1).toArray();
  if (dirty.length === 0) return;

  // Strip the local-only `_dirty` field and stamp user_id so the RLS
  // WITH CHECK (auth.uid() = user_id) passes on insert.
  const payload = dirty.map(({ _dirty, ...row }) => ({ ...row, user_id: userId }));

  const { error } = await supabase.from(name).upsert(payload, { onConflict: 'id' });
  if (error) throw error;

  // Clear _dirty only for rows untouched since we snapshotted them.
  await db.transaction('rw', t, async () => {
    for (const row of dirty) {
      const current = await t.get(row.id);
      if (current && current.updated_at === row.updated_at) {
        await t.update(row.id, { _dirty: 0, user_id: userId });
      }
    }
  });
}

// --- cycle orchestration ----------------------------------------------------

let running = false;
let rerun = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

async function runCycle(): Promise<void> {
  if (running) {
    rerun = true; // a mutation landed mid-sync; sweep again after this one
    return;
  }
  if (!isSupabaseConfigured) {
    setPhase('idle');
    return;
  }
  if (!navigator.onLine) {
    setPhase('offline');
    return;
  }

  const userId = await currentUserId();
  if (!userId) {
    // Not signed in — stay local-only, no error.
    setPhase('idle');
    return;
  }

  running = true;
  setPhase('syncing');
  try {
    for (const name of TABLES) {
      await pullTable(name);
      await pushTable(name, userId);
    }
    const ts = new Date().toISOString();
    await setMeta('lastSyncedAt', ts);
    useUIStore.getState().setLastSyncedAt(ts);
    setPhase(navigator.onLine ? 'idle' : 'offline');
  } catch (err) {
    console.error('[sync] cycle failed', err);
    useUIStore.getState().setSyncError(err instanceof Error ? err.message : String(err));
    setPhase('error');
  } finally {
    running = false;
    if (rerun) {
      rerun = false;
      void runCycle();
    }
  }
}

/** Debounced trigger used after local mutations. */
export function requestSync(): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void runCycle();
  }, DEBOUNCE_MS);
}

/** Immediate full sync — the manual "Sync now" button. */
export async function syncNow(): Promise<void> {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  await runCycle();
}

/**
 * Wire up automatic triggers. Call once at app start; returns a cleanup fn.
 */
export function startAutoSync(): () => void {
  void loadLastSynced();

  const onOnline = () => {
    setPhase('syncing');
    void runCycle();
  };
  const onOffline = () => setPhase('offline');
  const onFocus = () => void runCycle();
  const onVisible = () => {
    if (document.visibilityState === 'visible') void runCycle();
  };

  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVisible);

  const interval = setInterval(() => void runCycle(), PERIODIC_MS);

  // Initial sync on launch.
  if (!navigator.onLine) setPhase('offline');
  void runCycle();

  return () => {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(interval);
  };
}

/**
 * Reset all local sync high-water marks (used after sign-out so a fresh login
 * re-pulls everything for the new session).
 */
export async function resetSyncState(): Promise<void> {
  await Promise.all(TABLES.map((n) => db.meta.delete(`pull:${n}`)));
  await db.meta.delete('lastSyncedAt');
}
