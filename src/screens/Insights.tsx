import { useMemo, useState } from 'react';
import { useMonthTransactions } from '../hooks/useData';
import { monthInsights } from '../lib/selectors';
import { formatINR, monthKey, monthLabel, shiftMonth } from '../lib/format';

const BAR_COLORS = [
  'bg-emerald-500',
  'bg-sky-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-teal-500',
  'bg-indigo-500',
  'bg-pink-500',
];

export function Insights() {
  const [month, setMonth] = useState(monthKey());
  const txns = useMonthTransactions(month);
  const { byCategory, totalSpent, totalReceived } = useMemo(
    () => monthInsights(txns),
    [txns]
  );
  const max = byCategory[0]?.amount ?? 0;
  const isCurrent = month === monthKey();

  return (
    <div className="space-y-4">
      {/* month switcher */}
      <div className="flex items-center justify-between card py-3">
        <button
          onClick={() => setMonth((m) => shiftMonth(m, -1))}
          className="px-3 py-1 text-slate-300 hover:text-white text-xl"
          aria-label="Previous month"
        >
          ‹
        </button>
        <span className="font-semibold">{monthLabel(month)}</span>
        <button
          onClick={() => setMonth((m) => shiftMonth(m, 1))}
          disabled={isCurrent}
          className="px-3 py-1 text-slate-300 hover:text-white text-xl disabled:opacity-30"
          aria-label="Next month"
        >
          ›
        </button>
      </div>

      {/* totals */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card">
          <div className="text-xs text-slate-400">Spent (my share)</div>
          <div className="text-2xl font-bold text-red-400 tabular-nums">
            {formatINR(totalSpent)}
          </div>
        </div>
        <div className="card">
          <div className="text-xs text-slate-400">Received</div>
          <div className="text-2xl font-bold text-emerald-400 tabular-nums">
            {formatINR(totalReceived)}
          </div>
        </div>
      </div>

      {/* by category */}
      <div className="card">
        <h2 className="text-sm font-semibold text-slate-400 mb-3">Spent by category</h2>
        {byCategory.length === 0 ? (
          <p className="text-slate-500 text-sm py-4 text-center">
            No spending this month.
          </p>
        ) : (
          <ul className="space-y-3">
            {byCategory.map((c, i) => (
              <li key={c.category}>
                <div className="flex justify-between text-sm mb-1">
                  <span>{c.category}</span>
                  <span className="tabular-nums text-slate-300">
                    {formatINR(c.amount)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${BAR_COLORS[i % BAR_COLORS.length]}`}
                    style={{ width: max ? `${(c.amount / max) * 100}%` : '0%' }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs text-slate-500 text-center px-4">
        Split expenses count only your share (amount minus what others owe you).
      </p>
    </div>
  );
}
