import { db, type LocalAccount, type LocalTransaction } from './db';
import type { Account, Split, Transaction, TransactionKind } from '../types';
import { newId, nowIso, todayLocal } from './id';
import { requestSync } from './sync';

/**
 * All local writes go through here. Each write stamps `updated_at = now` and
 * `_dirty = 1`, then fires a debounced background push. UI reads react instantly
 * via Dexie live queries; the network is never in the critical path.
 */

// --- accounts ---------------------------------------------------------------

export async function createAccount(input: {
  name: string;
  type: Account['type'];
  opening_balance: number;
}): Promise<string> {
  const row: LocalAccount = {
    id: newId(),
    user_id: null,
    name: input.name.trim(),
    type: input.type,
    opening_balance: input.opening_balance,
    updated_at: nowIso(),
    deleted: false,
    _dirty: 1,
  };
  await db.accounts.add(row);
  requestSync();
  return row.id;
}

export async function updateAccount(
  id: string,
  patch: Partial<Pick<Account, 'name' | 'type' | 'opening_balance'>>
): Promise<void> {
  await db.accounts.update(id, { ...patch, updated_at: nowIso(), _dirty: 1 });
  requestSync();
}

/** Soft-delete: keep the tombstone so the deletion propagates to other devices. */
export async function deleteAccount(id: string): Promise<void> {
  await db.accounts.update(id, { deleted: true, updated_at: nowIso(), _dirty: 1 });
  requestSync();
}

// --- transactions -----------------------------------------------------------

export interface TxnInput {
  kind: TransactionKind;
  amount: number;
  account_id: string;
  category: string;
  date?: string;
  note?: string;
  splits?: Omit<Split, 'id'>[];
}

function buildSplits(splits: Omit<Split, 'id'>[] | undefined): Split[] {
  return (splits ?? []).map((s) => ({ id: newId(), ...s }));
}

export async function createTransaction(input: TxnInput): Promise<string> {
  const row: LocalTransaction = {
    id: newId(),
    user_id: null,
    kind: input.kind,
    amount: input.amount,
    account_id: input.account_id,
    category: input.category.trim() || 'Uncategorized',
    date: input.date ?? todayLocal(),
    note: input.note?.trim() ?? '',
    splits: buildSplits(input.splits),
    updated_at: nowIso(),
    deleted: false,
    _dirty: 1,
  };
  await db.transactions.add(row);
  requestSync();
  return row.id;
}

export async function updateTransaction(
  id: string,
  patch: Partial<Omit<Transaction, 'id' | 'user_id' | 'updated_at' | 'deleted'>>
): Promise<void> {
  await db.transactions.update(id, { ...patch, updated_at: nowIso(), _dirty: 1 });
  requestSync();
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.update(id, { deleted: true, updated_at: nowIso(), _dirty: 1 });
  requestSync();
}

/**
 * Mark one split of a transaction as paid (or unpaid), crediting the chosen
 * account. The credit is derived at read-time from paid splits (see
 * accountBalance in selectors.ts), so here we only flip the flags.
 */
export async function setSplitPaid(
  txnId: string,
  splitId: string,
  paid: boolean,
  paid_to_account_id: string | null
): Promise<void> {
  const txn = await db.transactions.get(txnId);
  if (!txn) return;
  const splits = txn.splits.map((s) =>
    s.id === splitId
      ? {
          ...s,
          paid,
          paid_to_account_id: paid ? paid_to_account_id : null,
          paid_date: paid ? todayLocal() : null,
        }
      : s
  );
  await db.transactions.update(txnId, { splits, updated_at: nowIso(), _dirty: 1 });
  requestSync();
}
