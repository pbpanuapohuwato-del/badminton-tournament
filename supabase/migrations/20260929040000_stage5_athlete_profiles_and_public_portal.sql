-- Tahap 5: Master Data Atlet Anti-Duplikasi, Foto, Nama PB Otomatis, & Portal Publik.

-- 1. Tambah nama PB di profiles (untuk akun club_admin)
alter table public.profiles
  add column if not exists club_name text;

-- 2. Perluas data atlet
alter table public.athletes
  add column if not exists nik text,
  add column if not exists nickname text,
  add column if not exists birth_place text,
  add column if not exists ktp_address text,
  add column if not exists domicile_address text,
  add column if not exists photo_url text;

-- Indeks unik parsial agar satu atlet (berdasarkan ID PBSI atau NIK) tidak bisa
-- didaftarkan ganda oleh PB berbeda.
create unique index if not exists idx_athletes_pbsi_id_unique
  on public.athletes (lower(trim(pbsi_id)))
  where nullif(trim(pbsi_id), '') is not null;

create unique index if not exists idx_athletes_nik_unique
  on public.athletes (trim(nik))
  where nullif(trim(nik), '') is not null;

-- Wajib mengisi minimal salah satu: ID PBSI atau NIK (NOT VALID agar data uji lama tetap aman)
alter table public.athletes
  drop constraint if exists athletes_identity_required,
  add constraint athletes_identity_required
    check (nullif(trim(pbsi_id), '') is not null or nullif(trim(nik), '') is not null)
    not valid;

-- 3. Bucket Supabase Storage untuk foto atlet
insert into storage.buckets (id, name, public)
values ('athlete-photos', 'athlete-photos', true)
on conflict (id) do update set public = true;

drop policy if exists athlete_photos_public_read on storage.objects;
create policy athlete_photos_public_read on storage.objects
  for select using (bucket_id = 'athlete-photos');

drop policy if exists athlete_photos_auth_insert on storage.objects;
create policy athlete_photos_auth_insert on storage.objects
  for insert with check (
    bucket_id = 'athlete-photos'
    and auth.role() = 'authenticated'
  );

drop policy if exists athlete_photos_auth_update on storage.objects;
create policy athlete_photos_auth_update on storage.objects
  for update using (
    bucket_id = 'athlete-photos'
    and auth.role() = 'authenticated'
  );

drop policy if exists athlete_photos_auth_delete on storage.objects;
create policy athlete_photos_auth_delete on storage.objects
  for delete using (
    bucket_id = 'athlete-photos'
    and auth.role() = 'authenticated'
  );

-- 4. View publik peserta sah (tidak mengekspos NIK, alamat, atau tanggal lahir)
create or replace view public.public_verified_participants as
select
  r.id,
  c.tournament_id,
  r.category_id,
  c.name as category_name,
  c.type as category_type,
  r.team_name,
  coalesce(r.club_name, a1.club_name) as club_name,
  a1.full_name as player_1_name,
  a1.nickname as player_1_nickname,
  a1.photo_url as player_1_photo,
  a1.club_name as player_1_club,
  a2.full_name as player_2_name,
  a2.nickname as player_2_nickname,
  a2.photo_url as player_2_photo,
  a2.club_name as player_2_club,
  r.created_at
from public.registrations r
join public.categories c on c.id = r.category_id
left join public.athletes a1 on a1.id = r.athlete_1_id
left join public.athletes a2 on a2.id = r.athlete_2_id
where r.status = 'verified'::public.registration_status;

grant select on public.public_verified_participants to anon, authenticated;
