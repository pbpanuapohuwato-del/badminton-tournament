-- Tahap 1: Skema & RLS untuk:
-- 1. Pendaftaran mandiri (club_admin / athlete -> status 'pending') & input
--    langsung admin (source 'admin' -> langsung 'verified').
-- 2. Format pertandingan: Sistem Gugur ('knockout'), Fase Grup + Gugur
--    ('group_knockout'), dan Round Robin ('round_robin').
-- 3. Kategori & pertandingan Beregu ('team' + team_members + tie_submatches).

-- ===== Enum baru =====

create type public.tournament_format as enum (
  'knockout', 'group_knockout', 'round_robin'
);

create type public.registration_source as enum ('admin', 'self');

create type public.match_stage as enum ('group', 'knockout');

-- ===== Perluasan tabel athletes =====

alter table public.athletes
  add column if not exists user_id uuid unique references public.profiles (id) on delete set null,
  add column if not exists club_name text,
  add column if not exists created_by uuid references public.profiles (id) on delete set null default auth.uid();

-- ===== Perluasan tabel categories =====

alter table public.categories
  add column if not exists format public.tournament_format not null default 'knockout',
  add column if not exists max_participants integer check (max_participants is null or max_participants >= 2),
  add column if not exists group_size integer not null default 4 check (group_size >= 2),
  add column if not exists advance_per_group integer not null default 2 check (advance_per_group >= 1),
  add column if not exists team_match_count integer check (team_match_count is null or team_match_count >= 1),
  add column if not exists team_structure jsonb;

-- ===== Perluasan tabel registrations =====

alter table public.registrations
  alter column athlete_1_id drop not null;

alter table public.registrations
  add column if not exists source public.registration_source not null default 'admin',
  add column if not exists submitted_by uuid references public.profiles (id) on delete set null default auth.uid(),
  add column if not exists team_name text,
  add column if not exists club_name text,
  add column if not exists verified_by uuid references public.profiles (id) on delete set null,
  add column if not exists verified_at timestamptz,
  add column if not exists rejection_reason text;

alter table public.registrations
  drop constraint if exists registrations_participant_present_check,
  add constraint registrations_participant_present_check
    check (athlete_1_id is not null or nullif(trim(team_name), '') is not null);

alter table public.registrations
  drop constraint if exists registrations_distinct_pair_check,
  add constraint registrations_distinct_pair_check
    check (athlete_2_id is null or athlete_1_id is null or athlete_1_id <> athlete_2_id);

-- ===== Tabel baru: team_members (anggota regu) =====

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (registration_id, athlete_id)
);

-- ===== Tabel baru: groups & group_members (fase grup/pool) =====

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  name text not null,
  group_order integer not null default 1,
  created_at timestamptz not null default now(),
  unique (category_id, name)
);

create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  seed integer,
  created_at timestamptz not null default now(),
  unique (group_id, registration_id)
);

-- ===== Perluasan tabel matches =====

alter table public.matches
  add column if not exists stage public.match_stage not null default 'knockout',
  add column if not exists group_id uuid references public.groups (id) on delete cascade,
  add column if not exists round_number integer not null default 1,
  add column if not exists match_number integer not null default 1,
  add column if not exists next_match_id uuid references public.matches (id) on delete set null,
  add column if not exists next_slot smallint check (next_slot is null or next_slot in (1, 2)),
  add column if not exists is_bye boolean not null default false,
  add column if not exists score_detail jsonb;

-- ===== Tabel baru: tie_submatches (partai dalam pertemuan beregu) =====

create table if not exists public.tie_submatches (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  sub_order integer not null,
  label text,
  match_type text not null check (match_type in ('single', 'double')),
  team_1_athlete_1_id uuid references public.athletes (id) on delete set null,
  team_1_athlete_2_id uuid references public.athletes (id) on delete set null,
  team_2_athlete_1_id uuid references public.athletes (id) on delete set null,
  team_2_athlete_2_id uuid references public.athletes (id) on delete set null,
  winner_side smallint check (winner_side is null or winner_side in (1, 2)),
  status public.match_status not null default 'scheduled',
  score text,
  score_detail jsonb,
  created_at timestamptz not null default now(),
  unique (match_id, sub_order)
);

-- ===== Indeks performa =====

create index if not exists idx_athletes_club_admin on public.athletes (club_admin_id);
create index if not exists idx_athletes_user_id on public.athletes (user_id);
create index if not exists idx_registrations_category on public.registrations (category_id);
create index if not exists idx_registrations_submitted_by on public.registrations (submitted_by);
create index if not exists idx_team_members_reg on public.team_members (registration_id);
create index if not exists idx_groups_category on public.groups (category_id);
create index if not exists idx_group_members_group on public.group_members (group_id);
create index if not exists idx_matches_category_stage on public.matches (category_id, stage, round_number);
create index if not exists idx_tie_submatches_match on public.tie_submatches (match_id);

-- ===== Helper functions untuk RLS =====

create or replace function public.can_self_register_category(p_category_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.categories c
    join public.tournaments t on t.id = c.tournament_id
    where c.id = p_category_id
      and t.status = 'registration'::public.tournament_status
  );
$$;

create or replace function public.owns_athlete(p_athlete_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.athletes a
    where a.id = p_athlete_id
      and (
        a.club_admin_id = (select auth.uid())
        or a.user_id = (select auth.uid())
      )
  );
$$;

create or replace function public.manages_registration(p_registration_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.registrations r
    where r.id = p_registration_id
      and public.manages_category(r.category_id)
  );
$$;

create or replace function public.manages_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.groups g
    where g.id = p_group_id
      and public.manages_category(g.category_id)
  );
$$;

create or replace function public.manages_match(p_match_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.matches m
    where m.id = p_match_id
      and public.manages_category(m.category_id)
  );
$$;

create or replace function public.owns_pending_self_registration(p_registration_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.registrations r
    where r.id = p_registration_id
      and r.source = 'self'::public.registration_source
      and r.status = 'pending'::public.registration_status
      and r.submitted_by = (select auth.uid())
      and public.can_self_register_category(r.category_id)
  );
$$;

-- ===== Validasi & stempel verifikasi pada registrations =====

create or replace function public.validate_and_stamp_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type public.category_type;
begin
  select c.type into v_type
  from public.categories c
  where c.id = new.category_id;

  if v_type = 'single'::public.category_type then
    if new.athlete_1_id is null or new.athlete_2_id is not null then
      raise exception 'Kategori tunggal wajib mengisi 1 atlet saja';
    end if;
  elsif v_type = 'double'::public.category_type then
    if new.athlete_1_id is null or new.athlete_2_id is null then
      raise exception 'Kategori ganda wajib mengisi 2 atlet';
    end if;
  elsif v_type = 'team'::public.category_type then
    if nullif(trim(new.team_name), '') is null then
      raise exception 'Kategori beregu wajib mengisi nama regu';
    end if;
  end if;

  if new.status = 'verified'::public.registration_status
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    new.verified_by := coalesce(new.verified_by, (select auth.uid()));
    new.verified_at := coalesce(new.verified_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists registrations_validate_and_stamp on public.registrations;
create trigger registrations_validate_and_stamp
  before insert or update on public.registrations
  for each row execute function public.validate_and_stamp_registration();

-- ===== Pembaruan RLS tournaments =====

drop policy if exists tournaments_insert_creator on public.tournaments;
create policy tournaments_insert_creator on public.tournaments
  for insert with check (
    public.current_role() in ('super_admin', 'tournament_admin')
    and created_by = (select auth.uid())
  );

-- ===== Pembaruan RLS athletes =====

drop policy if exists athletes_insert_self_or_admin on public.athletes;
create policy athletes_insert_self_or_admin on public.athletes
  for insert with check (
    public.current_role() in ('super_admin', 'tournament_admin')
    or (
      public.current_role() = 'club_admin'
      and club_admin_id = (select auth.uid())
    )
    or (
      public.current_role() = 'athlete'
      and user_id = (select auth.uid())
    )
  );

drop policy if exists athletes_update_owner_or_admin on public.athletes;
create policy athletes_update_owner_or_admin on public.athletes
  for update using (
    public.is_super_admin()
    or (public.current_role() = 'tournament_admin' and created_by = (select auth.uid()))
    or club_admin_id = (select auth.uid())
    or user_id = (select auth.uid())
  )
  with check (
    public.is_super_admin()
    or (public.current_role() = 'tournament_admin' and created_by = (select auth.uid()))
    or club_admin_id = (select auth.uid())
    or user_id = (select auth.uid())
  );

drop policy if exists athletes_delete_admin on public.athletes;
create policy athletes_delete_admin on public.athletes
  for delete using (
    public.is_super_admin()
    or (public.current_role() = 'tournament_admin' and created_by = (select auth.uid()))
    or club_admin_id = (select auth.uid())
  );

-- ===== Pembaruan RLS registrations =====

drop policy if exists registrations_insert_self on public.registrations;
create policy registrations_insert_self on public.registrations
  for insert with check (
    public.can_self_register_category(category_id)
    and source = 'self'::public.registration_source
    and status = 'pending'::public.registration_status
    and payment_status = 'unpaid'::public.payment_status
    and submitted_by = (select auth.uid())
    and (
      athlete_1_id is null
      or public.owns_athlete(athlete_1_id)
    )
  );

drop policy if exists registrations_delete_own_pending on public.registrations;
create policy registrations_delete_own_pending on public.registrations
  for delete using (
    source = 'self'::public.registration_source
    and status = 'pending'::public.registration_status
    and submitted_by = (select auth.uid())
  );

-- ===== RLS tabel baru =====

alter table public.team_members enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.tie_submatches enable row level security;

-- team_members
drop policy if exists team_members_select_authenticated on public.team_members;
create policy team_members_select_authenticated on public.team_members
  for select using (auth.role() = 'authenticated');

drop policy if exists team_members_write_manager on public.team_members;
create policy team_members_write_manager on public.team_members
  for all using (public.manages_registration(registration_id))
  with check (public.manages_registration(registration_id));

drop policy if exists team_members_write_self_pending on public.team_members;
create policy team_members_write_self_pending on public.team_members
  for insert with check (
    public.owns_pending_self_registration(registration_id)
    and public.owns_athlete(athlete_id)
  );

drop policy if exists team_members_delete_self_pending on public.team_members;
create policy team_members_delete_self_pending on public.team_members
  for delete using (public.owns_pending_self_registration(registration_id));

-- groups
drop policy if exists groups_select_authenticated on public.groups;
create policy groups_select_authenticated on public.groups
  for select using (auth.role() = 'authenticated');

drop policy if exists groups_write_manager on public.groups;
create policy groups_write_manager on public.groups
  for all using (public.manages_category(category_id))
  with check (public.manages_category(category_id));

-- group_members
drop policy if exists group_members_select_authenticated on public.group_members;
create policy group_members_select_authenticated on public.group_members
  for select using (auth.role() = 'authenticated');

drop policy if exists group_members_write_manager on public.group_members;
create policy group_members_write_manager on public.group_members
  for all using (public.manages_group(group_id))
  with check (public.manages_group(group_id));

-- tie_submatches
drop policy if exists tie_submatches_select_authenticated on public.tie_submatches;
create policy tie_submatches_select_authenticated on public.tie_submatches
  for select using (auth.role() = 'authenticated');

drop policy if exists tie_submatches_write_manager on public.tie_submatches;
create policy tie_submatches_write_manager on public.tie_submatches
  for all using (public.manages_match(match_id))
  with check (public.manages_match(match_id));
