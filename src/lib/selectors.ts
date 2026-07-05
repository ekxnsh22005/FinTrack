import type { Account, Split, Transaction } from '../types';

/** Sum of a transaction's splits — the portion others owe me. */
export function splitsTotal(splits: Split[]): number {
  return splits.reduce((sum, s) => sum + (s.amount_owed || 0), 0);
}

/**
 * My real share of an expense = the full amount minus what others owe me.
 * For non-group expenses this is just the amount.
 */
export function myShare(txn: Transaction): number {
  return txn.amount - splitsTotal(txn.splits);
}

/**
 * Live computed balance for one account:
 *   opening_balance
 *   − every `spend` that left this account (full amount)
 *   + every `received` into this account
 *   + every split marked paid INTO this account (money returning to me)
 */
export function accountBalance(account: Account, txns: Transaction[]): number {
  let bal = account.opening_balance;
  for (const t of txns) {
    if (t.deleted) continue;
    if (t.account_id === account.id) {
      bal += t.kind === 'spend' ? -t.amount : t.amount;
    }
    for (const s of t.splits) {
      if (s.paid && s.paid_to_account_id === account.id) {
        bal += s.amount_owed;
      }
    }
  }
  return bal;
}

// --- Owed screen ------------------------------------------------------------

export interface OwedLine {
  txnId: string;
  split: Split;
  category: string;
  date: string;
  note: string;
}

export interface OwedByPerson {
  person: string;
  pending: number; // total still unpaid
  lines: OwedLine[]; // unpaid line items
}

/** Group all unpaid splits across transactions by person name. */
export function owedByPerson(txns: Transaction[]): OwedByPerson[] {
  const map = new Map<string, OwedByPerson>();
  for (const t of txns) {
    if (t.deleted) continue;
    for (const s of t.splits) {
      if (s.paid) continue;
      const key = s.person_name.trim() || 'Someone';
      let entry = map.get(key);
      if (!entry) {
        entry = { person: key, pending: 0, lines: [] };
        map.set(key, entry);
      }
      entry.pending += s.amount_owed;
      entry.lines.push({
        txnId: t.id,
        split: s,
        category: t.category,
        date: t.date,
        note: t.note,
      });
    }
  }
  return [...map.values()].sort((a, b) => b.pending - a.pending);
}

export function totalPending(txns: Transaction[]): number {
  return owedByPerson(txns).reduce((sum, p) => sum + p.pending, 0);
}

// --- Insights ---------------------------------------------------------------

export interface CategorySpend {
  category: string;
  amount: number; // my share only
}

export interface MonthInsights {
  byCategory: CategorySpend[];
  totalSpent: number; // sum of my share across spend txns
  totalReceived: number; // sum of received txns
}

/** Aggregate a month's transactions (already filtered to that month). */
export function monthInsights(txns: Transaction[]): MonthInsights {
  const cats = new Map<string, number>();
  let totalSpent = 0;
  let totalReceived = 0;

  for (const t of txns) {
    if (t.deleted) continue;
    if (t.kind === 'spend') {
      const mine = myShare(t);
      totalSpent += mine;
      cats.set(t.category, (cats.get(t.category) ?? 0) + mine);
    } else {
      totalReceived += t.amount;
    }
  }

  const byCategory = [...cats.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  return { byCategory, totalSpent, totalReceived };
}
