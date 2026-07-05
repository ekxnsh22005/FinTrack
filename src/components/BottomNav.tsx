import { useUIStore, type Tab } from '../store/ui';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'log', label: 'Log', icon: '📝' },
  { id: 'accounts', label: 'Accounts', icon: '💳' },
  { id: 'owed', label: 'Owed', icon: '🤝' },
  { id: 'insights', label: 'Insights', icon: '📊' },
];

/** Fixed bottom tab bar with safe-area padding for Android/iOS gesture bars. */
export function BottomNav() {
  const tab = useUIStore((s) => s.tab);
  const setTab = useUIStore((s) => s.setTab);

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur
        border-t border-slate-800 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="max-w-md mx-auto grid grid-cols-4">
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium
                transition ${active ? 'text-brand' : 'text-slate-500 hover:text-slate-300'}`}
            >
              <span className="text-lg leading-none">{t.icon}</span>
              {t.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
