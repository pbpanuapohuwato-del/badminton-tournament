-- Tahap 9: Alur Pendaftaran & Verifikasi Akun PB, Berkas Persyaratan Atlet,
-- Catatan Verifikator (Kembalikan/Tolak), WA Panitia, serta Kelola Pengguna & Reset Password.

-- Pastikan ekstensi pgcrypto tersedia untuk reset password manual oleh Super Admin
create extension if not exists pgcrypto with schema extensions;

-- 1. Perluas tabel app_settings untuk nomor WhatsApp panitia/admin utama
alter table public.app_settings
  add column if not exists admin_whatsapp text;

-- 2. Perluas tabel profiles untuk data & verifikasi Akun PB
alter table public.profiles
  add column if not exists club_pbsi_id text,
  add column if not exists club_logo_url text,
  add column if not exists account_status text not null default 'approved',
  add column if not exists account_verification_note text;

alter table public.profiles
  drop constraint if exists profiles_account_status_check,
  add constraint profiles_account_status_check
    check (account_status in ('pending', 'approved', 'rejected'));

-- 3. Perluas tabel athletes untuk dokumen persyaratan dasar
alter table public.athletes
  add column if not exists ktp_photo_url text,
  add column if not exists domicile_doc_url text,
  add column if not exists sk_doc_url text,
  add column if not exists other_doc_url text,
  add column if not exists other_doc_label text;

-- 4. Perbarui trigger handle_new_user agar pendaftaran akun PB otomatis ber-role 'club_admin'
--    dengan status 'pending' (wajib diverifikasi Admin Turnamen / Super Admin).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account_type text;
  v_role public.app_role;
  v_status text;
begin
  v_account_type := coalesce(new.raw_user_meta_data ->> 'account_type', 'athlete');

  if v_account_type = 'club_admin' then
    v_role := 'club_admin'::public.app_role;
    v_status := 'pending';
  else
    v_role := 'athlete'::public.app_role;
    v_status := 'approved';
  end if;

  insert into public.profiles (
    id,
    full_name,
    role,
    phone,
    club_name,
    club_pbsi_id,
    club_logo_url,
    avatar_url,
    account_status
  )
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    v_role,
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'club_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'club_pbsi_id'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'club_logo_url'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    v_status
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- 5. Perbarui trigger protect_profile_role agar:
--    - Hanya Super Admin yang bisa mengubah role
--    - Hanya Super Admin / Admin Turnamen yang bisa mengubah account_status / catatan verifikasi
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
    if old.role = 'super_admin'::public.app_role and new.role <> 'super_admin'::public.app_role
       and (select count(*) from public.profiles where role = 'super_admin'::public.app_role) <= 1 then
      raise exception 'Tidak dapat menurunkan super admin terakhir';
    end if;
  end if;

  if (new.account_status is distinct from old.account_status
      or new.account_verification_note is distinct from old.account_verification_note) then
    if public.current_role() not in ('super_admin', 'tournament_admin') then
      raise exception 'Hanya admin turnamen atau super admin yang dapat memverifikasi akun';
    end if;
  end if;

  return new;
end;
$$;

-- 6. Perbarui RLS profiles agar Admin Turnamen dapat melihat & memverifikasi akun PB (club_admin)
drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
  for select using (
    id = (select auth.uid())
    or public.is_super_admin()
    or (
      public.current_role() = 'tournament_admin'
      and role in ('club_admin'::public.app_role, 'referee'::public.app_role)
    )
  );

drop policy if exists profiles_update_tournament_admin_pb on public.profiles;
create policy profiles_update_tournament_admin_pb on public.profiles
  for update using (
    public.current_role() = 'tournament_admin'
    and role = 'club_admin'::public.app_role
  )
  with check (
    public.current_role() = 'tournament_admin'
    and role = 'club_admin'::public.app_role
  );

-- 7. Helper cek apakah akun pemanggil sudah disetujui (khususnya PB tidak bisa daftar sebelum disetujui)
create or replace function public.is_account_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.account_status = 'approved' from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

-- 8. Perbarui RLS registrations:
--    - Pendaftaran mandiri wajib akun yang sudah disetujui (account_status = 'approved')
--    - PB / pendaftar boleh menghapus pendaftaran pending/returned atau mengirim ulang yang 'returned'
drop policy if exists registrations_insert_self on public.registrations;
create policy registrations_insert_self on public.registrations
  for insert with check (
    public.is_account_approved()
    and public.can_self_register_category(category_id)
    and source = 'self'::public.registration_source
    and status = 'pending'::public.registration_status
    and payment_status = 'unpaid'::public.payment_status
    and submitted_by = (select auth.uid())
    and (
      athlete_1_id is null
      or public.owns_athlete(athlete_1_id)
    )
  );

drop policy if exists registrations_update_own_returned on public.registrations;
create policy registrations_update_own_returned on public.registrations
  for update using (
    source = 'self'::public.registration_source
    and status = 'returned'::public.registration_status
    and submitted_by = (select auth.uid())
  )
  with check (
    source = 'self'::public.registration_source
    and status = 'pending'::public.registration_status
    and submitted_by = (select auth.uid())
  );

drop policy if exists registrations_delete_own_pending on public.registrations;
create policy registrations_delete_own_pending on public.registrations
  for delete using (
    source = 'self'::public.registration_source
    and status in ('pending'::public.registration_status, 'returned'::public.registration_status)
    and submitted_by = (select auth.uid())
  );

-- 9. Izinkan calon PB (belum login / anon) mengunggah Logo PB & Foto Official ke subfolder pb-registration/
drop policy if exists athlete_photos_anon_pb_reg_insert on storage.objects;
create policy athlete_photos_anon_pb_reg_insert on storage.objects
  for insert with check (
    bucket_id = 'athlete-photos'
    and name like 'pb-registration/%'
  );

-- 10. RPC Admin Manajemen Pengguna (email + reset password manual + hapus akun + daftar akun PB)

create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  role public.app_role,
  phone text,
  club_name text,
  club_pbsi_id text,
  club_logo_url text,
  avatar_url text,
  account_status text,
  account_verification_note text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Hanya super admin yang dapat melihat daftar lengkap pengguna';
  end if;

  return query
  select
    p.id,
    u.email::text,
    p.full_name,
    p.role,
    p.phone,
    p.club_name,
    p.club_pbsi_id,
    p.club_logo_url,
    p.avatar_url,
    p.account_status,
    p.account_verification_note,
    p.created_at
  from public.profiles p
  left join auth.users u on u.id = p.id
  order by p.created_at desc;
end;
$$;

grant execute on function public.admin_list_users() to authenticated;

create or replace function public.admin_list_pb_accounts()
returns table (
  id uuid,
  email text,
  full_name text,
  phone text,
  club_name text,
  club_pbsi_id text,
  club_logo_url text,
  avatar_url text,
  account_status text,
  account_verification_note text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_role() not in ('super_admin', 'tournament_admin') then
    raise exception 'Hanya super admin atau admin turnamen yang dapat memverifikasi akun PB';
  end if;

  return query
  select
    p.id,
    u.email::text,
    p.full_name,
    p.phone,
    p.club_name,
    p.club_pbsi_id,
    p.club_logo_url,
    p.avatar_url,
    p.account_status,
    p.account_verification_note,
    p.created_at
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.role = 'club_admin'::public.app_role
  order by
    case p.account_status when 'pending' then 0 when 'rejected' then 1 else 2 end,
    p.created_at desc;
end;
$$;

grant execute on function public.admin_list_pb_accounts() to authenticated;

create or replace function public.admin_set_user_password(
  p_user_id uuid,
  p_new_password text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Hanya super admin yang dapat mereset password pengguna secara manual';
  end if;

  if p_new_password is null or length(p_new_password) < 6 then
    raise exception 'Password baru minimal 6 karakter';
  end if;

  update auth.users
  set
    encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
    updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'Akun pengguna tidak ditemukan';
  end if;
end;
$$;

grant execute on function public.admin_set_user_password(uuid, text) to authenticated;

create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target_role public.app_role;
begin
  if not public.is_super_admin() then
    raise exception 'Hanya super admin yang dapat menghapus akun pengguna';
  end if;

  if p_user_id = (select auth.uid()) then
    raise exception 'Anda tidak dapat menghapus akun Anda sendiri';
  end if;

  select role into v_target_role from public.profiles where id = p_user_id;
  if v_target_role = 'super_admin'::public.app_role
     and (select count(*) from public.profiles where role = 'super_admin'::public.app_role) <= 1 then
    raise exception 'Tidak dapat menghapus super admin terakhir';
  end if;

  delete from auth.users where id = p_user_id;
  if not found then
    raise exception 'Akun pengguna tidak ditemukan';
  end if;
end;
$$;

grant execute on function public.admin_delete_user(uuid) to authenticated;
