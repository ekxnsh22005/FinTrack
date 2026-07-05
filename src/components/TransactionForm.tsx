import { useMemo, useState } from 'react';
import type { Account, Split, Transaction, TransactionKind } from '../types';
import { createTransaction, updateTransaction } from '../lib/mutations';
import { newId, todayLocal } from '../lib/id';
import { formatINR } from '../lib/format';

const CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Shopping',
  'Bills',
  'Rent',
  'Entertainment',
  'Health',
  'Travel',
  'Salary',
  'Refund',
  'Other',
];

type DraftSplit = Split; // reuse shape; id generated up front

interface Props {
  accounts: Account[];
  existing?: Transaction; // when editing
  onDone: () => void;
}

export function TransactionForm({ accounts, existing, onDone }: Props) {
  const [kind, setKind] = useState<TransactionKind>(existing?.kind ?? 'spend');
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '');
  const [accountId, setAccountId] = useState(
    existing?.account_id ?? accounts[0]?.id ?? ''
  );
  const [category, setCategory] = useState(existing?.category ?? 'Food');
  const [date, setDate] = useState(existing?.date ?? todayLocal());
  const [note, setNote] = useState(existing?.note ?? '');
  const [splits, setSplits] = useState<DraftSplit[]>(existing?.splits ?? []);
  const [showSplits, setShowSplits] = useState((existing?.splits.length ?? 0) > 0);
  const [error, setError] = useState('');

  const amountNum = Number(amount) || 0;
  const splitsSum = useMemo(
    () => splits.reduce((s, x) => s + (x.amount_owed || 0), 0),
    [splits]
  );
  const myShare = amountNum - splitsSum;

  function addSplit() {
    setSplits((prev) => [
      ...prev,
      {
        id: newId(),
        person_name: '',
        amount_owed: 0,
        paid: false,
        paid_to_account_id: null,
        paid_date: null,
      },
    ]);
  }

  function updateSplit(id: string, patch: Partial<DraftSplit>) {
    setSplits((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function removeSplit(id: string) {
    setSplits((prev) => prev.filter((s) => s.id !== id));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (amountNum <= 0) return setError('Enter an amount greater than 0.');
    if (!accountId) return setError('Pick an account.');
    if (showSplits && splitsSum > amountNum)
      return setError('Splits exceed the transaction amount.');

    const cleanSplits = showSplits
      ? splits
          .filter((s) => s.person_name.trim() && s.amount_owed > 0)
          .map((s) => ({
            person_name: s.person_name.trim(),
            amount_owed: s.amount_owed,
            paid: s.paid,
            paid_to_account_id: s.paid_to_account_id,
            paid_date: s.paid_date,
          }))
      : [];

    if (existing) {
      await updateTransaction(existing.id, {
        kind,
        amount: amountNum,
        account_id: accountId,
        category,
        date,
        note: note.trim(),
        // preserve split ids/paid state on edit
        splits: showSplits ? splits.filter((s) => s.person_name.trim() && s.amount_owed > 0) : [],
      });
    } else {
      await createTransaction({
        kind,
        amount: amountNum,
        account_id: accountId,
        category,
        date,
        note,
        splits: cleanSplits,
      });
    }
    onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* kind toggle */}
      <div className="grid grid-cols-2 gap-2 p-1 bg-slate-800 rounded-xl">
        {(['spend', 'received'] as const).map((k) => (
          <button
            type="button"
            key={k}
            onClick={() => setKind(k)}
            className={`rounded-lg py-2 text-sm font-medium capitalize transition ${
              kind === k
                ? k === 'spend'
                  ? 'bg-red-500/90 text-white'
                  : 'bg-emerald-500/90 text-white'
                : 'text-slate-400'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      {/* amount */}
      <div>
        <label className="label">Amount (₹)</label>
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="input text-2xl font-semibold"
          autoFocus
        />
      </div>

      {/* account + date */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Account</label>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="input"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input"
          />
        </div>
      </div>

      {/* category */}
      <div>
        <label className="label">Category</label>
        <input
          list="fintrack-categories"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="input"
          placeholder="Category"
        />
        <datalist id="fintrack-categories">
          {CATEGORIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>

      {/* note */}
      <div>
        <label className="label">Note (optional)</label>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="input"
          placeholder="e.g. Dinner at Cafe"
        />
      </div>

      {/* group expense */}
      <div className="border-t border-slate-800 pt-3">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-sm font-medium text-slate-300">Group expense (split)</span>
          <input
            type="checkbox"
            checked={showSplits}
            onChange={(e) => {
              setShowSplits(e.target.checked);
              if (e.target.checked && splits.length === 0) addSplit();
            }}
            className="w-5 h-5 accent-brand"
          />
        </label>

        {showSplits && (
          <div className="mt-3 space-y-2">
            {splits.map((s) => (
              <div key={s.id} className="flex gap-2 items-center">
                <input
                  placeholder="Person"
                  value={s.person_name}
                  onChange={(e) => updateSplit(s.id, { person_name: e.target.value })}
                  className="input flex-1"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="₹ owed"
                  value={s.amount_owed || ''}
                  onChange={(e) =>
                    updateSplit(s.id, { amount_owed: Number(e.target.value) || 0 })
                  }
                  className="input w-24"
                />
                <button
                  type="button"
                  onClick={() => removeSplit(s.id)}
                  className="text-slate-500 hover:text-red-400 px-1 text-xl"
                  aria-label="Remove"
                >
                  ×
                </button>
              </div>
            ))}
            <button type="button" onClick={addSplit} className="text-brand text-sm font-medium">
              + Add person
            </button>
            <div className="text-xs text-slate-400 flex justify-between pt-1">
              <span>Others owe: {formatINR(splitsSum)}</span>
              <span>My share: {formatINR(myShare)}</span>
            </div>
          </div>
        )}
      </div>

      {error && <p className="text-red-400 text-sm">{error}</p>}

      <button type="submit" className="btn-primary w-full">
        {existing ? 'Save changes' : 'Add transaction'}
      </button>
    </form>
  );
}
