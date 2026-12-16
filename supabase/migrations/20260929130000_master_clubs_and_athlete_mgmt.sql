-- Fase 1: Master Data PB (clubs) & Relasi Terpusat untuk Manajemen PB dan Manajemen Atlet.
-- Dirancang sekaligus menjadi pondasi bersama untuk Fase 2 (Portal Resmi Pengkab PBSI Pohuwato).

-- 1. Tabel Master PB (clubs)
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  pbsi_id text,
  logo_url text,
  chairperson_name text,
  secretary_name text,
  treasurer_name text,
  head_coach_name text,
  official_name text,
  phone text,
  email text,
  address text,
  district text,
  sk_number text,
  status text not null default 'active',
  admin_user_id uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clubs_name_not_blank check (length(trim(name)) >= 2),
  constraint clubs_status_check check (status in ('pending', 'active', 'inactive'))
);

create unique index if not exists idx_clubs_name_unique
  on public.clubs (lower(trim(name)));

create index if not exists idx_clubs_admin_user
  on public.clubs (admin_user_id);

-- 2. Tambah relasi club_id pada athletes & profiles
alter table public.athletes
  add column if not exists club_id uuid references public.clubs (id) on delete set null;

alter table public.profiles
  add column if not exists club_id uuid references public.clubs (id) on delete set null;

create index if not exists idx_athletes_club_id on public.athletes (club_id);
create index if not exists idx_profiles_club_id on public.profiles (club_id);

-- Ganti check constraint athletes_identity_required menjadi trigger BEFORE INSERT
-- agar baris atlet lama (sebelum Tahap 5) tetap bisa ditautkan ke Master PB, digabung,
-- dan dilengkapi NIK/ID PBSI-nya oleh Super Admin tanpa terblokir 23514.
alter table public.athletes
  drop constraint if exists athletes_identity_required;

create or replace function public.enforce_athlete_identity_on_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if nullif(trim(new.pbsi_id), '') is null and nullif(trim(new.nik), '') is null then
    raise exception 'Wajib mengisi minimal salah satu: ID PBSI atau NIK';
  end if;
  return new;
end;
$$;

drop trigger if exists athletes_enforce_identity_insert on public.athletes;
create trigger athletes_enforce_identity_insert
  before insert on public.athletes
  for each row execute function public.enforce_athlete_identity_on_insert();

-- 3. Backfill otomatis dari data PB & atlet yang sudah ada (termasuk hasil import Excel)
-- 3a. Dari akun club_admin di profiles
insert into public.clubs (
  name,
  pbsi_id,
  logo_url,
  official_name,
  phone,
  status,
  admin_user_id
)
select distinct on (lower(trim(p.club_name)))
  trim(p.club_name),
  nullif(trim(p.club_pbsi_id), ''),
  nullif(trim(p.club_logo_url), ''),
  p.full_name,
  nullif(trim(p.phone), ''),
  case when p.account_status = 'approved' then 'active' else 'pending' end,
  p.id
from public.profiles p
where p.role = 'club_admin'::public.app_role
  and nullif(trim(p.club_name), '') is not null
order by lower(trim(p.club_name)), p.created_at asc
on conflict (lower(trim(name))) do nothing;

-- 3b. Dari nama PB unik pada tabel athletes (hasil import Excel / input admin)
insert into public.clubs (name, status)
select distinct on (lower(trim(a.club_name)))
  trim(a.club_name),
  'active'
from public.athletes a
where nullif(trim(a.club_name), '') is not null
order by lower(trim(a.club_name)), a.created_at asc
on conflict (lower(trim(name))) do nothing;

-- 3c. Tautkan profiles.club_id & athletes.club_id
update public.profiles p
set club_id = c.id
from public.clubs c
where p.club_id is null
  and nullif(trim(p.club_name), '') is not null
  and lower(trim(p.club_name)) = lower(trim(c.name));

update public.athletes a
set
  club_id = c.id,
  club_admin_id = coalesce(a.club_admin_id, c.admin_user_id)
from public.clubs c
where a.club_id is null
  and nullif(trim(a.club_name), '') is not null
  and lower(trim(a.club_name)) = lower(trim(c.name));

-- 4. Trigger sinkronisasi otomatis saat nama/admin PB di tabel clubs diperbarui
create or replace function public.sync_club_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name then
    update public.athletes
    set club_name = new.name
    where club_id = new.id;

    update public.profiles
    set club_name = new.name
    where club_id = new.id;
  end if;

  if new.admin_user_id is distinct from old.admin_user_id then
    -- Tautkan seluruh atlet milik PB ini ke akun Admin PB yang baru
    update public.athletes
    set club_admin_id = new.admin_user_id
    where club_id = new.id;

    -- Lepaskan club_id pada admin lama jika ada
    if old.admin_user_id is not null then
      update public.profiles
      set club_id = null
      where id = old.admin_user_id and club_id = new.id;
    end if;

    -- Tautkan profil admin baru ke PB ini
    if new.admin_user_id is not null then
      update public.profiles
      set
        club_id = new.id,
        club_name = new.name,
        club_pbsi_id = coalesce(new.pbsi_id, club_pbsi_id),
        club_logo_url = coalesce(new.logo_url, club_logo_url)
      where id = new.admin_user_id;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists clubs_sync_changes on public.clubs;
create trigger clubs_sync_changes
  after update of name, admin_user_id on public.clubs
  for each row execute function public.sync_club_changes();

-- 5. Trigger otomatis tautkan athletes.club_id saat insert/update berdasarkan club_name atau club_id
create or replace function public.sync_athlete_club_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_club record;
begin
  if new.club_id is not null then
    select id, name, admin_user_id into v_club
    from public.clubs
    where id = new.club_id;
    if found then
      new.club_name := v_club.name;
      if new.club_admin_id is null and v_club.admin_user_id is not null then
        new.club_admin_id := v_club.admin_user_id;
      end if;
    end if;
  elsif nullif(trim(new.club_name), '') is not null then
    select id, name, admin_user_id into v_club
    from public.clubs
    where lower(trim(name)) = lower(trim(new.club_name))
    limit 1;
    if found then
      new.club_id := v_club.id;
      new.club_name := v_club.name;
      if new.club_admin_id is null and v_club.admin_user_id is not null then
        new.club_admin_id := v_club.admin_user_id;
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists athletes_sync_club_link on public.athletes;
create trigger athletes_sync_club_link
  before insert or update of club_id, club_name on public.athletes
  for each row execute function public.sync_athlete_club_link();

-- 6. RPC Super Admin: Gabungkan PB duplikat (mis. "PB. Panua" -> "PB Panua")
create or replace function public.admin_merge_clubs(
  p_source_club_id uuid,
  p_target_club_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target record;
  v_moved_count integer := 0;
begin
  if not public.is_super_admin() then
    raise exception 'Hanya super admin yang dapat menggabungkan data PB';
  end if;

  if p_source_club_id = p_target_club_id then
    raise exception 'PB sumber dan PB tujuan tidak boleh sama';
  end if;

  select id, name, admin_user_id into v_target
  from public.clubs
  where id = p_target_club_id;

  if not found then
    raise exception 'PB tujuan tidak ditemukan';
  end if;

  update public.athletes
  set
    club_id = v_target.id,
    club_name = v_target.name,
    club_admin_id = coalesce(v_target.admin_user_id, club_admin_id)
  where club_id = p_source_club_id;

  get diagnostics v_moved_count = row_count;

  update public.profiles
  set
    club_id = v_target.id,
    club_name = v_target.name
  where club_id = p_source_club_id;

  delete from public.clubs where id = p_source_club_id;

  return v_moved_count;
end;
$$;

grant execute on function public.admin_merge_clubs(uuid, uuid) to authenticated;

-- 7. RLS untuk public.clubs
alter table public.clubs enable row level security;

drop policy if exists clubs_select_public on public.clubs;
create policy clubs_select_public on public.clubs
  for select using (true);

drop policy if exists clubs_write_super_admin on public.clubs;
create policy clubs_write_super_admin on public.clubs
  for all using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists clubs_update_own_admin on public.clubs;
create policy clubs_update_own_admin on public.clubs
  for update using (admin_user_id = (select auth.uid()))
  with check (admin_user_id = (select auth.uid()));
