-- =====================================================================
--  Pixel Lands — схема бази (режим «Світ» і таблиця лідерів).
--  Безпечно запускати повторно. Старі таблиці (kv_store тощо) НЕ чіпаємо.
--
--  Доступ: усі таблиці pl_* і функції закриті для anon/authenticated (RLS без політик + revoke).
--  Працює лише сервер (Vercel /api) через service_role.
--
--  Сезони: усе прив'язане до world_id. Новий сезон = новий рядок у pl_world_meta (+ чанки) і нове
--  значення CFG.world.worldId; поля season/status/starts_at/ends_at уже передбачені.
-- =====================================================================

-- ---------- гравці ----------
create table if not exists public.pl_players (
  tg_id       bigint primary key,                            -- Telegram ID
  pid         integer generated always as identity unique,   -- короткий id власника клітинок на карті (1…65535)
  nick        text    not null default '',
  lang        text    not null default 'en',
  onboarded   boolean not null default false,                -- пройдено вибір мови й ніка
  wins        integer not null default 0,
  games       integer not null default 0,
  power       bigint  not null default 0,                    -- Power режиму «Світ»
  energy      double precision not null default 0,
  energy_ts   bigint  not null default 0,                    -- мс, на який момент збережена енергія
  taps        bigint  not null default 0,                    -- усього тапів (рівень клікера)
  joined      boolean not null default false,                -- має стартову територію у світі
  country     text,
  ticket      jsonb,                                         -- квиток поточної короткої гри
  blocked     boolean not null default false,
  version     integer not null default 0,                    -- оптимістична перевірка паралельних змін
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint pl_players_pid_range check (pid between 1 and 65535)
);
create index if not exists pl_players_wins_idx on public.pl_players (wins desc, games asc);

-- ---------- світ ----------
create table if not exists public.pl_world_meta (
  world_id   text primary key,
  map_id     text    not null,
  w          integer not null,
  h          integer not null,
  chunk_w    integer not null,
  chunk_h    integer not null,
  seq        bigint  not null default 0,                     -- лічильник подій для дельт
  season     integer not null default 0,
  status     text    not null default 'open',                -- open | ended
  starts_at  timestamptz,
  ends_at    timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.pl_world_chunks (
  world_id   text    not null references public.pl_world_meta (world_id) on delete cascade,
  chunk_id   integer not null,
  owners     text    not null,                               -- власники клітинок: Uint16 LE у base64
  version    integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (world_id, chunk_id)
);

create table if not exists public.pl_world_log (
  world_id text    not null references public.pl_world_meta (world_id) on delete cascade,
  seq      bigint  not null,
  pid      integer not null,
  nick     text    not null default '',
  cells    integer[] not null,
  ts       timestamptz not null default now(),
  primary key (world_id, seq)
);
create index if not exists pl_world_log_ts_idx on public.pl_world_log (world_id, ts);

-- ---------- доступ ----------
alter table public.pl_players      enable row level security;
alter table public.pl_world_meta   enable row level security;
alter table public.pl_world_chunks enable row level security;
alter table public.pl_world_log    enable row level security;
revoke all on table public.pl_players, public.pl_world_meta, public.pl_world_chunks, public.pl_world_log from anon, authenticated;

-- ---------- атомарне захоплення ----------
-- Одна транзакція: перевіряє версії гравця й чанків, пише чанки, оновлює гравця й додає подію для дельт.
-- Повертає { ok:true, seq, ver } або { ok:false, conflict:'player'|'chunk' } (тоді сервер перечитує стан і повторює).
create or replace function public.pl_world_commit(
  p_world       text,
  p_tg          bigint,
  p_expect_ver  integer,
  p_player      jsonb,
  p_chunks      jsonb,
  p_event       jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ver  integer;
  v_seq  bigint;
  c      jsonb;
begin
  select version into v_ver from pl_players where tg_id = p_tg for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_player');
  end if;
  if v_ver <> p_expect_ver then
    return jsonb_build_object('ok', false, 'conflict', 'player');
  end if;

  -- чанки блокуємо в стабільному порядку (без взаємних блокувань) і звіряємо версії
  for c in
    select e.value from jsonb_array_elements(coalesce(p_chunks, '[]'::jsonb)) as e(value)
    order by (e.value ->> 'id')::integer
  loop
    perform 1 from pl_world_chunks
     where world_id = p_world and chunk_id = (c ->> 'id')::integer and version = (c ->> 'version')::integer
       for update;
    if not found then
      return jsonb_build_object('ok', false, 'conflict', 'chunk');
    end if;
  end loop;

  for c in select e.value from jsonb_array_elements(coalesce(p_chunks, '[]'::jsonb)) as e(value) loop
    update pl_world_chunks
       set owners = c ->> 'owners', version = version + 1, updated_at = now()
     where world_id = p_world and chunk_id = (c ->> 'id')::integer;
  end loop;

  update pl_players set
    power     = coalesce((p_player ->> 'power')::bigint, power),
    energy    = coalesce((p_player ->> 'energy')::double precision, energy),
    energy_ts = coalesce((p_player ->> 'energy_ts')::bigint, energy_ts),
    taps      = coalesce((p_player ->> 'taps')::bigint, taps),
    joined    = coalesce((p_player ->> 'joined')::boolean, joined),
    country   = coalesce(p_player ->> 'country', country),
    version   = version + 1,
    updated_at = now()
  where tg_id = p_tg
  returning version into v_ver;

  -- подія для дельт: seq змінюємо останнім кроком, тож порядок seq збігається з порядком фіксації транзакцій
  if p_event is not null and jsonb_typeof(p_event) = 'object' then
    update pl_world_meta set seq = seq + 1 where world_id = p_world returning seq into v_seq;
    insert into pl_world_log (world_id, seq, pid, nick, cells)
    values (
      p_world, v_seq, (p_event ->> 'pid')::integer, coalesce(p_event ->> 'nick', ''),
      array(select x.value::integer from jsonb_array_elements_text(p_event -> 'cells') as x(value))
    );
    delete from pl_world_log where world_id = p_world and ts < now() - interval '15 minutes';
  else
    select seq into v_seq from pl_world_meta where world_id = p_world;
  end if;

  return jsonb_build_object('ok', true, 'seq', v_seq, 'ver', v_ver);
end
$$;

-- ---------- таблиця лідерів ----------
-- Топ за перемогами (за зростанням кількості партій при рівності) + місце самого гравця.
create or replace function public.pl_leaderboard(p_tg bigint, p_limit integer default 5)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('nick', t.nick, 'wins', t.wins, 'games', t.games, 'rank', t.rn) order by t.rn)
      from (
        select nick, wins, games, row_number() over (order by wins desc, games asc, created_at asc) as rn
        from pl_players
        where wins > 0 and not blocked
        order by wins desc, games asc, created_at asc
        limit least(greatest(p_limit, 1), 50)
      ) t
    ), '[]'::jsonb),
    'me', (
      select jsonb_build_object(
        'nick', p.nick, 'wins', p.wins, 'games', p.games,
        'rank', (select count(*) + 1 from pl_players q
                  where not q.blocked and (q.wins > p.wins or (q.wins = p.wins and q.games < p.games)))
      )
      from pl_players p where p.tg_id = p_tg
    )
  );
$$;

revoke all on function public.pl_world_commit(text, bigint, integer, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.pl_leaderboard(bigint, integer) from public, anon, authenticated;
grant execute on function public.pl_world_commit(text, bigint, integer, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.pl_leaderboard(bigint, integer) to service_role;
