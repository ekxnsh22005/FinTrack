import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import type { Account, Transaction } from '../types';

/** All non-deleted accounts, name-sorted. Reactive to any local change. */
export function useAccounts(): Account[] {
  return (
    useLiveQuery(
      () => db.accounts.filter((a) => !a.deleted).sortBy('name'),
      [],
      [] as Account[]
    ) ?? []
  );
}

/** All non-deleted transactions, newest first (by date then updated_at). */
export function useTransactions(): Transaction[] {
  return (
    useLiveQuery(async () => {
      const rows = await db.transactions.filter((t) => !t.deleted).toArray();
      return rows.sort((a, b) =>
        a.date === b.date
          ? b.updated_at.localeCompare(a.updated_at)
          : b.date.localeCompare(a.date)
      );
    }, [], [] as Transaction[]) ?? []
  );
}

/** Transactions whose `date` falls in the given "YYYY-MM" month key. */
export function useMonthTransactions(monthKey: string): Transaction[] {
  return (
    useLiveQuery(
      () =>
        db.transactions
          .filter((t) => !t.deleted && t.date.startsWith(monthKey))
          .toArray(),
      [monthKey],
      [] as Transaction[]
    ) ?? []
  );
}
