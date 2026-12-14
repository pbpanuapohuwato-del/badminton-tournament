-- Mengubah kolom yang saat ini `text` + CHECK constraint menjadi enum Postgres.
--
-- Latar: `supabase gen types typescript` hanya membaca kolom, tipe, dan foreign
-- key. CHECK constraint tidak ikut, sehingga nilai yang sah tidak pernah
-- terlihat dari sisi TypeScript, dan kita sempat mengirim 'singles' ke kolom
-- yang hanya menerima 'single'. Dengan enum, daftar nilai hidup di database:
-- PostgREST mengembalikannya lewat `Enums`, `gen types` ikut mengambilnya, dan
-- TypeScript otomatis menolak nilai yang salah.
--
-- Semua kolom di sini saat ini kosong atau hanya berisi data yang sudah
-- complies dengan constraint, jadi alter ini tidak mengubah data apa pun.

-- profiles.role
-- Policy `profiles_insert_own` mereferensikan kolom `role`, sehingga harus
-- di-drop sebelum tipe kolom diubah lalu dibuat ulang dengan cast eksplisit.
drop policy if exists profiles_insert_own on public.profiles;
create type public.app_role as enum (
  'super_admin', 'tournament_admin', 'club_admin', 'athlete'
);
alter table public.profiles
  drop constraint if exists profiles_role_check;
alter table public.profiles
  alter column role drop default;
alter table public.profiles
  alter column role type public.app_role using role::public.app_role;
alter table public.profiles
  alter column role set default 'athlete'::public.app_role;
alter table public.profiles
  alter column role set not null;
create policy profiles_insert_own on public.profiles
  for insert with check (id = (select auth.uid()) and role = 'athlete'::public.app_role);

-- tournaments.status
create type public.tournament_status as enum (
  'draft', 'registration', 'ongoing', 'completed'
);
alter table public.tournaments
  drop constraint if exists tournaments_status_check;
alter table public.tournaments
  alter column status drop default;
alter table public.tournaments
  alter column status type public.tournament_status using status::public.tournament_status;
alter table public.tournaments
  alter column status set default 'draft'::public.tournament_status;

-- categories.type
create type public.category_type as enum ('single', 'double');
alter table public.categories
  drop constraint if exists categories_type_check;
alter table public.categories
  alter column type drop default;
alter table public.categories
  alter column type type public.category_type using type::public.category_type;
alter table public.categories
  alter column type set default 'single'::public.category_type;
alter table public.categories
  alter column type set not null;

-- athletes.gender
create type public.gender as enum ('M', 'F');
alter table public.athletes
  drop constraint if exists athletes_gender_check;
alter table public.athletes
  alter column gender drop default;
alter table public.athletes
  alter column gender type public.gender using gender::public.gender;
alter table public.athletes
  alter column gender set not null;

-- registrations.status & registrations.payment_status
-- Drop semua CHECK constraint pada kolom status / payment_status terlebih dulu
-- (nama constraint manual di DB bisa bervariasi, mis. *_check / *_check1).
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.registrations'::regclass
      and contype = 'c'
      and conkey && array(
        select attnum from pg_attribute
        where attrelid = 'public.registrations'::regclass
          and attname in ('status', 'payment_status')
      )
  loop
    execute format('alter table public.registrations drop constraint %I', r.conname);
  end loop;
end $$;

create type public.registration_status as enum ('pending', 'verified', 'rejected');
alter table public.registrations
  alter column status drop default;
alter table public.registrations
  alter column status type public.registration_status
  using status::public.registration_status;
alter table public.registrations
  alter column status set default 'pending'::public.registration_status;

create type public.payment_status as enum ('unpaid', 'paid');
alter table public.registrations
  alter column payment_status drop default;
alter table public.registrations
  alter column payment_status type public.payment_status
  using payment_status::public.payment_status;
alter table public.registrations
  alter column payment_status set default 'unpaid'::public.payment_status;

-- matches.status
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.matches'::regclass
      and contype = 'c'
      and conkey && array(
        select attnum from pg_attribute
        where attrelid = 'public.matches'::regclass
          and attname = 'status'
      )
  loop
    execute format('alter table public.matches drop constraint %I', r.conname);
  end loop;
end $$;

create type public.match_status as enum ('scheduled', 'ongoing', 'finished');
alter table public.matches
  alter column status drop default;
alter table public.matches
  alter column status type public.match_status using status::public.match_status;
alter table public.matches
  alter column status set default 'scheduled'::public.match_status;

-- Fungsi RLS dari migration sebelumnya membandingkan role sebagai text.
-- Return type dipertahankan sebagai `text` agar `CREATE OR REPLACE` tidak
-- bentrok dengan policy/fungsi yang bergantung pada `current_role()`, namun
-- cast `p.role::text` dibuat eksplisit.
create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role::text from public.profiles p where p.id = (select auth.uid())),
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
