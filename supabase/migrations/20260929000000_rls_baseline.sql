-- Baseline: mendokumentasikan skema yang sudah ada, lalu mengaktifkan RLS.
--
-- Skema public pada project ini dibuat manual sebelumnya dan belum pernah
-- tercatat sebagai migration. Tabel di bawah memakai `create table if not
-- exists`, jadi migration ini aman dijalankan terhadap database yang sudah
-- terisi: blok CREATE tidak mengubah apa pun, blok RLS yang baru bekerja.
--
-- Tidak ada satu pun baris di ketujuh tabel yang berisi data saat migration
-- ini ditulis.

-- ===== Skema (dokumentasi, no-op bila tabel sudah ada) =====

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  role text not null default 'athlete',
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  start_date date not null,
  end_date date not null,
  location text,
  status text default 'draft',
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name text not null,
  type text not null default 'singles',
  registration_fee numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.athletes (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  birth_date date not null,
  gender text not null,
  pbsi_id text,
  club_admin_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  athlete_1_id uuid not null references public.athletes (id) on delete cascade,
  athlete_2_id uuid references public.athletes (id) on delete cascade,
  status text default 'pending',
  payment_status text default 'unpaid',
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  player_1_name text not null,
  player_1_club text,
  player_2_name text,
  player_2_club text,
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  round text not null,
  player_1_reg_id uuid references public.registrations (id) on delete set null,
  player_2_reg_id uuid references public.registrations (id) on delete set null,
  winner_reg_id uuid references public.registrations (id) on delete set null,
  status text default 'pending',
  scheduled_time timestamptz,
  court_name text,
  score text,
  created_at timestamptz not null default now()
);

-- Diperlukan untuk membedakan "super admin" dari "admin turnamen yang
-- yang membuat tournament ini". Kolomnya nullable supaya aman ditambahkan
-- ke tabel yang sudah berisi baris.
alter table public.tournaments
  add column if not exists created_by uuid references public.profiles (id) on delete set null;

-- categories.tournament_id punya dua FK constraint yang mengarah ke tabel
-- yang sama: categories_tournament_id_fkey (otomatis) dan fk_tournament (manual).
-- Duplikat ini membuat PostgREST tidak bisa menebak relasi saat embedding,
-- sehingga setiap query harus menulis hint kolom pada relasi tournaments.
alter table public.categories drop constraint if exists fk_tournament;

-- ===== Helper functions =====
-- SECURITY DEFINER + search_path kosong: policy yang membaca profiles tidak
-- akan masuk recursion, dan tidak bisa diarahkan lewat search_path pemanggil.

create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role from public.profiles p where p.id = (select auth.uid())),
    'athlete'
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_role() = 'super_admin';
$$;

create or replace function public.manages_tournament(p_tournament_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin() or exists (
    select 1 from public.tournaments t
    where t.id = p_tournament_id and t.created_by = (select auth.uid())
  );
$$;

-- Untuk tabel yang hanya menyimpan category_id (categories, registrations,
-- participants, matches) dan tidak punya tournament_id langsung.
create or replace function public.manages_category(p_category_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.categories c
    where c.id = p_category_id and public.manages_tournament(c.tournament_id)
  );
$$;

-- ===== Signup trigger =====

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    'athlete'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role hanya boleh diubah oleh super admin, dan super admin terakhir tidak
-- boleh diturunkan (kalau tidak, tidak ada jalan masuk lagi tanpa akses DB).
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    if not public.is_super_admin() then
      raise exception 'Hanya super admin yang dapat mengubah role pengguna';
    end if;
    if old.role = 'super_admin' and new.role <> 'super_admin'
       and (select count(*) from public.profiles where role = 'super_admin') <= 1 then
      raise exception 'Tidak dapat menurunkan super admin terakhir';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ===== RLS =====
--Sebelum migration ini, RLS tidak aktif di satu pun tabel: anon key (publik)
-- bisa membaca dan menulis seluruh data. Menyalakan RLS adalah perbaikan
-- keamanan paling mendesak di project ini.

alter table public.profiles enable row level security;
alter table public.tournaments enable row level security;
alter table public.categories enable row level security;
alter table public.athletes enable row level security;
alter table public.registrations enable row level security;
alter table public.participants enable row level security;
alter table public.matches enable row level security;

-- profiles
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select using (id = (select auth.uid()) or public.is_super_admin());

-- `role` dipin di sini: tanpa batasan ini siapa pun bisa membuat baris profil
-- sendiri dengan role super_admin. Baris normal dibuat trigger signup.
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert with check (id = (select auth.uid()) and role = 'athlete');

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles
  for all using (public.is_super_admin()) with check (public.is_super_admin());

-- tournaments: boleh dibaca publik (untuk daftar turnamen), tulis dibatasi
drop policy if exists tournaments_select_public on public.tournaments;
create policy tournaments_select_public on public.tournaments
  for select using (true);

drop policy if exists tournaments_insert_creator on public.tournaments;
create policy tournaments_insert_creator on public.tournaments
  for insert with check (created_by = (select auth.uid()));

drop policy if exists tournaments_update_manager on public.tournaments;
create policy tournaments_update_manager on public.tournaments
  for update using (public.manages_tournament(id))
  with check (public.manages_tournament(id));

drop policy if exists tournaments_delete_manager on public.tournaments;
create policy tournaments_delete_manager on public.tournaments
  for delete using (public.manages_tournament(id));

-- categories
drop policy if exists categories_select_public on public.categories;
create policy categories_select_public on public.categories
  for select using (true);

drop policy if exists categories_write_manager on public.categories;
create policy categories_write_manager on public.categories
  for all using (public.manages_tournament(tournament_id))
  with check (public.manages_tournament(tournament_id));

-- athletes: data pribadi, wajib login
drop policy if exists athletes_select_authenticated on public.athletes;
create policy athletes_select_authenticated on public.athletes
  for select using (auth.role() = 'authenticated');

drop policy if exists athletes_insert_self_or_admin on public.athletes;
create policy athletes_insert_self_or_admin on public.athletes
  for insert with check (public.is_super_admin() or club_admin_id = (select auth.uid()));

drop policy if exists athletes_update_owner_or_admin on public.athletes;
create policy athletes_update_owner_or_admin on public.athletes
  for update using (public.is_super_admin() or club_admin_id = (select auth.uid()))
  with check (public.is_super_admin() or club_admin_id = (select auth.uid()));

drop policy if exists athletes_delete_admin on public.athletes;
create policy athletes_delete_admin on public.athletes
  for delete using (public.is_super_admin());

-- registrations
drop policy if exists registrations_select_authenticated on public.registrations;
create policy registrations_select_authenticated on public.registrations
  for select using (auth.role() = 'authenticated');

drop policy if exists registrations_write_manager on public.registrations;
create policy registrations_write_manager on public.registrations
  for all using (public.manages_category(category_id))
  with check (public.manages_category(category_id));

-- participants
drop policy if exists participants_select_authenticated on public.participants;
create policy participants_select_authenticated on public.participants
  for select using (auth.role() = 'authenticated');

drop policy if exists participants_write_manager on public.participants;
create policy participants_write_manager on public.participants
  for all using (public.manages_category(category_id))
  with check (public.manages_category(category_id));

-- matches
drop policy if exists matches_select_authenticated on public.matches;
create policy matches_select_authenticated on public.matches
  for select using (auth.role() = 'authenticated');

drop policy if exists matches_write_manager on public.matches;
create policy matches_write_manager on public.matches
  for all using (public.manages_category(category_id))
  with check (public.manages_category(category_id));
