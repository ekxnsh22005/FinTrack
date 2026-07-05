import { useState } from 'react';
import { useAccounts, useTransactions } from '../hooks/useData';
import { owedByPerson, totalPending, type OwedLine } from '../lib/selectors';
import { formatINR, formatDate } from '../lib/format';
import { setSplitPaid } from '../lib/mutations';
import { Modal } from '../components/Modal';

export function Owed() {
  const accounts = useAccounts();
  const transactions = useTransactions();
  const groups = owedByPerson(transactions);
  const total = totalPending(transactions);

  const [paying, setPaying] = useState<OwedLine | null>(null);

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="text-xs text-slate-400">Total pending</div>
        <div className="text-3xl font-bold tabular-nums text-amber-300">
          {formatINR(total)}
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="text-slate-500 text-sm py-10 text-center">
          Nobody owes you right now. 🎉
        </p>
      ) : (
        groups.map((g) => (
          <div key={g.person} className="card space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{g.person}</span>
              <span className="font-semibold text-amber-300 tabular-nums">
                {formatINR(g.pending)}
              </span>
            </div>
            <ul className="space-y-2">
              {g.lines.map((line) => (
                <li
                  key={line.split.id}
                  className="flex items-center justify-between gap-3 border-t border-slate-800 pt-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm truncate">
                      {line.category}
                      {line.note && (
                        <span className="text-slate-500"> · {line.note}</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">{formatDate(line.date)}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="tabular-nums text-sm">
                      {formatINR(line.split.amount_owed)}
                    </span>
                    <button
                      onClick={() => setPaying(line)}
                      className="text-xs font-medium bg-emerald-500/90 text-white rounded-lg px-2.5 py-1.5"
                    >
                      Mark paid
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}

      <Modal open={!!paying} onClose={() => setPaying(null)} title="Mark as paid">
        {paying && (
          <div className="space-y-4">
            <p className="text-sm text-slate-400">
              {paying.split.person_name} is paying{' '}
              <span className="text-slate-100 font-medium">
                {formatINR(paying.split.amount_owed)}
              </span>
              . Which account received it?
            </p>
            {accounts.length === 0 ? (
              <p className="text-red-400 text-sm">Add an account first.</p>
            ) : (
              <div className="space-y-2">
                {accounts.map((a) => (
                  <button
                    key={a.id}
                    onClick={async () => {
                      await setSplitPaid(paying.txnId, paying.split.id, true, a.id);
                      setPaying(null);
                    }}
                    className="btn-ghost w-full flex items-center justify-between"
                  >
                    <span>{a.name}</span>
                    <span className="text-emerald-400 text-sm">
                      + {formatINR(paying.split.amount_owed)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
