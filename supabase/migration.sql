-- ============================================================================
--  Fintrack — Supabase schema + Row-Level Security
--  Run this in the Supabase dashboard → SQL Editor → New query → Run.
--  Safe to re-run (idempotent).
-- ============================================================================

-- ----------------------------------------------------------------------------
--  accounts
-- ----------------------------------------------------------------------------
create table if not exists public.accounts (
  id              uuid primary key,
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null,
  type            text not null default 'bank' check (type in ('bank', 'wallet', 'cash')),
  opening_balance numeric not null default 0,
  updated_at      timestamptz not null default now(),
  deleted         boolean not null default false
);

create index if not exists accounts_user_updated_idx
  on public.accounts (user_id, updated_at);

-- ----------------------------------------------------------------------------
--  transactions
--  `splits` is a JSONB array of:
--    { id, person_name, amount_owed, paid, paid_to_account_id, paid_date }
--  NOTE: account_id is intentionally NOT a foreign key. Soft-deletes + the
--  client-driven sync order mean we never want an insert to fail on a missing
--  account row; referential integrity is handled in the app.
-- ----------------------------------------------------------------------------
create table if not exists public.transactions (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null default 'spend' check (kind in ('spend', 'received')),
  amount      numeric not null default 0,
  account_id  uuid not null,
  category    text not null default 'Uncategorized',
  date        date not null default current_date,
  note        text not null default '',
  splits      jsonb not null default '[]'::jsonb,
  updated_at  timestamptz not null default now(),
  deleted     boolean not null default false
);

create index if not exists transactions_user_updated_idx
  on public.transactions (user_id, updated_at);

-- ----------------------------------------------------------------------------
--  Row-Level Security — every row is private to its owner (auth.uid()).
--  These policies are what keep your split/debt data visible ONLY to you,
--  even though the anon key ships in the browser bundle.
-- ----------------------------------------------------------------------------
alter table public.accounts     enable row level security;
alter table public.transactions enable row level security;

-- accounts policies
drop policy if exists "own accounts - select" on public.accounts;
create policy "own accounts - select" on public.accounts
  for select using (auth.uid() = user_id);

drop policy if exists "own accounts - insert" on public.accounts;
create policy "own accounts - insert" on public.accounts
  for insert with check (auth.uid() = user_id);

drop policy if exists "own accounts - update" on public.accounts;
create policy "own accounts - update" on public.accounts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own accounts - delete" on public.accounts;
create policy "own accounts - delete" on public.accounts
  for delete using (auth.uid() = user_id);

-- transactions policies
drop policy if exists "own transactions - select" on public.transactions;
create policy "own transactions - select" on public.transactions
  for select using (auth.uid() = user_id);

drop policy if exists "own transactions - insert" on public.transactions;
create policy "own transactions - insert" on public.transactions
  for insert with check (auth.uid() = user_id);

drop policy if exists "own transactions - update" on public.transactions;
create policy "own transactions - update" on public.transactions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own transactions - delete" on public.transactions;
create policy "own transactions - delete" on public.transactions
  for delete using (auth.uid() = user_id);

-- ============================================================================
--  Done. Enable email auth under Authentication → Providers → Email
--  (magic link is on by default). Add your Vercel URL under
--  Authentication → URL Configuration → Site URL & Redirect URLs.
-- ============================================================================
