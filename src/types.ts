/**
 * Shared, typed schema.
 *
 * These interfaces are the single source of truth for BOTH:
 *   - the Dexie (IndexedDB) local tables, and
 *   - the Supabase (Postgres) tables.
 *
 * The SQL migration in /supabase/migration.sql mirrors these exactly.
 * Every synced row carries `updated_at` (LWW key) and `deleted` (soft-delete
 * tombstone) so changes and deletions both propagate across devices.
 */

export type AccountType = 'bank' | 'wallet' | 'cash';

export interface Account {
  id: string;
  user_id: string | null;
  name: string;
  type: AccountType;
  opening_balance: number;
  updated_at: string; // ISO-8601, e.g. "2026-07-05T10:15:00.000Z"
  deleted: boolean;
}

export type TransactionKind = 'spend' | 'received';

/**
 * A split is one person's share of a group expense.
 * Amounts are set manually (never auto-divided).
 * An unpaid split is money owed TO me; marking it paid credits the chosen
 * account with `amount_owed`.
 */
export interface Split {
  id: string; // stable id for React keys + Mark-paid targeting
  person_name: string;
  amount_owed: number;
  paid: boolean;
  paid_to_account_id: string | null;
  paid_date: string | null; // ISO date when marked paid
}

export interface Transaction {
  id: string;
  user_id: string | null;
  kind: TransactionKind;
  amount: number; // full transaction amount (the whole sum that left the account)
  account_id: string;
  category: string;
  date: string; // ISO date (YYYY-MM-DD) the expense occurred
  note: string;
  splits: Split[]; // stored as JSONB in Postgres
  updated_at: string;
  deleted: boolean;
}

/** Names of the synced tables, used generically by the sync engine. */
export type SyncTableName = 'accounts' | 'transactions';

/** A row that can be synced: has an id, updated_at and deleted flag. */
export interface SyncableRow {
  id: string;
  user_id: string | null;
  updated_at: string;
  deleted: boolean;
}
