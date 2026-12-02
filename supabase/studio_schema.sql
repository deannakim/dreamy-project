-- Dreamy Studio — 지정 크리에이터 화이트리스트 & 심사/승인 프로덕션 스키마 (Supabase SQL)
-- 기존 supabase/schema.sql 실행 후 이어서 실행합니다.

-- 1) 역할 및 지정 크리에이터 화이트리스트 (DB 레벨 접근 제어)
create table if not exists public.studio_members (
  email text primary key,
  display_name text not null default '',
  role text not null check (role in ('admin', 'creator', 'editor')),
  auto_publish boolean not null default false,
  invited_by text,
  created_at timestamptz not null default now()
);

-- 2) series 테이블에 크리에이터·심사 상태 컬럼 확장
alter table public.series
  add column if not exists creator_email text,
  add column if not exists status text not null default 'published'
    check (status in ('draft', 'pending_review', 'published', 'rejected')),
  add column if not exists review_note text,
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_at timestamptz;

alter table public.studio_members enable row level security;

-- 본인 역할 조회 허용, 관리자는 전체 조회/수정 가능
create or replace function public.current_user_email()
returns text language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

create or replace function public.is_studio_admin()
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.studio_members
    where lower(email) = public.current_user_email()
      and role = 'admin'
  );
$$;

create or replace function public.is_studio_creator()
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.studio_members
    where lower(email) = public.current_user_email()
      and role in ('admin', 'creator', 'editor')
  );
$$;

create policy "Studio members read own or admin"
  on public.studio_members for select
  using (lower(email) = public.current_user_email() or public.is_studio_admin());

create policy "Only admin manages studio members"
  on public.studio_members for all
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

-- 지정 크리에이터만 자기 작품 생성/수정 가능 (미등록 일반 유저 DB 레벨 원천 차단)
create policy "Creator insert own draft"
  on public.series for insert
  with check (
    public.is_studio_creator()
    and lower(creator_email) = public.current_user_email()
    and status in ('draft', 'pending_review')
  );

create policy "Creator update own non-published or admin all"
  on public.series for update
  using (
    public.is_studio_admin()
    or (lower(creator_email) = public.current_user_email() and status in ('draft', 'rejected'))
  )
  with check (
    public.is_studio_admin()
    or (lower(creator_email) = public.current_user_email() and status in ('draft', 'pending_review'))
  );

-- 관리자 승인/반려 RPC
create or replace function public.review_series_submission(
  p_series_id text,
  p_action text, -- 'approve' | 'reject' | 'unpublish'
  p_note text default null
)
returns jsonb language plpgsql security definer as $$
begin
  if not public.is_studio_admin() then
    return jsonb_build_object('ok', false, 'error', 'FORBIDDEN');
  end if;

  if p_action = 'approve' then
    update public.series
    set status = 'published', is_published = true, review_note = p_note, reviewed_at = now()
    where id = p_series_id;
  elsif p_action = 'reject' then
    update public.series
    set status = 'rejected', is_published = false, review_note = coalesce(p_note, ''), reviewed_at = now()
    where id = p_series_id;
  elsif p_action = 'unpublish' then
    update public.series
    set status = 'draft', is_published = false, review_note = p_note, reviewed_at = now()
    where id = p_series_id;
  else
    return jsonb_build_object('ok', false, 'error', 'INVALID_ACTION');
  end if;

  return jsonb_build_object('ok', true, 'series_id', p_series_id, 'action', p_action);
end;
$$;
