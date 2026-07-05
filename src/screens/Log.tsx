import { useState } from 'react';
import { useAccounts, useTransactions } from '../hooks/useData';
import { Modal } from '../components/Modal';
import { TransactionForm } from '../components/TransactionForm';
import { formatINR, formatDate } from '../lib/format';
import { splitsTotal } from '../lib/selectors';
import { deleteTransaction } from '../lib/mutations';
import type { Transaction } from '../types';

export function Log() {
  const accounts = useAccounts();
  const transactions = useTransactions();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const accountName = (id: string) =>
    accounts.find((a) => a.id === id)?.name ?? 'Unknown';

  return (
    <div className="space-y-4">
      <button
        onClick={() => setAdding(true)}
        disabled={accounts.length === 0}
        className="btn-primary w-full text-base py-3.5"
      >
        + Add transaction
      </button>
      {accounts.length === 0 && (
        <p className="text-sm text-slate-400 text-center">
          Add an account first (Accounts tab) to start logging.
        </p>
      )}

      <div>
        <h2 className="text-sm font-semibold text-slate-400 mb-2">Recent</h2>
        {transactions.length === 0 ? (
          <p className="text-slate-500 text-sm py-8 text-center">No transactions yet.</p>
        ) : (
          <ul className="space-y-2">
            {transactions.slice(0, 50).map((t) => {
              const owed = splitsTotal(t.splits);
              return (
                <li key={t.id}>
                  <button
                    onClick={() => setEditing(t)}
                    className="card w-full text-left flex items-center gap-3 active:bg-slate-800/60"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate">{t.category}</span>
                        {owed > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                            split
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {accountName(t.account_id)} · {formatDate(t.date)}
                        {t.note && ` · ${t.note}`}
                      </div>
                    </div>
                    <div
                      className={`font-semibold tabular-nums ${
                        t.kind === 'spend' ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {t.kind === 'spend' ? '−' : '+'}
                      {formatINR(t.amount)}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Add */}
      <Modal open={adding} onClose={() => setAdding(false)} title="New transaction">
        <TransactionForm accounts={accounts} onDone={() => setAdding(false)} />
      </Modal>

      {/* Edit */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit transaction">
        {editing && (
          <div className="space-y-4">
            <TransactionForm
              accounts={accounts}
              existing={editing}
              onDone={() => setEditing(null)}
            />
            <button
              onClick={async () => {
                if (confirm('Delete this transaction?')) {
                  await deleteTransaction(editing.id);
                  setEditing(null);
                }
              }}
              className="btn-ghost w-full text-red-400"
            >
              Delete transaction
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
