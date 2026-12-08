-- 커리어 대시보드: 사용자별 데이터 (달력 일정·연간 계획·관심 종목 등) 한 행에 JSON으로 저장
-- 적용: Supabase 대시보드 → SQL Editor에 이 파일 내용을 붙여 넣고 Run (docs/supabase-setup.md 참고)

create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- 앱의 UserData (src/types/user-data.ts). 형식 검사는 앱(zod)이 한다
  data jsonb not null,
  -- 낙관적 동시성 제어용 버전. 앱이 "내가 읽은 rev와 같을 때만" 갱신하고 rev+1로 올린다
  rev bigint not null default 1 check (rev >= 1),
  updated_at timestamptz not null default now(),
  -- 남용 방지: 한 사용자 데이터는 1MB 이하 (보통 수십 KB)
  constraint user_data_size check (pg_column_size(data) < 1048576)
);

comment on table public.user_data is '커리어 대시보드 사용자 데이터 (사용자당 1행)';

-- updated_at 자동 갱신
create or replace function public.user_data_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_data_touch on public.user_data;
create trigger user_data_touch
before update on public.user_data
for each row execute function public.user_data_touch();

-- 행 수준 보안: 로그인한 사용자는 자기 행만 읽고 쓸 수 있다
alter table public.user_data enable row level security;

drop policy if exists "user_data select own" on public.user_data;
create policy "user_data select own" on public.user_data
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_data insert own" on public.user_data;
create policy "user_data insert own" on public.user_data
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_data update own" on public.user_data;
create policy "user_data update own" on public.user_data
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_data delete own" on public.user_data;
create policy "user_data delete own" on public.user_data
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 익명(anon) 역할에는 아무 권한도 주지 않는다
revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;
