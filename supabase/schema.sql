-- Таблиця рекордів «Балагану». Нова, старих таблиць не чіпає.
create table if not exists public.balahan_scores (
  id bigint generated always as identity primary key,
  game text not null check (game in ('diktor','pravda','kurka')),
  player text not null check (char_length(player) between 1 and 24),
  tg_id bigint,
  score int not null check (score between 0 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists balahan_scores_top on public.balahan_scores (game, score desc);
alter table public.balahan_scores enable row level security;
drop policy if exists "read scores" on public.balahan_scores;
drop policy if exists "add scores" on public.balahan_scores;
create policy "read scores" on public.balahan_scores for select to anon using (true);
create policy "add scores" on public.balahan_scores for insert to anon with check (true);
