import Dexie, { type Table } from 'dexie';
import type { Account, Transaction } from '../types';
import { newId, nowIso } from './id';

/**
 * Local-only mixin. `_dirty` marks a row that has local changes not yet
 * pushed to Supabase. It is stripped before pushing and never stored in
 * Postgres — it exists purely to drive the outbox side of sync.
 */
export interface LocalMeta {
  _dirty: 0 | 1;
}

export type LocalAccount = Account & LocalMeta;
export type LocalTransaction = Transaction & LocalMeta;

/** Key/value row for sync bookkeeping (e.g. per-table high-water marks). */
export interface MetaRow {
  key: string;
  value: string;
}

class FintrackDB extends Dexie {
  accounts!: Table<LocalAccount, string>;
  transactions!: Table<LocalTransaction, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super('fintrack');
    // Index _dirty + updated_at so the sync engine can cheaply find the
    // outbox, and date/account_id for the UI queries.
    this.version(1).stores({
      accounts: 'id, updated_at, deleted, _dirty',
      transactions: 'id, date, account_id, updated_at, deleted, _dirty',
      meta: 'key',
    });
  }
}

export const db = new FintrackDB();

// --- meta helpers -----------------------------------------------------------

export async function getMeta(key: string): Promise<string | undefined> {
  return (await db.meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

// --- first-run seeding ------------------------------------------------------

const SEED_FLAG = 'seeded_accounts_v1';

/**
 * Seed the three default accounts the first time the app runs on this device.
 * They are created dirty so they push up to Supabase on first sync. Guarded by
 * a meta flag so we never re-seed (even after the user deletes them).
 */
export async function seedIfNeeded(): Promise<void> {
  if (await getMeta(SEED_FLAG)) return;

  const existing = await db.accounts.count();
  if (existing === 0) {
    const ts = nowIso();
    const seed: LocalAccount[] = [
      { id: newId(), user_id: null, name: 'Bank', type: 'bank', opening_balance: 0, updated_at: ts, deleted: false, _dirty: 1 },
      { id: newId(), user_id: null, name: 'UPI Wallet', type: 'wallet', opening_balance: 0, updated_at: ts, deleted: false, _dirty: 1 },
      { id: newId(), user_id: null, name: 'Cash', type: 'cash', opening_balance: 0, updated_at: ts, deleted: false, _dirty: 1 },
    ];
    await db.accounts.bulkAdd(seed);
  }

  await setMeta(SEED_FLAG, nowIso());
}
