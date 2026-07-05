# Fintrack

A **local-first** personal finance & split-expense tracker. Fully functional
offline (IndexedDB is the source of truth), with **last-write-wins** sync to
Supabase so your phone and laptop share the same private data. Installable as a
PWA. Free to build, run, and host.

- **Local truth:** Dexie.js (IndexedDB) — the UI reads/writes here, always instant, always offline-capable.
- **Sync backend:** Supabase (Postgres + Auth + Row-Level Security), free tier.
- **Sync:** hand-rolled LWW reconciliation keyed on `updated_at`, with soft-deletes (tombstones) so deletions propagate.
- **Auth:** single-user email magic link. RLS keeps every row private to your account.
- **UI:** React + TypeScript + Tailwind, mobile-first with a bottom tab bar. Zustand for UI state.

---

## Folder structure

```
Fintrack/
├── index.html                 # App shell, PWA/meta tags, Inter font
├── vite.config.ts             # Vite + vite-plugin-pwa (manifest, service worker, offline caching)
├── vercel.json                # SPA rewrite for Vercel
├── tailwind.config.js         # Dark slate + emerald theme, component classes in index.css
├── .env.example               # Copy to .env.local and add your Supabase keys
│
├── supabase/
│   └── migration.sql          # Tables + RLS policies — run once in the Supabase SQL editor
│
├── public/
│   ├── icon.svg               # App icon (any)
│   ├── icon-maskable.svg      # Maskable icon (Android adaptive)
│   └── favicon.svg
│
└── src/
    ├── main.tsx               # React entry
    ├── App.tsx                # Auth gate + layout (header, tabs, bottom nav), starts auto-sync
    ├── index.css              # Tailwind + reusable component classes (.card, .btn, .input…)
    ├── types.ts               # ★ Shared typed schema for BOTH Dexie and Supabase tables
    │
    ├── lib/
    │   ├── db.ts              # Dexie database, local-only `_dirty` outbox flag, first-run seeding
    │   ├── supabase.ts        # Supabase client (no-ops gracefully if env vars are absent)
    │   ├── sync.ts            # ★ The hand-rolled LWW sync engine (pull → push, triggers)
    │   ├── mutations.ts       # All local writes (stamp updated_at + _dirty, fire sync)
    │   ├── selectors.ts       # Pure derivations: balances, owed-by-person, monthly insights
    │   ├── format.ts          # ₹ en-IN formatting, dates, month keys
    │   └── id.ts              # UUIDs + ISO timestamps
    │
    ├── store/
    │   └── ui.ts              # Zustand: active tab + sync status (phase, last-synced, error)
    │
    ├── hooks/
    │   ├── useData.ts         # Dexie live queries (reactive accounts/transactions)
    │   └── useAuth.ts         # Supabase session tracking
    │
    ├── components/
    │   ├── BottomNav.tsx      # Log / Accounts / Owed / Insights
    │   ├── SyncStatus.tsx     # Synced / Syncing… / Offline / Error + last-synced + "Sync now"
    │   ├── Auth.tsx           # Magic-link sign-in
    │   ├── Modal.tsx          # Bottom-sheet modal
    │   └── TransactionForm.tsx# Add/edit txn incl. group-expense splits
    │
    └── screens/
        ├── Log.tsx            # Quick add + recent list (tap to edit/delete)
        ├── Accounts.tsx       # Cards with live balances; add/rename/delete/opening balance
        ├── Owed.tsx           # Grouped by person, per line item, Mark paid → account
        └── Insights.tsx       # Spent-by-category with month switcher; my-share only
```

---

## The sync layer's design

**Every synced row carries two extra fields:** `updated_at` (ISO string — the LWW
clock) and `deleted` (soft-delete tombstone). Locally, Dexie rows also carry a
throwaway `_dirty: 0 | 1` flag that is **never** sent to Postgres — it's the outbox.

**Writes** (`src/lib/mutations.ts`) never touch the network directly. They:
1. write to Dexie,
2. set `updated_at = now()` and `_dirty = 1`,
3. fire a debounced background sync.

The UI re-renders instantly from Dexie via live queries. Deletes just set
`deleted = true` (the tombstone row still syncs, so the deletion reaches every device).

**A sync cycle** (`src/lib/sync.ts`) runs `pull → push` for each table:

- **PULL** — fetch server rows with `updated_at >= meta['pull:<table>']` (a
  per-table high-water mark). For each remote row, apply **last-write-wins**:
  write remote → local only if `remote.updated_at >= local.updated_at`. When the
  remote wins, clear that row's local `_dirty` (server is now authoritative).
  Advance the high-water mark to the newest `updated_at` seen.
- **PUSH** — `upsert` every row still `_dirty` (keyed on `id`), stamping
  `user_id` so the RLS `WITH CHECK` passes. On success, clear `_dirty` — but only
  for rows untouched mid-flight (their `updated_at` still matches what we pushed),
  so a change made during the network round-trip isn't silently lost.

**Why pull before push?** If the server holds a newer version it wins locally
first, so we only push rows that are genuinely newer than the server. The
server-side upsert is unconditional, so the literal last writer to reach Postgres
wins — exactly LWW. For a single user with two devices, conflicts are rare and
this is intentionally simple.

**Triggers** (wired in `startAutoSync`): app launch, regaining connectivity
(`online` event), window `focus` / `visibilitychange`, a 60s periodic sweep, and
the manual **Sync now** button. Rapid mutations are debounced (1.5s) and
overlapping cycles are serialized with a re-run flag.

**Status UX** — `SyncStatus.tsx` (in the header) shows a dot + label
(Synced / Syncing… / Offline / Error), the relative last-synced time, and a
**Sync now** button. Going offline flips it to *Offline*; regaining connectivity
auto-syncs and flips back.

> **Local-only mode:** if the Supabase env vars are absent, the app skips auth
> and sync entirely and runs as a private offline-only tracker. Add the keys to
> turn on cross-device sync.

---

## 1. Set up Supabase (free)

1. Create a project at <https://supabase.com> (free tier).
2. **SQL Editor → New query** → paste the contents of
   [`supabase/migration.sql`](supabase/migration.sql) → **Run**. This creates the
   `accounts` and `transactions` tables and the RLS policies that keep your data
   private to `auth.uid()`.
3. **Authentication → Providers → Email**: ensure Email is enabled (magic link is
   on by default). No SMTP setup needed for the built-in dev mailer, but for
   reliable delivery add your own SMTP later (optional).
4. **Authentication → URL Configuration**: set **Site URL** to your Vercel URL
   (add it after step 3 of deploy) and add both `http://localhost:5173` and your
   Vercel URL under **Redirect URLs**.
5. **Project Settings → API**: copy the **Project URL** and the **anon/publishable
   key** — you'll need them next. (The anon key is public by design; RLS is what
   protects your data.)

---

## 2. Run locally

```bash
cp .env.example .env.local     # then paste your Supabase URL + anon key
npm install
npm run dev                    # http://localhost:5173
```

`.env.local`:

```
VITE_SUPABASE_URL=https://YOUR-ref.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR-anon-key
```

Other commands:

```bash
npm run build      # type-check + production build to dist/
npm run preview    # serve the production build locally
npm run lint       # tsc --noEmit type-check
```

---

## 3. Deploy free to Vercel

**Option A — Dashboard (easiest):**

1. Push this repo to GitHub.
2. Go to <https://vercel.com> → **Add New → Project** → import the repo.
3. Vercel auto-detects **Vite** (Build: `npm run build`, Output: `dist`).
4. **Environment Variables** → add both (Production, Preview, Development):
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_ANON_KEY` = your anon key
5. **Deploy.** Copy the resulting `https://<app>.vercel.app` URL and paste it into
   Supabase → **Authentication → URL Configuration** (Site URL + Redirect URLs),
   so the magic link redirects back correctly.

**Option B — CLI:**

```bash
npm i -g vercel
vercel                                   # link + first deploy (follow prompts)
vercel env add VITE_SUPABASE_URL         # paste value, choose all environments
vercel env add VITE_SUPABASE_ANON_KEY
vercel --prod                            # production deploy
```

---

## 4. Install on Android

Open the Vercel URL in Chrome → **⋮ menu → Add to Home screen / Install app**.
You'll get a home-screen icon, full-screen standalone UI, and full offline use.

---

## Data model

See [`src/types.ts`](src/types.ts) — the single source of truth mirrored by both
Dexie and the SQL in `supabase/migration.sql`.

- **accounts**: `id, name, type (bank|wallet|cash), opening_balance, updated_at, deleted`.
  Seeded on first run: Bank, UPI Wallet, Cash. Live balance is computed, never stored.
- **transactions**: `id, kind (spend|received), amount, account_id, category, date,
  note, splits (JSONB), updated_at, deleted`. `spend` decreases the account balance;
  `received` increases it.
- **splits** (embedded array): `{ id, person_name, amount_owed, paid,
  paid_to_account_id, paid_date }`. Amounts are set manually. The full amount
  leaves the account; each unpaid split is money owed to you. Marking a split paid
  credits the chosen account by `amount_owed`.

**Balances & insights are derived** (`src/lib/selectors.ts`), so they're always
consistent with the raw transactions:
- Account balance = opening + received − spent + splits paid into it.
- Insights count only *your share* of split expenses (amount − what others owe you).

---

## Notes

- **Supabase free tier pauses after ~7 days of no activity.** Daily use → you'll
  never notice. If it pauses, click **Restore** once in the dashboard. Not a cost.
- Icons are SVG to keep the build dependency-free. For maximum install-banner
  reach you can later drop 192×192 and 512×512 PNGs into `public/` and point the
  manifest at them in `vite.config.ts`.
