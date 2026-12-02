-- Dreamy Project (드리미 프로젝트) — Supabase Production Schema & Atomic RPCs
-- Supabase SQL Editor에 그대로 붙여넣고 Run 한 번만 실행하면 DB·보안정책(RLS)·순차해금 서버로직이 모두 구성됩니다.

-- 1) 드라마 시리즈 카탈로그
create table if not exists public.series (
  id text primary key,
  title text not null,
  synopsis text not null,
  genre_ids text[] not null default '{}',
  poster_url text not null default '',
  poster_gradient text not null default 'linear-gradient(160deg, #1f102e 0%, #09090d 100%)',
  badge_key text,
  is_trending boolean not null default false,
  total_episodes int not null default 0,
  free_episode_count int not null default 3,
  view_count_label text not null default '0',
  sort_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2) 에피소드 카탈로그 (실제 MP4 / HLS .m3u8 URL 저장)
create table if not exists public.episodes (
  id text primary key,
  series_id text not null references public.series(id) on delete cascade,
  episode_number int not null,
  title text not null,
  duration_sec int not null default 60,
  video_url text not null default '',
  poster_url text not null default '',
  subtitles jsonb not null default '[]'::jsonb,
  base_like_count int not null default 0,
  is_free boolean not null default false,
  unlock_cost_coins int not null default 20,
  unique (series_id, episode_number)
);

-- 3) 유저 지갑 (서버 권한 관리 — 클라이언트 임의 수정 차단)
create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  coins int not null default 60 check (coins >= 0),
  daily_bonus_claimed_date date,
  updated_at timestamptz not null default now()
);

-- 4) 해금된 회차 기록
create table if not exists public.unlocked_episodes (
  user_id uuid not null references auth.users(id) on delete cascade,
  episode_id text not null references public.episodes(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);

-- 5) 시청 기록 & 찜 & 좋아요
create table if not exists public.watch_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  series_id text not null references public.series(id) on delete cascade,
  last_episode_id text not null references public.episodes(id) on delete cascade,
  last_episode_number int not null default 1,
  progress_sec real not null default 0,
  completed_episode_ids text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, series_id)
);

create table if not exists public.bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  series_id text not null references public.series(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, series_id)
);

-- 6) 댓글 & 코인 결제/사용 원장 (영수증 중복 방지)
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  episode_id text not null references public.episodes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  body text not null check (char_length(trim(body)) between 1 and 200),
  created_at timestamptz not null default now()
);

create table if not exists public.coin_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  delta_coins int not null,
  reason text not null, -- 'iap_purchase' | 'episode_unlock' | 'daily_bonus' | 'reward_ad'
  external_tx_id text unique, -- RevenueCat / App Store / Play Store 영수증 ID
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- RLS 활성화
alter table public.series enable row level security;
alter table public.episodes enable row level security;
alter table public.wallets enable row level security;
alter table public.unlocked_episodes enable row level security;
alter table public.watch_history enable row level security;
alter table public.bookmarks enable row level security;
alter table public.comments enable row level security;
alter table public.coin_transactions enable row level security;

-- 공개 읽기 정책 (게시된 드라마·에피소드·댓글)
create policy "Public read published series" on public.series for select using (is_published = true);
create policy "Public read episodes" on public.episodes for select using (true);
create policy "Public read comments" on public.comments for select using (true);

-- 본인 데이터 전용 정책
create policy "Own wallet read" on public.wallets for select using (auth.uid() = user_id);
create policy "Own unlocked read" on public.unlocked_episodes for select using (auth.uid() = user_id);
create policy "Own watch history all" on public.watch_history for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Own bookmarks all" on public.bookmarks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Own comments insert" on public.comments for insert with check (auth.uid() = user_id);
create policy "Own comments delete" on public.comments for delete using (auth.uid() = user_id);
create policy "Own tx read" on public.coin_transactions for select using (auth.uid() = user_id);

-- 신규 유저 자동 지갑 생성 트리거 (초기 60코인)
create or replace function public.handle_new_user_wallet()
returns trigger language plpgsql security definer as $$
begin
  insert into public.wallets (user_id, coins) values (new.id, 60) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_wallet on auth.users;
create trigger on_auth_user_created_wallet
  after insert on auth.users
  for each row execute function public.handle_new_user_wallet();

-- 원자적 순차 해금 RPC (결말 스킵 방지 + 서버 잔액 검증)
create or replace function public.unlock_episodes_sequential(p_target_episode_id text)
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_series_id text;
  v_target_num int;
  v_cost int;
  v_coins int;
  v_req_ids text[];
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'UNAUTHORIZED');
  end if;

  select series_id, episode_number into v_series_id, v_target_num
  from public.episodes where id = p_target_episode_id;

  if v_series_id is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  -- 지갑 행 잠금
  insert into public.wallets (user_id, coins) values (v_uid, 60) on conflict do nothing;
  select coins into v_coins from public.wallets where user_id = v_uid for update;

  select array_agg(e.id order by e.episode_number), coalesce(sum(e.unlock_cost_coins), 0)
  into v_req_ids, v_cost
  from public.episodes e
  where e.series_id = v_series_id
    and e.episode_number <= v_target_num
    and e.is_free = false
    and not exists (
      select 1 from public.unlocked_episodes u
      where u.user_id = v_uid and u.episode_id = e.id
    );

  if v_req_ids is null or array_length(v_req_ids, 1) is null then
    return jsonb_build_object('ok', true, 'coins', v_coins, 'unlocked_ids', '[]'::jsonb);
  end if;

  if v_coins < v_cost then
    return jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_COINS', 'required', v_cost, 'balance', v_coins);
  end if;

  update public.wallets set coins = v_coins - v_cost, updated_at = now() where user_id = v_uid;

  insert into public.unlocked_episodes (user_id, episode_id)
  select v_uid, unnest(v_req_ids)
  on conflict do nothing;

  insert into public.coin_transactions (user_id, delta_coins, reason, metadata)
  values (v_uid, -v_cost, 'episode_unlock', jsonb_build_object('target', p_target_episode_id, 'unlocked', v_req_ids));

  return jsonb_build_object('ok', true, 'coins', v_coins - v_cost, 'unlocked_ids', to_jsonb(v_req_ids));
end;
$$;

-- 일일 출석 보상 RPC (1일 1회 +40코인)
create or replace function public.claim_daily_bonus()
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_last date;
  v_coins int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'UNAUTHORIZED');
  end if;

  insert into public.wallets (user_id, coins) values (v_uid, 60) on conflict do nothing;
  select coins, daily_bonus_claimed_date into v_coins, v_last
  from public.wallets where user_id = v_uid for update;

  if v_last = v_today then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_CLAIMED', 'coins', v_coins);
  end if;

  update public.wallets
  set coins = v_coins + 40, daily_bonus_claimed_date = v_today, updated_at = now()
  where user_id = v_uid;

  insert into public.coin_transactions (user_id, delta_coins, reason)
  values (v_uid, 40, 'daily_bonus');

  return jsonb_build_object('ok', true, 'coins', v_coins + 40, 'claimed_date', v_today::text);
end;
$$;

-- 스토어 심사 필수: 본인 계정 및 데이터 완전 삭제 RPC
create or replace function public.delete_my_account()
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'UNAUTHORIZED');
  end if;
  delete from auth.users where id = v_uid;
  return jsonb_build_object('ok', true);
end;
$$;
