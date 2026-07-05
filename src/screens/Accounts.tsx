import { useState } from 'react';
import { useAccounts, useTransactions } from '../hooks/useData';
import { accountBalance } from '../lib/selectors';
import { formatINR } from '../lib/format';
import { Modal } from '../components/Modal';
import { createAccount, updateAccount, deleteAccount } from '../lib/mutations';
import type { Account, AccountType } from '../types';

const TYPE_LABEL: Record<AccountType, string> = {
  bank: 'Bank',
  wallet: 'UPI / Wallet',
  cash: 'Cash',
};

export function Accounts() {
  const accounts = useAccounts();
  const transactions = useTransactions();
  const [editing, setEditing] = useState<Account | null>(null);
  const [adding, setAdding] = useState(false);

  const total = accounts.reduce((s, a) => s + accountBalance(a, transactions), 0);

  return (
    <div className="space-y-4">
      <div className="card bg-gradient-to-br from-slate-900 to-slate-800/50">
        <div className="text-xs text-slate-400">Total balance</div>
        <div className="text-3xl font-bold tabular-nums">{formatINR(total)}</div>
      </div>

      <button onClick={() => setAdding(true)} className="btn-primary w-full">
        + Add account
      </button>

      <ul className="space-y-2">
        {accounts.map((a) => {
          const bal = accountBalance(a, transactions);
          return (
            <li key={a.id}>
              <button
                onClick={() => setEditing(a)}
                className="card w-full text-left flex items-center justify-between active:bg-slate-800/60"
              >
                <div>
                  <div className="font-medium">{a.name}</div>
                  <div className="text-xs text-slate-500">{TYPE_LABEL[a.type]}</div>
                </div>
                <div
                  className={`text-lg font-semibold tabular-nums ${
                    bal < 0 ? 'text-red-400' : 'text-slate-100'
                  }`}
                >
                  {formatINR(bal)}
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      <Modal open={adding} onClose={() => setAdding(false)} title="New account">
        <AccountForm onDone={() => setAdding(false)} />
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit account">
        {editing && (
          <AccountForm existing={editing} onDone={() => setEditing(null)} />
        )}
      </Modal>
    </div>
  );
}

function AccountForm({
  existing,
  onDone,
}: {
  existing?: Account;
  onDone: () => void;
}) {
  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<AccountType>(existing?.type ?? 'bank');
  const [opening, setOpening] = useState(
    existing ? String(existing.opening_balance) : '0'
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const opening_balance = Number(opening) || 0;
    if (existing) {
      await updateAccount(existing.id, { name, type, opening_balance });
    } else {
      await createAccount({ name, type, opening_balance });
    }
    onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label">Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="input"
          placeholder="e.g. HDFC Bank"
          autoFocus
        />
      </div>
      <div>
        <label className="label">Type</label>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as AccountType)}
          className="input"
        >
          <option value="bank">Bank</option>
          <option value="wallet">UPI / Wallet</option>
          <option value="cash">Cash</option>
        </select>
      </div>
      <div>
        <label className="label">Opening balance (₹)</label>
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          value={opening}
          onChange={(e) => setOpening(e.target.value)}
          className="input"
        />
        <p className="text-xs text-slate-500 mt-1">
          The starting balance before any logged transactions.
        </p>
      </div>

      <button type="submit" className="btn-primary w-full">
        {existing ? 'Save changes' : 'Add account'}
      </button>

      {existing && (
        <button
          type="button"
          onClick={async () => {
            if (confirm(`Delete "${existing.name}"? Its transactions stay but lose their account.`)) {
              await deleteAccount(existing.id);
              onDone();
            }
          }}
          className="btn-ghost w-full text-red-400"
        >
          Delete account
        </button>
      )}
    </form>
  );
}
