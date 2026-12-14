-- Penetapan panitia / admin turnamen per turnamen

create table if not exists public.tournament_admins (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (tournament_id, user_id)
);

create index if not exists idx_tournament_admins_tournament on public.tournament_admins (tournament_id);
create index if not exists idx_tournament_admins_user on public.tournament_admins (user_id);

alter table public.tournament_admins enable row level security;

drop policy if exists tournament_admins_select_authenticated on public.tournament_admins;
create policy tournament_admins_select_authenticated on public.tournament_admins
  for select using (auth.role() = 'authenticated');

drop policy if exists tournament_admins_write_super_admin on public.tournament_admins;
create policy tournament_admins_write_super_admin on public.tournament_admins
  for all using (public.is_super_admin()) with check (public.is_super_admin());

-- Perbarui manages_tournament agar mencakup user yang ditugaskan di tournament_admins
create or replace function public.manages_tournament(p_tournament_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin()
    or exists (
      select 1 from public.tournaments t
      where t.id = p_tournament_id and t.created_by = (select auth.uid())
    )
    or exists (
      select 1 from public.tournament_admins ta
      where ta.tournament_id = p_tournament_id and ta.user_id = (select auth.uid())
    );
$$;
